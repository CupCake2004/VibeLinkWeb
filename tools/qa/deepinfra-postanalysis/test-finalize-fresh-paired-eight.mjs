import test from 'node:test';
import assert from 'node:assert/strict';
import {finalizeFresh,report} from './finalize-fresh-paired-eight.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';

const f=await finalizeFresh(),s=f.summary;
test('all saved replies verified, paired scope unchanged, no imputed abstentions',()=>{
 assert.equal(f.proofs.length,92);assert.equal(f.rows.length,576);assert.equal(f.pairs.length,288);
 const missing=f.pairs.filter(p=>p.base.technicalUnavailable||p.candidate.technicalUnavailable);
 assert.equal(missing.length,12);
 assert(missing.every(p=>p.base.technicalUnavailable&&p.candidate.technicalUnavailable&&p.base.interpretedLabel===null&&p.candidate.interpretedLabel===null&&!p.changes.semanticComparable));
 assert.deepEqual([...new Set(missing.map(p=>p.target))],['FRESH-EN-04:t4','FRESH-EN-04:t5']);
 assert.equal(s.resources.stopped,'headers-timeout');
});
test('parser coverage unchanged; every extra raw span is separately attributed',()=>{
 assert.equal(s.aggregate.base.automaticSections,269);assert.equal(s.aggregate.candidate.automaticSections,276);
 assert.equal(s.parserGaps.length,7);assert(s.parserGaps.every(p=>p.arm==='base'&&p.end>p.start&&p.analysisSha256.length===64));
 assert.equal(s.aggregate.base.reviewable,276);assert.equal(s.aggregate.candidate.reviewable,276);
 for(const row of f.rows.filter(r=>!r.technicalUnavailable)){
  const [span]=row.reviewLocator.spans;assert.equal(span.end-span.start,row.analysisAsWritten.length);
 }
});
test('all reported axes reconcile on the same paired cells and survive no automatic reconfiguration',()=>{
 for(const [axis,metric]of [['verdict','conclusionAgreement'],['explanation','concreteCorrectExplanation'],['evidence','evidenceRelevantAndSufficient'],['quote','exactRelevantBQuoteCells'],['full','fullySupported']]){
  const c=s.aggregate.changes[axis];assert.equal(s.aggregate.candidate[metric]-s.aggregate.base[metric],c.corrections-c.regressions);
 }
 assert.equal(s.decision.outcome,'inconclusive-technical');assert.equal(s.decision.candidate.passes,false);
 assert.equal(s.decision.base.passes,false);assert.equal(s.decision.ownerDecisionRequired,true);assert.equal(s.decision.perCenterMixing,false);
 assert.equal(s.automaticReconfiguration,false);assert.deepEqual(s.historicalDecision.integral,{base:113,candidate:123});
});
test('every participant retains planned contributions and eight centers for both arms',()=>{
 for(const view of Object.values(f.views)){
  assert.equal(view.participants.length,16);assert.equal(view.plannedSemanticJudgments,288);
  for(const p of view.participants){
   assert.equal(Object.keys(p.centers).length,8);assert.equal(p.plannedContributions,3);
   for(const c of SEMANTIC)assert.equal(p.centers[c].records.length,3);
   assert.equal(p.centers.reciprocity.score,null);assert.equal(p.centers.rhythm.score,null);
  }
 }
});
test('disputes, estimates and invoice unknown remain separate',()=>{
 assert.equal(s.disputed.length,8);assert.equal(s.diagnostic.undisputed.base.reviewed,268);
 assert.equal(s.resources.actualInvoicedCostUSD,null);assert.deepEqual(s.resources.unknownCostRequests,['93']);
 assert(Math.abs(s.resources.knownCostUSD-0.02646956)<1e-10);
 assert.match(report(f),/neconcludent tehnic/);
});
