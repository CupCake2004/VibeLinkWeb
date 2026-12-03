import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build,synthesis} from './finalize-offline.mjs';
import {sha} from '../prepare-paired-details.mjs';
import {evaluate} from './review.mjs';
const x=await build(),{comparison:r,c,rows,results,review}=x;
test('exact approved manifest and four real receipts replay offline, not four new calls',()=>{
 assert.equal(c.manifestSha256,'93d10423b06edb12bea3657a8dd2c6022b9b7cc65657d2d5237201c2d7cf871c');assert.equal(results.length,4);assert(results.every(r=>r.completeReply&&r.technicalComplete&&r.transport.httpStatus===200));assert.equal(r.technical.availableSections,48);assert.equal(r.technical.technicalComplete,4);
});
test('all48 source strings are partitioned exactly once, with original qualifiers and unchanged quotes',()=>{
 assert.equal(review.sections.length,48);assert.equal(r.claims.length,191);assert.equal(r.claims.filter(c=>c.duplicateOf===null).length,188);
 for(const s of review.sections){const row=rows.find(r=>r.id===s.id);assert.equal(s.sourceTextSha256,sha(row.text));assert.equal(s.claims.map(cl=>cl.text).join(''),row.text);assert(s.allAssertionsInspected);}
});
test('base132/147,36/36,26/260 is preserved, not regraded against the new output',()=>{
 assert.deepEqual([r.base.full,r.base.partial,r.base.omitted,r.base.importantRecovered,r.base.unsupported,r.base.assertions],[132,10,5,36,26,260]);
});
test('candidate124 full,3partial,20omitted on147;48 sections do not become252 model labels',()=>{
 assert.deepEqual([r.candidate.plannedBehaviors,r.candidate.full,r.candidate.partial,r.candidate.omitted,r.candidate.unavailable],[147,124,3,20,0]);assert.equal(c.references.length,252);assert.equal(r.events.length,147);assert.equal(r.abstentionControls.length,105);
});
test('all five important losses stay explicit even where another center mentions the action',()=>{
 assert.equal(r.candidate.importantRecovered,31);assert.deepEqual(r.importantLosses.map(r=>r.id),['NEW-RO-02:t10:expression','FRESH-EN-02:t1:repair','CA-NEW-RO-01:t1:listening','CA-NEW-RO-01:t10:repair','CA-NEW-RO-01:t11:listening']);
 assert(rows.find(r=>r.id==='CA-NEW-RO-01:P1:continuity').text.includes('refuzul de a explica'));assert(!rows.find(r=>r.id==='CA-NEW-RO-01:P1:repair').text.includes('m10'));
});
test('absolute false-claim improvement does not hide higher rate or protected losses',()=>{
 assert.equal(r.candidate.unsupported,24);assert.equal(r.candidate.assertions,188);assert(r.candidate.unsupportedRate>r.base.unsupportedRate);assert.equal(r.corrections.length,10);assert.equal(r.regressions.length,18);assert.equal(r.decision.advance,false);
 assert.deepEqual(r.decision.gates,{strictBehaviorGain:false,allImportantPreserved:false,noMoreUnsupported:true,allFourTechnical:true});
});
test('Arun ownership,own-issued restriction and wrong turn source are not approved by exact quotation',()=>{
 const wrong=r.claims.filter(c=>!c.actorAndSourceCorrect);assert.equal(wrong.length,3);assert(wrong.some(c=>c.id==='reunion:CA-NEW-EN-01:P2:expression:claim-3'&&!c.correct));assert.equal(x.supplement.chronologyMislocations.length,1);assert.equal(r.candidate.futureErrors,0);assert.equal(r.candidate.contradictions,1);
});
test('Reflexion preserves all5 including explicit negative; no confusion of absence of support with counter',()=>{
 const s=r.strata.find(s=>s.kind==='center'&&s.value==='reflection');assert.equal(s.candidate.full,5);const e=r.events.find(e=>e.id==='CA-NEW-RO-01:t11:reflection');assert.equal(e.status,'recovered');assert(e.claimIds.some(id=>r.claims.find(c=>c.id===id).polarity==='counter'));
 const bad=r.claims.find(c=>c.id==='reunion:CA-NEW-EN-01:P2:repair:claim-2');assert.equal(bad.correct,false);assert.equal(bad.polarity,'counter');
});
test('literal exactness separate from semantic sufficiency; ambiguous scope and citation attribution not invented as certainty',()=>{
 assert.deepEqual([x.supplement.citations.total,x.supplement.citations.exact],[131,124]);assert.equal(x.supplement.citations.baseline.responses,42);assert.equal(x.supplement.scopeAmbiguities.length,1);assert.equal(x.supplement.citationAttributionAmbiguities.length,2);
 assert.equal(r.candidate.falseAbsences,0);assert(x.supplement.methodology.scope.includes('false absence'));
});
test('fixed disputes stay unchanged and cannot explain away five undisputed important losses',()=>{
 assert.equal(x.supplement.referenceIssues.disputes.length,7);assert.equal(x.supplement.excludingDisputes.behaviorDenominator,144);assert.equal(x.supplement.excludingDisputes.candidateFull,122);assert.equal(x.supplement.excludingDisputes.baseFull,131);assert(r.importantLosses.every(e=>e.disputed===false));
});
test('repaired evidence,deleted clauses,prefilled approval or duplicate credit cannot pass evaluator',()=>{
 const bad=structuredClone(review);bad.sections[0].claims[0].text+=' repaired';assert.throws(()=>evaluate(c,results,rows,bad));
 const skipped=structuredClone(review);skipped.sections[0].claims.pop();assert.throws(()=>evaluate(c,results,rows,skipped));
 const duplicate=structuredClone(review);duplicate.events.find(e=>e.status==='recovered').claimIds=['nonexistent'];assert.throws(()=>evaluate(c,results,rows,duplicate));
});
test('all8 centers remain raw/unfiltered per participant and old originals stay byte-identical',async()=>{
 assert.equal(r.presentation.participants.length,8);for(const p of r.presentation.participants){assert.equal(Object.keys(p.centers).length,8);for(const center of ['clarity','continuity','listening','expression','repair','reflection'])assert.equal(p.centers[center].text,rows.find(row=>row.id===p.conversationId+':'+p.participant+':'+center).text);assert(p.centers.reciprocity.syntheticTimes);assert(p.centers.rhythm.syntheticTimes);}
 for(const f of x.originals){const b=await readFile(f.path);assert.equal(b.length,f.bytes);assert.equal(sha(b),f.sha256);}
 assert.equal(r.presentation.filterApplied,false);assert.equal(r.decision.productAccepted,false);assert.equal(r.decision.nextExperimentAuthorized,false);assert(synthesis(x).includes('92 generații'));
});
