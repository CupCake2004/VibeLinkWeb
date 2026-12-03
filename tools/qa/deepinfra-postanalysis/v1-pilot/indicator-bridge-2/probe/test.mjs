import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {assertOwnerApproval,verifyCloudState} from '../../indicator-bridge-1/probe-1/run.mjs';
import {OUT,verify,digest,LIMITS,assertLocalInventory} from './plan.mjs';
import {assessTransport,executeSerial} from './run.mjs';

const v=await verify(),{manifest:m}=v,evaluation=JSON.parse(v.evaluationBytes);
const secret='test-secret-not-a-real-api-key';
function envelope(i,text){
  return {model:m.model,choices:[{finish_reason:'stop',message:{content:typeof text==='string'?text:JSON.stringify(text)}}],
    usage:{prompt_tokens:1234,completion_tokens:222,estimated_cost:0.0002}};
}
function body(i){
  const observation={...evaluation.rows[i].expectation.typed};
  return {analysis:'Ascultare: Text-martor mecanic; nu reprezintă predicție sau relectură.',observations:{listening:observation}};
}
function harness(){
  const events=[];let at=0;
  const options={secret,clock:()=>at,load:async slot=>{events.push('load:'+slot.id);return readFile(join(OUT,slot.file));},
    dispatch:async slot=>{events.push('dispatch:'+slot.id);},send:async bytes=>{
      const i=m.requests.findIndex(s=>s.sha256===digest(bytes));assert(i>=0);events.push('send:'+m.requests[i].id);
      return {raw:JSON.stringify(envelope(i,body(i)))};
    },save:async(slot,r)=>{events.push('save:'+slot.id);assert.equal(r.requestSha256,slot.sha256);}};
  return {events,options,advance:ms=>{at+=ms;}};
}

test('freeze exactly three original prefixes and body hashes; expectations are kept outside the requests',()=>{
  assert.deepEqual(m.order,['t11','t5','t9']);assert.equal(m.maxCalls,3);assert.equal(m.participant,'P2');assert.equal(m.fixture,'NEW-RO-02');
  assert.equal(m.concurrency,1);assert.equal(m.retries,0);assert.equal(m.fallback,false);assert.equal(m.approved,false);
  assert.equal(m.contract,'qa-listening-selection-2');assert.equal(m.parser,'full-eight-section-parser-3');
  assert.equal(evaluation.historicalProbe1FullPasses,'0/3; unchanged');
  for(const [i,s] of m.requests.entries()){
    const {q,bytes}=v.prepared[i],serialized=bytes.toString(),input=JSON.parse(bytes);
    assert.deepEqual(input,q.body);assert.equal(digest(bytes),s.sha256);assert.equal(s.bodyBytes,bytes.length);
    assert.deepEqual(s.binding.eligibleIds,q.target.eligibleIds);assert.deepEqual(s.binding.B,[s.binding.eligibleIds.at(-1)]);
    for(const k of Object.keys(m.settings))assert.equal(input[k],m.settings[k]);
    for(const forbidden of ['Text-martor mecanic','historicalProbe1FullPasses','fullCasePass','0/3; unchanged',evaluation.rows[i].expectation.prose]){
      assert(!serialized.includes(forbidden));
    }
    assert(!Object.hasOwn(input,'references'));assert(!Object.hasOwn(input,'expectation'));
    assert.equal(s.inputGuard,s.bodyBytes+4096);assert(s.inputGuard<=LIMITS.maxInputGuard);
    assert.equal(s.reserveMicroUSD,Math.ceil(1.25*(s.inputGuard*.10+s.outputMaximum*.32)));
  }
});

test('budget carries forward the complete previous reserve and pilot delta, with approval and read-only refresh guards',async()=>{
  const b=m.budget;
  assert.equal(b.localHeldMicroUSD,3340748);assert.equal(b.pilotDeltaHeldMicroUSD,56338);
  assert.equal(b.priorCombinedHeldMicroUSD,3397086);assert.equal(b.previouslyApprovedCapMicroUSD,3397086);
  assert.equal(b.reserveMicroUSD,m.requests.reduce((n,s)=>n+s.reserveMicroUSD,0));
  assert.equal(b.cumulativeCapMicroUSD,b.priorCombinedHeldMicroUSD+b.reserveMicroUSD);assert.equal(b.additionMicroUSD,b.reserveMicroUSD);
  assert.equal(b.historicalReservesReleased,false);assert.equal(m.cloud.verifiedDuringPreparation,false);
  const cloud=m.cloud.snapshot;
  assert.throws(()=>verifyCloudState(cloud,{...cloud,heldMicroUSD:cloud.heldMicroUSD+1}));
  assert.throws(()=>verifyCloudState(cloud,{...cloud,pilotLeaseExpired:false}));
  verifyCloudState(cloud,{...cloud});
  assert.throws(()=>assertOwnerApproval(v.manifestSha256,'0',v.manifestSha256,b.cumulativeCapMicroUSD));
  assert.throws(()=>assertOwnerApproval(v.manifestSha256,String(b.cumulativeCapMicroUSD),'0'.repeat(64),b.cumulativeCapMicroUSD));
  try{await readFile(join(OUT,'attempt.json'));}catch(e){
    if(e.code!=='ENOENT')throw e;
    await assertLocalInventory(m.frozenLedger);
  }
});

test('adapter transport controls give one QA vote for t11 only; t5 and t9 states differ',()=>{
  const rows=v.prepared.map(({q},i)=>assessTransport({raw:JSON.stringify(envelope(i,body(i)))},m.requests[i],q,secret));
  assert(rows.every(r=>r.complete&&r.exactJsonSchemaValid&&r.semanticReview==='not-measured'));
  assert.deepEqual(rows.map(r=>r.adapter.state),['support','inconclusive','abstain']);
  assert.deepEqual(rows.map(r=>r.adapter.countableVote),['support',null,null]);
  assert.equal(rows[1].adapter.reason,'relation-outside-selection-rule');
  assert.deepEqual(Object.values(rows[0].adapter.evidence).map(e=>e.range.end),[89,55,43]);
});

test('synthetic completed invalid response is saved and does not cause rerun or stop the other two',async()=>{
  const h=harness(),send=h.options.send;
  let n=0;h.options.send=async(...args)=>++n===1?(await send(...args),{raw:JSON.stringify(envelope(0,'broken JSON'))}):send(...args);
  const r=await executeSerial(v,h.options);
  assert.equal(r.complete,3);assert.equal(r.exactSchemaValid,2);assert.equal(r.rows[0].adapter.state,'technical-unavailable');
  assert.equal(r.rows[0].costMicroUSD,200);assert.equal(r.stop,null);assert.deepEqual(r.notSent,[]);
  assert.deepEqual(h.events,m.order.flatMap(id=>['load','dispatch','send','save'].map(a=>a+':'+id)));
});

test('a changed request body never reaches marker or transport',async()=>{
  const h=harness();h.options.load=async()=>Buffer.from('{}');
  await assert.rejects(()=>executeSerial(v,h.options),/request-bytes-changed-before-dispatch/);
  assert.deepEqual(h.events,[]);
});

test('deadline after durable dispatch marker stores not-sent; no provider call is made',async()=>{
  const h=harness(),dispatch=h.options.dispatch;
  h.options.dispatch=async slot=>{await dispatch(slot);h.advance(LIMITS.runMs-LIMITS.requestMs-LIMITS.saveReserveMs+1);};
  const r=await executeSerial(v,h.options);
  assert.equal(r.stop,'batch-time-budget-after-marker');assert.equal(r.attempted,0);assert.deepEqual(r.notSent,m.order);
  assert.deepEqual(h.events,['load:t11','dispatch:t11','save:t11']);
});

for(const [name,transport,stop,cost] of [
  ['auth',{error:'provider-http-401',raw:'{"error":"Unauthorized"}'},'provider-http-401',null],
  ['schema rejected',{error:'provider-http-400',raw:'{"error":"Invalid schema"}'},'provider-http-400',null],
  ['timeout',{error:'headers-timeout',raw:null},'headers-timeout',null],
  ['usage unknown',{raw:JSON.stringify({...envelope(0,body(0)),usage:undefined})},'unknown-usage',null],
  ['over reserve',{raw:JSON.stringify({...envelope(0,body(0)),usage:{prompt_tokens:1234,completion_tokens:9999}})},'usage-outside-reservation',3324],
])test(`technical stop (${name}) leaves later calls unsent and keeps metering`,async()=>{
  const h=harness();h.options.send=async()=>transport;
  const r=await executeSerial(v,h.options);
  assert.equal(r.stop,stop);assert.equal(r.attempted,1);assert.deepEqual(r.notSent,['t5','t9']);
  assert.equal(r.rows[0].costMicroUSD,cost);assert.deepEqual(r.unknownCost,cost===null?['t11']:[]);
});
