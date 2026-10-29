import {TEXTUAL_CENTERS,contextualLabels} from './contextual-linear-head.mjs';
import {aggregateE2eeStructuralFacts} from './structural-observations.mjs';
import {BOUND_EIGHT_CENTER_CONTRACT,canonicalCenterValue,checkCenterBindingShape} from './center-release-contract.mjs';
export const EIGHT_CENTER_CONTRACT=BOUND_EIGHT_CENTER_CONTRACT;
export const LEGACY_EIGHT_CENTER_CONTRACT='eight-center-typed-1';
export const STRUCTURAL_CENTERS=Object.freeze(['reciprocity','rhythm']);
export const TECHNICAL_REASONS=Object.freeze(['source-unavailable','no-consent','model-unavailable','untrained','profile-incompatible','token-budget','unsupported-language','missing-output','evaluation-error','missing-evidence']);
export const ABSTENTION_REASONS=Object.freeze(['modeled-abstention','uncertain','unspecified']);
export function semanticAccounting(opportunities,annotations=[],blockedReason=null){
 const out=Object.fromEntries(TEXTUAL_CENTERS.map(id=>[id,{kind:'semantic',activeLabels:contextualLabels(id,'contextual-development-rubric-3'),
  input:'ordered confirmed A+B turns; no hidden history',opportunities:opportunities?.length??null,
  decisions:opportunities?0:null,support:opportunities?0:null,counter:id==='expression'?null:opportunities?0:null,
  abstentions:opportunities?0:null,abstentionReasons:opportunities?{}:null,technical:opportunities?0:null,technicalReasons:opportunities?{}:null,
  classificationQuality:'unvalidated',analyticsValue:null} ]));
 if(!opportunities)return out;
 const byKey=new Map(annotations.map(r=>[r.dimensionId+'|'+r.opportunityId,r]));
 for(const [center,v]of Object.entries(out))for(const op of opportunities){
  const p=byKey.get(center+'|'+op.id);
  const reason=blockedReason??(op.language==='unvalidated'?'unsupported-language':!p?'missing-output':p.reason);
  if(TECHNICAL_REASONS.includes(reason)){v.technical++;v.technicalReasons[reason]=(v.technicalReasons[reason]??0)+1;continue;}
  if(p.label==='abstain'){
   const r=ABSTENTION_REASONS.includes(reason)?reason:'unspecified';v.abstentions++;v.abstentionReasons[r]=(v.abstentionReasons[r]??0)+1;
  }else{
   if(!v.activeLabels.includes(p.label))throw new TypeError('inactive-center-label');
   v.decisions++;v[p.label]++;
  }
 }
 return out;
}
export function eightCenterPresentation({accounting=null,structure=null,modelVersion=null,headInventory=null,centerBindings=null}={}){
 const centers=TEXTUAL_CENTERS.map(id=>{
  const a=accounting?.[id]??semanticAccounting(null)[id],head=headInventory?.[id];
  return{id,kind:'semantic',modelVersion:head?.modelVersion??(a.opportunities!==null&&a.technical<a.opportunities?modelVersion:null),
   profileDigest:head?.profileDigest??null,binding:centerBindings?.[id]??null,
   bindingStatus:centerBindings?.[id]?'bound':'legacy-unbound',inputDelivery:a.technicalReasons?.['profile-incompatible']?'not-sent-to-incompatible-head':'see-coverage',...a};
 });
 for(const id of STRUCTURAL_CENTERS){const observed=structure?.[id]??null;
  centers.push({id,kind:'structural',input:'confirmed multi-turn window + message-send timestamps',observations:observed,
   denominator:id==='reciprocity'&&observed?{turns:observed.self.turns+observed.partner.turns,messages:observed.self.messages+observed.partner.messages}:
    id==='rhythm'&&observed?{positiveTransitions:observed.activePositiveTransitions,excludedInactive:observed.inactiveCrossSpeakerBoundaries,simultaneous:observed.simultaneousCrossSpeakerBoundaries}:null,
   binding:centerBindings?.[id]??null,interpretationQuality:'unvalidated',analyticsValue:null});
 }
 return {schemaVersion:1,contractVersion:EIGHT_CENTER_CONTRACT,centers,productScoresEnabled:false};
}

// Analytics consumes only completed encrypted facts, never transcript/vector data.
// Semantic totals are the owner's role bucket, not both participants combined.
export function aggregateEightCenterObservations(facts){
 if(!Array.isArray(facts))throw TypeError('invalid-eight-center-facts');
 const unique=new Map();for(const f of facts){
  if(typeof f?.roomId!=='string'||!f.roomId)throw TypeError('invalid-eight-center-room');
  if(unique.has(f.roomId)&&JSON.stringify(unique.get(f.roomId))!==JSON.stringify(f))throw Error('conflicting-eight-center-room');
  unique.set(f.roomId,f);
 }
 const rooms=[...unique.values()],centers=TEXTUAL_CENTERS.map(id=>{
  const known=[],versions=new Set(),profiles=new Set(),partitions=new Map();let missingSessions=0;
  for(const room of rooms){
   const s=room.semanticCandidates,a=[EIGHT_CENTER_CONTRACT,LEGACY_EIGHT_CENTER_CONTRACT].includes(s?.contractVersion)?s.actorAccounting?.self?.[id]:null;
   if(!a||a.opportunities===null||a.opportunities===undefined){missingSessions++;continue;}
   const values=[a.opportunities,a.decisions,a.support,a.abstentions,a.technical,...(id==='expression'?[]:[a.counter])];
   if(values.some(n=>!Number.isSafeInteger(n)||n<0)||a.opportunities!==a.decisions+a.abstentions+a.technical||
    a.decisions!==a.support+(a.counter??0)||id==='expression'&&a.counter!==null)throw TypeError('invalid-eight-center-accounting');
   for(const key of ['technicalReasons','abstentionReasons']){
    if(!a[key]||Object.values(a[key]).some(n=>!Number.isSafeInteger(n)||n<0)||
      Object.keys(a[key]).some(r=>!(key==='technicalReasons'?TECHNICAL_REASONS:ABSTENTION_REASONS).includes(r)))throw TypeError('invalid-eight-center-reasons');
    const total=Object.values(a[key]).reduce((s,n)=>s+n,0);if(total!==(key==='technicalReasons'?a.technical:a.abstentions))throw TypeError('inconsistent-eight-center-reasons');
   }
   known.push(a);const head=s.headInventory?.[id];if(head?.modelVersion)versions.add(head.modelVersion);else if(s.modelVersion)versions.add(s.modelVersion);
   if(head?.profileDigest)profiles.add(head.profileDigest);
   const b=s.centerBindings?.[id]??null;let shape='legacy-unbound';if(b){try{checkCenterBindingShape(b);shape='bound';}catch(_){shape='binding-incompatible';}}
   const key=canonicalCenterValue({binding:b,legacyVersion:b?null:head?.modelVersion??s.modelVersion??null});
   if(!partitions.has(key))partitions.set(key,{binding:b,bindingStatus:shape,rows:[],modelVersions:new Set()});
   const group=partitions.get(key);group.rows.push(a);if(head?.modelVersion??s.modelVersion)group.modelVersions.add(head?.modelVersion??s.modelVersion);
  }
  const a={...semanticAccounting(null)[id]},sum=key=>known.reduce((s,v)=>s+v[key],0);
  const combine=rows=>{const v={...semanticAccounting(null)[id]};if(!rows.length)return v;
   for(const key of ['opportunities','decisions','support','abstentions','technical'])v[key]=rows.reduce((s,r)=>s+r[key],0);
   v.counter=id==='expression'?null:rows.reduce((s,r)=>s+r.counter,0);
   for(const key of ['technicalReasons','abstentionReasons'])v[key]=rows.reduce((o,r)=>{for(const[k,n]of Object.entries(r[key]))o[k]=(o[k]??0)+n;return o;},{});return v;};
  // Never expose a combined semantic total across different policies/models.
  if(known.length&&partitions.size===1){for(const key of ['opportunities','decisions','support','abstentions','technical'])a[key]=sum(key);
   a.counter=id==='expression'?null:sum('counter');
   for(const key of ['technicalReasons','abstentionReasons'])a[key]=known.reduce((o,v)=>{for(const [r,n]of Object.entries(v[key]))o[r]=(o[r]??0)+n;return o;},{});
  }
  return {id,...a,scope:'self',observedSessions:known.length,missingSessions,modelVersions:[...versions],profileDigests:[...profiles],mixedModels:versions.size>1,
   binding:partitions.size===1?[...partitions.values()][0].binding:null,
   mixedConfigurations:partitions.size>1,groups:[...partitions.values()].map(g=>({...combine(g.rows),binding:g.binding,bindingStatus:g.bindingStatus,observedSessions:g.rows.length,modelVersions:[...g.modelVersions]}))};
 });
 // Structural algorithm/policy versions are partitioned too. Legacy facts
 // remain readable but cannot acquire a current binding retrospectively.
 const structuralGroups=id=>{
  const map=new Map();for(const room of rooms){const b=room.structuralBindings?.[id]??room.semanticCandidates?.centerBindings?.[id]??null;
   const key=canonicalCenterValue({binding:b,algorithm:room.structuralObservations?.algorithmVersion??null});
   if(!map.has(key))map.set(key,{binding:b,rooms:[]});map.get(key).rooms.push(room);}
  return [...map.values()].map(g=>({binding:g.binding,bindingStatus:g.binding?'bound':'legacy-unbound',aggregate:aggregateE2eeStructuralFacts(g.rooms)}));
 };
 const s=aggregateE2eeStructuralFacts(rooms),reciprocityGroups=structuralGroups('reciprocity'),rhythmGroups=structuralGroups('rhythm');
 centers.push({id:'reciprocity',kind:'structural',scope:'self-and-partner-factual',observedSessions:s.observedSessions,missingSessions:s.missingSessions,
  observations:s.observedSessions?{selfTurns:s.totals.selfTurns,partnerTurns:s.totals.partnerTurns,selfMessages:s.totals.selfMessages,partnerMessages:s.totals.partnerMessages,
   ownTurnShare:s.ownTurnShare,ownMessageShare:s.ownMessageShare}:null,
  denominator:s.observedSessions?{turns:s.totals.selfTurns+s.totals.partnerTurns,messages:s.totals.selfMessages+s.totals.partnerMessages}:null,
  groups:reciprocityGroups,mixedConfigurations:reciprocityGroups.length>1,
  interpretationQuality:'unvalidated',analyticsValue:null});
 centers.push({id:'rhythm',kind:'structural',scope:'per-session-send-times',observedSessions:s.observedSessions,missingSessions:s.missingSessions,
  observations:s.observedSessions?{activePositiveTransitions:s.totals.activePositiveTransitions,excludedInactive:s.totals.inactiveCrossSpeakerBoundaries,
   simultaneous:s.totals.simultaneousCrossSpeakerBoundaries,timing:s.timing}:null,
  denominator:s.observedSessions?{positiveTransitions:s.totals.activePositiveTransitions,observedSessions:s.observedSessions}:null,
  groups:rhythmGroups,mixedConfigurations:rhythmGroups.length>1,
  interpretationQuality:'unvalidated',analyticsValue:null});
 for(const c of centers.filter(c=>c.kind==='structural'&&c.mixedConfigurations)){c.observations=null;c.denominator=null;}
 return {schemaVersion:1,contractVersion:EIGHT_CENTER_CONTRACT,completedSessions:rooms.length,centers,productScoresEnabled:false};
}
