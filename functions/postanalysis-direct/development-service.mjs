// Development-only contract. No provider, secret reader, paid fallback or anyOf decoder.
import {createHash,randomBytes,createPublicKey,publicEncrypt,createCipheriv,constants} from 'node:crypto';
import {prepareDirect} from './plan.mjs';
import {organizeDirect} from '../../frontend/analysis/direct-base/results.mjs';
const VERSION='direct-app-emulator-1';
export function assertDevelopment(config){if(config?.projectId!=='demo-vibelink-direct-v1'||config.emulator!==true||config.externalCallable!==false)throw Error('direct-development-only');}
export function sealPersonal(value,room,uid,spki){
 const recipient=createPublicKey({key:Buffer.from(spki,'base64'),format:'der',type:'spki'});if(recipient.asymmetricKeyDetails?.modulusLength!==2048)throw Error('direct-delivery-key-invalid');
 const aad=JSON.stringify({version:VERSION,roomId:room,audience:uid}),key=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from(aad));
 try{return{aad,iv:iv.toString('base64'),ciphertext:Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final(),cipher.getAuthTag()]).toString('base64'),wrappedKey:publicEncrypt({key:recipient,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},key).toString('base64')};}finally{key.fill(0);}
}
export function registerDirectDevelopment({config,db,replay,requireParticipant,accountAllowed}){
 assertDevelopment(config);if(replay.kind!=='historical-immutable')throw Error('external-transport-disabled');
 const memory=new Map(),jobId=r=>createHash('sha256').update(VERSION+'\0'+r).digest('hex');
 async function access(uid,roomId){
  const room=(await db.doc('conversation_sessions/'+roomId).get()).data();requireParticipant(room,uid);
  if(!config.uids.includes(uid)||room.developmentOnly!==true||room.externalAllowed!==false)throw Error('direct-room-not-development');
  const lifecycle=(await db.doc('user_account_lifecycle/'+uid).get()).data();if(!accountAllowed(lifecycle))throw Error('direct-account-inactive');return room;
 }
 async function response(uid,roomId,room){
  const ref=db.doc('direct_development_jobs/'+jobId(roomId)),job=(await ref.get()).data();if(!job)return{state:'pending'};
  if(job.state==='cancelled')return{state:'cancelled'};
  const local=memory.get(roomId);if(job.state==='processing'&&!local)return{state:'unavailable',reason:'job-interrupted-no-automatic-retry'};
   const view=local?.views?.[uid];if(view){const publicKey=(await db.doc('direct_development_keys/'+jobId(roomId)+'_'+uid).get()).data()?.spki;if(publicKey){const envelope=sealPersonal({version:VERSION,audience:uid,roomId,revision:room.revision,role:room.roles[uid],snapshotDigest:view.snapshotDigest,directResult:view},roomId,uid,publicKey);await db.runTransaction(async tx=>{const current=(await tx.get(ref)).data();if(current.state!=='cancelled')tx.set(db.doc('direct_development_relays/'+jobId(roomId)+'_'+uid),{envelope,roomId,audience:uid});});}}
   const latest=(await ref.get()).data();if(latest.state==='cancelled')return{state:'cancelled'};
   const relay=(await db.doc('direct_development_relays/'+jobId(roomId)+'_'+uid).get()).data();
  return{state:latest.state,reason:latest.reason||null,envelope:relay?.envelope||null,paidCalls:0};
 }
 return{async handle({uid,app,data}){
  if(app?.developmentNonce!==config.nonce)throw Error('direct-app-check-test-context-required');
  const room=await access(uid,data.roomId),ref=db.doc('direct_development_jobs/'+jobId(data.roomId));
  if(data.action==='key'){sealPersonal({test:true},data.roomId,uid,data.spki);await db.doc('direct_development_keys/'+jobId(data.roomId)+'_'+uid).set({spki:data.spki});return{state:'pending'};}
  if(data.action==='status')return response(uid,data.roomId,room);
  if(['cancel','revoke'].includes(data.action)){
   await db.runTransaction(async tx=>{const old=(await tx.get(ref)).data();tx.set(ref,{...old,state:'cancelled',paidCalls:0});});memory.delete(data.roomId);
   for(const participant of room.participants)await db.doc('direct_development_relays/'+jobId(data.roomId)+'_'+participant).delete();return{state:'cancelled'};
  }
  if(data.action!=='analyse'||room.status!=='ended')throw Error('direct-room-not-ended');
  let plan;try{plan=prepareDirect(data.source);}catch{return{state:'unavailable',reason:'invalid-snapshot'};}
  if(data.source.id!==room.fixtureId||data.revision!==room.revision||data.source.participants.join(',')!=='P1,P2')throw Error('direct-snapshot-room-mismatch');
  const accepted=await db.runTransaction(async tx=>{const old=(await tx.get(ref)).data();if(old){if(old.snapshotDigest&&old.snapshotDigest!==plan.source.snapshotDigest)throw Error('direct-snapshot-conflict');return false;}tx.set(ref,{state:'processing',revision:room.revision,snapshotDigest:plan.source.snapshotDigest,profile:plan.profile,paidCalls:0,reservedMicroUSD:0});return true;});
  if(accepted){
   const local={views:null};memory.set(data.roomId,local);
   // The job survives a page closing, but input is held only in memory.
   void (async()=>{try{
    const rows=await replay.run(room.fixtureId,data.source,room.scenario);const views=Object.fromEntries(room.participants.map(p=>[p,organizeDirect(plan,rows,room.roles[p])]));
    await db.runTransaction(async tx=>{const job=(await tx.get(ref)).data();if(job.state!=='processing')return;local.views=views;tx.update(ref,{state:Object.values(views).every(v=>v.coverage.receivedContributions===v.coverage.plannedContributions&&v.coverage.parsedSections===v.coverage.plannedSections)?'complete':'partial'});});
   }catch(e){await db.runTransaction(async tx=>{const job=(await tx.get(ref)).data();if(job.state==='processing')tx.update(ref,{state:'unavailable',reason:e.message==='no-replay-for-snapshot'?'no-replay-for-snapshot':'replay-unavailable'});});}finally{data.source=null;}})();
  }
  return response(uid,data.roomId,room);
 },async status(){const jobs=await db.collection('direct_development_jobs').get();return{jobs:jobs.size,paidCalls:0,externalCallable:false};}};
}
