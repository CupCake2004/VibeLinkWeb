// One new approval, unchanged comparison; prior attempts are read-only.
import assert from 'node:assert/strict';
import {readFile,mkdir,open,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT,COMMON,LOCK,digest,pretty,missing} from '../plan.mjs';
import {readPilotLedger} from '../budget.mjs';
import {appendAttempt,budgetFor,exact,loadManifest,writeJson} from '../correction-memory/extension/guided-batch.mjs';
import {OUT as FIRST,previous,verify as verifyFirst} from './run-attributed-facts-pair.mjs';
import {OUT as SECOND,verifyRelaunch,runRelaunchWaves} from './run-attributed-facts-relaunch.mjs';
import {diagnosePairCell,scoreAttributedComparison} from './attributed-facts-pair-review.mjs';
import {receive} from '../../../probe-transport-continuation.mjs';
import {assertLocalInventory} from '../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';
import {assertOwnerApproval,verifyCloudState} from '../../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';

export const ID='analysis-v1-attributed-facts-pair-3',OUT=join(ROOT,'output/private-evaluation/2026-11-23-'+ID);
const FIRST_SHA='0cb7095c670f8c1a48a853db8e1fda54a67769629a532f56f87fb2e86f257645';
const SECOND_SHA='505351914ea6ba76df1a89fab2562e126a65b7fec2bbb71dd99533300f61b4a5';
const SECOND_SEAL='2d7cbfb7b8d2dc217d9996accf4816d52ed901466a7d4f92511364abc10ba5d1';
const paths=['run-attributed-facts-main.mjs','attributed-facts-main.test.mjs','Start-AttributedFactsMain.ps1'];
const pins=()=>Promise.all(paths.map(async file=>({file,sha256:digest(await readFile(new URL(file,import.meta.url)))})));
const display=(m,sha)=>({manifestSha256:sha,maxCalls:m.maxCalls,estimatedMicroUSD:m.workingEstimateMicroUSD,
 priorCombinedHeldMicroUSD:m.budget.priorCombinedHeldMicroUSD,reserveMicroUSD:m.budget.reserveMicroUSD,cumulativeCapMicroUSD:m.budget.cumulativeCapMicroUSD});

export async function archivedTrail(){
 const p=await verifyRelaunch(SECOND_SHA);
 assert.equal(p.m.parentManifestSha256,FIRST_SHA);
 const seal=JSON.parse(await exact(SECOND,'predictions-seal.json',SECOND_SEAL)),keys=p.slots.map(q=>q.slot.key);
 assert.equal(seal.manifestSha256,SECOND_SHA);assert.equal(seal.planned,16);assert.equal(seal.firstPair.state,'not-passed');
 assert.equal(seal.stop,'engine_overloaded');assert.deepEqual(seal.attempted,keys.slice(0,2));assert.deepEqual(seal.notSent,keys.slice(2));
 assert.deepEqual(seal.receipts.map(x=>x.file),keys.slice(0,2).map(x=>'receipt-'+x+'.json'));
 for(const [i,r] of seal.receipts.entries()){
  const saved=JSON.parse(await exact(SECOND,r.file,r.sha256));
  assert.equal(saved.slotKey,keys[i]);assert.equal(saved.requestSha256,p.slots[i].slot.sha256);assert.equal(saved.manifestSha256,SECOND_SHA);
  if(i===0){assert.equal(saved.inferenceReturned,false);assert.equal(saved.transport.httpStatus,429);assert.equal(saved.stop,'engine_overloaded');}
  else{assert.equal(saved.inferenceReturned,true);assert.equal(saved.schemaValid,true);assert.equal(saved.transport.httpStatus,200);}
 }
 const first=await verifyFirst(FIRST_SHA),{h}=await previous();
 const after1=await appendAttempt(h,{dir:FIRST,manifest:first.m,sha:first.sha});
 const after2=await appendAttempt(after1,{dir:SECOND,manifest:p.m,sha:p.sha});
 return {p,after2};
}
const makeManifest=(p,h,sourcePins)=>({...p.m,id:ID,parentManifestSha256:SECOND_SHA,parentSealSha256:SECOND_SEAL,
 rateEvidence:{...p.m.rateEvidence,checkedClientDate:'2026-11-23'},
 sourcePins,frozenLedger:h.ledger,lastCloudReceipt:h.cloud,budget:budgetFor(p.slots,h)});

export async function prepareMain(){
 await missing(OUT);await missing(LOCK);
 const {p,after2}=await archivedTrail();await assertLocalInventory(after2.ledger);
 const m=makeManifest(p,after2,await pins()),sha=digest(pretty(m));
 await mkdir(OUT);
 for(const q of p.slots){
  const bytes=await exact(SECOND,q.slot.file,q.slot.sha256),f=await open(join(OUT,q.slot.file),'wx');
  try{await f.writeFile(bytes);await f.sync();}finally{await f.close();}
 }
 await writeJson(OUT,'evaluation.json',p.evaluation);await writeJson(OUT,'manifest.json',m);
 const f=await open(join(OUT,'manifest.sha256'),'wx');
 try{await f.writeFile(sha+'\n');await f.sync();}finally{await f.close();}
 return display(m,sha);
}
export async function verifyMain(expected){
 const {manifest:m,sha}=await loadManifest(OUT,expected),{p,after2}=await archivedTrail();
 assert.deepEqual(m,makeManifest(p,after2,await pins()));
 assert.deepEqual(await exact(OUT,'evaluation.json',m.evaluationSha256),await exact(SECOND,'evaluation.json',m.evaluationSha256));
 for(const q of p.slots)assert.deepEqual(await exact(OUT,q.slot.file,q.slot.sha256),q.bytes);
 return {...p,m,sha,historical:after2};
}
async function dispatchPaid(sha,cap){
 const p=await verifyMain(sha),m=p.m,b=m.budget;
 assertOwnerApproval(p.sha,cap,sha,b.cumulativeCapMicroUSD);
 assert(process.stdin.isTTY&&process.env.VIBELINK_ATTRIBUTED_MAIN_CONSENT===sha+':'+cap,'owner-terminal-confirmation-required');
 const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();
 assert(secret.length>=16,'setup-blocker-key-missing-in-process');
 await missing(join(OUT,'attempt.json'));await mkdir(COMMON,{recursive:true});
 const lock=await open(LOCK,'wx');
 try{
  await lock.writeFile(pretty({id:ID,sha}));await lock.sync();
  await missing(join(OUT,'attempt.json'));
  for(const q of p.slots)await missing(join(OUT,'dispatch-'+q.slot.key+'.json'));
  await assertLocalInventory(p.historical.ledger);
  const fresh=await readPilotLedger();verifyCloudState(p.historical.cloud,fresh);
  await writeJson(OUT,'attempt.json',{at:new Date().toISOString(),kind:ID,manifestSha256:sha,maxCalls:m.maxCalls,
   capMicroUSD:b.localChainCapAfterAttemptMicroUSD,reservedMicroUSD:b.reserveMicroUSD,approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,
   priorPilotBudgetRecheck:fresh,retry:false,fallback:false,reservationHeldOnUnknown:true});
  const r=await runRelaunchWaves({slots:p.slots,secret,send:receive,prepareWire:q=>exact(OUT,q.slot.file,q.slot.sha256),
   mark:async q=>{await writeJson(OUT,'dispatch-'+q.key+'.json',{manifestSha256:sha,requestSha256:q.sha256,slotKey:q.key,
    at:new Date().toISOString(),outcome:'reserved-uncertain-until-receipt'});console.log(q.key+' — cerere unică');},
   save:async(q,r)=>{const file='receipt-'+q.key+'.json',data={...r,manifestSha256:sha};await writeJson(OUT,file,data);
    return {file,sha256:digest(pretty(data))};}});
  await writeJson(OUT,'predictions-seal.json',{...r,manifestSha256:sha,planned:m.maxCalls,reviewPending:true,nextRun:false});
  return {planned:m.maxCalls,attempted:r.attempted.length,notSent:r.notSent.length,stop:r.stop,firstPair:r.firstPair.state};
 }finally{await lock.close();await unlink(LOCK);}
}
export async function buildMainReview(){
 const p=await verifyMain(),bytes=await readFile(join(OUT,'predictions-seal.json')),seal=JSON.parse(bytes),receipts=new Map();
 const keys=p.slots.map(x=>x.slot.key);
 assert.equal(seal.manifestSha256,p.sha);assert.equal(seal.planned,keys.length);
 assert.deepEqual(seal.attempted,keys.slice(0,seal.attempted.length));assert.deepEqual(seal.notSent,keys.slice(seal.attempted.length));
 for(const entry of seal.receipts){
  const r=JSON.parse(await exact(OUT,entry.file,entry.sha256)),q=p.slots.find(x=>x.slot.key===r.slotKey);
  assert(q&&seal.attempted.includes(r.slotKey)&&!receipts.has(r.slotKey)&&entry.file==='receipt-'+r.slotKey+'.json');
  assert.equal(r.requestSha256,q.slot.sha256);assert.equal(r.manifestSha256,p.sha);assert.equal(r.arm,q.slot.arm);receipts.set(r.slotKey,r);
 }
 const rows=p.slots.flatMap(q=>{
  const r=receipts.get(q.slot.key),raw=r?.inferenceReturned?JSON.parse(r.rawEnvelope).choices[0].message.content:null;
  const state=r?.inferenceReturned?(r.generationTruncated?'received-truncated':r.schemaValid?'received-schema-valid':'received-schema-invalid'):
   seal.notSent.includes(q.slot.key)?'not-sent':r?'incomplete':'uncertain-dispatch';
  return q.c.references.map(ref=>diagnosePairCell(q,raw,ref,state));
 });
 return {manifestSha256:p.sha,sealSha256:digest(bytes),review:'pending-editorial',rows};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');const [cmd,...a]=process.argv.slice(2);
  let r;
  if(cmd==='--prepare-offline'&&!a.length)r=await prepareMain();
  else if(cmd==='--verify'&&a.length<=1){const p=await verifyMain(a[0]);r=display(p.m,p.sha);}
  else if(cmd==='--review-template'&&!a.length){
   const out=await buildMainReview();await writeJson(OUT,'review-template.json',out);r={providerCalls:0,plannedCells:out.rows.length};
  }else if(cmd==='--score'&&a.length===1){
   const out=scoreAttributedComparison(await buildMainReview(),JSON.parse(await readFile(a[0],'utf8')));
   await writeJson(OUT,'review-result.json',out);r={providerCalls:0,advancesToFurtherQa:out.advancesToFurtherQa};
  }else{
   assert(cmd==='--paid-qa'&&a.length===4&&a[0]==='--expected-manifest-sha256'&&a[2]==='--approved-cap-microusd','explicit-owner-approval-required');
   r=await dispatchPaid(a[1],a[3]);
  }
  console.log(JSON.stringify(r));
 }catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'attributed-facts-main-stopped-no-credential-logged');process.exitCode=1;}
}
