import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {splitSixV3} from './full-eight-parser-v3.mjs';
import {build} from './rebuild-qwen-comparison-parser-v3.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';
import {sha} from './prepare-paired-details.mjs';
import {RUN} from './probe-qwen-contribution-base.mjs';
const ready=build();
const sample='Claritate: Sens inteligibil.\nContinuitate: Dezvoltă tema.\nAscultare: Folosește informația.\nExprimare: Poziție proprie.\nClarificare: Întrebare țintită.\nReflecție: Reconsiderare.';
const reconstruct=p=>p.unassignedPreamble+p.chunks.map(f=>f.text).join('');

test('same parser on all84 responses:504/504 sections, exact raw reconstruction and no semantic prediction',async()=>{
 const x=await ready;assert.equal(x.answers.length,84);assert.equal(x.rows.length,504);assert(x.rows.every(r=>r.status==='available'));
 for(const a of x.answers){assert.equal(a.after.status,'all-six-delimited');assert.equal(reconstruct(a.after),a.analysis);assert.equal(a.after.chunks.length,6);assert.equal(a.after.semanticCorrectness,'not-inferred');}
});
test('44 recoveries; all460 prior sections retained,430 unchanged and30 mixed tails split losslessly',async()=>{
 const x=await ready;assert.equal(x.changes.filter(c=>c.kind==='recovered').length,44);assert.equal(x.changes.filter(c=>c.kind==='unchanged').length,430);assert.equal(x.changes.filter(c=>c.kind==='mixed-tail-separated').length,30);
 for(const a of x.answers)for(const k of SEMANTIC)if(a.before.sections[k].status==='available'){const b=a.before.sections[k].fragments[0],z=a.after.sections[k].fragments[0];assert.equal(z.start,b.start);assert(b.text.startsWith(z.text));}
});
test('252 Qwen editorial intervals are an after-the-fact equality check, not input into parser',async()=>{
 const x=await ready;
 for(const e of x.editorial){const a=x.answers.find(a=>a.arm==='qwen'&&a.target===e.target),f=a.after.sections[e.center].fragments[0];assert.equal(f.start,e.start);assert.equal(f.end,e.end);assert.equal(f.text,e.text);}
 const first=x.answers[0];assert.deepEqual(splitSixV3(first.analysis).sections,splitSixV3(first.analysis,[{id:'unrelated',parts:[{text:'not a reference'}]}]).sections);
});
test('literal citations, Unicode offsets and all source matches remain exactly the same',async()=>{
 const x=await ready;
 for(const a of x.answers){assert.deepEqual(a.after.citationAudit,a.before.citationAudit);const assigned=a.after.chunks.flatMap(f=>a.after.citationAudit.occurrences.filter(q=>q.analysisStartUTF16>=f.start&&q.analysisStartUTF16<f.end));assert.deepEqual(assigned,a.after.citationAudit.occurrences);
  for(const f of a.after.chunks)assert.equal(f.text,a.analysis.slice(f.start,f.end));}
});
test('all517 old semantic judgments retained with exact ranges and unchanged truth/credit flags',async()=>{
 const x=await ready;assert.equal(x.judgments.length,517);assert.equal(new Set(x.judgments.map(j=>j.id)).size,517);
 for(const j of x.judgments){for(const k of ['kind','polarity','correct','explanationCorrect','evidenceRelevant','evidenceSufficient','actorAndSourceCorrect','futureKnowledge','contradiction'])assert.deepEqual(j[k],j.savedJudgment[k]);
  const r=x.rows.find(r=>r.arm===j.arm&&r.target===j.target&&r.center===j.center);assert.equal(r.text.slice(j.start,j.end),j.text);}
 for(const row of x.rows)assert.equal(x.judgments.filter(j=>j.arm===row.arm&&j.target===row.target&&j.center===row.center).sort((a,b)=>a.start-b.start).map(j=>j.text).join(''),row.text);
});
test('legacy placeholders are not silently promoted and known wrong autorepair remains omitted',async()=>{
 const x=await ready;assert.equal(x.summary.methodDifferences.limitedLegacy.length,2);assert(x.summary.methodDifferences.limitedLegacy.every(m=>m.kind==='generality'));
 assert.equal(x.events.find(e=>e.arm==='base'&&e.id==='FRESH-EN-02:t2:repair').status,'omitted');assert.equal(x.events.find(e=>e.arm==='qwen'&&e.id==='FRESH-EN-02:t2:repair').status,'omitted');
});
test('equal availability yields132/137, not new annotations or a relaxed advancement rule',async()=>{
 const x=await ready;assert.deepEqual(x.summary.full.map(m=>m.recovered),[132,137]);assert.deepEqual(x.summary.full.map(m=>m.falseAssertions),[26,33]);assert.deepEqual(x.summary.full.map(m=>m.importantRecovered),[36,35]);
 assert.equal(x.summary.decision.guards.completeTechnical,true);assert.equal(x.summary.decision.advance,false);assert.equal(x.summary.decision.recommendation,'Llama-base-for-continuation');assert.deepEqual(x.summary.importantLosses,[{id:'CA-NEW-RO-01:t10:repair',status:'partial'}]);
});
test('historical reports, reference files and old primary judgments remain byte-identical',async()=>{
 const x=await ready;for(const f of x.preservedInputs)assert.equal(sha(await readFile(RUN+'/'+f.path)),f.sha256);
 assert.deepEqual(x.review.sections.filter(s=>s.id.startsWith('base:')),x.c.baselineReview.sections);assert.equal(x.summary.paidCalls,0);
});
test('new grammatical framings and negative wording identify centers without assigning verdicts',()=>{
 const s='Claritatea contribuției este compromisă. În privința Continuității, text. În privința Ascultării, text. La expresie, text. Nu există o clarificare explicită. Reflecția nu poate fi stabilită.';
 const p=splitSixV3(s);assert.equal(p.status,'all-six-delimited');assert.equal(reconstruct(p),s);assert(p.chunks.every(f=>!('verdict'in f)));
 assert.equal(splitSixV3(sample.replace('Clarificare: Întrebare țintită.','Nu există o clarificare explicită a unei neînțelegeri.')).status,'all-six-delimited');
});
test('recognition independent of center order, fixture IDs, polarity and reference content',()=>{
 const p=splitSixV3(sample.split('\n').reverse().join('\n'));assert.equal(p.status,'all-six-delimited');assert.equal(p.chunks[0].center,'reflection');
 assert.equal(splitSixV3(sample.replace('Continuitate: Dezvoltă tema.','Deoarece intervenția A lipsește, nu putem evalua continuitatea.')).status,'all-six-delimited');
});
test('introductory intelligibility predicate can be clear OR unclear; first position alone does not infer a center',()=>{
 for(const s of ['Autorul replicii B vorbește clar; mesajul este inteligibil.','Autorul replicii B vorbește neclar; mesajul are un sens incoerent.']){const p=splitSixV3(s+' '+sample.slice(sample.indexOf('Continuitate:')));assert.equal(p.status,'all-six-delimited');}
 const p=splitSixV3('Autorul replicii B exprimă o preferință proprie clară. '+sample.slice(sample.indexOf('Continuitate:')));assert.equal(p.sections.clarity.status,'center-not-delimited');assert(p.unassignedPreamble.trim());
});
test('names within explanations, ordinary expression nouns, and metalinguistic mentions do not become headings',()=>{
 const p=splitSixV3(sample.replace('Sens inteligibil.','Sens inteligibil. B compară Ascultare cu Reflecție. Expresia este clară în limbajul cotidian. Reflecția este doar un nume tipărit. Numele Continuitatea este menționat.'));
 assert.equal(p.status,'all-six-delimited');assert.equal(p.chunks.length,6);assert(p.diagnostics.some(d=>d.kind==='metalinguistic-center-mention-not-heading'));
});
test('center names in nested or multiline quotes and apostrophes do not create new sections',()=>{
 for(const quote of ['„În privința Ascultării, citat.\nReflecția nu poate fi stabilită.”','«La expresie, citat.»',"'I don't agree.\nClaritatea contribuției este descrisă.'",'“Nu există o clarificare explicită.”',"'El spune «Reflecție: text».'"]){const s=sample.replace('Sens inteligibil.','B citează '+quote+' Apoi încheie.'),p=splitSixV3(s);assert.equal(p.status,'all-six-delimited');assert.equal(p.chunks.length,6);assert.equal(reconstruct(p),s);}
});
test('duplicate headings preserved as ambiguous without picking the first or last',()=>{
 const s=sample+'\nÎn privința Ascultării, alt text.',p=splitSixV3(s);assert.equal(p.sections.listening.status,'ambiguous-duplicate-sections');assert.equal(p.sections.listening.fragments.length,2);assert.equal(reconstruct(p),s);
});
test('joint headings remain explicitly unassigned and losslessly preserved',()=>{
 const s=sample.replace('Claritate: Sens inteligibil.\nContinuitate: Dezvoltă tema.','În privința Clarității și Continuității, text comun.'),p=splitSixV3(s);assert.equal(p.sections.clarity.status,'ambiguous-shared-heading');assert.equal(p.sections.continuity.status,'ambiguous-shared-heading');assert.equal(p.chunks[0].center,null);assert.equal(reconstruct(p),s);
});
test('unclosed quotes, missing labels and unusable inputs retain explicit technical states',()=>{
 const s=sample+' „În privința Ascultării, fără închidere.',p=splitSixV3(s);assert.equal(p.sections.reflection.status,'ambiguous-quote-boundary');assert.equal(reconstruct(p),s);assert(p.diagnostics.some(d=>d.kind==='unterminated-quote-no-inferred-boundaries'));
 assert.equal(splitSixV3(null).status,'no-usable-analysis');const missing=splitSixV3(sample.replace('Ascultare: Folosește informația.\n',''));assert.equal(missing.sections.listening.status,'center-not-delimited');
});
