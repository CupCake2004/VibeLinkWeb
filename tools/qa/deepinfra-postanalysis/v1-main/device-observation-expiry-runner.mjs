import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import {PROJECT,APP_ID,ORIGIN,accounts,TRIAL} from './device-observation-live-scenario.mjs';
import {connectExpiryCloud,need,LEASE_MS,SETTLEMENT} from './device-observation-expiry-cloud.mjs';
import {openExpiryPage} from './device-observation-expiry-server.mjs';

const root=fileURLToPath(new URL('../../../../',import.meta.url)),self=fileURLToPath(import.meta.url);
const old='output/private-evaluation/2026-11-29-device-observations-live-qa-v2/run-1';
const dest=join(root,'output/private-evaluation/2026-11-30-device-observation-expiry-only');
const run=join(dest,'run-1'),receipt=join(run,'access.json'),manifest=join(dest,'manifest.json');
const sha=value=>createHash('sha256').update(value).digest('hex');
const json=value=>JSON.stringify(value,null,2)+'\n';
const writeOnce=(path,value)=>writeFile(path,json(value),{flag:'wx'});
const code=e=>/^[a-z0-9/-]{1,80}$/.test(e?.code??'')?e.code:'expiry-qa-unclassified';
const prefix='tools/qa/deepinfra-postanalysis/v1-main/';
const files=['device-observation-expiry-runner.mjs','device-observation-expiry-cloud.mjs','device-observation-expiry-server.mjs',
 'device-observation-expiry-browser.mjs','device-observation-live-scenario.mjs','structural-cloud-ops.mjs',
 'verified-observations-invoker-lease.mjs'].map(x=>prefix+x);
files.push('frontend/app/structural-cloud-qa.mjs','functions/package-lock.json','package-lock.json');

async function prepared(){
 const [activation,report]=await Promise.all(['activation.json','result.json'].map(f=>readFile(join(root,old,f))));
 const closed=JSON.parse(report),prior=JSON.parse(activation);
 need(closed.project===PROJECT&&closed.trial===TRIAL&&closed.phase==='stopped'&&
  closed.revocation?.confirmed===true&&closed.revocation?.oldEndpointClosed===true&&prior.manifestSha256===closed.manifestSha256,
  'expiry-source-run-not-closed');
 return {version:1,settlement:SETTLEMENT,project:PROJECT,appId:APP_ID,origin:ORIGIN,
  prior:{activation:old+'/activation.json',activationSha256:sha(activation),report:old+'/result.json',reportSha256:sha(report)},
  target:'sole expired E2EE room bound to both structural QA memberships from the closed v2 trial',
  actions:{maxBrowserCallableRequests:1,callable:'resumeConversationV2',auth:'P1 synthetic only',appCheck:'enforced',
   temporaryGrant:'conversation_v2_pilots/'+accounts[0].uid,maxWindowMs:LEASE_MS,p1TemporaryPassword:true,
   restore:'restore original P1 V2 grant, disable P1, revoke its refresh tokens; P2 and both E2EE grants unchanged',
   noRetry:true,createRooms:0,inferenceCalls:0,inferenceCapUsd:0,deploy:false,iamWrites:0},
  files:await Promise.all(files.map(async path=>({path,sha256:sha(await readFile(join(root,path)))})))};
}
async function validate(hash,fresh){
 const b=await readFile(manifest);
 need(sha(b)===hash&&/^[a-f0-9]{64}$/.test(hash??''),'expiry-manifest-hash-mismatch');
 if(fresh)need(b.equals(Buffer.from(json(await prepared()))),'expiry-manifest-drift');
 return JSON.parse(b);
}
async function cleanup(mode){
 const access=JSON.parse(await readFile(receipt,'utf8'));
 await validate(access.manifestSha256,false);
 need(access.project===PROJECT&&access.settlement===SETTLEMENT&&access.expiresAtMs-access.startsAtMs===LEASE_MS,
  'expiry-cleanup-receipt-mismatch');
 if(mode==='--watchdog'){
  while(Date.now()<access.expiresAtMs+5000){
   const result=await readFile(join(run,'result.json'),'utf8').then(JSON.parse,()=>null);
   if(result?.revocation?.confirmed)return;
   await wait(Math.min(5000,access.expiresAtMs+5000-Date.now()));
  }
 }
 const cloud=await connectExpiryCloud();
 try{
  const revocation=await cloud.close(access),result={phase:mode.slice(2),project:PROJECT,settlement:SETTLEMENT,revocation};
  await writeOnce(join(run,mode.slice(2)+'-result.json'),result);
  if(mode==='--stop')console.log(JSON.stringify(result));
  if(!revocation.confirmed)process.exitCode=1;
 }finally{await cloud.dispose();}
}
async function main(){
 const [mode,hash,approval]=process.argv.slice(2);
 if(mode==='--prepare'&&process.argv.length===3){
  const plan=await prepared();await mkdir(dest,{recursive:true});await writeOnce(manifest,plan);
  console.log(JSON.stringify({manifestSha256:sha(json(plan)),maxBrowserCallableRequests:1,modelCalls:0}));return;
 }
 if(['--stop','--watchdog'].includes(mode)&&process.argv.length===3)return cleanup(mode);
 need(mode==='--preflight'&&process.argv.length===4||mode==='--run'&&process.argv.length===5&&approval==='APROB',
  'expiry-explicit-approval-required');
 const plan=await validate(hash,true);
 const prior=JSON.parse(await readFile(join(root,plan.prior.activation),'utf8'));
 const cloud=await connectExpiryCloud();
 let access,page,socket,timer,interrupted=false,claimed=false,result;
 const stop=()=>{interrupted=true;page?.abort();};
 process.on('SIGINT',stop);process.on('SIGTERM',stop);
 if(process.platform==='win32')process.on('SIGBREAK',stop);
 try{
  const ready=await cloud.preflight(prior);
  if(mode==='--preflight'||ready.target.status==='ended'){
   console.log(JSON.stringify({project:PROJECT,operation:SETTLEMENT,readOnly:true,
    target:ready.target.status==='ended'?'already-ended-and-verified':'active-expired-only',
    maxTemporaryMinutes:5,p1Only:true,modelCalls:0}));return;
  }
  need(!interrupted,'expiry-interrupted-before-listen');
  const startsAtMs=Date.now(),expiresAtMs=startsAtMs+LEASE_MS;
  page=openExpiryPage({ready,stopped:()=>interrupted||Date.now()>=expiresAtMs,
   authorize:async password=>{
    need(!interrupted&&Date.now()+35000<expiresAtMs,'expiry-interrupted-before-activation');
    const pending={project:PROJECT,settlement:SETTLEMENT,startsAtMs,expiresAtMs,manifestSha256:hash};
    await writeOnce(receipt,pending);
    const dog=spawn(process.execPath,[self,'--watchdog'],{cwd:root,detached:true,windowsHide:true,stdio:'ignore'});
    await once(dog,'spawn');dog.unref();
    access=pending;
    need(!interrupted,'expiry-interrupted-before-activation');
    return cloud.activate({prior,target:ready.target,expiresAtMs},password);
   }});
  socket=page.server.listen(5542,'127.0.0.1');await once(socket,'listening');
  await mkdir(run);claimed=true; // Never reuse a started lease.
  need(!interrupted,'expiry-interrupted-before-entry');
  timer=setTimeout(stop,Math.max(0,expiresAtMs-Date.now()));
  console.log(JSON.stringify({phase:'attended-expiry-only',entry:page.entry,expiresAtMs,accessOpen:false,modelCalls:0}));
  const browser=await page.result;
  await page.waitForActivation();
  const ended=access?await cloud.verify(ready.target):false;
  result={phase:ended?'closed':'stopped',ended,code:ended?null:browser?.code??'expiry-room-not-confirmed',
   browser,verifiedEndedMemberships:ended?2:0,verifiedReceipts:ended?2:0};
 }catch(error){result={phase:'stopped',ended:false,code:code(error)};}
 finally{
  clearTimeout(timer);page?.abort();socket?.close();
  await page?.waitForActivation();
  if(result){
   result={...result,project:PROJECT,settlement:SETTLEMENT,manifestSha256:hash,modelCalls:0,
    revocation:access?await cloud.close(access).catch(error=>({confirmed:false,code:code(error)})):null};
   if(claimed)await writeOnce(join(run,'result.json'),result);
   console.log(JSON.stringify(result));
   if(!result.ended||access&&!result.revocation?.confirmed)process.exitCode=1;
  }
  process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);process.removeListener('SIGBREAK',stop);
  await cloud.dispose();
 }
}
if(process.argv[1]&&resolve(process.argv[1])===self)await main().catch(error=>{console.error(code(error));process.exitCode=1;});
