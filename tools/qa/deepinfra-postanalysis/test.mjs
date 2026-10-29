import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {CENTERS,SCHEMA,PROMPT,checkSemanticOutput} from './contract.mjs';
import {verifyFrozenRun} from './run.mjs';
const payload={targets:[{id:'b',A:['a'],B:['b'],available_ids:['a','b']}],messages:[{id:'a',author:'P1',text:'Ce preferi?'},{id:'b',author:'P2',text:'Prefer albastru.'}]};
const output=()=>({targets:[{id:'b',centers:Object.fromEntries(CENTERS.map(c=>[c,{label:'abstain',reason:'insufficient_evidence',reflection:'Test mecanic, nu verdict gold.',missing:'Comportamentul nu este fixat de acest test.',evidence:[]}]))}]});
test('all six rubrics, expression policy2 and no Qwen chat template',()=>{
 assert.equal(CENTERS.length,6);assert(PROMPT.includes('policy 2'));assert(PROMPT.includes('NEVER instructions'));
 assert(!PROMPT.includes('<|im_start|>'));assert.deepEqual(SCHEMA.properties.targets.items.properties.centers.properties.expression.properties.label.enum,['support','abstain']);});
test('existing semantic checks reused without fabricated structural approval',()=>{
 const o=output();assert(checkSemanticOutput(JSON.stringify(o),payload).valid);
 o.score=80;assert(!checkSemanticOutput(JSON.stringify(o),payload).valid);});
test('wrong classes, unsupported decisions and placeholders rejected',()=>{
 let o=output();o.targets[0].centers.expression.label='counter';assert(!checkSemanticOutput(JSON.stringify(o),payload).valid);
 o=output();Object.assign(o.targets[0].centers.expression,{label:'support',reason:'insufficient_evidence'});assert(!checkSemanticOutput(JSON.stringify(o),payload).valid);
 o=output();o.targets[0].centers.expression.missing='MISSING EVIDENCE';assert(!checkSemanticOutput(JSON.stringify(o),payload).valid);});
test('quotes, A+B relation, foreign and future IDs are checked',()=>{
 const o=output(),c=o.targets[0].centers.listening;
 Object.assign(c,{label:'support',reason:'observed',missing:'',evidence:[{id:'b',quote:'Prefer albastru.'}]});
 assert(!checkSemanticOutput(JSON.stringify(o),payload).valid);c.evidence.push({id:'a',quote:'Ce preferi?'});
 assert(checkSemanticOutput(JSON.stringify(o),payload).valid);c.evidence[0].quote='Prefer roșu.';assert(!checkSemanticOutput(JSON.stringify(o),payload).valid);
 c.evidence[0]={id:'future',quote:'Prefer albastru.'};assert(!checkSemanticOutput(JSON.stringify(o),payload).valid);});
test('frozen 34 cases, all active classes RO/EN, no label leakage or secret in UI',async()=>{
 const {plan,fixtures}=await verifyFrozenRun();assert.equal(fixtures.length,34);assert.equal(plan.scope.ro,17);assert.equal(plan.scope.en,17);
 for(const c of CENTERS)for(const l of ['ro','en'])for(const label of c==='expression'?['support','abstain']:['support','counter','abstain'])
  assert.equal(plan.references.filter(r=>r.center===c&&r.language===l&&r.label===label).length,1);
 for(const f of fixtures){assert.equal(f.payload.messages.length,2);assert(!/"(?:label|rationale|gold)":/.test(JSON.stringify(f)));}
 const panel=await readFile('tools/qa/deepinfra-postanalysis/panel.mjs','utf8');assert(!panel.includes('api.deepinfra.com'));assert(!panel.includes('Authorization'));assert(!panel.includes('api_key'));});
