import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {digest,pretty} from '../../plan.mjs';
import {decodeObservationReply} from '../../adapter.mjs';
import {compare} from '../../review.mjs';
import {projectEight} from '../../eight-center-qa/offline.mjs';
import {verifyGuided,exact,writeJson} from './guided-batch.mjs';
import {CENTERS} from './guided-feedback.mjs';

export async function loadRun(p){
 const blob=await readFile(join(p.dir,'predictions-seal.json')),seal=JSON.parse(blob);
 const slots=p.parts.map(p=>p.slot.key);
 assert.equal(seal.manifestSha256,p.sha);assert.equal(seal.planned,slots.length);
 assert.deepEqual(seal.attempted,slots.slice(0,seal.attempted.length));
 assert.deepEqual(seal.notSent,slots.slice(seal.attempted.length));
 const available=new Map(p.parts.slice(0,seal.attempted.length).map(x=>['receipt-'+x.slot.key+'.json',x])),receipts=new Map();
 for(const {file,sha256} of seal.receipts){
  const q=available.get(file);assert(q,'receipt-foreign-duplicate-or-not-attempted');available.delete(file);
  const r=JSON.parse(await exact(p.dir,file,sha256));
  assert.equal(r.manifestSha256,p.sha);assert.equal(r.requestSha256,q.slot.sha256);assert.equal(r.slotKey,q.slot.key);
  assert.equal(r.target,q.slot.target);assert.equal(r.arm,q.slot.arm);assert.equal(r.model,q.slot.model);
  assert.deepEqual(r.cells.map(x=>x.center),CENTERS);
  if(r.complete){
   const o=JSON.parse(r.rawEnvelope),fresh=decodeObservationReply(q.plan,q.target,o.choices[0].message.content);
   assert.equal(o.model,q.slot.model);assert.deepEqual(fresh.cells,r.cells);assert.equal(fresh.schemaValid,r.schemaValid);
  }
  receipts.set(q.slot.key,{...r,receiptSha256:sha256});
 }
 return {seal,sealSha:digest(blob),receipts,missingReceiptKeys:[...available.values()].map(p=>p.slot.key)};
}

const blank=()=>({attributionCorrect:null,evidence:null,justificationCorrect:null,counterDemonstrated:null,absenceOrUncertaintyReal:null,notes:null});
const noCells=()=>CENTERS.map(center=>({center,status:'technical-missing',reason:'no-sealed-receipt'}));
export function template(p,r){
 return {version:'qa-guided-review-1',sealSha256:r.sealSha,reviewer:{status:'pending',kind:'AI-offline-with-reference-visible',by:null},
  targets:p.parts.map(({slot:s,before})=>({key:s.key,arm:s.arm,target:s.target,receiptSha:r.receipts.get(s.key)?.receiptSha256??null,
   cells:(r.receipts.get(s.key)?.cells??noCells()).map(c=>({center:c.center,status:c.status,observation:c.observation??null,
    review:c.status==='mechanically-valid'?blank():null,
    ...(before?{needsChangeReason:c.status==='mechanically-valid'&&
     pretty(c.observation)!==pretty(before.find(x=>x.center===c.center).observation),concreteChangeReasonVerified:null}:{})}))}))};
}

export function unblindReviews(p,r,manual,armOf=s=>s.arm){
 const matches=template(p,r),copy=structuredClone(manual);
 assert(copy.reviewer.status==='verified'&&copy.reviewer.kind===matches.reviewer.kind&&typeof copy.reviewer.by==='string'&&copy.reviewer.by.trim());
 copy.reviewer=matches.reviewer;
 const preds={},judgments={},changeReasons=new Map();
 for(const [i,t] of copy.targets.entries()){
  const s=p.parts[i]?.slot;assert(s);const arm=armOf(s);preds[arm]??=new Map();judgments[arm]??=new Map();
  const cells=r.receipts.get(s.key)?.cells??noCells();
  for(const [j,c] of t.cells.entries()){
   const key=s.target+':'+c.center;
   assert.equal(c.status==='mechanically-valid',c.review!==null);
   assert(!preds[arm].has(key));preds[arm].set(key,cells[j]);judgments[arm].set(key,c.review);
   if(Object.hasOwn(c,'concreteChangeReasonVerified')){
    assert(c.needsChangeReason?typeof c.concreteChangeReasonVerified==='boolean':c.concreteChangeReasonVerified===null,
     'changed-guided-cell-needs-separate-editorial-reason-grade');
    changeReasons.set(key,c.concreteChangeReasonVerified);c.concreteChangeReasonVerified=null;
   }
   c.review=c.review===null?null:blank();
  }
 }
 assert.deepEqual(copy,matches,'review-input-edited-or-receipt-mismatch');return {preds,judgments,changeReasons};
}

export function rollupRun(p,r){
 const meters=p.parts.map(({slot:s})=>{
  const a=r.receipts.get(s.key);
  return {arm:s.arm,slotKey:s.key,target:s.target,roomId:s.roomId,status:!a?(r.seal.attempted.includes(s.key)?'receipt-unknown':'not-sent'):
   a.complete?'complete':'transport-incomplete',complete:a?.complete??false,jsonSchemaValid:a?.schemaValid??null,
   schemaValid:a?.schemaValid??null,usage:a?.usage??null,costMicroUSD:a?.estimatedCostMicroUSD??null,
   elapsedMs:a?.transport?.timing?.elapsedMs??null,stop:a?.stop??null};
 });
 return {meters,wallMs:r.seal.elapsedMs,notSent:r.seal.notSent,missingReceipts:r.missingReceiptKeys,stop:r.seal.stop,
  estimatedCostMicroUSD:meters.reduce((s,m)=>s+(m.costMicroUSD??0),0),unknownCost:meters.filter(m=>m.status!=='not-sent'&&m.costMicroUSD===null).map(m=>m.slotKey)};
}

const dims=r=>({verdict:r.verdictCorrect,a0:r.a0Correct,integral:r.fullCorrect,holder:r.review?.attributionCorrect,
 evidence:r.review?.evidence==='not-applicable'?null:r.review?.evidence==='sufficient',justification:r.review?.justificationCorrect,
 counter:r.review?.counterDemonstrated,absence:r.review?.absenceOrUncertaintyReal});
export function gradeGuided(p,run,manual){
 const {preds,judgments,changeReasons}=unblindReviews(p,run,manual),ids=new Set(p.parts.map(x=>x.slot.target));
 const refs=p.v.evaluation.cells.filter(x=>ids.has(x.roomId+':'+x.contributionId));
 const {rows}=compare({...p.v,evaluation:{...p.v.evaluation,cells:refs,windows:[]}},preds['guided-revision'],judgments['guided-revision']);
 const index=new Map(rows.map(r=>[r.id,r]));
 const transitions=p.parts.flatMap(q=>q.before.map(a=>{
  const b=index.get(a.id);assert(b);const af=b.status==='mechanically-valid',d0=dims(a),d1=dims(b);
  const lost=Object.keys(d0).filter(k=>d0[k]===true&&d1[k]===false);
  const gained=Object.keys(d0).filter(k=>d0[k]===false&&d1[k]===true);
  const exactSame=af&&pretty(a.observation)===pretty(b.observation);
  const changeExplained=af&&!exactSame?/\brevizi[eă]\s*:/iu.test(b.observation.justification):null;
  const concreteChangeReasonVerified=changeReasons.get(a.id)??null;
  const category=a.disputed?'disputed':!af?'technical':a.fullCorrect?(b.fullCorrect?'preserved':'regression'):
   b.fullCorrect?'corrected':'persistent';
  return {id:a.id,roomId:a.roomId,contributionId:a.contributionId,language:a.language,owner:a.owner,center:a.center,
   category,lost,gained,exactSame,changeExplained,concreteChangeReasonVerified,
   regressionInAnyPreviouslyCorrectDimension:af&&lost.length>0,before:a,after:b};
 }));
 const summarize=rs=>({planned:rs.length,categories:Object.fromEntries(['preserved','corrected','regression','persistent','technical','disputed']
  .map(k=>[k,rs.filter(r=>r.category===k).length])),
  preservedWithEditedWordsOrSources:rs.filter(r=>r.category==='preserved'&&!r.exactSame).length,
  lostAnyDimension:rs.filter(r=>r.category!=='disputed'&&r.regressionInAnyPreviouslyCorrectDimension).length,
  revisedWithoutChangeExplanation:rs.filter(r=>r.category!=='disputed'&&(r.changeExplained===false||r.concreteChangeReasonVerified===false)).length,
  disputedInvalid:rs.filter(r=>r.category==='disputed'&&r.after.status!=='mechanically-valid').length});
 return {type:'guided-batch-editorial-review',sealSha256:run.sealSha,reviewer:manual.reviewer,rows:transitions,summary:summarize(transitions),
  byLanguageCenter:Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(CENTERS.map(c=>[c,summarize(transitions.filter(r=>r.language===l&&r.center===c))]))])),
  structural:projectEight(p.v).map(({window,owner,centers})=>({window,owner,reciprocity:centers.reciprocity.row,rhythm:centers.rhythm.row})),
  transport:rollupRun(p,run),editedOrRestoredAutomatically:false,omegaApplied:false,autoPromotion:false};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.deepEqual(process.argv.slice(3),[]);
 const cmd=process.argv[2];assert(['--template','--report'].includes(cmd));
 const p=await verifyGuided(),r=await loadRun(p);
 if(cmd==='--template')await writeJson(p.dir,'review-template.json',template(p,r));
 else{
  const raw=await readFile(join(p.dir,'editorial-review.json')),report=gradeGuided(p,r,JSON.parse(raw));
  await writeJson(p.dir,'review-offline.json',{...report,manualReviewSha256:digest(raw)});
 }
 console.log(JSON.stringify({stage:cmd,seal:r.sealSha,providerCalls:0}));
}
