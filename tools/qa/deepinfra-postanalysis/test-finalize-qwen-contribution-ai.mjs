import test from 'node:test';
import assert from 'node:assert/strict';
import {load,build,supplement} from './finalize-qwen-contribution-ai.mjs';
import {frozen} from './probe-qwen-contribution-base.mjs';
import {evaluate} from './qwen-contribution-report.mjs';
import {build as synthesis,report} from './write-qwen-contribution-synthesis.mjs';
import {readFile} from 'node:fs/promises';
import {RUN} from './probe-qwen-contribution-base.mjs';
const ready=load().then(build);
test('all42 envelopes and stored text replay exactly, with unchanged manifest and no network dispatch',async()=>{
 const x=await ready;assert.equal(x.c.results.length,42);assert(x.c.results.every(r=>r.usableAnalysis));assert.equal(x.c.manifestSha,'daa3cbf892eb593512da2d44963847a0db7d9a4796137d9012e2de6e800118ae');
 assert.equal((await frozen()).manifestSha,x.c.manifestSha);
});
test('252 editorial spans partition original strings exactly and never recover41 runtime gaps',async()=>{
 const x=await ready;assert.equal(x.manual.length,252);assert.equal(x.manual.filter(m=>m.manualOnly).length,41);
 for(const r of x.c.results)assert.equal(x.manual.filter(m=>m.target===r.target).map(m=>m.text).join(''),r.analysis);
 assert.equal(x.rows.filter(r=>r.arm==='qwen'&&r.text!==null).length,211);assert.equal(x.review.sections.filter(s=>s.id.startsWith('qwen:')&&s.claims.length===0).length,41);
});
test('every automatically assigned character inspected once, mixed-center tails cannot recover missing events',async()=>{
 const x=await ready;
 for(const row of x.rows.filter(r=>r.arm==='qwen'&&r.text!==null))assert.equal(x.review.sections.find(s=>s.id===row.id).claims.map(cl=>cl.text).join(''),row.text);
 for(const cl of x.comparison.claims.filter(cl=>cl.arm==='qwen'&&cl.semanticCenter!==cl.center)){assert.equal(cl.kind,'generality');assert.equal(cl.evidenceRelevant,false);}
 assert.equal(x.comparison.events.find(e=>e.arm==='qwen'&&e.id==='CA-NEW-RO-01:t8:expression').status,'unavailable');
});
test('baseline review byte-content preserved, missing fields not converted into abstention',async()=>{
 const x=await ready;
 for(const f of ['sections','events','sequences'])assert.deepEqual(x.review[f].filter(r=>f==='sections'?r.id.startsWith('base:'):r.arm==='base'),x.c.baselineReview[f]);
 const s=supplement(x);assert.equal(s.base.recovered,132);assert.equal(s.qwen.recovered,118);assert.equal(s.qwen.unavailable,20);assert.equal(s.base.unavailable,1);
 assert.equal(x.comparison.pairedCellIds.length,209);assert.equal(x.comparison.pairedEventIds.length,126);
});
test('wrong ownership and contradictory clarification remain explicit, not repaired or chosen favorably',async()=>{
 const x=await ready,s=supplement(x);assert.equal(s.qwen.attributionErrors,2);assert.equal(s.conflicts.length,2);assert.equal(s.qwen.falseAssertions,33);
 const arun=x.comparison.claims.find(cl=>cl.arm==='qwen'&&cl.target==='CA-NEW-EN-01:t7'&&cl.center==='expression');assert.equal(arun.actorAndSourceCorrect,false);assert.equal(arun.correct,false);
 assert.equal(x.comparison.events.find(e=>e.arm==='qwen'&&e.id==='CA-NEW-RO-01:t10:repair').status,'partial');
 assert.equal(x.comparison.decision.advance,false);assert.equal(x.comparison.decision.status,'inconclusive-technical');
});
test('future reviewer evidence, retroactive baseline edits, and incomplete inspection fail validation',async()=>{
 const x=await ready;
 for(const mutate of [r=>{r.sections.find(s=>s.id.startsWith('qwen:')&&s.claims.length).claims[0].messageIds=['future-message'];},r=>{r.sections[0].note='rewrite history';},r=>{r.sections.find(s=>s.id.startsWith('qwen:')).allAssertionsInspected=false;}]){
  const r=structuredClone(x.review);mutate(r);assert.throws(()=>evaluate(x.c,x.rows,r));
 }
});
test('final narrative and paired summaries reproduce saved artifacts without inference or reselection',async()=>{
 const z=await synthesis();assert.equal(await readFile(RUN+'/offline-report-1/final-report.md','utf8'),report(z));
 assert.deepEqual(z.data.common.map(m=>m.recovered),[114,118]);assert.deepEqual(z.data.common.map(m=>m.falseAssertions),[21,32]);assert.deepEqual(z.data.withoutDisputes.map(m=>m.recovered),[113,116]);
 assert.equal(z.data.manualDiagnostics.recovered,137);assert.equal(z.data.technical.qwenSections,211);assert.equal(z.data.decision.advance,false);
});
test('both models remain unfiltered for eight participants and all eight centers with unchanged structural facts',async()=>{
 const z=await synthesis();assert.equal(z.views.length,16);
 for(const p of z.views){assert.equal(Object.keys(p.centers).length,8);assert.equal(p.productScoresEnabled,false);for(const k of ['reciprocity','rhythm']){assert.equal(p.centers[k].syntheticTimes,true);assert.equal(p.centers[k].score,null);}
  for(const k of ['clarity','continuity','listening','expression','repair','reflection'])for(const r of p.centers[k].records){assert.equal(r.text,z.x.claims.find(cl=>cl.arm===p.arm&&cl.target===r.target&&cl.center===k)?.text===undefined?null:z.c.baselineSections.find(s=>p.arm==='base'&&s.target===r.target&&s.center===k)?.text??z.c.results.find(q=>q.target===r.target).parsed.sections[k].fragments[0].text);}
 }
});
