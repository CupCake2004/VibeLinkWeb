import test from 'node:test';
import assert from 'node:assert/strict';
import {runAudit,fullReport,preview} from './report-claim-display-audit.mjs';
import {unanchored} from './freeze-claim-display-audit.mjs';

const a=await runAudit(),s=a.summary;
const find=(q,c)=>a.rows.find(r=>r.request===q&&r.center===c);
test('reproduces the 41 admitted sections, 46 anchors and historical classes',()=>{
 assert.equal(s.sections,41);assert.equal(s.anchors,46);
 assert.deepEqual(Object.values(s.byHistorical).map(r=>r.original),[19,10,5,7]);
 assert.equal(a.hist.decision,'inconclusive-technical');
 assert(a.rows.every(r=>r.originalDisplay===r.original.trim()&&r.claims.every(c=>c.judgment==='supported')));
});
test('coverage marks overlaps without filling missing characters',()=>{
 const text='abcDEFghi';const claims=[{n:1,locator:{start:1,end:4}},{n:2,locator:{start:3,end:6}}];
 assert.deepEqual(unanchored(text,claims).map(x=>x.text),['a','ghi']);
 for(const r of a.rows)for(const u of r.unanchored)assert.equal(r.original.slice(u.start,u.end),u.text);
});
test('display simulation uses exact raw substrings without rewriting or restoring context',()=>{
 assert.equal(s.displayedAnchors,30);assert.equal(s.displayedSections,30);
 for(const r of a.rows)for(const cl of r.simulation){
  const p=r.claims.find(c=>c.n===cl.n);
  assert(p.eligible);assert.equal(r.original.slice(p.locator.start,p.locator.end),cl.text);
 }
 assert(find('18','expression').simulation[0].text.includes('nu oferă'));
 assert(find('04','listening').simulation[0].text.includes('pare să ignore'));
 assert.equal(find('13','expression').simulation.length,0);
 assert.equal(find('40','expression').simulation.length,0);
});
test('removing the tail does not excuse a false verified anchor',()=>{
 const r=find('27','expression');assert(r.flags.wrong&&r.flags.gapRisk&&!r.flags.spill);
 assert(r.unanchored.some(g=>g.text.includes('își impune propria voință')));
 assert.equal(r.simulation.length,1);assert.equal(r.claims[0].quality,'F');
 const narrow=find('07','expression');assert(narrow.flags.spill&&narrow.flags.weak);
 assert(!narrow.simulation[0].text.includes('trăire proprie'));
});
test('cross-center content does not leak into the simulated display',()=>{
 const r=find('33','expression');assert(r.flags.mixed&&r.flags.spill);
 assert.equal(r.claims[1].quality,'X');assert(!r.claims[1].eligible);
 assert(!r.simulation[0].text.includes('clarificare'));
});
test('audit totals are claim-level and preserve separate abstention counts',()=>{
 assert.deepEqual(s.shownByQuality,{S:16,W:1,F:8,A:5,D:0,X:0});
 assert.equal(s.byHistorical.false.qualityShown.F,6);assert.equal(s.byHistorical['weak-correct'].qualityShown.F,2);
 assert.equal(s.causeCounts.gapRisk,8);assert.equal(s.problematicUnanchoredSpans,9);
 assert.equal(s.overlaps['wrong+weak'],2);
});
test('41 report entries and a diagnostic participant preview with eight visible centers',()=>{
 assert.equal((fullReport(a).match(/^## FRESH-/gmu)||[]).length,41);
 const v=preview(a,a.hist);
 for(const center of ['Claritate','Continuitate','Ascultare','Exprimare','Clarificare','Reflecție','Reciprocitate','Ritm'])assert(v.includes('### '+center));
 assert(v.includes('FRESH-RO-02 / P1'));assert(v.includes('Sugestii generale'));
});
