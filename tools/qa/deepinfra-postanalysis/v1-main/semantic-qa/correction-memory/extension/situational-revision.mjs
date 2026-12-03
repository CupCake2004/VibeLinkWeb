import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT,LOCK,digest,pretty,missing} from '../../plan.mjs';
import {exclusive} from '../trial.mjs';
import {OUT as PRIOR,verifyRetrieval} from './retrieval-experiment.mjs';
import {verifyGuided,beforeGuidedLedger,appendAttempt,budgetFor,pinFiles,oneSlot,LIMITS,ENDPOINT,qwen,
 writeJson,exact,loadManifest,print,runPaid} from './guided-batch.mjs';
import {loadRun,template,gradeGuided} from './guided-review.mjs';
import {CENTERS,guidedBody} from './guided-feedback.mjs';
import {cases,residualGroups,feedbackForSaved} from './situational-revision-cases.mjs';
import {assertLocalInventory} from '../../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';

const ID='analysis-v1-guided-situational-mixed-2';
export const OUT=join(ROOT,'output/private-evaluation/2026-11-21-'+ID);
export const PRIOR_SHA='a447e624d872972471364f5b3ae15ec2b446632b8164f23d4b181f8e3649e697';
const PRIOR_SEAL='91178fe5ea744029bf18c71d624fec47e965cfbb77ef04cc7b816f4fb23ab7d2';
const PRIOR_REPORT='a67afca8d6da1bba8d0fcdeab51aff085fd60f55d1040e565af83ae16b2e73b7';
const PRIOR_EDITORIAL='f276d89ce0c44dfc349aaac5b6af0eb1d99c5c6a1f51ce37eba1ab1226b11827';
const pins=()=>pinFiles(['situational-revision.mjs','situational-revision-cases.mjs','Start-SituationalRevision.ps1',
 'situational-revision.test.mjs','guided-feedback.mjs','guided-review.mjs','guided-batch.mjs']);

export async function ledgerBeforeRevision(){
 const earlier=await verifyGuided(),base=await beforeGuidedLedger();
 const pre=await appendAttempt(base,{dir:earlier.dir,manifest:earlier.manifest,sha:earlier.sha});
 const prior=await verifyRetrieval(PRIOR_SHA),run=await loadRun(prior);
 assert.equal(run.sealSha,PRIOR_SEAL);assert.equal(run.seal.stop,null);assert.equal(run.receipts.size,32);
 return appendAttempt(pre,{dir:prior.dir,manifest:prior.manifest,sha:prior.sha});
}

export async function revisionInputs(){
 const control=await verifyRetrieval(PRIOR_SHA),run=await loadRun(control);
 assert.equal(run.sealSha,PRIOR_SEAL);assert.equal(run.seal.stop,null);assert.equal(run.receipts.size,32);
 const report=JSON.parse(await exact(PRIOR,'raport-reconciliat.json',PRIOR_REPORT));
 await exact(PRIOR,'editorial-review.json',PRIOR_EDITORIAL);
 assert.equal(report.sealSha256,run.sealSha);assert.equal(report.manualReviewSha256,PRIOR_EDITORIAL);
 const beforeById=new Map(report.rows.memory.map(r=>[r.id,r]));
 const adversePairs=report.decisivePairs.filter(r=>r.integralRegressed||r.coverageLost);
 const agreedWithoutCredit=report.rows.memory.filter(r=>r.verdictCorrect&&!r.fullCorrect);
 assert.equal(adversePairs.filter(x=>x.integralRegressed).length,4);
 assert.equal(adversePairs.filter(x=>x.coverageLost).length,1);
 assert.equal(agreedWithoutCredit.length,12);
 const summaryKeys=[...new Set([...adversePairs,...agreedWithoutCredit].map(r=>r.id.replace('CM-NOVEL-','')))];
 const grouping=Object.values(residualGroups).flatMap(x=>[...x.revised,...x.notRepeated]);
 assert.equal(grouping.length,14);assert.deepEqual(grouping.toSorted(),summaryKeys.toSorted());
 const parts=[];
 for(const short of Object.keys(cases)){
  const key='CM-NOVEL-'+short,initial=control.parts.find(x=>x.slot.target===key&&x.slot.arm==='memory');assert(initial);
  const {slot:s,plan,target}=initial,receipt=run.receipts.get(s.key);assert(receipt.complete&&receipt.schemaValid);
  const rawInitial=await exact(PRIOR,'receipt-'+s.key+'.json',receipt.receiptSha256);
  const text=JSON.parse(receipt.rawEnvelope).choices[0].message.content;
  const rawRequest=await exact(PRIOR,s.file,s.sha256),original=JSON.parse(rawRequest);
  const before=CENTERS.map(center=>beforeById.get(key+':'+center));
  assert.deepEqual(before.map(r=>[r.center,r.status,r.observation,r.technicalReason]),
   receipt.cells.map(c=>[c.center,c.status,c.observation,c.reason]));
  const feedback=feedbackForSaved({target,before,initialRequestSha:s.sha256,initialText:text});
  const body=guidedBody(original,text,feedback),p=oneSlot({key:key.replace(':','-'),plan,target,body,arm:'guided-revision'});
  assert.deepEqual(body.messages.slice(0,2),original.messages);assert.equal(body.messages[2].content,text);
  p.before=before;p.feedback=feedback;p.rawInitial=rawInitial;p.rawRequest=rawRequest;
  p.slot.initial={arm:'memory',libraryVersion:s.libraryVersion,archivedRequest:s.file,archivedReceipt:'receipt-'+s.key+'.json',
   requestSha256:s.sha256,receiptSha256:receipt.receiptSha256,replySha256:digest(text),feedbackSha256:digest(pretty(feedback)),
   preserved:feedback.cells.filter(c=>c.assessment==='preserve').map(c=>c.center),
   corrections:feedback.cells.filter(c=>c.assessment==='correct').map(c=>c.center),
   originalInvalid:before.filter(x=>x.status==='technical-invalid').map(x=>({center:x.center,reason:x.technicalReason}))};
  parts.push(p);
 }
 assert.equal(parts.length,6);assert.equal(new Set(parts.map(p=>p.slot.target)).size,6);
 assert(adversePairs.every(x=>parts.some(p=>p.before.some(r=>r.id===x.id))));
 const reviewedCases=summaryKeys.map(id=>{
  const fullId='CM-NOVEL-'+id,r=beforeById.get(fullId),pair=report.decisivePairs.find(x=>x.id===fullId);
  return {id:fullId,selected:parts.some(p=>p.before.some(r=>r.id===fullId)),regressed:pair.integralRegressed,
   lostCoverage:pair.coverageLost,verdictAgreedWithoutFull:agreedWithoutCredit.includes(r),status:r.status,
   issue:r.review?.notes??r.technicalReason,original:r.observation};
 });
 return {parts,v:control.v,audit:{previousSealSha256:run.sealSha,regressions:4,lostCoverage:1,agreedWithoutFull:12,
  distinctIssues:14,coveredDistinctIssues:reviewedCases.filter(x=>x.selected).length,groups:residualGroups,rows:reviewedCases}};
}

export async function prepare(){
 await missing(OUT);await missing(LOCK);
 const p=await revisionInputs(),h=await ledgerBeforeRevision();await assertLocalInventory(h.ledger);
 const m={id:ID,state:'prepared-not-approved',model:qwen,endpoint:ENDPOINT,maxCalls:p.parts.length,maxRevisionsPerTarget:1,
  concurrency:1,limits:LIMITS,retry:false,fallback:false,omega:false,restoreOriginal:false,lockCells:false,autoPromote:false,
  initialManifestSha256:PRIOR_SHA,initialSealSha256:PRIOR_SEAL,initialReviewSha256:PRIOR_REPORT,
  requests:p.parts.map(x=>x.slot),sourcePins:await pins(),auditSha256:digest(pretty(p.audit)),
  frozenLedger:h.ledger,lastCloudReceipt:h.cloud,budget:budgetFor(p.parts,h)};
 const bytes=pretty(m),sha=digest(bytes);await mkdir(OUT);
 for(const q of p.parts){const s=q.slot;await exclusive(join(OUT,s.file),q.bytes);
  await exclusive(join(OUT,'initial-receipt-'+s.key+'.json'),q.rawInitial);
  await exclusive(join(OUT,'initial-request-'+s.key+'.json'),q.rawRequest);
  await writeJson(OUT,'feedback-'+s.key+'.json',q.feedback);
 }
 await writeJson(OUT,'audit-residual.json',p.audit);
 await exclusive(join(OUT,'manifest.json'),bytes);await exclusive(join(OUT,'manifest.sha256'),sha+'\n');
 return print(m,sha);
}

export async function verify(expected){
 const {manifest:m,sha}=await loadManifest(OUT,expected),p=await revisionInputs();
 assert.equal(m.id,ID);assert.equal(m.model,qwen);assert.equal(m.endpoint,ENDPOINT);
 assert.equal(m.maxCalls,6);assert.equal(m.maxRevisionsPerTarget,1);assert.equal(m.concurrency,1);
 for(const k of ['retry','fallback','omega','restoreOriginal','lockCells','autoPromote'])assert.equal(m[k],false);
 assert.deepEqual(m.limits,LIMITS);assert.deepEqual(m.sourcePins,await pins());
 assert.equal(m.initialManifestSha256,PRIOR_SHA);assert.equal(m.initialSealSha256,PRIOR_SEAL);assert.equal(m.initialReviewSha256,PRIOR_REPORT);
 assert.deepEqual(m.requests,p.parts.map(x=>x.slot));assert.equal(m.auditSha256,digest(pretty(p.audit)));
 await exact(OUT,'audit-residual.json',m.auditSha256);
 for(const {slot:s} of p.parts)for(const [f,sha] of [[s.file,s.sha256],['feedback-'+s.key+'.json',s.initial.feedbackSha256],
   ['initial-request-'+s.key+'.json',s.initial.requestSha256],['initial-receipt-'+s.key+'.json',s.initial.receiptSha256]])await exact(OUT,f,sha);
 return {...p,manifest:m,sha,dir:OUT};
}

export async function reviewedRevision(){
 const p=await verify(),r=await loadRun(p),manual=await readFile(join(OUT,'editorial-review.json'));
 const report={...gradeGuided(p,r,JSON.parse(manual)),manualReviewSha256:digest(manual)};
 return {p,r,report};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT));const [cmd,...a]=process.argv.slice(2);let result;
  if(cmd==='--prepare-offline'&&!a.length)result=await prepare();
  else if(cmd==='--verify'&&a.length<=1){const p=await verify(a[0]);result=print(p.manifest,p.sha);}
  else if(cmd==='--template'&&!a.length){const p=await verify(),r=await loadRun(p);await writeJson(OUT,'review-template.json',template(p,r));result={providerCalls:0};}
  else if(cmd==='--report'&&!a.length){const {report}=await reviewedRevision();await writeJson(OUT,'report-offline.json',report);result={providerCalls:0};}
  else{
   assert(cmd==='--paid-qa'&&a.length===4&&a[0]==='--expected-manifest-sha256'&&a[2]==='--approved-cap-microusd','explicit-owner-approval-required');
   result=await runPaid(await verify(a[1]),a[1],a[3],ledgerBeforeRevision);
  }
  console.log(JSON.stringify(result));
 }catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'situational-revision-stopped-no-credential-logged');process.exitCode=1;}
}
