import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {hash,prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {A0,SEMANTIC} from '../../../../../../frontend/analysis/indicators/calculator.mjs';
import {inspectSemanticRoom} from '../../../../../../frontend/analysis/indicators/semantic-observations.mjs';
import {decodeObservationReply,semanticBatch} from '../adapter.mjs';
import {ROOT,digest} from '../plan.mjs';
import {ARMS,buildTrial,conservativeLedger,execute,LIMITS,verifyWindows} from './trial.mjs';
import {HOLDOUT,materializeHoldout} from './fixtures.mjs';
import {MEMORY,buildMemoryRequest,freezeLibrary,selectLessons} from './memory.mjs';
import {runDevelopmentCorrection,stageReviewedLesson} from './correction.mjs';
import {createOmega,contrast} from './omega.mjs';
import {demoOmega} from './omega-demo.mjs';
import {compareTrial} from './evaluate.mjs';

const plan=buildTrial();
const dev=prepareDirect({...materializeHoldout({
 id:'CM-DEV-QUOTED-OWNER',language:'en',rows:[
  ['Read Dana’s choice back to me.',[]],['Dana wrote: I choose the bamboo handle.',[]],['That is now recorded.',[]],
 ]}).source});
const scope=dev.targets[1],m=b=>({center:b.center??b,verdict:'abstain',messageIds:[],justification:'The target does not show that behavior.'});
const observation=(center,verdict,ids,justification,abstainReason='none')=>
 ({verdict,messageIds:ids,justification,...(center==='expression'?{abstainReason}:{})});
function response(p,target,changes={}){
 const rooms=plan.evaluation.cells.filter(r=>r.roomId===p.source.id&&r.contributionId===target.id);
 const cells=Object.fromEntries(SEMANTIC.map(center=>{
  const a=rooms.find(r=>r.center===center)??m(center);
  return [center,changes[center]??observation(center,a.verdict,a.sources?.map(x=>x.messageId)??[],a.justification,a.abstainReason??'none')];
 }));
 return JSON.stringify({observations:cells});
}
test('historical error provenance is frozen and disputes cannot become active lessons',async()=>{
 const p='output/private-evaluation/2026-11-20-analysis-v1-revised-full-pair-1/comparative-report-offline.json';
 const b=await readFile(join(ROOT,p));
 assert.equal(digest(b),'ada97e40c14276a684510c60d46522b8d1c7415bd2b81d211885129b640bb3d6');
 const rows=Object.values(JSON.parse(b).newModels).flatMap(x=>x.rows);
 assert.equal(MEMORY.lessons.length,12);
 for(const l of MEMORY.lessons)assert(rows.some(r=>r.id==='V1-HOLDOUT-'+l.origin&&!r.disputed&&r.declared===l.incorrect&&r.fullCorrect===false),l.id);
 assert(Object.isFrozen(MEMORY.lessons[0].contrast));
 for(const field of ['disputed','unverified','invalid-contrast','duplicate']){
  const c=structuredClone(MEMORY),l=c.lessons[0];
  if(field==='disputed')l.review.disputed=true;
  if(field==='unverified')l.review.status='unverified';
  if(field==='invalid-contrast')l.contrast.decision=l.example.decision;
  if(field==='duplicate')c.lessons.push(l);
  assert.throws(()=>freezeLibrary(c));
 }
});
test('retrieval uses only the bound prefix; weighted, bilingual, deterministic and capped',()=>{
 const old=selectLessons(dev,scope);
 assert(old.length>0&&old.every(x=>x.lesson.language==='en'));
 assert(old.some(x=>x.lesson.center==='expression'));
 const altered=materializeHoldout({id:dev.source.id,language:'en',rows:[
  ['Read Dana’s choice back to me.',[]],['Dana wrote: I choose the bamboo handle.',[]],
  ['Got it, refused, do not open, which alternate! Later never enters the input.',[]],
 ]}).source;
 const v=prepareDirect(altered),selection=selectLessons(v,v.targets[1]);
 assert.deepEqual(old,selection);
 assert.deepEqual(buildMemoryRequest(dev,scope).body,buildMemoryRequest(v,v.targets[1]).body);
 for(const {slot,target} of plan.parts)if(slot.arm==='memory'){
  assert(slot.selected.length>=1&&slot.selected.length<=3);
  assert.equal(new Set(slot.selected.map(x=>x.id)).size,slot.selected.length);
  assert(slot.selected.every(x=>x.id.includes('-'+slot.binding.language+'-')));
  assert.deepEqual(target.eligibleIds,slot.binding.eligibleIds);
 }
 assert.throws(()=>buildMemoryRequest(dev,scope,{arm:'other'}),/invalid-memory-mode/);
 assert.throws(()=>selectLessons(dev,scope,{library:structuredClone(MEMORY)}),/memory-library-not-validated/);
});
test('the only arm delta is the lesson supplement; Qwen and Llama share the entire pipeline',()=>{
 const alt=buildTrial({model:'llama'});
 assert.equal(plan.parts.length,32);assert.equal(plan.evaluation.cells.length,96);
 assert.equal(plan.evaluation.cells.filter(r=>r.disputed).length,1);
 for(const [i,r] of plan.parts.entries()){
  assert.deepEqual({...alt.parts[i].body,model:r.body.model},r.body);
  assert.equal(digest(r.bytes),r.slot.sha256);
  assert(r.slot.inputGuard<=LIMITS.maxInputGuard);
  assert.equal(r.body.max_tokens,2304);
  const pair=plan.parts[i^1],{target}=r;
  assert.equal(r.body.messages[1].content,pair.body.messages[1].content);
  const raw=r.body.messages[1].content.split('Prefixul conversației (date JSON):\n')[1],messages=JSON.parse(raw);
  assert.deepEqual(messages.map(m=>m.id),target.eligibleIds);
  assert.deepEqual(messages.map(m=>m.autor),target.prefix.map(m=>m.author));
  assert(messages.every(m=>!Object.hasOwn(m,'messageIds')&&!Object.hasOwn(m,'expected')));
  assert(!r.body.messages[0].content.includes('CM-HOLDOUT'));
  assert(!r.body.messages[0].content.includes('ai-editorial-fictional'));
 }
});
test('mechanics reject future, duplicate source and role mismatch; abstain, uncertainty, A0 are distinct',()=>{
 const c=decodeObservationReply(dev,scope,response(dev,scope,{
  clarity:observation('clarity','support',['m2'],'Future source.'),
  listening:observation('listening','support',['m1'],'Missing A.'),
  repair:observation('repair','support',['m1','m1'],'Duplicate source.'),
  expression:observation('expression','abstain',['m1','m0'],'Dana wrote it, not B.',A0),
  reflection:observation('reflection','inconclusive',[],'No way to establish the original perspective.'),
 }));
 assert(c.schemaValid);
 const rows=Object.fromEntries(c.cells.map(c=>[c.center,c]));
 assert.equal(rows.clarity.reason,'outside-eligible-prefix');
 assert.equal(rows.listening.reason,'required-role-missing');
 assert.equal(rows.repair.reason,'invalid-or-duplicate-source');
 assert.equal(rows.expression.shadowAbstainReason,A0);
 assert.equal(rows.expression.withoutSemanticApproval,'inconclusive');
 assert.equal(rows.reflection.shadowOutcome,'inconclusive');
 assert.equal(rows.continuity.shadowOutcome,'abstain');
 const badAuthor=structuredClone(rows.expression.observation);badAuthor.sources[0].author='P1';
 const binding={roomId:dev.source.id,owner:scope.author,participant:scope.author,plan:dev};
 assert.equal(inspectSemanticRoom(binding,semanticBatch(dev,scope.author,[badAuthor])).issues[0].reason,'wrong-message-author');
 const badRole=structuredClone(rows.expression.observation);badRole.sources[0].role='history';
 assert.equal(inspectSemanticRoom(binding,semanticBatch(dev,scope.author,[badRole])).issues[0].reason,'wrong-evidence-role');
 assert(decodeObservationReply(dev,scope,null).cells.every(c=>c.status==='technical-missing'));
});
const wrong=()=>response(dev,scope,{expression:observation('expression','support',['m1'],'B mistakenly treated as the owner.')});
const corrected=()=>response(dev,scope,{expression:observation('expression','abstain',['m0','m1'],'Dana, not B, says she chooses bamboo.',A0)});
const editorial=({target,requestSha256,reply})=>({target:target.key,requestSha256,replySha256:hash(reply),
 reviewer:{kind:'qa-editorial',by:'separate offline reviewer',status:'verified',usesReference:false},
 findings:[{center:'expression',kind:'wrong-owner',note:'B reads Dana’s named choice; the first-person phrase belongs to the quote.',
  anchors:[{id:'m1',quote:'Dana wrote'}]}]});
const grades=()=>Object.fromEntries(SEMANTIC.map(c=>[c,c==='expression'?'corrected':'unchanged']));
test('one development correction, both raw outputs retained, new lesson can only be staged',async()=>{
 const events=[],checks=[];
 const result=await runDevelopmentCorrection({plan:dev,target:scope,send:async(body,n)=>{
  checks.push(n);if(n===2){
   assert.equal(body.messages[2].content,wrong());assert(body.messages[3].content.includes('Dana wrote'));
   assert(!body.messages[3].content.includes('m2'));
  }
  return {complete:true,text:n===1?wrong():corrected()};
 },save:async r=>events.push(r),review:editorial,compare:grades});
 assert.deepEqual(checks,[1,2]);assert.equal(result.adopted,null);assert.equal(result.check.expression,'corrected');
 assert.deepEqual(events.map(x=>x.phase),['before-dispatch','receipt','before-dispatch','receipt','editorial-comparison']);
 assert.equal(events[1].received.text,wrong());assert.equal(events[3].received.text,corrected());
 const item={...MEMORY.lessons.find(l=>l.id==='cm1-en-expression'),id:'cm2-en-expression',
  origin:scope.key+':expression',example:{a:'What did Amir decide about the drawer pull?',b:'He said: I choose bamboo.',
   decision:'A0',why:'He, not B, names a choice.'},contrast:{a:'What did Amir decide about the drawer pull?',
   b:'He chose bamboo; I prefer a brass pull.',decision:'support',why:'The final clause adds B’s own view.'}};
 const staged=stageReviewedLesson({target:scope.key,developmentResult:result,editorialLesson:item,version:'v1-correction-memory-2'});
 assert(!staged.active);assert.equal(staged.candidate.lessons.length,13);assert.equal(MEMORY.lessons.length,12);
 assert.throws(()=>stageReviewedLesson({target:scope.key,developmentResult:{...result,check:{...result.check,listening:'regressed'}},
  editorialLesson:item,version:'v1-correction-memory-2'}),/staging/);
});
test('guided revision never runs on holdout, technical output, wrong feedback or a future quote',async()=>{
 let actual=0;const base={plan:dev,target:scope,save:async()=>{},review:editorial,compare:grades,
  send:async()=>{actual++;return {complete:true,text:wrong()};}};
 const badFixture=plan.prepared[0];
 await assert.rejects(runDevelopmentCorrection({...base,...badFixture}),/not-allowed-on-evaluation-lot/);
 assert.equal(actual,0);
 const failed=await runDevelopmentCorrection({...base,send:async()=>{actual++;return {complete:false};}});
 assert.equal(failed.reason,'technical-ineligible-for-correction');assert.equal(actual,1);
 await assert.rejects(runDevelopmentCorrection({...base,review:f=>({...editorial(f),replySha256:'other'})}),/not-bound/);
 await assert.rejects(runDevelopmentCorrection({...base,review:f=>({...editorial(f),reviewer:{...editorial(f).reviewer,usesReference:true}})}),/not-independently-checked/);
 await assert.rejects(runDevelopmentCorrection({...base,review:f=>{
  const a=editorial(f);a.findings[0].anchors.push({id:'m2',quote:'now recorded'});return a;
 }}),/not-exact-or-not-eligible/);
 assert.equal(actual,4);
});
test('paired transport marks before dispatch, stops with unresolved costs intact, no retry',async()=>{
 const marked=[],saved=[],sent=[];
 const output=await execute(plan,{secret:'sk-placeholder-fictional',dispatch:async s=>marked.push(s.arm),
  send:async bytes=>{
   assert.equal(marked.length,2);sent.push(digest(bytes));if(sent.length===2)throw Error('timeout');
   const first=plan.parts[0],raw=JSON.stringify({model:first.slot.model,choices:[{finish_reason:'stop',
    message:{content:response(first.plan,first.target)}}],usage:{prompt_tokens:2000,completion_tokens:300}});
   return {raw};
  },save:async(s,r)=>{saved.push(r);return {file:s.arm};}});
 assert.equal(output.attempted.length,2);assert.equal(output.notSent.length,30);assert.equal(output.stop,'transport-outcome-unknown');
 assert.equal(saved.length,2);assert(saved.some(x=>x.estimatedCostMicroUSD===null));
 assert(saved.some(x=>x.complete&&x.schemaValid&&x.estimatedCostMicroUSD>0));
 const mark=[],ticks=[0,0,0,LIMITS.runMs];
 const expired=await execute(plan,{secret:'sk-placeholder-fictional',clock:()=>ticks.shift(),dispatch:async s=>mark.push(s),
  send:async()=>assert.fail('must not dispatch'),save:async()=>assert.fail('must not record a provider reply')});
 assert.equal(mark.length,2);assert.equal(expired.attempted.length,0);assert.equal(expired.notSent.length,32);
 assert.equal(expired.stop,'not-sent-after-dispatch-markers');
});
function ratedTrial({omitCounter=false,technical=false}={}){
 const predictions={control:new Map(),memory:new Map()},judgments={control:new Map(),memory:new Map()};
 for(const {plan:p,target} of plan.prepared)for(const arm of ARMS){
  const bad=p.source.id==='CM-HOLDOUT-RO-02'&&target.id==='t2',actualCounter=p.source.id==='CM-HOLDOUT-RO-01'&&target.id==='t3';
  const absent=arm==='control'&&bad,drop=omitCounter&&arm==='memory'&&actualCounter;
  const edit=absent?{listening:observation('listening','counter',['m1','m2'],'B noted receipt; this is mistakenly called a violation.')}:
   drop?{listening:observation('listening','abstain',[],'Incorrectly claims absence of a treatment.')}:Object.create(null);
  const reply=technical&&arm==='memory'&&p.source.id==='CM-HOLDOUT-RO-02'&&target.id==='t3'?null:response(p,target,edit);
  for(const c of decodeObservationReply(p,target,reply).cells){
   const id=target.key+':'+c.center,r=c.observation;
   predictions[arm].set(id,c);
   if(c.status!=='mechanically-valid'){judgments[arm].set(id,null);continue;}
   const error=c.center==='listening'&&(absent||drop),has=['support','counter'].includes(r.verdict)||r.abstainReason===A0;
   judgments[arm].set(id,{attributionCorrect:true,evidence:has?(error?'insufficient':'sufficient'):'not-applicable',
    justificationCorrect:!error,counterDemonstrated:r.verdict==='counter'?!error:null,absenceOrUncertaintyReal:has?null:!error,notes:'Offline deterministic mock grade.'});
  }
 }
 return compareTrial(plan,predictions,judgments);
}
test('comparison holds supported counters, separates technical gaps, and sends calculations through all eight centers',()=>{
 const r=ratedTrial();
 assert.equal(r.stats.control.falseCounters,1);assert.equal(r.stats.memory.falseCounters,0);
 assert.equal(r.stats.memory.fullCorrect,95);assert(r.memoryDecision.passesThisDiagnostic);assert(!r.productActivation);
 assert.equal(r.disputes.length,1);assert.equal(Object.keys(r.byCenterLanguage.en).length,6);
 assert(r.display.reference.every(x=>Object.keys(x.centers).length===8));
 assert(r.display.reference.every(x=>x.centers.reciprocity.row.value===50&&x.centers.rhythm.row.value===5));
 for(const x of r.display.reference)for(const s of Object.values(x.centers))for(const lang of ['ro','en']){
  assert.equal(s.node[lang].value,s.display[lang].bar);
  if(s.row.center==='rhythm'){assert.equal(s.node[lang].status,'timing');assert.equal(s.node[lang].label,s.display[lang].label);}
 }
 assert(r.display.asDeclaredMechanicalOnly.referenceToControl.some(x=>x.center==='listening'&&x.textChanged));
 assert(r.display.acceptedBySeparateQAReview.referenceToControl.every(x=>x.center!=='listening'||x.deltaPP===0||x.deltaPP===null));
 assert(ratedTrial({omitCounter:true}).memoryDecision.failed.includes('all-previously-supported-counter-cells-preserved-integrally'));
 assert(ratedTrial({omitCounter:true}).memoryDecision.failed.includes('no-loss-of-predeclared-important-decisions'));
 const gap=ratedTrial({technical:true});
 assert.equal(gap.stats.memory.technicalMissing,6);
 assert(gap.memoryDecision.failed.includes('both-arms-mechanically-complete'));
 assert.equal(gap.stats.memory.genericAbstentions<r.stats.memory.genericAbstentions,true);
});
test('Omega is optional and local, preserves trace, supports contrast without emitting a verdict',()=>{
 const demo=demoOmega(),eps=1e-12;
 assert(Math.abs(demo.modes.diagonal[0].score-.5)<eps);
 assert(Math.abs(demo.modes.full[0].score-1)<eps);
 assert(Math.abs(demo.modes.off[0].score-1)<eps);
 for(const m of [...demo.modes.diagonal,...demo.modes.full])assert(Math.abs(m.state.reduce((n,row,i)=>n+row[i],0)-1)<eps);
 assert.equal(demo.contrastExamples.ambiguous.ambiguous,true);assert.equal(demo.contrastExamples.ambiguous.changesVerdict,false);
 const engine=createOmega({mode:'full',lambda:.3}),relation=[1,1,0,0];
 const common={plan:dev,target:scope,center:'listening',verdict:'support'};
 assert.throws(()=>engine.step({...common,signals:[{kind:'observable-treatment',sources:[{id:'m2',role:'b',author:'P1'}]}]},relation),/prefix/);
 assert.throws(()=>engine.step({...common,signals:[{kind:'observable-treatment',sources:[{id:'m0',role:'a',author:'P1'}]}]},relation),/not-current/);
 const abstain=engine.step({...common,verdict:'abstain',signals:[]},relation);
 assert.equal(abstain.updated,false);assert.equal(abstain.score,null);
 assert.throws(()=>engine.step(common,relation),/out-of-order/);
 assert.equal(engine.step({plan:dev,target:dev.targets[2],center:'listening',verdict:'technical-invalid'},relation).score,null);
 assert.throws(()=>contrast({plan:dev,target:scope,actualId:'m0',alternativeIds:['m2'],relation:'r',score:()=>.5}),/alternative/);
});
test('prior ledger is reconciled without external access or release of historical reservations',async()=>{
 const h=await conservativeLedger();
 assert.equal(h.approvedCumulativeCapMicroUSD,3578714);
 assert.equal(h.ledger.conservativeHeldMicroUSD+h.pilotDeltaHeldMicroUSD,h.approvedCumulativeCapMicroUSD);
});
test('real account window loader applies first-three distinct receipts on both simulated accounts',async()=>{
 const windows=await verifyWindows(plan.evaluation);
 assert.equal(windows.length,2);
 for(const w of windows){
  assert.equal(w.fictionalReceiptOrder.length,4);
  assert.deepEqual(w.confirmations.map(x=>x.owner),['P1','P2']);
  assert(w.confirmations.every(x=>x.selected.length===3));
  assert.deepEqual(w.confirmations[0].selected,w.confirmations[1].selected);
 }
 assert.notDeepEqual(windows[0].confirmations[0].selected,windows[1].confirmations[0].selected);
});
