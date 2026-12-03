import assert from 'node:assert/strict';
import {readFile,mkdir,open,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT,COMMON,LOCK,digest,pretty,missing} from '../plan.mjs';
import {readPilotLedger} from '../budget.mjs';
import {appendAttempt,budgetFor,exact,loadManifest,writeJson} from '../correction-memory/extension/guided-batch.mjs';
import {OUT as OLD,LIMITS,previous,verify as verifyOriginal,assessAttributedReceipt} from './run-attributed-facts-pair.mjs';
import {diagnosePairCell,scoreAttributedComparison} from './attributed-facts-pair-review.mjs';
import {receive} from '../../../probe-transport-continuation.mjs';
import {assertLocalInventory} from '../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';
import {assertOwnerApproval,verifyCloudState} from '../../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';
import {QWEN} from '../../../../../../functions/postanalysis-adaptive/workflow.mjs';

export const ID='analysis-v1-attributed-facts-pair-2', OUT=join(ROOT,'output/private-evaluation/2026-11-22-'+ID);
const PARENT_SHA='0cb7095c670f8c1a48a853db8e1fda54a67769629a532f56f87fb2e86f257645';
const PARENT_SEAL='2c4ea42a44d1d4c669d1fa7012bc553698aa3b96dc9a242b74827fc6dbc037b1';
const paths=['run-attributed-facts-relaunch.mjs','attributed-facts-relaunch.test.mjs','Start-AttributedFactsRelaunch.ps1'];
const pins=()=>Promise.all(paths.map(async file=>({file,sha256:digest(await readFile(new URL(file,import.meta.url)))})));
const gatePolicy={firstPair:'RO-PAL',extraCalls:0,required:'two durably saved inference envelopes from the exact Qwen model with known bounded usage',
 invalidOutputDoesNotBlock:true,truncatedOutputDoesNotBlock:true,
 anyOverloadStopsFurtherPairs:true,noReplayOfPreviousReceipts:true};
const rate={source:'https://deepinfra.com/Qwen/Qwen3-235B-A22B-Instruct-2507',checkedClientDate:'2026-11-22',
 tier:'standard',inputUSDPerMillion:.09,outputUSDPerMillion:.55};
const display=(m,sha)=>({manifestSha256:sha,maxCalls:m.maxCalls,reserveMicroUSD:m.budget.reserveMicroUSD,
 estimatedMicroUSD:m.workingEstimateMicroUSD,priorCombinedHeldMicroUSD:m.budget.priorCombinedHeldMicroUSD,cumulativeCapMicroUSD:m.budget.cumulativeCapMicroUSD});

async function parent(){
 const p=await verifyOriginal(PARENT_SHA);
 const seal=JSON.parse(await exact(OLD,'predictions-seal.json',PARENT_SEAL));
 const keys=p.slots.map(q=>q.slot.key);
 assert.equal(p.sha,PARENT_SHA);assert.equal(seal.manifestSha256,PARENT_SHA);assert.equal(seal.planned,16);
 assert.deepEqual(seal.attempted,keys.slice(0,2));assert.deepEqual(seal.notSent,keys.slice(2));assert.equal(seal.stop,'provider-http-429');
 assert.equal(seal.receipts.length,2);assert.deepEqual(seal.receipts.map(r=>r.file),keys.slice(0,2).map(k=>'receipt-'+k+'.json'));
 for(const [i,r] of seal.receipts.entries()){
  const a=JSON.parse(await exact(OLD,r.file,r.sha256));
  assert.equal(a.manifestSha256,PARENT_SHA);assert.equal(a.slotKey,keys[i]);assert.equal(a.requestSha256,p.slots[i].slot.sha256);
  assert.equal(a.complete,false);assert.equal(a.transport.httpStatus,429);assert.equal(a.usage,null);
  assert.equal(JSON.parse(a.rawEnvelope).error?.code,'engine_overloaded');
 }
 return p;
}
async function ledger(p){
 const {h}=await previous();
 const next=await appendAttempt(h,{dir:OLD,manifest:p.m,sha:p.sha});await assertLocalInventory(next.ledger);
 return next;
}
function makeManifest(p,h,sourcePins){
 const {m}=p;
 assert.equal(m.model,QWEN);
 return {id:ID,state:'prepared-not-approved',parentManifestSha256:PARENT_SHA,parentSealSha256:PARENT_SEAL,
  model:m.model,endpoint:m.endpoint,maxCalls:m.maxCalls,concurrency:m.concurrency,plannedCellsPerArm:m.plannedCellsPerArm,
  firstAnswerOnly:true,feedback:false,revision:false,retry:false,fallback:false,omega:false,updateMemory:false,productIndicators:false,
  firstPairGate:gatePolicy,limits:m.limits,memory:m.memory,evaluationSha256:m.evaluationSha256,workingEstimateMicroUSD:m.workingEstimateMicroUSD,
  estimateMethod:m.estimateMethod,rateEvidence:rate,requests:m.requests,sourcePins,frozenLedger:h.ledger,lastCloudReceipt:h.cloud,budget:budgetFor(p.slots,h)};
}
export async function prepareRelaunch(){
 await missing(OUT);await missing(LOCK);
 const p=await parent(),h=await ledger(p),m=makeManifest(p,h,await pins()),sha=digest(pretty(m));
 await mkdir(OUT);
 for(const q of p.slots){
  const wire=await exact(OLD,q.slot.file,q.slot.sha256),f=await open(join(OUT,q.slot.file),'wx');
  try{await f.writeFile(wire);await f.sync();}finally{await f.close();}
 }
 await writeJson(OUT,'evaluation.json',p.evaluation);await writeJson(OUT,'manifest.json',m);
 const file=await open(join(OUT,'manifest.sha256'),'wx');
 try{await file.writeFile(sha+'\n');await file.sync();}finally{await file.close();}
 return display(m,sha);
}
export async function verifyRelaunch(expected){
 const {manifest:m,sha}=await loadManifest(OUT,expected),p=await parent();
 // Recalculate the frozen approval even after this attempt exists. The live
 // inventory check belongs exclusively to preparation and pre-dispatch.
 const {h}=await previous(), archived=await appendAttempt(h,{dir:OLD,manifest:p.m,sha:p.sha});
 assert.deepEqual(m,makeManifest(p,archived,await pins()));
 assert.deepEqual(await exact(OUT,'evaluation.json',m.evaluationSha256),await exact(OLD,'evaluation.json',m.evaluationSha256));
 for(const q of p.slots)assert.deepEqual(await exact(OUT,q.slot.file,q.slot.sha256),q.bytes);
 return {...p,m,sha};
}
export function classifyRelaunchReceipt(q,transport,secret){
 const assessed=assessAttributedReceipt(q,transport,secret);
 let e;try{e=JSON.parse(assessed.rawEnvelope);}catch{/* unparsed */}
 if(e?.error?.code==='engine_overloaded')return {...assessed,inferenceReturned:false,generationTruncated:false,stop:'engine_overloaded'};
 const ch=e?.choices?.[0];
 const truncated=assessed.stop==='wrong-model-or-incomplete-response'&&e?.model===QWEN&&e.choices?.length===1&&
  ch?.finish_reason==='length'&&typeof ch?.message?.content==='string';
 if(truncated){
  // The original assessor checks nested JSON only for completed responses.
  // Check it here as well, without changing the raw provider envelope.
  let content;try{content=JSON.parse(ch.message.content);}catch{/* no repair */}
  if(secret&&content&&JSON.stringify(content).includes(secret))
   return {...assessed,rawEnvelope:null,inferenceReturned:false,generationTruncated:false,stop:'credential-echo-withheld'};
  return {...assessed,inferenceReturned:true,generationTruncated:true,schemaValid:false,stop:null};
 }
 return {...assessed,inferenceReturned:assessed.complete,generationTruncated:false};
}
export async function runRelaunchWaves({slots,prepareWire,mark,send,save,secret,clock=()=>performance.now()}){
 const deadline=clock()+LIMITS.jobMs,attempted=[],marked=[],receipts=[], initial=[];
 const timeOk=()=>deadline-clock()>=LIMITS.requestMs+LIMITS.saveReserveMs;
 assert(slots.length>=2&&slots.length%2===0&&slots.slice(0,2).every(q=>q.slot.id==='RO-PAL'));
 let stop=null;
 for(let i=0;i<slots.length;i+=2){
  if(i>0&&(initial.length!==2||!initial.every(r=>r.inferenceReturned))){stop='first-pair-gate-not-passed';break;}
  if(!timeOk()){stop='job-time-guard-not-sent';break;}
  const pair=slots.slice(i,i+2);
  assert.equal(pair[0].slot.target,pair[1].slot.target);
  let bytes;
  try{bytes=await Promise.all(pair.map(prepareWire));bytes.forEach((b,j)=>assert.equal(digest(b),pair[j].slot.sha256));}
  catch{stop='body-integrity-failure-not-sent';break;}
  if(!timeOk()){stop='job-time-guard-not-sent';break;}
  try{for(const q of pair){await mark(q.slot);marked.push(q.slot.key);}}
  catch{stop='dispatch-journal-uncertain-not-sent';break;}
  if(!timeOk()){stop='job-time-guard-after-journal-not-sent';break;}
  const r=await Promise.allSettled(pair.map(async(q,j)=>{
   attempted.push(q.slot.key);
   let t;try{t=await send(bytes[j],secret,{headerMs:LIMITS.headersMs,bodyMs:LIMITS.bodyMs,maxBytes:LIMITS.maxResponseBytes,
    networkUntil:Math.min(clock()+LIMITS.requestMs,deadline-LIMITS.saveReserveMs)});}
   catch{t={raw:null,error:'transport-unknown-after-dispatch'};}
   const value=classifyRelaunchReceipt(q,t,secret), receipt=await save(q.slot,value);
   return {receipt,stop:value.stop,slotKey:value.slotKey,inferenceReturned:value.inferenceReturned,schemaValid:value.schemaValid,generationTruncated:value.generationTruncated};
  }));
  for(const x of r)if(x.status==='fulfilled'){
   const {receipt,...info}=x.value;receipts.push(receipt);if(i===0)initial.push(info);
  }
  const failures=r.filter(x=>x.status==='fulfilled').map(x=>x.value.stop).filter(Boolean);
  stop=r.some(x=>x.status==='rejected')?'receipt-write-uncertain':failures.includes('engine_overloaded')?'engine_overloaded':failures[0]??null;
  if(stop)break;
 }
 const passed=initial.length===2&&initial.every(x=>x.inferenceReturned);
 return {attempted,marked,receipts,stop,notSent:slots.filter(q=>!attempted.includes(q.slot.key)).map(q=>q.slot.key),
  firstPair:{state:passed?'passed':attempted.length?'not-passed':'not-sent',receipts:initial}};
}
async function dispatchPaid(sha,approved){
 const p=await verifyRelaunch(sha),m=p.m,b=m.budget;
 assertOwnerApproval(p.sha,approved,sha,b.cumulativeCapMicroUSD);
 assert(process.stdin.isTTY&&process.env.VIBELINK_ATTRIBUTED_RELAUNCH_CONSENT===sha+':'+approved,'owner-terminal-confirmation-required');
 const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();
 assert(secret.length>=16,'setup-blocker-key-missing-in-process');
 await missing(join(OUT,'attempt.json'));await mkdir(COMMON,{recursive:true});
 const lock=await open(LOCK,'wx');
 try{
  await lock.writeFile(pretty({id:ID,sha}));await lock.sync();
  await missing(join(OUT,'attempt.json'));
  for(const q of p.slots)await missing(join(OUT,'dispatch-'+q.slot.key+'.json'));
  const h=await ledger(await parent());
  assert.deepEqual(h.ledger,m.frozenLedger);assert.deepEqual(h.cloud,m.lastCloudReceipt);assert.deepEqual(budgetFor(p.slots,h),b);
  const fresh=await readPilotLedger();verifyCloudState(h.cloud,fresh);
  await writeJson(OUT,'attempt.json',{at:new Date().toISOString(),kind:ID,manifestSha256:sha,maxCalls:m.maxCalls,
   capMicroUSD:b.localChainCapAfterAttemptMicroUSD,reservedMicroUSD:b.reserveMicroUSD,approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,
   priorPilotBudgetRecheck:fresh,retry:false,fallback:false,reservationHeldOnUnknown:true});
  const r=await runRelaunchWaves({slots:p.slots,secret,send:receive,prepareWire:q=>exact(OUT,q.slot.file,q.slot.sha256),
   mark:async s=>{await writeJson(OUT,'dispatch-'+s.key+'.json',{manifestSha256:sha,requestSha256:s.sha256,slotKey:s.key,
    at:new Date().toISOString(),outcome:'reserved-uncertain-until-receipt'});console.log(s.key+' — cerere unică');},
   save:async(s,value)=>{const file='receipt-'+s.key+'.json',data={...value,manifestSha256:sha};await writeJson(OUT,file,data);
    return {file,sha256:digest(pretty(data))};}});
  await writeJson(OUT,'predictions-seal.json',{...r,manifestSha256:sha,planned:m.maxCalls,reviewPending:true,nextRun:false});
  return {planned:m.maxCalls,attempted:r.attempted.length,notSent:r.notSent.length,stop:r.stop,firstPair:r.firstPair.state};
 }finally{await lock.close();await unlink(LOCK);}
}
export async function buildRelaunchReview(){
 const p=await verifyRelaunch(),bytes=await readFile(join(OUT,'predictions-seal.json')),seal=JSON.parse(bytes),byKey=new Map();
 const keys=p.slots.map(x=>x.slot.key);
 assert.equal(seal.manifestSha256,p.sha);assert.equal(seal.planned,keys.length);
 assert.deepEqual(seal.attempted,keys.slice(0,seal.attempted.length));assert.deepEqual(seal.notSent,keys.slice(seal.attempted.length));
 for(const r of seal.receipts){
  const v=JSON.parse(await exact(OUT,r.file,r.sha256)),q=p.slots.find(x=>x.slot.key===v.slotKey);
  assert(q&&seal.attempted.includes(q.slot.key)&&!byKey.has(q.slot.key)&&r.file==='receipt-'+q.slot.key+'.json');
  assert.equal(v.requestSha256,q.slot.sha256);assert.equal(v.manifestSha256,p.sha);assert.equal(v.arm,q.slot.arm);byKey.set(q.slot.key,v);
 }
 const rows=p.slots.flatMap(q=>{
  const v=byKey.get(q.slot.key),raw=v?.inferenceReturned?JSON.parse(v.rawEnvelope).choices[0].message.content:null;
  const state=v?.inferenceReturned?(v.generationTruncated?'received-truncated':v.schemaValid?'received-schema-valid':'received-schema-invalid'):
   seal.notSent.includes(q.slot.key)?'not-sent':v?'incomplete':'uncertain-dispatch';
  return q.c.references.map(ref=>diagnosePairCell(q,raw,ref,state));
 });
 return {manifestSha256:p.sha,sealSha256:digest(bytes),review:'pending-editorial',rows};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');const [cmd,...a]=process.argv.slice(2);
  let x;
  if(cmd==='--prepare-offline'&&!a.length)x=await prepareRelaunch();
  else if(cmd==='--verify'&&a.length<=1){const p=await verifyRelaunch(a[0]);x=display(p.m,p.sha);}
  else if(cmd==='--review-template'&&!a.length){
   const r=await buildRelaunchReview();await writeJson(OUT,'review-template.json',r);x={providerCalls:0,plannedCells:r.rows.length};
  }else if(cmd==='--score'&&a.length===1){
   const r=scoreAttributedComparison(await buildRelaunchReview(),JSON.parse(await readFile(a[0],'utf8')));
   await writeJson(OUT,'review-result.json',r);x={providerCalls:0,advancesToFurtherQa:r.advancesToFurtherQa};
  }else{
   assert(cmd==='--paid-qa'&&a.length===4&&a[0]==='--expected-manifest-sha256'&&a[2]==='--approved-cap-microusd','explicit-owner-approval-required');
   x=await dispatchPaid(a[1],a[3]);
  }
  console.log(JSON.stringify(x));
 }catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'attributed-facts-relaunch-stopped-no-credential-logged');process.exitCode=1;}
}
