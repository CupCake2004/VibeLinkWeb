import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {SEMANTIC} from './full-eight-presentation.mjs';
import {splitSixV2,presentAllV2} from './full-eight-parser-v2.mjs';
import {build,SOURCE} from './rebuild-full-eight-parser-v2.mjs';
const c=await build();
const sample='Claritate: Text inteligibil.\nContinuitate: Continuă tema.\nAscultare: Tratează informația.\nExprimare: Idee proprie.\nClarificare: Lămurește.\nReflecție: Reconsideră.';
const present=(requests=c.requests,results=c.results,targets=c.targets,structural=c.structural)=>presentAllV2(c.convs,targets,requests,results,structural,{finished:true});
const reconstruct=p=>p.unassignedPreamble+p.chunks.map(f=>f.text).join('');

test('all 12 previously missing sections recovered, matching the original review spans exactly',()=>{
 const recovered=c.changes.filter(r=>r.kind==='recovered');assert.equal(recovered.length,12);assert.equal(c.view.coverage.delimitedSemanticSections,144);
 assert.equal(c.view.coverage.unattributedOrUnavailable,0);assert.equal(c.verification.all144MatchOriginalReviewSpans,true);
 assert.equal(new Set(recovered.map(r=>r.target+'/'+r.center)).size,12);
});
test('all 132 previously available sections retained: 121 identical, eleven merged suffixes separated',()=>{
 const old=c.changes.filter(r=>r.beforeStatus==='available');assert.equal(old.length,132);
 assert.equal(old.filter(r=>r.kind==='unchanged').length,121);assert.equal(old.filter(r=>r.kind==='previous-merged-suffix-separated').length,11);
 for(const r of old){assert.equal(r.before[0].start,r.after[0].start);assert(r.before[0].text.startsWith(r.after[0].text));
  if(r.kind==='unchanged')assert.deepEqual(r.before,r.after);else assert.equal(r.after[0].text+r.removedFromPreviousSection,r.before[0].text);}
});
test('every source character occurs once in the ordered partition; no rewrite or quote repair',()=>{
 for(const p of c.view.participants)for(const a of p.analyses){const s=a.parsed;assert.equal(reconstruct(s),a.analysis);assert.equal(s.diagnostics.length,0);
  let end=s.unassignedPreamble.length;for(const f of s.chunks){assert.equal(f.start,end);assert.equal(f.text,a.analysis.slice(f.start,f.end));end=f.end;}assert.equal(end,a.analysis.length);}
});
test('each original citation occurs once, with original text, offset and all eligible source matches',()=>{
 for(const p of c.view.participants)for(const a of p.analyses){const citations=SEMANTIC.flatMap(center=>p.centers[center].records.find(r=>r.target===a.target).fragments.flatMap(f=>f.citations));
  assert.deepEqual(citations,a.parsed.citationAudit.occurrences);
  assert(citations.every(q=>q.sourceMessages.every(m=>a.source.eligibleMessageIds.includes(m.id))));}
});
test('all observed heading families work independently of fixture IDs, participants or verdicts',()=>{
 const s='La centru de Claritate, A. În ceea ce privește Continuitatea, B. În centrul Ascultării, C. În Exprimare, D. Pentru Clarificare, E. Reflecția asupra propriei perspective nu este descrisă.';
 assert.equal(splitSixV2(s).status,'all-six-delimited');
 for(const ending of ['În final, la Reflecție, text.','În sfârșit, la centru de Reflecție, text.','În sfârșit, pentru Reflecție, text.']){
  const p=splitSixV2(sample.slice(0,sample.indexOf('Reflecție:'))+ending);assert.equal(p.status,'all-six-delimited');assert(p.sections.reflection.fragments[0].text.startsWith(ending));}
});
test('case, genitives, colon and Markdown labels are organized without predicting classes',()=>{
 const p=splitSixV2('**claritate**: A.\nContinuitatea este descrisă.\nReferitor la Ascultare, C.\nDin punct de vedere al Exprimării, D.\nLa nivelul Clarificării, E.\nÎn Reflecție, F.');
 assert.equal(p.status,'all-six-delimited');for(const c of SEMANTIC){assert.equal(p.sections[c].fragments.length,1);assert(!('reviewLabel' in p.sections[c]));}
});
test('center names inside an explanation do not create headings',()=>{
 const s=sample.replace('Text inteligibil.','B compară Ascultare cu Reflecție. Numele Continuitatea este doar menționat; pentru Clarificare există un alt criteriu.');
 const p=splitSixV2(s);assert.equal(p.status,'all-six-delimited');assert.equal(p.chunks.length,6);assert.equal(reconstruct(p),s);
});
test('quoted center names, including multiline/nested quotes, do not create sections',()=>{
 for(const quoted of ['„Reflecție: text.\nPentru Clarificare, citat.”','"În Reflecție, text."',"'Continuitatea este alt nume.'","'I don't agree.\nReflecție: only a quotation.'",'«La Ascultare, text.»','“Reflecția asupra propriei perspective este citată.”',"'El spune «Reflecție: text».'"]){
  const s=sample.replace('Text inteligibil.','B citează '+quoted+' Fără delimitare nouă.');const p=splitSixV2(s);
  assert.equal(p.status,'all-six-delimited');assert.equal(p.chunks.length,6);assert.equal(reconstruct(p),s);}
});
test('word apostrophes and closed attached quotes do not hide subsequent real headings',()=>{
 const s=sample.replace('Text inteligibil.',"B spune'I don't agree' și apoi încheie explicația.");assert.equal(splitSixV2(s).status,'all-six-delimited');
 const t=sample.replace('Text inteligibil.',"B spune'idee proprie' și citează „Reflecție: doar un nume”.");assert.equal(splitSixV2(t).status,'all-six-delimited');
});
test('duplicates are retained as ambiguous, never first/last selected',()=>{
 const s=sample+'\nClaritate: Altă secțiune.',p=splitSixV2(s);assert.equal(p.sections.clarity.status,'ambiguous-duplicate-sections');
 assert.equal(p.sections.clarity.fragments.length,2);assert(p.diagnostics.some(d=>d.kind==='duplicate-center-not-selected'));assert.equal(reconstruct(p),s);
});
test('a joint heading is unassigned to either center, with explicit ambiguity and lossless text',()=>{
 const s=sample.replace('Claritate: Text inteligibil.\nContinuitate: Continuă tema.','Pentru Claritate și Continuitate, text comun.'),p=splitSixV2(s);
 for(const c of ['clarity','continuity']){assert.equal(p.sections[c].status,'ambiguous-shared-heading');assert.equal(p.sections[c].fragments.length,0);}
 assert.equal(p.chunks[0].center,null);assert.equal(reconstruct(p),s);assert(p.diagnostics.some(d=>d.kind==='shared-heading-not-assigned'));
});
test('unterminated quotes are flagged and no closing delimiter or hidden heading is invented',()=>{
 const s=sample+' „În final, la Clarificare, text fără închidere.',p=splitSixV2(s);
 assert.equal(p.sections.reflection.status,'ambiguous-quote-boundary');assert.equal(p.sections.repair.fragments.length,1);
 assert(p.diagnostics.some(d=>d.kind==='unterminated-quote-no-inferred-boundaries'));assert.equal(reconstruct(p),s);
});
test('missing labels and preamble remain visible, not inferred from center order',()=>{
 const s='Introducere liberă. '+sample.replace('Ascultare: Tratează informația.\n',''),p=splitSixV2(s);
 assert.equal(p.sections.listening.status,'center-not-delimited');assert(p.unassignedPreamble.startsWith('Introducere'));assert.equal(reconstruct(p),s);
});
test('four participants each have six own contributions at each of six semantic centers plus RR',()=>{
 assert.equal(c.view.participants.length,4);for(const p of c.view.participants){assert.equal(Object.keys(p.centers).length,8);assert.equal(p.analyses.length,6);
  for(const center of SEMANTIC){assert.equal(p.centers[center].records.length,6);for(const r of p.centers[center].records){assert.equal(r.source.participant,p.participant);assert.equal(r.source.conversationId,p.conversationId);
   assert.equal(r.source.analysisRef,r.target);assert.equal(r.reviewLabel,null);assert.equal(r.fragments[0].source.request,r.request);assert(r.fragments[0].citations.every(q=>q.sourceMessages.every(m=>r.source.eligibleMessageIds.includes(m.id))));}}
  assert.equal(p.centers.reciprocity.score,null);assert.equal(p.centers.rhythm.score,null);assert.equal(p.productScoresEnabled,false);}
});
test('cross-participant, cross-turn, duplicate, missing and future input bindings fail closed',()=>{
 const badR=structuredClone(c.results);badR[0].participant='P2';assert.throws(()=>present(c.requests,badR));
 assert.throws(()=>present(c.requests,[...c.results,c.results[0]]));
 for(const change of [q=>q.target='foreign',q=>q.author='P2',q=>q.A=['m1'],q=>q.visibleMessages.push('m99'),q=>q.turnId='t9']){
  const qq=structuredClone(c.requests);change(qq[0]);assert.throws(()=>present(qq));}
 assert.throws(()=>present(c.requests.slice(1)));
 const ss=structuredClone(c.structural);ss.push(ss[0]);assert.throws(()=>present(c.requests,c.results,c.targets,ss));
});
test('not-received and invalid replies keep their technical states, not correct abstentions',()=>{
 const bad=structuredClone(c.results[0]);bad.usableAnalysis=false;bad.analysis=null;bad.reply='invalid';
 const p=present(c.requests,[bad]);assert.equal(p.coverage.delimitedSemanticSections,0);assert.equal(p.plannedSemanticJudgments,144);
 for(const center of SEMANTIC){assert.equal(p.participants[0].centers[center].records[0].status,'technical-unavailable');assert.equal(p.participants[0].centers[center].records[1].status,'not-attempted');}
});
test('semantic totals and originals unchanged; all new outputs reproducible without API',async()=>{
 assert.deepEqual(c.summary.originalSemanticTotals,{n:144,verdict:130,grounded:125,full:113});assert.equal(c.summary.semanticCorrectionsFromParsing,0);assert.equal(c.verification.newPaidCalls,0);
 assert.equal(c.view.extraSynthesisCalls,0);assert.equal(c.view.filterApplied,false);assert.equal(c.view.productAccepted,false);
 for(const f of c.verification.sourceFiles)assert.equal(createHash('sha256').update(await readFile(join(SOURCE,f.path))).digest('hex'),f.sha256);
 for(const f of c.verification.outputs)assert.equal(createHash('sha256').update(c.data[f.path]).digest('hex'),f.sha256);
});
