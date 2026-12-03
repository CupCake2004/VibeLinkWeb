// Owner-only metadata operations. There is no DeepInfra transport or inference action here.
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir,open,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
import {firebaseReadAccess,PROJECT} from '../cloud-readonly.mjs';import {proposedControl,roomId} from '../ops.mjs';
import {runTransaction,readiness} from '../restart-2/ops.mjs';import {cleanupPlan,jobPath,consentPath,C,B} from '../restart-3/ops.mjs';
import {QA_UIDS,POLICY} from '../../../../../functions/postanalysis-direct/pilot-policy.mjs';
import {progressOf} from '../../../../../functions/postanalysis-direct/pilot-journal.mjs';
import {history,verify,OUT,PRIOR_ROOM,RUN_CAP} from './prepare.mjs';
export const APPROVAL={deploy:'APROB-DEPLOY-CHECKPOINT-20M',activate:'APROB-CAMERA-CHECKPOINT-0.035640',cleanup:'APROB-CURATARE-CHECKPOINT',cleanupOld:'APROB-CURATARE-PROBA-PARTIALA'};
const dec=v=>'integerValue'in v?Number(v.integerValue):'doubleValue'in v?v.doubleValue:'stringValue'in v?v.stringValue:'booleanValue'in v?v.booleanValue:'arrayValue'in v?(v.arrayValue.values||[]).map(dec):'mapValue'in v?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,v])=>[k,dec(v)])):null;
const data=r=>r?Object.fromEntries(Object.entries(r.fields||{}).map(([k,v])=>[k,dec(v)])):null;
const endpointUrl='https://cloudfunctions.googleapis.com/v2/projects/'+PROJECT+'/locations/us-central1/functions/postanalyseDirectQaPilot';
function apiFor(token,fetchImpl){const base='https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents';return async(suffix,body)=>{const url=suffix.startsWith('https://')?suffix:base+suffix;assert(url.startsWith(base)||url===endpointUrl,'owner-operation-url-outside-scope');const r=await fetchImpl(url,{method:body===undefined?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(30000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});if(r.status===404&&body===undefined)return null;if(!r.ok)throw Error('owner-cloud-http-'+r.status);return r.status===204?{}:r.json();};}
async function endpoint(api){const r=await api(endpointUrl);return{state:r?.state??null,updateTime:r?.updateTime??null,build:r?.buildConfig?.build??null,timeoutSeconds:r?.serviceConfig?.timeoutSeconds??null,maxInstances:r?.serviceConfig?.maxInstanceCount??null};}
function qaRoom(r){assert(r&&r.status==='ended'&&r.encryptionMode==='e2ee-v1','ended-e2ee-room-required');assert.deepEqual([...r.participants].sort(),[...QA_UIDS].sort());assert.equal(r.messageCount,12);assert.equal(r.encryptedMessageCount,12);}
export function activationPlan({control,budget,oldJob,room,job,consent,id,chromeDigest,codexDigest,manifest,manifestSha256,prior,at}){
 roomId(id);assert.notEqual(id,PRIOR_ROOM);qaRoom(room);assert(/^[a-f0-9]{64}$/.test(chromeDigest||''));assert.equal(chromeDigest,codexDigest,'independent-snapshot-digests-differ');
 const approvalId='direct-qa-checkpoint-'+manifestSha256.slice(0,16)+'-'+id;
 if(control?.roomId===id&&control.approvalId===approvalId){assert.equal(control.enabled,true);assert.equal(control.replacementManifestSha256,manifestSha256);assert.equal(control.ownerObservedDigest,chromeDigest);assert.equal(budget.capMicroUSD,manifest.budget.proposedCapMicroUSD);return{already:true,documents:[]};}
 assert.deepEqual(control,prior.control,'prior-control-changed');assert.deepEqual(budget,prior.budget,'budget-changed-stop');assert.deepEqual(oldJob,prior.job,'prior-partial-job-changed');
 assert.equal(job,null,'new-room-has-job');assert.equal(consent,null,'new-room-has-consent');assert(Number.isSafeInteger(room.createdAtMs)&&room.createdAtMs>=manifest.protocol.newRoomCreatedNotBeforeMs&&room.createdAtMs<=at,'room-not-new-after-manifest');
 const next={...proposedControl(id,approvalId,at),totalTimeoutMs:manifest.timing.jobMs,providerTimeoutMs:manifest.timing.providerMs,historicalFloorMicroUSD:budget.reservedMicroUSD,cumulativeCapMicroUSD:manifest.budget.proposedCapMicroUSD,runCapMicroUSD:RUN_CAP,transportRevision:'direct-pilot-datamessage-1',checkpointRevision:'direct-pilot-checkpoint-1',replacementOfRoomId:PRIOR_ROOM,replacementManifestSha256:manifestSha256,ownerObservedDigest:chromeDigest};
 return{documents:[[C,next],[B,{...budget,capMicroUSD:manifest.budget.proposedCapMicroUSD}],[consentPath(id),{policy:POLICY,profile:manifest.profile,approvalId,revoked:false,grants:{}}]]};
}
function noPlaintext(value){if(value&&typeof value==='object')for(const [k,v]of Object.entries(value)){assert(!['source','messages','analysis','rawReplies','rawEnvelope','transcript','body'].includes(k),'unexpected-plaintext-in-job');noPlaintext(v);}}
export async function operate(action,{approval,room,chromeDigest,codexDigest,getToken=firebaseReadAccess,fetchImpl=fetch,spawn=spawnSync}={}){
 assert(['preflight','verify','status','ready',...Object.keys(APPROVAL)].includes(action),'owner-action-not-supported');if(APPROVAL[action])assert.equal(approval,APPROVAL[action],'explicit-owner-approval-required-before-credentials');
 if(action==='verify'){const v=await verify();return{verified:true,manifestSha256:v.manifestSha256,paidCalls:0,deploys:0};}
 const v=action==='preflight'?(await history(),null):await verify({allowExpired:['status','ready','cleanup','cleanupOld'].includes(action)});
 const api=apiFor(await getToken(),fetchImpl);await mkdir(OUT,{recursive:true});
 if(action==='preflight'){
  const paths=[C,B,jobPath(PRIOR_ROOM),consentPath(PRIOR_ROOM)],rows=await Promise.all(paths.map(async p=>data(await api('/'+p))));const grants=[];
  for(const uid of QA_UIDS)for(const collection of ['conversation_v2_pilots','conversation_e2ee_pilots']){const g=data(await api('/'+collection+'/'+uid));grants.push({uid,collection,valid:g?.uid===uid&&g.enabled===true&&g.schemaVersion===1&&g.expiresAtMs>Date.now(),expiresAtMs:g?.expiresAtMs??null});}
  const [control,budget,job,consents]=rows;noPlaintext(job);const r={at:new Date().toISOString(),project:PROJECT,control,budget,job,consents,grants,callable:await endpoint(api),mutations:0,providerCalls:0};await writeFile(join(OUT,'cloud-before.json'),JSON.stringify(r,null,2)+'\n',{flag:'wx'});return{saved:true,privateEncryptedArchive:true,state:job?.state,progress:progressOf(job?.requestProgress),budget,grants,callable:r.callable,mutations:0,providerCalls:0};
 }
 const {manifest:m,manifestSha256:sha}=v,prior=JSON.parse(await readFile(m.cloudBefore.path));
 const receipt=async x=>{const r={at:new Date().toISOString(),action,manifestSha256:sha,roomId:room||null,...x,noProviderCall:true};await writeFile(join(OUT,action+'-'+Date.now()+'.json'),JSON.stringify(r,null,2)+'\n',{flag:'wx'});return r;};
 if(action==='status'||action==='ready'){
  roomId(room);const control=data(await api('/'+C));assert(room===PRIOR_ROOM||control?.roomId===room&&control.replacementManifestSha256===sha,'room-outside-approved-scope');const [job,consent,budget]=await Promise.all([jobPath(room),consentPath(room),B].map(async p=>data(await api('/'+p))));
  const grants=QA_UIDS.map(uid=>({uid,current:consent?.grants?.[uid]?.expiresAtMs>Date.now(),granted:consent?.grants?.[uid]?.external===true&&consent?.grants?.[uid]?.fictional===true,digest:consent?.grants?.[uid]?.digest??null,appCheckAppId:consent?.grants?.[uid]?.appCheckAppId??null}));
  const r=readiness({job,control,consent,grants,roomId:room,profile:m.profile}),fullLease=control?.approvalExpiresAtMs>Date.now()+m.timing.jobMs,matchesOwnerDigest=grants.every(g=>g.digest===control?.ownerObservedDigest);
  return receipt({state:job?.state||'not-created',progress:progressOf(job?.requestProgress),budget,grants,sameDigest:r.sameDigest,matchesOwnerDigest,readyForManualStart:room!==PRIOR_ROOM&&r.readyForManualStart&&fullLease&&matchesOwnerDigest,knownCostMicroUSD:job?.knownCostMicroUSD??null,costUnknown:job?.costUnknown??null,finalCallableAuthAppCheckRecheckRequired:true});
 }
 const lock=join(OUT,'owner-operation.lock');let handle,uncertain=false;
 try{
  handle=await open(lock,'wx');await handle.writeFile(JSON.stringify({action,room,at:new Date().toISOString()}));
  if(action==='deploy'){
   try{await readFile(join(OUT,'deployment-receipt.json'));throw Error('deployment-already-recorded-no-redeploy');}catch(e){if(e.code!=='ENOENT')throw e;}
   assert.deepEqual(await endpoint(api),m.priorCallable,'existing-deployment-changed');uncertain=true;
   const cli='C:/Users/MIHAI/AppData/Roaming/npm/node_modules/firebase-tools/lib/bin/firebase.js';
   const r=spawn(process.execPath,[cli,'deploy','--config',join(OUT,'deploy/firebase.json'),'--project',PROJECT,'--only','functions:postanalyseDirectQaPilot','--non-interactive'],{cwd:join(OUT,'deploy'),stdio:'inherit',windowsHide:true});assert.equal(r.status,0,'targeted-deploy-outcome-check-no-retry');const deployed=await endpoint(api);assert.equal(deployed.state,'ACTIVE');assert.equal(deployed.timeoutSeconds,1230);assert.equal(deployed.maxInstances,1);
   await writeFile(join(OUT,'deployment-receipt.json'),JSON.stringify({at:new Date().toISOString(),manifestSha256:sha,callable:deployed,only:'postanalyseDirectQaPilot',providerCalls:0},null,2)+'\n',{flag:'wx'});uncertain=false;return receipt({deployed:true,callable:deployed,globalActivation:false});
  }
  roomId(room);if(action==='activate'){const deployment=JSON.parse(await readFile(join(OUT,'deployment-receipt.json')));assert.equal(deployment.manifestSha256,sha);assert.deepEqual(await endpoint(api),deployment.callable,'deployed-callable-changed');}
  const r=await runTransaction(api,async read=>{
   const control=await read(C),budget=await read(B);
   if(action==='activate'){
    for(const uid of QA_UIDS)for(const collection of ['conversation_v2_pilots','conversation_e2ee_pilots']){const g=await read(collection+'/'+uid);assert(g?.uid===uid&&g.schemaVersion===1&&g.enabled===true&&g.expiresAtMs>Date.now()+m.timing.jobMs,'qa-grant-not-valid-for-job');}
    return activationPlan({control,budget,oldJob:await read(jobPath(PRIOR_ROOM)),room:await read('conversation_sessions/'+room),job:await read(jobPath(room)),consent:await read(consentPath(room)),id:room,chromeDigest,codexDigest,...v,prior,at:Date.now()});
   }
   if(action==='cleanupOld'){
    assert.equal(room,PRIOR_ROOM);const oldJob=await read(jobPath(room));await read(consentPath(room));assert(oldJob,'prior-job-missing');
    const fake={roomId:room,replacementManifestSha256:sha,enabled:false},p=cleanupPlan({control:fake,job:oldJob,room,manifestSha256:sha});p.documents=p.documents.filter(([p])=>p!==C);
    if(control?.roomId===PRIOR_ROOM)p.documents.push([C,{...control,enabled:false}]);return p;
   }
   assert.notEqual(room,PRIOR_ROOM);const job=await read(jobPath(room));await read(consentPath(room));return cleanupPlan({control,job,room,manifestSha256:sha});
  });
  return receipt({...r,reservationsReleased:false,manualStartStillRequired:action==='activate'});
 }catch(e){uncertain=uncertain||Boolean(e.mutationOutcome);if(uncertain)await receipt({mutationOutcome:e.mutationOutcome||'deployment-outcome-unknown',automaticRetry:false}).catch(()=>{});throw e;}
 finally{await handle?.close();if(handle&&!uncertain)await unlink(lock);}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const val=n=>process.argv[process.argv.indexOf(n)+1];try{console.log(JSON.stringify(await operate(process.argv[2],{approval:process.argv.includes('--approval')?val('--approval'):null,room:process.argv.includes('--room')?val('--room'):null,chromeDigest:process.argv.includes('--chrome-digest')?val('--chrome-digest'):null,codexDigest:process.argv.includes('--codex-digest')?val('--codex-digest'):null})));}catch(e){console.error(e.mutationOutcome||(/^[a-z0-9 _.:/-]+$/i.test(e.message)?e.message:'owner-operation-failed-no-secret-logged'));process.exitCode=1;}}
