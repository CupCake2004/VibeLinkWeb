import {SEMANTIC} from './calculator.mjs';
import {conversationAnalysisWindow,REQUIRED_CONVERSATIONS} from './window.mjs';
import {semanticWindowSources} from './semantic-observations.mjs';
import {aggregateE2eeStructuralFacts,STRUCTURAL_ACTIVE_GAP_MS} from '../structural-observations.mjs';
import {medianAndIqr} from '../dialogue-observations.mjs';
import {projectDemonstratedRooms} from './demonstrated-observations-v1.mjs';
import {projectProductSemantics} from './product-semantic-summary.mjs';

function allowedSamples(samples,summary){
  if(!Array.isArray(samples)||samples.length!==(summary?.samples??0)||
    samples.some(x=>!Number.isSafeInteger(x)||x<=0||x>STRUCTURAL_ACTIVE_GAP_MS))return false;
  const check=medianAndIqr(samples);
  return check?.medianMs===summary?.medianMs&&check?.iqrMs===summary?.iqrMs;
}

// The existing turn calculator compares the last message of A to the first
// of B. At every sender boundary these are simply adjacent ordered messages.
// Verify the projection against the existing factual summary before retaining
// only the sorted intervals, with no IDs, absolute times or transcript.
export function deriveAccountWindowTiming(messages,owner,structural){
  if(structural?.status!=='observed')return null;
  const ordered=[...new Map(messages.map(m=>[m.id,m])).values()].sort((a,b)=>a.sentAtMs-b.sentAtMs||a.id.localeCompare(b.id));
  const samples=[];
  for(let i=1;i<ordered.length;i++){
    const a=ordered[i-1],b=ordered[i],gap=b.sentAtMs-a.sentAtMs;
    if(a.senderUid!==owner&&b.senderUid===owner&&gap>0&&gap<=STRUCTURAL_ACTIVE_GAP_MS)samples.push(gap);
  }
  return allowedSamples(samples,structural.rhythm.selfReplyTiming)?{version:1,selfIntervalsMs:samples.sort((a,b)=>a-b)}:null;
}

export function projectAccountAnalysis(progress,localFacts,{includeRhythm=true,semantic=null,demonstratedOwner=null,observationTrace=null,productSemantic=false}={}){
  const ids=progress?.roomIds;
  if(!Array.isArray(ids)||ids.length>REQUIRED_CONVERSATIONS||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!id)){
    throw TypeError('invalid-account-analysis-progress');
  }
  const completed=ids.length,required=REQUIRED_CONVERSATIONS,unlocked=completed===required;
  if(!unlocked)return {completed,required,unlocked,result:null};
  const centers=Object.fromEntries(SEMANTIC.map(center=>[center,{center,status:'not-validated',value:null}]));
  const unavailable=center=>({center,status:'unavailable',value:null});
  if(semantic){
    for(const center of SEMANTIC)centers[center]=unavailable(center);
    const {owner,batches}=semantic;
    const sources=semanticWindowSources(ids,owner,batches);
    if(sources)try{
      const selected=ids.map(id=>({id,eligible:true,status:'ended',participants:[owner]}));
      const {result}=conversationAnalysisWindow(selected,owner,id=>({...sources.get(id),turns:null}));
      for(const center of SEMANTIC)centers[center]=result.centers[center];
    }catch{/* An invalid semantic batch cannot suppress either structural center. */}
  }
  centers.reciprocity=unavailable('reciprocity');centers.rhythm=unavailable('rhythm');
  const view={completed,required,unlocked,result:{centers}};
  if(demonstratedOwner)view.demonstrated=projectDemonstratedRooms(demonstratedOwner,ids,localFacts,observationTrace);
  if(productSemantic&&demonstratedOwner)Object.assign(centers,projectProductSemantics(ids,demonstratedOwner,localFacts));
  const selected=ids.map(id=>localFacts.find(f=>f?.roomId===id));
  if(selected.some(f=>!f))return view;
  let aggregate;
  try{aggregate=aggregateE2eeStructuralFacts(selected);}catch{return view;}
  if(aggregate.observedSessions!==required)return view;

  const t=aggregate.totals,total=t.selfTurns+t.partnerTurns;
  centers.reciprocity={center:'reciprocity',status:total===0?'no-evidence':t.selfTurns&&t.partnerTurns?'visible':'one-speaker',
    value:t.selfTurns&&t.partnerTurns?100*t.selfTurns/total:null,ownTurns:t.selfTurns,totalTurns:total,messages:t.selfMessages};
  if(!includeRhythm)return view;
  const intervals=[];
  for(const f of selected){
    const samples=f.windowTiming?.selfIntervalsMs,original=f.structuralObservations.rhythm.selfReplyTiming;
    if(f.windowTiming?.version!==1||!allowedSamples(samples,original))return view;
    for(const sample of samples)intervals.push(sample);
  }
  const timing=medianAndIqr(intervals),visible=intervals.length>=3;
  centers.rhythm={center:'rhythm',status:visible?'visible':intervals.length?'insufficient':'no-evidence',
    value:visible?timing.medianMs/1000:null,samples:intervals.length,iqrSeconds:visible&&timing.iqrMs!==null?timing.iqrMs/1000:null};
  return view;
}
