import assert from 'node:assert/strict';
import {mkdir,open,unlink,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT,COMMON,LOCK,digest,pretty,missing} from '../plan.mjs';
import {readPilotLedger} from '../budget.mjs';
import {exclusive} from '../correction-memory/trial.mjs';
import {appendAttempt,budgetFor,exact,loadManifest,oneSlot,print,writeJson} from '../correction-memory/extension/guided-batch.mjs';
import {ledgerBeforeRevision,verify as verifyRevision} from '../correction-memory/extension/situational-revision.mjs';
import {loadRun} from '../correction-memory/extension/guided-review.mjs';
import {receive} from '../../../probe-transport-continuation.mjs';
import {assertLocalInventory} from '../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';
import {assertOwnerApproval,verifyCloudState} from '../../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';
import {decodeObservations} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {ESSENTIAL_BLOCK,QWEN} from '../../../../../../functions/postanalysis-adaptive/workflow.mjs';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {materializeHoldout} from '../../semantic-holdout.mjs';
import {buildFirstResponsePlans} from './first-response-plans.mjs';
import {fixedFixtures} from './holdouts.mjs';

export const ID='analysis-v1-adaptive-paired-first-1',OUT=join(ROOT,`output/private-evaluation/2026-11-21-${ID}`);
const BASE=join(ROOT,'output/private-evaluation/2026-11-21-analysis-v1-adaptive-offline-1');
const PRIOR=join(ROOT,'output/private-evaluation/2026-11-21-analysis-v1-memory-transfer-new-1');
const PRIOR_SHA='3e8225e1dcea9ba24fe9549a29a52ee8fd2c270bc43ee98819ff6d8a02f1ed68';
const PRIOR_SEAL_SHA='b5a7b690546c94b33afe11d1a39d36b56402b251f6f01f0c753d7df5442f7855';
const START_PINS={
 'paired-manifest.json':'867f57390d57496e7bce5f0dfd1a28c4f6b46c49d9223ff8cde790baafdff1b7',
 'paired-requests.json':'ae330c5a5d3e7b1b2b5e6ed333bdf88b575aa86709acd6b68abf7644f16ad2f8',
 'paired-references.json':'9eda735c713926f0e1c9bfb6ecb41a63369cd10e9c4181ed0cd355e138b30f34',
 'structural-plan-checks.json':'6aceace6fe812d580d263ce77485bd88779d39a9c3da560593345b85eecef86f',
};
const CODE=[
 'tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/adaptive-v1/run-pair.mjs',
 'tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/adaptive-v1/paired-run.test.mjs',
 'tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/adaptive-v1/Start-AdaptivePair.ps1',
 'tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/adaptive-v1/first-response-plans.mjs',
 'tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/adaptive-v1/holdouts.mjs',
 'tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/correction-memory/extension/guided-batch.mjs',
 'tools/qa/deepinfra-postanalysis/probe-transport-continuation.mjs',
 'functions/postanalysis-adaptive/evidence.mjs','functions/postanalysis-adaptive/workflow.mjs',
];
const pins=()=>Promise.all(CODE.map(async path=>({path,sha256:digest(await readFile(join(ROOT,path)))})));
const MEASURE={
 unit:'8 pairs of participant analyses; 2 contributions each, 12 semantic cells per participant',
 semantic:'Offline editorial review against frozen references after the first responses are sealed. Report 1, 0.5, 0, technical and unverified distinctly.',
 outcomes:['complete integral analyses / 8','integral and verdict agreement / 96','technical coverage / 96','wrong counters','omissions',
  'explicit A0 and missing A0','gains/losses by center and language','important cells and previously supported negative labels retained',
  'Reciprocity and Rhythm via existing local structural calculators, outside the semantic denominator'],
 interpretation:'Small diagnostic only. Advancement to review requires more fully correct cells, no technical coverage loss, and no increase in wrong counters, omissions or missed A0, and no loss of any important cell or previously supported counter. No automatic activation or execution of 100.',
};
const isRecord=x=>x&&typeof x==='object'&&!Array.isArray(x);

export async function previousLedger(){
 const r=await verifyRevision(),run=await loadRun(r);
 assert.equal(run.seal.stop,null);assert.equal(run.receipts.size,6);
 const h=await appendAttempt(await ledgerBeforeRevision(),{dir:r.dir,manifest:r.manifest,sha:r.sha});
 const p=await loadManifest(PRIOR,PRIOR_SHA),seal=JSON.parse(await exact(PRIOR,'predictions-seal.json',PRIOR_SEAL_SHA));
 assert.equal(seal.manifestSha256,p.sha);assert.equal(seal.stop,null);assert.deepEqual(seal.attempted,p.manifest.requests.map(x=>x.key));
 assert.equal(seal.receipts.length,32);assert.equal(new Set(seal.receipts.map(x=>x.file)).size,32);
 for(const {file,sha256} of seal.receipts){
  const x=JSON.parse(await exact(PRIOR,file,sha256));
  assert(p.manifest.requests.some(s=>s.key===x.slotKey&&s.sha256===x.requestSha256));assert(x.complete);
 }
 return appendAttempt(h,{dir:PRIOR,manifest:p.manifest,sha:p.sha});
}

export async function pairedInputs(){
 const files=Object.fromEntries(await Promise.all(Object.entries(START_PINS).map(async ([f,sha])=>[f,await exact(BASE,f,sha)])));
 const {paired:p}=await buildFirstResponsePlans();
 for(const [f,value] of [['paired-manifest.json',p.manifest],['paired-requests.json',p.requests],['paired-references.json',p.evaluation]])
  assert.equal(files[f].toString('utf8'),pretty(value),'offline-pair-plan-changed:'+f);
 const f=fixedFixtures(),plans=new Map(f.pairing.map(x=>[x.id,prepareDirect(materializeHoldout(x).source)]));
 assert.equal(plans.size,8);assert.equal(p.requests.length,32);
 const structures=JSON.parse(files['structural-plan-checks.json']).runs.filter(x=>plans.has(x.analysisId));
 assert.equal(structures.length,8);
 const parts=p.requests.map(x=>{
  const plan=plans.get(x.analysisId),target=plan.targets.find(t=>t.id===x.contributionId),body=JSON.parse(x.wire);
  assert.equal(target.author,x.owner);assert.equal(body.model,QWEN);assert.equal(body.messages.length,2);
  assert.equal(body.messages[0].content.endsWith(ESSENTIAL_BLOCK),x.arm==='essential');
  const part=oneSlot({key:x.key,plan,target,body,arm:x.arm});
  assert.equal(part.bytes.toString('utf8'),x.wire);assert.equal(part.slot.sha256,x.reqSha256);
  assert.equal(part.slot.reserveMicroUSD,x.reserveMicroUSD);
  return {...part,slot:{...part.slot,analysisId:x.analysisId,lessonIds:x.memory.lessonIds,contextProxyTokens:x.memory.contextProxyTokens}};
 });
 for(let i=0;i<parts.length;i+=2){
  const [a,b]=parts.slice(i,i+2).map(x=>x.slot);
  assert.equal(a.target,b.target);assert.notEqual(a.arm,b.arm);assert.deepEqual(a.lessonIds,b.lessonIds);
 }
 const limits={...p.manifest.limits,saveReserveMs:10000,runMs:6500000};
 return {parts,plan:p.manifest,evaluation:p.evaluation,structures,limits};
}

export async function preparePair(){
 await missing(OUT);await missing(LOCK);
 const p=await pairedInputs(),h=await previousLedger();await assertLocalInventory(h.ledger);
 const m={id:ID,state:'prepared-not-approved',model:QWEN,endpoint:p.plan.endpoint,maxCalls:32,concurrency:2,
  firstAnswerOnly:true,feedback:false,revision:false,retry:false,fallback:false,omega:false,updateMemory:false,productIndicators:false,
  holdout100Runnable:false,limits:p.limits,priorTransferSha256:PRIOR_SHA,sourcePlanPins:START_PINS,sourcePins:await pins(),
  measurement:MEASURE,evaluationSha256:digest(pretty(p.evaluation)),structuralSha256:digest(pretty(p.structures)),
  memoryVersion:p.plan.memoryVersion,memorySha256:p.plan.memorySha256,requests:p.parts.map(x=>x.slot),
  rateEvidence:{source:'https://deepinfra.com/Qwen/Qwen3-235B-A22B-Instruct-2507',checkedClientDate:'2026-11-21',tier:'standard',inputUSDPerMillion:0.09,outputUSDPerMillion:0.55},
  frozenLedger:h.ledger,lastCloudReceipt:h.cloud,budget:budgetFor(p.parts,h)};
 const bytes=pretty(m),sha=digest(bytes);await mkdir(OUT);
 for(const r of p.parts)await exclusive(join(OUT,r.slot.file),r.bytes);
 await writeJson(OUT,'evaluation.json',p.evaluation);await writeJson(OUT,'structural.json',p.structures);
 await exclusive(join(OUT,'manifest.json'),bytes);await exclusive(join(OUT,'manifest.sha256'),sha+'\n');
 return print(m,sha);
}

export async function verifyPair(expected){
 const p=await pairedInputs(),{manifest:m,sha}=await loadManifest(OUT,expected);
 assert.equal(m.id,ID);assert.equal(m.state,'prepared-not-approved');assert.equal(m.model,QWEN);assert.equal(m.endpoint,p.plan.endpoint);
 assert.equal(m.maxCalls,32);assert.equal(m.concurrency,2);assert.equal(m.firstAnswerOnly,true);
 for(const k of ['feedback','revision','retry','fallback','omega','updateMemory','productIndicators','holdout100Runnable'])assert.equal(m[k],false);
 assert.deepEqual(m.measurement,MEASURE);assert.deepEqual(m.limits,p.limits);assert.deepEqual(m.requests,p.parts.map(x=>x.slot));
 assert.deepEqual(m.sourcePlanPins,START_PINS);assert.deepEqual(m.sourcePins,await pins());assert.equal(m.priorTransferSha256,PRIOR_SHA);
 assert.equal(m.memoryVersion,p.plan.memoryVersion);assert.equal(m.memorySha256,p.plan.memorySha256);
 assert.equal(m.evaluationSha256,digest(pretty(p.evaluation)));assert.equal(m.structuralSha256,digest(pretty(p.structures)));
 await exact(OUT,'evaluation.json',m.evaluationSha256);await exact(OUT,'structural.json',m.structuralSha256);
 for(const r of p.parts)assert.deepEqual(await exact(OUT,r.slot.file,r.slot.sha256),r.bytes);
 return {...p,m,sha};
}

function matches(s,v){
 if(s.enum&&!s.enum.includes(v))return false;
 if(s.type==='string')return typeof v==='string';
 if(s.type==='array')return Array.isArray(v)&&v.every(x=>matches(s.items,x));
 if(s.type==='object')return isRecord(v)&&s.required.every(k=>Object.hasOwn(v,k))&&Object.entries(v).every(([k,x])=>
  Object.hasOwn(s.properties,k)?matches(s.properties[k],x):s.additionalProperties!==false);
 throw Error('unexpected-schema-keyword');
}

export function assessPair({raw,error=null,...transport},q,key){
 const {slot,plan,target}=q,miss=decodeObservations(plan,target,null),out={slotKey:slot.key,model:slot.model,target:slot.target,arm:slot.arm,
  requestSha256:slot.sha256,transport:{...transport,error},rawEnvelope:null,complete:false,jsonSchemaValid:null,cells:miss,
  usage:null,estimatedCostMicroUSD:null,actualInvoiceUSD:null,stop:error};
 if(typeof raw!=='string'){out.stop??='transport-incomplete-cost-unknown';return out;}
 const leaks=x=>typeof key==='string'&&key.length>=16&&x.includes(key);
 if(leaks(raw)){out.stop='credential-echo-withheld';return out;}
 let e;try{e=JSON.parse(raw);}catch{out.rawEnvelope=raw;out.stop??='invalid-provider-envelope';return out;}
 const text=e?.choices?.[0]?.message?.content;let typed;
 try{typed=JSON.parse(text);}catch{/* preserve invalid envelope below without repairing JSON */}
 if(leaks(JSON.stringify(e))||typed&&leaks(JSON.stringify(typed))){out.stop='credential-echo-withheld';return out;}
 out.rawEnvelope=raw;
 const u=e?.usage,cost=u?.estimated_cost,input=u?.prompt_tokens,output=u?.completion_tokens;
 if(Number.isFinite(cost)&&cost>=0)out.estimatedCostMicroUSD=Math.ceil(cost*1e6);
 if([input,output].every(n=>Number.isSafeInteger(n)&&n>=0)){
  out.usage={input,output};
  out.estimatedCostMicroUSD=Math.max(out.estimatedCostMicroUSD??0,Math.ceil((9*input+55*output)/100));
 }
 if(out.stop)return out;
 if(!out.usage||input>slot.inputGuard||output>slot.outputMaximum||out.estimatedCostMicroUSD>slot.reserveMicroUSD){
  out.stop='unknown-or-outside-reserved-usage';return out;
 }
 if(e.model!==slot.model||e.choices?.length!==1||e.choices[0].finish_reason!=='stop'||typeof text!=='string'){
  out.stop='unexpected-model-or-incomplete-generation';return out;
 }
 out.complete=true;out.jsonSchemaValid=matches(JSON.parse(q.bytes).response_format.json_schema.schema,typed);
 out.cells=decodeObservations(plan,target,text); // never the historical A-as-evidence gate
 return out;
}

export async function runWaves({parts,limits,secret,load,dispatch,send,save,clock=()=>performance.now()}){
 const deadline=clock()+limits.runMs,marked=[],attempted=[],receipts=[];let stop=null;
 const timeOk=()=>deadline-clock()>=limits.requestMs+limits.saveReserveMs;
 for(let i=0;i<parts.length;i+=2){
  if(!timeOk()){stop='batch-time-guard-before-marking';break;}
  const pair=parts.slice(i,i+2);assert(pair.length===2&&pair[0].slot.target===pair[1].slot.target);
  let wires;
  try{wires=await Promise.all(pair.map(q=>load(q.slot)));for(const [j,q] of pair.entries())assert.equal(digest(wires[j]),q.slot.sha256);}
  catch{stop='request-integrity-error';break;}
  if(!timeOk()){stop='batch-time-guard-before-marking';break;}
  try{for(const {slot:s} of pair){await dispatch(s);marked.push(s.key);}}
  catch{stop='dispatch-journal-uncertain-no-send';break;}
  if(!timeOk()){stop='batch-time-guard-after-marker-no-send';break;}
  const result=await Promise.allSettled(pair.map(async(q,j)=>{
   attempted.push(q.slot.key);let transport;
   try{transport=await send(wires[j],secret,{headerMs:limits.headersMs,bodyMs:limits.bodyMs,maxBytes:limits.responseBytes,
    networkUntil:Math.min(clock()+limits.requestMs,deadline-limits.saveReserveMs)});}catch{transport={raw:null,error:'transport-unknown-after-dispatch'};}
   const observation=assessPair(transport,q,secret);return {entry:await save(q.slot,observation),stop:observation.stop};
  }));
  for(const r of result)if(r.status==='fulfilled')receipts.push(r.value.entry);
  stop=result.some(x=>x.status==='rejected')?'receipt-write-uncertain':result.find(x=>x.value?.stop)?.value.stop??null;
  if(stop)break;
 }
 const sent=new Set(attempted);
 return {attempted,marked,receipts,notSent:parts.filter(x=>!sent.has(x.slot.key)).map(x=>x.slot.key),stop};
}

async function paid(sha,cap){
 const p=await verifyPair(sha),m=p.m,b=m.budget;
 assertOwnerApproval(p.sha,cap,sha,b.cumulativeCapMicroUSD);
 assert(process.stdin.isTTY&&process.env.VIBELINK_ADAPTIVE_QA_CONSENT===`${sha}:${cap}`,'owner-terminal-confirmation-required');
 await missing(join(OUT,'attempt.json'));
 const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();
 assert(secret.length>=16,'setup-blocker-key-missing-in-process');
 await mkdir(COMMON,{recursive:true});const lock=await open(LOCK,'wx');
 try{
  await lock.writeFile(pretty({kind:m.id,sha}));await lock.sync();await missing(join(OUT,'attempt.json'));
  for(const {slot:s} of p.parts)await missing(join(OUT,'dispatch-'+s.key+'.json'));
  const h=await previousLedger();await assertLocalInventory(h.ledger);
  assert.deepEqual(h.ledger,m.frozenLedger);assert.deepEqual(h.cloud,m.lastCloudReceipt);assert.deepEqual(budgetFor(p.parts,h),b);
  const fresh=await readPilotLedger();verifyCloudState(m.lastCloudReceipt,fresh);
  await writeJson(OUT,'attempt.json',{at:new Date().toISOString(),kind:m.id,manifestSha256:sha,maxCalls:p.parts.length,approval:'manual-owner-explicit-cap',
   capMicroUSD:b.localChainCapAfterAttemptMicroUSD,capMicroUSDScope:'local-attempt-chain-not-aggregate',reservedMicroUSD:b.reserveMicroUSD,
   approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,priorPilotBudgetRecheck:fresh,retry:false,fallback:false,reservationHeldOnUnknown:true});
  const start=performance.now(),r=await runWaves({parts:p.parts,limits:m.limits,secret,load:s=>exact(OUT,s.file,s.sha256),send:receive,
   dispatch:async s=>{await writeJson(OUT,'dispatch-'+s.key+'.json',{manifestSha256:sha,requestSha256:s.sha256,
    at:new Date().toISOString(),outcome:'reserved-uncertain-until-receipt'});console.log(`${s.key} — cerere unică`);},
   save:async(s,value)=>{const file='receipt-'+s.key+'.json',bytes=pretty({...value,manifestSha256:sha});
    await exclusive(join(OUT,file),bytes);return {file,sha256:digest(bytes)};}});
  await writeJson(OUT,'predictions-seal.json',{...r,planned:32,manifestSha256:sha,elapsedMs:performance.now()-start,reviewPending:true,nextRun:false});
  return {planned:32,attempted:r.attempted.length,receipts:r.receipts.length,notSent:r.notSent.length,stop:r.stop};
 }finally{await lock.close();await unlink(LOCK);}
}

export async function readSealedPair(){
 const p=await verifyPair(),bytes=await readFile(join(OUT,'predictions-seal.json')),seal=JSON.parse(bytes),receipts=new Map();
 assert.equal(seal.planned,p.m.maxCalls);assert.equal(seal.manifestSha256,p.sha);
 const expected=p.parts.map(x=>x.slot.key);
 assert.deepEqual(seal.attempted,expected.slice(0,seal.attempted.length));assert.deepEqual(seal.notSent,expected.slice(seal.attempted.length));
 for(const {file,sha256} of seal.receipts){
  const r=JSON.parse(await exact(OUT,file,sha256)),s=p.parts.find(x=>x.slot.key===r.slotKey);
  assert(s&&seal.attempted.includes(r.slotKey));assert.equal(file,'receipt-'+r.slotKey+'.json');assert(!receipts.has(r.slotKey));
  assert.equal(r.manifestSha256,p.sha);assert.equal(r.requestSha256,s.slot.sha256);assert.equal(r.target,s.slot.target);assert.equal(r.arm,s.slot.arm);
  if(r.complete){
   const raw=JSON.parse(r.rawEnvelope).choices[0].message.content;
   assert.deepEqual(r.cells,decodeObservations(s.plan,s.target,raw));
  }
  receipts.set(r.slotKey,r);
 }
 return {p,seal,sealSha256:digest(bytes),receipts};
}

async function writeReviewTemplate(){
 const {p,sealSha256,receipts}=await readSealedPair();
 const rows=p.parts.map(q=>{
  const r=receipts.get(q.slot.key),cells=r?.cells??decodeObservations(q.plan,q.target,null);
  return {key:q.slot.key,arm:q.slot.arm,analysisId:q.slot.analysisId,target:q.slot.target,language:q.slot.language,owner:q.slot.owner,
   prefix:q.target.prefix.map(m=>({id:m.id,author:m.author,text:m.parts.map(x=>x.text).join('\n')})),
   cells:cells.map(c=>({...c,editorialFinding:null}))};
 });
 await writeJson(OUT,'review-template.json',{sealSha256,reviewStatus:'pending',providerCalls:0,rows});
 return {providerCalls:0,plannedRows:rows.length};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');const [cmd,...a]=process.argv.slice(2);let result;
  if(cmd==='--prepare-offline'&&!a.length)result=await preparePair();
  else if(cmd==='--verify'&&a.length<=1){const p=await verifyPair(a[0]);result=print(p.m,p.sha);}
  else if(cmd==='--template'&&!a.length)result=await writeReviewTemplate();
  else{
   assert(cmd==='--paid-qa'&&a.length===4&&a[0]==='--expected-manifest-sha256'&&a[2]==='--approved-cap-microusd','explicit-owner-approval-required');
   result=await paid(a[1],a[3]);
  }
  console.log(JSON.stringify(result));
 }catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'adaptive-pair-stopped-no-credential-logged');process.exitCode=1;}
}
