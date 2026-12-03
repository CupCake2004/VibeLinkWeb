// QA-only v2: fixed Beta(1,1), raw-count Wilson 95%, nominal unweighted kappa.
// No semantic label extraction, model correction, product thresholds or UI scores.
import assert from 'node:assert/strict';
import {simulate as simulateRaw,SEMANTIC,TERNARY} from './participant-indicator-qa.mjs';
export const VERSION='participant-center-indicator-simulation-2';
export const PRIOR=Object.freeze({family:'Beta',alpha:1,beta:1,fixed:true});
export const CONFIDENCE=.95;
export const Z95=1.959963984540054;
const count=(xs,f)=>xs.filter(f).length;
function counts(S,C){
 assert(Number.isSafeInteger(S)&&S>=0&&Number.isSafeInteger(C)&&C>=0,'invalid-observational-counts');
 const n=S+C;assert(Number.isSafeInteger(n)&&Number.isSafeInteger(n+2),'unsafe-count-or-prior-arithmetic');return n;
}
export function betaUniform(S,C,{measured=null}={}){
 const n=counts(S,C);if(measured!==null)assert(Number.isSafeInteger(measured)&&measured>=n,'invalid-measured-count');
 return{method:'Beta-Binomial posterior mean',prior:{...PRIOR},posterior:{alpha:S+1,beta:C+1},
  actualSupport:S,actualCounter:C,observationalDenominator:n,posteriorParameterTotal:n+2,
  percentage:n?100*(S+1)/(n+2):null,undefinedReason:n?null:measured===0?'no-eligible-measured-cells':'no-support-or-counter-observations-prior-only',
  priorOnly:n===0,includesPrior:true,pseudocountsAreEvidence:false,participantConclusion:n?'QA conditional support estimate, NOT a competence score':'not-available-prior-is-not-participant-data'};
}
export function wilson95(S,C,{measured=null}={}){
 const n=counts(S,C);if(measured!==null)assert(Number.isSafeInteger(measured)&&measured>=n,'invalid-measured-count');
 const common={method:'Wilson score interval from RAW counts',nominalLevel:CONFIDENCE,z:Z95,observations:n,actualSupport:S,actualCounter:C,pseudocountsUsed:false,
  assumptions:'Binomial model; within-conversation turns may be dependent. Does not incorporate model semantic error or give probability that the participant analysis is correct.'};
 if(n===0)return{...common,intervalPercent:null,lowerPercent:null,upperPercent:null,widthPP:null,
  undefinedReason:measured===0?'no-eligible-measured-cells':'no-support-or-counter-observations'};
 const phat=S/n,z2=Z95*Z95,den=1+z2/n,m=(phat+z2/(2*n))/den;
 const h=Z95*Math.sqrt(phat*(1-phat)/n+z2/(4*n*n))/den;
 // Clamp only floating-point overshoot of the mathematical [0,1] support, not a product threshold.
 const lowerPercent=100*Math.max(0,m-h),upperPercent=100*Math.min(1,m+h);
 return{...common,intervalPercent:[lowerPercent,upperPercent],lowerPercent,upperPercent,widthPP:upperPercent-lowerPercent,undefinedReason:null};
}
export function augmentIndicator(g){
 if(g.center==='expression'){
  assert.equal(g.kind,'binary-own-position-count-not-a-score');
  return{...g,uncertaintyExtension:{applied:false,reason:'binary-expression-keeps-own-position-counts-and-nominal-label-evaluation-only'}};
 }
 assert(TERNARY.includes(g.center)&&g.kind==='conditional-support-share-QA','not-a-five-center-indicator');
 const extend=side=>{const value=g[side],cs=value.counts;return{...value,rawPercentage:value.percentage,
  betaUniform:betaUniform(cs.support,cs.counter,{measured:g.measured}),wilson95:wilson95(cs.support,cs.counter,{measured:g.measured})};};
 const reference=extend('reference'),model=extend('model'),nr=reference.denominator,nm=model.denominator,both=nr>0&&nm>0;
 let smoothedSignedDifferencePP=null,differenceEffect='not-comparable';
 if(both){
  const rawN=BigInt(model.counts.support)*BigInt(nr)-BigInt(reference.counts.support)*BigInt(nm);
  const smoothN=BigInt(model.counts.support+1)*BigInt(nr+2)-BigInt(reference.counts.support+1)*BigInt(nm+2);
  smoothedSignedDifferencePP=100*Number(smoothN)/Number(BigInt(nr+2)*BigInt(nm+2));
  const abs=x=>x<0n?-x:x,left=abs(smoothN)*BigInt(nr)*BigInt(nm),right=abs(rawN)*BigInt(nr+2)*BigInt(nm+2);
  differenceEffect=left<right?'reduced':left>right?'increased':'unchanged';
 }
 return{...g,reference,model,rawSignedDifferencePP:g.signedDifferencePP,rawAbsoluteDifferencePP:g.absoluteDifferencePP,
  smoothedSignedDifferencePP,smoothedAbsoluteDifferencePP:both?Math.abs(smoothedSignedDifferencePP):null,
  differenceEffect,semanticLabelsChanged:false,interpretation:'Smoothing changes numerical estimates, not reference/model labels, their semantic correctness, or real evidence counts.'};
}
export function aggregateUncertainty(groups){
 assert(groups.every(g=>g.kind==='conditional-support-share-QA'));
 const comparable=groups.filter(g=>g.computability==='both'),mean=k=>comparable.length?comparable.reduce((s,g)=>s+g[k],0)/comparable.length:null;
 return{participantCenterCombinations:groups.length,bothDefined:comparable.length,
  referenceOnly:count(groups,g=>g.computability==='reference-only'),modelOnly:count(groups,g=>g.computability==='model-only'),neitherDefined:count(groups,g=>g.computability==='neither'),
  comparablePairsForMeans:comparable.length,meanRawSignedDifferencePP:mean('rawSignedDifferencePP'),meanRawAbsoluteDifferencePP:mean('rawAbsoluteDifferencePP'),
  meanSmoothedSignedDifferencePP:mean('smoothedSignedDifferencePP'),meanSmoothedAbsoluteDifferencePP:mean('smoothedAbsoluteDifferencePP'),
  maxRawAbsoluteDifferencePP:comparable.length?Math.max(...comparable.map(g=>g.rawAbsoluteDifferencePP)):null,
  maxSmoothedAbsoluteDifferencePP:comparable.length?Math.max(...comparable.map(g=>g.smoothedAbsoluteDifferencePP)):null,
  reduced:count(comparable,g=>g.differenceEffect==='reduced'),increased:count(comparable,g=>g.differenceEffect==='increased'),unchanged:count(comparable,g=>g.differenceEffect==='unchanged'),
  rawEqualButSmoothedDifferent:count(comparable,g=>g.samePercentage&&g.smoothedAbsoluteDifferencePP>0),
  undefinedMeanReason:comparable.length?null:'no-pairs-with-both-indicators-defined',
  interpretation:'Unweighted means over exactly the same comparable participant-center pairs. Smaller numerical distance is not semantic improvement.'};
}
export function kappaFromMatrix(labels,matrix){
 assert(Array.isArray(labels)&&labels.length>0&&new Set(labels).size===labels.length&&labels.every(x=>typeof x==='string'),'invalid-nominal-labels');
 assert(Array.isArray(matrix)&&matrix.length===labels.length&&matrix.every(r=>Array.isArray(r)&&r.length===labels.length),'invalid-confusion-matrix-shape');
 assert(matrix.flat().every(n=>Number.isSafeInteger(n)&&n>=0),'invalid-confusion-count');
 const N=matrix.flat().reduce((s,n)=>s+n,0);assert(Number.isSafeInteger(N),'unsafe-confusion-total');
 const referenceCounts=matrix.map(r=>r.reduce((s,n)=>s+n,0)),modelCounts=labels.map((_,j)=>matrix.reduce((s,r)=>s+r[j],0)),agreements=labels.reduce((s,_,i)=>s+matrix[i][i],0);
 const common={method:'Cohen nominal unweighted kappa',labels:[...labels],matrix:matrix.map(r=>[...r]),matrixAxes:{rows:'fixed-QA-reference',columns:'saved-AI-interpretation-of-model-prose'},
  measuredPairs:N,agreementPairs:agreements,referenceDistribution:Object.fromEntries(labels.map((l,i)=>[l,referenceCounts[i]])),modelDistribution:Object.fromEntries(labels.map((l,i)=>[l,modelCounts[i]])),
  weighted:false,interpretation:'Agreement with these QA references, not truth, independence, semantic validation or product acceptance.'};
 if(!N)return{...common,observedAgreement:null,observedAgreementPercent:null,expectedAgreement:null,kappa:null,undefinedReason:'no-measured-label-pairs'};
 const bn=BigInt(N),n2=bn*bn,chance=referenceCounts.reduce((s,r,i)=>s+BigInt(r)*BigInt(modelCounts[i]),0n),den=n2-chance;
 return{...common,observedAgreement:agreements/N,observedAgreementPercent:100*agreements/N,expectedAgreement:Number(chance)/Number(n2),
  kappa:den===0n?null:Number(BigInt(agreements)*bn-chance)/Number(den),undefinedReason:den===0n?'expected-agreement-is-one-kappa-undefined':null};
}
export function evaluateLabelAgreement(plannedRows,{excludeDisputed=false,language=null}={}){
 assert(plannedRows.length>0,'label-evaluation-needs-planned-scope');const first=plannedRows[0];
 assert(plannedRows.every(r=>r.lot===first.lot&&r.center===first.center&&(!language||r.language===language)),'mixed-kappa-scope');
 assert.equal(new Set(plannedRows.map(r=>r.id)).size,plannedRows.length,'duplicate-label-pair');
 const labels=first.center==='expression'?['support','abstain','inconclusive']:['support','counter','abstain','inconclusive'];
 assert(SEMANTIC.includes(first.center));const eligible=plannedRows.filter(r=>!excludeDisputed||!r.disputed),measured=eligible.filter(r=>r.measured);
 const matrix=labels.map(()=>labels.map(()=>0));
 for(const r of measured){
  assert(['support','counter','abstain'].includes(r.referenceLabel));assert(r.modelLabel===null||['support','counter','abstain'].includes(r.modelLabel));
  assert(!r.contradictory||r.modelLabel===null,'contradictory-label-must-remain-inconclusive');
  const model=r.modelLabel??'inconclusive',i=labels.indexOf(r.referenceLabel),j=labels.indexOf(model);assert(i>=0&&j>=0,'inactive-class-in-kappa');matrix[i][j]++;
 }
 return{lot:first.lot,center:first.center,language,planned:plannedRows.length,eligiblePlanned:eligible.length,excludedDisputed:plannedRows.length-eligible.length,
  unmeasured:eligible.length-measured.length,measuredInconclusive:count(measured,r=>r.modelLabel===null),measuredContradictory:count(measured,r=>r.contradictory),
  automaticParserAvailableMeasured:count(measured,r=>r.automaticParserAvailable),automaticParserUnavailableMeasured:count(measured,r=>!r.automaticParserAvailable),
  sourceCellIds:measured.map(r=>r.id),unmeasuredCellIds:eligible.filter(r=>!r.measured).map(r=>r.id),
  inconclusivePolicy:'Saved null interpretation becomes a distinct nominal inconclusive outcome, NOT abstain. Contradictions remain a reported subtype.',
  ...kappaFromMatrix(labels,matrix)};
}
export function simulateUncertainty(cells,options={}){
 const raw=simulateRaw(cells,options),groups=raw.groups.map(augmentIndicator),numeric=groups.filter(g=>g.kind==='conditional-support-share-QA'),expression=groups.filter(g=>g.center==='expression');
 const aggregates=raw.aggregates.map(a=>({lot:a.lot,center:a.center,language:a.language,...aggregateUncertainty(numeric.filter(g=>g.lot===a.lot&&(!a.center||g.center===a.center)&&(!a.language||g.language===a.language)))}));
 const selected=cells.filter(r=>!options.completeConversationsOnly||r.conversationCompletelyMeasured),kappas=[];
 for(const lot of [...new Set(cells.map(r=>r.lot))])for(const center of SEMANTIC){
  const rows=selected.filter(r=>r.lot===lot&&r.center===center);if(!rows.length)continue;
  kappas.push(evaluateLabelAgreement(rows,{excludeDisputed:Boolean(options.excludeDisputed)}));
  for(const language of ['ro','en']){const rs=rows.filter(r=>r.language===language);if(rs.length)kappas.push(evaluateLabelAgreement(rs,{excludeDisputed:Boolean(options.excludeDisputed),language}));}
 }
 return{version:VERSION,parentVersion:raw.version,diagnostic:raw.diagnostic,prior:{...PRIOR},wilson:{nominalLevel:CONFIDENCE,z:Z95,rawCountsOnly:true},
  groups,numeric,expression,aggregates,kappas,originalPlannedCells:raw.originalPlannedCells,selectedPlannedCells:raw.selectedPlannedCells,excludedConversations:raw.excludedConversations,
  noInference:true,noSemanticLabelsChanged:true,noKappaAveraging:true,productScoresEnabled:false};
}
