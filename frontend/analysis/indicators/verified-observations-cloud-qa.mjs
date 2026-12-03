import {readDemonstratedSummary} from './demonstrated-observations-v1.mjs';
import {observeVerifiedQaTransport,verifiedQaErrorCodes} from './verified-observations-trace.mjs';

const fixtures=Object.freeze([
 {count:2,digest:'b9decc4dd1e0ed3953b267b1fe59292d5f14923814ed77f1b15e88eb8d469757'},
 {count:3,digest:'0fe6275f77dbdb21c43581802659cab426c1b59408e32fc60ff431acecce04ee'},
 {count:2,digest:'8f39526eb71cef2d827fa9b8618b75b9f2deeaf711ee84d6117424e451f70ea4'},
]);

// Do not send even a hash unless the local decrypted messages *exactly* match
// the pinned, public fictional fixture for the current slot and author order.
export async function matchingVerifiedQaDigest(context,room,messages,webCrypto=globalThis.crypto,trace) {
 const fixture=fixtures[context?.index], accounts=context?.accounts;
 if(!fixture||room?.encryptionMode!=='e2ee-v1'||!Array.isArray(accounts)||accounts.length!==2||
    !Array.isArray(room.participants)||room.participants.length!==2||!accounts.every(a=>room.participants.includes(a.uid))){
  trace?.('input','wrong-participant-binding');return null;
 }
 if(room.messageCount!==fixture.count||!Array.isArray(messages)||messages.length!==fixture.count){
  trace?.('input','wrong-message-count');return null;
 }
 if(new Set(messages.map(m=>m?.id)).size!==fixture.count||messages.some(m=>typeof m?.id!=='string'||
     !Number.isSafeInteger(m.sentAtMs)||typeof m.body!=='string')){
  trace?.('input','invalid-message-metadata');return null;
 }
 const ordered=[...messages].sort((a,b)=>a.sentAtMs-b.sentAtMs||a.id.localeCompare(b.id));
 const rows=ordered.map((m,i)=>[i,accounts.find(a=>a.uid===m.senderUid)?.role,m.body]);
 if(rows.some(row=>!['P1','P2'].includes(row[1]))){trace?.('input','wrong-participant-binding');return null;}
 const bytes=new TextEncoder().encode(JSON.stringify(['vibelink-verified-observations-qa-fixture-v1',rows]));
 try{
  const hash=Array.from(new Uint8Array(await webCrypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  if(hash===fixture.digest){trace?.('input','verified');return hash;}
  trace?.('input','fixture-mismatch');return null;
 }catch(error){trace?.('input','hash-failed');throw error;}
}

function hasRevision(room){return Number.isSafeInteger(room?.contentRevision)&&room.contentRevision>0;}
export async function fetchVerifiedQaObservation({context,room,messages,owner,isCurrent,callOnce,trace}){
 if(!isCurrent()){trace?.('input','not-current');return null;}
 if(room?.status!=='ended'){trace?.('terminal','not-ended');return null;}
 if(!hasRevision(room)){trace?.('terminal','invalid-revision');return null;}
 trace?.('terminal','confirmed');
 const digest=await matchingVerifiedQaDigest(context,room,messages,undefined,trace);
 if(!digest)return null;
 if(!isCurrent()){trace?.('input','not-current');return null;}
 trace?.('request','invoked');
 try{
  const result=await callOnce({trialId:context.trialId,roomId:room.roomId,contentRevision:room.contentRevision,fixtureDigest:digest});
  trace?.('request','sdk-ok');
  if(!isCurrent()){trace?.('response','not-current');return null;}
  const accepted=readDemonstratedSummary(result,{owner,roomId:room.roomId});
  trace?.('response',!accepted?'invalid-or-wrong-owner':accepted.codes.length?'accepted-observations':'accepted-empty');
  return accepted;
 }catch(error){for(const code of verifiedQaErrorCodes(error))trace?.('request',code);throw error;}
}

// Both the live end and the authenticated resume use the same single-flight
// storage claim. Resume's callable projection does not contain contentRevision.
// Read the server-confirmed room only from the claimed resolver, while the
// pre-erasure transcript snapshot is in memory. No result is recovered/retried
// from an already finalized room.
export async function finishVerifiedQaRoom({context,room,roomId,readConfirmedRoom,contentStore,owner,isCurrent,
 source,callOnce,trace,observeTransport=false}){
 trace?.('route',source==='resume'?'observation-resume':'observation-live');
 return contentStore.finishRoom(roomId,null,async messages=>{
  if(!isCurrent()){trace?.('input','not-current');return null;}
  let terminal=room;
  if(terminal?.roomId!==roomId||terminal?.status!=='ended'||!hasRevision(terminal)){
   trace?.('terminal','read-started');
   try{terminal=await readConfirmedRoom(roomId);}
   catch {trace?.('terminal','read-failed');return null;}
   if(!terminal||terminal.roomId!==roomId){trace?.('terminal','no-confirmed-room');return null;}
  }
  return fetchVerifiedQaObservation({context,room:terminal,messages,owner,isCurrent,trace,
   callOnce:payload=>observeTransport?observeVerifiedQaTransport(()=>callOnce(payload),trace):callOnce(payload)});
 },trace);
}

export function chooseVerifiedQaResumeEnd(state,getContext){
 const room=state?.room, roomId=room?.roomId;
 if(state?.status!=='ended'||room?.status!=='ended'||room.encryptionMode!=='e2ee-v1'||
    typeof roomId!=='string'||state.roomId!==roomId)return null;
 const context=getContext(roomId);
 return context?{room,roomId,context}:null;
}

export async function finalizeBeforeGenericRetention(end,finish,retain){
 if(end)await finish(end);
 return retain();
}
