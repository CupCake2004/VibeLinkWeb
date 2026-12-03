import assert from 'node:assert/strict';
import {access,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {RUN as BASE} from './probe-four-centers.mjs';
import {SCHEMA,assessMinimal,validateAnalysis} from './probe-minimal-analysis.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {sha} from './prepare-paired-details.mjs';
import {assemble,candidateBody,verifyFrozen,verifyApproval,RUN,BASELINE_SHA,CENTERS,DELIMITATIONS} from './probe-four-centers-delimited.mjs';
const c=await assemble(),m=c.manifest;
const get=async p=>JSON.parse(await readFile(p,'utf8'));

test('only the system prompt differs from each EXACT executed baseline request',async()=>{
 for(const[i,q]of m.requests.entries()){
  const old=await get(join(BASE,q.body.path)),b=c.bodies[i];assert.deepEqual(b,candidateBody(old));
  assert.equal(b.messages[0].content,old.messages[0].content+'\n\n'+DELIMITATIONS);
  assert.deepEqual(b.messages[1],old.messages[1]);assert.deepEqual({...b,messages:old.messages},old);
 }
});

test('boundaries are literal general rules, not reference answers or demonstrations',()=>{
 assert(DELIMITATIONS.includes('Lipsa relevanței față de A sau lipsa unei opinii personale nu demonstrează neclaritate'));
 assert(DELIMITATIONS.includes('Încălcarea unei restricții nu demonstrează singură deraierea'));
 assert(DELIMITATIONS.includes('confirmare generică nu demonstrează automat nici dezvoltare, nici ruptură'));
 assert(DELIMITATIONS.includes('Primirea notificării nu dovedește înțelegerea'));
 assert(DELIMITATIONS.includes('Absența dovezii pozitive nu justifică singură o observație negativă'));
 assert(DELIMITATIONS.includes('Autoratul unui fapt, formularea la persoana întâi și relevanța conversațională nu sunt suficiente'));
 assert(DELIMITATIONS.includes('propriul criteriu'));assert(DELIMITATIONS.includes('Nu traduce în interiorul ghilimelelor'));
 assert(!/FCD-|CRD-|NEW-RO-|Roxana|șaluri|difuzor|Maia|cafenea|exemplu|support|counter|abstain|160/.test(DELIMITATIONS));
});

test('actual prior system already requests independence, so no implementation contradiction is invented',async()=>{
 for(const q of m.requests){const b=await get(join(BASE,q.body.path));assert(b.messages[0].content.includes('Judecă cele patru centre independent'));assert(b.messages[0].content.includes('opinion'));}
 assert.equal(m.changedPaths.length,1);assert.equal(m.sourceBaseline.rerun,false);
});

test('same minimal schema, decoder and generation; no token/character/schema change',async()=>{
 const old=await get(join(BASE,'manifest.json'));assert.deepEqual(m.schema,SCHEMA);assert.deepEqual(m.schema,old.schema);assert.deepEqual(m.generation,old.generation);assert.deepEqual(m.limitsMs,old.limitsMs);
 assert.equal(m.generation.max_tokens,1536);assert.equal(m.generation.temperature,0);assert.equal(m.generation.top_p,1);assert.equal(m.generation.n,1);assert.equal(m.generation.stream,false);
 for(const[i,q]of m.requests.entries()){const b=await get(join(BASE,q.body.path));assert.deepEqual(c.bodies[i].response_format,b.response_format);}
 assert(!JSON.stringify(m.schema).match(/anyOf|minLength|maxLength|score|primary_B|decision/));
});

test('same source bytes, eligible prefixes, authors and fixed references; no new examples',async()=>{
 for(const name of ['corpus.json','references.json','rubrics.json','baseline-open-issues.json'])assert.deepEqual(c.files[name],await readFile(join(BASE,name)));
 const old=await get(join(BASE,'manifest.json'));assert.deepEqual(m.requestOrder,old.requestOrder);assert.deepEqual(m.classInventory,old.classInventory);
 for(const[i,e]of c.corpus.entries()){
  assert.equal(m.requests[i].target,e.id);assert.equal(m.requests[i].author,e.target.author);assert.deepEqual(m.requests[i].visibleMessages,e.target.eligible_ids);
  assert.equal(e.messages.at(-1).author,e.target.author);assert.deepEqual(e.target.B,[e.messages.at(-1).id]);
  for(const ref of e.references)assert(!JSON.stringify(c.bodies[i].messages).includes(ref.rationale));
 }
 assert.equal(m.scope.alreadyInspectedMaterial,true);assert.equal(m.scope.newGeneralizationTest,false);assert.equal(m.scope.scenarioFamilies,14);
});

test('baseline judgments and all six flagged reference cells remain unchanged, not excluded or adjudicated',async()=>{
 assert.deepEqual(c.files['baseline-judgments.json'],await readFile(join(BASE,'semantic-judgments.json')));
 const b=JSON.parse(c.files['reference-boundaries.json']);assert.equal(b.rows.length,6);assert.equal(b.fixedLabelsUnchanged,true);
 const original=await get(join(BASE,'semantic-judgments.json'));
 for(const x of b.rows)assert.equal(original.rows.find(r=>r.targetId===x.target).cells[x.center].reference,x.reference);
 const s=JSON.parse(c.files['baseline-summary.json']);assert.equal(s.totals.conclusionAgreement,99);assert.equal(s.totals.sourceSupportedConclusionAndExplanation,96);assert.equal(s.totals.fullySupportedIncludingCitations,77);
});

test('snapshot pins historical raw outputs and reports without changing their hashes',async()=>{
 const inv=JSON.parse(c.files['baseline-inventory.json']);assert.equal(inv.manifestSha256,BASELINE_SHA);assert.equal(inv.historicalScoresUnchanged,true);
 for(const a of inv.files)assert.equal(sha(await readFile(join(inv.directory,a.path))),a.sha256);
});

test('request diff shows one changed path and no candidate outputs exist before prediction',()=>{
 const diff=JSON.parse(c.files['request-diff.json']);assert.equal(diff.length,32);
 for(const d of diff){assert.deepEqual(d.changedPaths,['messages[0].content: append only']);assert(d.userMessageIdentical&&d.allOtherFieldsIdentical);assert.equal(d.candidateSystem,d.baselineSystem+'\n\n'+DELIMITATIONS);}
 const blank=JSON.parse(c.files['review-blank.json']);assert.equal(blank.rows.length,32);
 for(const row of blank.rows)for(const center of CENTERS)assert(Object.values(row.cells[center]).every(v=>v===null));
 const paired=JSON.parse(c.files['comparison-blank.json']);assert.equal(paired.rows.length,128);assert(paired.rows.every(r=>r.conclusionCorrection===null&&r.conclusionRegression===null&&r.evidenceCorrection===null));
});

test('literal quotes match exact source messages with source IDs and unchanged analysis offsets',()=>{
 const text='🙂 B spune „Nu schimb planul”; apoi «I prefer it».',messages=[{id:'a',author:'P1',text:'Nu schimb planul.'},{id:'b',author:'P2',text:'I prefer it.'}];
 const r=auditLiteralCitations(text,messages);assert.equal(r.total,2);assert.equal(r.exact,2);assert.equal(r.analysisModified,false);assert.equal(r.semanticValidity,'not-inferred');
 assert.equal(r.occurrences[0].quote,'Nu schimb planul');assert.deepEqual(r.occurrences[0].sourceMessages,[{id:'a',author:'P1'}]);assert.equal(text.slice(r.occurrences[0].analysisStartUTF16,r.occurrences[0].analysisEndUTF16),'„Nu schimb planul”');
});

test('no translation, case, diacritic, Unicode normalization or whitespace repairs are applied',()=>{
 const source=[{id:'b',author:'P2',text:'Știu. I prefer this.'}];
 for(const q of ['știu','Stiu','S\u0326tiu','Prefer asta','I  prefer this']){
  const text='Citat: "'+q+'"',r=auditLiteralCitations(text,source);assert.equal(r.total,1);assert.equal(r.exact,0);assert.equal(r.occurrences[0].quote,q);assert.equal(r.analysisModified,false);
 }
});

test('apostrophes in English words are not new quote delimiters; curly and straight quotes work',()=>{
 const source=[{id:'b',author:'P2',text:"I haven't read it. I'd choose this."}];
 const bare=auditLiteralCitations("I haven't read it and I'd choose this.",source);assert.equal(bare.total,0);
 const r=auditLiteralCitations("‘I'd choose this’ și 'I haven't read it'",source);assert.equal(r.total,2);assert.equal(r.exact,2);
});

test('only eligible messages are inspected; no cross-author/message stitching or missing-quote success',()=>{
 const r=auditLiteralCitations('„unu doi” și „viitor”',[{id:'a',author:'P1',text:'unu'},{id:'b',author:'P2',text:'doi'}]);assert.equal(r.exact,0);
 const fragments=auditLiteralCitations('„întâi apoi”',[{id:'b',author:'P2',parts:[{text:'întâi '},{text:'apoi'}]}]);assert.equal(fragments.exact,1);
 const absent=auditLiteralCitations('Fără ghilimele.',[{id:'b',author:'P2',text:'Fără ghilimele.'}]);assert.equal(absent.noQuotedText,true);assert.equal(absent.semanticValidity,'not-inferred');
 assert.equal(auditLiteralCitations(null,[]).status,'not-measured');
});

test('repeated quotes do not add distinct coverage; baseline quote audit reproduces 61/55 without rescoring',()=>{
 const repeated=auditLiteralCitations('„clar” și „clar”',[{id:'b',author:'P2',text:'clar'}]);assert.equal(repeated.total,2);assert.equal(repeated.distinctQuotes,1);
 const baseline=JSON.parse(c.files['baseline-citation-check.json']);assert.equal(baseline.rows.length,32);assert.equal(baseline.rows.reduce((s,r)=>s+r.audit.total,0),61);assert.equal(baseline.rows.reduce((s,r)=>s+r.audit.exact,0),55);
});

test('a nonliteral quote remains raw and mechanically valid JSON; citation audit cannot repair or score it',()=>{
 const text='B spune „Prefer asta”.',raw=JSON.stringify({model:m.model,choices:[{finish_reason:'stop',message:{content:JSON.stringify({analysis:text})}}],usage:{prompt_tokens:100,completion_tokens:30}});
 const r=assessMinimal({raw,httpStatus:200,error:null},m.requests[0],m.model,'offline-test-key');assert.equal(r.usableAnalysis,true);assert.equal(r.analysis,text);
 const q=auditLiteralCitations(r.analysis,[{id:'b',author:'P2',text:'I prefer this.'}]);assert.equal(q.exact,0);assert.equal(q.semanticValidity,'not-inferred');assert.equal(r.analysis,text);
 assert.equal(r.semanticReview,'pending-not-automatically-scored');assert.equal(r.transport.error,null);
});

test('invalid/incomplete responses retain known costs and cannot become correct abstentions',()=>{
 for(const content of ['not JSON','{"analysis":" "}']){
  const raw=JSON.stringify({model:m.model,choices:[{finish_reason:'stop',message:{content}}],usage:{prompt_tokens:100,completion_tokens:30,estimated_cost:0.00002}});
  const r=assessMinimal({raw,httpStatus:200,error:null},m.requests[0],m.model,'offline-test-key');assert.equal(r.completeReply,true);assert.equal(r.usableAnalysis,false);assert.equal(r.providerEstimatedCostUSD,0.00002);assert.equal(r.reply,content);
 }
 assert.equal(validateAnalysis('{"analysis":"ok","verdict":"support"}').status,'invalid');
});

test('exact request bodies drive new guards and reservation while all old reservations remain',()=>{
 const b=m.budgetMicroUSD;assert.equal(b.priorReserved,1185778);assert.equal(b.currentAvailable,0);assert.equal(b.retainAllPreviousReservations,true);
 for(const q of m.requests){assert.equal(q.body.sha256,sha(c.files[q.body.path]));assert.equal(q.inputGuard,q.body.bytes+4096);assert.equal(q.outputMaximum,1536);assert.equal(q.reservationMicroUSD,Math.ceil((q.inputGuard*10+q.outputMaximum*32)*125/10000));}
 assert.equal(b.requestedReservation,m.requests.reduce((s,r)=>s+r.reservationMicroUSD,0));assert.equal(b.requestedCumulativeCap,b.priorReserved+b.requestedReservation);
 const hash='a'.repeat(64),args=['--paid-qa','--manifest-sha256='+hash,'--cap-micro-usd='+b.requestedCumulativeCap];verifyApproval(args,m,hash);assert.throws(()=>verifyApproval(args,m,'b'.repeat(64)));assert.throws(()=>verifyApproval(args.slice(0,2),m,hash));
});

test('comparison covers corrections AND regressions per axis, boundary cells and all 128 planned cells',()=>{
 const p=JSON.parse(c.files['protocol.json']);assert(p.comparison.includes('corrections and regressions'));assert(p.comparison.includes('128 planned cells'));assert(p.boundaryReporting.includes('without excluding'));assert(p.causality.includes('No independent generalization'));assert(p.next.includes('six-center'));
 assert.equal(m.scope.newGeneralizationTest,false);assert.equal(m.sourceBaseline.rerun,false);assert.equal(m.requestedCalls,32);assert.equal(m.paidCalls,0);
});

test('status verifies offline or rejects the consumed candidate; never retries or dispatches from tests',async()=>{
 const present=await access(join(RUN,'manifest.json')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});if(!present)return;
 const attempted=await access(join(RUN,'attempt.json')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});
 if(attempted)await assert.rejects(verifyFrozen(),/batch-already-attempted-no-retry/);else{const frozen=await verifyFrozen();assert.deepEqual(frozen.manifest,m);}
});
