// QA transport only: the production and archived evaluators remain frozen.
import assert from 'node:assert/strict';
import {readFile,mkdir,open,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT,COMMON,LOCK,digest,pretty,missing} from '../plan.mjs';
import {readPilotLedger} from '../budget.mjs';
import {appendAttempt,budgetFor,exact,loadManifest,reserve,writeJson} from '../correction-memory/extension/guided-batch.mjs';
import {OUT as PRIOR,verifyMain} from './run-attributed-facts-main.mjs';
import {classifyRelaunchReceipt} from './run-attributed-facts-relaunch.mjs';
import {diagnosePairCell} from './attributed-facts-pair-review.mjs';
import {receive} from '../../../probe-transport-continuation.mjs';
import {assertLocalInventory} from '../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';
import {assertOwnerApproval,verifyCloudState} from '../../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';

export const ID='analysis-v1-attributed-facts-locators-1',OUT=join(ROOT,'output/private-evaluation/2026-11-23-'+ID);
const PRIOR_MANIFEST='6d166b427a9cd798c63d8f03ea5aba6a20f342dc4534d85d8c7e78b79cd75e6d';
const PRIOR_SEAL='88afdd647b5ba9e8eb0e85f10d32e2b24a5fd2b08f967c3637021ed9b1c18f8e';
const PRIOR_REVIEW='a2c72a10567a238e9b81c563fe0d6be8ca5b7c8fbe0d4d4047398ce8b8df4814';
export const SLOTS=['RO-PAL','EN-SLEEVE','RO-BUS','EN-BEACON'];
export const ID_RULE='În messageId copiază ID-ul mesajului care conține fragmentul. Dacă fragmentul este într-o parte internă p1-0 a mesajului m1, scrii m1. Listează dovezile în ordinea transcriptului: m0 înainte de m3, chiar dacă m3 este replica evaluată.';
export const RELATION_RULE='Nu eticheta o alegere sau o lămurire drept confirmare de primire. Dacă dovezile nu susțin o relație permisă, folosește unestablished conform rubricii.';
const pins=()=>Promise.all(['run-attributed-facts-locators.mjs','attributed-facts-locators.test.mjs','Start-AttributedFactsLocators.ps1']
 .map(async file=>({file,sha256:digest(await readFile(new URL(file,import.meta.url)))})));

const policy={
 denominator:'4 previously inspected fictional RO/EN contributions, 6 centers per contribution, 24 cells; compare the identical old facts subset only',
 fields:['transport/schema', 'declared verdict and A0', 'eligible message IDs among declared facts', 'observations with only eligible message IDs',
  'chronological order among lists of two or more facts with eligible IDs', 'literal fragments and correct authors', 'editorial support for exact relationship',
  'automatic integral confirmation, editorial-integral, technical, missing-evidence, unverified, raw unestablished'],
 order:'check raw list order; ineligible IDs are not measurable for order (no remapping); inspect reflection clausal order with the unchanged adapter',
 noAutoCorrections:true, nothingPromotedAutomatically:true,
};
const display=(m,sha)=>({manifestSha256:sha,maxCalls:m.maxCalls,estimatedMicroUSD:m.workingEstimateMicroUSD,
 reserveMicroUSD:m.budget.reserveMicroUSD,priorCombinedHeldMicroUSD:m.budget.priorCombinedHeldMicroUSD,cumulativeCapMicroUSD:m.budget.cumulativeCapMicroUSD});

export function withLocatorGuidance(q){
 const body=structuredClone(q.body),target=q.c.target;
 const ids=target.eligibleIds;
 assert.deepEqual(ids,target.prefix.map(m=>m.id));assert(ids.every(id=>/^m\d+$/u.test(id)));
 assert.equal(new Set(ids).size,ids.length);
 const source=JSON.parse(body.messages[1].content);
 source.prefix=target.prefix.map(m=>({id:m.id,author:m.author,text:m.parts.map(p=>p.text).join('\n')}));
 body.messages[1].content=JSON.stringify(source);
 body.messages[0].content+='\n\nÎn prefix, fiecare obiect id + author + text este un mesaj original; folosește id, nu vreun identificator intern. '+ID_RULE+'\n'+RELATION_RULE;
 for(const center of SEMANTIC){
  const field=body.response_format.json_schema.schema.properties.observations.properties[center].properties.facts.items.properties.messageId;
  assert.equal(field.type,'string');
  field.enum=[...ids];field.description=ID_RULE;
 }
 return body;
}

// A diagnostic view, never used to repair the response or feed the evaluator.
export function locatorAudit(q,original){
 const declared=Array.isArray(original?.facts)?original.facts:null;
 if(!declared)return {declaredFacts:null,eligibleIds:null,allIdsEligible:null,ordered:null};
 const message=new Map(q.c.target.prefix.map(m=>[m.id,m]));
 const resolved=declared.map(f=>message.get(f?.messageId));
 const all=declared.length>0&&resolved.every(Boolean);
 return {declaredFacts:declared.length,eligibleIds:resolved.filter(Boolean).length,allIdsEligible:declared.length?all:null,
  ordered:declared.length>=2&&all?resolved.every((m,i)=>i===0||m.position>=resolved[i-1].position):null};
}
export async function materialize(){
 const p=await verifyMain(PRIOR_MANIFEST),seal=JSON.parse(await exact(PRIOR,'predictions-seal.json',PRIOR_SEAL));
 assert.equal(seal.manifestSha256,p.sha);assert.equal(seal.stop,null);assert.equal(seal.firstPair.state,'passed');
 assert.deepEqual(seal.attempted,p.slots.map(q=>q.slot.key));assert.equal(seal.receipts.length,16);assert.equal(seal.notSent.length,0);
 const review=JSON.parse(await exact(PRIOR,'review-result.json',PRIOR_REVIEW));
 assert.equal(review.manifestSha256,p.sha);assert.equal(review.sealSha256,PRIOR_SEAL);assert.equal(review.reviewComplete,true);
 const slots=[],baseline=[];
 for(const id of SLOTS){
  const q=p.slots.find(w=>w.slot.id===id&&w.slot.arm==='facts');assert(q);
  const r=seal.receipts.find(w=>w.file==='receipt-'+q.slot.key+'.json');assert(r);
  const previous=JSON.parse(await exact(PRIOR,r.file,r.sha256));
  assert.equal(previous.manifestSha256,p.sha);assert.equal(previous.requestSha256,q.slot.sha256);assert.equal(previous.inferenceReturned,true);
  for(const x of review.rows.filter(w=>w.arm==='facts'&&w.target===q.slot.target)){
   baseline.push({caseId:id,center:x.center,locatorAudit:locatorAudit(q,x.original),autoStatus:x.auto.status,editorial:x.editorial,verdictMatch:x.verdictMatch});
  }
  const body=withLocatorGuidance(q),bytes=Buffer.from(JSON.stringify(body)),inputGuard=bytes.length+4096;
  assert(inputGuard<=p.m.limits.maxInputGuard);
  const slot={...q.slot,key:id+'-facts-locators',file:'request-'+id+'-facts-locators.json',sha256:digest(bytes),
   parentRequestSha256:q.slot.sha256,bodyBytes:bytes.length,inputGuard,eligibleMessageIds:[...q.c.target.eligibleIds],
   prefixSha256:digest(body.messages[1].content),reserveMicroUSD:reserve(inputGuard,body.max_tokens)};
  slots.push({...q,body,bytes,slot});
 }
 assert.equal(baseline.length,24);
 const evaluation={policy,baselineReviewSha256:PRIOR_REVIEW,baselineSealSha256:PRIOR_SEAL,baseline,
  rows:p.evaluation.rows.filter(row=>SLOTS.includes(row.id))};
 const ledger=await appendAttempt(p.historical,{dir:PRIOR,manifest:p.m,sha:p.sha});
 const estimate=Math.ceil(slots.reduce((sum,q)=>sum+.09*(Math.ceil(q.bytes.length/3)+512)+.55*1100,0));
 return {slots,evaluation,ledger,estimate,previous:p};
}
const limit=(p)=>({...p.m.limits,jobMs:1610000});
function manifestFor(p,sourcePins){
 const m=p.previous.m;
 return {id:ID,state:'prepared-not-approved',model:m.model,endpoint:m.endpoint,maxCalls:4,concurrency:1,plannedCells:24,
  firstAnswerOnly:true,feedback:false,revision:false,retry:false,fallback:false,omega:false,updateMemory:false,productIndicators:false,
  parentManifestSha256:PRIOR_MANIFEST,parentSealSha256:PRIOR_SEAL,parentReviewSha256:PRIOR_REVIEW,
  limits:limit(p.previous),memory:m.memory,evaluationSha256:digest(pretty(p.evaluation)),workingEstimateMicroUSD:p.estimate,
  estimateMethod:'wire bytes/3 plus 512 input overhead and 1100 assumed output tokens per call; not billing',
  rateEvidence:{...m.rateEvidence,checkedClientDate:'2026-11-23'},
  requests:p.slots.map(q=>q.slot),sourcePins,frozenLedger:p.ledger.ledger,lastCloudReceipt:p.ledger.cloud,budget:budgetFor(p.slots,p.ledger)};
}
async function prepare(){
 await missing(OUT);await missing(LOCK);
 const p=await materialize();await assertLocalInventory(p.ledger.ledger);
 const m=manifestFor(p,await pins()),sha=digest(pretty(m));await mkdir(OUT);
 for(const q of p.slots){
  const f=await open(join(OUT,q.slot.file),'wx');try{await f.writeFile(q.bytes);await f.sync();}finally{await f.close();}
 }
 await writeJson(OUT,'evaluation.json',p.evaluation);await writeJson(OUT,'manifest.json',m);
 const f=await open(join(OUT,'manifest.sha256'),'wx');try{await f.writeFile(sha+'\n');await f.sync();}finally{await f.close();}
 return display(m,sha);
}
export async function verifyLocators(expected){
 const {manifest:m,sha}=await loadManifest(OUT,expected),p=await materialize();
 assert.deepEqual(m,manifestFor(p,await pins()));
 assert.deepEqual(await exact(OUT,'evaluation.json',m.evaluationSha256),Buffer.from(pretty(p.evaluation)));
 for(const q of p.slots)assert.deepEqual(await exact(OUT,q.slot.file,q.slot.sha256),q.bytes);
 return {...p,m,sha};
}
export async function executeLocators({slots,limits,prepareWire,mark,send,save,secret,clock=()=>performance.now()}){
 const deadline=clock()+limits.jobMs,attempted=[],marked=[],receipts=[];let stop=null;
 const timeOk=()=>deadline-clock()>=limits.requestMs+limits.saveReserveMs;
 for(const q of slots){
  if(!timeOk()){stop='job-time-guard-not-sent';break;}
  let bytes;
  try{bytes=await prepareWire(q);assert.equal(digest(bytes),q.slot.sha256);}
  catch{stop='body-integrity-failure-not-sent';break;}
  if(!timeOk()){stop='job-time-guard-not-sent';break;}
  try{await mark(q.slot);marked.push(q.slot.key);}
  catch{stop='dispatch-journal-uncertain-not-sent';break;}
  if(!timeOk()){stop='job-time-guard-after-journal-not-sent';break;}
  attempted.push(q.slot.key);
  let t;try{t=await send(bytes,secret,{headerMs:limits.headersMs,bodyMs:limits.bodyMs,maxBytes:limits.maxResponseBytes,
   networkUntil:Math.min(clock()+limits.requestMs,deadline-limits.saveReserveMs)});}
  catch{t={raw:null,error:'transport-unknown-after-dispatch'};}
  const r=classifyRelaunchReceipt(q,t,secret);
  try{receipts.push(await save(q.slot,r));}catch{stop='receipt-write-uncertain';break;}
  if(r.stop){stop=r.stop;break;}
 }
 return {attempted,marked,receipts,stop,notSent:slots.filter(q=>!attempted.includes(q.slot.key)).map(q=>q.slot.key)};
}
async function dispatchPaid(sha,cap){
 const p=await verifyLocators(sha),m=p.m,b=m.budget;
 assertOwnerApproval(p.sha,cap,sha,b.cumulativeCapMicroUSD);
 assert(process.stdin.isTTY&&process.env.VIBELINK_ATTRIBUTED_LOCATORS_CONSENT===sha+':'+cap,'owner-terminal-confirmation-required');
 const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();assert(secret.length>=16,'setup-blocker-key-missing-in-process');
 await missing(join(OUT,'attempt.json'));await mkdir(COMMON,{recursive:true});const lock=await open(LOCK,'wx');
 try{
  await lock.writeFile(pretty({id:ID,sha}));await lock.sync();await missing(join(OUT,'attempt.json'));
  for(const q of p.slots)await missing(join(OUT,'dispatch-'+q.slot.key+'.json'));
  await assertLocalInventory(p.ledger.ledger);const fresh=await readPilotLedger();verifyCloudState(p.ledger.cloud,fresh);
  await writeJson(OUT,'attempt.json',{at:new Date().toISOString(),kind:ID,manifestSha256:sha,maxCalls:m.maxCalls,
   capMicroUSD:b.localChainCapAfterAttemptMicroUSD,reservedMicroUSD:b.reserveMicroUSD,approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,
   priorPilotBudgetRecheck:fresh,retry:false,fallback:false,reservationHeldOnUnknown:true});
  const r=await executeLocators({slots:p.slots,limits:m.limits,secret,send:receive,prepareWire:q=>exact(OUT,q.slot.file,q.slot.sha256),
   mark:async q=>{await writeJson(OUT,'dispatch-'+q.key+'.json',{manifestSha256:sha,requestSha256:q.sha256,slotKey:q.key,
    at:new Date().toISOString(),outcome:'reserved-uncertain-until-receipt'});console.log(q.key+' — cerere unică');},
   save:async(q,r)=>{const file='receipt-'+q.key+'.json',data={...r,manifestSha256:sha};await writeJson(OUT,file,data);
    return {file,sha256:digest(pretty(data))};}});
  await writeJson(OUT,'predictions-seal.json',{...r,manifestSha256:sha,planned:m.maxCalls,reviewPending:true,nextRun:false});
  return {planned:m.maxCalls,attempted:r.attempted.length,notSent:r.notSent.length,stop:r.stop};
 }finally{await lock.close();await unlink(LOCK);}
}
export async function buildLocatorReview(){
 const p=await verifyLocators(),bytes=await readFile(join(OUT,'predictions-seal.json')),seal=JSON.parse(bytes),receipts=new Map();
 const keys=p.slots.map(q=>q.slot.key);
 assert.equal(seal.manifestSha256,p.sha);assert.equal(seal.planned,keys.length);
 assert.deepEqual(seal.attempted,keys.slice(0,seal.attempted.length));assert.deepEqual(seal.notSent,keys.slice(seal.attempted.length));
 for(const ent of seal.receipts){
  const r=JSON.parse(await exact(OUT,ent.file,ent.sha256)),q=p.slots.find(x=>x.slot.key===r.slotKey);
  assert(q&&seal.attempted.includes(r.slotKey)&&!receipts.has(r.slotKey)&&ent.file==='receipt-'+r.slotKey+'.json');
  assert.equal(r.requestSha256,q.slot.sha256);assert.equal(r.manifestSha256,p.sha);assert.equal(r.arm,q.slot.arm);
  receipts.set(r.slotKey,r);
 }
 const rows=p.slots.flatMap(q=>{
  const r=receipts.get(q.slot.key),raw=r?.inferenceReturned?JSON.parse(r.rawEnvelope).choices[0].message.content:null;
  const state=r?.inferenceReturned?(r.generationTruncated?'received-truncated':r.schemaValid?'received-schema-valid':'received-schema-invalid'):
   seal.notSent.includes(q.slot.key)?'not-sent':r?'incomplete':'uncertain-dispatch';
  return q.c.references.map(ref=>{
   const cell=diagnosePairCell(q,raw,ref,state), baseline=p.evaluation.baseline.find(x=>x.caseId===q.slot.id&&x.center===ref.center);
   assert(baseline);return {...cell,caseId:q.slot.id,locatorAudit:locatorAudit(q,cell.original),baseline};
  });
 });
 return {manifestSha256:p.sha,sealSha256:digest(bytes),review:'pending-editorial',rows};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');const [cmd,...a]=process.argv.slice(2);
  let x;
  if(cmd==='--prepare-offline'&&!a.length)x=await prepare();
  else if(cmd==='--verify'&&a.length<=1){const p=await verifyLocators(a[0]);x=display(p.m,p.sha);}
  else if(cmd==='--review-template'&&!a.length){
   const r=await buildLocatorReview();await writeJson(OUT,'review-template.json',r);x={providerCalls:0,plannedCells:r.rows.length};
  }else{
   assert(cmd==='--paid-qa'&&a.length===4&&a[0]==='--expected-manifest-sha256'&&a[2]==='--approved-cap-microusd','explicit-owner-approval-required');
   x=await dispatchPaid(a[1],a[3]);
  }
  console.log(JSON.stringify(x));
 }catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'attributed-locators-stopped-no-credential-logged');process.exitCode=1;}
}
