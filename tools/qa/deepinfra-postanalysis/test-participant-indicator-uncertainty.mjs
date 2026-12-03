import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {betaUniform,wilson95,kappaFromMatrix,evaluateLabelAgreement,simulateUncertainty,aggregateUncertainty,Z95,PRIOR} from './participant-indicator-uncertainty-qa.mjs';
import {loadInputs,analyze,TOLERANCES} from './simulate-participant-indicator-uncertainty.mjs';
const near=(a,b,tol=1e-10)=>assert(Math.abs(a-b)<=tol,`${a} != ${b} at tolerance ${tol}`);
function betaMeanByIntegration(S,C){
 const steps=10000,h=1/steps;let denominator=0,numerator=0;
 for(let i=0;i<=steps;i++){const t=i*h,v=t**S*(1-t)**C,w=i===0||i===steps?1:i%2?4:2;denominator+=w*v;numerator+=w*t*v;}
 return 100*numerator/denominator;
}
function wilsonByQuadratic(S,C){
 const n=S+C;if(!n)return null;const a=n+Z95**2,b=-(2*S+Z95**2),cc=S*S/n,root=Math.sqrt(b*b-4*a*cc);
 return[100*(-b-root)/(2*a),100*(-b+root)/(2*a)];
}
function row(id,ref,model,extra={}){return{id,lot:'unit',conversationId:'c',participant:'P1',center:'listening',language:'ro',
 referenceLabel:ref,modelLabel:model,measured:true,automaticParserAvailable:true,disputed:false,contradictory:false,conversationCompletelyMeasured:true,...extra};}
let c,r;
test.before(async()=>{c=await loadInputs();r=analyze(c);});
test('mandatory published numerical examples agree within documented approximate tolerances',()=>{
 const samples=[[1,0,100,66.6667,20.6549,100],[2,0,100,75,34.2380,100],[10,0,100,91.6667,72.2467,100],[2,1,66.6667,60,20.7660,93.8508]];
 for(const [S,C,raw,smoothed,lo,hi]of samples){near(100*S/(S+C),raw,TOLERANCES.publishedFourDecimalApproximationsPP);near(betaUniform(S,C).percentage,smoothed,TOLERANCES.publishedFourDecimalApproximationsPP);
  const w=wilson95(S,C);near(w.lowerPercent,lo,TOLERANCES.publishedFourDecimalApproximationsPP);near(w.upperPercent,hi,TOLERANCES.publishedFourDecimalApproximationsPP);assert.equal(w.observations,S+C);near(w.widthPP,w.upperPercent-w.lowerPercent);}
});
test('posterior mean independently matches integration of the raw Beta density for small cases',()=>{
 for(const [S,C]of [[1,0],[2,0],[10,0],[2,1],[0,1],[0,10],[4,4],[3,5]])near(betaUniform(S,C).percentage,betaMeanByIntegration(S,C),TOLERANCES.independentFormulaCrosscheckPP);
});
test('Wilson independently matches roots of the binomial score quadratic, not posterior pseudocounts',()=>{
 for(let n=1;n<=20;n++)for(let S=0;S<=n;S++){
  const C=n-S,expected=wilsonByQuadratic(S,C),w=wilson95(S,C);near(w.lowerPercent,expected[0],TOLERANCES.independentFormulaCrosscheckPP);near(w.upperPercent,expected[1],TOLERANCES.independentFormulaCrosscheckPP);
  assert.equal(w.pseudocountsUsed,false);assert.equal(w.nominalLevel,.95);assert(w.lowerPercent>=0&&w.upperPercent<=100);}
});
test('zero votes stays null, not the 50% prior; no measured cells has a separate reason',()=>{
 const zero=betaUniform(0,0,{measured:3}),none=betaUniform(0,0,{measured:0});assert.equal(zero.percentage,null);assert.equal(none.percentage,null);assert.equal(zero.priorOnly,true);assert.notEqual(zero.undefinedReason,none.undefinedReason);
 assert.deepEqual(zero.posterior,{alpha:1,beta:1});assert.equal(wilson95(0,0).intervalPercent,null);assert.equal(wilson95(0,0).widthPP,null);
 const out=simulateUncertainty([row('a','abstain','abstain')]).numeric[0];assert.equal(out.reference.percentage,null);assert.equal(out.reference.betaUniform.percentage,null);assert.equal(out.model.wilson95.intervalPercent,null);
});
test('zero support and observed counters is not missing data, but smoothing includes prior',()=>{
 const b=betaUniform(0,2),w=wilson95(0,2);assert.equal(b.actualSupport,0);assert.equal(b.actualCounter,2);assert.equal(b.observationalDenominator,2);assert.equal(b.percentage,25);assert.equal(b.priorOnly,false);
 near(w.lowerPercent,0);assert(w.upperPercent>0);assert.deepEqual(b.prior,PRIOR);
});
test('invalid and unsafe counts, measured counts below votes and bad groups fail',()=>{
 for(const x of [-1,.5,NaN,Infinity,'1',Number.MAX_SAFE_INTEGER]){assert.throws(()=>betaUniform(x,0));assert.throws(()=>wilson95(x,0));}
 assert.throws(()=>betaUniform(2,1,{measured:2}));assert.throws(()=>simulateUncertainty([row('a','support','support'),row('a','support','support')]));
 assert.throws(()=>simulateUncertainty([row('a','support','invalid')]));assert.throws(()=>simulateUncertainty([row('a','support','support',{contradictory:true})]));
});
test('same raw rate at different n has different shrinkage and interval width without inventing evidence',()=>{
 const one=betaUniform(1,0),ten=betaUniform(10,0);assert(one.percentage<ten.percentage);assert(wilson95(1,0).widthPP>wilson95(10,0).widthPP);
 assert.equal(one.actualSupport,1);assert.equal(ten.actualSupport,10);assert.equal(one.posteriorParameterTotal,3);assert.equal(one.observationalDenominator,1);assert.equal(one.pseudocountsAreEvidence,false);
});
test('smoothing can reduce, increase or preserve an absolute reference/model difference',()=>{
 const smaller=simulateUncertainty([row('a','support','support'),row('b','counter','support'),row('c','abstain','abstain')]).numeric[0];
 assert.equal(smaller.rawAbsoluteDifferencePP,50);assert.equal(smaller.smoothedAbsoluteDifferencePP,25);assert.equal(smaller.differenceEffect,'reduced');
 const larger=simulateUncertainty([row('a','support','support'),row('b','abstain','support')]).numeric[0];assert.equal(larger.rawAbsoluteDifferencePP,0);near(larger.smoothedAbsoluteDifferencePP,100/12);assert.equal(larger.differenceEffect,'increased');
 const equal=simulateUncertainty([row('a','support','support')]).numeric[0];assert.equal(equal.differenceEffect,'unchanged');assert.equal(equal.smoothedAbsoluteDifferencePP,0);
});
test('one-sided and undefined rates stay outside both raw and smoothed difference means',()=>{
 const x=simulateUncertainty([row('a','support','abstain')]).numeric[0];assert.equal(x.computability,'reference-only');assert.equal(x.smoothedSignedDifferencePP,null);assert.equal(x.differenceEffect,'not-comparable');
 const ag=aggregateUncertainty([x]);assert.equal(ag.comparablePairsForMeans,0);assert.equal(ag.meanRawAbsoluteDifferencePP,null);assert.equal(ag.meanSmoothedAbsoluteDifferencePP,null);assert.equal(ag.referenceOnly,1);
});
test('known kappa matrices, negative agreement and undefined kappa use nominal unweighted formula',()=>{
 const x=kappaFromMatrix(['S','A','I'],[[20,5,0],[10,15,0],[0,0,0]]);near(x.observedAgreement,.7);near(x.expectedAgreement,.5);near(x.kappa,.4);assert.equal(x.weighted,false);
 assert.equal(kappaFromMatrix(['S','A'],[[0,1],[1,0]]).kappa,-1);assert.equal(kappaFromMatrix(['S','A'],[[1,0],[0,1]]).kappa,1);
 const one=kappaFromMatrix(['S','A'],[[3,0],[0,0]]);assert.equal(one.expectedAgreement,1);assert.equal(one.observedAgreement,1);assert.equal(one.kappa,null);assert(one.undefinedReason.includes('undefined'));
 const empty=kappaFromMatrix(['S','A'],[[0,0],[0,0]]);assert.equal(empty.observedAgreement,null);assert.equal(empty.kappa,null);assert.equal(empty.undefinedReason,'no-measured-label-pairs');
});
test('kappa matrix validation rejects negative, noninteger, duplicated and malformed entries',()=>{
 assert.throws(()=>kappaFromMatrix(['a','a'],[[1,0],[0,1]]));assert.throws(()=>kappaFromMatrix(['a','b'],[[1]]));assert.throws(()=>kappaFromMatrix(['a'],[[-1]]));assert.throws(()=>kappaFromMatrix(['a'],[[.1]]));
});
test('inconclusive is a distinct nominal outcome; contradiction subtype and parser status do not hide measured data',()=>{
 const x=evaluateLabelAgreement([row('a','support',null,{contradictory:true,automaticParserAvailable:false}),row('b','counter','abstain'),row('c','abstain','abstain'),row('d','support',null,{measured:false,automaticParserAvailable:false})]);
 assert.deepEqual(x.matrix,[[0,0,0,1],[0,0,1,0],[0,0,1,0],[0,0,0,0]]);assert.equal(x.measuredPairs,3);assert.equal(x.unmeasured,1);assert.equal(x.measuredInconclusive,1);assert.equal(x.measuredContradictory,1);assert.equal(x.automaticParserUnavailableMeasured,1);near(x.kappa,1/7);
 assert.throws(()=>evaluateLabelAgreement([row('a','support','support'),row('a','counter','counter')]));assert.throws(()=>evaluateLabelAgreement([row('a','support','support'),row('b','support','support',{lot:'other'})]));
});
test('all v1 raw counts, rates, memberships, diagnostics and inherited provenance stay unchanged',()=>{
 const p=r.primary;assert.equal(p.numeric.length,100);assert.equal(p.expression.length,20);assert.equal(p.originalPlannedCells,432);
 for(const g of p.groups){const old=c.parentRaw.groups.find(o=>o.lot===g.lot&&o.conversationId===g.conversationId&&o.participant===g.participant&&o.center===g.center);
  assert.deepEqual(g.referenceCounts,old.referenceCounts);assert.deepEqual(g.modelCounts,old.modelCounts);assert.deepEqual(g.contributions,old.contributions);assert.equal(g.reference.percentage,old.reference.percentage);assert.equal(g.model.percentage,old.model.percentage);}
 assert.deepEqual(r.completeConversations.excludedConversations,['fresh-base:FRESH-EN-04']);assert.equal(r.primary.selectedPlannedCells,432);assert.equal(r.completeConversations.selectedPlannedCells,396);
});
test('kappa agrees with an independent count-of-equal-labels and marginal-frequency calculation in every real scope',()=>{
 for(const k of r.primary.kappas){const rows=c.cells.filter(c=>c.lot===k.lot&&c.center===k.center&&(!k.language||c.language===k.language)&&c.measured),N=rows.length;
  const equal=rows.filter(c=>c.referenceLabel===(c.modelLabel??'inconclusive')).length,po=equal/N;
  const pe=k.labels.reduce((sum,l)=>sum+rows.filter(c=>c.referenceLabel===l).length/N*rows.filter(c=>(c.modelLabel??'inconclusive')===l).length/N,0);
  near(k.observedAgreement,po,TOLERANCES.kappaCrosscheck);near(k.expectedAgreement,pe,TOLERANCES.kappaCrosscheck);assert.equal(k.measuredPairs,N);
  if(Math.abs(1-pe)<1e-14)assert.equal(k.kappa,null);else near(k.kappa,(po-pe)/(1-pe),TOLERANCES.kappaCrosscheck);
 }
 assert.equal(r.primary.kappas.length,36);assert.equal(r.primary.noKappaAveraging,true);
});
test('per-lot overall center matrices partition measured cells exactly; missing 12 never become abstain',()=>{
 for(const [lot,total]of [['known',144],['fresh-base',276]]){const ks=r.primary.kappas.filter(k=>k.lot===lot&&k.language===null);assert.equal(ks.reduce((s,k)=>s+k.measuredPairs,0),total);assert.equal(ks.reduce((s,k)=>s+k.unmeasured,0),lot==='known'?0:12);}
 assert.equal(r.primary.kappas.filter(k=>k.language===null).reduce((s,k)=>s+k.measuredInconclusive,0),9);assert.equal(r.primary.kappas.filter(k=>k.language===null).reduce((s,k)=>s+k.measuredContradictory,0),2);
});
test('symmetric application reproduces the required saved-QA example without changing its erroneous label',()=>{
 const g=r.primary.numeric.find(g=>g.conversationId==='FRESH-EN-03'&&g.participant==='P1'&&g.center==='listening');
 assert.equal(g.rawSignedDifferencePP,50);assert.equal(g.smoothedSignedDifferencePP,25);assert.deepEqual([g.referenceCounts.support,g.referenceCounts.counter,g.modelCounts.support,g.modelCounts.counter],[1,1,2,0]);
 assert(g.mismatches.some(c=>c.reference==='counter'&&c.model==='support'));assert.equal(g.semanticLabelsChanged,false);
});
test('Expression remains binary count-only but gets its own nominal agreement matrices',()=>{
 for(const g of r.primary.expression){assert.equal(g.reference.percentage,null);assert(!('betaUniform'in g.reference));assert(!('wilson95'in g.model));assert.equal(g.uncertaintyExtension.applied,false);}
 for(const k of r.primary.kappas.filter(k=>k.center==='expression'))assert.deepEqual(k.labels,['support','abstain','inconclusive']);
 assert.throws(()=>evaluateLabelAgreement([row('a','support','counter',{center:'expression'})]));
});
test('prior is fixed and no posterior pseudocount enters real contributions or confusion matrices',()=>{
 assert.deepEqual(r.primary.prior,{family:'Beta',alpha:1,beta:1,fixed:true});
 for(const g of r.primary.numeric)for(const side of ['reference','model']){const b=g[side].betaUniform;assert.equal(b.actualSupport,g[side+'Counts'].support);assert.equal(b.actualCounter,g[side+'Counts'].counter);assert.equal(b.observationalDenominator,g[side].denominator);assert.equal(b.posteriorParameterTotal,b.observationalDenominator+2);}
});
test('all source files, parent v1 outputs and structural units remain byte-identical',async()=>{
 for(const f of c.v2InputInventory)assert.equal(createHash('sha256').update(await readFile(f.path)).digest('hex'),f.sha256);
 assert.deepEqual(c.structural,c.structures);assert(c.structural.every(s=>s.units.replyTiming==='milliseconds'&&s.syntheticTimes));
});
