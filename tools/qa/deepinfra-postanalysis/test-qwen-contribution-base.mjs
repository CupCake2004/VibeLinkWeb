import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assemble,qwenBody,assessReply,execute,approve,pretty,verifyReceipt} from './probe-qwen-contribution-base.mjs';
import {sections,reviewBlank,evaluate} from './qwen-contribution-report.mjs';
import {sha} from './prepare-paired-details.mjs';
import {QWEN,LLAMA} from './ca-comparison-contract.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';
import {splitSixV2} from './full-eight-parser-v2.mjs';
const prepared=assemble();
const prose='Claritate: sens inteligibil.\nContinuitate: dezvoltă subiectul.\nAscultare: folosește informația.\nExprimare: poziție proprie.\nClarificare: întrebare țintită.\nReflecție: interpretare revizuită.';
const outcome=(content=JSON.stringify({analysis:prose}),extra={})=>({raw:JSON.stringify({model:QWEN,choices:[{message:{content},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:100,estimated_cost:.000064},...extra}),error:null,httpStatus:200,stage:'complete',timing:{elapsedMs:10}});

test('42 exact request pairs: only model changes,42 historical replies verified, six-center base not CA/terminal',async()=>{
 const c=await prepared;assert.equal(c.manifest.requests.length,42);assert.equal(c.baseline.length,42);
 for(const b of JSON.parse(c.files['bindings.json'])){const old=await readFile(b.originalBody.path),q=c.manifest.requests.find(q=>q.id===b.qwenRequest),body=JSON.parse(c.files[q.body.path]);
  assert.equal(sha(old),b.baseRequestSha256);assert.deepEqual(body,qwenBody(JSON.parse(old)));assert.deepEqual(Buffer.from(JSON.stringify({...body,model:LLAMA})),old);
  assert.equal(body.temperature,0);assert.equal(body.top_p,1);assert.equal(body.max_tokens,2304);assert.equal(body.n,1);assert.equal(body.stream,false);
  assert.deepEqual(body.response_format.json_schema.schema,{type:'object',properties:{analysis:{type:'string'}},required:['analysis'],additionalProperties:false});
  assert(!['top_k','min_p','enable_thinking','thinking','reasoning_effort','seed'].some(k=>Object.hasOwn(body,k)));assert(!body.messages[0].content.startsWith('Analizezi integral'));assert(!body.messages[1].content.includes('VOTURI_START'));
 }
});
test('same four conversations, all42 contributions incl initial, no future or prior predictions',async()=>{
 const c=await prepared;assert.equal(c.references.length,252);assert.equal(c.events.length,147);assert.equal(c.events.filter(e=>e.important).length,36);
 assert.equal(c.targets.filter(t=>t.language==='ro').length,24);assert.equal(c.targets.filter(t=>t.language==='en').length,18);assert.equal(c.conversations.length,4);
 for(const q of c.manifest.requests){const t=c.targets.find(t=>t.key===q.target),conv=c.conversations.find(c=>c.id===q.conversationId),body=JSON.parse(c.files[q.body.path]);
  assert.deepEqual(t.prefix,conv.messages.slice(0,t.ordinal+1));assert.deepEqual(q.visibleMessages,t.eligible_ids);assert.equal(q.author,t.author);assert.deepEqual(q.A,t.A);assert.deepEqual(q.B,t.B);
  assert(body.messages[1].content.includes('Autorul contribuției B: '+t.author));for(const m of conv.messages.slice(t.ordinal+1))assert(!body.messages[1].content.includes(m.parts.map(p=>p.text).join('')));
  if(!t.ordinal)assert.deepEqual(q.A,[]);
 }assert.equal(c.references.filter(r=>r.referenceBoundary).length,7);assert(c.references.every(r=>r.center!=='expression'||r.label!=='counter'));
});
test('reuse baseline249/252 sections,146/147 events, same judgments and unknown technical states',async()=>{
 const c=await prepared;assert.equal(c.baselineSections.length,252);assert.equal(c.baselineSections.filter(s=>s.text!==null).length,249);assert.equal(c.baselineReview.events.filter(e=>e.status==='unavailable').length,1);
 assert.equal(c.baselineReview.events.filter(e=>c.events.find(r=>r.id===e.id).important&&e.status==='recovered').length,36);const rows=sections(c,[]),review=reviewBlank(c,rows);
 assert.equal(rows.length,504);assert.equal(review.sections.length,504);assert.equal(review.events.length,294);assert(review.sections.filter(r=>r.id.startsWith('qwen:')).every(r=>r.claims===null));
 const old=structuredClone(c.baselineReview.sections);review.sections[0].note='changed in test';assert.deepEqual(c.baselineReview.sections,old);
 assert.throws(()=>evaluate({...c,results:[]},rows,review),'pending semantic review cannot count as correct');
});
test('all budgets use Qwen price and2304 cap; all previous reservations retained',async()=>{
 const c=await prepared,b=c.manifest.budgetMicroUSD;assert.equal(b.priorReserved,2389259);assert.equal(b.requestedCumulativeCap,b.priorReserved+b.requestedReservation);
 assert.equal(b.requestedReservation,c.manifest.requests.reduce((n,q)=>n+q.reservationMicroUSD,0));
 for(const q of c.manifest.requests){assert.equal(q.inputGuard,q.body.bytes+4096);assert.equal(q.outputMaximum,2304);assert.equal(q.reservationMicroUSD,Math.ceil((q.inputGuard*9+2304*55)*125/10000));assert(q.inputGuard+2304<=262144);assert.equal(q.body.sha256,sha(c.files[q.body.path]));}
 const ctx={...c,manifestSha:sha(pretty(c.manifest))};assert.doesNotThrow(()=>approve(['--paid-qa','--manifest-sha256='+ctx.manifestSha,'--approved-cap-micro-usd='+b.requestedCumulativeCap],ctx));assert.throws(()=>approve(['--paid-qa'],ctx));
});
test('model defaults/recommendations not silently imported; invalid old config cannot be substituted',async()=>{
 const c=await prepared,base=JSON.parse(await readFile(JSON.parse(c.files['bindings.json'])[0].originalBody.path));assert.equal(qwenBody(base).model,QWEN);
 for(const patch of [{temperature:.7},{top_p:.8},{max_tokens:16384},{top_k:20},{min_p:0},{stream:true}])assert.throws(()=>qwenBody({...base,...patch}));
});
test('complete invalid analysis JSON retained and serial processing continues; no verdict inference',async()=>{
 const c=await prepared,ctx={...c,manifestSha:sha(pretty(c.manifest))};let calls=0,active=0,max=0;const saved=[];
 const done=await execute(ctx,'not-a-real-token',{saveAttempt:async()=>{},saveResult:async r=>saved.push(r),send:async()=>{calls++;active++;max=Math.max(max,active);const o=outcome(calls===1?'{"other":"not analysis"}':JSON.stringify({analysis:prose}));active--;return o;}});
 assert.equal(calls,42);assert.equal(max,1);assert.equal(done.stopped,null);assert.equal(saved[0].usableAnalysis,false);assert.equal(saved[0].usage.output,100);assert.equal(saved[0].conservativeCostMicroUSD,64);
 const rows=sections(c,done.results);assert.equal(rows.filter(r=>r.arm==='qwen'&&r.text!==null).length,246);assert(!rows.some(r=>r.arm==='qwen'&&r.reviewLabel==='abstain'));
});
test('HTTP/model/usage/length errors stop after one dispatch, with known cost preserved',async()=>{
 const c=await prepared;
 for(const o of [{...outcome(),error:'http-status-400',httpStatus:400},outcome('{}',{model:'wrong'}),outcome('{}',{usage:undefined}),outcome('{',{choices:[{message:{content:'{'},finish_reason:'length'}]}),{raw:null,error:'header-timeout',stage:'headers'}]){
  let calls=0;const x=await execute(c,'not-a-real-token',{saveAttempt:async()=>{},saveResult:async()=>{},send:async()=>{calls++;return o;}});assert.equal(calls,1);assert(x.stopped);
  if(o.raw&&JSON.parse(o.raw).usage)assert.equal(x.results[0].providerEstimatedCostUSD,.000064);
 }
});
test('credential echoes redacted, including nested escaped analysis; valid mechanism not semantic acceptance',async()=>{
 const c=await prepared,q=c.manifest.requests[0],key='fictional-test-key',escaped=Array.from(key).map(ch=>'\\u'+ch.charCodeAt(0).toString(16).padStart(4,'0')).join('');
 const r=assessReply(outcome('{"analysis":"'+escaped+'"}'),q,key);assert.equal(r.transport.error,'credential-echo-withheld');assert.equal(r.reply,null);assert.equal(r.analysis,null);assert.equal(r.rawEnvelope,null);assert.equal(r.usableAnalysis,false);assert(r.usage);
 const valid=assessReply(outcome(),q,'not-a-real-token');assert.equal(valid.usableAnalysis,true);assert.equal(valid.semanticReview,'pending-offline-AI');
});
test('offline receipt replay preserves metering on rejection and records non-replayable secret redaction explicitly',async()=>{
 const c=await prepared,ctx={...c,manifestSha:sha(pretty(c.manifest))},q=c.manifest.requests[0];
 for(const raw of [outcome(),outcome('{"analysis":"fictional-redacted-key"}'),outcome('{}',{model:'wrong'})]){
  const r={...assessReply(raw,q,'fictional-redacted-key'),request:q.id,conversationId:q.conversationId,participant:q.author,target:q.target,requestSha256:q.body.sha256,manifestSha256:ctx.manifestSha};
  r.parsed=splitSixV2(r.usableAnalysis?r.analysis:null,c.targets[0].prefix);assert.doesNotThrow(()=>verifyReceipt(ctx,q,r));assert.equal(r.providerEstimatedCostUSD,.000064);
  assert.throws(()=>verifyReceipt(ctx,q,{...r,participant:'wrong'}));if(r.rawEnvelope!==null)assert.throws(()=>verifyReceipt(ctx,q,{...r,usage:{input:999,output:999}}));
 }
});
test('hash mutation or insufficient time cannot dispatch; no automatic retry',async()=>{
 const c=await prepared,first=c.manifest.requests[0],files={...c.files,[first.body.path]:Buffer.from('{}')};let calls=0;
 await assert.rejects(execute({...c,files},'not-a-real-token',{saveAttempt:async()=>{},saveResult:async()=>{},send:async()=>{calls++;}}));assert.equal(calls,0);
 const x=await execute(c,'not-a-real-token',{deadline:0,saveAttempt:async()=>{},saveResult:async()=>{},send:async()=>{calls++;}});assert.equal(calls,0);assert.equal(x.stopped,'insufficient-time-before-next-request');
});
test('paired report can reproduce frozen baseline review without inventing gains or semantic fixes',async()=>{
 const c=await prepared,ctx={...c,manifestSha:sha(pretty(c.manifest))},results=c.baseline.map(b=>({...b,request:c.manifest.requests.find(q=>q.target===b.target).id}));
 const rows=sections(ctx,results),review=reviewBlank(ctx,rows),replace=s=>s.replace(/^base:/u,'qwen:');
 for(const s of review.sections.filter(s=>s.id.startsWith('qwen:'))){const old=c.baselineReview.sections.find(b=>replace(b.id)===s.id),v=structuredClone(old);v.id=s.id;
  for(const cl of v.claims){cl.id=replace(cl.id);if(cl.duplicateOf!==null)cl.duplicateOf=replace(cl.duplicateOf);if(!cl.actorAndSourceCorrect||cl.futureKnowledge)cl.sameAttributionErrorAsBase=old.claims.find(o=>replace(o.id)===cl.id).id;}
  Object.assign(s,v);
 }
 for(const field of ['events','sequences'])for(const s of review[field].filter(s=>s.arm==='qwen')){const v=structuredClone(c.baselineReview[field].find(b=>b.id===s.id));v.arm='qwen';v.claimIds=v.claimIds.map(replace);Object.assign(s,v);}
 review.completed=true;review.referenceIssueDependency={depends:false,note:'Offline synthetic mirror, no differences; original references not changed.'};const x=evaluate({...ctx,results},rows,review);
 assert.equal(x.pairedEventIds.length,146);assert.equal(x.pairedCellIds.length,249);assert.equal(x.events.filter(e=>e.arm==='qwen'&&e.status==='recovered').length,132);
 assert.equal(x.decision.advance,false);assert.equal(x.decision.guards.strictGainBothLanguages,false);assert.deepEqual(x.changes.gained,[]);assert.deepEqual(x.changes.lost,[]);
 const altered=structuredClone(review);altered.sections.find(s=>s.id.startsWith('base:')).note='not historical';assert.throws(()=>evaluate({...ctx,results},rows,altered));
 const weak=structuredClone(review),event=weak.events.find(e=>e.arm==='qwen'&&e.status==='recovered'),cl=weak.sections.flatMap(s=>s.claims).find(cl=>cl.id===event.claimIds[0]);cl.evidenceSufficient=false;
 assert.throws(()=>evaluate({...ctx,results},rows,weak),'supported verdict alone is not integral credit');
});
