import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {finalize,MARKS,EVIDENCE,reviewSections} from './finalize-full-eight-grounding.mjs';
import {RUN,BASE} from './probe-full-eight-grounding.mjs';
import {sha} from './prepare-paired-details.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';
const c=await finalize(),s=c.summary,rows=c.review.rows;

test('24 complete receipts reproduced, no new paid calls or modifications of source text',()=>{
 assert.equal(c.verification.receiptsReproduced,24);assert.equal(c.verification.newPaidCalls,0);assert(c.verification.allOriginalAnalysesPreserved);
 assert.equal(s.technical.JSONConforming,24);assert.equal(s.technical.reviewedCandidateCells,144);
});
test('all 144 semantic judgments retained, with six per target and no class inferred by parser',()=>{
 assert.equal(rows.length,144);assert.equal(new Set(rows.map(r=>r.id)).size,144);
 for(let i=0;i<24;i++){assert.match(MARKS[i][0],/^[SCA?]{6}$/);assert.match(MARKS[i][1],/^[01]{6}$/);assert.match(EVIDENCE[i],/^[01]{6}$/);}
 for(const r of c.responses)assert.deepEqual(rows.filter(x=>x.request===r.request).map(x=>x.center),SEMANTIC);
 assert.equal(rows.filter(r=>r.interpretedLabel===null).length,1);
});
test('parser remains 143/144 while raw review finds the explicit Reflection sentence',()=>{
 assert.equal(c.view.coverage.delimitedSemanticSections,143);assert.deepEqual(s.technical.manualReviewLocators,['NEW-RO-02:t7:reflection']);
 const r=rows.find(r=>r.id==='NEW-RO-02:t7:reflection');assert.equal(r.presentationStatus,'center-not-delimited');assert.equal(r.technicalUnavailable,false);
 assert.equal(r.interpretedLabel,'abstain');assert(r.claimAsWritten.startsWith('Nu există dovezi suficiente pentru a evalua Reflecție'));
 for(const x of c.responses){assert.equal(reviewSections(x.analysis,x.prefix).map(s=>s.claim).join(''),x.analysis);
  for(const r of rows.filter(r=>r.request===x.request))assert.equal(r.claimAsWritten,x.analysis.slice(r.claimStartUTF16,r.claimEndUTF16));}
});
test('baseline rows and every original score are reused without rescoring',async()=>{
 const old=JSON.parse(await readFile(join(BASE,'semantic-judgments.json'),'utf8')),sum=JSON.parse(await readFile(join(BASE,'summary.json'),'utf8'));
 assert.deepEqual(c.comparison.pairs.map(p=>p.baseline),old.rows);assert.deepEqual(s.aggregate.base,sum.aggregate);
 assert.equal(s.aggregate.base.conclusionAgreement,130);assert.equal(s.aggregate.base.correctGroundedConclusionAndExplanation,125);assert.equal(s.aggregate.base.fullySupported,113);
});
test('total improvement does not override the exact predeclared semantic gate',()=>{
 assert.equal(s.aggregate.candidate.conclusionAgreement,133);assert.equal(s.aggregate.candidate.correctGroundedConclusionAndExplanation,128);assert.equal(s.aggregate.candidate.fullySupported,123);
 assert.equal(s.decision.bothLanguagesGainFullySupportedBehavior,true);assert.equal(s.decision.advance,false);assert.equal(s.decision.productAccepted,false);
 assert.deepEqual(s.decision.protectedLost,['NEW-RO-02:t4:expression','NEW-RO-02:t11:listening']);
 assert.deepEqual(s.decision.gates.map(g=>g.language+'/'+g.center),['ro/listening','ro/expression','en/listening','en/expression']);
});
test('eight documentary gains are distinct from three newly supported positive explanations',()=>{
 assert.equal(s.changes.documentationOnlyGain,8);assert.equal(s.changes.newSemanticBehaviorRecovery,3);
 const semantic=c.comparison.pairs.filter(p=>p.newSemanticBehaviorRecovery).map(p=>p.id);
 assert.deepEqual(semantic,['NEW-RO-02:t11:clarity','NEW-EN-01:t2:listening','NEW-EN-01:t7:listening']);
 assert.equal(s.changes.groundedCorrection,7);assert.equal(s.changes.groundedRegression,4);assert.equal(s.changes.fullCorrection,14);assert.equal(s.changes.fullRegression,4);
});
test('four original citation deficits remain and are not filled after generation',()=>{
 assert.equal(s.deficitOutcome.length,12);assert.equal(s.deficitOutcome.filter(r=>r.documentationOnlyGain).length,8);
 const remaining=s.deficitOutcome.filter(r=>!r.nowFullySupported);assert.equal(remaining.length,4);assert(remaining.every(r=>r.id.startsWith('NEW-RO-02:t10:')&&!r.nowLiteralB));
 assert.deepEqual(s.resources.candidate.citations.noQuotes,['NEW-RO-02:t10']);
});
test('all 64 detected quotes are literal, repeated occurrences are separately counted',()=>{
 const q=s.resources.candidate.citations;assert.equal(q.occurrences,64);assert.equal(q.exact,64);assert.equal(q.distinctWithinResponse,52);assert.equal(q.distinctExactWithinResponse,52);assert.equal(q.nonliteral.length,0);
 assert.equal(s.resources.base.citations.exact,49);assert.equal(s.resources.base.citations.occurrences,53);
});
test('exact quotation and sufficient evidence cannot repair the wrong semantic explanation',()=>{
 const r=rows.find(r=>r.id==='NEW-RO-02:t4:expression');assert(r.conclusionAgreement);assert(r.evidenceSufficient);assert(r.literalEvidenceConditionMet);
 assert(!r.concreteCorrectExplanation);assert(!r.fullySupported);assert(r.claimAsWritten.includes('teama'));
 const rep=rows.find(r=>r.id==='NEW-RO-02:t8:repair');assert(rep.conclusionAgreement);assert(!rep.concreteCorrectExplanation);assert(!rep.evidenceSufficient);
});
test('earlier question is not attributed to the current contribution, no future leakage claimed',()=>{
 const r=rows.find(r=>r.id==='NEW-RO-02:t8:repair');assert(r.claimAsWritten.includes('solicită o lămurire'));assert(r.note.includes('t6'));assert(r.note.includes('nu este demonstrată folosirea viitorului'));
 assert.equal(r.contradiction,false);assert.equal(r.technicalUnavailable,false);
});
test('correct class and semantic explanation are separated from the requested-language defect',()=>{
 const r=rows.find(r=>r.id==='NEW-EN-01:t6:repair');assert(r.conclusionAgreement);assert(r.correctGroundedConclusionAndExplanation);assert(r.realLackForAbstention);
 assert(!r.explanationFullyInRequestedLanguage);assert(!r.fullySupported);assert(r.claimAsWritten.includes('already'));assert.equal(s.language.issues.length,1);
});
test('new ungrounded Listening/Expression on the ordinary preference question remains visible',()=>{
 for(const center of ['listening','expression']){const r=rows.find(r=>r.id==='NEW-EN-01:t10:'+center);assert.equal(r.interpretedLabel,'support');assert.equal(r.reference,'abstain');assert(r.unjustifiedObservation);}
 assert.equal(s.aggregate.base.unjustifiedObservations,8);assert.equal(s.aggregate.candidate.unjustifiedObservations,10);
 assert.equal(s.aggregate.candidate.unjustifiedOutsideDisputed,7);assert.equal(s.aggregate.candidate.positiveSupportOmitted,1);
});
test('all references/disputes and both source-label differences remain fixed',async()=>{
 const refs=JSON.parse(await readFile(join(RUN,'references.json'),'utf8'));for(const r of rows){const ref=refs.find(f=>f.id===r.id);assert.equal(r.reference,ref.label);assert.equal(r.sourceReference,ref.originalLabel);assert.equal(r.referenceBoundary,ref.referenceBoundary);}
 assert.equal(s.referenceSensitivity.disputed.length,5);assert(s.referenceSensitivity.originalAndDerivedReferencesUnchanged);assert.equal(s.referenceSensitivity.primaryRows,144);
 assert.equal(s.aggregate.candidate.byClass.counter.recall,null);
});
test('all class matrices and paired corrections/regressions reconcile on the complete denominator',()=>{
 let n=0,full=0;for(const l of ['ro','en'])for(const center of SEMANTIC){const g=s.grouped[l][center];assert.equal(g.candidate.n,12);
  assert.equal(Object.values(g.candidate.confusion).flatMap(x=>Object.values(x)).reduce((a,b)=>a+b,0),12);n+=g.candidate.n;full+=g.candidate.fullySupported;
  if(center==='expression')assert.deepEqual(Object.keys(g.candidate.byClass),['support','abstain']);}
 assert.equal(n,144);assert.equal(full,s.aggregate.candidate.fullySupported);
 for(const[key,corr,reg]of [['conclusionAgreement','verdictCorrection','verdictRegression'],['correctGroundedConclusionAndExplanation','groundedCorrection','groundedRegression'],['fullySupported','fullCorrection','fullRegression']])assert.equal(s.aggregate.candidate[key]-s.aggregate.base[key],s.changes[corr]-s.changes[reg]);
});
test('four participant views retain six contributions at all eight centers and synthetic RR facts',()=>{
 assert.equal(c.view.participants.length,4);for(const p of c.view.participants){assert.equal(p.analyses.length,6);assert.equal(Object.keys(p.centers).length,8);
  assert.equal(p.centers.reciprocity.observations.self.messages,6);assert.equal(p.centers.reciprocity.score,null);assert.equal(p.centers.rhythm.score,null);assert.equal(p.centers.rhythm.observations.pooledReplyTiming.medianMs,18000);}
 assert(c.verification.savedPresentationUnchanged);const md=c.data['participant-reviewed.md'].toString();
 for(const r of c.responses)assert.equal(md.split('**'+r.target+'**').length-1,6);
});
test('whole conversation costs/latencies retain known estimates and unknown actual charges',()=>{
 const r=s.resources.candidate;assert.equal(r.batchElapsedMs,515228.2621);assert(Math.abs(r.providerEstimatedCostUSD-.00768566)<1e-10);assert.equal(r.actualInvoicedCostUSD,null);
 assert.equal(r.byConversation.length,2);assert(r.byConversation.every(c=>c.requests===12));assert(Math.abs(r.byConversation.reduce((n,c)=>n+c.sumRequestLatencyMs,0)-r.requestLatencyMs.total)<1e-5);
 assert.equal(r.approvedCumulativeCapUSD,1.474649);assert.equal(r.batchReservationUSD,.055846);assert(r.allReservationsRetained);
});
test('frozen request/source hashes and all derived output hashes are verified without API',async()=>{
 const m=JSON.parse(await readFile(join(RUN,'manifest.json'),'utf8'));for(const f of m.artifacts)assert.equal(sha(await readFile(join(RUN,f.path))),f.sha256);
 for(const f of m.sourceArtifacts)assert.equal(sha(await readFile(f.path)),f.sha256);
 for(const f of c.verification.outputs)assert.equal(sha(c.data[f.path]),f.sha256);
 assert.equal(c.verification.newPaidCalls,0);assert.equal(c.verification.referenceLabelsChanged,false);assert.equal(s.decision.automaticNextExperiment,false);
});
