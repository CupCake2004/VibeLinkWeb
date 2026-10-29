import test from 'node:test';
import assert from 'node:assert/strict';
import provider from '../conversation.postanalysis.deepinfra.js';
const fixture={qaOnly:true,sourceKind:'existing-AI-fictional-fragment',payload:{messages:[{id:'a',author:'P1',text:'Îți place?'},{id:'b',author:'P2',text:'Da, prefer albastru.'}]}};
const args=()=>({fixture,prompt:'Rubric',schema:{type:'object'},key:'fake-test-secret',approved:true});
const body=()=>({model:provider.MODEL,id:'fake-id',choices:[{finish_reason:'stop',message:{content:'{}'}}],usage:{prompt_tokens:100,completion_tokens:20}});
test('default/no authority/no key cannot dispatch',async()=>{let n=0;const fetchImpl=async()=>{n++;};
 await assert.rejects(provider.runFictionalPostanalysis({...args(),approved:false,fetchImpl}),/qa-authorization/);
 await assert.rejects(provider.runFictionalPostanalysis({...args(),key:null,fetchImpl}),/secret-not-configured/);
 await assert.rejects(provider.runFictionalPostanalysis({...args(),fixture:{...fixture,sourceKind:'real'},fetchImpl}),/qa-authorization/);assert.equal(n,0);});
test('fixed candidate/schema/token cap, no tools and exact Unicode preservation',async()=>{
 let n=0;const r=await provider.runFictionalPostanalysis({...args(),fetchImpl:async(url,opt)=>{n++;const b=JSON.parse(opt.body);
 assert.equal(url,'https://api.deepinfra.com/v1/openai/chat/completions');assert.equal(b.model,provider.MODEL);assert.equal(b.max_tokens,4096);
 assert.equal(b.response_format.json_schema.strict,true);assert.equal(b.stream,false);assert(!('tools'in b));
 assert.equal(JSON.parse(b.messages[1].content).messages[0].text,'Îți place?');return new Response(JSON.stringify(body()));}});
 assert.equal(n,1);assert.equal(r.status,'complete');assert.equal(r.costUSD,.0000164);assert.equal(r.timing.firstContentMs,null);assert(!JSON.stringify(r).includes('fake-test-secret'));});
test('HTTP body/errors cannot leak secrets; never retry',async()=>{let n=0;
 await assert.rejects(provider.runFictionalPostanalysis({...args(),fetchImpl:async()=>{n++;return new Response('SECRET transcript',{status:429});}}),e=>e.message==='provider-http-429');assert.equal(n,1);});
test('timeouts abort local fetch without promising provider cancellation',async()=>{
 await assert.rejects(provider.runFictionalPostanalysis({...args(),timeoutMs:5,fetchImpl:async(_,o)=>new Promise((_,reject)=>o.signal.addEventListener('abort',()=>reject(Error('private detail'))))}),/charge-uncertain/);});
test('incomplete response is not a correct abstention',async()=>{const b=body();b.choices[0].finish_reason='length';
 const r=await provider.runFictionalPostanalysis({...args(),fetchImpl:async()=>new Response(JSON.stringify(b))});assert.equal(r.status,'incomplete');});
test('model substitution and missing usage fail closed',async()=>{let b=body();b.model='other';
 await assert.rejects(provider.runFictionalPostanalysis({...args(),fetchImpl:async()=>new Response(JSON.stringify(b))}),/model-mismatch/);
 b=body();delete b.usage;await assert.rejects(provider.runFictionalPostanalysis({...args(),fetchImpl:async()=>new Response(JSON.stringify(b))}),/usage-unavailable/);});
test('oversized input and pre-cancelled request never dispatched',async()=>{let n=0;const fetchImpl=async()=>{n++;};
 await assert.rejects(provider.runFictionalPostanalysis({...args(),prompt:'x'.repeat(33000),fetchImpl}),/too-large/);
 const c=new AbortController();c.abort();await assert.rejects(provider.runFictionalPostanalysis({...args(),signal:c.signal,fetchImpl}),/before-dispatch/);assert.equal(n,0);});
