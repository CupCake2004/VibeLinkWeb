import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {assemble,changeBody,selection,approval,combine,OUTPUT,COUNT,PRIOR_CAP,PARENT_SHA,TOTAL_MS,PROTOCOL} from './continue-output-8192.mjs';
import {execute,sections,assess,RUN as PARENT} from './run.mjs';
import {MODEL,SETTINGS,decode} from './contract.mjs';
import {template} from './review.mjs';
import {sha} from '../prepare-paired-details.mjs';
const a=await assemble(),c={...a,targets:a.parent.targets,manifestSha256:'offline-fixture-not-an-approval'},key='offline-test-key-not-real';
const output=(content='Text de test fără rezultat semantic.',finish='stop',tokens=100)=>({httpStatus:200,error:null,stage:'body-complete',receivedBytes:1000,requestId:'offline-fixture',timing:{elapsedMs:5},raw:JSON.stringify({model:MODEL,choices:[{finish_reason:finish,message:{content:JSON.stringify({analysis:content})}}],usage:{prompt_tokens:100,completion_tokens:tokens,estimated_cost:(100*.10+tokens*.32)/1e6}})});
async function mock(send){const receipts=[],dispatches=[];const x=await execute(c,key,{send,dispatch:async q=>dispatches.push(q.id),record:async r=>receipts.push(r)});return {...x,receipts,dispatches};}
test('mechanical selection only:21 never-started plus207,never one of230 usable replies',()=>{
 assert.equal(COUNT,22);assert.deepEqual(c.manifest.requests.map(q=>q.id),['207',...Array.from({length:21},(_,i)=>String(232+i))]);
 assert.equal(c.manifest.requests.filter(q=>q.selectionReason==='never-started').length,21);assert(c.manifest.requests.every(q=>!c.priorResults.some(r=>r.request===q.id&&r.usableAnalysis)));
 assert.equal(c.parent.manifestSha256,PARENT_SHA);assert.equal(c.priorResults.length,231);assert.equal(c.priorResults.filter(r=>r.usableAnalysis).length,230);
});
test('only max_tokens2304→8192 changes;same model,prefix,schema,prompt,rubrics and all other fields',()=>{
 assert.equal(OUTPUT,8192);for(const q of c.manifest.requests){const p=c.parent.manifest.requests.find(p=>p.id===q.id),old=JSON.parse(c.parent.files[p.body.path]),body=JSON.parse(c.files[q.body.path]);assert.deepEqual(body,changeBody(old));assert.deepEqual({...body,max_tokens:2304},old);assert.equal(q.originalBodySha256,p.body.sha256);assert.equal(q.prefixSha256,p.prefixSha256);assert.deepEqual(body.messages,old.messages);assert.deepEqual(body.response_format,old.response_format);assert.equal(body.max_tokens,8192);}
 assert.deepEqual(c.manifest.settings,{...SETTINGS,max_tokens:8192});
});
test('selection refuses semantic substitution or changed historical accounting',()=>{
 const rs=structuredClone(c.priorResults);rs[0].usableAnalysis=false;assert.throws(()=>selection(c.parent,rs));const parent=structuredClone({...c.parent,manifestSha256:'different'});assert.throws(()=>selection(parent,c.priorResults));
 const old=JSON.parse(c.parent.files[c.parent.manifest.requests[0].body.path]);old.max_tokens=100;assert.throws(()=>changeBody(old));
});
test('new budget retains all older reservations:0.094521USD additional;3.332761USD cap',()=>{
 const b=c.manifest.budgetMicroUSD;assert.equal(PRIOR_CAP,3238240);assert.equal(b.priorReserved,PRIOR_CAP);assert.equal(b.requestedReservation,94521);assert.equal(b.requestedCumulativeCap,3332761);assert.equal(b.previousAttemptCaps.length,30);assert.equal(b.retainAllReservations,true);
 for(const q of c.manifest.requests){assert.equal(q.inputGuard,c.files[q.body.path].length+4096);assert.equal(q.reservationMicroUSD,Math.ceil((q.inputGuard*10+8192*32)*125/10000));assert(q.inputGuard+8192<=131072);}
});
test('exact separately approved manifest SHA and new cap;no resume/retry/fallback flags',()=>{
 const args=['--paid-qa','--manifest-sha256='+c.manifestSha256,'--approved-cap-micro-usd=3332761'];approval(args,c);assert.throws(()=>approval([args[0],'--manifest-sha256='+PARENT_SHA,args[2]],c));assert.throws(()=>approval([args[0],args[1],'--approved-cap-micro-usd='+PRIOR_CAP],c));assert.throws(()=>approval([...args,'--retry'],c));
});
test('all transport ceilings unchanged;output8192 does not silently extend time',()=>{
 assert.equal(c.manifest.limitsMs.perRequest.total,410000);assert.equal(c.manifest.limitsMs.perRequest.headers,360000);assert.equal(c.manifest.concurrency,3);assert.equal(TOTAL_MS,3720000);assert.equal(c.manifest.retries,0);assert.equal(c.manifest.resume,false);assert.equal(c.manifest.fallback,false);assert(PROTOCOL.evidence.includes('not a guarantee'));
});
test('22 mock generations once each with maximum3 concurrent,no original230 calls',async()=>{
 let high=0,active=0;const x=await mock(async()=>{active++;high=Math.max(high,active);await new Promise(r=>setTimeout(r,1));active--;return output();});assert.equal(high,3);assert.equal(x.started.length,22);assert.equal(new Set(x.started).size,22);assert.deepEqual([...x.started].sort(),c.manifest.requests.map(q=>q.id).sort());assert.equal(x.stopped,null);assert(x.results.every(r=>r.usableAnalysis));
 const rows=combine(c,x.results),old=sections(c.parent,c.priorResults);assert.equal(rows.length,252);assert.equal(rows.filter(r=>r.text!==null).length,252);assert.equal(rows.filter(r=>r.outputCeiling===2304).length,230);assert.equal(rows.filter(r=>r.outputCeiling===8192).length,22);
 for(const prior of old.filter(r=>r.text!==null)){const now=rows.find(r=>r.id===prior.id);assert.equal(now.text,prior.text);assert.equal(now.sourceTextSha256,prior.sourceTextSha256);assert.deepEqual(now.source,prior.source);assert.equal(now.attemptOrigin,'original');}
 assert(rows.filter(r=>r.outputCeiling===8192).every(r=>r.source.manifestSha256===c.manifestSha256));
});
test('another incomplete result stops new sends,keeps cost,no retry and no fake abstention',async()=>{
 let n=0;const x=await mock(async()=>{n++;return output('Trunchiat','length',8192);});assert.equal(x.stopped,'incomplete-output');assert(n<=3);assert(x.results.every(r=>!r.usableAnalysis));assert(x.results.every(r=>r.conservativeCostMicroUSD>0));assert.equal(new Set(x.started).size,n);
 const rows=combine(c,x.results);assert.equal(rows.filter(r=>r.text!==null).length,230);assert(rows.filter(r=>r.outputCeiling===8192).every(r=>r.status==='technical-unavailable'));
});
test('8192 valid output fits reserve but8193 triggersguard;no JSON repair',()=>{
 const q=c.manifest.requests[0];assert.equal(assess(output('Text','stop',8192),q,key).outsideReservation,false);assert.equal(assess(output('Text','stop',8193),q,key).outsideReservation,true);assert.equal(decode('{"analysis":"neînchis').status,'invalid');
});
test('original stop,receipts and semantic criteria remain immutable;new review is blank',async()=>{
 const raw=await readFile(join(PARENT,'completion.json'));assert.equal(sha(raw),c.manifest.sources.find(s=>s.path===join(PARENT,'completion.json')).sha256);const old=JSON.parse(raw);assert.equal(old.stopped,'incomplete-output');assert.equal(old.usable,230);assert.equal(old.started,231);assert.deepEqual(c.manifest.advanceCriteriaUnchanged,c.parent.manifest.advance);
 const review=template(c.parent,combine(c,[]),c.manifestSha256);assert.equal(review.completed,false);assert.equal(review.sections.length,252);assert.equal(review.events.length,147);assert(review.sections.every(s=>s.claims===null));assert(review.events.every(e=>e.status===null));
});
