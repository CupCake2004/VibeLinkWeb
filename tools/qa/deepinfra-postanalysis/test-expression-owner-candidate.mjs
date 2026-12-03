import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {HOLDOUT,holdoutCase} from './expression-owner-holdout.mjs';
import {assemble,candidateBody,approval,ADDITION,ANCHOR,freshOrder} from './probe-expression-owner-candidate.mjs';
import {RUN as DEVELOPMENT} from './probe-expression-context-pairs.mjs';
import {RUN as BASE,executeSerial} from './probe-fresh-paired-eight.mjs';
import {score} from './score-expression-owner-candidate.mjs';
import {sha} from './prepare-paired-details.mjs';

const c=await assemble(),m=c.manifest;
const body=q=>JSON.parse(c.files[q.body.path]);
test('12 holdout pairs: identical A/B, a single earlier intervention changes',()=>{
 assert.equal(HOLDOUT.length,12);assert.equal(new Set(HOLDOUT.map(x=>x.topic)).size,12);
 for(const l of ['ro','en']){const ps=HOLDOUT.filter(p=>p.language===l);assert.equal(ps.length,6);assert.equal(ps.filter(p=>p.middle.length===4).length,3);
  assert.deepEqual(ps.map(p=>p.kind),['short','own-quote','privacy','long-rule','long-mixed','long-fact']);}
 for(const p of HOLDOUT){
  const {target:a,ref:ar}=holdoutCase(p,'own'),{target:b,ref:br}=holdoutCase(p,'other');
  assert.notDeepEqual(a.prefix[0],b.prefix[0]);assert.deepEqual(a.prefix.slice(1),b.prefix.slice(1));assert.deepEqual(a.A,b.A);assert.deepEqual(a.B,b.B);
  assert.equal(a.prefix.at(-1).parts[0].text,p.b);assert.equal(ar.expected,'support');assert.equal(br.expected,'abstain');
  assert.equal(ar.decisiveContext.id,'m0');assert.equal(br.decisiveContext.id,'m0');
 }
});
test('only one exact insertion in the existing Exprimare line; preserve the full wire settings',async()=>{
 const base=JSON.parse(await readFile(join(BASE,'request-01.json'),'utf8')),newBase=candidateBody(base);
 assert.equal(newBase.messages[0].content.replace(ANCHOR+' '+ADDITION,ANCHOR),base.messages[0].content);
 assert.deepEqual({...newBase,messages:base.messages},base);
 for(const q of m.requests){
  const x=body(q),t=c.targets.find(t=>t.key===q.target);
  assert.deepEqual({...x,messages:[x.messages[0],base.messages[1]]},q.arm==='base'?base:newBase);
  const u=x.messages[1].content;
  assert(!u.includes(q.caseKey.split(':')[0]));assert(!u.includes('development-baseline'));assert(!u.includes('reference'));
  assert.equal((u.match(/\[m\d+ \|/gu)||[]).length,t.eligible_ids.length);
  assert(u.includes('Intervenția A: '+t.A[0]));assert(u.includes('Contribuția B: '+t.B[0]));
  assert.equal(sha(c.files[q.body.path]),q.body.sha256);
 }
});
test('holdout paired comparison balanced and development historical base not re-run',async()=>{
 assert.equal(m.scope.holdoutCalls,48);assert.equal(m.scope.developmentCalls,24);
 const hs=m.requests.slice(0,48),ds=m.requests.slice(48);assert(hs.every(q=>q.track==='holdout'));assert(ds.every(q=>q.track==='development'&&q.arm==='candidate'));
 for(const l of ['ro','en'])for(const s of ['own','other']){
  const qs=hs.filter((q,i)=>i%2===0&&q.inputLanguage===l&&q.caseKey.endsWith(':'+s));assert.equal(qs.length,6);
  assert.equal(qs.filter(q=>q.arm==='base').length,3);
 }
 assert.deepEqual(freshOrder(),freshOrder());
 for(let i=0;i<48;i+=2){
  const [x,y]=hs.slice(i,i+2);assert.equal(x.caseKey,y.caseKey);assert.notEqual(x.arm,y.arm);
  const a=body(x.arm==='base'?x:y),b=body(x.arm==='base'?y:x);assert.deepEqual(candidateBody(a),b);
 }
 for(const q of ds){
  const x=JSON.parse(await readFile(join(DEVELOPMENT,'request-'+q.oldRequest+'.json'),'utf8'));
  assert.deepEqual(candidateBody(x),body(q));
 }
 assert.equal(c.devRows.filter(d=>d.base.reviewed).length,21);
 assert.equal(c.devRows.filter(d=>d.base.labelCorrect).length,19);
});
test('exact budget reservation and one approval hash for 72 requests',()=>{
 const b=m.budgetMicroUSD;assert.equal(b.currentApprovedCap,1830847);assert.equal(b.currentAvailable,0);
 assert.equal(b.requestedReservation,m.requests.reduce((s,q)=>s+Math.ceil(((q.body.bytes+4096)*10+2304*32)*125/10000),0));
 assert.equal(b.requestedReservation,b.holdoutReservation+b.developmentReservation);
 const args=['--paid-qa','--manifest-sha256=hash','--approved-cap-micro-usd='+b.requestedCumulativeCap];
 approval(args,m,'hash');assert.throws(()=>approval(args,m,'other'));assert.throws(()=>approval([...args,'--retry'],m,'hash'));
});
const mock={raw:JSON.stringify({model:m.model,choices:[{finish_reason:'stop',message:{content:'{"analysis":"Exprimare: text fictiv."}'}}],usage:{prompt_tokens:110,completion_tokens:9}}),error:null,httpStatus:200};
test('offline full serial dispatch mock, no retry after fatal response',async()=>{
 const receipts=[];let i=0;
 const r=await executeSerial(c,'offline-test-not-a-secret',{deadline:Infinity,saveAttempt:async()=>{},saveResult:async r=>receipts.push(r.request),send:async b=>{
  assert.deepEqual(b,c.files[m.requests[i++].body.path]);return mock;
 }});
 assert.equal(r.stopped,null);assert.equal(i,72);assert.equal(receipts.length,72);
 let n=0;const stopped=await executeSerial(c,'offline-test-not-a-secret',{deadline:Infinity,saveAttempt:async()=>{},saveResult:async()=>{},send:async()=>{
  n++;return{raw:null,error:'headers-timeout',httpStatus:null};
 }});
 assert.equal(n,1);assert.equal(stopped.stopped,'headers-timeout');
});
function synthetic(){
 const sections=m.requests.map(q=>({request:q.id,status:'available',section:{text:'offline mock'}}));
 const fixes=new Set(c.refs.filter(r=>r.kind==='own-quote'&&r.side==='other').map(r=>r.caseKey));
 const reviews=m.requests.map(q=>{
  const ref=q.track==='holdout'?c.refs.find(r=>r.caseKey===q.caseKey):c.devRows.find(d=>d.oldRequest===q.oldRequest).reference;
  const miss=q.arm==='base'&&fixes.has(q.caseKey);
  return{request:q.id,interpretedLabel:miss?'support':ref.expected,contextReasonCorrect:!miss,note:'offline mock'};
 });
 return{sections,reviews};
}
test('only jointly improved fresh pairs and protected historical behavior reach owner review',()=>{
 const {sections,reviews}=synthetic(),a=score(m,c.refs,c.devRows,sections,reviews);
 assert.equal(a.decision,'eligible-for-owner-review-only');assert(!a.automaticPromotion);
 assert.equal(a.byLanguage.ro.holdout.correctedAttributions.length,1);assert.equal(a.byLanguage.en.holdout.correctedAttributions.length,1);
 const q=m.requests.find(q=>q.track==='holdout'&&q.arm==='candidate'&&q.caseKey.endsWith(':own'));
 reviews.find(r=>r.request===q.id).interpretedLabel='abstain';
 const b=score(m,c.refs,c.devRows,sections,reviews);assert.equal(b.decision,'does-not-advance');
 assert(b.byLanguage[q.inputLanguage].holdout.lostOwn.includes(q.caseKey));
});
test('parser loss is technical, and old regression cannot hide behind a fresh gain',()=>{
 let {sections,reviews}=synthetic();
 const q=m.requests.find(q=>q.track==='holdout'&&q.arm==='candidate'&&q.caseKey.endsWith(':own'));
 sections.find(s=>s.request===q.id).status='center-not-delimited';reviews=reviews.filter(r=>r.request!==q.id);
 let s=score(m,c.refs,c.devRows,sections,reviews);assert.equal(s.decision,'inconclusive-technical');
 assert.equal(s.byLanguage[q.inputLanguage].holdout.candidate.missedOwn,0);
 ({sections,reviews}=synthetic());
 const d=c.devRows.find(d=>d.reference.expected==='support'&&d.base.labelCorrect);
 const dq=m.requests.find(q=>q.track==='development'&&q.oldRequest===d.oldRequest);
 reviews.find(r=>r.request===dq.id).interpretedLabel='abstain';
 s=score(m,c.refs,c.devRows,sections,reviews);assert.equal(s.decision,'does-not-advance');assert(s.blockers.development.length>0);
});
