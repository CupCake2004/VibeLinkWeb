import assert from 'node:assert/strict';
import test from 'node:test';
import {materialize,withLocatorGuidance,ID_RULE,RELATION_RULE,locatorAudit,executeLocators} from './run-attributed-facts-locators.mjs';
import {verifyFactResponse} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-qa.mjs';
import {matchesFactSchema,LIMITS} from './run-attributed-facts-pair.mjs';
import {QWEN} from '../../../../../../functions/postanalysis-adaptive/workflow.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {factResponse,row,f} from './attributed-facts-cases.mjs';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {source} from './witness-controls.mjs';

const compiled=materialize();
test('4 original targets, all 6 centers, exact memory; grammar lists only current eligible message IDs',async()=>{
 const p=await compiled;
 assert.equal(p.slots.length,4);assert.equal(p.evaluation.baseline.length,24);
 assert.deepEqual(p.slots.map(q=>q.slot.language),['ro','en','ro','en']);
 for(const q of p.slots){
  const prev=p.previous.slots.find(x=>x.slot.sha256===q.slot.parentRequestSha256);assert(prev);
  const before=JSON.parse(prev.body.messages[1].content),after=JSON.parse(q.body.messages[1].content);
  assert.deepEqual({...before,prefix:undefined},{...after,prefix:undefined});
  assert(q.body.messages[0].content.startsWith(prev.body.messages[0].content));
  assert(q.body.messages[0].content.includes(ID_RULE));assert(q.body.messages[0].content.includes(RELATION_RULE));
  assert.deepEqual(q.slot.lessonIds,prev.slot.lessonIds);
  for(const k of ['model','max_tokens','temperature','top_p','n','stream'])assert.equal(q.body[k],prev.body[k]);
  const sch=q.body.response_format.json_schema.schema;
  assert.deepEqual(sch.properties.observations.required,SEMANTIC);
  for(const c of SEMANTIC)assert.deepEqual(sch.properties.observations.properties[c].properties.facts.items.properties.messageId.enum,q.c.target.eligibleIds);
  assert(after.prefix.every((m,i)=>m.id===before.prefix[i].id&&m.text===before.prefix[i].parts.map(x=>x.text).join('\n')&&!Object.hasOwn(m,'parts')));
  assert(!/\bp\d+-\d+\b/u.test(q.body.messages[1].content));
  assert(q.c.references.every(r=>!JSON.stringify(q.body).includes(r.why)));
 }
});
test('multipart input keeps original text and excludes a future ID',async()=>{
 const p=await compiled,plan=prepareDirect(source('locators-dev','ro',[['Fragmentul 1.','Fragmentul 2.'],'Am înțeles.','Mesaj ulterior.']));
 const target=plan.targets[1],body=withLocatorGuidance({...p.slots[0],c:{plan,target}});
 assert.equal(JSON.parse(body.messages[1].content).prefix[0].text,'Fragmentul 1.\nFragmentul 2.');
 const prop=body.response_format.json_schema.schema.properties.observations.properties.listening.properties.facts.items.properties.messageId;
 assert.deepEqual(prop.enum,['m0','m1']);assert(!prop.enum.includes('m2'));assert(!prop.enum.includes('p0-0'));
});
test('unchanged adapter rejects reverse order and part IDs even if the literal fragment is correct',async()=>{
 const p=await compiled,q=p.slots[0],{plan,target}=q.c;
 const a=target.prefix[0].parts[0].text,b=target.prefix.at(-1).parts[0].text;
 const good=[f(0,a,'context'),f(3,b)];
 const results=fs=>{
  const r=row('uses-offered-choice','support',fs), raw=factResponse({listening:r});
  return {audit:locatorAudit(q,r),schema:matchesFactSchema(q.body.response_format.json_schema.schema,JSON.parse(raw)),
   verified:verifyFactResponse(plan,target,raw).find(x=>x.center==='listening')};
 };
 const o=results(good);assert.equal(o.schema,true);assert.equal(o.audit.ordered,true);assert.equal(o.verified.status,'confirmed');
 const reverse=results(good.toReversed());assert.equal(reverse.schema,true);assert.equal(reverse.audit.ordered,false);
 assert.equal(reverse.verified.reason,'wrong-source-order');
 const part=results([{...good[0],messageId:target.prefix[0].parts[0].id},good[1]]);
 assert.equal(part.schema,false);assert.equal(part.audit.ordered,null);assert.equal(part.verified.reason,'id-outside-eligible-prefix');
});
test('a generated schema-invalid response is retained; provider overload stops without retry',async()=>{
 const {slots}=await compiled,marks=[],results=[];let sends=0;
 const r=await executeLocators({slots,limits:{...LIMITS,jobMs:1610000},prepareWire:q=>q.bytes,clock:()=>1,
  mark:q=>marks.push(q.key),send:async()=>{
   ++sends;assert.equal(marks.length,sends);
   return sends===1?{raw:JSON.stringify({model:QWEN,choices:[{finish_reason:'stop',message:{content:'not json'}}],
    usage:{prompt_tokens:1100,completion_tokens:650}})}:
    {raw:JSON.stringify({error:{code:'engine_overloaded'}}),httpStatus:429,error:'provider-http-429'};
  },save:(s,v)=>{results.push(v);return {file:s.key};}});
 assert.equal(sends,2);assert.equal(r.notSent.length,2);assert.equal(r.stop,'engine_overloaded');
 assert.equal(results[0].inferenceReturned,true);assert.equal(results[0].schemaValid,false);
});
