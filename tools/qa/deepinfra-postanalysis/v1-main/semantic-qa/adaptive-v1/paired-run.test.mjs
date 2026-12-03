import assert from 'node:assert/strict';
import test from 'node:test';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {budgetFor} from '../correction-memory/extension/guided-batch.mjs';
import {pairedInputs,previousLedger,assessPair,runWaves} from './run-pair.mjs';

const p=await pairedInputs(),invalidKey='test-secret-not-a-real-credential';
const allAbstain=()=>Object.fromEntries(SEMANTIC.map(c=>[c,{verdict:'abstain',messageIds:[],justification:'Nu se vede dovada în pasaj.',
 ...(c==='expression'?{abstainReason:'none'}:{})}]));
const envelope=(q,observations,finish_reason='stop')=>({raw:JSON.stringify({model:q.slot.model,
 choices:[{finish_reason,message:{content:JSON.stringify({observations})}}],usage:{prompt_tokens:1500,completion_tokens:500}}),error:null,httpStatus:200});

test('exact paired wires, 16 per arm; archived consumption is reserved and proposed cap is deterministic',async()=>{
 assert.equal(p.parts.length,32);assert.equal(p.evaluation.length,8);assert.equal(p.structures.length,8);
 assert.equal(p.parts.filter(x=>x.slot.arm==='essential').length,16);assert.equal(p.parts.filter(x=>x.slot.lessonIds.length).length,8);
 const h=await previousLedger(),b=budgetFor(p.parts,h);
 assert.equal(b.priorCombinedHeldMicroUSD,3930958);assert.equal(b.reserveMicroUSD,102499);assert.equal(b.cumulativeCapMicroUSD,4033457);
});

test('the actual QA dispatcher decodes m0+m3 correctly while still rejecting A0 without B',()=>{
 const q=p.parts.find(x=>x.target.key==='ADAPT-PAIR-RO-1:t3'),yes=allAbstain();assert.deepEqual(q.target.A,['m2']);
 yes.listening={verdict:'counter',messageIds:['m0','m3'],justification:'m0 cere sigiliul verificat înainte; m3 deschide înainte.'};
 yes.expression={verdict:'abstain',messageIds:[],justification:'A₀ fără locator.',abstainReason:A0};
 const r=assessPair(envelope(q,yes),q,invalidKey);
 assert.equal(r.complete,true);assert.equal(r.jsonSchemaValid,true);assert.equal(r.stop,null);
 assert.equal(r.cells.find(c=>c.center==='listening').status,'mechanically-valid');
 assert.equal(r.cells.find(c=>c.center==='expression').reason,'missing-target-evidence');
 const missing=allAbstain();delete missing.expression;
 assert.equal(assessPair(envelope(q,missing),q,invalidKey).jsonSchemaValid,false);
});

test('estimated usage survives known failed HTTP/endings; missing cost stays null; credentials never persist',()=>{
 const q=p.parts[0];
 const a=assessPair({raw:JSON.stringify({usage:{estimated_cost:0.00042}}),error:'provider-http-402'},q,invalidKey);
 assert.equal(a.complete,false);assert.equal(a.estimatedCostMicroUSD,420);assert.equal(a.stop,'provider-http-402');
 const trim=assessPair(envelope(q,allAbstain(),'length'),q,invalidKey);
 assert.equal(trim.complete,false);assert(trim.estimatedCostMicroUSD>0);assert.equal(trim.status,undefined);
 assert.equal(assessPair({raw:null,error:'headers-timeout'},q,invalidKey).estimatedCostMicroUSD,null);
 assert.equal(assessPair({raw:JSON.stringify({echo:invalidKey})},q,invalidKey).rawEnvelope,null);
});

test('both markers precede dispatch; failure seals both in-flight attempts without retry or a new pair',async()=>{
 const parts=p.parts.slice(0,4),steps=[];
 const out=await runWaves({parts,limits:p.limits,secret:invalidKey,load:async s=>parts.find(q=>q.slot.key===s.key).bytes,
  dispatch:async s=>{steps.push('mark:'+s.key);},send:async()=>{steps.push('send');return {raw:null,error:'headers-timeout'};},
  save:async s=>({file:s.key})});
 assert(steps[0].startsWith('mark:')&&steps[1].startsWith('mark:'));assert.equal(steps.filter(x=>x==='send').length,2);
 assert.equal(out.marked.length,2);assert.equal(out.attempted.length,2);assert.equal(out.receipts.length,2);assert.equal(out.notSent.length,2);
 assert.equal(out.stop,'headers-timeout');
});

test('hash drift and exhaustion after durable markers send no request',async()=>{
 const parts=p.parts.slice(0,2);let clock=0,calls=0;
 const kit={parts,limits:p.limits,secret:invalidKey,clock:()=>clock,send:async()=>{calls++;},save:async()=>{},dispatch:async()=>{clock=p.limits.runMs-1;}};
 const drift=await runWaves({...kit,load:async()=>Buffer.from('wrong')});
 assert.equal(drift.stop,'request-integrity-error');assert.equal(drift.marked.length,0);
 const time=await runWaves({...kit,load:async s=>parts.find(q=>q.slot.key===s.key).bytes});
 assert.equal(time.stop,'batch-time-guard-after-marker-no-send');assert.equal(time.marked.length,2);assert.equal(time.attempted.length,0);
 assert.equal(time.notSent.length,2);assert.equal(calls,0);
});
