import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {A0,SEMANTIC} from '../../../../../../frontend/analysis/indicators/calculator.mjs';
import {inspectSemanticRoom} from '../../../../../../frontend/analysis/indicators/semantic-observations.mjs';
import {indicatorNode} from '../../../../../../frontend/analysis/indicators/synapse.mjs';
import {decodeObservationReply,semanticBatch} from '../adapter.mjs';
import {compare,reviewTemplate} from '../review.mjs';
import {projectEight,differenceEight} from '../eight-center-qa/offline.mjs';
import {digest,pretty} from '../plan.mjs';
import {ARMS,CRITERIA,OUT,exclusive,verify} from './trial.mjs';
const id=r=>`${r.roomId}:${r.contributionId}:${r.center}`;
const key=s=>s.arm+'-'+s.target;
const blankReview={attributionCorrect:null,evidence:null,justificationCorrect:null,counterDemonstrated:null,absenceOrUncertaintyReal:null,notes:null};
const vote=r=>['support','counter'].includes(r.declared)||r.declaredA0;
const falseCounter=r=>r.status==='mechanically-valid'&&r.declared==='counter'&&
 (r.reference.verdict!=='counter'||r.unsupportedVote||r.counterWithoutEvidence);
const measured=r=>r.status==='mechanically-valid';
const evidenceSufficient=r=>r.review?.evidence==='sufficient';
const validA0=r=>measured(r)&&r.declaredA0;
const withNodes=xs=>xs.map(x=>({...x,centers:Object.fromEntries(Object.entries(x.centers).map(([center,s])=>[
 center,{...s,node:{ro:indicatorNode(s.row,'ro'),en:indicatorNode(s.row,'en')}},
]))}));

async function loadSealed(p){
 const bytes=await readFile(join(OUT,'predictions-seal.json')),seal=JSON.parse(bytes);
 const planned=p.parts.map(x=>key(x.slot));
 assert.equal(seal.manifestSha256,p.manifestSha256);assert.equal(seal.planned,planned.length);
 assert(Array.isArray(seal.attempted)&&seal.attempted.length%2===0&&seal.attempted.length<=planned.length,'bad-pair-attempt-sequence');
 assert.deepEqual(seal.attempted,planned.slice(0,seal.attempted.length));assert.deepEqual(seal.notSent,planned.slice(seal.attempted.length));
 const expected=new Map(p.parts.slice(0,seal.attempted.length).map(r=>['prediction-'+key(r.slot)+'.json',r]));
 const preds=Object.fromEntries(ARMS.map(a=>[a,new Map()])),meters=[];
 for(const f of seal.receipts){
  const item=expected.get(f.file);assert(item,'foreign-or-duplicate-receipt');expected.delete(f.file);
  const raw=await readFile(join(OUT,f.file));assert.equal(digest(raw),f.sha256,'prediction-integrity-failure');
  const r=JSON.parse(raw),{slot,plan,target}=item;
  assert.equal(r.manifestSha256,p.manifestSha256);assert.equal(r.requestSha256,slot.sha256);
  assert.equal(r.arm,slot.arm);assert.equal(r.target,slot.target);assert.equal(r.model,slot.model);
  assert.deepEqual(r.cells.map(c=>c.center),SEMANTIC);
  if(r.complete){
   const text=JSON.parse(r.rawEnvelope).choices[0].message.content,decoded=decodeObservationReply(plan,target,text);
   assert.equal(r.schemaValid,decoded.schemaValid);assert.deepEqual(r.cells,decoded.cells,'saved-adapter-result-changed');
  }
  for(const c of r.cells)preds[r.arm].set(id({...slot.binding,contributionId:slot.binding.contribution,center:c.center}),c);
  meters.push({arm:r.arm,target:r.target,roomId:slot.binding.roomId,complete:r.complete,jsonSchemaValid:r.schemaValid,usage:r.usage,costMicroUSD:r.estimatedCostMicroUSD,
   elapsedMs:r.transport.timing?.elapsedMs??null,stop:r.stop});
 }
 return {preds,seal,sealSha256:digest(bytes),missingReceipts:[...expected.values()].map(r=>key(r.slot)),meters};
}

function extraMetrics(rows){
 return {sufficientEvidence:rows.filter(evidenceSufficient).length,
  separatelySupportedJustifications:rows.filter(r=>r.review?.justificationCorrect&&r.review.attributionCorrect).length,
  falseCounters:rows.filter(falseCounter).length,validA0:rows.filter(validA0).length,
  falseA0:rows.filter(r=>validA0(r)&&r.reference.abstainReason!==A0).length,
  missedA0:rows.filter(r=>r.reference.abstainReason===A0&&measured(r)&&!r.declaredA0).length,
  unmeasuredA0:rows.filter(r=>r.reference.abstainReason===A0&&!measured(r)).length};
}
const semanticQuality=r=>r.review?.attributionCorrect&&r.review?.justificationCorrect&&evidenceSufficient(r)&&
 (r.declared!=='counter'||r.review.counterDemonstrated);

function acceptedProjection(v,report){
 const plans=new Map(v.prepared.map(x=>[x.plan.source.id,x.plan]));
 const rows=report.rows.map(r=>{
  if(!measured(r)||r.disputed||!vote(r))return r;
  const plan=plans.get(r.roomId),binding={plan,roomId:r.roomId,owner:r.owner,participant:r.owner};
  const gate=inspectSemanticRoom(binding,semanticBatch(plan,r.owner,[r.observation]),{confirmMeaning:()=>Boolean(semanticQuality(r))});
  const x=gate.input.observations[0];
  assert(x&&x.contributionId===r.contributionId&&x.center===r.center);
  return {...r,declared:x.outcome,declaredA0:x.abstainReason===A0};
 });
 return projectEight(v,{rows});
}

export function compareTrial(v,predictions,judgments,{meters=[],seal=null,elapsedMs=null}={}){
 const arms=Object.fromEntries(ARMS.map(arm=>[arm,compare(v,predictions[arm],judgments[arm])]));
 const index=new Map(arms.memory.rows.map(r=>[r.id,r])),decisive=arms.control.rows.filter(r=>!r.disputed);
 const paired=(list)=>list.map(a=>{
  const b=index.get(a.id);assert(b&&a.disputed===b.disputed,'mismatched-paired-review');
  const common=measured(a)&&measured(b);
  return {id:a.id,roomId:a.roomId,language:a.language,center:a.center,owner:a.owner,reference:a.reference.verdict,
   control:a.status,memory:b.status,common,coverageLost:measured(a)&&!measured(b),coverageRecovered:!measured(a)&&measured(b),
   verdictCorrected:common&&!a.verdictCorrect&&b.verdictCorrect,verdictRegressed:common&&a.verdictCorrect&&!b.verdictCorrect,
   integralCorrected:common&&!a.fullCorrect&&b.fullCorrect,integralRegressed:common&&a.fullCorrect&&!b.fullCorrect,
   previouslySupportedCounterLost:a.reference.verdict==='counter'&&a.fullCorrect&&!b.fullCorrect,
   falseCounterBefore:falseCounter(a),falseCounterAfter:falseCounter(b)};
 });
 const decisivePairs=paired(decisive),stats=Object.fromEntries(ARMS.map(arm=>[arm,{...arms[arm].decisive,...extraMetrics(arms[arm].rows.filter(r=>!r.disputed))}]));
 function summarize(rows){
  const ids=new Set(rows.map(r=>r.id));
  const per=Object.fromEntries(ARMS.map(arm=>{
   const r=arms[arm].rows.filter(x=>ids.has(x.id)),n=fn=>r.filter(fn).length;
   return [arm,{planned:r.length,measured:n(measured),technicalMissing:n(x=>x.status==='technical-missing'),technicalInvalid:n(x=>x.status==='technical-invalid'),
    verdicts:n(x=>x.verdictCorrect),integral:n(x=>x.fullCorrect),wrongPersonOrSource:n(x=>x.wrongSourceOrPerson),
    unsubstantiated:n(x=>x.unsupportedVote),counterWithoutEvidence:n(x=>x.counterWithoutEvidence),omissions:n(x=>x.behaviorOmitted),
    genericAbstentions:n(x=>measured(x)&&x.declared==='abstain'&&!x.declaredA0),...extraMetrics(r)}];
  }));
  return {per,paired:rows};
 }
 const byCenterLanguage=Object.fromEntries(['ro','en'].map(lang=>[lang,Object.fromEntries(SEMANTIC.map(center=>
  [center,summarize(decisivePairs.filter(r=>r.language===lang&&r.center===center))]))]));
 const byConversation=Object.fromEntries(v.evaluation.rooms.map(room=>[room.id,summarize(decisivePairs.filter(r=>r.roomId===room.id))]));
 const bucketRegression=Object.entries(byCenterLanguage).flatMap(([lang,centers])=>Object.entries(centers).filter(([,v])=>
  v.per.memory.integral<v.per.control.integral||v.per.memory.falseCounters>v.per.control.falseCounters).map(([center])=>`${lang}:${center}`));
 const lostCounters=decisivePairs.filter(r=>r.previouslySupportedCounterLost).map(r=>r.id);
 const important=new Set(v.evaluation.important),importantRows=decisive.filter(r=>important.has(r.id));
 const lostImportant=importantRows.filter(r=>r.fullCorrect&&!index.get(r.id).fullCorrect).map(r=>r.id);
 const failed=[
  ...(ARMS.every(arm=>arms[arm].rows.every(measured))?[]:[CRITERIA[0]]),
  ...(stats.memory.falseCounters<stats.control.falseCounters?[]:[CRITERIA[1]]),
  ...(lostCounters.length?[CRITERIA[2]]:[]),
  ...(stats.memory.fullCorrect>stats.control.fullCorrect?[]:[CRITERIA[3]]),
  ...(bucketRegression.length?[CRITERIA[4]]:[]),
  ...(stats.memory.omissions<=stats.control.omissions&&stats.memory.missedA0<=stats.control.missedA0?[]:[CRITERIA[5]]),
  ...(lostImportant.length?[CRITERIA[6]]:[]),
 ];
 const ref=withNodes(projectEight(v)),mechanical=Object.fromEntries(ARMS.map(a=>[a,withNodes(projectEight(v,arms[a]))]));
 const accepted=Object.fromEntries(ARMS.map(a=>[a,withNodes(acceptedProjection(v,arms[a]))]));
 const cost=(r,attempts)=>({attempted:attempts?.length??null,receipts:r.length,
   complete:r.filter(x=>x.complete).length,jsonSchemaValid:r.filter(x=>x.jsonSchemaValid).length,
   knownEstimatedMicroUSD:r.reduce((n,m)=>n+(m.costMicroUSD??0),0),unknownCost:r.filter(m=>m.costMicroUSD===null).map(m=>m.target),
   inputTokens:r.reduce((n,m)=>n+(m.usage?.input??0),0),outputTokens:r.reduce((n,m)=>n+(m.usage?.output??0),0),
   missingReceiptUnknownCost:attempts?.filter(k=>!r.some(m=>k===m.arm+'-'+m.target))??[],
   sumRequestDurationMs:r.reduce((n,m)=>n+(m.elapsedMs??0),0)});
 const byArm=Object.fromEntries(ARMS.map(arm=>[arm,cost(meters.filter(m=>m.arm===arm),seal?.attempted.filter(k=>k.startsWith(arm+'-')))]));
 const byRoom=Object.fromEntries(v.evaluation.rooms.map(({id})=>[id,Object.fromEntries(ARMS.map(arm=>
  [arm,cost(meters.filter(m=>m.roomId===id&&m.arm===arm),seal?.attempted.filter(k=>k.startsWith(arm+'-'+id+'-')))]))]));
 return {scope:v.evaluation.provenance,stats,byCenterLanguage,byConversation,decisivePairs,disputes:paired(arms.control.disputes),
  rows:Object.fromEntries(ARMS.map(a=>[a,arms[a].rows])),transport:{meters,byArm,byRoom,elapsedMs,invoiceVerified:false},
  secondaryProductGate:Object.fromEntries(ARMS.map(a=>[a,{decision:arms[a].decision,blockers:arms[a].blockers}])),
  memoryDecision:{criteria:CRITERIA,failed,bucketRegression,lostCounters,lostImportant,
   important:{planned:importantRows.length,controlIntegral:importantRows.filter(r=>r.fullCorrect).length,
    memoryIntegral:importantRows.filter(r=>index.get(r.id).fullCorrect).length},passesThisDiagnostic:failed.length===0},
  display:{reference:ref,asDeclaredMechanicalOnly:{...mechanical,controlToMemory:differenceEight(mechanical.control,mechanical.memory),
   referenceToControl:differenceEight(ref,mechanical.control),referenceToMemory:differenceEight(ref,mechanical.memory)},
   acceptedBySeparateQAReview:{...accepted,controlToMemory:differenceEight(accepted.control,accepted.memory),
    referenceToControl:differenceEight(ref,accepted.control),referenceToMemory:differenceEight(ref,accepted.memory)}},
  productActivation:false};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const arg=process.argv[2];assert(process.argv.length===3&&['--template','--report'].includes(arg));
  const v=await verify(),s=await loadSealed(v),judgments={},reviewHashes={};
  for(const arm of ARMS){
   const template={...reviewTemplate(v,{predictions:s.preds[arm],sealSha256:s.sealSha256}),arm};
   if(arg==='--template'){await exclusive(join(OUT,`review-template-${arm}.json`),pretty(template));continue;}
   const b=await readFile(join(OUT,`semantic-review-${arm}.json`)),edited=JSON.parse(b),notes=new Map();
   for(const t of edited.targets)for(const c of t.cells){
    assert(!notes.has(c.id),'duplicate-review-cell');notes.set(c.id,c.review);
    if(c.review!==null)c.review={...blankReview};
   }
   assert.deepEqual(edited,template,'review-input-edited-or-wrong-seal');
   reviewHashes[arm]=digest(b);judgments[arm]=notes;
  }
  if(arg==='--report'){
   const report=compareTrial(v,s.preds,judgments,{meters:s.meters,seal:s.seal,elapsedMs:s.seal.elapsedMs??null});
   await exclusive(join(OUT,'report-offline.json'),pretty({...report,sealSha256:s.sealSha256,reviewHashes,
    notSent:s.seal.notSent,missingReceipts:s.missingReceipts,stop:s.seal.stop,providerCalls:0}));
  }
  console.log(JSON.stringify({stage:arg,seal:s.sealSha256,providerCalls:0}));
 }catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'offline-review-stopped');process.exitCode=1;}
}
