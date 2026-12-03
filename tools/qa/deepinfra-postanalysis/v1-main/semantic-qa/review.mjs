// Offline only. The raw predictions are already written and hashed by the runner.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {A0} from '../../../../../frontend/analysis/indicators/calculator.mjs';
import {OBSERVATION_VERSION,inspectSemanticRoom} from '../../../../../frontend/analysis/indicators/semantic-observations.mjs';
import {projectAccountAnalysis} from '../../../../../frontend/analysis/indicators/structural-window.mjs';
import {presentIndicator} from '../../../../../frontend/analysis/indicators/presentation.mjs';
import {semanticBatch} from './adapter.mjs';
import {OUT,digest,pretty,verify} from './plan.mjs';

const key=(room,id,center)=>`${room}:${id}:${center}`;
const evidenceStatus=['sufficient','insufficient','irrelevant','not-applicable'];
const boolean=x=>typeof x==='boolean';
const behavior=x=>x==='support'||x==='counter';
const isA0=x=>x?.verdict==='abstain'&&x.abstainReason===A0;

async function loadSealed(v){
 const bytes=await readFile(join(OUT,'predictions-seal.json')),seal=JSON.parse(bytes),predictions=new Map();
 assert.equal(seal.manifestSha256,v.manifestSha256);assert.equal(seal.planned,16);
 assert(Number.isSafeInteger(seal.attempted)&&seal.attempted>=0&&seal.attempted<=16);
 assert.deepEqual(seal.notSent,v.manifest.requests.slice(seal.attempted).map(s=>s.id));
 const expected=v.manifest.requests.slice(0,seal.attempted);
 assert(seal.receipts.length===expected.length||seal.stop==='batch-time-budget-after-marker'&&seal.receipts.length===expected.length+1);
 for(const [i,{file,sha256}] of seal.receipts.entries()){
  const slot=v.manifest.requests[i];assert.equal(file,'prediction-'+slot.id+'.json');
  const raw=await readFile(join(OUT,file));assert.equal(digest(raw),sha256,'prediction-integrity-failure');
  const r=JSON.parse(raw);assert.equal(r.id,slot.id);assert.equal(r.requestSha256,slot.sha256);assert.equal(r.manifestSha256,v.manifestSha256);
  assert.equal(r.notSent===true,i>=seal.attempted);assert.equal(r.cells.length,6);assert.equal(new Set(r.cells.map(x=>x.center)).size,6);
  for(const c of r.cells)predictions.set(key(slot.binding.roomId,slot.binding.contribution,c.center),c);
 }
 return {predictions,seal,sealSha256:digest(bytes)};
}

export function reviewTemplate(v,{predictions,sealSha256}){
 const rows=[];
 for(const [i,slot] of v.requests.entries()){
  const {target}=v.prepared[i],b=slot.binding;
  rows.push({roomId:b.roomId,contribution:b.contribution,owner:b.owner,language:b.language,A:b.A,B:b.B,
   prefix:target.prefix.map(m=>({id:m.id,author:m.author,text:m.parts.map(p=>p.text).join('')})),
   cells:v.evaluation.cells.filter(r=>r.roomId===b.roomId&&r.contributionId===b.contribution).map(r=>{
    const id=key(r.roomId,r.contributionId,r.center),prediction=predictions.get(id)??{center:r.center,status:'technical-missing',reason:'not-sent'};
    return {id,center:r.center,prediction,review:prediction.status==='mechanically-valid'
     ?{attributionCorrect:null,evidence:null,justificationCorrect:null,counterDemonstrated:null,absenceOrUncertaintyReal:null,notes:null}:null};
   })});
 }
 return {sealSha256,provenance:'Offline AI review, not independent/human. References are in a separate hashed file.',targets:rows};
}

export function compare(v,predictions,judgments){
 const rows=v.evaluation.cells.map(reference=>{
  const {roomId,language,contributionId,center,owner,disputed}=reference,id=key(roomId,contributionId,center);
  const cell=predictions.get(id)??{status:'technical-missing',reason:'not-sent'};
  const measured=cell.status==='mechanically-valid',p=cell.observation??cell.raw??null;
  const verdict=p?.verdict??null;
  const review=judgments.get(id)??null;
  if(measured){
   assert(review&&boolean(review.attributionCorrect)&&boolean(review.justificationCorrect)&&evidenceStatus.includes(review.evidence)&&
    typeof review.notes==='string'&&review.notes.trim(),'incomplete-semantic-review:'+id);
   const hasEvidence=behavior(verdict)||isA0(p);
   assert.equal(review.evidence==='not-applicable',!hasEvidence,'invalid-evidence-grade:'+id);
   assert(verdict==='counter'?boolean(review.counterDemonstrated):review.counterDemonstrated===null,'invalid-counter-grade:'+id);
   assert(!hasEvidence?boolean(review.absenceOrUncertaintyReal):review.absenceOrUncertaintyReal===null,'invalid-absence-grade:'+id);
  }else assert.equal(review,null,'technical-cell-reviewed-as-semantic');
  const concordant=measured?verdict===reference.verdict:null;
  const a0Concordant=measured?isA0(p)===isA0(reference):null;
  const vote=measured&&(behavior(verdict)||isA0(p));
  const supported=measured&&review.attributionCorrect&&review.justificationCorrect&&
   (vote?review.evidence==='sufficient'&&(verdict!=='counter'||review.counterDemonstrated):review.absenceOrUncertaintyReal);
  return {id,roomId,language,contributionId,center,owner,disputed,status:cell.status,technicalReason:cell.reason??null,
   declared:verdict,declaredA0:isA0(p),reference,observation:p,review,verdictCorrect:concordant,a0Correct:a0Concordant,
   fullCorrect:measured?Boolean(concordant&&a0Concordant&&supported):null,
   behaviorOmitted:measured&&behavior(reference.verdict)&&!concordant,
   behaviorUnmeasured:!measured&&behavior(reference.verdict),unsupportedVote:vote&&!supported,
   wrongSourceOrPerson:measured&&!review.attributionCorrect,
   counterWithoutEvidence:measured&&verdict==='counter'&&(!review.counterDemonstrated||review.evidence!=='sufficient'),
   counterOnReferenceAbsence:measured&&verdict==='counter'&&reference.verdict==='abstain'};
 });
 const decisive=rows.filter(r=>!r.disputed),disputes=rows.filter(r=>r.disputed);
 const tally=rs=>({planned:rs.length,measured:rs.filter(x=>x.status==='mechanically-valid').length,
  verdictsCorrect:rs.filter(x=>x.verdictCorrect).length,fullCorrect:rs.filter(x=>x.fullCorrect).length,
  omissions:rs.filter(x=>x.behaviorOmitted).length,behaviorUnmeasured:rs.filter(x=>x.behaviorUnmeasured).length,
  abstentions:rs.filter(x=>x.status==='mechanically-valid'&&x.declared==='abstain').length,
  correctAbstentions:rs.filter(x=>x.fullCorrect&&x.declared==='abstain').length,
  genericAbstentions:rs.filter(x=>x.status==='mechanically-valid'&&x.declared==='abstain'&&!x.declaredA0).length,
  explicitA0:rs.filter(x=>x.status==='mechanically-valid'&&x.declaredA0).length,
  inconclusive:rs.filter(x=>x.status==='mechanically-valid'&&x.declared==='inconclusive').length,
  technicalMissing:rs.filter(x=>x.status==='technical-missing').length,technicalInvalid:rs.filter(x=>x.status==='technical-invalid').length,
  wrongSourceOrPerson:rs.filter(x=>x.wrongSourceOrPerson).length,unsupportedVotes:rs.filter(x=>x.unsupportedVote).length,
  countersWithoutEvidence:rs.filter(x=>x.counterWithoutEvidence).length,countersOnReferenceAbsence:rs.filter(x=>x.counterOnReferenceAbsence).length});
 const byCenterLanguage=Object.fromEntries(['ro','en'].map(lang=>[lang,Object.fromEntries([...new Set(rows.map(x=>x.center))].map(c=>
  [c,tally(decisive.filter(x=>x.language===lang&&x.center===c))]))]));
 const impact=windowImpact(v,predictions);
 const blockers=[];
 if(decisive.some(r=>r.status!=='mechanically-valid'))blockers.push('technical-coverage-incomplete');
 if(decisive.some(r=>r.unsupportedVote||r.wrongSourceOrPerson||r.counterWithoutEvidence))blockers.push('wrong-attribution-or-unjustified-vote');
 if(impact.decisive.some(r=>r.deltaPP!==0&&r.deltaPP!==null||r.visibility!=='unchanged'||r.textChanged))blockers.push('display-changed-versus-reference');
 return {decisive:tally(decisive),byCenterLanguage,disputes,rows,impact,blockers,
  decision:blockers.length?'does-not-pass-predeclared-holdout-gate':'passes-this-bounded-qa-gate-only',productActivation:false};
}

export function windowImpact(v,predictions){
 const byRoom=new Map(v.prepared.map(p=>[p.plan.source.id,p.plan]));
 function run(maskDispute){
  const rows=[];
  for(const [w,roomIds] of v.evaluation.windows.entries())for(const owner of ['P1','P2']){
   const batches=(arm)=>roomIds.map(roomId=>{
    const plan=byRoom.get(roomId),contributions=plan.targets.filter(t=>t.author===owner).map(t=>t.id);
    const refs=v.evaluation.cells.filter(r=>r.roomId===roomId&&r.owner===owner);
    if(arm==='reference')return inspectSemanticRoom({roomId,owner,participant:owner,plan},semanticBatch(plan,owner,
     refs.map(({roomId:_id,language:_lang,disputed:_disputed,...r})=>r)),{confirmMeaning:()=>true}).input;
    const observations=refs.map(r=>{
     const p=predictions.get(key(roomId,r.contributionId,r.center));
     const masked=maskDispute&&r.disputed;
     const outcome=masked?'inconclusive':p?.status==='mechanically-valid'?p.shadowOutcome:p?.status??'technical-missing';
     return {conversationId:roomId,contributionId:r.contributionId,owner,center:r.center,outcome,
      abstainReason:!masked&&p?.status==='mechanically-valid'?p.shadowAbstainReason:null};
    });
    return {version:OBSERVATION_VERSION,conversationId:roomId,owner,contributions,observations};
   });
   const [reference,candidate]=['reference','candidate'].map(a=>projectAccountAnalysis({roomIds},[],{semantic:{owner,batches:batches(a)}}).result.centers);
   for(const center of Object.keys(reference).filter(k=>!['reciprocity','rhythm'].includes(k))){
    const copies=Object.fromEntries(['ro','en'].map(lang=>[lang,[reference,candidate].map(x=>presentIndicator(x[center],lang))]));
    const [a,b]=copies.ro;
    const text=x=>[x.description,x.note];
    rows.push({window:w+1,roomIds,owner,center,referenceBar:a.bar,predictionBar:b.bar,
     deltaPP:a.bar===null||b.bar===null?null:b.bar-a.bar,
     visibility:a.bar===null&&b.bar!==null?'appears':a.bar!==null&&b.bar===null?'disappears':'unchanged',
     textChanged:Object.values(copies).some(([x,y])=>JSON.stringify(text(x))!==JSON.stringify(text(y))),
     numericLabelChanged:a.label!==b.label,
     text:Object.fromEntries(Object.entries(copies).map(([lang,[x,y]])=>[lang,{reference:text(x),prediction:text(y)}])),
     referenceCounts:reference[center].counts,predictionCounts:candidate[center].counts});
   }
  }
  return rows;
 }
 return {projection:'shadow-mechanically-admissible-declared-votes-not-semantic-approval',unmasked:run(false),decisive:run(true)};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [command]=process.argv.slice(2);assert.equal(process.argv.length,3);assert(['--template','--report'].includes(command));
 const v=await verify(),sealed=await loadSealed(v);
 if(command==='--template'){
  await writeFile(join(OUT,'review-template.json'),pretty(reviewTemplate(v,sealed)),{flag:'wx'});
 }else{
  const reviewBytes=await readFile(join(OUT,'semantic-review.json')),review=JSON.parse(reviewBytes),expected=reviewTemplate(v,sealed);
  assert.equal(review.sealSha256,sealed.sealSha256);assert.equal(review.targets.length,16);
  const judgments=new Map(),copy=structuredClone(review);
  for(const target of copy.targets)for(const c of target.cells){
   assert(!judgments.has(c.id));judgments.set(c.id,c.review);
   c.review=c.review===null?null:{attributionCorrect:null,evidence:null,justificationCorrect:null,counterDemonstrated:null,absenceOrUncertaintyReal:null,notes:null};
  }
  assert.deepEqual(copy,expected,'review-input-or-template-edited');
  const report=compare(v,sealed.predictions,judgments);
  await writeFile(join(OUT,'report-offline.json'),pretty({...report,sealSha256:sealed.sealSha256,reviewSha256:digest(reviewBytes),
   run:{attempted:sealed.seal.attempted,notSent:sealed.seal.notSent,stop:sealed.seal.stop}}),{flag:'wx'});
 }
}
