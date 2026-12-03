// Owner-run operations. No DeepInfra request exists here. Mutations require exact scope flags.
import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {spawnSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';import {resolve,join} from 'node:path';import {fileURLToPath} from 'node:url';
import {firebaseReadAccess,PROJECT} from './cloud-readonly.mjs';import {OUT,PRIOR,CAP,NEW_RESERVE,sha,verifyPrepared} from './prepare-real.mjs';
import {PROFILE} from '../../../../functions/postanalysis-direct/profile.mjs';import {POLICY,VERSION,QA_UIDS} from '../../../../functions/postanalysis-direct/pilot-policy.mjs';import {safeAfterRevoke,progressOf} from '../../../../functions/postanalysis-direct/pilot-journal.mjs';
const req=createRequire(import.meta.url),arg=name=>process.argv[process.argv.indexOf(name)+1];
const cli=()=>{try{return req.resolve('firebase-tools/lib/bin/firebase.js');}catch{return 'C:/Users/MIHAI/AppData/Roaming/npm/node_modules/firebase-tools/lib/bin/firebase.js';}};
export const roomId=id=>{assert(typeof id==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(id),'actual-qa-room-id-required');return id;};
const value=x=>typeof x==='boolean'?{booleanValue:x}:Number.isSafeInteger(x)?{integerValue:String(x)}:typeof x==='number'?{doubleValue:x}:typeof x==='string'?{stringValue:x}:Array.isArray(x)?{arrayValue:{values:x.map(value)}}:x===null?{nullValue:null}:{mapValue:{fields:fields(x)}};
const fields=x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,value(v)]));
const decoded=v=>'integerValue'in v?Number(v.integerValue):'doubleValue'in v?v.doubleValue:'stringValue'in v?v.stringValue:'booleanValue'in v?v.booleanValue:'arrayValue'in v?(v.arrayValue.values||[]).map(decoded):'mapValue'in v?decode(v.mapValue.fields):null;
const decode=f=>Object.fromEntries(Object.entries(f||{}).map(([k,v])=>[k,decoded(v)]));
export function proposedControl(id,approvalId,at=Date.now()){return{enabled:true,qaOnly:true,policy:POLICY,profile:PROFILE.version,allowedUids:QA_UIDS,roomId:roomId(id),maxContributions:12,maxMessages:12,maxInputGuard:16384,providerTimeoutMs:390000,totalTimeoutMs:510000,runCapMicroUSD:NEW_RESERVE,cumulativeCapMicroUSD:CAP,historicalFloorMicroUSD:PRIOR,consentLifetimeMs:3600000,deliveryLifetimeMs:3600000,inputUSDPerMillion:.10,outputUSDPerMillion:.32,reserveFactor:1.25,approvalExpiresAtMs:at+3600000,approvalId};}
export async function operate(action,{approval,room}={}){
 if(action==='verify'){const m=await verifyPrepared();return{verified:true,manifestSha256:(await readFile(join(OUT,'manifest.sha256'),'utf8')).trim(),model:m.model,profile:m.profile,newReserveMicroUSD:NEW_RESERVE,cumulativeCapMicroUSD:CAP,paidCalls:0};}
 const approvals={'create-secret':'APROB-CREARE-SECRET-BACKEND','renew-grants':'APROB-4-GRANTURI-QA-48H',deploy:'APROB-DEPLOY-DOAR-PILOT',activate:'APROB-PROBA-0.035640',cleanup:'APROB-CURATARE-ACEASTA-CAMERA'};
 if(action!=='status'){assert(Object.hasOwn(approvals,action),'unknown-owner-operation');assert.equal(approval,approvals[action],'explicit-owner-approval-required-before-cloud-access');}
 const m=await verifyPrepared({allowExpired:action==='status'||action==='cleanup'});const token=await firebaseReadAccess();
 async function api(url,body){const r=await fetch(url,{method:body?'POST':'GET',signal:AbortSignal.timeout(30000),redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});if(r.status===404)return null;if(!r.ok)throw Error('cloud-http-'+r.status);return r.status===204?{}:r.json();}
 const base='https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents';
 const doc=p=>api(base+'/'+p),write=(path,old,newFields,replace=false)=>({update:{name:'projects/'+PROJECT+'/databases/(default)/documents/'+path,fields:{...(replace?{}:old?.fields||{}),...fields(newFields)}},currentDocument:old?{updateTime:old.updateTime}:{exists:false}});
 const commit=writes=>api(base+':commit',{writes});
 const receipt=async(name,data)=>{await writeFile(join(OUT,name),JSON.stringify({at:new Date().toISOString(),action,project:PROJECT,manifestSha256:(await readFile(join(OUT,'manifest.sha256'),'utf8')).trim(),...data},null,2));return data;};
 if(action==='create-secret'){
  assert.equal(approval,'APROB-CREARE-SECRET-BACKEND');
  const secret='https://secretmanager.googleapis.com/v1/projects/'+PROJECT+'/secrets/DEEPINFRA_API_KEY';
  assert.equal(await api(secret),null,'secret-already-exists-do-not-rotate');
  const input=process.env.DEEPINFRA_SETUP_VALUE;assert(input?.trim(),'owner-must-provide-value-in-local-secure-prompt');
  delete process.env.DEEPINFRA_SETUP_VALUE;
  // Direct Secret Manager REST avoids CLI debug logging of the base64 secret payload.
  // No retries: a partial setup is a blocker, not authority to rotate or add another version.
  await api('https://secretmanager.googleapis.com/v1/projects/'+PROJECT+'/secrets?secretId=DEEPINFRA_API_KEY',{replication:{automatic:{}}});
  const version=await api(secret+':addVersion',{payload:{data:Buffer.from(input).toString('base64')}});
  assert.equal(version?.state,'ENABLED','secret-version-not-ready-no-auto-retry');
  return receipt('secret-created.json',{created:true,valueLogged:false,secretName:'DEEPINFRA_API_KEY',redeployAll:false});
 }
 if(action==='renew-grants'){
  assert.equal(approval,'APROB-4-GRANTURI-QA-48H');const expires=Date.now()+48*3600000,writes=[],before=[];
  for(const uid of QA_UIDS)for(const collection of ['conversation_v2_pilots','conversation_e2ee_pilots']){const path=collection+'/'+uid,old=await doc(path),v=decode(old?.fields);before.push({path,priorFields:old?.fields||null});writes.push(write(path,old,{schemaVersion:1,uid,enabled:true,expiresAtMs:Math.max(v.expiresAtMs||0,expires)}));}
  await commit(writes);return receipt('grants-renewed.json',{documents:4,minimumExpiresAtMs:expires,before,globalActivationChanged:false});
 }
 if(action==='deploy'){
  assert.equal(approval,'APROB-DEPLOY-DOAR-PILOT');const version=await api('https://secretmanager.googleapis.com/v1/projects/'+PROJECT+'/secrets/DEEPINFRA_API_KEY/versions/latest');assert.equal(version?.state,'ENABLED','backend-secret-not-ready');
  // No --force, no Hosting/rules, and only this named function from an isolated source tree.
  const r=spawnSync(process.execPath,[cli(),'deploy','--config',join(OUT,'deploy/firebase.json'),'--project',PROJECT,'--only','functions:postanalyseDirectQaPilot','--non-interactive'],{cwd:join(OUT,'deploy'),stdio:'inherit',windowsHide:true});assert.equal(r.status,0,'targeted-deploy-failed-no-auto-retry');
  return receipt('deploy-receipt.json',{target:m.targetFunction,completed:true,otherFunctionsSelected:false});
 }
 roomId(room);const roomDoc=await doc('conversation_sessions/'+room),r=decode(roomDoc?.fields);
 assert.equal(r.encryptionMode,'e2ee-v1','e2ee-qa-room-required');assert.deepEqual([...(r.participants||[])].sort(),[...QA_UIDS].sort(),'only-two-approved-qa-accounts');
 if(action==='activate'){
  assert.equal(approval,'APROB-PROBA-0.035640');
  const endpoint=await api('https://cloudfunctions.googleapis.com/v2/projects/'+PROJECT+'/locations/us-central1/functions/postanalyseDirectQaPilot');assert.equal(endpoint?.state,'ACTIVE','targeted-callable-not-active');
  const cfg=await doc('postanalysis_direct_control/qa');assert.equal(cfg,null,'trial-already-configured-no-auto-rearm');
  const budget=await doc('postanalysis_control/qa_budget'),b=decode(budget?.fields);
  if(budget){assert([PRIOR,CAP].includes(b.capMicroUSD),'cloud-ledger-cap-changed');assert(Number.isSafeInteger(b.reservedMicroUSD)&&b.reservedMicroUSD>=PRIOR&&b.reservedMicroUSD+NEW_RESERVE<=CAP,'cloud-ledger-reservations-changed');}
  const approvalId='direct-qa-'+sha(await readFile(join(OUT,'manifest.json'))).slice(0,16)+'-'+room;
  const control=proposedControl(room,approvalId);
  await commit([write('postanalysis_control/qa_budget',budget,{capMicroUSD:CAP,reservedMicroUSD:budget?b.reservedMicroUSD:PRIOR}),write('postanalysis_direct_control/qa',null,control)]);
  return receipt('activation-approved.json',{roomId:room,control,maximumNewDeepInfraMicroUSD:NEW_RESERVE,manualUiStartStillRequired:true,paidCallsStarted:0});
 }
 const jid=sha(room+'\0'+VERSION),path='postanalysis_direct_jobs/'+jid,jobDoc=await doc(path),j=decode(jobDoc?.fields),cons=await doc('postanalysis_direct_consents/'+room),c=decode(cons?.fields);
 if(action==='status')return receipt('status-'+Date.now()+'.json',{roomId:room,state:j.state||'not-created',reason:j.reason||null,progress:progressOf(j.requestProgress),knownCostMicroUSD:j.knownCostMicroUSD??null,costUnknown:j.costUnknown??null,metering:j.metering||[],encryptedDeliveryPresent:Boolean(j.envelopes),grants:QA_UIDS.map(uid=>({uid,granted:c.grants?.[uid]?.fictional===true&&c.grants?.[uid]?.external===true,appCheckAppId:c.grants?.[uid]?.appCheckAppId??null,digest:c.grants?.[uid]?.digest??null,expiresAtMs:c.grants?.[uid]?.expiresAtMs??null})),noProviderCall:true});
 if(action==='cleanup'){
  assert.equal(approval,'APROB-CURATARE-ACEASTA-CAMERA');const cfgDoc=await doc('postanalysis_direct_control/qa'),cfg=decode(cfgDoc?.fields);assert.equal(cfg.roomId,room,'cleanup-room-not-approved');
  const keep={};for(const k of ['version','profile','reservedMicroUSD','approvalId','expiresAtMs','metering','knownCostMicroUSD','costUnknown','dispatched','startedAtMs','accountedOverrunMicroUSD'])if(j[k]!==undefined)keep[k]=j[k];
  if(j.requestProgress)keep.requestProgress=safeAfterRevoke(j.requestProgress);
  await commit([write(path,jobDoc,{...keep,state:'cancelled',cancelled:true,envelopes:null},true),write('postanalysis_direct_consents/'+room,cons,{revoked:true,grants:{}},true),write('postanalysis_direct_control/qa',cfgDoc,{enabled:false})]);
  return receipt('cleanup-receipt.json',{roomId:room,relayCleared:true,snapshotFingerprintsCleared:true,consentKeysCleared:true,policyDisabled:true,reservationsRetained:true,localBrowserDeletionStillRequired:true,limits:'No retraction of previously copied/decrypted results; no secure physical overwrite guarantee.'});
 }
 throw Error('unknown-owner-operation');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const action=process.argv[2];try{console.log(JSON.stringify(await operate(action,{approval:process.argv.includes('--approval')?arg('--approval'):null,room:process.argv.includes('--room')?arg('--room'):null})));}catch(e){console.error(/^[A-Za-z0-9 _.-]+$/.test(e.message)?e.message:'owner-operation-failed-no-secret-logged');process.exitCode=1;}
}
