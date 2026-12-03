import assert from 'node:assert/strict';
import {SEMANTIC,A0,calculateIndicators} from '../../../../../../frontend/analysis/indicators/calculator.mjs';
import {OBSERVATION_VERSION,inspectSemanticRoom} from '../../../../../../frontend/analysis/indicators/semantic-observations.mjs';
import {deriveE2eeLocalFacts} from '../../../../../../frontend/analysis/e2ee-ephemeral-facts.mjs';
import {deriveAccountWindowTiming,projectAccountAnalysis} from '../../../../../../frontend/analysis/indicators/structural-window.mjs';
import {deriveStructuralObservations} from '../../../../../../frontend/analysis/structural-observations.mjs';
import {presentIndicator} from '../../../../../../frontend/analysis/indicators/presentation.mjs';
import {semanticBatch} from '../adapter.mjs';
import {PAIR} from './evidence.mjs';

const recordKey=(roomId,contributionId,center)=>JSON.stringify([roomId,contributionId,center]);
const titles=['ro','en'];
const display=row=>Object.fromEntries(titles.map(lang=>[lang,presentIndicator(row,lang)]));
const plans=v=>new Map(v.prepared.map(p=>[p.plan.source.id,p.plan]));
const referenceRow=({roomId:_room,language:_lang,disputed:_disputed,...row})=>row;
const predictedRow=(r,roomId)=>({conversationId:roomId,owner:r.owner,center:r.center,contributionId:r.contributionId,
 outcome:r.status==='mechanically-valid'?r.declared:r.status,
 abstainReason:r.status==='mechanically-valid'&&r.declaredA0?A0:null});

function facts(plan,owner){
 const messages=plan.targets.at(-1).prefix.map(m=>({id:'qa_local_'+m.id,roomId:plan.source.id,senderUid:m.author,
  body:m.parts.map(p=>p.text).join('\n'),sentAtMs:m.sentAtMs}));
 const local=deriveE2eeLocalFacts({roomId:plan.source.id,ownerUid:owner,messages});
 return {...local,windowTiming:deriveAccountWindowTiming(messages,owner,local.structuralObservations)};
}

export function projectEight(v,report=null){
 const byRoom=plans(v),isReference=report===null;
 const predictionIndex=isReference?null:new Map(report.rows.map(r=>[recordKey(r.roomId,r.contributionId,r.center),r]));
 return v.evaluation.windows.flatMap((roomIds,i)=>['P1','P2'].map(owner=>{
  const batches=roomIds.map(roomId=>{
   const plan=byRoom.get(roomId);
   const refs=v.evaluation.cells.filter(r=>r.roomId===roomId&&r.owner===owner);
   if(isReference){
    const result=inspectSemanticRoom({roomId,owner,participant:owner,plan},semanticBatch(plan,owner,refs.map(referenceRow)),{confirmMeaning:()=>true});
    assert.deepEqual(result.issues,[]);return result.input;
   }
   const observations=refs.map(r=>{
    // The single disputed cell is masked symmetrically in stage comparisons.
    if(r.disputed)return {conversationId:roomId,owner,center:r.center,contributionId:r.contributionId,outcome:'inconclusive',abstainReason:null};
    const p=predictionIndex.get(recordKey(roomId,r.contributionId,r.center));
    return p?predictedRow(p,roomId):{conversationId:roomId,owner,center:r.center,contributionId:r.contributionId,outcome:'technical-missing',abstainReason:null};
   });
   return {version:OBSERVATION_VERSION,conversationId:roomId,owner,contributions:plan.targets.filter(t=>t.author===owner).map(t=>t.id),observations};
  });
  const {result}=projectAccountAnalysis({roomIds},roomIds.map(id=>facts(byRoom.get(id),owner)),{includeRhythm:true,semantic:{owner,batches}});
  return {window:i+1,roomIds,owner,centers:Object.fromEntries(Object.entries(result.centers).map(([center,row])=>[center,{row,display:display(row)}]))};
 }));
}

export function differenceEight(before,after){
 return before.flatMap((a,i)=>{
  const b=after[i];assert.equal(b.owner,a.owner);assert.deepEqual(b.roomIds,a.roomIds);
  return Object.entries(a.centers).map(([center,s])=>{
   const t=b.centers[center],x=s.display.ro.bar,y=t.display.ro.bar;
   return {window:a.window,owner:a.owner,center,fromBar:x,toBar:y,deltaPP:x!==null&&y!==null?y-x:null,
    transition:x===null&&y!==null?'appears':x!==null&&y===null?'disappears':'unchanged',
    textChanged:titles.some(lang=>JSON.stringify([s.display[lang].description,s.display[lang].note])!==JSON.stringify([t.display[lang].description,t.display[lang].note])),
    numericLabelChanged:s.display.ro.label!==t.display.ro.label,fromStatus:s.row.status,toStatus:t.row.status,
    before:s.display,after:t.display};
  });
 });
}

export function factualPair(v){
 const byRoom=plans(v),p=byRoom.get(PAIR.roomId);
 return ['P1','P2'].map(owner=>{
  const centers=calculateIndicators({conversationId:p.source.id,owner,
   contributions:p.targets.filter(t=>t.author===owner).map(t=>t.id),observations:[],turns:p.structuralTurns}).centers;
  const timing=deriveStructuralObservations({ownerUid:owner,turns:p.structuralTurns}).rhythm.selfReplyTiming;
  return {owner,reciprocity:centers.reciprocity,rhythm:centers.rhythm,diagnosticMedianSeconds:timing?.medianMs==null?null:timing.medianMs/1000,
   timesSynthetic:true};
 });
}

export function offlineBaseline(v,base,previous){
 const reference=projectEight(v),baseEight=projectEight(v,base),previousEight=projectEight(v,previous);
 const byCenterLanguage=Object.fromEntries(titles.map(lang=>[lang,Object.fromEntries(SEMANTIC.map(center=>
  [center,{base:base.byCenterLanguage[lang][center],previous:previous.byCenterLanguage[lang][center],candidate:'unmeasured-no-lot-run'}]))]));
 return {scope:'Frozen fictional lot; existing predictions only. No new predictions are generated by this report.',
  byCenterLanguage,reference,base:baseEight,previous:previousEight,pairedCase:PAIR,localForPair:factualPair(v),
  previousVersusBase:differenceEight(baseEight,previousEight),previousVersusReference:differenceEight(reference,previousEight),
  candidateWholeLot:'unmeasured; two new single-contribution calls cannot fill the lot',regressions:previous.paired.filter(r=>!r.disputed&&(
   r.verdict[0]===true&&r.verdict[1]!==true||r.full[0]===true&&r.full[1]!==true||
   r.technical[0]==='mechanically-valid'&&r.technical[1]!=='mechanically-valid'||r.unsupported[0]===false&&r.unsupported[1]===true))};
}

export function comparePairForReview(v,base,outputs){
 const p=v.prepared.find(x=>x.plan.source.id===PAIR.roomId&&x.target.id===PAIR.contributionId);
 const context=p.target.prefix.map(m=>({id:m.id,author:m.author,text:m.parts.map(x=>x.text).join('\n')}));
 const expected=v.evaluation.cells.filter(r=>r.roomId===PAIR.roomId&&r.contributionId===PAIR.contributionId);
 const rows=SEMANTIC.map(center=>({center,reference:expected.find(r=>r.center===center),byModel:Object.fromEntries(['llama','qwen'].map(id=>{
  const cell=outputs[id]?.cells.find(c=>c.center===center)??{center,status:'technical-missing',reason:'not-sent'};
  return [id,{...cell,evidence:(cell.observation?.sources??[]).map(s=>({locator:s,message:context.find(m=>m.id===s.messageId)??null})),
   review:cell.status==='mechanically-valid'?{verdictCorrect:null,attributionCorrect:null,evidenceSufficient:null,justificationCorrect:null,notes:null}:null}];
 }))}));
 // Symmetric sensitivity, not a new aggregate. Both models replace the same
 // six rows over a fixed historical background; never use it for activation.
 const shadowWith=id=>({...base,rows:base.rows.map(r=>{
  if(r.roomId!==PAIR.roomId||r.contributionId!==PAIR.contributionId)return r;
  const c=rows.find(x=>x.center===r.center).byModel[id];
  return {...r,status:c.status,declared:c.shadowOutcome??null,declaredA0:c.shadowAbstainReason===A0};
 })});
 const before=projectEight(v,base);
 const sensitivity=Object.fromEntries(['llama','qwen'].map(id=>[id,outputs[id]?differenceEight(before,projectEight(v,shadowWith(id)))
  .filter(r=>r.owner===PAIR.owner&&v.evaluation.windows[r.window-1].includes(PAIR.roomId)):null]));
 return {scope:'One Romanian contribution only. The following window sensitivity replaces exactly its six cells over the Llama baseline; no aggregate is newly validated.',
  pair:PAIR,context,rows,localForPair:factualPair(v),sensitivity};
}
