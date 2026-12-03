import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import {PROJECT,APP_ID,ORIGIN,accounts,TRIAL,MODE,WINDOW_MS,RULES_SHA,lines,functions} from './device-observation-live-scenario.mjs';
import {createDeviceObservationDiagnosticServer} from './device-observation-live-server-diagnostic.mjs';
import {connectDeviceLiveCloud} from './device-observation-live-cloud.mjs';
const self=fileURLToPath(import.meta.url),root=fileURLToPath(new URL('../../../../',import.meta.url));
const runId='analysis-v1-device-observations-history-guard-1';
const directory=join(root,'output/private-evaluation/2026-11-30-device-observations-live-qa-v4');
const manifestPath=join(directory,'manifest.json'),run=join(directory,'run-1'),receiptPath=join(run,'activation.json');
const priorDir='output/private-evaluation/2026-11-29-device-observations-live-qa-v3';
const previousReportPath=priorDir+'/run-1/result.json';
const hash=x=>createHash('sha256').update(x).digest('hex');
const need=(x,code)=>{if(!x)throw Object.assign(Error(code),{code});};
const cleanCode=e=>/^[a-z0-9/-]{1,90}$/i.test(e?.code??'')?e.code:'device-qa-operation-failed';
const put=(path,data)=>writeFile(path,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
const tools='tools/qa/deepinfra-postanalysis/v1-main/';
const pinned=[
 'frontend/app/structural-cloud-qa.mjs','frontend/app/app.html','frontend/app/app.entry.mjs','frontend/app/app.script.js',
 'frontend/home/chat-v2.script.js','frontend/home/home.script.js','frontend/home/home.html','frontend/login/firebase-config.js',
 'frontend/crypto/local-conversation-store.mjs','frontend/crypto/encrypted-conversation-session.mjs','frontend/crypto/direct-pilot-text.mjs',
 'frontend/crypto/firebase-conversation-e2ee-relay.mjs','frontend/crypto/conversation-e2ee-relay.mjs',
 'frontend/analysis/indicators/demonstrated-observations-v1.mjs','frontend/analysis/indicators/device-demonstrated-observations.mjs',
 'frontend/analysis/indicators/device-observations-online-qa.mjs',
 'functions/postanalysis-adaptive/attributed-facts-qa.mjs','functions/postanalysis-adaptive/evidence.mjs','functions/postanalysis-direct/profile.mjs',
 ...['device-observation-live-runner-history-guard.mjs','device-observation-live-scenario.mjs','device-observation-live-server.mjs',
  'device-observation-live-cloud.mjs','device-observation-live-audit-diagnostic.js',
  'device-observation-live-server-diagnostic.mjs','device-observation-live-browser-diagnostic.mjs',
  'structural-cloud-serve.mjs','structural-cloud-ops.mjs','structural-cloud-config.example.json',
  'verified-observations-invoker-lease.mjs','verified-observations-deployed-proof.mjs','verified-observations-cloud.firestore.rules'].map(x=>tools+x),
];
async function prepared(){
 const [oldBytes,previousManifest]=await Promise.all([readFile(join(root,previousReportPath)),readFile(join(root,priorDir,'manifest.json'))]);
 const prior=JSON.parse(oldBytes), oldPlan=JSON.parse(previousManifest);
 need(prior.project===PROJECT&&prior.trial===TRIAL&&prior.runId==='analysis-v1-device-observations-diagnostic-1'&&
  prior.manifestSha256===hash(previousManifest)&&prior.phase==='stopped'&&prior.failure?.stage==='room'&&prior.code==='network-audit-blocked'&&
  prior.revocation?.confirmed===true&&prior.revocation.oldEndpointClosed===true,'previous-device-qa-revocation-unconfirmed');
 need(JSON.stringify(oldPlan.allowedChatCallables)===JSON.stringify(functions),'device-qa-allowlist-changed');
 const homePath='frontend/home/home.script.js',home=await readFile(join(root,homePath),'utf8');
 const reversed=home.replace('import { structuralQaOrigin, deviceObservationsCloudQaRequested }','import { structuralQaOrigin }')
  .replace('if (!CHAT_V2_UI_ENABLED || !uid || deviceObservationsCloudQaRequested()) return;','if (!CHAT_V2_UI_ENABLED || !uid) return;');
 need(home!==reversed&&hash(reversed)===oldPlan.pinnedFiles.find(item=>item.path===homePath)?.sha256,
  'device-qa-home-change-outside-guard');
 const locked=await Promise.all(pinned.map(async path=>({path,sha256:hash(await readFile(join(root,path)))})));
 for(const item of locked)if(item.path!==homePath&&item.path!==tools+'device-observation-live-runner-history-guard.mjs'){
  need(item.sha256===oldPlan.pinnedFiles.find(x=>x.path===item.path)?.sha256,'device-qa-other-client-change');
 }
 const rules=await readFile(join(root,tools,'verified-observations-cloud.firestore.rules'),'utf8');
 need(hash(rules.replace(/\r\n/g,'\n'))===RULES_SHA,'device-qa-local-rules-sha-drift');
 return {version:'device-observations-real-e2ee-qa-4',runId,project:PROJECT,webAppId:APP_ID,localOrigin:ORIGIN,trial:TRIAL,
  previousAttempt:{path:previousReportPath,sha256:hash(oldBytes),manifestSha256:hash(previousManifest),revocationConfirmed:true},
  homeGuard:'skip only the optional conversation-history load on authenticated device observation QA startup and Home return',
  clientPublication:'loopback only, no Hosting',maxMinutes:WINDOW_MS/60000,approvedRulesSha256:RULES_SHA,
  maxRooms:1,maxConfirmedEncryptedMessages:2,chatDurationMinutes:15,participants:accounts.map(({uid,role})=>({uid,role})),
  messages:lines,maxModelCalls:0,modelReserveUSD:0,deploy:false,cloudGrantPaths:accounts.flatMap(({uid})=>
   ['v2','e2ee'].map(kind=>`conversation_${kind}_pilots/${uid}`)),
  cloudAuth:'one temporary random password per existing synthetic identity, disable and revoke sessions on closing',
  cloudIamWrites:0,cloudObservationEndpointCalls:0,allowedChatCallables:functions,requiredObservationCodes:{P1:[],P2:['offered-choice']},
  priorRoomPolicy:'membership must already be ended for both accounts; no close, repair or modification of old rooms',
  auditDiagnostic:{requiredBlocked:0,cspCountsSeparate:true,failureReport:'first stage, code, role and numeric category totals',
   noStored:['url','body','token','message','envelope'],stopGraceMs:2500,noRetry:true},
  verification3of3:false,
  proof:['both authenticated accounts read the new room and their own empty E2EE mailbox before draft and send are enabled',
   'peer-received and acked before end','sealed IndexedDB summary before/after browser reload with zero text records',
   'P1 room verified without observation and P2 only offered-choice','one encrypted send per role and no plaintext fixture markers in monitored requests',
   'two ciphertext operations, no plaintext documents, mailbox empty','restore all four grants and revoke both sessions'],
  pinnedFiles:locked,
 };
}
async function validateManifest(expectedHash,{fresh=false}={}){
 const bytes=await readFile(manifestPath);need(/^[a-f0-9]{64}$/.test(expectedHash??'')&&hash(bytes)===expectedHash,'manifest-hash-mismatch');
 if(fresh)need(bytes.equals(Buffer.from(JSON.stringify(await prepared(),null,2)+'\n')),'device-qa-client-or-scope-drift');
 return JSON.parse(bytes);
}
async function cleanupOnly(mode){
 const receipt=JSON.parse(await readFile(receiptPath,'utf8'));
 need(receipt.runId===runId,'device-qa-cleanup-receipt-invalid');
 await validateManifest(receipt.manifestSha256);
 if(mode==='--watchdog'){
  while(Date.now()<receipt.expiresAtMs){
   const finished=await readFile(join(run,'result.json'),'utf8').then(JSON.parse,()=>null);
   if(finished?.revocation?.confirmed)return;
   await sleep(Math.min(10000,Math.max(0,receipt.expiresAtMs-Date.now())));
  }
 }
 const cloud=await connectDeviceLiveCloud();
 try{
  const revocation=await cloud.close(receipt);
  const result={project:PROJECT,trial:TRIAL,runId,phase:mode.slice(2),revocation,modelCalls:0};
  await put(join(run,mode.slice(2)+'-result.json'),result);
  console.log(JSON.stringify(result));if(!revocation.confirmed)process.exitCode=1;
 }finally{await cloud.dispose();}
}
async function main(){
 const [mode,manifestSha256,confirmation]=process.argv.slice(2);
 if(mode==='--prepare'&&process.argv.length===3){
  const plan=await prepared(), text=JSON.stringify(plan,null,2)+'\n';
  await mkdir(directory,{recursive:true});await writeFile(manifestPath,text,{flag:'wx'});
  console.log(JSON.stringify({manifestSha256:hash(text),files:pinned.length,modelCalls:0}));return;
 }
 if(['--stop','--watchdog'].includes(mode)&&process.argv.length===3)return cleanupOnly(mode);
 need(mode==='--preflight'&&process.argv.length===4||mode==='--run'&&process.argv.length===5&&confirmation==='APROB','explicit-device-qa-approval-required');
 await validateManifest(manifestSha256,{fresh:true});
 const cloud=await connectDeviceLiveCloud();
 let harness,listener,receipt,deadline,preflightDeadline,result,interrupted=false;
 let stage='cloud-preflight',stopCode;
 const stop=()=>{stopCode??='owner-interrupted';interrupted=true;harness?.abort();};
 process.on('SIGINT',stop);process.on('SIGTERM',stop);
 if(process.platform==='win32')process.on('SIGBREAK',stop);
 try{
  const ready=await cloud.preflight();
  if(mode==='--preflight'){console.log(JSON.stringify({...ready.evidence,readOnly:true,modelCalls:0}));return;}
  stage='local-harness';
  const startsAtMs=Date.now(), expiresAtMs=startsAtMs+WINDOW_MS;
  const config={schemaVersion:1,mode:MODE,trialId:TRIAL,startsAtMs,expiresAtMs,firebase:ready.firebase,
   appCheckProvider:'recaptcha-enterprise',appCheckSiteKey:ready.siteKey,accounts};
  harness=createDeviceObservationDiagnosticServer({config,enable:async(role,password)=>{
   need(!interrupted&&receipt&&Date.now()<expiresAtMs,'device-qa-not-active');
   return cloud.enable(role,password);
  },verifyRoom:(id,status)=>cloud.room(id,config,status)});
  listener=harness.server.listen(5542,'127.0.0.1');await once(listener,'listening');
  need(!interrupted,'interrupted-before-device-qa-activation');
  await mkdir(run); // Existing receipt is a stop, not a restart.
  const preparedReceipt={project:PROJECT,trial:TRIAL,runId,startsAtMs,expiresAtMs,manifestSha256,previous:ready.previous};
  await put(receiptPath,preparedReceipt);
  const watchdog=spawn(process.execPath,[self,'--watchdog'],{cwd:root,detached:true,windowsHide:true,stdio:'ignore'});
  await once(watchdog,'spawn');watchdog.unref();
  need(!interrupted,'interrupted-before-device-qa-activation');
  receipt=preparedReceipt;
  stage='grant-activation';
  await cloud.activateGrants(ready.previous,expiresAtMs);
  need(!interrupted&&Date.now()<expiresAtMs,'device-qa-activation-interrupted');
  stage='browser';
  deadline=setTimeout(()=>{stopCode='lease-deadline';stop();},Math.max(0,expiresAtMs-30_000-Date.now()));
  preflightDeadline=setTimeout(()=>{if(!harness.ready()){stopCode='browser-preflight-timeout';harness.abort();}},300_000);
  console.log(JSON.stringify({phase:'attended-device-e2ee',entries:harness.entries,expiresAtMs}));
  need(await harness.result,stopCode??'device-qa-browser-not-confirmed');
  stage='server-inventory';
  const inventory=await cloud.room(harness.roomId(),config,'ended');
  result={phase:'passed',inventory,preflight:ready.evidence,browser:harness.evidence};
 }catch(e){
  const failure=harness?.failure()??{stage:stage==='browser'?harness.pendingStage():stage,code:cleanCode(e)};
  result={phase:'stopped',code:failure.code,failure,browser:harness?.evidence??{}};
  process.exitCode=1;
 }finally{
  clearTimeout(deadline);clearTimeout(preflightDeadline);
  harness?.abort();await harness?.waitAccess();listener?.close();
  if(receipt){
   result??={phase:'stopped',code:'interrupted'};
   result.revocation=await cloud.close(receipt).catch(e=>({confirmed:false,code:cleanCode(e)}));
   if(!result.revocation.confirmed)process.exitCode=1;
   await put(join(run,'result.json'),{...result,project:PROJECT,trial:TRIAL,runId,manifestSha256,modelCalls:0});
  }
  if(result)console.log(JSON.stringify({...result,project:PROJECT,trial:TRIAL,runId,manifestSha256,modelCalls:0}));
  process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);process.removeListener('SIGBREAK',stop);
  await cloud.dispose();
 }
}
if(process.argv[1]&&resolve(process.argv[1])===self)await main().catch(e=>{
 console.error(cleanCode(e));process.exitCode=1;
});
