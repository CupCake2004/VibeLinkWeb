import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {verifyFrozen,requestCost,OUT,LIMITS,CASES} from './plan.mjs';
import {assessTransport,assertOwnerApproval,executeSerial,matchesFrozenSchema,verifyCloudState} from './run.mjs';
import {RELATION} from '../contract.mjs';

const v=await verifyFrozen();
const secret='qa-unit-test-key-never-used-on-network';
const review=JSON.parse(await readFile(join(OUT,'evaluation.json'),'utf8'));
const prosa='Claritate: Exemplu-martor. Continuitate: Exemplu-martor. Ascultare: Exemplu-martor. Exprimare: Exemplu-martor. Clarificare: Exemplu-martor. Reflecție: Exemplu-martor.';
const pos=(q,id)=>{const m=q.target.prefix.find(m=>m.id===id);return {messageId:id,partId:m.parts[0].id,start:0,end:m.parts[0].text.length};};
function support(q){return {analysis:prosa,observations:{listening:{decision:'support',relation:RELATION,
  a:pos(q,q.target.A[0]),b:pos(q,q.target.B[0]),context:q.target.id==='t11'?pos(q,'m9'):null,reason:null}}};}
const abstain={analysis:prosa,observations:{listening:{decision:'abstain',relation:null,a:null,b:null,context:null,reason:'Faptul despre program nu arată folosirea informației din A.'}}};
function transport(q,value,{finish='stop',usage={prompt_tokens:1500,completion_tokens:500},model=q.body.model,http=200}={}){
  return {error:http===200?null:'provider-http-'+http,httpStatus:http,raw:JSON.stringify({id:'qa-local-test',model,usage,
    choices:[{finish_reason:finish,message:{content:typeof value==='string'?value:JSON.stringify(value)}}]})};
}

test('order, reference scopes, counts, source bytes and cap were fixed pre-run',()=>{
  assert.deepEqual(v.manifest.order,['t11','t5','t9']);
  assert.deepEqual(v.manifest.requests.map(s=>s.binding.eligibleIds.length),[12,6,10]);
  assert.deepEqual(review.rows.map(r=>r.priorFixedReference.label),['support','support','abstain']);
  assert.equal(review.rows.flatMap(r=>r.reviewer.otherCenters).length,15);
  assert.equal(v.manifest.budget.reserveMicroUSD,7987);assert.equal(v.manifest.budget.additionMicroUSD,516);
  assert.equal(v.manifest.budget.cumulativeCapMicroUSD,3397086);
  assert.deepEqual(v.manifest.requests.map(s=>requestCost(s.bodyBytes).reserveMicroUSD),[2702,2612,2673]);
  for(const [i,{q,bytes}] of v.prepared.entries()){
    const user=q.body.messages[1].content,id=CASES[i].id;
    assert.equal(q.binding.target,'NEW-RO-02:'+id);assert.equal(q.body.max_tokens,2304);
    assert(!bytes.toString().includes(CASES[i].rationale));assert(!bytes.toString().includes('requiredEvidence'));
    assert(!bytes.toString().includes('priorFixedReference'));
    const end=q.target.eligibleIds.at(-1);assert(user.includes('Contribuția B: '+end));
    if(id!=='t11')assert(!user.includes('[m11 |'));
    if(id==='t5')assert(!user.includes('[m6 |'));
  }
});

test('exact schema / local branch / evidence binding are recorded as separate results',()=>{
  const q=v.prepared[0].q,s=v.manifest.requests[0],good=support(q);
  const a=assessTransport(transport(q,good),s,q,secret);
  assert(a.exactJsonSchemaValid);assert(a.locators.a.roleCorrect&&a.locators.b.roleCorrect&&a.locators.context.roleCorrect);
  assert.equal(a.adapter.state,'support');assert.equal(a.semanticReview,'not-measured');
  const misplaced=support(q);misplaced.observations.listening.b=pos(q,'m7');
  const b=assessTransport(transport(q,misplaced),s,q,secret);
  assert(b.exactJsonSchemaValid&&!b.locators.b.roleCorrect);assert.equal(b.adapter.state,'inconclusive');
  const malformed=support(q);malformed.observations.listening.b={...malformed.observations.listening.b,unknown:1};
  assert.equal(assessTransport(transport(q,malformed),s,q,secret).exactJsonSchemaValid,false);
  const shapeOnly=support(q);shapeOnly.observations.listening.a=null;
  assert(matchesFrozenSchema(q.body.response_format.json_schema.schema,shapeOnly));
  assert.equal(assessTransport(transport(q,shapeOnly),s,q,secret).adapter.state,'technical-unavailable');
});

test('t5 proof of response to restriction is not treated as selection by this adapter',()=>{
  const q=v.prepared[1].q,s=v.manifest.requests[1],r=assessTransport(transport(q,support(q)),s,q,secret);
  assert.equal(r.exactJsonSchemaValid,true);assert.equal(r.locators.a.author,'P1');assert.equal(r.locators.b.author,'P2');
  assert.equal(r.adapter.state,'inconclusive');assert.equal(r.adapter.reason,'a-does-not-propose-supported-choice');
  assert.equal(r.semanticReview,'not-measured');
});

function replay(custom={}){
  const called=[],stored=[],events=[];
  const promise=executeSerial(v,{secret,clock:()=>0,load:s=>Promise.resolve(v.prepared.find(p=>p.q.target.id===s.id).bytes),
    dispatch:async s=>events.push('dispatch:'+s.id),save:async(s,r)=>{stored.push(r);events.push('save:'+s.id);},
    send:async bytes=>{
      const p=v.prepared.find(p=>p.bytes.equals(bytes));assert(p);const q=p.q,id=q.target.id;
      called.push(id);events.push('send:'+id);
      return custom[id]?.(q)??transport(q,id==='t9'?abstain:support(q));
    }});
  return {promise,called,stored,events};
}

test('mock transport sends three exact frozen requests serially even after an invalid completed payload',async()=>{
  const r=replay({t11:q=>transport(q,'{')});const s=await r.promise;
  assert.deepEqual(r.called,['t11','t5','t9']);assert.equal(s.complete,3);assert.equal(s.exactSchemaValid,2);
  assert(s.knownCostMicroUSD>0&&s.stop===null);assert.equal(r.stored[0].adapter.state,'technical-unavailable');
  assert.deepEqual(r.events,['t11','t5','t9'].flatMap(id=>['dispatch','send','save'].map(a=>a+':'+id)));
});
for(const [reason,reply] of [
  ['provider-http-400',q=>transport(q,'rejected',{http:400,usage:null})],
  ['incomplete-or-nontext-provider-response',q=>transport(q,'cut',{finish:'length'})],
  ['unknown-usage',q=>transport(q,support(q),{usage:null})],
  ['usage-outside-reservation',q=>transport(q,support(q),{usage:{prompt_tokens:LIMITS.maxInputGuard+1,completion_tokens:500}})],
  ['provider-model-mismatch',q=>transport(q,support(q),{model:'another-model'})],
  ['headers-timeout',()=>({error:'headers-timeout',raw:null})],
]) test('stop once with no retry for '+reason,async()=>{
  const r=replay({t11:reply});const s=await r.promise;
  assert.deepEqual(r.called,['t11']);assert.deepEqual(s.notSent,['t5','t9']);assert.equal(s.stop,reason);
  assert.equal(r.stored.length,1);
});

test('wrong body bytes never reach either the dispatch marker or the transport',async()=>{
  let calls=0;await assert.rejects(executeSerial(v,{secret,clock:()=>0,load:async()=>Buffer.from('tampered'),
    dispatch:async()=>calls++,save:async()=>calls++,send:async()=>calls++}),/request-bytes-changed/);assert.equal(calls,0);
});

test('explicit hash and cap required; fresh budget and expired lease must match',()=>{
  const cap=v.manifest.budget.cumulativeCapMicroUSD,sha=v.manifestSha256;
  assert.doesNotThrow(()=>assertOwnerApproval(sha,String(cap),sha,cap));
  assert.throws(()=>assertOwnerApproval(sha,String(cap-1),sha,cap),/cap-approval/);
  assert.throws(()=>assertOwnerApproval(sha,String(cap),'a'.repeat(64),cap),/manifest-approval/);
  const cloud=v.manifest.cloudPreflight.snapshot;
  assert.doesNotThrow(()=>verifyCloudState(cloud,cloud));
  for(const key of ['heldMicroUSD','capMicroUSD','controlExpiryMs','controlEnabled','pilotLeaseExpired'])
    assert.throws(()=>verifyCloudState(cloud,{...cloud,[key]:null}));
});
