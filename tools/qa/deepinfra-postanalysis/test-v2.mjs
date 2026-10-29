import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import provider from '../../../functions/conversation.postanalysis.deepinfra.js';
import {CENTERS,DECISIONS,PROMPT,schemaFor,validateV2} from './contract-v2.mjs';
import {buildPreparation,budgetFrom,requestBody,dispatch,errorPolicy,executeSerial} from './batch-v2.mjs';
import {makeReport} from './report-v2.mjs';
const payload={targets:[{id:'b',A:['a'],B:['b'],available_ids:['a','b']}],messages:[{id:'a',author:'P1',text:'Ce preferi?'},{id:'b',author:'P2',text:'Prefer albastru.'}]};
const fixture={id:'demo',qaOnly:true,sourceKind:'existing-AI-fictional-fragment',payload};
const output=()=>({targets:[{id:'b',centers:Object.fromEntries(CENTERS.map(c=>[c,{decision:'abstain_insufficient_evidence',reflection:'Explicație mecanică de test, nu gold.',evidence:[],missing:'Comportamentul nu este fixat în acest test.'}]))}]});
const response=text=>({status:'complete',text,costUSD:.0001,usageWithinGuard:true,timing:{headersMs:10,completeMs:12}});
test('six wire encodings are only three labels; expression remains binary',()=>{
 assert.deepEqual([...new Set(Object.values(DECISIONS).map(d=>d[0]))].sort(),['abstain','counter','support']);
 const centers=schemaFor(payload).properties.targets.items.properties.centers.properties;
 assert(!centers.expression.properties.decision.enum.includes('counter_observed'));
 assert.deepEqual(centers.clarity.properties.evidence.items.properties.id.enum,['a','b']);
 assert(!JSON.stringify(centers).includes('"if"'));assert(!JSON.stringify(centers).includes('"anyOf"'));
 assert(PROMPT.includes('Judge the six centers independently'));
});
test('lossless decoding; a valid abstention never invents evidence',()=>{
 const raw=output(),checked=validateV2(JSON.stringify(raw),payload);
 assert(checked.valid);assert.deepEqual(checked.value,raw);
 for(const c of CENTERS){assert.equal(checked.centers[c].value.label,'abstain');assert.equal(checked.centers[c].value.reason,'insufficient_evidence');assert.deepEqual(checked.centers[c].value.evidence,[]);}
});
test('one invalid center leaves the other five visible; whole window fails',()=>{
 const raw=output();raw.targets[0].centers.expression.decision='counter_observed';
 const checked=validateV2(JSON.stringify(raw),payload);
 assert(!checked.valid);assert(!checked.centers.expression.valid);assert.equal(Object.values(checked.centers).filter(c=>c.valid).length,5);
});
test('missing A, wrong quotes/IDs and placeholders remain invalid, not repaired',()=>{
 const raw=output(),c=raw.targets[0].centers.clarity;
 Object.assign(c,{decision:'support_observed',missing:'',evidence:[{id:'b',quote:'Prefer albastru.'}]});
 let checked=validateV2(JSON.stringify(raw),payload);assert(checked.centers.clarity.errors.includes('clarity:missing-relational-evidence'));
 c.evidence.push({id:'a',quote:'Ce preferi?'});assert(validateV2(JSON.stringify(raw),payload).valid);
 c.evidence[1].quote='Ce alegi?';assert(!validateV2(JSON.stringify(raw),payload).centers.clarity.valid);
 c.evidence[1]={id:'future',quote:'Ce preferi?'};assert(!validateV2(JSON.stringify(raw),payload).centers.clarity.valid);
 c.reflection='TODO';assert(!validateV2(JSON.stringify(raw),payload).centers.clarity.valid);
});
test('malformed output cannot crash the serial evaluator or become correct abstention',()=>{
 for(const raw of ['null','[]','{}','{"targets":[null]}','{"targets":"x"}','not json']){
  const r=validateV2(raw,payload);assert(!r.valid);assert.equal(Object.values(r.centers).filter(c=>c.valid).length,0);
 }
 const raw=output();raw.targets[0].centers.clarity.evidence={};assert(!validateV2(JSON.stringify(raw),payload).valid);
 raw.targets[0].centers.clarity.decision='support_generic_reply';assert(!validateV2(JSON.stringify(raw),payload).valid);
});
test('root errors are distinct from independent center validity',()=>{
 const raw=output();raw.extra='not allowed';const r=validateV2(JSON.stringify(raw),payload);
 assert(!r.valid);assert(r.rootErrors.includes('root-shape'));assert.equal(Object.values(r.centers).filter(c=>c.valid).length,6);
});
test('old raw result is preserved and is not silently recoded as v2',async()=>{
 const old=JSON.parse(await readFile('output/private-evaluation/2026-10-28-deepinfra-postanalysis-1/result-SAC23-043da482f90b94caf591.json','utf8'));
 const p=JSON.parse(await readFile('output/private-evaluation/2026-10-28-deepinfra-postanalysis-1/fixtures.json','utf8')).find(f=>f.id===old.id).payload;
 assert(!old.validation.valid);assert.equal(Object.values(validateV2(old.provider.text,p).centers).filter(c=>c.valid).length,0);
});
test('same 34 inputs/references and generation settings; actual request contains no gold',async()=>{
 const p=await buildPreparation();assert.equal(p.fixtures.length,34);assert.equal(p.references.length,34);
 assert.equal(p.plan.configuration.temperature,0);assert.equal(p.plan.configuration.max_tokens,4096);
 for(const f of p.fixtures){const body=requestBody(f,PROMPT,p.schemas[f.id]);
  assert.equal(body.model,provider.MODEL);assert.equal(body.stream,false);assert.equal(body.response_format.json_schema.name,'vibelink_six_centers_qa_2');
  assert(!/"(?:gold|rationale|label)":/.test(body.messages[1].content));
 }
});
test('common ledger retains old unknown reservations without double counting known cost',()=>{
 const attempts=[{id:'a',reservedUSD:.01},{id:'b',reservedUSD:.01}],results=[{id:'b',provider:{costUSD:.00036232}}];
 const b=budgetFrom([{attempts,results},{attempts:Array.from({length:34},(_,i)=>({id:String(i),reservedUSD:.01})),results:[]}]);
 assert.equal(b.reservedMicroUSD,360000);assert.equal(b.knownCostUSD,.00036232);assert.equal(b.unknownCostAttempts,35);
 assert.throws(()=>budgetFrom([{attempts:[...attempts,attempts[0]],results}]),/duplicate-attempt/);
 const full=budgetFrom([{attempts:Array.from({length:100},(_,i)=>({id:String(i),reservedUSD:.01})),results:[]}]);
 assert.equal(full.remainingReservationUSD,0);assert(full.reservedMicroUSD+10000>1000000);
});
test('actual request matches its pre-dispatch digest; drift is fatal before fetch',async()=>{
 const schema=schemaFor(payload),body=requestBody(fixture,PROMPT,schema);
 const digest=createHash('sha256').update(JSON.stringify(body)).digest('hex');let calls=0;
 const fetchImpl=async(_,options)=>{
  calls++;assert.deepEqual(JSON.parse(options.body),body);
  assert.equal(options.headers.Authorization,'Bearer fake-test-only');
  return new Response(JSON.stringify({model:provider.MODEL,choices:[{finish_reason:'stop',message:{content:JSON.stringify(output())}}],usage:{prompt_tokens:100,completion_tokens:50}}));
 };
 const r=await dispatch({fixture,prompt:PROMPT,schema,key:'fake-test-only',digest,fetchImpl});
 assert.equal(r.status,'complete');assert.equal(calls,1);assert(!JSON.stringify(r).includes('fake-test-only'));
 await assert.rejects(dispatch({fixture,prompt:PROMPT,schema,key:'fake-test-only',digest:'wrong',fetchImpl}),/actual-request-integrity/);
 assert.equal(calls,1);assert.equal(errorPolicy('actual-request-integrity'),'fatal');
});
async function serial(sends){
 const saved=[],events=[];let calls=0;
 const stopReason=await executeSerial({fixtures:sends.map((_,i)=>({...fixture,id:String(i)})),
  reserve:async f=>events.push('reserve:'+f.id),send:async f=>{events.push('send:'+f.id);return sends[calls++]();},
  save:async r=>saved.push(r),checkpoint:async()=>events.push('checkpoint')});
 return{saved,events,calls,stopReason};
}
test('complete invalid and incomplete responses are saved, then next fragment runs',async()=>{
 const r=await serial([()=>response('not json'),()=>({...response('{}'),status:'incomplete'}),()=>response(JSON.stringify(output()))]);
 assert.equal(r.calls,3);assert.equal(r.stopReason,null);assert(!r.saved[0].validation.valid);assert(r.saved[2].validation.valid);
 assert.deepEqual(r.events.slice(0,3),['reserve:0','send:0','checkpoint']);
});
test('fatal HTTP/auth/billing/schema/rate-limit/usage failures stop without retry',async()=>{
 for(const code of ['provider-http-400','provider-http-401','provider-http-402','provider-http-403','provider-http-422','provider-http-429','provider-usage-unavailable']){
  const r=await serial([()=>{throw new provider.DeepInfraQaError(code);},()=>response('{}')]);
  assert.equal(r.calls,1);assert.equal(r.stopReason,code);assert.equal(errorPolicy(code),'fatal');
 }
 const r=await serial([()=>({...response('{}'),usageWithinGuard:false}),()=>response('{}')]);assert.equal(r.calls,1);
});
test('two consecutive transient failures stop; a received response resets the streak',async()=>{
 const fail=()=>{throw new provider.DeepInfraQaError('provider-http-503');};
 assert.equal((await serial([fail,fail,()=>response('{}')])).calls,2);
 assert.equal((await serial([fail,()=>response('not json'),fail,()=>response('{}')])).calls,4);
});
test('budget/integrity reservation failure prevents network dispatch',async()=>{
 let sent=0;
 await assert.rejects(executeSerial({fixtures:[fixture],reserve:async()=>{throw Error('budget');},send:async()=>sent++,save:async()=>{},checkpoint:async()=>{}}),/budget/);
 assert.equal(sent,0);
});
test('planned/received/complete/center/window denominators retain partial validity',async()=>{
 const prep=await buildPreparation(),f=prep.fixtures[0],raw=output();raw.targets[0].id=f.payload.targets[0].id;
 Object.assign(raw.targets[0].centers.clarity,{decision:'support_observed',missing:'',evidence:[{id:f.payload.targets[0].B[0],quote:f.payload.messages[1].text}]});
 const record={id:f.id,provider:response(JSON.stringify(raw)),validation:validateV2(JSON.stringify(raw),f.payload)};
 const report=makeReport({...prep,attempts:[{id:f.id}],results:[record],budget:{},stopReason:null});
 assert.equal(report.windows.planned,34);assert.equal(report.windows.received,1);assert.equal(report.windows.complete,1);
 assert.equal(report.windows.contractValid,0);assert.equal(report.windows.notAttempted,33);
 assert.equal(report.judgments.planned,204);assert.equal(report.judgments.present,6);assert.equal(report.judgments.contractValid,5);
 assert.equal(report.byCenter.clarity.ro.fixedReference.rawLabelMatches,1);
 assert.equal(report.byCenter.clarity.ro.fixedReference.validReferenceCenters,0);
 assert.equal(report.judgments.withoutFixedReference,170);
});
