import assert from 'node:assert/strict';
import {mkdir,open,readFile,unlink,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT,COMMON,LOCK,LIMITS,digest,pretty,missing} from '../plan.mjs';
import {readPilotLedger,stageBudget} from '../budget.mjs';
import {historical,assess,OUT as SINGLE} from '../eight-center-qa/run.mjs';
import {receive} from '../../../probe-transport-continuation.mjs';
import {assertLocalInventory} from '../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';
import {assertOwnerApproval,verifyCloudState} from '../../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';
import {CHANGE_NOTES,improveArchivedSystem,QWEN,VERSION} from './prompt.mjs';

const ID='analysis-v1-revised-full-pair-1';
const DIR='tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/full-paired-qa/';
const OLDDIR=join(ROOT,'output/private-evaluation/2026-11-20-analysis-v1-evidence-questions-qa-1');
export const OUT=join(ROOT,'output/private-evaluation/2026-11-20-'+ID);
const SINGLE_MANIFEST='8ca29b6cc9bd0db2cc1eddbf2ed1b447dfc817a24d31c688041de22bfdf978e6';
const SINGLE_SEAL='6dd726917b8dd70cb1e52a044cd76cb2c7f954b3c5648085eaa06575c1be5bb2';
const OLD_MANIFEST='ca41435c197968be3239b0e66363fa0402b86cba43c4b96b315a2b1c5ab85a38';
const OLD_REPORT='cb4ce05fd226f5a4ea776d51b762c7a026011f3f326c6d4ec6a5a089f81339b2';
const RATES={llama:{input:10,output:32},qwen:{input:9,output:55},unit:'cents per million tokens',factor:1.25,url:'https://deepinfra.com/pricing'};
const lanes=['llama','qwen'];
const refsFile='fixed-evaluation.json';
const runnerPins=['prompt.mjs','run.mjs','evaluation.mjs','test.mjs','PROTOCOL.md','Start-FullComparison.ps1'].map(x=>DIR+x).concat([
 'tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/eight-center-qa/run.mjs',
 'tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/eight-center-qa/offline.mjs',
]);
const pinned=async(path,sha)=>{const bytes=await readFile(path);assert.equal(digest(bytes),sha,'historical-pin-changed');return JSON.parse(bytes);};
const pins=async()=>Promise.all(runnerPins.map(async path=>({path,sha256:digest(await readFile(join(ROOT,path)))})));

async function currentLedger(){
 const last=await pinned(join(SINGLE,'manifest.json'),SINGLE_MANIFEST),seal=await pinned(join(SINGLE,'predictions-seal.json'),SINGLE_SEAL);
 assert.equal(seal.manifestSha256,SINGLE_MANIFEST);assert.equal(seal.receipts.length,2);
 for(const x of seal.receipts)await pinned(join(SINGLE,x.file),x.sha256);
 const path=join(SINGLE,'attempt.json'),bytes=await readFile(path),a=JSON.parse(bytes),p=last.frozenLedger,b=last.budget,
  held=p.conservativeHeldMicroUSD+a.reservedMicroUSD;
 assert.equal(a.manifestSha256,SINGLE_MANIFEST);assert.equal(a.reservedMicroUSD,b.reserveMicroUSD);
 assert.equal(held,a.capMicroUSD);assert.equal(held,b.localChainCapAfterAttemptMicroUSD);
 assert.equal(held+b.pilotDeltaHeldMicroUSD,a.approvedCumulativeCapMicroUSD);assert.equal(a.approvedCumulativeCapMicroUSD,b.cumulativeCapMicroUSD);
 verifyCloudState(last.cloudReadOnly,a.priorPilotBudgetRecheck);
 const all={...p,attempts:[...p.attempts,{path,sha256:digest(bytes),capMicroUSD:held,reservedMicroUSD:a.reservedMicroUSD}],
  reservationsAfterBaseMicroUSD:held-p.baseMicroUSD,conservativeHeldMicroUSD:held};
 await assertLocalInventory(all);
 return {ledger:all,cloud:a.priorPilotBudgetRecheck,pilotDeltaHeldMicroUSD:b.pilotDeltaHeldMicroUSD,approvedCumulativeCapMicroUSD:a.approvedCumulativeCapMicroUSD};
}

export async function build(){
 const {v,previous,priorManifest}=await historical();assert.equal(priorManifest.requests.length,16);
 assert.equal(v.evaluation.cells.length,96);assert.equal(v.evaluation.cells.filter(x=>x.disputed).length,1);
 const parts=[];let system=null;
 for(const [index,old] of priorManifest.requests.entries()){
  const scope=v.prepared[index],args=await pinned(join(OLDDIR,old.file),old.sha256);
  assert.deepEqual(old.binding,v.requests[index].binding);assert.equal(old.id,v.requests[index].id);
  assert.equal(args.model,v.manifest.model);assert.deepEqual(args.response_format,JSON.parse(v.prepared[index].bytes).response_format);
  assert.deepEqual(Object.fromEntries(Object.keys(v.manifest.settings).map(k=>[k,args[k]])),v.manifest.settings);
  const content=improveArchivedSystem(args.messages[0].content);system??=content;assert.equal(system,content);
  const llama={...args,messages:[{...args.messages[0],content},args.messages[1]]};
  const qwen={...llama,model:QWEN};assert.deepEqual({...qwen,model:llama.model},llama);
  assert(!v.evaluation.cells.some(r=>llama.messages.some(x=>x.content.includes(r.justification))),'reference-in-prompt');
  for(const [id,body] of [['llama',llama],['qwen',qwen]]){
   const bytes=Buffer.from(JSON.stringify(body)),inputGuard=bytes.length+4096,outputMaximum=body.max_tokens;
   assert(inputGuard<=LIMITS.maxInputGuard,'input-guard-too-large');assert.equal(outputMaximum,LIMITS.maxOutputTokens);
   const rate=RATES[id];
   parts.push({scope,bytes,slot:{id,target:old.id,binding:old.binding,model:body.model,priorBodySha256:old.sha256,
    file:`request-${id}-${old.id}.json`,sha256:digest(bytes),bodyBytes:bytes.length,inputGuard,outputMaximum,
    reserveMicroUSD:Math.ceil((inputGuard*rate.input+outputMaximum*rate.output)*125/10000)}});
  }
 }
 assert.equal(parts.length,32);
 return {v,previous,parts,system,requests:parts.map(x=>x.slot)};
}

export async function exclusive(file,value){
 const bytes=pretty(value),h=await open(join(OUT,file),'wx');
 try{await h.writeFile(bytes,'utf8');await h.sync();}finally{await h.close();}
 return {file,sha256:digest(bytes)};
}
const budgetFor=(requests,h,f)=>({...stageBudget(requests,h,f),rates:RATES});
const summary=(m,sha)=>({manifestSha256:sha,maxCalls:m.maxCalls,callsPerModel:m.callsPerModel,priorMicroUSD:m.budget.priorCombinedHeldMicroUSD,
  reserveMicroUSD:m.budget.reserveMicroUSD,cumulativeCapMicroUSD:m.budget.cumulativeCapMicroUSD,providerCalls:0});
const byLane=(requests,id)=>requests.filter(x=>x.id===id).reduce((n,x)=>n+x.reserveMicroUSD,0);

async function prepare(){
 await missing(OUT);await missing(LOCK);
 const plan=await build(),h=await currentLedger(),fresh=await readPilotLedger(),budget=budgetFor(plan.requests,h,fresh);
 const m={version:ID,promptVersion:VERSION,prompt:{systemFile:'system.txt',sha256:digest(plan.system),changesFile:'changes.json',
  changesSha256:digest(pretty(CHANGE_NOTES)),dataMessages:'Unchanged bytes (decoded text) from the 16 archived Llama requests.'},
  contract:plan.v.manifest.contract,models:{llama:plan.v.manifest.model,qwen:QWEN},endpoint:plan.v.manifest.endpoint,
  settings:plan.v.manifest.settings,onlyNewWireDifferenceBetweenModels:'model',scope:'Known development material, not a new test of generalization',
  conversations:4,contributions:16,plannedCellsPerModel:96,decisivePerModel:95,disputedPerModel:1,concurrency:2,callsPerModel:16,maxCalls:32,
  schedule:'Two concurrent requests for each target, one per model, barrier before the next target. Fixed order from the archived manifest.',
  limits:LIMITS,retries:0,fallback:false,stopping:'After a transport/usage/provider stop or persistence error, save any in-flight outcome and do not dispatch a new target.',
  requests:plan.requests,budget,reserveByModelMicroUSD:{llama:byLane(plan.requests,'llama'),qwen:byLane(plan.requests,'qwen')},
  frozenLedger:h.ledger,cloudReadOnly:fresh,originalManifestSha256:OLD_MANIFEST,originalReportSha256:OLD_REPORT,
  fixedEvaluationSha256:digest(pretty(plan.v.evaluation)),sourcePins:await pins(),noDeploy:true,productScoresEnabled:false,paidCallsDuringPreparation:0};
 await mkdir(OUT);
 for(const {slot,bytes} of plan.parts)await writeFile(join(OUT,slot.file),bytes,{flag:'wx'});
 await writeFile(join(OUT,'system.txt'),plan.system,{flag:'wx'});
 await exclusive('changes.json',CHANGE_NOTES);await exclusive(refsFile,plan.v.evaluation);
 const saved=await exclusive('manifest.json',m);await writeFile(join(OUT,'manifest.sha256'),saved.sha256+'\n',{flag:'wx'});
 return summary(m,saved.sha256);
}

export async function verify(approved){
 const bytes=await readFile(join(OUT,'manifest.json')),m=JSON.parse(bytes),sha=digest(bytes);
 assert.equal(sha,(await readFile(join(OUT,'manifest.sha256'),'utf8')).trim(),'manifest-digest-mismatch');
 if(approved!==undefined)assert.equal(sha,approved,'approval-manifest-mismatch');
 assert.equal(m.version,ID);assert.equal(m.promptVersion,VERSION);assert.deepEqual(m.sourcePins,await pins());
 assert.equal(m.originalManifestSha256,OLD_MANIFEST);assert.equal(m.originalReportSha256,OLD_REPORT);
 assert.equal(m.concurrency,2);assert.equal(m.callsPerModel,16);assert.equal(m.maxCalls,32);assert.equal(m.retries,0);assert.equal(m.fallback,false);
 assert.deepEqual(m.limits,LIMITS);
 const plan=await build();assert.deepEqual(m.requests,plan.requests);
 assert.deepEqual(m.settings,plan.v.manifest.settings);assert.equal(m.endpoint,plan.v.manifest.endpoint);assert.equal(m.contract,plan.v.manifest.contract);
 for(const {slot,bytes} of plan.parts)assert.deepEqual(await readFile(join(OUT,slot.file)),bytes,'frozen-request-changed');
 for(const [file,expected,expectedHash] of [['system.txt',plan.system,m.prompt.sha256],['changes.json',pretty(CHANGE_NOTES),m.prompt.changesSha256],
  [refsFile,pretty(plan.v.evaluation),m.fixedEvaluationSha256]]){
  const content=await readFile(join(OUT,file),'utf8');assert.equal(content,expected);assert.equal(digest(content),expectedHash);
 }
 return {...plan,manifest:m,manifestSha256:sha};
}

export async function execute(plan,{secret,send,dispatch,save,load=async p=>p.bytes,clock=()=>performance.now()}){
 const deadline=clock()+LIMITS.runMs,canStart=()=>deadline-clock()>=LIMITS.requestMs+LIMITS.saveReserveMs;
 const receipts=[],attempted=[];let stop=null;
 assert.equal(plan.parts.length,32);
 for(let i=0;i<plan.parts.length;i+=2){
  const pair=plan.parts.slice(i,i+2);
  assert.deepEqual(pair.map(x=>x.slot.id),lanes);assert.equal(pair[0].slot.target,pair[1].slot.target);
  if(!canStart()){stop='batch-time-guard';break;}
  const payload=await Promise.all(pair.map(load));
  for(const [j,p] of pair.entries()){assert.deepEqual(payload[j],p.bytes);assert.equal(digest(payload[j]),p.slot.sha256);}
  if(!canStart()){stop='batch-time-guard';break;}
  for(const p of pair)await dispatch(p.slot);
  if(!canStart()){stop='not-sent-after-markers';break;}
  for(const p of pair)attempted.push([p.slot.id,p.slot.target]);
  const group=await Promise.allSettled(pair.map(async({slot,scope},j)=>{
   let response;try{response=await send(payload[j],secret,{headerMs:LIMITS.headersMs,bodyMs:LIMITS.bodyMs,maxBytes:LIMITS.responseBytes,
    networkUntil:Math.min(clock()+LIMITS.requestMs,deadline-LIMITS.saveReserveMs)});}catch{response={raw:null,error:'transport-outcome-unknown'};}
   const r=assess(response,slot,scope,secret);
   return {receipt:await save(slot,r),stop:r.stop};
  }));
  for(const result of group)if(result.status==='fulfilled')receipts.push(result.value.receipt);
  stop=group.some(x=>x.status==='rejected')?'persistence-or-local-error':group.map(x=>x.value?.stop).find(Boolean)??null;
  if(stop)break;
 }
 return {planned:32,attempted,receipts,stop,notSent:plan.parts.slice(attempted.length).map(p=>[p.slot.id,p.slot.target])};
}

async function paid(sha,cap){
 const plan=await verify(sha),m=plan.manifest,b=m.budget;
 assertOwnerApproval(plan.manifestSha256,cap,sha,b.cumulativeCapMicroUSD);
 await missing(join(OUT,'attempt.json'));
 const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();
 assert(secret.length>=16,'setup-blocker-key-missing-in-process');
 await mkdir(COMMON,{recursive:true});const lock=await open(LOCK,'wx');
 try{
  await lock.writeFile(pretty({kind:ID,manifestSha256:sha,at:new Date().toISOString()}));await lock.sync();
  await missing(join(OUT,'attempt.json'));
  const h=await currentLedger(),fresh=await readPilotLedger();verifyCloudState(m.cloudReadOnly,fresh);
  assert.deepEqual(m.frozenLedger,h.ledger);assert.deepEqual(budgetFor(m.requests,h,fresh),b);
  await exclusive('attempt.json',{at:new Date().toISOString(),kind:ID,manifestSha256:sha,approval:'manual-owner-cap',maxCalls:32,
   capMicroUSD:b.localChainCapAfterAttemptMicroUSD,capMicroUSDScope:'local-attempt-chain-not-aggregate',reservedMicroUSD:b.reserveMicroUSD,
   approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,priorCombinedHeldMicroUSD:b.priorCombinedHeldMicroUSD,priorPilotBudgetRecheck:fresh,
   retries:0,fallback:false,reservationHeldOnUnknown:true});
  const outcome=await execute(plan,{secret,send:receive,load:p=>readFile(join(OUT,p.slot.file)),dispatch:async slot=>{
   await exclusive(`dispatch-${slot.id}-${slot.target}.json`,{manifestSha256:sha,requestSha256:slot.sha256,id:slot.id,target:slot.target,
    at:new Date().toISOString(),reservedMicroUSD:slot.reserveMicroUSD,outcomeUntilReceipt:'uncertain'});
   console.log(`${slot.id} ${slot.target} — trimitere unică, fără retry.`);
  },save:(slot,r)=>exclusive(`prediction-${slot.id}-${slot.target}.json`,{...r,target:slot.target,manifestSha256:sha})});
  const seal=await exclusive('predictions-seal.json',{...outcome,manifestSha256:sha,at:new Date().toISOString(),reviewPending:true,nextRun:false});
  return {planned:32,attempted:outcome.attempted.length,notSent:outcome.notSent,stop:outcome.stop,predictionsSealSha256:seal.sha256,reviewPending:true};
 }finally{await lock.close();await unlink(LOCK);}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
  const args=process.argv.slice(2);let result;
  if(args[0]==='--prepare-readonly'&&args.length===1)result=await prepare();
  else if(args[0]==='--verify'&&args.length<=2){const p=await verify(args[1]);result=summary(p.manifest,p.manifestSha256);}
  else{
   assert(args.length===5&&args[0]==='--paid-qa'&&args[1]==='--expected-manifest-sha256'&&args[3]==='--approved-cap-microusd',
    'explicit-owner-approval-and-manifest-required');result=await paid(args[2],args[4]);
  }
  console.log(JSON.stringify(result));
 }catch(e){console.error(/^[a-z0-9-]+$/i.test(e.message)?e.message:'comparison-stopped-no-credential-logged');process.exitCode=1;}
}
