import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,mkdtemp,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {focused,makeJobs,validate,dispatch,compare,paid} from './separate-centers.mjs';
import {PROMPT,CENTERS,MODEL,buildConversation} from './contract-v3.mjs';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const root='output/private-evaluation/2026-10-31-deepinfra-fewshot-comparison-1/';
const source={jobs:await json(root+'jobs.json')},jobs=makeJobs(source);
const conversations=(await json(root+'conversations.json')).filter(c=>['NEW-RO-02','NEW-EN-03'].includes(c.id));
const references=(await json(root+'references.json')).filter(r=>conversations.some(c=>c.id===r.conversationId));
const nominations=await json(root+'final-reference-review-nominations.json');
const contested=[...new Set(nominations.map(n=>n.key))].filter(k=>references.some(r=>r.id===k));
const frozen={jobs,conversations,references,protocol:{contested}},approved=await json('tools/qa/deepinfra-postanalysis/approved-separation-manifest.json');
const built=buildConversation(conversations[0].source),job=jobs.find(j=>j.conversationId===conversations[0].id&&j.center==='expression');
const cell={decision:'abstain_insufficient_evidence',reflection:'Nu este demonstrată o poziție proprie.',evidence:[],missing:'Poziția proprie nu este stabilită în această ieșire simulată.'};
const output=j=>({targets:JSON.parse(j.body.messages[1].content).targets.map(t=>({id:t.id,centers:Object.fromEntries((j.arm==='v3'?CENTERS:[j.center]).map(c=>[c,structuredClone(cell)]))}))});
const envelope=(j,text=JSON.stringify(output(j)),finish='stop')=>({model:MODEL,usage:{prompt_tokens:10,completion_tokens:10},choices:[{finish_reason:finish,message:{content:text}}]});
const prior=async()=>({reservedUSD:.871549,knownCostUSD:.06436008,unknownCostAttempts:2});
async function setup(){const base=await mkdtemp(join(tmpdir(),'vibelink-separation-')),dir=join(base,'run'),lock=join(base,'lock');await mkdir(dir);await mkdir(lock);return{dir,lockDirs:[lock],check:async()=>{},getPrior:prior};}
test('all fourteen bodies exactly match approval; literal rubrics, parameters, payload and order',()=>{
 assert.equal(jobs.length,14);assert.equal(jobs[0].id,'NEW-RO-02-v3');assert.equal(jobs.at(-1).id,'NEW-EN-03-v3');
 for(const j of jobs){const a=approved.requests.find(a=>a.id===j.id);assert.equal(j.requestDigest,a.sha256);assert.equal(j.bodyBytes,a.bodyBytes);assert.equal(j.inputUpper,a.inputGuard);assert.equal(j.reservedUSD,a.reservedUSD);assert.equal(j.body.max_tokens,16384);
  const baseline=jobs.find(x=>x.conversationId===j.conversationId&&x.arm==='v3');assert.deepEqual(j.body.messages[1],baseline.body.messages[1]);
  if(j.arm==='separate'){const line=PROMPT.split('\n').find(l=>l.startsWith(j.center+':')||l.startsWith(j.center+' ('));assert(focused(j.center).includes(line));assert.equal(Object.keys(j.body.response_format.json_schema.schema.properties.targets.items.properties.centers.properties).length,1);}}
 assert.equal(jobs.reduce((n,j)=>n+Math.round(j.reservedUSD*1e6),0),114570);assert.equal(contested.length,13);assert.equal(references.length,144);
});
test('existing validator checks only requested center, binary class and conditional evidence',()=>{
 let o=output(job),v=validate(JSON.stringify(o),job,built);assert.equal(v.cells.length,12);assert(v.valid);assert(v.cells.every(c=>c.center==='expression'));
 o.targets[1].centers.expression={decision:'support_observed',reflection:'Poziție proprie.',evidence:['m1s0'],missing:''};assert(validate(JSON.stringify(o),job,built).cells[1].valid);
 o.targets[1].centers.expression.decision='counter_observed';assert(!validate(JSON.stringify(o),job,built).cells[1].valid);
 const r=jobs.find(j=>j.conversationId===job.conversationId&&j.center==='repair'),p=output(r);p.targets[6].centers.repair={decision:'support_observed',reflection:'Clarifică durata.',evidence:['m6s0'],missing:''};
 assert(validate(JSON.stringify(p),r,built).cells[6].errors.includes('missing-A'));p.targets[6].centers.repair.evidence.push('m5s1');assert(validate(JSON.stringify(p),r,built).cells[6].valid);
 p.targets[6].centers.repair.evidence.push('m7s0');assert(!validate(JSON.stringify(p),r,built).cells[6].valid);
});
test('malformed, duplicate, foreign-center, extra-root and incomplete outputs never become correct abstentions',()=>{
 for(const raw of ['{','{}','{"targets":{}}','null'])assert(!validate(raw,job,built).valid);
 const o=output(job);o.targets[0].centers.listening=structuredClone(cell);assert(!validate(JSON.stringify(o),job,built).valid);
 const d=output(job);d.targets[1].id=d.targets[0].id;assert(!validate(JSON.stringify(d),job,built).valid);
 const e=output(job);e.extra=true;assert(!validate(JSON.stringify(e),job,built).valid);
 assert(!validate(JSON.stringify(output(job)),job,built,false).valid);
 const mono=jobs.find(j=>j.conversationId===job.conversationId&&j.arm==='v3');assert(validate(JSON.stringify(output(mono)),mono,built).valid);
});
test('all cells and disputes remain visible; six-call conversation cost/time, no automatic semantic score',()=>{
 const results=jobs.map(j=>({id:j.id,conversationId:j.conversationId,arm:j.arm,provider:{status:'complete',costUSD:.001},elapsedMs:1000,validation:validate(JSON.stringify(output(j)),j,buildConversation(conversations.find(c=>c.id===j.conversationId).source))}));
 const r=compare(frozen,results);assert.equal(r.cells.length,144);assert.equal(r.cells.filter(c=>c.contested).length,13);assert.equal(r.timing['NEW-RO-02'].separate.totalElapsedMs,6000);assert.equal(r.timing['NEW-RO-02'].v3.totalElapsedMs,1000);assert.equal(r.timing['NEW-RO-02'].separate.totalCostUSD,.006);assert(r.semanticReviewPending);
 const partial=compare(frozen,results.filter(r=>r.id!=='NEW-RO-02-repair'));assert.equal(partial.timing['NEW-RO-02'].separate.totalElapsedMs,null);assert.equal(partial.cells.find(c=>c.id==='NEW-RO-02:t6:repair').separate.valid,false);
 assert.equal(Object.keys(r.presentations['NEW-RO-02'].separate.participants.P1).length,8);assert(!r.productScoresEnabled);
});
test('transport uses frozen body, retains original envelope and redacts credentials',async()=>{
 let calls=0;const r=await dispatch(job,'unit-secret',{fetchImpl:async(url,o)=>{calls++;assert.deepEqual(JSON.parse(o.body),job.body);assert.equal(o.redirect,'error');return new Response(JSON.stringify(envelope(job)));}});
 assert.equal(calls,1);assert.equal(r.rawEnvelope,JSON.stringify(envelope(job)));assert(!JSON.stringify(r).includes('unit-secret'));
 await assert.rejects(dispatch(job,null),/setup-blocker/);
 await assert.rejects(dispatch(job,'unit',{fetchImpl:async()=>new Response('',{status:422})}),/provider-http-422/);
});
test('missing key and changed budget stop without dispatch; no blind restart',async()=>{
 const s=await setup();await assert.rejects(paid(frozen,null,s),/setup-blocker/);assert.deepEqual(await readdir(s.dir),[]);
 await assert.rejects(paid(frozen,'unit',{...s,getPrior:async()=>({...await prior(),reservedUSD:.9})}),/prior-budget-changed/);assert.deepEqual(await readdir(s.dir),[]);
});
test('serial fourteen calls continue invalid outputs; no retries, restart or semantic acceptance',async()=>{
 const s=await setup();let calls=0;const r=await paid(frozen,'unit',{...s,fetchImpl:async(url,o)=>{const b=JSON.parse(o.body),j=jobs[calls++];assert.deepEqual(b,j.body);return new Response(JSON.stringify(envelope(j,calls===2?'{':JSON.stringify(output(j)))));}});
 assert.equal(calls,14);assert.equal((await json(join(s.dir,'completion.json'))).stopReason,null);assert(r.semanticReviewPending);assert.equal(r.budget.reservedUSD,.986119);assert.equal(r.cells.length,144);assert.deepEqual(await readdir(s.lockDirs[0]),[]);
 await assert.rejects(paid(frozen,'unit',s),/batch-closed-no-restart/);
});
test('schema/auth failures stop once and unknown costs stay reserved',async()=>{
 const s=await setup();let calls=0;const r=await paid(frozen,'unit',{...s,fetchImpl:async()=>{calls++;return new Response('',{status:400});}});
 assert.equal(calls,1);assert.equal((await json(join(s.dir,'completion.json'))).stopReason,'provider-http-400');assert.equal(r.budget.unknownCostAttempts,3);assert.equal(r.budget.reservedUSD,.880294);
});
test('two transient failures stop without retries or dropping unknown reservations',async()=>{
 const s=await setup();let calls=0;const r=await paid(frozen,'unit',{...s,fetchImpl:async()=>{calls++;throw Error('unit-secret-not-for-logs');}});
 assert.equal(calls,2);assert.equal((await json(join(s.dir,'completion.json'))).stopReason,'two-consecutive-transient-failures');assert.equal(r.budget.unknownCostAttempts,4);assert(!JSON.stringify(r).includes('unit-secret-not-for-logs'));
});
test('usage guard stops after preserving paid result; unusable envelopes preserve original bytes',async()=>{
 const s=await setup();let calls=0;const r=await paid(frozen,'unit',{...s,fetchImpl:async()=>{calls++;const e=envelope(jobs[0]);e.usage.prompt_tokens=99999;e.inference_status={cost:.02};return new Response(JSON.stringify(e));}});
 assert.equal(calls,1);assert.equal((await json(join(s.dir,'completion.json'))).stopReason,'provider-usage-or-cost-guard');assert.equal(r.budget.reservedUSD,.891549);
 const bad={model:'wrong',usage:{prompt_tokens:1,completion_tokens:1}};await assert.rejects(dispatch(job,'unit',{fetchImpl:async()=>new Response(JSON.stringify(bad))}),e=>e.message==='provider-model-mismatch'&&e.rawEnvelope===JSON.stringify(bad));
 const c=new AbortController();c.abort();await assert.rejects(dispatch(job,'unit',{signal:c.signal}),/cancelled-before-dispatch/);
});
