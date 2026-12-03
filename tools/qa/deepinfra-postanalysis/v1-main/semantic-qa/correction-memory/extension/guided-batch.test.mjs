import assert from 'node:assert/strict';
import test from 'node:test';
import {digest} from '../../plan.mjs';
import {decodeObservationReply} from '../../adapter.mjs';
import {A0} from '../../../../../../../frontend/analysis/indicators/calculator.mjs';
import {MEMORY} from '../memory.mjs';
import {compareTrial} from '../evaluate.mjs';
import {verifyWindows} from '../trial.mjs';
import {beforeGuidedLedger,guidedInputs,executeFrozen,LIMITS,budgetFor} from './guided-batch.mjs';
import {buildNovel} from './guided-novel.mjs';
import {template,gradeGuided} from './guided-review.mjs';
import {candidateFrom} from './guided-lessons.mjs';

const p=await guidedInputs();
const cases=p.parts.map(x=>x.slot.target);
test('six exact Qwen archived control requests, 22 justified positives, 13 corrections, and one dispute',()=>{
 assert.equal(cases.length,6);
 assert.equal(p.parts.filter(x=>x.slot.language==='ro').length,3);assert.equal(p.parts.filter(x=>x.slot.language==='en').length,3);
 const cells=p.parts.flatMap(x=>x.feedback.cells);assert.equal(cells.length,36);
 for(const [assessment,count] of [['preserve',22],['correct',13],['disputed',1]])
  assert.equal(cells.filter(c=>c.assessment===assessment).length,count);
 for(const x of p.parts){
  const body=JSON.parse(x.bytes),orig=JSON.parse(x.rawRequest),saved=JSON.parse(x.rawInitial);
  assert.deepEqual(body.messages.slice(0,2),orig.messages);assert.equal(body.messages[2].role,'assistant');
  assert.equal(JSON.parse(saved.rawEnvelope).choices[0].message.content,body.messages[2].content);
  assert.equal(digest(x.rawRequest),x.slot.initial.requestSha256);assert.equal(digest(x.rawInitial),x.slot.initial.receiptSha256);
  assert.deepEqual(body.response_format,orig.response_format);
  assert.deepEqual(JSON.parse(body.messages[3].content.split('\n')[1]),x.feedback.cells);
  assert(x.feedback.cells.every(c=>c.passages.every(a=>x.target.eligibleIds.includes(a.id))));
  assert.equal(x.slot.initial.arm,'control');
 }
});

test('owners hold the previous approved reserves; preview counts 6 new calls only',async()=>{
 const h=await beforeGuidedLedger(),b=budgetFor(p.parts,h);
 assert.equal(h.approvedCumulativeCapMicroUSD,3682902);
 assert.equal(b.reserveMicroUSD,23809);assert.equal(b.cumulativeCapMicroUSD,3706711);
});

test('mock transport preserves original responses, one dispatch per key, stop saves failure and never retries',async()=>{
 const dispatched=new Set(),calls=[],saved=[];
 const r=await executeFrozen({parts:p.parts,concurrency:1,limits:LIMITS,
  load:s=>p.parts.find(x=>x.slot.key===s.key).bytes,dispatch:async s=>{assert(!dispatched.has(s.key));dispatched.add(s.key);},
  send:async(q,part)=>{assert(dispatched.has(part.slot.key));calls.push(part.slot.key);assert.equal(digest(q),part.slot.sha256);
   if(calls.length===3)throw Error('mock failure');
   return {raw:'archived-preserved-in-assessment-layer'};
  },
  save:async(part,wire)=>{saved.push(wire);return {entry:{file:part.slot.key},stop:wire.error??null};}});
 assert.equal(calls.length,3);assert.equal(dispatched.size,3);assert.equal(saved.length,3);assert.equal(r.notSent.length,3);
 assert.equal(r.stop,'transport-unknown-after-dispatch');
});

function fakeRun({regression=false,unverifiedExplanation=false}={}){
 const receipts=new Map();
 for(const x of p.parts){
  const body=JSON.parse(x.bytes),raw=JSON.parse(body.messages[2].content);
  if(x.target.key==='CM-HOLDOUT-RO-02:t0')raw.observations.expression={
   verdict:'abstain',abstainReason:A0,messageIds:['m0'],
   justification:'B întreabă ce a ales Teo, fără o poziție proprie. Revizie: am ancorat absența evaluabilă în întrebarea m0, nu în imposibilitatea evaluării.'};
  if(regression&&x.target.key==='CM-HOLDOUT-EN-02:t3')raw.observations.clarity={
   verdict:'abstain',messageIds:[],justification:'Text fără sens, dar abținere. Revizie: nu am ales contra.'};
  const d=decodeObservationReply(x.plan,x.target,JSON.stringify(raw));
  receipts.set(x.slot.key,{...d,complete:true,receiptSha256:digest(JSON.stringify(raw)),model:x.slot.model});
 }
 const run={sealSha:'test-only',receipts,seal:{attempted:p.parts.map(x=>x.slot.key),notSent:[],stop:null},missingReceiptKeys:[]};
 const manual=template(p,run);
 manual.reviewer={...manual.reviewer,status:'verified',by:'Test double for QA review, not inference'};
 for(const [i,t] of manual.targets.entries())for(const c of t.cells){
  c.review=p.parts[i].before.find(x=>x.center===c.center).review;
  if(c.needsChangeReason)c.concreteChangeReasonVerified=!unverifiedExplanation;
  if(t.target==='CM-HOLDOUT-RO-02:t0'&&c.center==='expression')c.review={
   attributionCorrect:true,evidence:'sufficient',justificationCorrect:true,counterDemonstrated:null,absenceOrUncertaintyReal:null,notes:'Mock correction grounded in m0.'};
  if(regression&&t.target==='CM-HOLDOUT-EN-02:t3'&&c.center==='clarity')c.review={
   attributionCorrect:true,evidence:'not-applicable',justificationCorrect:false,counterDemonstrated:null,absenceOrUncertaintyReal:false,notes:'Mock regression: replaced a supported contra.'};
 }
 return gradeGuided(p,run,manual);
}

const picked=['cm3-en-sense-versus-rupture','cm3-ro-evaluable-question'];
test('a changed positive is reported as a regression, never restored; disputed and A0 remain separate',async()=>{
 const r=fakeRun({regression:true}),x=r.rows.find(x=>x.id==='CM-HOLDOUT-EN-02:t3:clarity');
 assert.equal(x.before.declared,'counter');assert.equal(x.after.declared,'abstain');assert.equal(x.category,'regression');
 assert.equal(r.summary.categories.corrected,1);assert.equal(r.summary.categories.disputed,1);
 assert.equal(r.structural.every(x=>x.reciprocity.value===50&&x.rhythm.value===5),true);
 await assert.rejects(candidateFrom({report:r,selected:picked}),/not-independently-verified/);
 await assert.rejects(candidateFrom({report:fakeRun({unverifiedExplanation:true}),selected:picked}),/reason-not-verified/);
});

test('only approved selections of retained and corrected lessons can build another immutable version',async()=>{
 const report=fakeRun();
 await assert.rejects(candidateFrom({report,selected:['cm3-en-sense-versus-rupture','cm3-en-specific-refusal']}),/both-corrected-and-already-correct/);
 const {library,sources}=await candidateFrom({report,selected:picked});
 assert.equal(MEMORY.version,'v1-correction-memory-1');assert.equal(MEMORY.lessons.length,12);
 assert.equal(library.lessons.length,15);assert.deepEqual(sources.map(s=>s.kind),['retained','corrected']);
 assert(!JSON.stringify(library.lessons).includes('Apropo de ceva fără legătură: câte stele'));
});

test('novel first responses receive no references, feedback, original reply or different settings; all eight centers can be reported',async()=>{
 const {library}=await candidateFrom({report:fakeRun(),selected:picked});
 const old=p.v.prepared.flatMap(x=>x.target.prefix.flatMap(m=>m.parts.map(p=>p.text)));
 const c=buildNovel({developmentTexts:old}),n=buildNovel({candidate:library,developmentTexts:old});
 assert.equal(c.parts.length,16);assert.equal(n.parts.length,32);assert.equal(n.evaluation.cells.length,96);
 assert.deepEqual(await verifyWindows(n.evaluation),await verifyWindows(c.evaluation));
 assert(n.parts.every(x=>JSON.parse(x.bytes).messages.length===2));
 assert(n.parts.filter(x=>x.slot.arm==='control').every((x,i)=>x.slot.sha256===c.parts[i].slot.sha256));
 assert.throws(()=>buildNovel({developmentTexts:[n.prepared[0].target.prefix[0].parts[0].text]}),/novel-text-found/);
 const z=compareTrial(n,{control:new Map(),memory:new Map()},{control:new Map(),memory:new Map()});
 assert(z.display.reference.every(x=>Object.keys(x.centers).length===8));
 const check=z.display.asDeclaredMechanicalOnly.controlToMemory;
 assert(check.every(x=>x.deltaPP===0||x.deltaPP===null));
 assert.equal(z.productActivation,false);
});
