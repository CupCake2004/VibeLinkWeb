import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {PAIRS,caseFor} from './expression-context-pairs-fixtures.mjs';
import {assemble,approval,expressionSection,shuffledCases} from './probe-expression-context-pairs.mjs';
import {RUN as BASE,executeSerial} from './probe-fresh-paired-eight.mjs';
import {scorePairs} from './score-expression-context-pairs.mjs';
import {sha} from './prepare-paired-details.mjs';

const c=await assemble(),m=c.manifest;
test('12 distinct scenarios, two of each contrast in each language, same B bytes',()=>{
 assert.equal(PAIRS.length,12);assert.equal(new Set(PAIRS.map(p=>p.topic)).size,12);
 for(const l of ['ro','en'])for(const k of ['rule','fact','other-person'])assert.equal(PAIRS.filter(p=>p.language===l&&p.contrast===k).length,2);
 for(const p of PAIRS){
  const a=caseFor(p,'own'),b=caseFor(p,'other'),aa=a.target.prefix,bb=b.target.prefix;
  assert.deepEqual(aa.at(-1),bb.at(-1));
  assert.equal(aa.filter((m,i)=>m.parts[0].text!==bb[i].parts[0].text).length,1);
  assert.deepEqual([a.reference.expected,b.reference.expected],['support','abstain']);
  for(const x of [a,b]){assert.equal(x.target.prefix.at(-1).id,x.reference.reply.id);assert(x.target.eligible_ids.includes(x.reference.decisiveContext.id));}
 }
 assert.equal(PAIRS.filter(p=>p.history&&p.own===p.other).length,2);
});
test('balanced order within language, deterministic, no adjacent mates',()=>{
 const f=shuffledCases(),g=shuffledCases();assert.deepEqual(f,g);assert.equal(f.length,24);
 for(const l of ['ro','en'])for(const arm of ['own','other'])assert.equal(f.slice(0,12).filter(x=>x.reference.language===l&&x.reference.side===arm).length,3);
 for(const p of PAIRS){const ids=f.map((x,i)=>x.reference.pair===p.id?i:null).filter(i=>i!==null);assert(ids[1]-ids[0]>=7);}
});
test('exact generator body, schema and prompt preserved except new conversation text',async()=>{
 const base=JSON.parse(await readFile(join(BASE,'request-01.json'),'utf8'));
 for(const [i,q]of m.requests.entries()){
  const b=c.files[q.body.path],x=JSON.parse(b),r=c.references[i],t=c.targets[i],u=x.messages[1].content;
  assert.deepEqual({...x,messages:[x.messages[0],base.messages[1]]},base);
  assert.equal(u.split('</conversatie>\n\n')[1],base.messages[1].content.split('</conversatie>\n\n')[1]);
  assert(!u.includes(r.pair));assert(!u.includes(r.explanationRequired));
  assert(u.includes('Conversație fictivă încheiată: SCENA-QA'));
  assert(u.includes('Intervenția A: '+t.A[0]));assert(u.includes('Contribuția B: '+t.B[0]));
  assert.equal((u.match(/\[m\d+ \|/gu)||[]).length,t.eligible_ids.length);assert(u.includes(r.reply.quote));
  assert.equal(sha(b),q.body.sha256);
 }
});
test('per-call cap from exact bytes; only explicit new cap and manifest digest authorize',()=>{
 const b=m.budgetMicroUSD;assert.equal(b.priorReserved,1778173);assert.equal(b.currentAvailable,0);assert.equal(b.requestedCumulativeCap,b.priorReserved+b.requestedReservation);
 assert.equal(b.requestedReservation,m.requests.reduce((n,q)=>n+Math.ceil(((q.body.bytes+4096)*10+2304*32)*125/10000),0));
 const args=['--paid-qa','--manifest-sha256=abc','--approved-cap-micro-usd='+b.requestedCumulativeCap];
 approval(args,m,'abc');assert.throws(()=>approval(args,m,'def'));assert.throws(()=>approval([...args,'--retry'],m,'abc'));
});
const reply=()=>({raw:JSON.stringify({model:m.model,choices:[{finish_reason:'stop',message:{content:JSON.stringify({analysis:'Exprimare: text fictiv de test.'})}}],usage:{prompt_tokens:100,completion_tokens:12}}),error:null,httpStatus:200});
test('24 independent exact requests under offline mock and parser stays v2',async()=>{
 let n=0;const saved=[];
 const r=await executeSerial(c,'mock-secret-not-real',{deadline:Infinity,saveAttempt:async()=>{},saveResult:async r=>saved.push(r),send:async b=>{
  assert.deepEqual(b,c.files[m.requests[n++].body.path]);return reply();
 }});
 assert.equal(r.stopped,null);assert.equal(n,24);assert.equal(saved.length,24);
 assert(saved.every((r,i)=>expressionSection(r,c.targets[i]).status==='available'));
});
test('transport stop saves failure and never retries',async()=>{
 let n=0,saved=0;
 const r=await executeSerial(c,'mock-secret-not-real',{deadline:Infinity,saveAttempt:async()=>{},saveResult:async()=>saved++,send:async()=>{
  n++;return{raw:null,httpStatus:null,error:'headers-timeout'};
 }});
 assert.equal(n,1);assert.equal(saved,1);assert.equal(r.stopped,'headers-timeout');
});
test('pair credit needs both verdicts and both contextual explanations',()=>{
 const secs=c.references.map(r=>({request:r.request,status:'available',section:{text:'mock'}})),rows=c.references.map(r=>({request:r.request,interpretedLabel:r.expected,contextReasonCorrect:true,note:'offline mock'}));
 assert.equal(scorePairs(c.references,secs,rows).total.fullyResolvedPairs,12);
 rows[0].contextReasonCorrect=false;assert.equal(scorePairs(c.references,secs,rows).total.fullyResolvedPairs,11);
 assert.equal(scorePairs(c.references,secs,rows).total.correctVerdictWrongReason,1);
 const a=c.references.findIndex(r=>r.side==='own'),b=c.references.findIndex(r=>r.side==='other');
 rows[a].interpretedLabel='abstain';rows[b].interpretedLabel='support';
 const s=scorePairs(c.references,secs,rows);assert.equal(s.total.missedOwn,1);assert.equal(s.total.falseOwnBySource[c.references[b].contrast],1);
 secs[0].status='center-not-delimited';rows.shift();
 const u=scorePairs(c.references,secs,rows);assert.equal(u.total.unavailable,1);assert.equal(u.total.reviewablePairs,11);
});
