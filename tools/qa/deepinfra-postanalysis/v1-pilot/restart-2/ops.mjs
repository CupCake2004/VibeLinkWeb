// Bounded owner operations; NO inference action or provider transport exists here.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,open,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {firebaseReadAccess,PROJECT} from '../cloud-readonly.mjs';
import {proposedControl,roomId} from '../ops.mjs';
import {POLICY,VERSION,QA_UIDS} from '../../../../../functions/postanalysis-direct/pilot-policy.mjs';
import {progressOf,safeAfterRevoke} from '../../../../../functions/postanalysis-direct/pilot-journal.mjs';
import {verify,verifyOriginals,OUT,OLD_ROOM,PRIOR,CAP,NEW_RESERVE,hash} from './manifest.mjs';
const C='postanalysis_direct_control/qa',B='postanalysis_control/qa_budget';
const jobPath=id=>'postanalysis_direct_jobs/'+hash(id+'\0'+VERSION),consentPath=id=>'postanalysis_direct_consents/'+id;
const value=x=>typeof x==='boolean'?{booleanValue:x}:Number.isSafeInteger(x)?{integerValue:String(x)}:typeof x==='number'?{doubleValue:x}:typeof x==='string'?{stringValue:x}:Array.isArray(x)?{arrayValue:{values:x.map(value)}}:x===null?{nullValue:null}:{mapValue:{fields:fields(x)}};
const fields=x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,value(v)]));
const dec=v=>'integerValue'in v?Number(v.integerValue):'doubleValue'in v?v.doubleValue:'stringValue'in v?v.stringValue:'booleanValue'in v?v.booleanValue:'arrayValue'in v?(v.arrayValue.values||[]).map(dec):'mapValue'in v?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,dec(x)])):null;
const data=raw=>raw?Object.fromEntries(Object.entries(raw.fields||{}).map(([k,v])=>[k,dec(v)])):null;
const name=p=>'projects/'+PROJECT+'/databases/(default)/documents/'+p;
const update=(path,old,next)=>({update:{name:name(path),fields:fields(next)},currentDocument:old?{updateTime:old.updateTime}:{exists:false}});
export const APPROVAL={retire:'APROB-REVOCARE-CAMERA-VECHE',activate:'APROB-INLOCUIRE-UNICA-0.035640',cleanup:'APROB-CURATARE-CAMERA-NOUA'};
export function assertBudget(b){assert.equal(b?.capMicroUSD,CAP,'shared-cap-changed');assert.equal(b?.reservedMicroUSD,PRIOR,'shared-reservation-changed-stop-no-release');}
export function readiness({job,control,consent,grants,roomId,profile,at=Date.now()}){
 const sameDigest=grants.length===2&&grants.every(g=>g.current&&typeof g.digest==='string'&&/^[a-f0-9]{64}$/.test(g.digest)&&g.digest===grants[0].digest);
 const ready=!job&&control?.roomId===roomId&&control?.enabled===true&&control.approvalExpiresAtMs>at+510000&&consent?.approvalId===control.approvalId&&consent.profile===profile&&sameDigest&&grants.every(g=>g.granted&&g.appCheckAppId);
 return{sameDigest,readyForManualStart:Boolean(ready)};
}
function qaRoom(r){assert(r,'room-not-found');assert.equal(r.encryptionMode,'e2ee-v1');assert.equal(r.status,'ended','room-not-ended');assert.deepEqual([...r.participants].sort(),[...QA_UIDS].sort());}
function retired(j,sha){return j?.cancelled===true&&j.state==='cancelled'&&j.retiredWithoutDispatch===true&&j.dispatched===0&&j.replacementManifestSha256===sha;}
export function retirePlan({control,job,consents,budget,room,manifest,manifestSha256,at}){
 qaRoom(room);assert.equal(room.messageCount,12);assertBudget(budget);
 if(retired(job,manifestSha256)){assert.equal(control?.enabled,false);assert.equal(control.retiredByManifestSha256,manifestSha256);assert.equal(consents?.revoked,true);assert.deepEqual(consents.grants,{});return{already:true,documents:[]};}
 assert.equal(job,null,'old-job-exists-no-auto-restart');assert.deepEqual(control,manifest.oldControl,'old-control-changed');
 assert.equal(consents?.approvalId,control.approvalId);assert.equal(consents.profile,manifest.profile);
 return{already:false,documents:[
  [jobPath(OLD_ROOM),{version:VERSION,profile:manifest.profile,state:'cancelled',cancelled:true,envelopes:null,dispatched:0,reservedMicroUSD:0,knownCostMicroUSD:0,costUnknown:false,approvalId:control.approvalId,retiredWithoutDispatch:true,replacementManifestSha256:manifestSha256,retiredAtMs:at}],
  [consentPath(OLD_ROOM),{revoked:true,grants:{}}],
  [C,{...control,enabled:false,retiredByManifestSha256:manifestSha256,retiredAtMs:at}],
 ]};
}
export function activationPlan({control,oldJob,oldConsents,budget,room,job,consents,newRoomId,manifest,manifestSha256,at}){
 roomId(newRoomId);assert.notEqual(newRoomId,OLD_ROOM);qaRoom(room);assert.equal(room.messageCount,12,'exactly-12-fictional-messages-required');assert.equal(room.encryptedMessageCount,12);assertBudget(budget);
 const approvalId='direct-qa-restart-2-'+manifestSha256.slice(0,16)+'-'+newRoomId;
 if(control?.roomId===newRoomId&&control?.approvalId===approvalId){assert.equal(control.replacementManifestSha256,manifestSha256);return{already:true,documents:[]};}
 assert.equal(control?.roomId,OLD_ROOM);assert.equal(control.enabled,false,'old-control-must-be-retired');assert.equal(control.retiredByManifestSha256,manifestSha256);
 assert(retired(oldJob,manifestSha256),'old-tombstone-required');assert.equal(oldConsents?.revoked,true);assert.deepEqual(oldConsents.grants,{});
 assert.equal(job,null,'new-room-already-has-job');assert.equal(consents,null,'new-room-already-has-consents');
 assert(Number.isSafeInteger(room.createdAtMs)&&room.createdAtMs>=control.retiredAtMs,'room-must-be-created-after-retirement');
 const next={...proposedControl(newRoomId,approvalId,at),replacementOfRoomId:OLD_ROOM,replacementManifestSha256:manifestSha256,transportRevision:'original-envelope-time-1'};
 return{already:false,documents:[[C,next],[consentPath(newRoomId),{policy:POLICY,profile:manifest.profile,approvalId,revoked:false,grants:{}}]]};
}
export async function runTransaction(api,work){
 const begun=await api(':beginTransaction',{});assert(typeof begun?.transaction==='string','transaction-not-started');const transaction=begun.transaction,seen=new Map();let commitSent=false;
 try{
  const read=async path=>{const raw=await api('/'+path+'?transaction='+encodeURIComponent(transaction));seen.set(path,raw);return data(raw);};
  const plan=await work(read);
  if(plan.already){await api(':rollback',{transaction});return{already:true,mutationCount:0};}
  const writes=plan.documents.map(([path,next])=>{assert(seen.has(path),'write-without-transaction-read');return update(path,seen.get(path),next);});
  commitSent=true;await api(':commit',{transaction,writes});return{already:false,mutationCount:writes.length};
 }catch(e){if(!commitSent)await api(':rollback',{transaction}).catch(()=>{});if(commitSent)e.mutationOutcome='unknown-check-status-no-retry';throw e;}
}
function cloudApi(token,fetchImpl){const base='https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents';return async(suffix,body)=>{
 const url=suffix.startsWith('https://')?suffix:base+suffix;
 assert(url.startsWith(base)||url.startsWith('https://cloudfunctions.googleapis.com/v2/projects/'+PROJECT+'/locations/us-central1/functions/postanalyseDirectQaPilot'),'operation-url-outside-scope');
 const r=await fetchImpl(url,{method:body===undefined?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(30000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 if(r.status===404&&body===undefined)return null;if(!r.ok)throw Error('restart-cloud-http-'+r.status);return r.status===204?{}:r.json();
};}
async function endpoint(api){const r=await api('https://cloudfunctions.googleapis.com/v2/projects/'+PROJECT+'/locations/us-central1/functions/postanalyseDirectQaPilot');return{state:r?.state??null,updateTime:r?.updateTime??null,build:r?.buildConfig?.build??null,timeoutSeconds:r?.serviceConfig?.timeoutSeconds??null,maxInstances:r?.serviceConfig?.maxInstanceCount??null};}
async function preflight(api){
 const [c,b,j,r,s,callable]=await Promise.all([api('/'+C),api('/'+B),api('/'+jobPath(OLD_ROOM)),api('/conversation_sessions/'+OLD_ROOM),api('/'+consentPath(OLD_ROOM)),endpoint(api)]),grants=[];
 for(const uid of QA_UIDS)for(const collection of ['conversation_v2_pilots','conversation_e2ee_pilots']){const g=data(await api('/'+collection+'/'+uid));grants.push({uid,collection,validNow:g?.uid===uid&&g.schemaVersion===1&&g.enabled===true&&g.expiresAtMs>Date.now()});}
 const room=data(r),cons=data(s);return{at:new Date().toISOString(),project:PROJECT,control:data(c),budget:data(b),oldJob:{exists:Boolean(j),state:data(j)?.state??null},oldRoom:{status:room?.status,messageCount:room?.messageCount,endedAtMs:room?.endedAtMs},oldConsent:{profile:cons?.profile,approvalId:cons?.approvalId,granted:QA_UIDS.map(uid=>({uid,granted:cons?.grants?.[uid]?.external===true,digest:cons?.grants?.[uid]?.digest??null}))},callable,grants,mutations:0,providerCalls:0};
}
export async function operate(action,{approval,room,getToken=firebaseReadAccess,fetchImpl=fetch}={}){
 if(!['verify','preflight','status','ready',...Object.keys(APPROVAL)].includes(action))throw Error('restart-action-not-supported');
 if(APPROVAL[action])assert.equal(approval,APPROVAL[action],'explicit-owner-approval-required-before-cloud-access');
 if(action==='verify'){const v=await verify();return{verified:true,manifestSha256:v.manifestSha256,runCapMicroUSD:NEW_RESERVE,cumulativeCapMicroUSD:CAP,paidCalls:0};}
 if(action==='preflight')await verifyOriginals();
 const verified=action==='preflight'?null:await verify({allowExpired:action!=='activate'});
 const api=cloudApi(await getToken(),fetchImpl);await mkdir(OUT,{recursive:true});
 const receipt=async data=>{const r={at:new Date().toISOString(),action,manifestSha256:verified?.manifestSha256??null,project:PROJECT,...data,noProviderCall:true};await writeFile(join(OUT,action+'-'+Date.now()+'.json'),JSON.stringify(r,null,2),{flag:'wx'});return r;};
 if(action==='preflight'){const r=await preflight(api);await writeFile(join(OUT,'cloud-before.json'),JSON.stringify(r,null,2),{flag:'wx'});return r;}
 if(action==='status'||action==='ready'){
  roomId(room||OLD_ROOM);const id=room||OLD_ROOM,c=await api('/'+C),cfg=data(c);
  assert(id===OLD_ROOM||id===cfg?.roomId&&cfg?.replacementManifestSha256===verified.manifestSha256,'status-room-outside-approved-scope');
  qaRoom(data(await api('/conversation_sessions/'+id)));
  const [j,s,b]=await Promise.all([api('/'+jobPath(id)),api('/'+consentPath(id)),api('/'+B)]),job=data(j),cons=data(s);
  const grants=QA_UIDS.map(uid=>({uid,granted:cons?.grants?.[uid]?.external===true&&cons?.grants?.[uid]?.fictional===true,digest:cons?.grants?.[uid]?.digest??null,appCheckAppId:cons?.grants?.[uid]?.appCheckAppId??null,current:cons?.grants?.[uid]?.expiresAtMs>Date.now()}));
  return receipt({roomId:id,control:{roomId:cfg?.roomId,enabled:cfg?.enabled,current:cfg?.approvalExpiresAtMs>Date.now()},budget:data(b),state:job?.state||'not-created',progress:progressOf(job?.requestProgress),grants,...readiness({job,control:cfg,consent:cons,grants,roomId:id,profile:verified.manifest.profile}),finalCallableAccessRecheckRequired:true,knownCostMicroUSD:job?.knownCostMicroUSD??null,costUnknown:job?.costUnknown??null});
 }
 const {manifest,manifestSha256}=verified;
 if(action==='activate'){roomId(room);const actual=await endpoint(api);assert.deepEqual(actual,manifest.callable,'deployed-callable-changed');}
 const lock=join(OUT,'owner-operation.lock');let handle,uncertain=false;
 try{
  handle=await open(lock,'wx');await handle.writeFile(JSON.stringify({action,room:room||OLD_ROOM,at:new Date().toISOString()}));
  const result=await runTransaction(api,async read=>{
   const control=await read(C),budget=await read(B),oldJob=await read(jobPath(OLD_ROOM)),oldConsents=await read(consentPath(OLD_ROOM));
   if(action==='retire')return retirePlan({control,budget,job:oldJob,consents:oldConsents,room:await read('conversation_sessions/'+OLD_ROOM),manifest,manifestSha256,at:Date.now()});
   if(action==='activate'){
    for(const uid of QA_UIDS)for(const collection of ['conversation_v2_pilots','conversation_e2ee_pilots']){const g=await read(collection+'/'+uid);assert(g?.uid===uid&&g.schemaVersion===1&&g.enabled===true&&g.expiresAtMs>Date.now()+510000,'grant-not-current-for-job');}
    return activationPlan({control,budget,oldJob,oldConsents,room:await read('conversation_sessions/'+room),job:await read(jobPath(room)),consents:await read(consentPath(room)),newRoomId:room,manifest,manifestSha256,at:Date.now()});
   }
   roomId(room);assert.notEqual(room,OLD_ROOM,'use-retire-for-old-room');assert.equal(control?.roomId,room);assert.equal(control.replacementManifestSha256,manifestSha256);
   qaRoom(await read('conversation_sessions/'+room));const job=await read(jobPath(room)),cons=await read(consentPath(room)),keep={};
   for(const k of ['version','profile','reservedMicroUSD','approvalId','expiresAtMs','metering','knownCostMicroUSD','costUnknown','dispatched','startedAtMs','accountedOverrunMicroUSD'])if(job?.[k]!==undefined)keep[k]=job[k];
   if(job?.requestProgress)keep.requestProgress=safeAfterRevoke(job.requestProgress);
   return{documents:[[jobPath(room),{...keep,state:'cancelled',cancelled:true,envelopes:null}],[consentPath(room),{revoked:true,grants:{}}],[C,{...control,enabled:false}]]};
  });
  return receipt({...result,roomId:room||OLD_ROOM,manualUiStartStillRequired:action==='activate',reservesReleased:false});
 }catch(e){uncertain=Boolean(e.mutationOutcome);if(uncertain)await receipt({roomId:room||OLD_ROOM,mutationOutcome:e.mutationOutcome,automaticRetry:false}).catch(()=>{});throw e;}
 finally{await handle?.close();if(handle&&!uncertain)await unlink(lock);}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const val=n=>process.argv[process.argv.indexOf(n)+1];try{console.log(JSON.stringify(await operate(process.argv[2],{approval:process.argv.includes('--approval')?val('--approval'):null,room:process.argv.includes('--room')?val('--room'):null})));}
 catch(e){console.error(e.mutationOutcome||(/^[a-z0-9 _.:/-]+$/i.test(e.message)?e.message:'restart-operation-failed-no-secret-logged'));process.exitCode=1;}
}
