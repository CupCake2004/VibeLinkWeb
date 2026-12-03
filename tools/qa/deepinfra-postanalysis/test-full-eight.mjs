import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {assemble,buildBody,extendedSystem,verifyApproval,OUTPUT_MAX,CURRENT_CAP,TOTAL_MS,TASK,CR_SEMANTIC_TASK} from './probe-full-eight.mjs';
import {CENTERS,SOURCE} from './full-eight-fixtures.mjs';
import {SEMANTIC,splitSix,presentAll,presentationMarkdown} from './full-eight-presentation.mjs';
import {CLARIFICATION_NOTE,REFLECTION_NOTE} from './probe-cr-development.mjs';
import {RUBRICS} from '../../../functions/conversation.postanalysis.contract.mjs';
import {DELIMITATIONS} from './probe-four-centers-delimited.mjs';
import {sha,LIMITS} from './prepare-paired-details.mjs';
import {SCHEMA} from './probe-minimal-analysis.mjs';
const c=await assemble(),m=c.manifest;
const sample='Claritate: Text pentru verificarea prezentării.\nContinuitate: Text de test.\nAscultare: Text de test.\nExprimare: Text de test.\nClarificare: Text de test.\nReflecție: Text de test.';
const fake=(q,analysis=sample)=>({request:q.id,target:q.target,conversationId:q.conversationId,participant:q.author,completeReply:true,
 usableAnalysis:true,analysis,reply:JSON.stringify({analysis}),transport:{error:null},jsonValidation:{status:'valid'}});

test('24 complete contributions, both authors, both opening turns, 144 semantic cells',()=>{
 assert.equal(c.conversations.length,2);assert.equal(c.targets.length,24);assert.equal(c.references.length,144);assert.equal(m.requestedCalls,24);
 for(const conv of c.conversations){assert.equal(conv.messages.length,12);assert.equal(conv.targets.length,12);for(const p of ['P1','P2'])assert.equal(conv.targets.filter(t=>t.author===p).length,6);}
 assert.equal(m.scope.openingContributionsIncluded,2);assert.equal(m.scope.semanticJudgments,6*24);assert.equal(m.scope.structuralInSemanticDenominator,false);
});
test('whole source text and order reused, with no artificial skipped target',async()=>{
 const source=JSON.parse(await readFile(join(SOURCE,'conversations.json'),'utf8'));
 for(const conv of c.conversations){const old=source.find(x=>x.id===conv.id);assert.deepEqual(conv.messages,old.built.messages);assert.deepEqual(conv.sourceMessages,old.source.messages);
  assert.deepEqual(conv.targets.map(t=>t.id),old.built.targets.map(t=>t.id));}
});
test('each physical prefix ends at its B and no future or other conversation is sent',()=>{
 for(const q of m.requests){const t=c.targets.find(t=>t.key===q.target),b=JSON.parse(c.files[q.body.path]),conv=c.conversations.find(x=>x.id===q.conversationId);
  assert.deepEqual(t.prefix,conv.messages.slice(0,q.ordinal+1));assert.deepEqual(q.visibleMessages,t.prefix.map(x=>x.id));assert(b.messages[1].content.includes('Autorul contribuției B: '+q.author));
  for(const msg of conv.messages){const present=b.messages[1].content.includes('['+msg.id+' | ');assert.equal(present,q.visibleMessages.includes(msg.id));}
  assert.equal(new Set(q.visibleMessages).size,q.visibleMessages.length);assert.deepEqual(q.B,[t.prefix.at(-1).id]);}
});
test('initial contribution with A absent has autonomous labels, not six forced abstentions',()=>{
 for(const q of m.requests.filter(q=>q.ordinal===0)){assert.deepEqual(q.A,[]);assert.equal(q.visibleMessages.length,1);
  const refs=c.references.filter(r=>r.targetKey===q.target);assert.equal(refs.find(r=>r.center==='clarity').label,'support');
  assert.equal(refs.find(r=>r.center==='continuity').label,'abstain');assert.equal(refs.find(r=>r.center==='listening').label,'abstain');}
});
test('all original four-center rubrics and delimitations remain literal',()=>{
 const system=c.files['system.txt'].toString();for(const r of RUBRICS.slice(0,4))assert(system.includes(r));assert(system.includes(DELIMITATIONS));
 assert(system.includes('Judecă cele șase centre independent;'));assert(!system.includes('Judecă cele patru centre independent;'));
 assert(!system.includes('Ce informație concretă din A sau istoricul eligibil este folosită în B?'));
 assert(!system.includes('pornește de la un detaliu observabil'));
});
test('both separate CR literal definitions/notes and specific semantic task integrated',()=>{
 const s=c.files['system.txt'].toString();for(const r of RUBRICS.slice(4))assert(s.includes(r));assert(s.includes(CLARIFICATION_NOTE));assert(s.includes(REFLECTION_NOTE));assert(s.includes(CR_SEMANTIC_TASK));
 assert(TASK.includes('Claritate, Continuitate, Ascultare, Exprimare, Clarificare și Reflecție'));
 assert(TASK.includes('în câte una–două propoziții pentru fiecare centru'));
});
test('one minimal analysis string, same model/sampling, only output budget increased',()=>{
 for(const q of m.requests){const b=JSON.parse(c.files[q.body.path]);assert.deepEqual(b.response_format.json_schema.schema,SCHEMA);
  assert.equal(b.model,'meta-llama/Llama-3.3-70B-Instruct-Turbo');assert.equal(b.temperature,0);assert.equal(b.top_p,1);assert.equal(b.n,1);assert.equal(b.stream,false);assert.equal(b.max_tokens,2304);
  assert.deepEqual(Object.keys(b.response_format.json_schema.schema.properties),['analysis']);assert.equal(b.response_format.json_schema.strict,true);}
});
test('real historical usage and explicit per-center envelope justify chosen output cap, not guarantee completion',()=>{
 const s=JSON.parse(c.files['output-size-measurement.json']);assert.equal(s.observed.fourCenters.maximumOutputTokens,371);assert.equal(s.observed.twoCenters.maximumOutputTokens,260);
 assert.equal(s.fixedLimit,OUTPUT_MAX);assert.equal(s.tokensPerCenterBudget,384);assert.equal(s.additiveHistoricalMax,631);assert(s.limitation.includes('NOT measurement'));
 for(const q of m.requests){assert.equal(q.inputGuard,c.files[q.body.path].length+4096);assert(q.inputGuard<=98304);}
});
test('all 144 references fixed before prediction, evidence eligible and exact',()=>{
 for(const t of c.targets){const refs=c.references.filter(r=>r.targetKey===t.key);assert.equal(refs.length,6);assert.deepEqual(refs.map(r=>r.center),CENTERS);
  for(const r of refs){assert(r.provenance.newPredictionsConsulted===false);assert(r.rationale);if(r.label!=='abstain')assert(r.evidence.some(e=>t.B.includes(e.id)));
   for(const ev of r.evidence){assert(t.eligible_ids.includes(ev.id));const conv=c.conversations.find(x=>x.id===r.conversationId),source=conv.sourceMessages.find(x=>x.id===ev.id);assert.equal(Array.from(source.text).slice(ev.start,ev.end).join(''),ev.quote);}
   if(r.center==='expression')assert.notEqual(r.label,'counter');}}
});
test('two predeclared derived corrections, five disputes, originals unchanged',async()=>{
 const old=JSON.parse(await readFile(join(SOURCE,'references.json'),'utf8'));let changes=0;
 for(const r of c.references){const source=old.find(x=>x.id===r.id);assert.equal(r.originalLabel,source.label);if(r.label!==source.label)changes++;}
 assert.equal(changes,2);assert.equal(c.changes.length,2);assert.equal(c.references.filter(r=>r.referenceBoundary).length,5);
 assert.equal(c.references.find(r=>r.id==='NEW-EN-01:t6:listening').label,'abstain');
 assert.equal(c.references.find(r=>r.id==='NEW-RO-02:t7:expression').label,'support');
 assert(c.references.find(r=>r.id==='NEW-RO-02:t7:expression').referenceBoundary);
});
test('class inventory exposes missing counters and sparse positive Reflection, no fabricated quota',()=>{
 assert.equal(c.references.filter(r=>r.label==='counter').length,0);assert.equal(c.references.filter(r=>r.label==='support').length,85);
 assert.equal(c.references.filter(r=>r.label==='abstain').length,59);
 for(const l of ['ro','en']){assert.equal(m.classInventory[l].reflection.support,1);assert.equal(m.classInventory[l].repair.support,3);
  for(const center of CENTERS)assert.equal(Object.values(m.classInventory[l][center]).reduce((a,b)=>a+b,0),12);}
});
test('existing runtime structural calculators match independent arithmetic, timestamps explicitly synthetic',()=>{
 assert.equal(c.structural.length,4);for(const s of c.structural){assert(s.provenance.includes('synthetic'));assert(s.independentArithmeticAgreement);
  assert.equal(s.observations.reciprocity.self.messages,6);assert.equal(s.observations.reciprocity.partner.messages,6);assert.equal(s.observations.reciprocity.ownTurnShare,.5);
  assert.equal(s.observations.rhythm.activePositiveTransitions,11);assert.equal(s.observations.rhythm.pooledReplyTiming.medianMs,18000);
  assert.equal(s.observations.rhythm.pooledReplyTiming.samples,11);assert.equal(s.observations.reciprocity.value,null);assert.equal(s.observations.rhythm.value,null);}
});
test('missing timestamps remain unavailable, never zero or an interpretation',()=>{
 for(const s of c.structural){assert.equal(s.missingTimestampControl.status,'unavailable');assert.equal(s.missingTimestampControl.reciprocity,null);assert.equal(s.missingTimestampControl.rhythm,null);assert.equal(s.interpretationAccepted,false);}
});
test('deterministic all-eight participant blueprint covers all contributions before inference',()=>{
 const v=JSON.parse(c.files['participant-blueprint.json']);assert.equal(v.participants.length,4);assert.equal(v.plannedSemanticJudgments,144);assert.equal(v.filterApplied,false);assert.equal(v.extraSynthesisCalls,0);
 assert.equal(v.coverage.receivedResults,0);assert.equal(v.coverage.delimitedSemanticSections,0);for(const p of v.participants){assert.equal(Object.keys(p.centers).length,8);assert.equal(p.analyses.length,6);
  for(const center of SEMANTIC){assert.equal(p.centers[center].records.length,6);assert(p.centers[center].records.every(x=>x.status==='pending'&&x.reviewLabel===null));}}
});
test('six prose headings grouped without predicting labels or semantic correctness',()=>{
 const v=presentAll(c.conversations,c.targets,m.requests,m.requests.map(q=>fake(q)),c.structural,{finished:true});assert.equal(v.coverage.delimitedSemanticSections,144);
 assert.equal(v.coverage.usableAnalyses,24);assert.equal(v.semanticCorrectness,'requires-separate-rubric-review');
 for(const p of v.participants)for(const center of SEMANTIC)assert(p.centers[center].records.every(r=>r.reviewLabel===null));
 assert.equal(v.extraSynthesisCalls,0);assert(presentationMarkdown(v).includes('Ritm'));
});
test('duplicate/missing headings are visible, not chosen/filled as favorable judgments',()=>{
 const p=splitSix(sample+'\nClaritate: A doua afirmație.',[]);assert.equal(p.sections.clarity.status,'ambiguous-duplicate-sections');assert.equal(p.sections.clarity.fragments.length,2);
 const missing=splitSix(sample.replace('Reflecție: Text de test.',''),[]);assert.equal(missing.sections.reflection.status,'center-not-delimited');
 const v=presentAll(c.conversations,c.targets,m.requests,[fake(m.requests[0],sample+'\nClaritate: A doua afirmație.')],c.structural,{finished:true});
 assert.equal(v.participants[0].centers.clarity.records[0].status,'ambiguous-duplicate-sections');assert.equal(v.plannedSemanticJudgments,144);
});
test('bad technical responses and unattempted cases remain in all participant records',()=>{
 const q=m.requests[0],bad={...fake(q),usableAnalysis:false,analysis:null,reply:'not JSON',jsonValidation:{status:'invalid'}};
 const v=presentAll(c.conversations,c.targets,m.requests,[bad],c.structural,{finished:true});
 assert.equal(v.coverage.usableAnalyses,0);assert.equal(v.participants[0].analyses[0].rawReply,'not JSON');
 for(const center of SEMANTIC){assert.equal(v.participants[0].centers[center].records[0].status,'technical-unavailable');assert.equal(v.participants[0].centers[center].records[1].status,'not-attempted');}
 assert.equal(v.plannedSemanticJudgments,144);
});
test('foreign and duplicate response identity cannot change participant attribution',()=>{
 const q=m.requests[0];assert.throws(()=>presentAll(c.conversations,c.targets,m.requests,[fake(q),fake(q)],c.structural));
 assert.throws(()=>presentAll(c.conversations,c.targets,m.requests,[{...fake(q),participant:'P2'}],c.structural));
 assert.throws(()=>presentAll(c.conversations,c.targets,m.requests,[{...fake(q),target:'foreign'}],c.structural));
});
test('quoted heading names and sentence-internal mentions do not become center sections',()=>{
 const p=splitSix('La centru de claritate, B spune „Clarificare: test” și cere ceva pentru clarificare.\nContinuitate: Test.\nAscultare: Test.\nExprimare: Test.\nClarificare: Test.\nÎn ceea ce privește reflecția, test.',[]);
 assert.equal(p.status,'all-six-delimited');assert.equal(p.sections.repair.fragments.length,1);
});
test('raw excerpts remain contiguous and unmodified',()=>{
 const p=splitSix(sample,[]);for(const center of SEMANTIC)for(const f of p.sections[center].fragments)assert.equal(f.text,sample.slice(f.start,f.end));
});
test('no fixed reference labels or reasons in provider input, only rubrics and conversation',()=>{
 const b=JSON.parse(c.files[m.requests[0].body.path]);assert.deepEqual(b.messages.map(x=>Object.keys(x).sort()),[['content','role'],['content','role']]);
 assert(!b.messages[1].content.includes('reference'));assert(!b.messages[1].content.includes('rationale'));assert(!b.messages[1].content.includes('independentArithmeticAgreement'));
 assert(!b.messages[1].content.includes('1800000000000'));assert(!b.messages[0].content.includes('NEW-RO-02:t7'));
});
test('one frozen budget, exact bytes and output allowance, all old reservations retained',()=>{
 let sum=0;for(const q of m.requests){const b=c.files[q.body.path];assert.equal(sha(b),q.body.sha256);assert.equal(b.length,q.body.bytes);assert.equal(q.inputGuard,b.length+4096);
  assert.equal(q.reservationMicroUSD,Math.ceil((q.inputGuard*10+OUTPUT_MAX*32)*125/10000));sum+=q.reservationMicroUSD;}
 assert.equal(m.budgetMicroUSD.currentApprovedCap,CURRENT_CAP);assert.equal(m.budgetMicroUSD.currentAvailable,0);assert.equal(m.budgetMicroUSD.requestedReservation,sum);
 assert.equal(m.budgetMicroUSD.requestedCumulativeCap,CURRENT_CAP+sum);assert.equal(m.budgetMicroUSD.newReservationApproved,false);
});
test('launch only with exact manifest and new cumulative-cap approval, no retry/fallback',()=>{
 const args=['--paid-qa','--manifest-sha256=test','--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap];verifyApproval(args,m,'test');
 assert.throws(()=>verifyApproval(args,m,'other'));assert.throws(()=>verifyApproval(['--paid-qa'],m,'test'));assert.throws(()=>verifyApproval([...args,'--retry'],m,'test'));
 assert.throws(()=>verifyApproval(args.slice(0,2).concat('--approved-cap-micro-usd='+CURRENT_CAP),m,'test'));
 assert.equal(m.retries,0);assert.equal(m.fallback,false);assert.equal(m.redirects,false);assert.deepEqual(m.limitsMs.perRequest,LIMITS);assert.equal(TOTAL_MS,6980000);
});
test('all prepared artifacts and sources hashed without modifying base or history',async()=>{
 for(const f of m.sourceArtifacts)assert.equal(sha(await readFile(f.path)),f.sha256);for(const f of m.artifacts)assert.equal(sha(c.files[f.path]),f.sha256);
 assert.equal(m.baseline.unchanged,true);assert.equal(m.baseline.jointExtensionAccepted,false);assert.equal(m.paidCalls,0);assert.equal(m.deploy,false);assert.equal(m.productScoresEnabled,false);
});
