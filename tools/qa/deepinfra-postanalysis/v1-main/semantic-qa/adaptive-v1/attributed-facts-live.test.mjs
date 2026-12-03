import assert from 'node:assert/strict';
import test from 'node:test';
import {compile,assessAttributedReceipt,runAttributedWaves,matchesFactSchema,LIMITS} from './run-attributed-facts-pair.mjs';
import {diagnosePairCell,scoreAttributedComparison} from './attributed-facts-pair-review.mjs';
import {attributedCases,f,row,factResponse} from './attributed-facts-cases.mjs';
import {ruleQaCases} from './rule-v1-qa-cases.mjs';
import {heldProofCases} from './proof-fixtures.mjs';
import {FACT_SCHEMA,verifyFactResponse} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-qa.mjs';
import {QWEN} from '../../../../../../functions/postanalysis-adaptive/workflow.mjs';

const prepared=compile();
test('16 exact bodies, 8 pairs, four targets per language; only the format differs and memory is frozen',async()=>{
 const p=await prepared;
 assert.equal(p.slots.length,16);assert.equal(p.cases.length,8);
 for(const lang of ['ro','en'])assert.equal(p.cases.filter(c=>c.language===lang).length,4);
 assert(p.slots.some(q=>q.slot.lessonIds.length));
 assert.equal(p.cases.flatMap(c=>c.references).length,48);
 const msgs=xs=>xs.flatMap(c=>c.target.prefix.flatMap(m=>m.parts.map(x=>x.text.toLowerCase().trim())));
 const earlier=new Set(msgs([...attributedCases(),...ruleQaCases(),...heldProofCases()]));
 assert(msgs(p.cases).every(s=>!earlier.has(s)));
 for(let i=0;i<p.slots.length;i+=2){
  const [a,b]=p.slots.slice(i,i+2);
  assert.deepEqual(a.body.messages[1],b.body.messages[1]);
  assert.equal(a.slot.commonPromptSha256,b.slot.commonPromptSha256);assert.deepEqual(a.slot.lessonIds,b.slot.lessonIds);
  assert.equal(a.body.max_tokens,b.body.max_tokens);
  assert.equal(a.body.response_format.json_schema.schema.properties.observations.required.length,6);
  assert.equal(b.body.response_format.json_schema.schema.properties.observations.required.length,6);
  for(const q of [a,b])assert(q.c.references.every(r=>!JSON.stringify(q.body).includes(r.why)));
 }
});
test('the frozen relation-covered reference cases have a decisive literal control, including m0+m3',async()=>{
 const p=await prepared;
 for(const c of p.cases)for(const ref of c.references.filter(r=>r.relation)){
  let fs=ref.facts.map(m=>({role:m.author===c.target.author?'target':'context',messageId:m.id,author:m.author,fragment:m.text}));
  if(ref.relation==='changes-own-meaning'){
   const [{fragment,...item}]=fs;
   fs=fragment.split('; ').map((part,i)=>({...item,fragment:part,role:i?'revised-reading':'prior-reading'}));
  }
  const raw=factResponse({[ref.center]:row(ref.relation,ref.verdict,fs,ref.abstainReason??'none')});
  const r=verifyFactResponse(c.plan,c.target,raw).find(v=>v.center===ref.center);
  assert.equal(r.status,'confirmed',c.id+':'+ref.center);
 }
});
test('audit tells a correct verdict with short quote from missing historical anchor',async()=>{
 const p=await prepared,q=p.slots.find(s=>s.slot.key==='RO-PAL-facts');
 const ref=q.c.references.find(r=>r.center==='listening'), a=q.c.target.prefix[0].parts[0].text,b=q.c.target.prefix.at(-1).parts[0].text;
 const one=(anchors)=>diagnosePairCell(q,factResponse({listening:row('uses-offered-choice','support',anchors)}),ref);
 const short=one([f(0,a,'context'),f(3,'negru')]);
 assert.equal(short.verdictMatch,true);assert.equal(short.shortExcerptOnly,true);assert.equal(short.auto.status,'missing-evidence');
 const omitted=one([f(3,b)]);
 assert.equal(omitted.verdictMatch,true);assert.equal(omitted.shortExcerptBlocksCorrectVerdict,false);assert.equal(omitted.auto.status,'missing-evidence');
});
const envelope=(content,extra={})=>JSON.stringify({model:QWEN,choices:[{finish_reason:'stop',message:{content}}],
 usage:{prompt_tokens:900,completion_tokens:800},...extra});
test('receipt schema validation, unknown cost and model mismatch never cause retries',async()=>{
 const {slots}=await prepared,q=slots.find(p=>p.slot.arm==='facts'),raw=factResponse({});
 assert.equal(matchesFactSchema(FACT_SCHEMA,JSON.parse(raw)),true);
 assert.equal(assessAttributedReceipt(q,{raw:envelope(raw)}).schemaValid,true);
 assert.equal(assessAttributedReceipt(q,{raw:envelope('not-json')}).schemaValid,false);
 assert.equal(assessAttributedReceipt(q,{raw:envelope(raw,{usage:null})}).stop,'unknown-or-outside-reserved-usage');
 assert.equal(assessAttributedReceipt(q,{raw:envelope(raw,{choices:null})}).stop,'wrong-model-or-incomplete-response');
 const calls=[], marks=[], saved=[];
 const r=await runAttributedWaves({slots:slots.slice(0,4),prepareWire:q=>q.bytes,mark:s=>marks.push(s.key),
  send:async bytes=>{calls.push(bytes);assert.equal(marks.length,2);return {raw:null,error:'test-incomplete'};},
  save:(s,v)=>{saved.push(v);return {file:s.key};},clock:()=>100});
 assert.equal(calls.length,2);assert.equal(saved.length,2);assert.equal(r.notSent.length,2);
 let i=0;
 const stop=await runAttributedWaves({slots:slots.slice(0,2),prepareWire:q=>q.bytes,mark:()=>assert.fail(),send:()=>assert.fail(),
  save:()=>assert.fail(),clock:()=>i++?LIMITS.jobMs:0});
 assert.equal(stop.attempted.length,0);
});
test('review does not award credit to technically missing and refuses to advance with unreviewed approvals',()=>{
 const base={verdictMatch:true,code:{verdict:'support'},auto:{status:'confirmed'},technical:false,receiptState:'received-schema-valid',
  target:'mock-t1',center:'listening',language:'en',reference:{verdict:'support'}};
 const t={manifestSha256:'a',sealSha256:'b',rows:[{...base,key:'old',arm:'legacy',auto:{status:'not-evaluable-by-rules'}},
  {...base,key:'new',arm:'facts'}]};
 const yes={authorCorrect:true,fragmentRelevant:true,relationSupported:true,integral:true,reason:'author and quote support the relation'};
 const pending={...yes,integral:null};
 const grade=x=>scoreAttributedComparison(t,{manifestSha256:'a',sealSha256:'b',rows:[{key:'old',editorial:yes},{key:'new',editorial:x}]});
 assert.equal(grade(pending).advancesToFurtherQa,false);
 assert.equal(grade(yes).advancesToFurtherQa,true);
 t.rows[1].receiptState='not-sent';assert.throws(()=>grade(yes),/technical-or-unsent/);
});
