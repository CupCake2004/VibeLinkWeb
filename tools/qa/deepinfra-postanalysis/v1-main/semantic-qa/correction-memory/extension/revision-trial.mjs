import assert from 'node:assert/strict';
import {mkdir,open,readFile,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT,COMMON,LOCK,digest,pretty,missing} from '../../plan.mjs';
import {OUT as INITIAL,verify as verifyInitial} from '../../full-paired-qa/run.mjs';
import {readPilotLedger,stageBudget} from '../../budget.mjs';
import {assess} from '../../eight-center-qa/run.mjs';
import {OUT as PAIR,LIMITS,RATE,exclusive} from '../trial.mjs';
import {decodeObservationReply} from '../../adapter.mjs';
import {assertLocalInventory} from '../../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';
import {assertOwnerApproval,verifyCloudState} from '../../../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';
import {receive} from '../../../../probe-transport-continuation.mjs';
import {PAIR_MANIFEST,loadReplay} from './omega-replay.mjs';
import {CANDIDATE,bindRevision,makeEditorialFeedback,runOneRevision,compareRevision,templateReview,saveVerifiedLesson} from './revision.mjs';

const VERSION='analysis-v1-correction-feedback-one-1';
export const OUT=join(ROOT,'output/private-evaluation/2026-11-21-'+VERSION);
export const REV_LIMITS={headersMs:LIMITS.headersMs,bodyMs:LIMITS.bodyMs,requestMs:LIMITS.requestMs,responseBytes:LIMITS.responseBytes,
 outputMaximum:LIMITS.maxOutputTokens,inputGuardLimit:32768};
const ORIGINAL_MANIFEST='e4a19456ba72380c67e8fc073ddcdcab7d485dd686fea2c5e29643733300f89e';
const ORIGINAL_SEAL='d9becfbc53916129203e0aedbb4444d9cd7930dce1867fa7c5c85071e7ec3c0b';
const ORIGINAL_REPORT='ada97e40c14276a684510c60d46522b8d1c7415bd2b81d211885129b640bb3d6';
const pins=()=>Promise.all(['revision-trial.mjs','revision.mjs','omega-v2.mjs','omega-replay.mjs','extension.test.mjs','Start-GuidedRevision.ps1']
 .map(async path=>({path,sha256:digest(await readFile(new URL(path,import.meta.url)))})));
const draft=async(file,object)=>exclusive(join(OUT,file),pretty(object));
const exact=async(dir,file,hash)=>{
 const b=await readFile(join(dir,file));assert.equal(digest(b),hash,'revision-sha-mismatch:'+file);return b;
};
const json=b=>JSON.parse(b);

export async function revisionSource(){
 const hist=await verifyInitial(ORIGINAL_MANIFEST),seal=json(await exact(INITIAL,'predictions-seal.json',ORIGINAL_SEAL));
 const p=hist.parts.find(p=>p.slot.id===CANDIDATE.model&&p.slot.target===CANDIDATE.archiveTarget);
 assert(p);assert.equal(p.scope.target.key,CANDIDATE.developerTarget);
 const file='prediction-'+CANDIDATE.model+'-'+CANDIDATE.archiveTarget+'.json';
 const f=seal.receipts.find(r=>r.file===file);assert(f);assert.equal(seal.manifestSha256,ORIGINAL_MANIFEST);
 const receipt=await exact(INITIAL,file,f.sha256),r=json(receipt), initialWire=await exact(INITIAL,p.slot.file,p.slot.sha256);
 assert(r.complete&&r.schemaValid&&r.requestSha256===p.slot.sha256&&r.manifestSha256===ORIGINAL_MANIFEST&&r.id==='qwen');
 const envelope=r.rawEnvelope,text=json(envelope).choices[0].message.content,feedback=makeEditorialFeedback({target:p.scope.target,initialSha:p.slot.sha256,text});
 const revision=bindRevision({...p.scope,initialWire,initialEnvelope:envelope,feedback,model:CANDIDATE.model});
 assert.deepEqual(revision.decoded.cells,r.cells);
 const grade=json(await exact(INITIAL,'comparative-report-offline.json',ORIGINAL_REPORT));
 assert.equal(grade.sealSha256,ORIGINAL_SEAL);
 const before=grade.newModels.qwen.rows.filter(row=>row.roomId===p.scope.plan.source.id&&row.contributionId===p.scope.target.id);
 assert.equal(before.length,6);
 const inputGuard=revision.revisionWire.length+4096,outputMaximum=revision.body.max_tokens;
 assert(inputGuard<=REV_LIMITS.inputGuardLimit&&outputMaximum===REV_LIMITS.outputMaximum);
 const reserveMicroUSD=Math.ceil((9*inputGuard+55*outputMaximum)*125/10000);
 return {...revision,scope:p.scope,v:hist.v,before,initialWire,initialReceipt:receipt,
  initial:{manifestSha256:ORIGINAL_MANIFEST,sealSha256:ORIGINAL_SEAL,requestSha256:p.slot.sha256,
   receiptSha256:f.sha256,replySha256:digest(text),reviewReportSha256:ORIGINAL_REPORT,target:p.scope.target.key,
   source:'Fictional historical case explicitly reused as development, never from the correction-memory evaluation lot.'},
  slot:{id:CANDIDATE.model,model:revision.body.model,sha256:revision.revisionSha,inputGuard,outputMaximum,
   reserveMicroUSD,bodyBytes:revision.revisionWire.length}};
}

export async function heldLedger(){
 const {v}=await loadReplay(),m=v.manifest,b=m.budget,l=m.frozenLedger;
 const path=join(PAIR,'attempt.json'),bytes=await readFile(path),r=json(bytes);
 assert.equal(r.manifestSha256,PAIR_MANIFEST);
 assert.equal(r.reservedMicroUSD,b.reserveMicroUSD);assert.equal(r.capMicroUSD,b.localChainCapAfterAttemptMicroUSD);
 assert.equal(r.approvedCumulativeCapMicroUSD,b.cumulativeCapMicroUSD);assert.equal(r.capMicroUSD+b.pilotDeltaHeldMicroUSD,b.cumulativeCapMicroUSD);
 assert.equal(l.conservativeHeldMicroUSD+r.reservedMicroUSD,r.capMicroUSD);
 verifyCloudState(m.lastCloudReceipt,r.priorPilotBudgetRecheck);
 const ledger={...l,conservativeHeldMicroUSD:r.capMicroUSD,reservationsAfterBaseMicroUSD:r.capMicroUSD-l.baseMicroUSD,
  attempts:[...l.attempts,{path,sha256:digest(bytes),capMicroUSD:r.capMicroUSD,reservedMicroUSD:r.reservedMicroUSD}]};
 return {ledger,cloud:r.priorPilotBudgetRecheck,pilotDeltaHeldMicroUSD:b.pilotDeltaHeldMicroUSD,approvedCumulativeCapMicroUSD:r.approvedCumulativeCapMicroUSD};
}
const budget=(p,h)=>({...stageBudget([p.slot],h),rates:RATE});
const summary=(m,sha)=>({manifestSha256:sha,originalAlreadySaved:true,maxNewCalls:1,reserveMicroUSD:m.budget.reserveMicroUSD,
 priorHeldMicroUSD:m.budget.priorCombinedHeldMicroUSD,cumulativeCapMicroUSD:m.budget.cumulativeCapMicroUSD,providerCalls:0});

export async function prepareRevision(){
 await missing(OUT);await missing(LOCK);
 const p=await revisionSource(),h=await heldLedger();await assertLocalInventory(h.ledger);
 const m={version:VERSION,state:'prepared-not-approved',maxNewCalls:1,maxRevisionsPerTarget:1,retry:false,fallback:false,
  endpoint:'https://api.deepinfra.com/v1/openai/chat/completions',limits:REV_LIMITS,slot:p.slot,initial:p.initial,
  feedbackSha256:digest(pretty(p.feedback)),modelSettings:{temperature:p.body.temperature,top_p:p.body.top_p,max_tokens:p.body.max_tokens,n:p.body.n,stream:p.body.stream},
  frozenLedger:h.ledger,lastCloudReceipt:h.cloud,budget:budget(p,h),sourcePins:await pins(),holdoutReferenceInPayload:false,
  omega:false,libraryNewVersionRequiresSeparateEditorialApproval:true,noDeploy:true};
 const bytes=pretty(m),sha=digest(bytes);await mkdir(OUT);
 await exclusive(join(OUT,'request-initial.json'),p.initialWire);await exclusive(join(OUT,'receipt-initial.json'),p.initialReceipt);
 await draft('verified-feedback.json',p.feedback);await exclusive(join(OUT,'request-revision.json'),p.revisionWire);
 await draft('manifest.json',m);await exclusive(join(OUT,'manifest.sha256'),sha+'\n');return summary(m,sha);
}

export async function verifyRevision(expected){
 const bytes=await readFile(join(OUT,'manifest.json')),m=json(bytes),sha=digest(bytes);
 assert.equal((await readFile(join(OUT,'manifest.sha256'),'utf8')).trim(),sha,'revision-manifest-digest-mismatch');
 if(expected!==undefined)assert.equal(sha,expected,'revision-owner-hash-mismatch');
 assert.equal(m.version,VERSION);assert.equal(m.maxNewCalls,1);assert.equal(m.retry,false);assert.equal(m.fallback,false);
 assert.deepEqual(m.limits,REV_LIMITS);assert.deepEqual(m.sourcePins,await pins(),'revision-code-modified');
 const p=await revisionSource();assert.deepEqual(m.initial,p.initial);assert.deepEqual(m.slot,p.slot);
 for(const [file,hash] of [['request-initial.json',p.initial.requestSha256],
  ['receipt-initial.json',p.initial.receiptSha256],['request-revision.json',p.revisionSha],['verified-feedback.json',digest(pretty(p.feedback))]])await exact(OUT,file,hash);
 assert.equal(m.feedbackSha256,digest(pretty(p.feedback)));return {...p,m,sha};
}

async function paid(sha,cap){
 const p=await verifyRevision(sha),m=p.m,b=m.budget;
 assertOwnerApproval(p.sha,cap,sha,b.cumulativeCapMicroUSD);
 await missing(join(OUT,'attempt.json'));await missing(join(OUT,'dispatch.json'));
 const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();
 assert(secret.length>=16,'setup-blocker-key-missing-in-process');
 await mkdir(COMMON,{recursive:true});const lock=await open(LOCK,'wx');
 try{
  await lock.writeFile(pretty({kind:VERSION,sha,at:new Date().toISOString()}));await lock.sync();
  await missing(join(OUT,'attempt.json'));
  const h=await heldLedger();await assertLocalInventory(h.ledger);
  assert.deepEqual(h.ledger,m.frozenLedger);assert.deepEqual(h.cloud,m.lastCloudReceipt);assert.deepEqual(budget(p,h),b);
  const fresh=await readPilotLedger();verifyCloudState(m.lastCloudReceipt,fresh);
  await draft('attempt.json',{at:new Date().toISOString(),kind:VERSION,manifestSha256:sha,maxCalls:1,
   capMicroUSD:b.localChainCapAfterAttemptMicroUSD,capMicroUSDScope:'local-attempt-chain-not-aggregate',
   reservedMicroUSD:b.reserveMicroUSD,approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,
   priorPilotBudgetRecheck:fresh,approval:'manual-owner-explicit-cap',retry:false});
  const r=await runOneRevision({dir:OUT,slot:p.slot,send:bytes=>receive(bytes,secret,{headerMs:REV_LIMITS.headersMs,
   bodyMs:REV_LIMITS.bodyMs,maxBytes:REV_LIMITS.responseBytes,networkUntil:performance.now()+REV_LIMITS.requestMs}),
   assess:wire=>assess(wire,p.slot,p.scope,secret)});
  return {providerCalls:1,complete:r.complete,schemaValid:r.schemaValid,estimatedCostMicroUSD:r.estimatedCostMicroUSD,
   stop:r.stop,editorialReviewPending:true,nextRun:false};
 }finally{await lock.close();await unlink(LOCK);}
}

async function reviewInputs(){
 const p=await verifyRevision(),bytes=await readFile(join(OUT,'receipt-revision.json')),receipt=json(bytes),receiptSha=digest(bytes);
 const dispatch=json(await readFile(join(OUT,'dispatch.json')));
 assert.equal(receipt.requestSha256,p.revisionSha);assert.equal(dispatch.requestSha256,p.revisionSha);
 if(receipt.complete){
  const raw=json(receipt.rawEnvelope);assert.equal(raw.model,p.slot.model);
  const decoded=decodeObservationReply(p.scope.plan,p.scope.target,raw.choices[0].message.content);
  assert.deepEqual(receipt.cells,decoded.cells);
 }
 return {...p,receipt,receiptSha};
}
async function reviewStep(command,approval){
 const p=await reviewInputs();
 if(command==='--review-template'){await draft('review-template.json',templateReview(p));return {reviewPending:true};}
 const review=json(await readFile(join(OUT,'editorial-review.json'))), result=compareRevision({...p,review});
 if(command==='--review-report'){await draft('review-offline.json',result);return {promotionAllowed:result.promotionAllowed,providerCalls:0};}
 const reported=json(await readFile(join(OUT,'review-offline.json')));assert.deepEqual(reported,result);
 return saveVerifiedLesson({dir:OUT,result,editorialApproval:approval});
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
  const [command,...args]=process.argv.slice(2);let result;
  if(command==='--prepare-offline'&&!args.length)result=await prepareRevision();
  else if(command==='--verify'&&args.length<=1){const p=await verifyRevision(args[0]);result=summary(p.m,p.sha);}
  else if(['--review-template','--review-report'].includes(command)&&!args.length)result=await reviewStep(command);
  else if(command==='--promote-reviewed'&&args.length===1&&args[0]==='APPROVE_FICTIONAL_LESSON')result=await reviewStep(command,args[0]);
  else {assert(command==='--paid-qa'&&args.length===4&&args[0]==='--expected-manifest-sha256'&&args[2]==='--approved-cap-microusd',
   'explicit-owner-approval-and-manifest-required');result=await paid(args[1],args[3]);}
  console.log(JSON.stringify(result));
 }catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'revision-stopped-no-credential-logged');process.exitCode=1;}
}
