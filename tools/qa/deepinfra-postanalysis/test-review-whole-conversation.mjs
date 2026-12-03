import test from 'node:test';
import assert from 'node:assert/strict';
import {readRun,compare,sentenceAtoms} from './review-whole-conversation.mjs';
import {readFile} from 'node:fs/promises';
import {sha} from './prepare-paired-details.mjs';
let c,x;
test.before(async()=>{c=await readRun();x=compare(c);});
test('exact approved manifest and all immutable source/artifact hashes checked without API',()=>{
 assert.equal(x.sourceIntegrity.manifestSha256,'e2e0ea0d30110d70f955fa1e346adefec7ef025a16c391d701573b4166870581');
 assert(x.sourceIntegrity.checkedOriginalArtifacts>100);assert.equal(x.sourceIntegrity.allMatched,true);assert.equal(c.results.length,4);
});
test('all 48 participant-center sections have explicit review and exact source spans',()=>{
 assert.equal(x.candidate.length,48);assert.equal(new Set(x.candidate.map(s=>s.conversationId+s.participant+s.center)).size,48);
 for(const s of x.candidate){const r=c.results.find(r=>r.request===s.request);assert.equal(r.analysis.slice(s.start,s.end),s.originalSection);
  assert.equal(s.atoms.map(a=>a.text).join(''),s.originalParagraph);assert(s.note.length>0);for(const a of s.atoms)assert.equal(s.originalParagraph.slice(a.start,a.end),a.text);}
});
test('independent mixed clauses retain conjunctions, negations and full source context',()=>{
 const s=x.candidate.find(s=>s.conversationId==='FRESH-EN-02'&&s.participant==='P1'&&s.center==='reflection');
 assert.equal(s.atoms.length,2);assert.equal(s.atoms[0].status,'G');assert.equal(s.atoms[1].status,'X');assert(s.atoms[1].text.startsWith(', dar nu ai avut ocazia'));
 assert.throws(()=>sentenceAtoms('Două. Propoziții.',['S']));
});
test('important-event comparison uses only the frozen 27 facets, no new labels or quotas',()=>{
 assert.equal(x.events.length,27);assert.deepEqual(x.events.map(e=>e.id),c.important.map(e=>e.id));
 assert.equal(x.total.baseRecovered+x.total.basePartial,27);assert.equal(x.total.candidateRecovered+x.total.candidatePartial+x.total.candidateMissed,27);
 assert.deepEqual([x.total.baseRecovered,x.total.candidateRecovered,x.total.candidatePartial,x.total.candidateMissed],[25,8,11,8]);
});
test('clear semantic omissions are distinguished from vague but compatible explanations',()=>{
 const restriction=x.events.find(e=>e.id==='FRESH-RO-01:important-1'),reflection=x.events.find(e=>e.id==='FRESH-EN-02:important-2');
 assert.equal(restriction.base.status,'R');assert.equal(restriction.candidate.status,'M');assert.equal(reflection.candidate.status,'M');
 const listen=x.candidate.find(s=>s.conversationId==='FRESH-RO-01'&&s.participant==='P2'&&s.center==='listening');
 assert.equal(listen.falseClaims,0);assert(listen.weakClaims>0,'do not turn a global vague positive into a definite claim about every turn');
});
test('new unsupported personal-position attributions are documented, not repaired',()=>{
 const own=x.candidate.find(s=>s.conversationId==='FRESH-EN-02'&&s.participant==='P2'&&s.center==='expression');assert.equal(own.falseClaims,1);assert(own.originalSection.includes('Ai exprimat o opinie personală'));
 const fake=x.candidate.find(s=>s.conversationId==='NEW-RO-02'&&s.participant==='P2'&&s.center==='expression');assert(fake.atoms.some(a=>a.status==='F'&&a.text.includes('explicații prea lungi')));
});
test('five unsupported/contradicted clauses are not confused with generic or weak statements',()=>{
 assert.equal(x.total.candidateFalseClauses,5);assert.equal(x.total.candidateClaimClauses,73);
 assert.equal(x.total.candidateSupportedConcreteClauses+x.total.candidateJustifiedAbsenceClauses+x.total.candidateFalseClauses+x.total.candidateWeakClauses+x.total.candidateGeneralities,73);
});
test('all original historical primary scores and seven disputes remain distinct',()=>{
 assert.equal(x.baseline.length,216);assert.deepEqual(x.total.historicalPrimaryJudgments,{planned:216,agreement:192,groundedExplanation:179,fullySupported:161,unchanged:true,notDirectlyComparableToCandidate48:true});
 assert.equal(x.boundaries.length,7);assert(x.boundaries.every(b=>b.unchanged));assert.equal(x.total.historicalParserGaps.length,2);assert(x.total.historicalParserGaps.every(b=>b.reviewOnly));
});
test('ID resolution does not manufacture the quotations the model omitted',()=>{
 assert.equal(x.total.candidateSectionsWithLiteralQuoteInEvidenceLine,0);assert.equal(x.total.candidateQuotedTermsInProse,4);assert.equal(x.total.candidateExactQuotedTermsInProse,4);
 for(const s of x.candidate)for(const l of s.resolvedLocators)assert(l.originalTextForQA.length>0&&l.source.includes('NOT text quoted by the model'));
});
test('control not signaled is not retroactively called correct abstention',()=>{
 assert.equal(x.controls.length,6);assert(x.controls.every(r=>r.candidateStatus==='not-signaled-not-an-explicit-abstention'||r.candidateStatus==='reviewed-no-new-behavior-attributed-to-this-control'));
 assert(x.controls.some(r=>!r.candidateMentionsControlMessage));assert.equal(x.clarity.length,36);
});
test('all eight participants keep eight centers and identical local structural observations',()=>{
 assert.equal(x.participantSummaries.length,8);for(const p of x.participantSummaries){assert.equal(Object.keys(p.allEightCentersUnchanged).length,8);assert.equal(p.allEightCentersUnchanged.reciprocity.score,null);assert.equal(p.allEightCentersUnchanged.rhythm.score,null);}
});
test('timing/cost distinguish historical per-turn sums from current one-call outputs',()=>{
 assert.equal(x.timing.length,4);assert.equal(x.timing.reduce((s,r)=>s+r.baseRequests,0),36);
 assert.equal(x.timing.reduce((s,r)=>s+r.candidateRequests,0),4);assert(Math.abs(x.timing.reduce((s,r)=>s+r.candidateProviderEstimateUSD,0)-.00199466)<1e-12);
});
test('no promotion, hybrid selection or additional experiment follows a mixed outcome',()=>{
 assert.equal(x.decision.advance,false);assert.equal(x.decision.status,'mixed-not-advanced');assert.equal(x.decision.gates.importantRecoveryNonWorseEveryCenterLanguage,false);
 assert.equal(x.repetitions.length,6);assert(x.repetitions.every(r=>r.extraRecoveredEvents===0));
});
test('offline annotations and aggregation are reproducible and originals stay untouched',async()=>{
 const y=compare(await readRun());assert.deepEqual(y,x);for(const a of c.checks)assert.equal(sha(await readFile(a.path)),a.sha256);
});
