import assert from 'node:assert/strict';
import {mkdir,open,readFile,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT,COMMON,LOCK,digest,pretty,missing} from '../../plan.mjs';
import {stageBudget,readPilotLedger} from '../../budget.mjs';
import {assess} from '../../eight-center-qa/run.mjs';
import {OUT as HISTORICAL,LIMITS as TRANSPORT,RATE,exclusive} from '../trial.mjs';
import {OUT as SINGLE,heldLedger,verifyRevision} from './revision-trial.mjs';
import {PAIR_REPORT,PAIR_SEAL,loadReplay} from './omega-replay.mjs';
import {CASES,CENTERS,feedbackFor,guidedBody} from './guided-feedback.mjs';
import {assertLocalInventory} from '../../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';
import {assertOwnerApproval,verifyCloudState} from '../../../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';
import {receive} from '../../../../probe-transport-continuation.mjs';
import {MODELS} from '../memory.mjs';

export const ID='analysis-v1-guided-mixed-six-1';
export const OUT=join(ROOT,'output/private-evaluation/2026-11-21-'+ID);
export const LIMITS={headersMs:TRANSPORT.headersMs,bodyMs:TRANSPORT.bodyMs,requestMs:TRANSPORT.requestMs,
 responseBytes:TRANSPORT.responseBytes,outputMaximum:TRANSPORT.maxOutputTokens,inputGuardLimit:32768};
export const ENDPOINT='https://api.deepinfra.com/v1/openai/chat/completions';
export const qwen=MODELS.qwen;
export const fileJson=async(dir,f)=>JSON.parse(await readFile(join(dir,f)));
export const writeJson=(dir,f,value)=>exclusive(join(dir,f),pretty(value));
export const exact=async(dir,f,sha)=>{
 const bytes=await readFile(join(dir,f));assert.equal(digest(bytes),sha,'sealed-file-sha-mismatch:'+f);return bytes;
};
export const reserve=(input,output)=>Math.ceil((9*input+55*output)*125/10000);
export const budgetFor=(parts,h)=>({...stageBudget(parts.map(p=>p.slot),h),rates:RATE});
export const pinFiles=files=>Promise.all(files.map(async file=>({file,sha256:digest(await readFile(new URL(file,import.meta.url)))})));
const pins=()=>pinFiles(['guided-batch.mjs','guided-feedback.mjs','guided-review.mjs','guided-batch.test.mjs','Start-PairedGuided.ps1']);

export async function appendAttempt(h,{dir,manifest,sha}){
 assert.equal(manifest.budget.priorCombinedHeldMicroUSD,h.approvedCumulativeCapMicroUSD);
 assert.deepEqual(h.ledger,manifest.frozenLedger);assert.deepEqual(h.cloud,manifest.lastCloudReceipt);
 const path=join(dir,'attempt.json'),raw=await readFile(path),a=JSON.parse(raw),b=manifest.budget;
 assert.equal(a.manifestSha256,sha);assert.equal(a.reservedMicroUSD,b.reserveMicroUSD);
 assert.equal(a.capMicroUSD,b.localChainCapAfterAttemptMicroUSD);assert.equal(a.approvedCumulativeCapMicroUSD,b.cumulativeCapMicroUSD);
 assert.equal(a.capMicroUSD+h.pilotDeltaHeldMicroUSD,a.approvedCumulativeCapMicroUSD);
 assert.equal(h.ledger.conservativeHeldMicroUSD+a.reservedMicroUSD,a.capMicroUSD);
 verifyCloudState(h.cloud,a.priorPilotBudgetRecheck);
 const ledger={...h.ledger,conservativeHeldMicroUSD:a.capMicroUSD,
  reservationsAfterBaseMicroUSD:a.capMicroUSD-h.ledger.baseMicroUSD,
  attempts:[...h.ledger.attempts,{path,sha256:digest(raw),capMicroUSD:a.capMicroUSD,reservedMicroUSD:a.reservedMicroUSD}]};
 return {ledger,cloud:a.priorPilotBudgetRecheck,pilotDeltaHeldMicroUSD:h.pilotDeltaHeldMicroUSD,approvedCumulativeCapMicroUSD:a.approvedCumulativeCapMicroUSD};
}

export async function beforeGuidedLedger(){
 const h=await heldLedger(),p=await verifyRevision();
 const r=await fileJson(SINGLE,'receipt-revision.json'),d=await fileJson(SINGLE,'dispatch.json');
 assert(r.complete&&r.requestSha256===p.revisionSha&&d.requestSha256===p.revisionSha);
 return appendAttempt(h,{dir:SINGLE,manifest:p.m,sha:p.sha});
}

export function oneSlot({key,plan,target,body,arm,model=qwen}){
 assert(/^[A-Za-z0-9-]+$/.test(key)&&body.model===model&&body.max_tokens===LIMITS.outputMaximum);
 const bytes=Buffer.from(JSON.stringify(body)),inputGuard=bytes.length+4096;
 assert(inputGuard<=LIMITS.inputGuardLimit,'guided-input-guard-too-large');
 const sha256=digest(bytes);
 return {plan,target,bytes,slot:{id:'qwen',key,arm,target:target.key,roomId:plan.source.id,contributionId:target.id,
  owner:target.author,language:plan.source.language,model,sha256,file:'request-'+key+'.json',bodyBytes:bytes.length,
  inputGuard,outputMaximum:body.max_tokens,reserveMicroUSD:reserve(inputGuard,body.max_tokens)}};
}

export async function guidedInputs(){
 const replay=await loadReplay(),report=JSON.parse(await exact(HISTORICAL,'report-offline.json',PAIR_REPORT));
 assert.equal(report.sealSha256,PAIR_SEAL);
 const parts=[];
 for(const key of Object.keys(CASES)){
  const x=replay.saved.find(x=>x.part.target.key===key&&x.part.slot.arm==='control');
  assert(x&&x.cells.every(c=>c.status==='mechanically-valid'));
  const {part,receipt}=x,{plan,target,slot:s}=part;
  const rawInitial=await exact(HISTORICAL,receipt.file,receipt.sha),r=JSON.parse(rawInitial),o=JSON.parse(r.rawEnvelope);
  const text=o.choices[0].message.content,rawRequest=await exact(HISTORICAL,s.file,s.sha256);
  const original=JSON.parse(rawRequest);assert.equal(original.messages.length,2);
  const before=report.rows.control.filter(row=>row.roomId===plan.source.id&&row.contributionId===target.id);
  assert.deepEqual(before.map(x=>x.center),CENTERS);
  assert.deepEqual(before.map(x=>x.observation),x.cells.map(c=>c.observation));
  const feedback=feedbackFor({target,before,initialRequestSha:s.sha256,initialText:text});
  const body=guidedBody(original,text,feedback);
  const p=oneSlot({key:key.replace(':','-'),plan,target,body,arm:'guided-revision'});
  assert.deepEqual(body.messages.slice(0,2),original.messages);
  p.before=before;p.feedback=feedback;p.rawInitial=rawInitial;p.rawRequest=rawRequest;
  p.slot.initial={arm:'control',archivedRequest:s.file,archivedReceipt:receipt.file,requestSha256:s.sha256,
   receiptSha256:receipt.sha,replySha256:digest(text),feedbackSha256:digest(pretty(feedback)),
   preserved:feedback.cells.filter(c=>c.assessment==='preserve').map(c=>c.center),
   corrections:feedback.cells.filter(c=>c.assessment==='correct').map(c=>c.center),
   disputed:feedback.cells.filter(c=>c.assessment==='disputed').map(c=>c.center)};
  parts.push(p);
 }
 assert.equal(parts.length,6);assert.equal(new Set(parts.map(p=>p.target.key)).size,6);
 return {parts,v:replay.v};
}

export async function prepareGuided(){
 await missing(OUT);await missing(LOCK);
 const {parts}=await guidedInputs(),h=await beforeGuidedLedger();await assertLocalInventory(h.ledger);
 const manifest={id:ID,state:'prepared-not-approved',model:qwen,endpoint:ENDPOINT,maxCalls:parts.length,maxRevisionsPerTarget:1,
  concurrency:1,limits:LIMITS,retry:false,fallback:false,omega:false,restoreOriginal:false,autoPromote:false,
  initialSealSha256:PAIR_SEAL,initialReviewSha256:PAIR_REPORT,requests:parts.map(p=>p.slot),sourcePins:await pins(),
  budget:budgetFor(parts,h),frozenLedger:h.ledger,lastCloudReceipt:h.cloud};
 const bytes=pretty(manifest),sha=digest(bytes);
 await mkdir(OUT);
 for(const p of parts){
  const {slot:s}=p;
  await exclusive(join(OUT,s.file),p.bytes);
  await exclusive(join(OUT,'initial-receipt-'+s.key+'.json'),p.rawInitial);
  await exclusive(join(OUT,'initial-request-'+s.key+'.json'),p.rawRequest);
  await writeJson(OUT,'feedback-'+s.key+'.json',p.feedback);
 }
 await exclusive(join(OUT,'manifest.json'),bytes);await exclusive(join(OUT,'manifest.sha256'),sha+'\n');
 return {manifest,sha};
}

export async function loadManifest(dir,expected){
 const bytes=await readFile(join(dir,'manifest.json')),manifest=JSON.parse(bytes),sha=digest(bytes);
 assert.equal((await readFile(join(dir,'manifest.sha256'),'utf8')).trim(),sha);
 if(expected!==undefined)assert.equal(sha,expected,'manifest-approval-sha-mismatch');
 return {manifest,sha};
}

export async function verifyGuided(expected){
 const {manifest:m,sha}=await loadManifest(OUT,expected),p=await guidedInputs();
 assert.equal(m.id,ID);assert.equal(m.model,qwen);assert.equal(m.endpoint,ENDPOINT);
 assert.equal(m.maxCalls,6);assert.equal(m.concurrency,1);assert.equal(m.retry,false);assert.equal(m.fallback,false);assert.equal(m.omega,false);
 assert.deepEqual(m.limits,LIMITS);assert.deepEqual(m.sourcePins,await pins());
 assert.deepEqual(m.requests,p.parts.map(x=>x.slot));
 for(const {slot:s} of p.parts){
  for(const [file,sha] of [[s.file,s.sha256],['initial-receipt-'+s.key+'.json',s.initial.receiptSha256],
   ['initial-request-'+s.key+'.json',s.initial.requestSha256],['feedback-'+s.key+'.json',s.initial.feedbackSha256]])await exact(OUT,file,sha);
 }
 return {...p,manifest:m,sha,dir:OUT};
}

// Receipt-level seal; complete but partly invalid JSON observations are
// recorded as found. No lock, vote override or cell restoration exists.
export async function executeFrozen({parts,concurrency,limits,load,dispatch,send,save}){
 const attempted=[],receipts=[];let stop=null;
 for(let i=0;i<parts.length;i+=concurrency){
  const wave=parts.slice(i,i+concurrency);
  const wires=await Promise.all(wave.map(p=>load(p.slot)));
  for(const [j,p] of wave.entries())assert.equal(digest(wires[j]),p.slot.sha256);
  for(const p of wave){await dispatch(p.slot);attempted.push(p.slot.key);}
  const outcomes=await Promise.allSettled(wave.map(async(p,j)=>{
   let wire;
   try{wire=await send(wires[j],p,limits);}catch{wire={raw:null,error:'transport-unknown-after-dispatch'};}
   const r=await save(p,wire);return r;
  }));
  for(const out of outcomes)if(out.status==='fulfilled')receipts.push(out.value.entry);
  stop=outcomes.some(x=>x.status==='rejected')?'receipt-write-uncertain':outcomes.map(x=>x.value?.stop).find(x=>x)??null;
  if(stop)break;
 }
 return {attempted,receipts,notSent:parts.slice(attempted.length).map(p=>p.slot.key),stop};
}

export async function runPaid(p,approvedSha,cap,prior){
 const {manifest:m,sha,parts,dir}=p,b=m.budget;
 assertOwnerApproval(sha,cap,approvedSha,b.cumulativeCapMicroUSD);
 await missing(join(dir,'attempt.json'));
 for(const p of parts)await missing(join(dir,'dispatch-'+p.slot.key+'.json'));
 const apiKey=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();
 assert(apiKey.length>=16,'setup-blocker-key-missing-in-process');
 await mkdir(COMMON,{recursive:true});const lock=await open(LOCK,'wx');
 try{
  await lock.writeFile(pretty({kind:m.id,sha}));await lock.sync();await missing(join(dir,'attempt.json'));
  const h=await prior();await assertLocalInventory(h.ledger);
  assert.deepEqual(h.ledger,m.frozenLedger);assert.deepEqual(h.cloud,m.lastCloudReceipt);assert.deepEqual(budgetFor(parts,h),b);
  const fresh=await readPilotLedger();verifyCloudState(m.lastCloudReceipt,fresh);
  await writeJson(dir,'attempt.json',{at:new Date().toISOString(),kind:m.id,manifestSha256:sha,maxCalls:parts.length,approval:'manual-owner-explicit-cap',
   capMicroUSD:b.localChainCapAfterAttemptMicroUSD,capMicroUSDScope:'local-attempt-chain-not-aggregate',reservedMicroUSD:b.reserveMicroUSD,
   approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,priorPilotBudgetRecheck:fresh,retry:false,fallback:false,reservationHeldOnUnknown:true});
  const started=performance.now();
  const outcome=await executeFrozen({parts,concurrency:m.concurrency,limits:m.limits,
   load:s=>exact(dir,s.file,s.sha256),dispatch:async s=>{
    await writeJson(dir,'dispatch-'+s.key+'.json',{manifestSha256:sha,requestSha256:s.sha256,at:new Date().toISOString(),outcome:'reserved-uncertain-until-receipt'});
    console.log(s.key+' — trimitere unică');
   },send:(bytes,_p,l)=>receive(bytes,apiKey,{headerMs:l.headersMs,bodyMs:l.bodyMs,maxBytes:l.responseBytes,networkUntil:performance.now()+l.requestMs}),
   save:async(p,wire)=>{
    const result=assess(wire,p.slot,p,apiKey),file='receipt-'+p.slot.key+'.json';
    const bytes=pretty({...result,slotKey:p.slot.key,target:p.slot.target,arm:p.slot.arm,manifestSha256:sha});
    await exclusive(join(dir,file),bytes);return {entry:{file,sha256:digest(bytes)},stop:result.stop};
   }});
  const seal={...outcome,planned:m.maxCalls,manifestSha256:sha,elapsedMs:performance.now()-started,reviewPending:true,nextRun:false};
  await writeJson(dir,'predictions-seal.json',seal);return {planned:m.maxCalls,attempted:seal.attempted.length,notSent:seal.notSent,stop:seal.stop};
 }finally{await lock.close();await unlink(LOCK);}
}

export const print=(m,sha)=>({manifestSha256:sha,maxCalls:m.maxCalls,reserveMicroUSD:m.budget.reserveMicroUSD,
 cumulativeCapMicroUSD:m.budget.cumulativeCapMicroUSD,providerCalls:0});
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
  const [cmd,...a]=process.argv.slice(2);let result;
  if(cmd==='--prepare-offline'&&!a.length){const p=await prepareGuided();result=print(p.manifest,p.sha);}
  else if(cmd==='--verify'&&a.length<=1){const p=await verifyGuided(a[0]);result=print(p.manifest,p.sha);}
  else {assert(cmd==='--paid-qa'&&a.length===4&&a[0]==='--expected-manifest-sha256'&&a[2]==='--approved-cap-microusd',
   'explicit-owner-approval-and-manifest-required');
   result=await runPaid(await verifyGuided(a[1]),a[1],a[3],beforeGuidedLedger);}
  console.log(JSON.stringify(result));
 }catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'guided-batch-stopped-no-credential-logged');process.exitCode=1;}
}
