import assert from 'node:assert/strict';
import test from 'node:test';
import {compile} from './run-attributed-facts-pair.mjs';
import {classifyRelaunchReceipt,runRelaunchWaves} from './run-attributed-facts-relaunch.mjs';
import {QWEN} from '../../../../../../functions/postanalysis-adaptive/workflow.mjs';
import {factResponse} from './attributed-facts-cases.mjs';

const frozen=compile(), envelope=(content,reason='stop',extra={})=>({raw:JSON.stringify({
 model:QWEN,choices:[{finish_reason:reason,message:{content}}],usage:{prompt_tokens:1200,completion_tokens:900},...extra
}),httpStatus:200,error:null});
const overload={raw:JSON.stringify({error:{type:'invalid_request_error',code:'engine_overloaded',message:'Model busy, retry later'}}),
 httpStatus:429,error:'provider-http-429'};
async function simulate(input,saveHook=null){
 const {slots}=await frozen,calls=[],marked=[],saved=[];
 const r=await runRelaunchWaves({slots,prepareWire:q=>q.bytes,mark:s=>marked.push(s.key),clock:()=>100,
  send:async(b)=>{assert(marked.length%2===0&&marked.length>calls.length);const q=slots.find(x=>x.bytes.equals(b));calls.push(q.slot.key);
   if(calls.length>2)assert.equal(saved.slice(0,2).filter(v=>v.inferenceReturned).length,2);
   return input(calls.length);},
  save:async(s,v)=>{if(saveHook)await saveHook(s,v);saved.push(v);return {file:s.key};}});
 return {r,calls,marked,saved};
}
test('two real generations unlock the remaining 14 slots even with invalid or length-truncated content',async()=>{
 const replies=[envelope('not json'),envelope('{"version":','length')];
 const {r,calls,marked,saved}=await simulate(n=>replies[n-1]??envelope('also not json'));
 assert.equal(r.firstPair.state,'passed');assert.equal(r.stop,null);assert.equal(r.notSent.length,0);
 assert.equal(calls.length,16);assert.equal(new Set(calls).size,16);assert.equal(marked.length,16);
 assert.equal(saved[0].schemaValid,false);assert.equal(saved[1].schemaValid,false);assert(saved[1].generationTruncated);
 assert.equal(saved[1].rawEnvelope,replies[1].raw);
});
test('overload in the gate stops, preserves the sibling response, and leaves 14 unsent',async()=>{
 const {r,calls,saved}=await simulate(n=>n===1?envelope('not json'):overload);
 assert.equal(r.stop,'engine_overloaded');assert.equal(r.firstPair.state,'not-passed');
 assert.equal(calls.length,2);assert.equal(r.notSent.length,14);assert.equal(saved.length,2);
 assert.equal(saved.filter(v=>v.inferenceReturned).length,1);
 assert.equal(saved.find(v=>v.stop==='engine_overloaded').usage,null);
});
test('a later overload stops later waves, not the sibling already sent',async()=>{
 const {r,calls}=await simulate(n=>n===3?overload:envelope(factResponse({})));
 assert.equal(r.firstPair.state,'passed');assert.equal(r.stop,'engine_overloaded');
 assert.equal(calls.length,4);assert.equal(r.receipts.length,4);assert.equal(r.notSent.length,12);
});
test('the gate requires bounded usage, exact model and two durable receipts',async()=>{
 const {slots}=await frozen;
 assert.equal(classifyRelaunchReceipt(slots[0],envelope('x','length',{usage:null})).inferenceReturned,false);
 assert.equal(classifyRelaunchReceipt(slots[0],envelope('x','length',{model:'different'})).inferenceReturned,false);
 const {r,calls}=await simulate(()=>envelope('broken'),s=>{if(s.arm==='facts')throw Error('disk failure');});
 assert.equal(r.stop,'receipt-write-uncertain');assert.equal(r.firstPair.state,'not-passed');assert.equal(calls.length,2);
});
