import assert from 'node:assert/strict';
import test from 'node:test';
import {withV2VerdictFirst} from './attributed-v2-verdict-first.mjs';
import {matchesFactSchema} from './run-attributed-facts-pair.mjs';
import {materializeVerdictFirst,scoreVerdictFirstSlot,compareVerdictFirst,verdictFirstStats} from './run-attributed-verdict-first-holdout.mjs';

const plan=materializeVerdictFirst();
const unknown=verdict=>({verdict,abstainReason:'none',relation:'unestablished',facts:[]});
function witness(q,mutate){
 const {target,references}=q.c;
 const b=target.prefix.at(-1),a=target.prefix[0],[prior,revised]=b.parts[0].text.split('; ');
 const observations=Object.fromEntries(references.map(ref=>{
  const spec=ref.typed[0],facts=spec?.roles.map(role=>{
   const m=role==='context'?a:b,fragment=role==='prior-reading'?prior:role==='revised-reading'?revised:m.parts[0].text;
   return {messageId:m.id,author:m.author,role,fragment};
  })??[];
  const o={verdict:ref.verdict,abstainReason:ref.abstainReason??'none',relation:spec?.relation??'unestablished',facts};
  return [ref.center,mutate?.(ref.center,o)??o];
 }));
 return JSON.stringify({version:'qa-attributed-facts-2',observations});
}

test('12 slots paired with identical V2 schema, model, parameters, transcript and memory; only the exact approved instruction changes',async()=>{
 const {p,slots,evaluation}=await plan;
 const old=new Set(p.slots.map(s=>s.c.target.prefix.at(-1).parts[0].text));
 assert.equal(slots.length,12);assert.equal(evaluation.rows.length,6);assert(evaluation.rows.every(x=>x.references.length===6));
 assert.equal(new Set(slots.map(x=>x.slot.sha256)).size,12);
 for(let i=0;i<6;i++){
  const pair=slots.slice(2*i,2*i+2),before=pair.find(s=>s.slot.arm==='before'),after=pair.find(s=>s.slot.arm==='after');
  assert.equal(pair[0].slot.arm,i%2?'after':'before');
  assert.equal(before.slot.id,after.slot.id);assert.deepEqual(before.slot.lessonIds,after.slot.lessonIds);
  assert.equal(before.slot.prefixSha256,after.slot.prefixSha256);
  assert.deepEqual({...before.body,messages:[after.body.messages[0],before.body.messages[1]]},after.body);
  assert.deepEqual(withV2VerdictFirst(before.body),after.body);
  assert(!old.has(before.c.target.prefix.at(-1).parts[0].text));
  assert.equal(before.body.response_format.json_schema.name,'qa_attributed_facts_2');
 }
});

test('both formats confirm grounded support/counter; correct unknown has no vote, and errors hidden in unknown are counted',async()=>{
 const {slots}=await plan;
 for(const q of slots){
  const raw=witness(q),result=scoreVerdictFirstSlot(q,raw,'received-schema-valid');
  assert(matchesFactSchema(q.body.response_format.json_schema.schema,JSON.parse(raw)));
  for(const row of result){
   assert.equal(row.correctVerdict,true);
   assert.equal(row.integral,Boolean(row.reference.typed.length),`${q.slot.key}:${row.center}`);
   assert.equal(row.countsAsVote,Boolean(row.reference.typed.length));
  }
 }
 const pick=id=>slots.find(x=>x.slot.arm==='after'&&x.slot.id===id);
 const c=(q,raw,center,state='received-schema-valid')=>scoreVerdictFirstSlot(q,raw,state).find(x=>x.center===center);
 const unclear=pick('VF-RO-LISTA'),grounded=pick('VF-RO-COLOR');
 const wrong=c(unclear,witness(unclear,center=>center==='clarity'?unknown('support'):null),'clarity');
 assert.equal(wrong.unknownWrong,true);assert.equal(wrong.unknownJustified,false);assert.equal(wrong.countsAsVote,false);
 const omitted=c(grounded,witness(grounded,center=>center==='listening'?unknown('counter'):null),'listening');
 assert.equal(omitted.correctVerdict,true);assert.equal(omitted.unknownOmitted,true);assert.equal(omitted.countsAsVote,false);
 const missing=c(grounded,null,'listening','not-sent'),summary=verdictFirstStats([wrong,omitted,missing]);
 assert.deepEqual([summary.withoutVote,summary.verifiedCoverage,summary.technical,summary.unknownWrong,summary.unknownOmitted],[3,0,1,1,1]);
});

test('gate detects repair versus non-reproduction, and does not let newly unestablished cover a lost confirmation',async()=>{
 const {slots}=await plan;
 const scored=change=>slots.flatMap(q=>scoreVerdictFirstSlot(q,witness(q,(center,row)=>change(q.slot,center,row)),'received-schema-valid'));
 const beforeWrong=(slot,center)=>slot.id==='VF-RO-PHOTO'&&slot.arm==='before'&&center==='clarity'?unknown('counter'):null;
 let p=compareVerdictFirst(scored(beforeWrong),true);
 assert.equal(p.passes,true);assert.equal(p.regressionReproduced,true);
 assert.deepEqual(p.changed.correctVerdictGains,['VF-RO-PHOTO:clarity']);
 p=compareVerdictFirst(scored(()=>null),true);assert.equal(p.passes,false);assert.equal(p.regressionReproduced,false);
 p=compareVerdictFirst(scored((slot,c)=>slot.arm==='after'&&slot.id==='VF-RO-COLOR'&&c==='listening'?unknown('counter'):beforeWrong(slot,c)),true);
 assert.equal(p.passes,false);assert.equal(p.gates.noNewHiding,false);
 assert.deepEqual(p.changed.integralLosses,['VF-RO-COLOR:listening']);assert.deepEqual(p.changed.newUnknownOmitted,p.changed.integralLosses);
});
