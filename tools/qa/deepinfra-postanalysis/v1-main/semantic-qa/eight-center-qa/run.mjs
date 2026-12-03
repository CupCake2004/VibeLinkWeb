import assert from 'node:assert/strict';
import {mkdir,open,readFile,unlink,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {OUT as BASE,ROOT,COMMON,LOCK,missing,verify as verifyBase,digest,pretty,LIMITS} from '../plan.mjs';
import {RATES,stageBudget,readPilotLedger} from '../budget.mjs';
import {decodeObservationReply} from '../adapter.mjs';
import {receive} from '../../../probe-transport-continuation.mjs';
import {assertLocalInventory} from '../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';
import {assertOwnerApproval,verifyCloudState} from '../../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';
import {buildEightCandidate,PAIR,QWEN,VERSION} from './evidence.mjs';
import {offlineBaseline,comparePairForReview} from './offline.mjs';

const RUN='analysis-v1-eight-centers-pair-1';
const DIR='tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/eight-center-qa/';
const PREVIOUS=join(ROOT,'output/private-evaluation/2026-11-20-analysis-v1-evidence-questions-qa-1');
export const OUT=join(ROOT,'output/private-evaluation/2026-11-20-'+RUN);
const PIN={baseManifest:'00abbb950f52862f4030770516bb8aa0ac98d89a656e33c7bebc61276ccd7e04',
 baseReport:'d3b050c343e8207771158dd9890a3460d68b79fdcbc7ec23a8888ab417ccdb9d',
 priorManifest:'ca41435c197968be3239b0e66363fa0402b86cba43c4b96b315a2b1c5ab85a38',
 priorSeal:'cdc6db98a5cbdcdaa0d3c82a397e5c1534b3c524adba44f109acb25f1c154f2c',
 priorReport:'cb4ce05fd226f5a4ea776d51b762c7a026011f3f326c6d4ec6a5a089f81339b2'};
const MAX={...LIMITS,runMs:820_000};
const PRICES={llama:{input:10,output:32},qwen:{input:9,output:55}};
const SOURCES={llama:RATES.modelPage,qwen:'https://deepinfra.com/Qwen/Qwen3-235B-A22B-Instruct-2507',
 parameters:'https://docs.deepinfra.com/api-reference/chat-completions/openai-chat-completions'};

async function pinned(path,sha){const bytes=await readFile(path);assert.equal(digest(bytes),sha,'historical-pin-changed');return JSON.parse(bytes);}
export async function historical(){
 const v=await verifyBase(PIN.baseManifest);
 const [base,previous,priorManifest]=await Promise.all([pinned(join(BASE,'report-offline.json'),PIN.baseReport),
  pinned(join(PREVIOUS,'report-offline.json'),PIN.priorReport),pinned(join(PREVIOUS,'manifest.json'),PIN.priorManifest),
  pinned(join(PREVIOUS,'predictions-seal.json'),PIN.priorSeal)]);
 return {v,base,previous,priorManifest};
}

async function ledger(prior){
 const path=join(PREVIOUS,'attempt.json'),bytes=await readFile(path),a=JSON.parse(bytes),p=prior.frozenLedger,b=prior.budget;
 assert.equal(a.manifestSha256,PIN.priorManifest);assert.equal(a.reservedMicroUSD,b.reserveMicroUSD);
 assert.equal(a.approvedCumulativeCapMicroUSD,b.cumulativeCapMicroUSD);
 const held=p.conservativeHeldMicroUSD+a.reservedMicroUSD;
 assert.equal(held,a.capMicroUSD);assert.equal(held,b.localChainCapAfterAttemptMicroUSD);
 assert.equal(held+b.pilotDeltaHeldMicroUSD,a.approvedCumulativeCapMicroUSD);
 verifyCloudState(prior.cloudReadOnly,a.priorPilotBudgetRecheck);
 const value={...p,attempts:[...p.attempts,{path,sha256:digest(bytes),capMicroUSD:held,reservedMicroUSD:a.reservedMicroUSD}],
  conservativeHeldMicroUSD:held,reservationsAfterBaseMicroUSD:held-p.baseMicroUSD};
 await assertLocalInventory(value);
 return {ledger:value,cloud:a.priorPilotBudgetRecheck,pilotDeltaHeldMicroUSD:b.pilotDeltaHeldMicroUSD,
  approvedCumulativeCapMicroUSD:a.approvedCumulativeCapMicroUSD};
}

const wireBytes=q=>Buffer.from(JSON.stringify(q.body),'utf8');
export function inputs(v){
 const offline=v.prepared.map(p=>{
  const q=buildEightCandidate(p.plan,p.target.id),bytes=wireBytes(q);
  assert.equal(digest(bytes),q.sha256);
  assert(!v.evaluation.cells.some(r=>q.body.messages.some(m=>m.content.includes(r.justification))),'reference-in-wire');
  return {p,q,bytes};
 });
 assert.equal(offline.length,16);
 const {p,q}=offline.find(x=>x.p.plan.source.id===PAIR.roomId&&x.p.target.id===PAIR.contributionId);
 assert.equal(p.target.author,PAIR.owner);
 const qq=buildEightCandidate(p.plan,p.target.id,QWEN);
 assert.deepEqual({...qq.body,model:q.body.model},q.body,'pair-must-differ-only-by-model');
 const sent=[['llama',q],['qwen',qq]].map(([id,x])=>{
  const bytes=wireBytes(x),inputGuard=bytes.length+4096,outputMaximum=x.body.max_tokens,rate=PRICES[id];
  assert(inputGuard<=MAX.maxInputGuard);assert.equal(outputMaximum,MAX.maxOutputTokens);
  return {id,model:x.body.model,file:'pair-'+id+'.json',sha256:digest(bytes),bodyBytes:bytes.length,inputGuard,outputMaximum,
   reserveMicroUSD:Math.ceil((inputGuard*rate.input+outputMaximum*rate.output)*125/10000),bytes};
 });
 return {offline:offline.map(({p,q,bytes})=>({target:p.target.key,sha256:q.sha256,bodyBytes:bytes.length})),
  pair:sent,scope:p};
}

const pins=()=>Promise.all(['evidence.mjs','offline.mjs','run.mjs','test.mjs','Start-Pair.ps1','PROTOCOL.md'].map(async file=>
 ({path:DIR+file,sha256:digest(await readFile(join(ROOT,DIR,file)))})));
const requests=p=>p.pair.map(({bytes:_bytes,...r})=>r);
const asBudget=(rows,h,f)=>({...stageBudget(rows,h,f),rates:{...PRICES,unit:'cents per million tokens',safetyFactor:1.25,sources:SOURCES}});
const summary=(m,sha)=>({manifestSha256:sha,maxCalls:m.maxCalls,priorHeldMicroUSD:m.budget.priorCombinedHeldMicroUSD,
 reserveMicroUSD:m.budget.reserveMicroUSD,cumulativeCapMicroUSD:m.budget.cumulativeCapMicroUSD,providerCalls:0});

async function exclusive(file,json){
 const bytes=pretty(json),h=await open(join(OUT,file),'wx');try{await h.writeFile(bytes,'utf8');await h.sync();}finally{await h.close();}
 return {file,sha256:digest(bytes)};
}
async function prepare(){
 await missing(LOCK);await missing(OUT);
 const {v,base,previous,priorManifest}=await historical(),p=inputs(v),h=await ledger(priorManifest),fresh=await readPilotLedger();
 const budget=asBudget(requests(p),h,fresh),ref=offlineBaseline(v,base,previous);
 const manifest={version:RUN,adapter:VERSION,contract:v.manifest.contract,endpoint:v.manifest.endpoint,commonSettings:v.manifest.settings,
  onlyWireDifference:'model',effectiveBackendSampler:'not independently observable; no client-side differences',
  case:PAIR,prefix:p.scope.target.eligibleIds,A:p.scope.target.A,B:p.scope.target.B,maxCalls:2,maxQwenCalls:1,maxLlamaCalls:1,
  order:['llama','qwen'],concurrency:1,retries:0,fallback:false,limits:MAX,batchPaidAllowed:false,offline16Targets:p.offline,
  requests:requests(p),budget,frozenLedger:h.ledger,cloudReadOnly:fresh,historicalPins:PIN,
  sourcePins:await pins(),offlineReportSha256:digest(pretty(ref)),modelCallsDuringPreparation:0,productScoresEnabled:false,noDeploy:true};
 await mkdir(OUT);
 for(const item of p.pair)await writeFile(join(OUT,item.file),item.bytes,{flag:'wx'});
 await exclusive('offline-eight-centers.json',ref);
 const receipt=await exclusive('manifest.json',manifest);await writeFile(join(OUT,'manifest.sha256'),receipt.sha256+'\n',{flag:'wx'});
 return summary(manifest,receipt.sha256);
}
async function verify(approved){
 const bytes=await readFile(join(OUT,'manifest.json')),m=JSON.parse(bytes),sha=digest(bytes);
 assert.equal(sha,(await readFile(join(OUT,'manifest.sha256'),'utf8')).trim(),'manifest-digest-mismatch');
 if(approved!==undefined)assert.equal(sha,approved,'approval-manifest-mismatch');
 assert.equal(m.version,RUN);assert.equal(m.adapter,VERSION);assert.deepEqual(m.historicalPins,PIN);
 assert.deepEqual(m.case,PAIR);assert.equal(m.maxCalls,2);assert.equal(m.maxQwenCalls,1);assert.equal(m.maxLlamaCalls,1);
 assert.equal(m.concurrency,1);assert.equal(m.retries,0);assert.equal(m.fallback,false);assert.equal(m.batchPaidAllowed,false);
 assert.deepEqual(m.limits,MAX);assert.deepEqual(m.sourcePins,await pins());assert.deepEqual(m.order,['llama','qwen']);
 const old=await historical(),p=inputs(old.v);
 assert.deepEqual(m.requests,requests(p));assert.deepEqual(m.offline16Targets,p.offline);
 for(const item of p.pair)assert.deepEqual(await readFile(join(OUT,item.file)),item.bytes,'wire-changed');
 const report=await readFile(join(OUT,'offline-eight-centers.json'));assert.equal(digest(report),m.offlineReportSha256);
 assert.equal(report.toString(),pretty(offlineBaseline(old.v,old.base,old.previous)));
 return {...old,...p,manifest:m,manifestSha256:sha};
}

export function assess({raw,...transport},slot,scope,secret){
 const result={id:slot.id,model:slot.model,requestSha256:slot.sha256,transport,rawEnvelope:null,usage:null,
  estimatedCostMicroUSD:null,actualInvoiceUSD:null,stop:transport.error??null,complete:false,...decodeObservationReply(scope.plan,scope.target,null)};
 if(typeof raw!=='string'){result.stop??='no-complete-transport-response';return result;}
 if(raw.includes(secret)){result.stop='credential-echo-withheld';return result;}
 result.rawEnvelope=raw;let e;try{e=JSON.parse(raw);}catch{result.stop??='invalid-provider-envelope';return result;}
 if(JSON.stringify(e).includes(secret)){result.rawEnvelope=null;result.stop='credential-echo-withheld';return result;}
 const t=e?.choices?.[0]?.message?.content;
 if(typeof t==='string')try{if(JSON.stringify(JSON.parse(t)).includes(secret)){result.rawEnvelope=null;result.stop='credential-echo-withheld';return result;}}catch{/* malformed text classified below */}
 const input=e?.usage?.prompt_tokens,output=e?.usage?.completion_tokens,cost=e?.usage?.estimated_cost;
 if([input,output].every(n=>Number.isSafeInteger(n)&&n>=0)){
  const rate=PRICES[slot.id];result.usage={input,output};
  result.estimatedCostMicroUSD=Math.max(Math.ceil((input*rate.input+output*rate.output)/100),Number.isFinite(cost)?Math.ceil(cost*1e6):0);
 }
 if(result.stop)return result;
 if(!result.usage||input>slot.inputGuard||output>slot.outputMaximum||result.estimatedCostMicroUSD>slot.reserveMicroUSD){
  result.stop='unknown-or-outside-reserved-usage';return result;
 }
 if(e.model!==slot.model||e.choices?.length!==1||e.choices[0].finish_reason!=='stop'||typeof t!=='string'){
  result.stop='unexpected-model-or-incomplete-generation';return result;
 }
 return {...result,complete:true,...decodeObservationReply(scope.plan,scope.target,t)};
}

export async function executePair(v,{secret,send,dispatch,save,clock=()=>performance.now()}){
 assert.deepEqual(v.pair.map(q=>q.id),['llama','qwen']);
 const deadline=clock()+MAX.runMs,outputs={},receipts=[];let stop=null;
 for(const slot of v.pair){
  if(deadline-clock()<MAX.requestMs+MAX.saveReserveMs){stop='total-time-guard';break;}
  assert.equal(digest(slot.bytes),slot.sha256);
  await dispatch(slot);
  if(deadline-clock()<MAX.requestMs+MAX.saveReserveMs){stop='not-sent-after-dispatch-marker';break;}
  let wire;try{wire=await send(slot.bytes,secret,{headerMs:MAX.headersMs,bodyMs:MAX.bodyMs,maxBytes:MAX.responseBytes,
   networkUntil:Math.min(clock()+MAX.requestMs,deadline-MAX.saveReserveMs)});}catch{wire={raw:null,error:'transport-unknown'};}
  const r=assess(wire,slot,v.scope,secret);receipts.push(await save(slot,r));outputs[slot.id]=r;
  if(r.stop){stop=r.stop;break;}
 }
 return {outputs,receipts,stop,notSent:v.pair.filter(x=>!outputs[x.id]).map(x=>x.id)};
}

async function paid(sha,cap){
 const v=await verify(sha),m=v.manifest,b=m.budget;
 assertOwnerApproval(v.manifestSha256,cap,sha,b.cumulativeCapMicroUSD);
 await missing(join(OUT,'attempt.json'));
 const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();
 assert(secret.length>=16,'setup-blocker-key-missing-in-process');
 await mkdir(COMMON,{recursive:true});const lock=await open(LOCK,'wx');
 try{
  await lock.writeFile(pretty({kind:RUN,manifestSha256:sha,at:new Date().toISOString()}));await lock.sync();
  await missing(join(OUT,'attempt.json'));
  const h=await ledger(v.priorManifest),fresh=await readPilotLedger();
  verifyCloudState(m.cloudReadOnly,fresh);assert.deepEqual(m.frozenLedger,h.ledger);assert.deepEqual(asBudget(m.requests,h,fresh),b);
  await exclusive('attempt.json',{at:new Date().toISOString(),kind:RUN,manifestSha256:sha,maxCalls:2,maxQwenCalls:1,
   capMicroUSD:b.localChainCapAfterAttemptMicroUSD,capMicroUSDScope:'local-attempt-chain-not-aggregate',reservedMicroUSD:b.reserveMicroUSD,
   approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,priorPilotBudgetRecheck:fresh,retries:0,fallback:false,reservationHeldOnUnknown:true});
  const result=await executePair(v,{secret,send:receive,dispatch:async slot=>{
   await exclusive('dispatch-'+slot.id+'.json',{id:slot.id,requestSha256:slot.sha256,manifestSha256:sha,
    at:new Date().toISOString(),reservedMicroUSD:slot.reserveMicroUSD,outcomeUntilReceipt:'uncertain'});
   console.log(slot.id+' — trimitere unică; nu relansa.');
  },save:(slot,r)=>exclusive('prediction-'+slot.id+'.json',{...r,manifestSha256:sha})});
  const seal=await exclusive('predictions-seal.json',{manifestSha256:sha,receipts:result.receipts,notSent:result.notSent,
   stop:result.stop,at:new Date().toISOString(),reviewPending:true,nextRun:false});
  // References enter only a local worksheet, after both raw receipts are sealed.
  const review=comparePairForReview(v.v,v.base,result.outputs);
  await exclusive('pair-review-template.json',{sealSha256:seal.sha256,...review});
  return {predictionsSealSha256:seal.sha256,notSent:result.notSent,stop:result.stop,reviewPending:true};
 }finally{await lock.close();await unlink(LOCK);}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
  const args=process.argv.slice(2);let out;
  if(args[0]==='--prepare-readonly'&&args.length===1)out=await prepare();
  else if(args[0]==='--verify'&&args.length<=2){const v=await verify(args[1]);out=summary(v.manifest,v.manifestSha256);}
  else{
   assert(args.length===5&&args[0]==='--paid-qa'&&args[1]==='--expected-manifest-sha256'&&args[3]==='--approved-cap-microusd',
    'explicit-owner-approval-and-manifest-required');out=await paid(args[2],args[4]);
  }
  console.log(JSON.stringify(out));
 }catch(e){console.error(/^[a-z0-9-]+$/i.test(e.message)?e.message:'pair-stopped-no-credential-logged');process.exitCode=1;}
}
