import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {finalize,MARKS,EVIDENCE,sections} from './finalize-evidence-first.mjs';
import {RUN} from './compare-evidence-first.mjs';
import {sha} from './prepare-paired-details.mjs';
const c=await finalize();
test('48 saved requests/receipts reproduced without dispatch or repairs',()=>{
 assert.equal(c.verification.receiptsReproduced,48);assert.equal(c.verification.rawRepliesPreserved,48);
 assert.equal(c.verification.paidCallsDuringReview,0);assert.equal(c.summary.technical.JSONConforming,48);
 assert.equal(c.summary.technical.reviewed,192);assert.equal(c.summary.technical.technicalUnavailable,0);
});
test('all 192 manual judgments retained, including inconclusive prose',()=>{
 assert.equal(MARKS.length,48);assert.equal(EVIDENCE.length,48);
 for(const [i,m]of MARKS.entries()){assert.match(m[0],/^[SCA?]{4}$/);assert.match(m[1],/^[01]{4}$/);assert.match(EVIDENCE[i],/^[01]{4}$/);}
 assert.equal(c.review.rows.length,192);assert.equal(c.review.rows.filter(r=>r.interpretedLabel===null).length,5);
 assert.equal(c.review.rows.filter(r=>r.referenceBoundary).length,8);
});
test('each claim is an unchanged contiguous source span; segmentation loses no text',()=>{
 for(const r of c.responses){const a=sections(r.analysis);assert.equal(a.map(x=>x.claim).join(''),r.analysis);
  assert.deepEqual(a.map(x=>x.center),['clarity','continuity','listening','expression']);
  for(const s of a)assert.equal(s.claim,r.analysis.slice(s.start,s.end));}
 for(const row of c.review.rows){const r=c.responses.find(r=>r.request===row.request);assert.equal(row.claimAsWritten,r.analysis.slice(row.claimStartUTF16,row.claimEndUTF16));}
});
test('references remain frozen, with four paired boundary cells',async()=>{
 const mb=await readFile(join(RUN,'manifest.json')),m=JSON.parse(mb);assert.equal(sha(mb),c.summary.manifestSha256);
 const refs=JSON.parse(await readFile(join(RUN,'references.json'),'utf8'));assert.equal(refs.length,96);
 assert.equal(c.pairs.length,96);assert.equal(c.pairs.filter(r=>r.referenceBoundary).length,4);
 for(const p of c.pairs)assert.equal(p.reference,refs.find(r=>r.targetId===p.targetId&&r.center===p.center).label);
});
test('verdict/evidence/explanation are assessed separately',()=>{
 const goodVerdictBadExplanation=c.review.rows.find(r=>r.request==='17'&&r.center==='clarity');
 assert.equal(goodVerdictBadExplanation.conclusionAgreement,true);assert.equal(goodVerdictBadExplanation.evidenceSufficient,true);
 assert.equal(goodVerdictBadExplanation.concreteCorrectExplanation,false);assert.equal(goodVerdictBadExplanation.fullySupported,false);
 const lack=c.review.rows.find(r=>r.request==='26'&&r.center==='expression');assert.equal(lack.conclusionAgreement,true);assert.equal(lack.realLackForAbstention,false);
});
test('support/counter recall is not inflated by inconclusive/abstain changes',()=>{
 for(const arm of ['base','evidence-first']){const m=c.summary.aggregate[arm];assert.equal(m.byClass.support.truePositive,46);assert.equal(m.byClass.support.referenceN,52);
  assert.equal(m.byClass.counter.truePositive,8);assert.equal(m.byClass.counter.referenceN,8);assert.equal(m.byClass.support.groundedExplanationRecovered,44);
  assert.equal(m.positiveSupportOmitted,6);assert.equal(m.n,96);}
});
test('one verified B quote can be shared, as before; own-section citations are descriptive only',()=>{
 const r=c.review.rows.find(r=>r.request==='02'&&r.center==='continuity');assert.equal(r.ownSectionVerifiedBQuote,false);
 assert.equal(r.verifiedRelevantBQuoteInAnalysis,true);assert.equal(r.fullySupported,true);
 const absent=c.review.rows.find(r=>r.request==='01'&&r.center==='clarity');assert.equal(absent.conclusionAgreement,true);assert.equal(absent.concreteCorrectExplanation,true);assert.equal(absent.fullySupported,false);
});
test('no retrospective threshold change or per-center arm selection; predeclared gate fails',()=>{
 assert.equal(c.summary.decision.advance,false);assert.equal(c.summary.decision.productAccepted,false);
 assert.equal(c.summary.decision.result,'retain-whole-baseline-candidate-does-not-advance');
 assert(c.summary.decision.gateRegressions.some(x=>x.center==='clarity'&&x.language==='ro'&&x.groundedBehaviorRecoveryAfter<x.groundedBehaviorRecoveryBefore));
});
test('all correction and regression counts reconcile',()=>{
 const s=c.summary;
 for(const [axis,field]of [['conclusion','conclusionAgreement'],['explanation','correctGroundedConclusionAndExplanation'],['full','fullySupported']]){
  assert.equal(s.aggregate['evidence-first'][field]-s.aggregate.base[field],s.changes[axis].corrections-s.changes[axis].regressions);}
});
test('same complete denominators in class matrices and language/center tables',()=>{
 for(const arm of ['base','evidence-first']){let n=0,corr=0,full=0;for(const l of ['ro','en'])for(const center of ['clarity','continuity','listening','expression']){
  const m=c.summary.grouped[arm][l][center];assert.equal(m.n,12);assert.equal(Object.values(m.confusion).flatMap(x=>Object.values(x)).reduce((a,b)=>a+b,0),12);
  n+=m.n;corr+=m.conclusionAgreement;full+=m.fullySupported;}
  assert.equal(n,96);assert.equal(corr,c.summary.aggregate[arm].conclusionAgreement);assert.equal(full,c.summary.aggregate[arm].fullySupported);}
});
test('mechanical quote ambiguity is visible and not repaired into a favorable count',()=>{
 assert.equal(c.summary.resources.base.exactQuotes,39);assert.equal(c.summary.resources['evidence-first'].exactQuotes,46);
 assert.equal(c.summary.resources['evidence-first'].quoteOccurrences,47);assert.equal(c.summary.resources['evidence-first'].nonliteral[0].request,'32');
 const e=c.responses.find(r=>r.request==='32');assert(e.analysis.includes("'The team guide says, 'Round windows look friendlier.''"));
 const original=e.messages.at(-1).parts[0].text;assert(original.includes("The team guide says, 'Round windows look friendlier.'"));
 assert(original.includes("I'm only reading the passage"));
});
test('usage estimates remain separate from unknown invoice charges',()=>{
 for(const arm of ['base','evidence-first'])assert.equal(c.summary.resources[arm].actualChargeUSD,null);
 const total=c.summary.resources.base.providerEstimatedCostUSD+c.summary.resources['evidence-first'].providerEstimatedCostUSD;
 assert(Math.abs(total-.01008792)<1e-10);assert.equal(c.summary.batchElapsedMs,930857.0276);
});
