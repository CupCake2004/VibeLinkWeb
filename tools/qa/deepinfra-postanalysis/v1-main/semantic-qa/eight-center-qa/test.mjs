import test from 'node:test';
import assert from 'node:assert/strict';
import {SEMANTIC,CENTERS} from '../../../../../../frontend/analysis/indicators/calculator.mjs';
import {PAIR,QWEN} from './evidence.mjs';
import {historical,inputs,assess,executePair} from './run.mjs';
import {offlineBaseline,comparePairForReview} from './offline.mjs';

const {v,base,previous}=await historical(),prepared=inputs(v),{pair,scope}=prepared;
test('16 complete offline inputs, but exactly two dispatchable bodies differing only by model',()=>{
 assert.equal(prepared.offline.length,16);
 assert.equal(scope.target.author,PAIR.owner);assert.equal(scope.target.key,'V1-HOLDOUT-RO-02:t3');
 const [l,q]=pair.map(r=>JSON.parse(r.bytes));
 assert.deepEqual({...q,model:l.model},l);assert.equal(q.model,QWEN);
 assert.deepEqual(l.response_format.json_schema.schema.properties.observations.required,SEMANTIC);
 assert.equal(q.max_tokens,2304);assert.equal(l.temperature,0);assert.equal(q.top_p,1);
 assert(!JSON.stringify(l.messages).includes('p0'));
 assert(pair.every(x=>x.reserveMicroUSD>0));
});

test('the existing calculator projects all eight centers for both historical arms; structural values do not change',()=>{
 const r=offlineBaseline(v,base,previous);
 assert.equal(r.previousVersusBase.length,32);assert.equal(r.regressions.length>0,true);
 for(const a of [r.reference,r.base,r.previous]){
  assert.equal(a.length,4);
  for(const {owner,centers} of a){
   assert.deepEqual(Object.keys(centers),CENTERS);
   assert.equal(centers.reciprocity.row.value,50);assert.equal(centers.rhythm.row.value,5);
   assert.equal(centers.rhythm.row.samples,owner==='P1'?3:6);assert.equal(centers.rhythm.display.ro.bar,null);
  }
 }
 assert.equal(r.localForPair[0].rhythm.status,'insufficient');
 assert.deepEqual(r.localForPair.map(x=>[x.reciprocity.value,x.diagnosticMedianSeconds,x.rhythm.samples]),[[50,5,1],[50,5,2]]);
 assert(r.previousVersusBase.some(x=>x.center==='clarity'&&x.textChanged));
 assert(r.previousVersusBase.filter(x=>['rhythm','reciprocity'].includes(x.center)).every(x=>!x.textChanged&&x.transition==='unchanged'));
});

const secret='qa-synthetic-only-local-fake-key';
const mock=slot=>({raw:JSON.stringify({model:slot.model,usage:{prompt_tokens:50,completion_tokens:100},choices:[{finish_reason:'stop',message:{
 content:JSON.stringify({observations:Object.fromEntries(SEMANTIC.map(c=>[c,{verdict:'abstain',messageIds:[],
  justification:'Captură de structură pentru test offline.',...(c==='expression'?{abstainReason:'none'}:{})}]))})}}]})});
test('one Llama and one Qwen dispatch at most, model-specific usage accounting, no reattempt after error',async()=>{
 const trace=[],seq=[...pair];
 const r=await executePair(prepared,{secret,dispatch:async q=>trace.push('mark-'+q.id),
  send:async()=>{const q=seq.shift();trace.push('send-'+q.id);return mock(q);},save:async q=>trace.push('save-'+q.id)});
 assert.deepEqual(trace,['mark-llama','send-llama','save-llama','mark-qwen','send-qwen','save-qwen']);
 assert.deepEqual(r.notSent,[]);assert.equal(r.outputs.llama.schemaValid,true);assert.equal(r.outputs.qwen.schemaValid,true);
 assert(r.outputs.qwen.estimatedCostMicroUSD>r.outputs.llama.estimatedCostMicroUSD);
 const traceFailure=[];
 const failed=await executePair(prepared,{secret,dispatch:async q=>traceFailure.push(q.id),
  send:async()=>({raw:null,error:'headers-timeout'}),save:async()=>null});
 assert.deepEqual(traceFailure,['llama']);assert.deepEqual(failed.notSent,['qwen']);
 assert.equal(assess({raw:secret},pair[1],scope,secret).rawEnvelope,null);
});

test('paired worksheet keeps non-votes generic, source resolution separate and flags limited scope',()=>{
 const outputs=Object.fromEntries(pair.map(slot=>[slot.id,assess(mock(slot),slot,scope,secret)]));
 const result=comparePairForReview(v,base,outputs);
 assert.equal(result.rows.length,6);assert.equal(result.context.length,4);
 const x=result.rows.find(e=>e.center==='expression');
 assert.equal(x.byModel.qwen.shadowAbstainReason,null);assert.equal(x.byModel.qwen.review.evidenceSufficient,null);
 assert(result.sensitivity.qwen.every(r=>r.owner==='P2'&&r.window===1));
 assert.equal(comparePairForReview(v,base,{llama:outputs.llama}).sensitivity.qwen,null);
});
