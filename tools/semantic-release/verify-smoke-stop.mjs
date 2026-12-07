// Offline: the QA-smoke stop rule and per-call receipts. Injected transport only; no network.
import assert from 'node:assert/strict';
import {analyzePlanned,buildSource,planProductCalls} from '../../functions-semantic/analysis.mjs';
const lines=['Pentru afișul fictiv, eu aleg verde, nu albastru.','Cutia deschisă e albastră. Cea verde are un lacăt.',
 'M-am înșelat. Atunci aleg albastru, ca să putem folosi cutia deschisă.','Am pus cutia pe masa de lângă raft.',
 'Ce dimensiune are capacul?','Capacul are douăzeci de centimetri.'];
const {source}=buildSource(lines.map((text,i)=>({author:i%2?'other':'self',text,sentAtMs:1+i})));
const planned=planProductCalls(source),N=planned.calls.length;
async function run({failAt,concurrency,stop}){
 let sent=0;const rows=[];
 const send=async()=>{const i=sent++;await new Promise(r=>setTimeout(r,1));
  return i>=failAt?{content:null,costMicroUSD:null,httpStatus:503,finishReason:null}:{content:'{}',costMicroUSD:200,httpStatus:200,finishReason:'stop'};};
 const out=await analyzePlanned({source,planned,send,concurrency,stopAfterConsecutiveFailures:stop,onCall:r=>rows.push(r)});
 return {sent,rows,out};
}
// 1. Sequential: stop exactly after the 3rd consecutive failure.
let r=await run({failAt:10,concurrency:1,stop:3});
assert.equal(r.sent,13);assert.equal(r.out.stoppedEarly,true);
assert.equal(r.rows.length,N,'one receipt per planned call');
assert.equal(r.rows.filter(x=>x.outcome==='failed').length,3);
assert.equal(r.rows.filter(x=>x.outcome==='not-sent-stopped').length,N-13);
assert(r.rows.every(x=>!('content' in x)&&!JSON.stringify(x).includes('cutia')),'receipts must not contain text');
assert.deepEqual(Object.keys(r.rows[0]).sort(),['arm','costMicroUSD','finishReason','httpStatus','index','outcome','sample','target']);
// 2. Smoke concurrency 4: at most 3 more calls in flight after the stop.
r=await run({failAt:10,concurrency:4,stop:3});
assert(r.sent<=10+3+3,'sent '+r.sent);assert.equal(r.out.stoppedEarly,true);assert.equal(r.rows.length,N);
// 3. Production (no stop option): continues after failures.
r=await run({failAt:10,concurrency:1,stop:null});
assert.equal(r.sent,N);assert.equal(r.out.stoppedEarly,false);
// 4. Isolated failures do not stop the smoke.
let k=0;const rows=[];
await analyzePlanned({source,planned,concurrency:1,stopAfterConsecutiveFailures:3,onCall:x=>rows.push(x),
 send:async()=>(k++%3===2)?{content:null,costMicroUSD:null,httpStatus:429,finishReason:null}:{content:'{}',costMicroUSD:1,httpStatus:200,finishReason:'stop'}});
assert.equal(k,N);assert.equal(rows.filter(x=>x.outcome.startsWith('not-sent')).length,0);
console.log(JSON.stringify({ok:true,plannedCalls:N,checks:4}));
