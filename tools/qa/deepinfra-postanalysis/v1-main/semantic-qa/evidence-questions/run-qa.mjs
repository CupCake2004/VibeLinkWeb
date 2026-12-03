// Separate one-shot QA plan. Never modify the consumed predecessor's runner or artifacts.
import assert from 'node:assert/strict';
import {mkdir,open,readFile,unlink,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {OUT as PRIOR,ROOT,COMMON,LOCK,LIMITS,missing,verify as verifyPrior,requestCost,digest,pretty} from '../plan.mjs';
import {executeSerial} from '../run.mjs';
import {compare,reviewTemplate} from '../review.mjs';
import {readPilotLedger,stageBudget} from '../budget.mjs';
import {receive} from '../../../probe-transport-continuation.mjs';
import {assertLocalInventory} from '../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';
import {assertOwnerApproval,verifyCloudState} from '../../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';
import {buildQuestionCandidate,VERSION} from './candidate.mjs';

const RUN='analysis-v1-evidence-questions-qa-1';
const OUT=join(ROOT,'output/private-evaluation/2026-11-20-'+RUN);
const OLD_HASH='00abbb950f52862f4030770516bb8aa0ac98d89a656e33c7bebc61276ccd7e04';
const OLD_SEAL='8eb08496ac82577d3b6362182c2ffbb5a5d9307eac29c37317960dc5a0de8d7d';
const OLD_REPORT='d3b050c343e8207771158dd9890a3460d68b79fdcbc7ec23a8888ab417ccdb9d';
const DIR='tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/evidence-questions/';

async function readPrior(){
 const old=await verifyPrior(OLD_HASH),seal=await readFile(join(PRIOR,'predictions-seal.json'));
 assert.equal(digest(seal),OLD_SEAL,'prior-predictions-seal-changed');
 return old;
}

async function ledgerFrom(old){
 const path=join(PRIOR,'attempt.json'),bytes=await readFile(path),a=JSON.parse(bytes),prev=old.manifest.frozenLedger,b=old.manifest.budget;
 assert.equal(a.manifestSha256,OLD_HASH);assert.equal(a.reservedMicroUSD,b.reserveMicroUSD);
 assert.equal(a.approvedCumulativeCapMicroUSD,b.cumulativeCapMicroUSD);
 const held=prev.conservativeHeldMicroUSD+a.reservedMicroUSD;
 assert.equal(held,a.capMicroUSD);assert.equal(held,b.localChainCapAfterAttemptMicroUSD);
 assert.equal(held+b.pilotDeltaHeldMicroUSD,a.approvedCumulativeCapMicroUSD);
 verifyCloudState(old.manifest.cloudReadOnly,a.priorPilotBudgetRecheck);
 const ledger={...prev,attempts:[...prev.attempts,{path,sha256:digest(bytes),capMicroUSD:held,reservedMicroUSD:a.reservedMicroUSD}],
  conservativeHeldMicroUSD:held,reservationsAfterBaseMicroUSD:held-prev.baseMicroUSD};
 await assertLocalInventory(ledger);
 return {ledger,cloud:a.priorPilotBudgetRecheck,pilotDeltaHeldMicroUSD:b.pilotDeltaHeldMicroUSD,
  approvedCumulativeCapMicroUSD:a.approvedCumulativeCapMicroUSD};
}

function inputs(old){
 const prepared=[],requests=old.requests.map((slot,i)=>{
  const {plan,target,bytes:priorBytes}=old.prepared[i],q=buildQuestionCandidate(plan,target.id),bytes=Buffer.from(JSON.stringify(q.body));
  const priorBody=JSON.parse(priorBytes);
  assert.deepEqual({...q.body,messages:priorBody.messages},priorBody,'non-prompt-change-not-allowed');
  assert.notDeepEqual(q.body.messages,priorBody.messages);
  assert.equal(digest(bytes),q.sha256);
  // Neither the reference rationale nor source metadata with labels is included in the wire body.
  assert(!old.evaluation.cells.some(r=>q.body.messages.some(m=>m.content.includes(r.justification))),'reference-rationale-in-payload');
  prepared.push({plan,target,bytes});
  return {...slot,priorCandidateBodySha256:slot.sha256,sha256:q.sha256,...requestCost(bytes.length)};
 });
 assert.equal(requests.length,16);assert.equal(old.evaluation.cells.length,96);
 return {requests,prepared,evaluation:old.evaluation};
}

const pins=()=>Promise.all(['candidate.mjs','controls.mjs','test.mjs','run-qa.mjs','Start-Comparison.ps1'].map(async file=>
 ({path:DIR+file,sha256:digest(await readFile(join(ROOT,DIR,file)))})));

async function lockFile(file,value){
 const data=pretty(value),handle=await open(join(OUT,file),'wx');
 try{await handle.writeFile(data,'utf8');await handle.sync();}finally{await handle.close();}
 return {file,sha256:digest(data)};
}

async function prepare(){
 await missing(OUT);await missing(LOCK);
 const old=await readPrior(),p=inputs(old),historic=await ledgerFrom(old),cloudReadOnly=await readPilotLedger();
 const budget=stageBudget(p.requests,historic,cloudReadOnly);
 const oldReport=await readFile(join(PRIOR,'report-offline.json'));assert.equal(digest(oldReport),OLD_REPORT);
 const manifest={version:RUN,adapter:VERSION,contract:old.manifest.contract,model:old.manifest.model,endpoint:old.manifest.endpoint,
  settings:old.manifest.settings,limit:LIMITS,concurrency:1,maxCalls:16,retries:0,fallback:false,plannedJudgments:96,disputedJudgments:1,
  scope:'Paired development replay on the same inspected 4 fictional conversations. Not held-out generalization.',
  changed:'Only messages[0] and messages[1]: six evidence-first questions and eligible message IDs, with original multipart text under its message ID.',
  unchanged:'Same model, exact response_format bytes after serialization, settings, order, window selection, reference/criteria, decoder and calculations.',
  holdoutSha256:old.manifest.holdoutSha256,priorManifestSha256:OLD_HASH,priorPredictionsSealSha256:OLD_SEAL,priorReportSha256:OLD_REPORT,
  order:p.requests.map(q=>q.id),requests:p.requests,budget,frozenLedger:historic.ledger,cloudReadOnly,sourcePins:await pins(),
  createdAt:new Date().toISOString(),approved:false,providerCallsDuringPreparation:0,noDeploy:true,productScoresEnabled:false};
 await mkdir(OUT);
 for(const [i,slot] of p.requests.entries())await writeFile(join(OUT,slot.file),p.prepared[i].bytes,{flag:'wx'});
 const receipt=await lockFile('manifest.json',manifest);
 await writeFile(join(OUT,'manifest.sha256'),receipt.sha256+'\n',{flag:'wx'});
 return summary(manifest,receipt.sha256);
}

function summary(m,sha){return {verified:true,manifestSha256:sha,maxCalls:m.maxCalls,plannedJudgments:m.plannedJudgments,
 priorCombinedHeldMicroUSD:m.budget.priorCombinedHeldMicroUSD,reserveMicroUSD:m.budget.reserveMicroUSD,
 cumulativeCapMicroUSD:m.budget.cumulativeCapMicroUSD,providerCalls:0};}

async function verify(approved){
 const bytes=await readFile(join(OUT,'manifest.json')),m=JSON.parse(bytes),sha=digest(bytes);
 assert.equal(sha,(await readFile(join(OUT,'manifest.sha256'),'utf8')).trim(),'manifest-digest-mismatch');
 if(approved!==undefined)assert.equal(sha,approved,'approval-manifest-mismatch');
 assert.equal(m.version,RUN);assert.equal(m.adapter,VERSION);assert.equal(m.priorManifestSha256,OLD_HASH);
 assert.equal(m.priorPredictionsSealSha256,OLD_SEAL);assert.equal(m.priorReportSha256,OLD_REPORT);
 assert.deepEqual(m.limit,LIMITS);assert.deepEqual(m.sourcePins,await pins());
 assert.equal(m.maxCalls,16);assert.equal(m.plannedJudgments,96);assert.equal(m.concurrency,1);assert.equal(m.retries,0);assert.equal(m.fallback,false);
 const old=await readPrior(),p=inputs(old);
 assert.equal(m.contract,old.manifest.contract);assert.equal(m.model,old.manifest.model);assert.equal(m.endpoint,old.manifest.endpoint);
 assert.equal(m.holdoutSha256,old.manifest.holdoutSha256);assert.deepEqual(m.settings,old.manifest.settings);
 assert.deepEqual(p.requests,m.requests);assert.deepEqual(m.order,p.requests.map(q=>q.id));
 for(const [i,slot] of p.requests.entries())assert.deepEqual(await readFile(join(OUT,slot.file)),p.prepared[i].bytes,'request-changed');
 return {...p,manifest:m,manifestSha256:sha,old};
}

async function paid(sha,cap){
 const v=await verify(sha),b=v.manifest.budget;
 assertOwnerApproval(v.manifestSha256,cap,sha,b.cumulativeCapMicroUSD);
 await missing(join(OUT,'attempt.json'));
 const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();
 assert(secret.length>=16,'setup-blocker-key-missing-in-process');
 await mkdir(COMMON,{recursive:true});const lock=await open(LOCK,'wx');
 try{
  await lock.writeFile(pretty({kind:RUN,manifestSha256:sha,at:new Date().toISOString()}));await lock.sync();
  await missing(join(OUT,'attempt.json'));
  const historic=await ledgerFrom(v.old),fresh=await readPilotLedger();
  verifyCloudState(v.manifest.cloudReadOnly,fresh);assert.deepEqual(v.manifest.frozenLedger,historic.ledger);
  assert.deepEqual(stageBudget(v.manifest.requests,historic,fresh),b);
  await lockFile('attempt.json',{at:new Date().toISOString(),kind:RUN,manifestSha256:sha,approval:'manual-owner-cap',maxCalls:16,
   capMicroUSD:b.localChainCapAfterAttemptMicroUSD,capMicroUSDScope:'local-attempt-chain-not-aggregate',approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,
   priorCombinedHeldMicroUSD:b.priorCombinedHeldMicroUSD,reservedMicroUSD:b.reserveMicroUSD,priorPilotBudgetRecheck:fresh,
   retries:0,fallback:false,reservationHeldOnUnknown:true});
  const outcome=await executeSerial(v,{secret,send:receive,load:slot=>readFile(join(OUT,slot.file)),
   dispatch:async slot=>{
    await lockFile('dispatch-'+slot.id+'.json',{at:new Date().toISOString(),id:slot.id,requestSha256:slot.sha256,
     reservedMicroUSD:slot.reserveMicroUSD,manifestSha256:sha,outcomeUntilReceipt:'uncertain'});
    console.log(slot.id+' — trimitere unică, fără retry.');
   },save:(slot,receipt)=>lockFile('prediction-'+slot.id+'.json',{...receipt,manifestSha256:sha})});
  const sealed=await lockFile('predictions-seal.json',{...outcome,manifestSha256:sha,at:new Date().toISOString(),
   semanticReview:'pending-offline',reservationsReleased:false,nextRun:false});
  return {attempted:outcome.attempted,notSent:outcome.notSent,stop:outcome.stop,sealSha256:sealed.sha256,reviewPending:true};
 }finally{await lock.close();await unlink(LOCK);}
}

async function review(mode){
 const v=await verify(),sealBytes=await readFile(join(OUT,'predictions-seal.json')),seal=JSON.parse(sealBytes),predictions=new Map();
 assert.equal(seal.manifestSha256,v.manifestSha256);assert.equal(seal.planned,16);assert(Number.isSafeInteger(seal.attempted)&&seal.attempted>=0&&seal.attempted<=16);
 assert.deepEqual(seal.notSent,v.requests.slice(seal.attempted).map(x=>x.id));
 assert(seal.receipts.length===seal.attempted||seal.stop==='batch-time-budget-after-marker'&&seal.receipts.length===seal.attempted+1);
 for(const [i,receipt] of seal.receipts.entries()){
  const slot=v.requests[i];assert.equal(receipt.file,'prediction-'+slot.id+'.json');
  const bytes=await readFile(join(OUT,receipt.file)),r=JSON.parse(bytes);
  assert.equal(digest(bytes),receipt.sha256);assert.equal(r.id,slot.id);assert.equal(r.requestSha256,slot.sha256);assert.equal(r.manifestSha256,v.manifestSha256);
  assert.equal(r.notSent===true,i>=seal.attempted);assert.equal(r.cells.length,6);assert.equal(new Set(r.cells.map(c=>c.center)).size,6);
  for(const cell of r.cells)predictions.set([slot.binding.roomId,slot.binding.contribution,cell.center].join(':'),cell);
 }
 const sealSha256=digest(sealBytes),template=reviewTemplate(v,{predictions,sealSha256});
 if(mode==='--template')return lockFile('review-template.json',template);
 const reviewBytes=await readFile(join(OUT,'semantic-review.json')),copy=JSON.parse(reviewBytes),judgments=new Map();
 for(const t of copy.targets)for(const cell of t.cells){
  assert(!judgments.has(cell.id));judgments.set(cell.id,cell.review);
  if(cell.review!==null)cell.review={attributionCorrect:null,evidence:null,justificationCorrect:null,counterDemonstrated:null,absenceOrUncertaintyReal:null,notes:null};
 }
 assert.deepEqual(copy,template,'review-input-or-template-edited');
 const result=compare(v,predictions,judgments),priorBytes=await readFile(join(PRIOR,'report-offline.json'));
 assert.equal(digest(priorBytes),OLD_REPORT);const prior=JSON.parse(priorBytes),priorById=new Map(prior.rows.map(r=>[r.id,r]));
 const paired=result.rows.map(row=>{
  const old=priorById.get(row.id);assert.deepEqual(row.reference,old.reference);
  return {id:row.id,language:row.language,center:row.center,disputed:row.disputed,technical:[old.status,row.status],
   verdict:[old.verdictCorrect,row.verdictCorrect],full:[old.fullCorrect,row.fullCorrect],unsupported:[old.unsupportedVote,row.unsupportedVote]};
 });
 return lockFile('report-offline.json',{...result,sealSha256,reviewSha256:digest(reviewBytes),priorReportSha256:OLD_REPORT,
  paired,priorDecisive:prior.decisive,priorImpact:prior.impact,run:{planned:16,attempted:seal.attempted,stop:seal.stop,notSent:seal.notSent}});
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
  const args=process.argv.slice(2);let result;
  if(args[0]==='--prepare-readonly'&&args.length===1)result=await prepare();
  else if(args[0]==='--verify'&&args.length<=2){const p=await verify(args[1]);result=summary(p.manifest,p.manifestSha256);}
  else if(['--template','--report'].includes(args[0])&&args.length===1)result=await review(args[0]);
  else{
   assert(args.length===5&&args[0]==='--paid-qa'&&args[1]==='--expected-manifest-sha256'&&args[3]==='--approved-cap-microusd',
    'explicit-owner-approval-and-manifest-required');result=await paid(args[2],args[4]);
  }
  console.log(JSON.stringify(result));
 }catch(e){console.error(/^[a-z0-9-]+$/i.test(e.message)?e.message:'comparison-stopped-no-credential-logged');process.exitCode=1;}
}
