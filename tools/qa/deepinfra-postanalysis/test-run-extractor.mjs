import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {dispatch,paid,budget} from './run-extractor.mjs';
import {body} from './prepare-extractor.mjs';
import {MODEL,digest} from './contract-v3.mjs';
import {buildConversation,schema} from './extractor.mjs';
const source={schemaVersion:1,id:'UNIT',language:'ro',owner:'P1',messages:[{id:'m0',author:'P1',text:'Ce culoare preferi?',sentAtMs:1000},{id:'m1',author:'P2',text:'Prefer verde.',sentAtMs:2000}]};
const built=buildConversation(source),prior=async()=>({reservedUSD:.691129,knownCostUSD:.05725696,unknownCostAttempts:2});
const makeJob=id=>{const j={id,conversationId:'UNIT',language:'ro',cohort:'main',payload:{messages:built.messages,targets:built.targets},schema:schema(built),inputUpper:32768,outputMaximum:32768,timeoutMs:500,responseBytesMaximum:2097152,reservedUSD:.016};j.requestDigest=digest(JSON.stringify(body(j)));return j;};
const envelope=(text='{"observations":[],"uncertainties":[]}',extra={})=>({model:MODEL,usage:{prompt_tokens:100,completion_tokens:50},choices:[{finish_reason:'stop',message:{content:text}}],...extra});
const fake=e=>async()=>new Response(JSON.stringify(e));
async function setup(ids=['UNIT-1','UNIT-2']){const base=await mkdtemp(join(tmpdir(),'vibelink-extractor-')),dir=join(base,'run'),lock=join(base,'lock');await mkdir(dir);await mkdir(lock);
 return{dir,lockDirs:[lock],getPrior:prior,check:async()=>{},frozen:{jobs:ids.map(makeJob),conversations:[{id:'UNIT',source}]}};}
const json=async p=>JSON.parse(await readFile(p,'utf8'));
test('fixed request, original envelope, metering and 32768 output guard; no secret retained',async()=>{
 let calls=0;const r=await dispatch(makeJob('UNIT-1'),'fake-unit-secret',{fetchImpl:async(url,o)=>{calls++;assert.equal(url,'https://api.deepinfra.com/v1/openai/chat/completions');assert.equal(o.redirect,'error');const b=JSON.parse(o.body);assert.equal(b.max_tokens,32768);assert.equal(b.model,MODEL);assert.equal(b.temperature,0);return new Response(JSON.stringify(envelope()));}});
 assert.equal(calls,1);assert.equal(r.costUSD,.000026);assert.equal(r.rawEnvelope,JSON.stringify(envelope()));assert.equal(r.timing.firstContentMs,null);assert(!JSON.stringify(r).includes('fake-unit-secret'));
 await assert.rejects(dispatch({...makeJob('UNIT-1'),requestDigest:'changed'},'unit',{fetchImpl:fake(envelope())}),/request-integrity/);
 const incomplete=await dispatch(makeJob('UNIT-1'),'unit',{fetchImpl:fake(envelope('{',{choices:[{finish_reason:'length',message:{content:'{'}}]}))});assert.equal(incomplete.status,'incomplete');
});
test('fatal envelope failures retain original bytes; HTTP errors never echo unsafe response bodies',async()=>{
 for(const e of [envelope('',{model:'wrong'}),envelope('',{usage:{}})]){let error;try{await dispatch(makeJob('UNIT-1'),'unit',{fetchImpl:fake(e)});}catch(x){error=x;}assert(error);assert.equal(error.rawEnvelope,JSON.stringify(e));}
 await assert.rejects(dispatch(makeJob('UNIT-1'),'unit',{fetchImpl:async()=>new Response('unsafe',{status:402})}),e=>e.message==='provider-http-402'&&e.rawEnvelope===undefined);
 await assert.rejects(dispatch(makeJob('UNIT-1'),'unit',{fetchImpl:async()=>new Response('x'.repeat(2097153))}),/provider-response-too-large/);
 const c=new AbortController();c.abort();await assert.rejects(dispatch(makeJob('UNIT-1'),'unit',{signal:c.signal}),/cancelled-before-dispatch/);
});
test('missing key has no lock, reservation or paid side effects',async()=>{
 const s=await setup();await assert.rejects(paid(s.frozen,null,s),/setup-blocker/);assert.deepEqual(await readdir(s.dir),[]);assert.deepEqual(await readdir(s.lockDirs[0]),[]);
});
test('complete but invalid and incomplete responses continue serially, not repaired or scored',async()=>{
 const s=await setup();let calls=0;
 const r=await paid(s.frozen,'unit',{...s,fetchImpl:async()=>{calls++;return new Response(JSON.stringify(calls===1?envelope('{'):envelope('{',{choices:[{finish_reason:'length',message:{content:'{'}}]})));}});
 assert.equal(calls,2);assert.equal(r.completeResponses,1);assert.equal(r.fullyMechanicallyValidResponses,0);assert.equal(r.semanticMetrics,null);assert.equal(r.rows[0].observations,null);
 const out=await json(join(s.dir,'result-UNIT-1.json'));assert.equal(out.validation.status,'technical-unavailable');assert.equal(out.provider.text,'{');assert.equal(out.presentation.productScoresEnabled,false);
 assert.equal((await json(join(s.dir,'completion.json'))).stopReason,null);assert.deepEqual(await readdir(s.lockDirs[0]),[]);
 await assert.rejects(paid(s.frozen,'unit',s),/batch-closed-no-restart/);
});
test('fatal HTTP stops once, keeps unknown-cost reservation, cannot restart',async()=>{
 const s=await setup();let calls=0;const r=await paid(s.frozen,'unit',{...s,fetchImpl:async()=>{calls++;return new Response('',{status:422});}});
 assert.equal(calls,1);assert.equal(r.unattempted.length,1);assert.equal(r.budget.unknownCostAttempts,3);assert.equal(r.budget.reservedUSD,.707129);assert.equal((await json(join(s.dir,'completion.json'))).stopReason,'provider-http-422');
});
test('two transient failures stop; no retries, paid repairs or inferred semantic results',async()=>{
 const s=await setup(['UNIT-1','UNIT-2','UNIT-3']);let calls=0;
 const r=await paid(s.frozen,'unit',{...s,fetchImpl:async()=>{calls++;throw Error('do not echo unit credentials');}});assert.equal(calls,2);assert.equal(r.technicalFailures,2);assert.equal(r.unattempted.length,1);
 assert.equal((await json(join(s.dir,'completion.json'))).stopReason,'two-consecutive-transient-failures');assert.equal(r.semanticMetrics,null);
});
test('usage/cost guard preserves actual response and stops before next call',async()=>{
 const s=await setup();let calls=0;
 const r=await paid(s.frozen,'unit',{...s,fetchImpl:async()=>{calls++;return new Response(JSON.stringify(envelope(undefined,{usage:{prompt_tokens:100,completion_tokens:32769},inference_status:{cost:.02}})));}});
 assert.equal(calls,1);assert.equal((await json(join(s.dir,'completion.json'))).stopReason,'provider-usage-or-cost-guard');assert.equal(r.budget.reservedUSD,.711129);assert.equal(r.budget.currentKnownCostUSD,.02);
});
test('whole manifest budget and concurrent lock fail before dispatch',async()=>{
 const s=await setup();let calls=0;
 await assert.rejects(paid(s.frozen,'unit',{...s,getPrior:async()=>({reservedUSD:.99,knownCostUSD:0,unknownCostAttempts:0}),fetchImpl:async()=>{calls++;}}),/whole-manifest-budget/);assert.equal(calls,0);assert.deepEqual(await readdir(s.dir),[]);
 const {writeFile}=await import('node:fs/promises');await writeFile(join(s.lockDirs[0],'active-run.lock'),'other-owner');await assert.rejects(paid(s.frozen,'unit',s),/EEXIST/);assert.equal(await readFile(join(s.lockDirs[0],'active-run.lock'),'utf8'),'other-owner');
 assert.equal((await budget(s.dir,prior)).reservedUSD,.691129);
});
