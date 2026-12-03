// Only bounded metadata reads and explicitly approved owner operations. No LLM transport.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,open,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';import {fileURLToPath} from 'node:url';
import {firebaseReadAccess,PROJECT} from '../cloud-readonly.mjs';
import {proposedControl,roomId} from '../ops.mjs';
import {runTransaction,readiness,assertBudget} from '../restart-2/ops.mjs';
import {QA_UIDS,VERSION,POLICY} from '../../../../../functions/postanalysis-direct/pilot-policy.mjs';
import {progressOf,safeAfterRevoke} from '../../../../../functions/postanalysis-direct/pilot-journal.mjs';
import {verify,provenance,OUT,RESTART2,ANCESTOR,BLOCKED,REVISION,RETIREMENT_SHA,CAP,NEW_RESERVE,hash} from './manifest.mjs';
export const C='postanalysis_direct_control/qa',B='postanalysis_control/qa_budget';
export const jobPath=id=>'postanalysis_direct_jobs/'+hash(id+'\0'+VERSION),consentPath=id=>'postanalysis_direct_consents/'+id;
export const APPROVAL={activate:'APROB-PILOT-DATAMESSAGE-0.035640',cleanup:'APROB-CURATARE-PILOT-DATAMESSAGE'};
const dec=v=>'integerValue'in v?Number(v.integerValue):'doubleValue'in v?v.doubleValue:'stringValue'in v?v.stringValue:'booleanValue'in v?v.booleanValue:'arrayValue'in v?(v.arrayValue.values||[]).map(dec):'mapValue'in v?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,dec(x)])):null;
const data=raw=>raw?Object.fromEntries(Object.entries(raw.fields||{}).map(([k,v])=>[k,dec(v)])):null;
function qaRoom(room){assert(room,'room-not-found');assert.equal(room.status,'ended','room-not-ended');assert.equal(room.encryptionMode,'e2ee-v1');assert.deepEqual([...room.participants].sort(),[...QA_UIDS].sort());}
export function assertAncestry({control,oldJob,oldConsents,manifest}){
 assert.deepEqual(control,manifest.retiredControl,'retired-policy-changed');assert.equal(control.enabled,false);
 assert.equal(control.roomId,ANCESTOR);assert.equal(control.retiredByManifestSha256,RETIREMENT_SHA);
 assert(oldJob?.cancelled===true&&oldJob.state==='cancelled'&&oldJob.retiredWithoutDispatch===true&&oldJob.dispatched===0,'ancestor-tombstone-required');
 assert.equal(oldJob.replacementManifestSha256,RETIREMENT_SHA);assert.equal(oldConsents?.revoked,true);assert.deepEqual(oldConsents.grants,{});
}
export function activationPlan({control,oldJob,oldConsents,blockedJob,blockedConsents,budget,room,job,consents,newRoomId,manifest,manifestSha256,at,chromeDigest,codexDigest}){
 roomId(newRoomId);assert(![ANCESTOR,BLOCKED].includes(newRoomId),'old-room-not-eligible');qaRoom(room);assertBudget(budget);
 assert.equal(room.messageCount,12,'exactly-12-messages-required');assert.equal(room.encryptedMessageCount,12);
 assert(/^[a-f0-9]{64}$/.test(chromeDigest||'')&&/^[a-f0-9]{64}$/.test(codexDigest||''),'both-independent-digests-required');
 assert.equal(chromeDigest,codexDigest,'independent-digests-differ-stop');
 const approvalId='direct-qa-restart-3-'+manifestSha256.slice(0,16)+'-'+newRoomId;
 if(control?.roomId===newRoomId&&control.approvalId===approvalId){
  assert.equal(control.replacementManifestSha256,manifestSha256);assert.equal(control.transportRevision,REVISION);
  assert.equal(control.ownerObservedDigest,chromeDigest);assert.equal(control.enabled,true,'retired-approval-never-reactivated');
  return{already:true,documents:[]};
 }
 assertAncestry({control,oldJob,oldConsents,manifest});
 assert.equal(blockedJob,null,'previous-blocked-room-has-job');assert.equal(blockedConsents,null,'previous-blocked-room-has-consent');
 assert.equal(job,null,'new-room-has-job-no-restart');assert.equal(consents,null,'new-room-has-consent');
 assert(Number.isSafeInteger(room.createdAtMs)&&room.createdAtMs>=manifest.controls.newRoomCreatedNotBeforeMs,'room-must-be-new-after-manifest');
 assert(room.createdAtMs<=at,'room-clock-invalid');
 return{documents:[[C,{...proposedControl(newRoomId,approvalId,at),replacementOfRoomId:ANCESTOR,replacementManifestSha256:manifestSha256,retirementManifestSha256:RETIREMENT_SHA,transportRevision:REVISION,ownerObservedDigest:chromeDigest}],
  [consentPath(newRoomId),{policy:POLICY,profile:manifest.profile,approvalId,revoked:false,grants:{}}]]};
}
export function cleanupPlan({control,job,consents,room,manifestSha256}){
 assert.equal(control?.roomId,room);assert.equal(control.replacementManifestSha256,manifestSha256);const keep={};
 for(const k of ['version','profile','reservedMicroUSD','approvalId','expiresAtMs','metering','knownCostMicroUSD','costUnknown','dispatched','startedAtMs','accountedOverrunMicroUSD'])if(job?.[k]!==undefined)keep[k]=job[k];
 if(job?.requestProgress)keep.requestProgress=safeAfterRevoke(job.requestProgress);
 return{documents:[[jobPath(room),{...keep,state:'cancelled',cancelled:true,envelopes:null}],[consentPath(room),{revoked:true,grants:{}}],[C,{...control,enabled:false}]]};
}
function apiFor(token,fetchImpl){const base='https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents';return async(suffix,body)=>{
 const url=suffix.startsWith('https://')?suffix:base+suffix;
 assert(url.startsWith(base)||url===endpointUrl,'url-outside-owner-operation-scope');
 const r=await fetchImpl(url,{method:body===undefined?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(30000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 if(r.status===404&&body===undefined)return null;if(!r.ok)throw Error('pilot-owner-cloud-http-'+r.status);return r.status===204?{}:r.json();
};}
const endpointUrl='https://cloudfunctions.googleapis.com/v2/projects/'+PROJECT+'/locations/us-central1/functions/postanalyseDirectQaPilot';
async function endpoint(api){const r=await api(endpointUrl);return{state:r?.state??null,updateTime:r?.updateTime??null,build:r?.buildConfig?.build??null,timeoutSeconds:r?.serviceConfig?.timeoutSeconds??null,maxInstances:r?.serviceConfig?.maxInstanceCount??null};}
async function preflight(api){
 const paths=[C,B,jobPath(ANCESTOR),consentPath(ANCESTOR),'conversation_sessions/'+BLOCKED,jobPath(BLOCKED),consentPath(BLOCKED)];
 const [control,budget,ancestorJob,ancestorConsents,blockedRoom,blockedJob,blockedConsents]=await Promise.all(paths.map(async p=>data(await api('/'+p))));
 const grants=[];for(const uid of QA_UIDS)for(const collection of ['conversation_v2_pilots','conversation_e2ee_pilots']){const g=data(await api('/'+collection+'/'+uid));grants.push({uid,collection,expiresAtMs:g?.expiresAtMs??null,validNow:g?.uid===uid&&g.schemaVersion===1&&g.enabled===true&&g.expiresAtMs>Date.now()});}
 const r=blockedRoom;return{at:new Date().toISOString(),project:PROJECT,control,budget,ancestorJob:ancestorJob?{state:ancestorJob.state,cancelled:ancestorJob.cancelled,retiredWithoutDispatch:ancestorJob.retiredWithoutDispatch,dispatched:ancestorJob.dispatched,replacementManifestSha256:ancestorJob.replacementManifestSha256}:null,ancestorConsents:ancestorConsents?{revoked:ancestorConsents.revoked,grants:ancestorConsents.grants}:null,blockedRoom:r?{status:r.status,messageCount:r.messageCount,encryptedMessageCount:r.encryptedMessageCount,encryptionMode:r.encryptionMode,createdAtMs:r.createdAtMs,participants:r.participants}:null,blockedJob:blockedJob?{state:blockedJob.state,exists:true}:null,blockedConsents:blockedConsents?{exists:true}:null,callable:await endpoint(api),grants,mutations:0,providerCalls:0};
}
export async function operate(action,{approval,room,chromeDigest,codexDigest,getToken=firebaseReadAccess,fetchImpl=fetch}={}){
 assert(['verify','preflight','status','ready',...Object.keys(APPROVAL)].includes(action),'owner-action-not-supported');
 if(APPROVAL[action])assert.equal(approval,APPROVAL[action],'explicit-owner-approval-required-before-cloud-access');
 if(action==='verify'){const v=await verify();return{verified:true,manifestSha256:v.manifestSha256,runCapMicroUSD:NEW_RESERVE,cumulativeCapMicroUSD:CAP,paidCalls:0};}
 const v=action==='preflight'?(await provenance(),null):await verify({allowExpired:action!=='activate'});
 const api=apiFor(await getToken(),fetchImpl);await mkdir(OUT,{recursive:true});
 if(action==='preflight'){const r=await preflight(api);await writeFile(join(OUT,'cloud-before.json'),JSON.stringify(r,null,2)+'\n',{flag:'wx'});return r;}
 roomId(room);assert(![ANCESTOR,BLOCKED].includes(room),'old-room-not-eligible');
 const receipt=async x=>{const r={at:new Date().toISOString(),action,manifestSha256:v.manifestSha256,project:PROJECT,roomId:room,...x,noProviderCall:true};await writeFile(join(OUT,action+'-'+Date.now()+'.json'),JSON.stringify(r,null,2)+'\n',{flag:'wx'});return r;};
 if(action==='status'||action==='ready'){
  const cfg=data(await api('/'+C));assert.equal(cfg?.roomId,room);assert.equal(cfg.replacementManifestSha256,v.manifestSha256);
  qaRoom(data(await api('/conversation_sessions/'+room)));
  const [j,s,b]=await Promise.all([api('/'+jobPath(room)),api('/'+consentPath(room)),api('/'+B)]),job=data(j),cons=data(s);
  const grants=QA_UIDS.map(uid=>({uid,granted:cons?.grants?.[uid]?.external===true&&cons?.grants?.[uid]?.fictional===true,digest:cons?.grants?.[uid]?.digest??null,appCheckAppId:cons?.grants?.[uid]?.appCheckAppId??null,current:cons?.grants?.[uid]?.expiresAtMs>Date.now()}));
  const ready=readiness({job,control:cfg,consent:cons,grants,roomId:room,profile:v.manifest.profile});
  const matchesOwnerDigest=grants.every(g=>g.digest===cfg.ownerObservedDigest);
  return receipt({control:{roomId:cfg.roomId,enabled:cfg.enabled,current:cfg.approvalExpiresAtMs>Date.now(),transportRevision:cfg.transportRevision},budget:data(b),state:job?.state||'not-created',progress:progressOf(job?.requestProgress),grants,...ready,matchesOwnerDigest,readyForManualStart:ready.readyForManualStart&&matchesOwnerDigest,finalCallableAccessRecheckRequired:true,knownCostMicroUSD:job?.knownCostMicroUSD??null,costUnknown:job?.costUnknown??null});
 }
 if(action==='activate')assert.deepEqual(await endpoint(api),v.manifest.callable,'deployed-callable-changed');
 // Preserve locks from earlier operations; never work around an unknown commit.
 for(const dir of [RESTART2]){try{await readFile(join(dir,'owner-operation.lock'));throw Error('prior-owner-operation-uncertain-stop');}catch(e){if(e.code!=='ENOENT')throw e;}}
 const lock=join(OUT,'owner-operation.lock');let handle,uncertain=false;
 try{
  handle=await open(lock,'wx');await handle.writeFile(JSON.stringify({action,room,at:new Date().toISOString()}));
  const result=await runTransaction(api,async read=>{
   const control=await read(C),budget=await read(B);
   if(action==='activate'){
    for(const uid of QA_UIDS)for(const collection of ['conversation_v2_pilots','conversation_e2ee_pilots']){const g=await read(collection+'/'+uid);assert(g?.uid===uid&&g.schemaVersion===1&&g.enabled===true&&g.expiresAtMs>Date.now()+510000,'qa-grant-not-current-for-job');}
    return activationPlan({control,budget,oldJob:await read(jobPath(ANCESTOR)),oldConsents:await read(consentPath(ANCESTOR)),blockedJob:await read(jobPath(BLOCKED)),blockedConsents:await read(consentPath(BLOCKED)),room:await read('conversation_sessions/'+room),job:await read(jobPath(room)),consents:await read(consentPath(room)),newRoomId:room,...v,at:Date.now(),chromeDigest,codexDigest});
   }
   qaRoom(await read('conversation_sessions/'+room));return cleanupPlan({control,job:await read(jobPath(room)),consents:await read(consentPath(room)),room,manifestSha256:v.manifestSha256});
  });
  return receipt({...result,manualUiStartStillRequired:action==='activate',reservesReleased:false});
 }catch(e){uncertain=Boolean(e.mutationOutcome);if(uncertain)await receipt({mutationOutcome:e.mutationOutcome,automaticRetry:false}).catch(()=>{});throw e;}
 finally{await handle?.close();if(handle&&!uncertain)await unlink(lock);}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const val=n=>process.argv[process.argv.indexOf(n)+1];
 try{console.log(JSON.stringify(await operate(process.argv[2],{approval:process.argv.includes('--approval')?val('--approval'):null,room:process.argv.includes('--room')?val('--room'):null,chromeDigest:process.argv.includes('--chrome-digest')?val('--chrome-digest'):null,codexDigest:process.argv.includes('--codex-digest')?val('--codex-digest'):null})));}
 catch(e){console.error(e.mutationOutcome||(/^[a-z0-9 _.:/-]+$/i.test(e.message)?e.message:'owner-operation-failed-no-secret-logged'));process.exitCode=1;}
}
