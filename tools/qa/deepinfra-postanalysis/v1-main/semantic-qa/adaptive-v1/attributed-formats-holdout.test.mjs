import assert from 'node:assert/strict';
import test from 'node:test';
import {A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {REQUIREMENTS} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-v2.qa.mjs';
import {materializeFormats,scoreFormatsSlot} from './run-attributed-formats-holdout.mjs';
import {attributedLiveCases} from './attributed-facts-live-cases.mjs';
import {matchesFactSchema} from './run-attributed-facts-pair.mjs';

const compiled=materializeFormats();
const pick=(slots,id,arm)=>slots.find(q=>q.slot.id===id&&q.slot.arm===arm);
const encode=(q,obs)=>JSON.stringify({version:q.body.response_format.json_schema.schema.properties.version.enum[0],observations:Object.fromEntries(SEMANTIC.map(c=>[c,
 obs[c]??{verdict:'abstain',abstainReason:'none',relation:'unestablished',facts:[]}]))});
const cite=(q,role,fragment)=>{const m=q.c.target.prefix.find(m=>m.id===(role==='context'?q.c.target.A[0]:q.c.target.B[0]));
 return {role,messageId:m.id,author:m.author,fragment:fragment??m.parts[0].text};};
const read=(q,center,raw,state='received-schema-valid')=>scoreFormatsSlot(q,raw,state).find(x=>x.center===center);

test('12 slots form counterbalanced matched pairs; rubrics, inputs, settings and retrieved memory are identical',async()=>{
 const {slots,evaluation}=await compiled;
 assert.equal(slots.length,12);assert.equal(evaluation.rows.length,6);assert(evaluation.rows.every(x=>x.references.length===6));
 const oldTexts=new Set(attributedLiveCases().map(c=>c.target.prefix.at(-1).parts[0].text));
 const shared=x=>({...x,response_format:null,messages:x.messages.slice(1)});
 for(let i=0;i<6;i++){
  const [a,b]=slots.slice(2*i,2*i+2),v1=a.slot.arm==='v1'?a:b,v2=a.slot.arm==='v2'?a:b;
  assert.equal(a.slot.id,b.slot.id);assert.equal(a.slot.arm,i%2?'v2':'v1');assert.equal(a.slot.commonPromptSha256,b.slot.commonPromptSha256);
  assert.deepEqual(shared(a.body),shared(b.body));assert.deepEqual(a.slot.lessonIds,b.slot.lessonIds);
  const prompt=v2.body.messages[0].content.replace(/\nRelații adăugate și dovada necesară: [^\n]+/u,'').replace('qa-attributed-facts-2','qa-attributed-facts-1');
  assert.equal(prompt,v1.body.messages[0].content);
  const newSchema=structuredClone(v2.body.response_format.json_schema.schema),oldSchema=v1.body.response_format.json_schema.schema;
  newSchema.properties.version.enum=[...oldSchema.properties.version.enum];
  for(const c of SEMANTIC){
   const r=newSchema.properties.observations.properties[c].properties;
   const old=oldSchema.properties.observations.properties[c].properties;
   const added=r.relation.enum.filter(a=>!old.relation.enum.includes(a));assert(added.every(a=>REQUIREMENTS[a].center===c));
   r.relation.enum=r.relation.enum.filter(a=>!added.includes(a));
   assert.deepEqual(r.facts.items.properties.messageId.enum,['m0','m1']);
  }
  assert.deepEqual(newSchema,oldSchema);
  const {prefix}=JSON.parse(a.body.messages[1].content);assert(!oldTexts.has(prefix.at(-1).text));
  assert(prefix.every(m=>!m.parts));assert(a.slot.reserveMicroUSD>0);
 }
});

test('verdict, type support and integral grounding are measured separately and unknown never votes',async()=>{
 const {slots}=await compiled;
 const q=pick(slots,'FX-EN-YARD-1','v2'), center='listening';
 const row=(facts,relation='uses-stated-information',verdict='support',abstainReason='none')=>({facts,relation,verdict,abstainReason});
 const goodRaw=encode(q,{[center]:row([cite(q,'context'),cite(q,'target')])});
 assert(matchesFactSchema(q.body.response_format.json_schema.schema,JSON.parse(goodRaw)));
 let x=read(q,center,goodRaw);
 assert.deepEqual([x.correctVerdict,x.relationSupported,x.integral,x.countsAsVote],[true,true,true,true]);
 x=read(q,center,encode(q,{[center]:row([cite(q,'context'),cite(q,'target','now I think the hexagon indicates closed.')])}));
 assert.deepEqual([x.correctVerdict,x.relationSupported,x.integral,x.countsAsVote],[true,true,false,false]);
 x=read(q,center,encode(q,{[center]:row([],'unestablished')}));
 assert.deepEqual([x.correctVerdict,x.relationSupported,x.unestablishedWellFormed,x.integral,x.countsAsVote],[true,null,true,false,false]);
 x=read(q,center,goodRaw,'invalid-schema');assert.equal(x.correctVerdict,true);assert.equal(x.integral,false);
 x=read(q,center,null,'not-sent');assert.equal(x.correctVerdict,null);assert.equal(x.unestablished,false);
 const reported=pick(slots,'FX-EN-LOCKER-2','v2');
 x=read(reported,'expression',encode(reported,{expression:row([],'unestablished','abstain',A0)}));
 assert.equal(x.correctVerdict,true);assert.equal(x.countsAsVote,false);
 const echo=pick(slots,'FX-EN-YARD-2','v2');
 x=read(echo,center,encode(echo,{[center]:row([cite(echo,'context'),cite(echo,'target')])}));
 assert.deepEqual([x.correctVerdict,x.relationSupported,x.integral,x.approved],[false,false,false,false]);
});

test('all relationship expectations can be independently validated by the verifier of the format that offers them',async()=>{
 const {slots}=await compiled;
 for(const q of slots){
  for(const ref of q.c.references)for(const {relation,roles} of ref.typed){
   const p=q.body.response_format.json_schema.schema.properties.observations.properties[ref.center].properties;
   if(!p.relation.enum.includes(relation))continue;
   const [before,after]=q.c.target.prefix.at(-1).parts[0].text.split('; ');
   const facts=roles.map(role=>cite(q,role,role==='prior-reading'?before:role==='revised-reading'?after:undefined));
   const r=read(q,ref.center,encode(q,{[ref.center]:{relation,verdict:ref.verdict,abstainReason:ref.abstainReason??'none',facts}}));
   assert.equal(r.integral,true,`${q.slot.key}/${ref.center}/${relation}: ${r.verifierStatus}`);
  }
 }
});
