// Typed acceptance/availability adapter. It defines NO new score formula.
// Old v2 flags cannot approve binary or structural centers.
import {TEXTUAL_CENTERS} from './contextual-linear-head.mjs';
import {centerReportStatus,canonicalCenterValue,validateCenterBinding} from './center-release-contract.mjs';
import {aggregateEightCenterObservations} from './eight-center-contract.mjs';
export const EIGHT_CENTER_ESTIMATOR_VERSION='eight-center-typed-availability-2';
const languages=['ro','en'],centers=[...TEXTUAL_CENTERS,'reciprocity','rhythm'];
function countsFor(summary,language,center){
  const c=summary?.actorCounts?.[language]?.self?.[center];if(c===undefined)return {observed:null,abstained:null};
  if(!c||['support','counter','abstain'].some(k=>!Number.isSafeInteger(c[k])||c[k]<0)||center==='expression'&&c.counter!==0)
    throw TypeError('invalid-eight-center-counts');
  return {observed:c.support+(center==='expression'?0:c.counter),abstained:c.abstain};
}
async function availability(binding,registry,center,language){
  const kind=TEXTUAL_CENTERS.includes(center)?(center==='expression'?'semantic-binary':'semantic-ternary'):'structural';
  const base={center,kind,language,status:'unavailable',value:null,interval:null,semanticAcceptance:null,interpretationAcceptance:null};
  if(!binding)return {...base,reason:'legacy-unbound'};
  try{await validateCenterBinding(binding);if(binding.center!==center)throw Error();}catch(_){return {...base,reason:'binding-incompatible'};}
  if(kind==='structural'){
    const arithmetic=await centerReportStatus(binding,registry,'arithmetic',language),interpretation=await centerReportStatus(binding,registry,'interpretation',language);
    return {...base,bindingDigest:binding.bindingDigest,reason:interpretation.reason??'analytics-mapping-unvalidated',arithmeticAcceptance:arithmetic,interpretationAcceptance:interpretation};
  }
  const semanticAcceptance=await centerReportStatus(binding,registry,'acceptance',language);
  if(semanticAcceptance.status!=='accepted')return {...base,bindingDigest:binding.bindingDigest,semanticAcceptance,reason:semanticAcceptance.reason};
  const mapping=await centerReportStatus(binding,registry,'analytics',language);
  return {...base,bindingDigest:binding.bindingDigest,semanticAcceptance,analyticsAcceptance:mapping,reason:mapping.reason??'analytics-mapping-unvalidated'};
}
function registryFrom(report){return report?.kind==='typed-center-report-registry-1'?report.reports??{}:{};}
export async function deriveEightCenterEstimates(summary,validationReport=null){
  const registry=registryFrom(validationReport),byLanguage={};
  for(const l of languages){byLanguage[l]={};for(const center of centers){
    const a=await availability(summary?.centerBindings?.[center],registry,center,l);
    byLanguage[l][center]={...a,...(TEXTUAL_CENTERS.includes(center)?countsFor(summary,l,center):{observed:null,abstained:null})};
  }}
  return {schemaVersion:2,algorithmVersion:EIGHT_CENTER_ESTIMATOR_VERSION,modelVersion:summary?.modelVersion??null,validation:'pending',coverage:summary?.coverage??null,byLanguage,productScoresEnabled:false};
}
export async function aggregateE2eeEightCenterEstimates(facts,validationReport=null){
  if(!Array.isArray(facts))throw TypeError('invalid-e2ee-facts-list');
  const registry=registryFrom(validationReport),typed=aggregateEightCenterObservations(facts),byLanguage={};
  const unique=new Map(facts.map(f=>[f.roomId,f]));
  for(const l of languages){byLanguage[l]={};for(const center of centers){
    const part=typed.centers.find(c=>c.id===center),groups=[];
    for(const g of part.groups??[]){
      const a=await availability(g.binding,registry,center,l);
      if(part.kind==='semantic'){
        let observed=0,abstained=0,known=0;
        for(const room of unique.values()){
          const s=room.semanticCandidates,b=s?.centerBindings?.[center]??null,legacyVersion=s?.headInventory?.[center]?.modelVersion??s?.modelVersion??null;
          if(canonicalCenterValue(b)!==canonicalCenterValue(g.binding)||!b&&!g.modelVersions.includes(legacyVersion))continue;
          const c=countsFor(s,l,center);if(c.observed===null)continue;known++;observed+=c.observed;abstained+=c.abstained;
        }
        groups.push({...a,observed:known?observed:null,abstained:known?abstained:null,observedSessions:g.observedSessions,binding:g.binding,modelVersions:g.modelVersions});
      }else groups.push({...a,observations:g.aggregate.observedSessions?g.aggregate:null,binding:g.binding});
    }
    const one=groups.length===1?groups[0]:null;
    byLanguage[l][center]={...(one??{center,language:l,kind:part.kind==='semantic'?(center==='expression'?'semantic-binary':'semantic-ternary'):'structural',status:'unavailable',reason:groups.length?'mixed-configurations':'source-unavailable',value:null,interval:null,observed:null,abstained:null}),groups,mixedConfigurations:groups.length>1};
  }}
  return {schemaVersion:2,algorithmVersion:EIGHT_CENTER_ESTIMATOR_VERSION,validation:'pending',byLanguage,coverage:{sessions:unique.size,mixedModels:typed.centers.some(c=>c.mixedModels),mixedConfigurations:typed.centers.some(c=>c.mixedConfigurations)},productScoresEnabled:false};
}
