import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadRecorded,build,markdown} from './review-results.mjs';
import {RUN} from './run.mjs';
import {sha} from '../prepare-paired-details.mjs';
const c=await loadRecorded(),x=build(c);

test('six exact frozen first-round bodies, saved receipts/usage and parser results revalidate offline',()=>{
 assert.equal(c.sessions.length,6);assert.equal(c.manifest.sessionsPlan.length,6);assert.equal(c.completion.endpointGenerations,6);assert.equal(x.candidate.length,36);
 assert(c.sessions.every(s=>s.completeFinal&&s.validation.status==='valid'&&s.rounds.length===1));
});
test('zero source-tool executions: acceptance of the tool definition is NOT a real MCP/provider round-trip',()=>{
 assert(c.sessions.every(s=>s.toolCalls.length===0&&s.toolExecutions===0&&s.sdkResult.toolCalls===0));assert.equal(x.summary.execution.toolExecutions,0);
 assert.equal(x.summary.decision.preregisteredGates.sourceLookupObservedInEachLanguage,false);assert.equal(x.summary.execution.localSDKHelloRequestsRefused,6);
});
test('all sections are exact source spans; no text repaired, skipped, duplicated or cross-attributed',()=>{
 for(const s of c.sessions){const rows=x.candidate.filter(r=>r.session===s.session).sort((a,b)=>a.sourceFragment.start-b.sourceFragment.start);assert.equal(rows.length,6);assert.equal(rows.map(r=>r.text).join(''),s.validation.analysis);
  for(const r of rows){assert.equal(s.validation.analysis.slice(r.sourceFragment.start,r.sourceFragment.end),r.text);assert.equal(r.sourceAnalysisSha256,sha(s.validation.analysis));const p=c.plans.find(p=>p.id===s.session);assert.equal(r.participant,p.target.author);assert.equal(r.target,p.target.key);
   for(const e of r.reviewerSourcePassages){assert(p.target.eligible_ids.includes(e.id));assert(e.position<=p.target.ordinal);assert.equal(e.text,p.target.prefix[e.position].parts.map(p=>p.text).join(''));assert(e.provenance.includes('NOT a model'));}
  }
 }
});
test('baseline primary judgments and all references preserved, not regraded to favor candidate',()=>{
 for(const a of x.base){const original=c.baseClaims.find(cl=>cl.id===a.sourceReviewId);assert.equal(a.sourceReviewSha256,sha(JSON.stringify(original)));for(const k of ['correct','explanationCorrect','evidenceRelevant','evidenceSufficient','actorAndSourceCorrect','futureKnowledge','contradiction'])assert.equal(a[k],original[k]);assert.equal(a.text,original.text);}
 assert.deepEqual(x.summary.fullPlan.base.integral,28);assert.equal(x.summary.fullPlan.base.fullyRecovered,19);assert.equal(x.summary.important.baseRecovered,5);
 for(const b of x.candidate)assert.deepEqual(b.reference,c.references.find(r=>r.id===b.id));
});
test('better integral total cannot hide EN losses, omitted self-repair or the important Continuity regression',()=>{
 assert.equal(x.summary.fullPlan.jarvis.integral,30);assert.equal(x.summary.fullPlan.jarvis.verdictAgreement,32);assert.equal(x.summary.fullPlan.jarvis.fullyRecovered,18);
 assert.equal(x.summary.fullPlan.base.sufficientEvidenceOrJustifiedMissing,29);assert.equal(x.summary.fullPlan.jarvis.sufficientEvidenceOrJustifiedMissing,31);
 assert.equal(x.summary.perLanguage.find(r=>r.language==='ro').jarvis.integral,16);assert.equal(x.summary.perLanguage.find(r=>r.language==='en').jarvis.integral,14);
 assert.equal(x.summary.important.jarvisRecovered,4);assert.equal(x.summary.important.losses[0].id,'CA-NEW-EN-01:t9:continuity');
 assert.equal(x.candidate.find(r=>r.id==='CA-NEW-RO-01:t4:repair').behaviorStatus,'omitted');assert.equal(x.candidate.find(r=>r.id==='CA-NEW-RO-01:t10:listening').correct,false);
 assert.equal(x.summary.decision.advance,false);assert.equal(x.summary.decision.preregisteredGates.allBaseIntegralBehaviorsPreserved,false);assert.equal(x.summary.decision.preregisteredGates.strictGlobalBenefitBeyondDocumentation,false);
});
test('mixed prose and disputed reference remain visible; excluding the dispute does not change decision',()=>{
 const d=x.candidate.find(r=>r.id==='CA-NEW-EN-01:t7:continuity');assert.equal(d.modelPolarity,'counter-or-abstain');assert.equal(d.referenceDisputed,true);assert.equal(d.reference.label,'support');assert.equal(d.reference.alternative,'abstain');
 assert.equal(x.summary.excludingUnchangedDispute.base.cells,35);assert.equal(x.summary.excludingUnchangedDispute.base.fullyRecovered,19);assert.equal(x.summary.excludingUnchangedDispute.jarvis.fullyRecovered,18);
 const clarity=x.candidate.find(r=>r.id==='CA-NEW-EN-01:t9:clarity');assert.equal(clarity.verdictAgrees,true);assert.equal(clarity.unsupportedQualification,true);assert.equal(clarity.integral,false);
});
test('quotes remain literal, including wrong capitalization/ce versus care; source truth is separate',()=>{
 assert.deepEqual(x.summary.citations.map(r=>[r.exact,r.occurrences,r.noRecognizedQuotes]),[[10,11,1],[7,9,3]]);
 const r=x.candidate.find(r=>r.id==='CA-NEW-RO-01:t10:listening');assert(r.text.includes('nu îți explic la ce întrebare mă refeream'));assert.equal(r.literalQuotes.exact,0);
 const report=markdown(x);assert(report.includes(r.text));assert(report.includes('netagată separat în relectura istorică'));
});
test('all six costs retained, SDK estimates are not a DeepInfra invoice; no reservation reclaimed',()=>{
 assert(Math.abs(x.summary.timingAndCost.jarvisCostFromUsageAndFrozenTariffUSD-.0021975)<1e-12);assert.equal(x.summary.timingAndCost.jarvisActualInvoiceUSD,null);assert.equal(x.summary.timingAndCost.conservativeCumulativeCapMicroUSD,2599976);
 assert.equal(x.summary.timingAndCost.unusedReservationNotAutomaticallyReclaimed,true);assert.equal(x.summary.paidCallsByThisReport,0);assert.equal(x.summary.resources.length,6);
});
test('recorded attempt and completion remain byte-identical to the pre-review inventory',async()=>{
 for(const f of c.originalFiles){const b=await readFile(RUN+'/'+f.path);assert.equal(sha(b),f.sha256);assert.equal(b.length,f.bytes);}
});
