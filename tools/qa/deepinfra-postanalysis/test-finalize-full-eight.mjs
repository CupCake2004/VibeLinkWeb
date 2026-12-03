import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {finalize,MARKS,EVIDENCE,reviewSpans,metrics,MANIFEST_SHA} from './finalize-full-eight.mjs';
import {RUN} from './probe-full-eight.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';
import {sha} from './prepare-paired-details.mjs';
const c=await finalize(),rows=c.review.rows;

test('24 frozen receipts reproduced; no new paid call and no source repair',()=>{
 assert.equal(c.verification.receiptsReproduced,24);assert.equal(c.verification.newPaidCalls,0);
 assert.equal(c.verification.sourceAnalysesPreserved,24);assert.equal(c.summary.technical.JSONConforming,24);
 assert.equal(c.summary.manifestSha256,MANIFEST_SHA);assert.equal(c.summary.decision.productAccepted,false);
});
test('all 144 manual judgments, same six centers per contribution, including uncertain prose',()=>{
 assert.equal(rows.length,144);assert.equal(new Set(rows.map(r=>r.id)).size,144);
 for(let i=0;i<24;i++){assert.match(MARKS[i][0],/^[SCA?]{6}$/);assert.match(MARKS[i][1],/^[01]{6}$/);assert.match(EVIDENCE[i],/^[01]{6}$/);}
 for(const r of c.responses)assert.deepEqual(rows.filter(x=>x.request===r.request).map(x=>x.center),SEMANTIC);
 assert.equal(rows.filter(r=>r.interpretedLabel===null).length,6);
 assert(rows.filter(r=>r.interpretedLabel===null).every(r=>!r.conclusionAgreement&&!r.fullySupported&&!r.technicalUnavailable));
});
test('offline span location is lossless and does not rewrite the original 132/144 presentation',()=>{
 for(const r of c.responses){const s=reviewSpans(r.analysis,r.prefix);assert.equal(s.map(x=>x.claim).join(''),r.analysis);
  for(const x of rows.filter(x=>x.request===r.request))assert.equal(x.claimAsWritten,r.analysis.slice(x.claimStartUTF16,x.claimEndUTF16));}
 assert.equal(c.presentation.coverage.delimitedSemanticSections,132);assert.equal(c.summary.parserGaps.length,12);
 assert.equal(c.summary.technical.rawSectionsLocatedForOfflineReview,144);assert(c.verification.originalParticipantPresentationPreserved);
});
test('no relevant B explanation may be inferred merely from a quote match',()=>{
 const a=rows.find(r=>r.request==='15'&&r.center==='listening');assert(a.conclusionAgreement);assert(a.literalEvidenceConditionMet);
 assert(!a.concreteCorrectExplanation);assert(!a.evidenceSufficient);assert(!a.fullySupported);
 const b=rows.find(r=>r.request==='20'&&r.center==='listening');assert(b.conclusionAgreement);assert(b.evidenceSufficient);
 assert(!b.concreteCorrectExplanation);assert(!b.fullySupported);
});
test('generic confirmation is not silently converted to grounded Listening',()=>{
 const a=rows.find(r=>r.request==='19'&&r.center==='listening');assert.equal(a.reference,'abstain');assert.equal(a.interpretedLabel,'support');
 assert(a.unjustifiedObservation);assert(!a.fullySupported);assert.equal(a.sourceReference,'support');
});
test('missing quotation is citation failure, not automatically wrong verdict',()=>{
 const a=rows.find(r=>r.request==='11'&&r.center==='expression');assert(a.conclusionAgreement);assert(a.concreteCorrectExplanation);
 assert(a.evidenceSufficient);assert(!a.literalEvidenceConditionMet);assert(!a.fullySupported);
 const b=rows.find(r=>r.request==='08'&&r.center==='expression');assert(b.fullySupported);assert(b.ownQuoteAudit.every(q=>q.exact));
 assert(c.summary.resources.citations.nonliteral.some(q=>q.request==='08'));
});
test('all matrices keep denominator twelve; Expression has two active classes only',()=>{
 let n=0,a=0,g=0,f=0;for(const l of ['ro','en'])for(const center of SEMANTIC){const m=c.summary.grouped[l][center];
  assert.equal(m.n,12);assert.equal(Object.values(m.confusion).flatMap(x=>Object.values(x)).reduce((n,x)=>n+x,0),12);
  if(center==='expression')assert.deepEqual(Object.keys(m.byClass),['support','abstain']);
  n+=m.n;a+=m.conclusionAgreement;g+=m.correctGroundedConclusionAndExplanation;f+=m.fullySupported;}
 assert.equal(n,144);assert.equal(a,c.summary.aggregate.conclusionAgreement);assert.equal(g,c.summary.aggregate.correctGroundedConclusionAndExplanation);assert.equal(f,c.summary.aggregate.fullySupported);
});
test('positive behaviors are counted separately from abundant abstentions; counter unmeasured',()=>{
 const ro=c.summary.grouped.ro,en=c.summary.grouped.en;
 assert.equal(ro.repair.byClass.support.referenceN,3);assert.equal(ro.repair.byClass.support.truePositive,2);
 assert.equal(en.repair.byClass.support.truePositive,3);
 for(const l of [ro,en]){assert.equal(l.reflection.byClass.support.referenceN,1);assert.equal(l.reflection.byClass.support.truePositive,1);
  for(const center of SEMANTIC){assert.equal(l[center].counterRecallMeasured,false);if(center!=='expression')assert.equal(l[center].byClass.counter.recall,null);}}
});
test('constant baselines expose the all-support Clarity and mostly-absent Reflection',()=>{
 const k=c.summary.descriptiveConstants;assert.equal(k.alwaysSupportAgreement,85);assert.equal(k.alwaysAbstainAgreement,59);assert.equal(k.denominator,144);
 assert(k.notSelectionCriteria);for(const l of ['ro','en']){assert.equal(k.byLanguageCenter[l].clarity.alwaysSupport,12);assert.equal(k.byLanguageCenter[l].reflection.alwaysAbstain,11);}
});
test('explicit contradiction stays visible, not repaired or made into correct abstention',()=>{
 const a=rows.find(r=>r.request==='09'&&r.center==='repair');assert(a.contradiction);assert.equal(a.interpretedLabel,null);
 assert(a.claimAsWritten.includes('B face o întrebare'));assert(a.claimAsWritten.includes('nu se observă o întrebare țintită'));
 assert(a.positiveSupportOmitted);assert.equal(c.summary.aggregate.contradictions,1);
});
test('references are not adjudicated after inference: five disputed and two disclosed changes',async()=>{
 const refs=JSON.parse(await readFile(join(RUN,'references.json'),'utf8'));
 for(const r of rows){const f=refs.find(f=>f.id===r.id);assert.equal(r.reference,f.label);assert.equal(r.sourceReference,f.originalLabel);assert.equal(r.referenceBoundary,f.referenceBoundary);}
 assert.equal(c.summary.referenceSensitivity.disputed.length,5);assert.equal(c.summary.referenceSensitivity.changedCells.length,2);
 assert.equal(c.summary.referenceSensitivity.sourceLabelsOnly.conclusionAgreement,130);
 assert.equal(c.summary.referenceSensitivity.disputedRemainInPrimaryDenominators,true);
 assert.equal(c.summary.referenceSensitivity.excludingDisputedDiagnosticOnly.n,139);
});
test('four participant views each retain six contributions and all eight centers without filtering',()=>{
 assert.equal(c.summary.perParticipant.length,4);let total=0;
 for(const p of c.summary.perParticipant){assert.equal(p.semantic.n,36);for(const v of Object.values(p.centers))assert.equal(v.n,6);total+=p.semantic.n;
  assert.equal(p.reciprocity.observations.self.messages,6);assert.equal(p.reciprocity.observations.partner.messages,6);
  assert.equal(p.reciprocity.observations.ownTurnShare,.5);assert.equal(p.rhythm.observations.pooledReplyTiming.medianMs,18000);
  assert.equal(p.reciprocity.score,null);assert.equal(p.rhythm.score,null);assert.equal(p.reciprocity.interpretationAccepted,false);assert.equal(p.rhythm.interpretationAccepted,false);}
 assert.equal(total,144);assert.equal(c.summary.technical.filterApplied,false);
 assert.equal(c.presentation.extraSynthesisCalls,0);
});
test('missing structural data remains unavailable, not a zero or a semantic abstention',()=>{
 for(const p of c.presentation.participants){const m=p.centers.rhythm.missingTimestampControl;assert.equal(m.status,'unavailable');assert.equal(m.rhythm,null);assert.equal(m.reciprocity,null);}
 assert(c.summary.limitations.some(l=>l.includes('synthetic fixture')));
});
test('complete conversation costs and latency sum twelve calls; invoice remains unknown',()=>{
 const r=c.summary.resources;assert.equal(r.byConversation.length,2);assert(r.byConversation.every(c=>c.requests===12&&c.actualInvoicedCostUSD===null));
 assert(Math.abs(r.byConversation.reduce((n,c)=>n+c.sumRequestLatencyMs,0)-r.requestLatencyMs.total)<1e-5);
 assert(Math.abs(r.providerEstimatedCostUSD-.00723798)<1e-10);assert.equal(r.actualInvoicedCostUSD,null);
 assert.equal(r.approvedCumulativeCapUSD,1.418803);assert.equal(r.noReservationReleased,true);assert.equal(r.maxOutputTokensObserved,499);
});
test('citations retain case and punctuation failures without replacing source or quote',()=>{
 const q=c.summary.resources.citations;assert.equal(q.occurrences,53);assert.equal(q.exact,49);assert.equal(q.nonliteral.length,4);
 assert.deepEqual(q.nonliteral.map(q=>q.request),['08','10','16','18']);assert.equal(q.responsesWithoutQuotes.length,4);
});
test('reported totals reconcile: no unknown/invalid cell disappears and no acceptance inferred',()=>{
 const a=c.summary.aggregate;assert.equal(a.conclusionAgreement,130);assert.equal(a.correctGroundedConclusionAndExplanation,125);assert.equal(a.fullySupported,113);
 assert.equal(a.unjustifiedObservations,8);assert.equal(a.unjustifiedOutsideDisputed,4);assert.equal(a.wrongAxisOrMixed,6);
 assert.equal(a.n,a.conclusionAgreement+a.unjustifiedObservations+a.wrongAxisOrMixed);assert.equal(a.positiveSupportOmitted,2);
 assert.equal(c.summary.decision.filterAloneWouldRepairObservedSemanticErrors,false);assert.equal(c.summary.decision.automaticNextExperiment,false);
});
test('new report hashes deterministic, all frozen originals and baseline sources unchanged',async()=>{
 const m=JSON.parse(await readFile(join(RUN,'manifest.json'),'utf8'));for(const f of m.artifacts)assert.equal(sha(await readFile(join(RUN,f.path))),f.sha256);
 for(const f of m.sourceArtifacts)assert.equal(sha(await readFile(f.path)),f.sha256);
 for(const f of c.verification.outputs)assert.equal(sha(c.data[f.path]),f.sha256);
 assert.equal(c.verification.referenceLabelsChangedDuringReview,false);
});
