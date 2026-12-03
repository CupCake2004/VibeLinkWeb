import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {build,pairBehaviors,reviewedDirection,agreementAnalysis,markdown,PATHS} from './close-jarvis-complementarity-offline.mjs';
import {sha} from './prepare-paired-details.mjs';

const {result:x,originals}=await build();
test('closure revalidates exact recorded requests and real MCP trace; not six tool sessions',()=>{
 assert.deepEqual([x.technical.validJSONFinals,x.technical.conditionMet,x.technical.failedCondition,x.technical.endpointGenerations,x.technical.toolExecutions],[6,1,5,7,1]);
 assert.equal(x.technical.rawSections,35);assert.equal(x.technical.eligibleMechanismCells,6);assert(x.technical.internalCause.startsWith('UNKNOWN'));
 assert.equal(x.session05.target,'CA-NEW-RO-01:t10');assert.deepEqual(x.session05.toolResult.ids,['m9','m10']);
});
test('new semantic review is limited to eligible session05 and preserved source spans',()=>{
 assert.equal(x.session05.rows.length,6);assert.equal(x.session05.author,'P1');
 for(const row of x.session05.rows){const r=row.required;assert.equal(x.session05.rawAnalyses.required.slice(r.sourceFragment.start,r.sourceFragment.end),r.text);assert.equal(sha(x.session05.rawAnalyses.required),r.sourceAnalysisSha256);}
 assert.equal(x.session05.rows.map(r=>r.required.text).join(''),x.session05.rawAnalyses.required);
});
test('base and optional grades stay identical to their preserved original review',async()=>{
 const old=JSON.parse(await readFile(join(PATHS.optional,'offline-report-1/review-completed-ai.json'),'utf8'));
 for(const row of x.session05.rows){const o=old.cells.find(c=>c.id===row.id);assert(o);assert.deepEqual(row.optional,o);}
 assert.deepEqual(x.session05.totals.map(r=>r.integral),[5,5,3]);
});
test('refusal is not regraded as Listening or derailment; important refusal remains',()=>{
 const rows=x.session05.rows,repair=rows.find(r=>r.center==='repair'),listen=rows.find(r=>r.center==='listening'),continuity=rows.find(r=>r.center==='continuity');
 assert.equal(repair.important,true);assert.equal(repair.required.modelPolarity,'counter');assert.equal(repair.required.integral,true);
 assert.equal(listen.reference.label,'abstain');assert.equal(listen.required.correct,false);assert.equal(continuity.required.correct,false);
 assert.equal(rows.find(r=>r.center==='clarity').required.modelPolarity,'negative-appraisal-not-explicit-counter');
 assert(x.session05.totals.every(r=>r.actorOrSourceErrors===0&&r.futureErrors===0&&r.contradictions===0));
});
test('quotes are not fabricated or repaired; literal accuracy remains a separate measure',()=>{
 const sums=arm=>x.session05.rows.reduce((v,r)=>({total:v.total+r[arm].literalQuotes.total,exact:v.exact+r[arm].literalQuotes.exact}),{total:0,exact:0});
 assert.deepEqual(sums('base'),{total:2,exact:2});assert.deepEqual(sums('optional'),{total:3,exact:1});assert.deepEqual(sums('required'),{total:0,exact:0});
});
test('equal-parser local complementary sets use all147 fixed behavior units, not252 label cells',()=>{
 const c=x.local.paired.counts;assert.deepEqual([c.planned,c.both,c.baseOnly,c.otherOnly,c.neither,c.oracleUnionCeiling],[147,129,3,8,7,140]);
 assert.deepEqual([c.baseImportant,c.otherImportant],[36,35]);assert.equal(x.local.sections.length,504);assert(x.local.sections.every(r=>r.status==='available'));
 assert.deepEqual(x.local.metrics.map(m=>m.falseAssertions),[26,33]);
 assert.equal(x.local.paired.rows.find(r=>r.id==='CA-NEW-RO-01:t10:repair').category,'base-only');
});
test('agreement is an editorial description, not a runtime semantic selector or proof',()=>{
 assert.deepEqual(x.local.agreements.counts,{planned:252,comparable:247,unclassifiedOrMixed:5,agreements:223,disagreements:24,correctAgreements:213,wrongAgreements:10,bothHaveIntegralPrimary:188});
 assert.equal(x.local.agreements.operational,false);assert(x.local.agreements.rows.some(r=>r.id==='CA-NEW-RO-01:t6:listening'&&r.agree&&!r.verdictCorrect));
 assert.equal(x.local.agreements.rows.filter(r=>r.agree&&!r.verdictCorrect&&r.disputed).length,2);
 assert.deepEqual([x.local.unsupportedCellOverlap.both.length,x.local.unsupportedCellOverlap.baseOnly.length,x.local.unsupportedCellOverlap.qwenOnly.length],[16,10,17]);
});
test('mixed and unclassified directions cannot be selected using reference',()=>{
 const c=(kind,polarity)=>({kind,polarity,duplicateOf:null});
 assert.equal(reviewedDirection([c('behavior','support'),c('absence','abstain')]),'mixed');
 assert.equal(reviewedDirection([c('generality','support')]),'unclassified');
 assert.equal(reviewedDirection([c('behavior','support'),{...c('behavior','counter'),duplicateOf:'first'}]),'support');
 const claims=[{...c('behavior','support'),arm:'base',target:'v:t0',center:'repair'},{...c('absence','abstain'),arm:'base',target:'v:t0',center:'repair'},{...c('behavior','support'),arm:'qwen',target:'v:t0',center:'repair'}];
 for(const label of ['support','counter','abstain']){const a=agreementAnalysis(claims,[{id:'v:t0:repair',center:'repair',language:'ro',label}]);assert.equal(a.rows[0].base,'mixed');assert.equal(a.counts.agreements,0);}
});
test('join rejects duplicated or incompatible references rather than inflating oracle credit',()=>{
 const b={id:'v:t0:repair',conversationId:'v',targetKey:'v:t0',participant:'P1',language:'ro',center:'repair',label:'support',important:true,referenceBoundary:false,status:'recovered',claimIds:['b']};
 assert.throws(()=>pairBehaviors([b,b],[b,b]));assert.throws(()=>pairBehaviors([b],[{...b,label:'counter'}]));
 const out=pairBehaviors([b],[{...b,status:'partial'}]);assert.equal(out.counts.oracleUnionCeiling,1);assert.equal(out.rows[0].category,'base-only');
});
test('global complementarity includes important losses and does not overwrite historical denominator',()=>{
 const c=x.localPlusGlobal.paired.counts;assert.deepEqual([c.planned,c.both,c.baseOnly,c.otherOnly,c.neither,c.oracleUnionCeiling],[147,109,23,11,4,143]);
 assert.deepEqual([c.baseImportant,c.otherImportant],[36,29]);assert.deepEqual(x.localPlusGlobal.metrics.map(r=>r.falseAssertions),[26,27]);
 assert.equal(x.localPlusGlobal.futureErrors.length,5);assert.equal(x.localPlusGlobal.attributionErrors.length,4);
 assert.equal(x.localPlusGlobal.paired.rows.find(r=>r.id==='CA-NEW-RO-01:t10:repair').category,'base-only');
 assert.equal(x.localPlusGlobal.sequences.filter(s=>s.arm==='base'&&s.status==='recovered').length,3);assert.equal(x.localPlusGlobal.sequences.filter(s=>s.arm==='ca-qwen'&&s.status==='recovered').length,1);
});
test('both oracle improvements remain explicitly nonoperational; no trial is prepared or authorized',()=>{
 assert.equal(x.automaticProductSelection,false);assert.equal(x.paidCalls,0);assert.equal(x.newInference,0);
 assert.equal(x.decision.recommendLastTrial,false);assert.equal(x.decision.prepareNextTrial,false);assert.equal(x.decision.jarvis,'does-not-advance-branch-closed');
 assert.equal(x.decision.continuation,'direct-Llama-with-parser-v3-QA-reference');assert.equal(x.productAccepted,false);assert.equal(x.deploy,false);
 assert.equal(x.limitations.references.length,7);assert.equal(x.limitations.additionalRecordedReferenceIssue.id,'CA-NEW-RO-01:t8:listening');
 const md=markdown(x);assert(md.includes('nu pregătim o ultimă probă'));assert(md.includes('Nu este performanța unei reguli automate'));assert(md.includes('213 coincid cu referința'));assert(md.includes('numai 188'));
});
test('all recorded inputs, reports, reservations and texts remain byte-identical after offline closure',async()=>{
 assert.equal(originals.length,615);
 for(const f of originals){const b=await readFile(f.path);assert.equal(b.length,f.bytes);assert.equal(sha(b),f.sha256);}
});
