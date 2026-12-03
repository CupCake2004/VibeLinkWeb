// Pure arithmetic on EXISTING QA interpretations, never extraction from model prose.
import assert from 'node:assert/strict';
export const VERSION='participant-center-indicator-simulation-1';
export const TERNARY=['clarity','continuity','listening','repair','reflection'];
export const SEMANTIC=[...TERNARY.slice(0,3),'expression',...TERNARY.slice(3)];
const LABELS=['support','counter','abstain'];
const count=(xs,f)=>xs.filter(f).length;
export function percentage(support,counter){
 assert(Number.isSafeInteger(support)&&support>=0&&Number.isSafeInteger(counter)&&counter>=0,'invalid-vote-count');
 const denominator=support+counter;
 return{denominator,percentage:denominator?100*support/denominator:null,undefinedReason:denominator?null:'no-support-or-counter-votes'};
}
function tally(rows,side){
 const labels=rows.map(r=>r[side+'Label']);
 const support=count(labels,x=>x==='support'),counter=count(labels,x=>x==='counter'),abstain=count(labels,x=>x==='abstain'),inconclusive=count(labels,x=>x===null);
 const contradictory=side==='model'?count(rows,r=>r.contradictory):0;
 assert.equal(support+counter+abstain+inconclusive,rows.length,'labels-do-not-partition-measured-cells');
 return{support,counter,abstain,inconclusive,contradictory,inconclusiveWithoutContradiction:inconclusive-contradictory};
}
export function calculateGroup(rows,{excludeDisputed=false}={}){
 assert(rows.length>0,'group-requires-planned-cells');
 const first=rows[0],key=first.lot+'|'+first.conversationId+'|'+first.participant+'|'+first.center;
 assert(rows.every(r=>r.lot+'|'+r.conversationId+'|'+r.participant+'|'+r.center===key&&r.language===first.language&&r.conversationCompletelyMeasured===first.conversationCompletelyMeasured),'mixed-participant-center-group');
 assert(SEMANTIC.includes(first.center));assert.equal(new Set(rows.map(r=>r.id)).size,rows.length,'duplicate-contribution-in-group');
 for(const r of rows){
  assert(LABELS.includes(r.referenceLabel),'invalid-fixed-reference');assert(r.modelLabel===null||LABELS.includes(r.modelLabel),'invalid-QA-model-label');
  assert(typeof r.measured==='boolean'&&typeof r.automaticParserAvailable==='boolean'&&typeof r.disputed==='boolean'&&typeof r.contradictory==='boolean');
  assert(!r.contradictory||r.modelLabel===null,'contradictory-judgment-must-be-inconclusive');
  if(first.center==='expression')assert(r.referenceLabel!=='counter'&&r.modelLabel!=='counter','expression-is-binary');
  if(!r.measured)assert(r.modelLabel===null,'unmeasured-cell-cannot-have-a-QA-verdict');
 }
 const eligible=rows.filter(r=>!excludeDisputed||!r.disputed),measured=eligible.filter(r=>r.measured);
 const referenceCounts=tally(measured,'reference'),modelCounts=tally(measured,'model');
 const shared={lot:first.lot,conversationId:first.conversationId,participant:first.participant,center:first.center,language:first.language,
  planned:rows.length,eligiblePlanned:eligible.length,excludedDisputed:rows.length-eligible.length,measured:measured.length,unmeasured:eligible.length-measured.length,
  measuredBeforeExclusions:count(rows,r=>r.measured),conversationCompletelyMeasured:first.conversationCompletelyMeasured,
  automaticParserAvailableMeasured:count(measured,r=>r.automaticParserAvailable),automaticParserUnavailableMeasured:count(measured,r=>!r.automaticParserAvailable),
  measuredInterpretedNonconclusive:count(measured,r=>r.modelLabel===null),disputedPlanned:count(rows,r=>r.disputed),disputedMeasured:count(measured,r=>r.disputed),
  referenceCounts,modelCounts,
  mismatches:measured.filter(r=>r.referenceLabel!==r.modelLabel).map(r=>({id:r.id,reference:r.referenceLabel,model:r.modelLabel,contradictory:r.contradictory})),
  contributions:rows.map(r=>({...r,includedInBothCounts:r.measured&&(!excludeDisputed||!r.disputed),
   exclusionReason:excludeDisputed&&r.disputed?'disputed-diagnostic-exclusion':!r.measured?'technically-unmeasured':null})),
  interpretation:'QA simulation on saved AI interpretations of prose; endpoint did not emit these labels. References are offline comparison only, never product input.',productScore:false};
 if(first.center==='expression')return{...shared,kind:'binary-own-position-count-not-a-score',
  reference:{identifiedOwnContributions:measured.length?referenceCounts.support:null,measuredContributions:measured.length,counts:referenceCounts,percentage:null,reason:'binary-expression-no-competence-percentage'},
  model:{identifiedOwnContributions:measured.length?modelCounts.support:null,measuredContributions:measured.length,counts:modelCounts,percentage:null,reason:'binary-expression-no-competence-percentage'},
  ownCountDifference:measured.length?modelCounts.support-referenceCounts.support:null,signedDifferencePP:null,absoluteDifferencePP:null};
 const withReason=cs=>{const value=percentage(cs.support,cs.counter);if(!measured.length)value.undefinedReason='no-eligible-measured-cells';return{counts:cs,...value};};
 const reference=withReason(referenceCounts),model=withReason(modelCounts),both=reference.denominator>0&&model.denominator>0;
 const numerator=both?modelCounts.support*reference.denominator-referenceCounts.support*model.denominator:null;
 const signedDifferencePP=both?100*numerator/(reference.denominator*model.denominator):null;
 const samePercentage=both?numerator===0:null,sameCounts=['support','counter','abstain','inconclusive'].every(k=>referenceCounts[k]===modelCounts[k]);
 return{...shared,kind:'conditional-support-share-QA',reference,model,
  computability:both?'both':reference.denominator>0?'reference-only':model.denominator>0?'model-only':'neither',signedDifferencePP,absoluteDifferencePP:both?Math.abs(signedDifferencePP):null,
  samePercentage,sameCounts,sameLabels:shared.mismatches.length===0,
  samePercentageDifferentCounts:both&&samePercentage&&!sameCounts,samePercentageDifferentLabels:both&&samePercentage&&shared.mismatches.length>0,
  samePercentageSameCountsDifferentLabels:both&&samePercentage&&sameCounts&&shared.mismatches.length>0};
}
export function aggregateIndicators(groups){
 assert(groups.every(g=>g.kind==='conditional-support-share-QA'),'only-five-ternary-indicators');
 const comparable=groups.filter(g=>g.computability==='both'),sum=field=>comparable.reduce((s,g)=>s+g[field],0);
 return{participantCenterCombinations:groups.length,bothDefined:comparable.length,samePercentage:count(comparable,g=>g.samePercentage),differentPercentage:count(comparable,g=>!g.samePercentage),
  referenceOnly:count(groups,g=>g.computability==='reference-only'),modelOnly:count(groups,g=>g.computability==='model-only'),neitherDefined:count(groups,g=>g.computability==='neither'),
  comparablePairsForMean:comparable.length,meanSignedDifferencePP:comparable.length?sum('signedDifferencePP')/comparable.length:null,
  meanAbsoluteDifferencePP:comparable.length?sum('absoluteDifferencePP')/comparable.length:null,maxAbsoluteDifferencePP:comparable.length?Math.max(...comparable.map(g=>g.absoluteDifferencePP)):null,
  undefinedMeanReason:comparable.length?null:'no-pairs-with-both-percentages-defined',
  samePercentageDifferentCounts:count(groups,g=>g.samePercentageDifferentCounts),samePercentageDifferentLabels:count(groups,g=>g.samePercentageDifferentLabels),
  samePercentageSameCountsDifferentLabels:count(groups,g=>g.samePercentageSameCountsDifferentLabels),
  plannedCells:groups.reduce((s,g)=>s+g.planned,0),eligiblePlannedCells:groups.reduce((s,g)=>s+g.eligiblePlanned,0),measuredCells:groups.reduce((s,g)=>s+g.measured,0),
  unmeasuredCells:groups.reduce((s,g)=>s+g.unmeasured,0),excludedDisputedCells:groups.reduce((s,g)=>s+g.excludedDisputed,0),
  aggregation:'Unweighted mean over participant-center pairs with BOTH percentages defined; no imputation, pooling of votes, smoothing or competence levels.'};
}
export function simulate(rows,{excludeDisputed=false,completeConversationsOnly=false}={}){
 const included=rows.filter(r=>!completeConversationsOnly||r.conversationCompletelyMeasured),map=new Map();
 for(const r of included){const k=r.lot+'|'+r.conversationId+'|'+r.participant+'|'+r.center;if(!map.has(k))map.set(k,[]);map.get(k).push(r);}
 const groups=[...map.values()].map(rs=>calculateGroup(rs,{excludeDisputed})),numeric=groups.filter(g=>g.kind==='conditional-support-share-QA'),expression=groups.filter(g=>g.center==='expression');
 const aggregates=[];
 for(const lot of [...new Set(rows.map(r=>r.lot))]){
  const gs=numeric.filter(g=>g.lot===lot);aggregates.push({lot,language:null,center:null,...aggregateIndicators(gs)});
  for(const language of ['ro','en'])aggregates.push({lot,language,center:null,...aggregateIndicators(gs.filter(g=>g.language===language))});
  for(const center of TERNARY){aggregates.push({lot,language:null,center,...aggregateIndicators(gs.filter(g=>g.center===center))});
   for(const language of ['ro','en'])aggregates.push({lot,language,center,...aggregateIndicators(gs.filter(g=>g.center===center&&g.language===language))});}
 }
 return{version:VERSION,diagnostic:{excludeDisputed,completeConversationsOnly},groups,numeric,expression,aggregates,
  excludedConversations:[...new Set(rows.filter(r=>completeConversationsOnly&&!r.conversationCompletelyMeasured).map(r=>r.lot+':'+r.conversationId))],
  originalPlannedCells:rows.length,selectedPlannedCells:included.length,noInference:true,productScoresEnabled:false};
}
