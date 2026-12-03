import assert from 'node:assert/strict';
import test from 'node:test';
import {compareTrial} from '../evaluate.mjs';
import {MEMORY} from '../memory.mjs';
import {retrieveInputs,developmentAudit,buildSituational,groupComparisons} from './retrieval-experiment.mjs';
import {DEVELOPMENT,devPlan} from './retrieval-dev.mjs';
import {RETRIEVAL,retrieve,requestWithRetrieval,situationTypes} from './situational-retrieval.mjs';
import {proxyTokens} from './retrieval-tokens.mjs';

const src=await retrieveInputs(),p=await buildSituational(src);

test('old archive diagnosis reproduces all 32 bodies and separates no-match from same-center pruning',()=>{
 assert.equal(p.selection.legacyExposed,5);assert.equal(p.selection.legacy.length,16);
 assert.deepEqual(p.selection.reasons,{
  'cm2-ro-listening-context':{'no-exact-tag-match':7,'same-center':1},
  'cm3-en-sense-versus-rupture':{'no-exact-tag-match':7,'same-center':1},
  'cm3-en-specific-refusal':{'same-center':4,'no-exact-tag-match':4},
 });
 assert(p.selection.legacy.some(r=>r.arms.some(a=>a.trace.some(t=>t.reason==='top-k'))));
});

test('separate developmental relevance check rejects filler on both libraries, including all negative controls',()=>{
 const dev=developmentAudit(src.candidate);
 assert.equal(dev.developmentCases.length,20);assert.equal(dev.rows.length,80);
 assert.deepEqual(Object.values(dev.summary).map(x=>[x.lexical.covered,x.situation.covered,x.lexical.irrelevant,x.situation.irrelevant]),
  [[12,15,19,0],[14,16,21,0]]);
 assert(dev.rows.filter(r=>r.emptyControl&&r.method==='situation').every(r=>r.selected.length===0&&r.extraProxyTokens===0));
 for(const row of dev.rows)assert.equal(row.selected.reduce((a,s)=>a+s.marginalProxyTokens,0),row.extraProxyTokens);
 const target=(id)=>dev.rows.find(r=>r.target==='CM-RET-DEV-'+id&&r.arm==='candidate'&&r.method==='situation');
 for(const [id,lesson] of [['RO-01','cm2-ro-listening-context'],['EN-02','cm3-en-sense-versus-rupture'],['EN-03','cm3-en-specific-refusal']])
  assert(target(id).selected.some(s=>s.id===lesson&&s.relevant));
});

test('one shared context cap in both arms; only the memory system supplement can differ',()=>{
 assert.equal(p.parts.length,32);assert.equal(p.selection.exposed.length,4);assert.equal(p.selection.identical.length,12);
 for(let i=0;i<p.parts.length;i+=2){
  const [x,y]=p.parts.slice(i,i+2);assert.equal(x.slot.target,y.slot.target);
  const strip=({messages:[_system,user],...opts})=>({user,opts});
  assert.deepEqual(strip(JSON.parse(x.bytes)),strip(JSON.parse(y.bytes)));
  for(const item of [x,y]){
   const s=item.slot;assert(s.extraProxyTokens<=RETRIEVAL.maxExtraProxyTokens&&s.inputGuard<=RETRIEVAL.maxInputGuard);
   assert(s.selected.length<=3);assert.equal(new Set(s.selected.map(z=>z.center)).size,s.selected.length);
   assert.equal(JSON.parse(item.bytes).messages.length,2);
  }
 }
 const all=new Set(p.parts.filter(x=>x.slot.arm==='memory').flatMap(x=>x.slot.selected.map(l=>l.id)));
 assert(all.has('cm3-en-sense-versus-rupture'));assert(all.has('cm3-en-specific-refusal'));assert(!all.has('cm2-ro-listening-context'));
});

test('capacity zero sends no lesson; routing ignores a future message and the token proxy is normalizer-stable',()=>{
 const d=DEVELOPMENT[0],{plan,target}=devPlan(d),a=retrieve(plan,target,src.candidate,{bodyLimit:0});
 assert.equal(a.packed.length,0);assert.equal(a.extraProxyTokens,0);
 assert.equal(proxyTokens(''),0);assert.equal(proxyTokens('claritate şi abstinență'.normalize('NFD')),proxyTokens('claritate şi abstinență'));
 const poison=structuredClone(plan);
 poison.targets[0].prefix.push({id:'future',author:'P2',parts:[{text:'Do you mean this or that?'}]});
 assert.deepEqual(situationTypes(poison,poison.targets[0]),situationTypes(plan,plan.targets[0]));
 const seed=requestWithRetrieval(plan,target,MEMORY),candidate=requestWithRetrieval(plan,target,src.candidate);
 assert(seed.extraProxyTokens>0&&candidate.extraProxyTokens>0);
});

test('same and different wire groups are counted apart for all six semantic centers and eight displays',()=>{
 const r=compareTrial(p.v,{control:new Map(),memory:new Map()},{control:new Map(),memory:new Map()});
 const g=groupComparisons(r,p.selection);
 assert.equal(g['different-lessons'].byArm.control.total.planned,24);
 assert.equal(g.identical.byArm.memory.total.planned,72);
 assert(r.display.reference.every(x=>Object.keys(x.centers).length===8));
 assert.equal(r.productActivation,false);
});
