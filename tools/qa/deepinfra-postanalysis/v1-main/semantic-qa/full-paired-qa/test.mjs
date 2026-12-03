import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {SEMANTIC,A0} from '../../../../../../frontend/analysis/indicators/calculator.mjs';
import {LIMITS,ROOT,digest} from '../plan.mjs';
import {QWEN,CHANGE_NOTES,improveArchivedSystem} from './prompt.mjs';
import {build,execute} from './run.mjs';
import {pairComparison} from './evaluation.mjs';

const plan=await build(),archive=join(ROOT,'output/private-evaluation/2026-11-20-analysis-v1-evidence-questions-qa-1');
const secret='dev-local-only-placeholder-key';

test('every pair starts from the exact archived body; system only for Llama and model only between new arms',async()=>{
 assert.equal(plan.parts.length,32);
 for(let i=0;i<32;i+=2){
  const [l,q]=plan.parts.slice(i,i+2),oldBytes=await readFile(join(archive,`request-${l.slot.target}.json`));
  const old=JSON.parse(oldBytes),lb=JSON.parse(l.bytes),qb=JSON.parse(q.bytes);
  assert.equal(l.slot.priorBodySha256,digest(oldBytes));
  assert.deepEqual({...lb,messages:old.messages},old);assert.equal(lb.messages[1].content,old.messages[1].content);
  assert.equal(lb.messages[0].content,plan.system);assert.equal(qb.model,QWEN);assert.deepEqual({...qb,model:lb.model},lb);
  assert.equal(l.slot.outputMaximum,2304);assert.deepEqual(l.scope.target.eligibleIds,l.slot.binding.eligibleIds);
  assert.deepEqual(lb.response_format.json_schema.schema.properties.observations.required,SEMANTIC);
  assert.equal(q.slot.target,l.slot.target);
 }
});

test('only five normative lines change; rationale and predictions never enter the model messages',async()=>{
 const old=JSON.parse(await readFile(join(archive,`request-${plan.parts[0].slot.target}.json`))).messages[0].content;
 const before=old.split('\n'),after=plan.system.split('\n');
 assert.equal(before.length,after.length);
 assert.deepEqual(before.filter((l,i)=>l!==after[i]).map(l=>l.split(' — ')[0]).map(l=>l.startsWith('Pentru support și counter,')?'Regulă comună':l),
  ['Claritate','Ascultare','Exprimare','Clarificare','Regulă comună']);
 assert(plan.system.includes(A0));
 for(const row of plan.v.evaluation.cells){assert(!plan.system.includes(row.justification));assert(!plan.system.includes(row.roomId));}
 for(const note of CHANGE_NOTES)for(const id of note.examples)assert(!plan.system.includes(id));
 assert.throws(()=>improveArchivedSystem('missing archived form'),/archived-system/);
});

const mock=bytes=>({raw:JSON.stringify({model:JSON.parse(bytes).model,usage:{prompt_tokens:120,completion_tokens:150},choices:[{finish_reason:'stop',message:{
 content:JSON.stringify({observations:Object.fromEntries(SEMANTIC.map(c=>[c,{verdict:'abstain',messageIds:[],
  justification:'Răspuns simulat pentru test de programare.',...(c==='expression'?{abstainReason:'none'}:{})}]))})}}]})});
test('32 dispatches, two truly parallel per target, receipts durable in order',async()=>{
 let live=0,max=0,delivered=0;const marks=[],trace=[];
 const r=await execute(plan,{secret,dispatch:async s=>{marks.push([s.id,s.target]);},send:async b=>{
  assert.equal(marks.length%2,0);max=Math.max(max,++live);await new Promise(setImmediate);live--;return mock(b);
 },save:async(s,r)=>{assert.equal(r.schemaValid,true);delivered++;trace.push(s.id+':'+s.target);return s.id;}});
 assert.equal(max,2);assert.equal(delivered,32);assert.equal(r.attempted.length,32);assert.equal(r.notSent.length,0);
 assert.deepEqual(marks,plan.parts.map(x=>[x.slot.id,x.slot.target]));assert.equal(new Set(trace).size,32);
});

test('a transport stop retains its peer and prevents a new pair; no retry; late markers are not sends',async()=>{
 let n=0;const saved=[];
 const r=await execute(plan,{secret,dispatch:async()=>{},send:async b=>{
  n++;return JSON.parse(b).model===QWEN?{raw:null,error:'headers-timeout'}:mock(b);
 },save:async(s,v)=>{saved.push([s.id,v.complete]);return s.id;}});
 assert.equal(n,2);assert.equal(r.stop,'headers-timeout');assert.equal(r.notSent.length,30);
 assert.deepEqual(saved.sort(),[['llama',true],['qwen',false]]);
 let time=0;
 const late=await execute(plan,{secret,clock:()=>time,dispatch:async()=>{time=LIMITS.runMs;},
  send:async()=>assert.fail('late send'),save:async()=>null});
 assert.equal(late.attempted.length,0);assert.equal(late.notSent.length,32);assert.equal(late.stop,'not-sent-after-markers');
});

test('report separates one semantic regression, lost coverage, dispute and display changes without changing the historical arm',()=>{
 const base=plan.previous,next=structuredClone(base);
 const t=next.rows.find(x=>x.id==='V1-HOLDOUT-RO-02:t3:continuity');
 assert.equal(t.fullCorrect,true);t.verdictCorrect=false;t.fullCorrect=false;t.declared='support';t.unsupportedVote=true;
 const unavailable=next.rows.find(x=>x.id==='V1-HOLDOUT-EN-02:t1:clarity');
 unavailable.status='technical-missing';unavailable.verdictCorrect=null;unavailable.fullCorrect=null;
 const r=pairComparison(plan.v,base,next);
 assert.equal(r.decisive.length,95);assert.equal(r.disputes.length,1);
 assert(r.byCenterLanguage.ro.continuity.regressions.some(x=>x.id===t.id));
 assert.deepEqual(r.byCenterLanguage.en.clarity.coverageLost,[unavailable.id]);
 assert(!r.byCenterLanguage.en.clarity.regressions.some(x=>x.id===unavailable.id));
 assert(r.displayDifference.some(x=>x.center==='continuity'&&x.window===1&&x.owner==='P2'&&x.textChanged));
 assert(r.displayDifference.filter(x=>x.center==='rhythm'||x.center==='reciprocity').every(x=>!x.textChanged));
});
