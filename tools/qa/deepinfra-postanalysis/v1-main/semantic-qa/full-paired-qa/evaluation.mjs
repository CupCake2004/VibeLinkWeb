import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {SEMANTIC} from '../../../../../../frontend/analysis/indicators/calculator.mjs';
import {reviewTemplate,compare} from '../review.mjs';
import {projectEight,differenceEight} from '../eight-center-qa/offline.mjs';
import {OUT,verify,exclusive} from './run.mjs';
import {digest} from '../plan.mjs';

const fields=['verdictCorrect','fullCorrect','a0Correct','unsupportedVote','counterWithoutEvidence','behaviorOmitted','wrongSourceOrPerson'];
const lowerIsBetter=new Set(['unsupportedVote','counterWithoutEvidence','behaviorOmitted','wrongSourceOrPerson']);
function measure(a,b){
 const common=a.status==='mechanically-valid'&&b.status==='mechanically-valid',corrections=[],regressions=[];
 if(common)for(const field of fields){
  if(field==='a0Correct'&&!a.reference.abstainReason&&!a.declaredA0&&!b.declaredA0)continue;
  if(a[field]===b[field])continue;
  const improves=lowerIsBetter.has(field)?b[field]===false:b[field]===true;
  (improves?corrections:regressions).push(field);
 }
 return {id:a.id,language:a.language,center:a.center,disputed:a.disputed,common,
  priorStatus:a.status,nextStatus:b.status,coverageRecovered:a.status!=='mechanically-valid'&&b.status==='mechanically-valid',
  coverageLost:a.status==='mechanically-valid'&&b.status!=='mechanically-valid',corrections,regressions,
  before:Object.fromEntries(fields.map(k=>[k,a[k]])),after:Object.fromEntries(fields.map(k=>[k,b[k]]))};
}

export function pairComparison(v,before,after){
 const next=new Map(after.rows.map(r=>[r.id,r]));
 const all=before.rows.map(r=>{const t=next.get(r.id);assert(t);assert.deepEqual(r.reference,t.reference);return measure(r,t);});
 assert.equal(all.length,96);assert.equal(next.size,96);
 const decisive=all.filter(r=>!r.disputed),disputes=all.filter(r=>r.disputed);
 const grouped=Object.fromEntries(['ro','en'].map(lang=>[lang,Object.fromEntries(SEMANTIC.map(center=>{
  const rows=decisive.filter(x=>x.language===lang&&x.center===center),common=rows.filter(x=>x.common);
  return [center,{before:before.byCenterLanguage[lang][center],after:after.byCenterLanguage[lang][center],common:common.length,
   correctVerdictsCommon:{before:common.filter(x=>x.before.verdictCorrect).length,after:common.filter(x=>x.after.verdictCorrect).length},
   fullCommon:{before:common.filter(x=>x.before.fullCorrect).length,after:common.filter(x=>x.after.fullCorrect).length},
   coverageRecovered:rows.filter(x=>x.coverageRecovered).map(x=>x.id),coverageLost:rows.filter(x=>x.coverageLost).map(x=>x.id),
   corrections:common.filter(x=>x.corrections.length),regressions:common.filter(x=>x.regressions.length)}];
 }))]));
 return {before:before.decisive,after:after.decisive,byCenterLanguage:grouped,decisive,disputes,
  displayDifference:differenceEight(projectEight(v,before),projectEight(v,after))};
}

async function loadSealed(plan){
 const bytes=await readFile(join(OUT,'predictions-seal.json')),seal=JSON.parse(bytes),predictions={llama:new Map(),qwen:new Map()},meters=[];
 assert.equal(seal.manifestSha256,plan.manifestSha256);assert.equal(seal.planned,32);
 assert(Array.isArray(seal.attempted)&&seal.attempted.length%2===0&&seal.attempted.length<=32);
 const wanted=plan.requests.map(s=>[s.id,s.target]);
 assert.deepEqual(seal.attempted,wanted.slice(0,seal.attempted.length));assert.deepEqual(seal.notSent,wanted.slice(seal.attempted.length));
 const allowed=new Map(plan.requests.slice(0,seal.attempted.length).map(s=>[`prediction-${s.id}-${s.target}.json`,s]));
 for(const {file,sha256} of seal.receipts){
  const slot=allowed.get(file);assert(slot);allowed.delete(file);
  const raw=await readFile(join(OUT,file));assert.equal(digest(raw),sha256,'prediction-integrity-failure');
  const r=JSON.parse(raw);assert.equal(r.manifestSha256,plan.manifestSha256);assert.equal(r.target,slot.target);assert.equal(r.id,slot.id);
  assert.equal(r.requestSha256,slot.sha256);assert.equal(r.model,slot.model);assert.deepEqual(r.cells.map(c=>c.center),SEMANTIC);
  for(const c of r.cells)predictions[r.id].set([slot.binding.roomId,slot.binding.contribution,c.center].join(':'),c);
  meters.push({id:r.id,target:r.target,complete:r.complete,schemaValid:r.schemaValid,usage:r.usage,cost:r.estimatedCostMicroUSD,
   elapsedMs:r.transport.timing?.elapsedMs??null,stop:r.stop});
 }
 return {predictions,seal,sealSha256:digest(bytes),meters,
  attemptedWithoutReceipt:[...allowed.values()].map(s=>[s.id,s.target])};
}

async function evaluation(mode){
 const plan=await verify(),sealed=await loadSealed(plan),models={};
 for(const id of ['llama','qwen']){
  const template={...reviewTemplate(plan.v,{predictions:sealed.predictions[id],sealSha256:sealed.sealSha256}),model:plan.manifest.models[id]};
  if(mode==='--template'){await exclusive(`review-template-${id}.json`,template);continue;}
  const buffer=await readFile(join(OUT,`semantic-review-${id}.json`)),edited=JSON.parse(buffer),judgments=new Map();
  for(const target of edited.targets)for(const c of target.cells){
   assert(!judgments.has(c.id));judgments.set(c.id,c.review);
   if(c.review!==null)c.review={attributionCorrect:null,evidence:null,justificationCorrect:null,counterDemonstrated:null,absenceOrUncertaintyReal:null,notes:null};
  }
  assert.deepEqual(edited,template,'review-input-edited');
  models[id]={...compare(plan.v,sealed.predictions[id],judgments),reviewSha256:digest(buffer)};
 }
 if(mode==='--template')return {templates:2,providerCalls:0,sealSha256:sealed.sealSha256};
 return exclusive('comparative-report-offline.json',{sealSha256:sealed.sealSha256,scope:'AI review, known development material, no generalization claim.',
  oldLlamaVsNewLlama:pairComparison(plan.v,plan.previous,models.llama),newLlamaVsNewQwen:pairComparison(plan.v,models.llama,models.qwen),
  historicalLlama:plan.previous.decisive,newModels:models,structuralAndReference:projectEight(plan.v),
  notSent:sealed.seal.notSent,attemptedWithoutReceipt:sealed.attemptedWithoutReceipt,stop:sealed.seal.stop,meters:sealed.meters,productActivation:false});
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert(process.argv.length===3&&['--template','--report'].includes(process.argv[2]));
 console.log(JSON.stringify(await evaluation(process.argv[2])));
}
