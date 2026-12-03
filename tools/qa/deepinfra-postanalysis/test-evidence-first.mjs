import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {assemble,buildBody,CANDIDATE_TASK,OLD_SENTENCE,NEW_SENTENCE,CURRENT_CAP,TOTAL_MS,verifyApproval,recentOverlap} from './compare-evidence-first.mjs';
import {RUN as BASE} from './probe-four-centers-delimited.mjs';
import {TASK} from './probe-four-centers.mjs';
import {SCHEMA,validateAnalysis} from './probe-minimal-analysis.mjs';
import {entries,CENTERS} from './evidence-first-fixtures.mjs';
import {sha,LIMITS} from './prepare-paired-details.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';

const c=await assemble(),m=c.manifest,corpus=entries();
test('preparation is not approval or dispatch',()=>{
 assert.equal(m.paidCalls,0);assert.equal(m.state,'prepared-NOT-approved-NOT-dispatched');
 assert.equal(m.budgetMicroUSD.newReservationApproved,false);assert.equal(m.budgetMicroUSD.currentApprovedCap,CURRENT_CAP);
 assert.equal(m.budgetMicroUSD.currentAvailable,0);assert.equal(m.realConversations,false);assert.equal(m.deploy,false);assert.equal(m.productScoresEnabled,false);
});
test('one candidate replaces exactly one task sentence',()=>{
 assert.equal(TASK.split(OLD_SENTENCE).length,2);assert.equal(CANDIDATE_TASK,TASK.replace(OLD_SENTENCE,NEW_SENTENCE));
 assert(!CANDIDATE_TASK.includes('FCD-'));assert(!CANDIDATE_TASK.includes('NEF-'));
 assert(!CANDIDATE_TASK.includes('anyOf'));assert(!CANDIDATE_TASK.includes('160'));
});
test('24 targets, 12 families, both languages stay grouped',()=>{
 assert.equal(corpus.length,24);assert.equal(new Set(corpus.map(e=>e.family)).size,12);
 for(const f of new Set(corpus.map(e=>e.family)))assert.deepEqual(corpus.filter(e=>e.family===f).map(e=>e.language),['ro','en']);
 assert.equal(c.refs.length,96);assert.equal(m.requests.length,48);assert.equal(m.scope.plannedModelJudgments,192);
});
test('minimal schema and original model/generation unchanged for all 48',()=>{
 for(const q of m.requests){const b=JSON.parse(c.files[q.body.path]);assert.deepEqual(b.response_format.json_schema.schema,SCHEMA);
  assert.deepEqual(b.messages.map(x=>Object.keys(x).sort()),[['content','role'],['content','role']]);
  assert(!('references' in b));assert(!('rationale' in b));
  assert.equal(Object.keys(SCHEMA.properties).join(','),'analysis');assert.equal(SCHEMA.additionalProperties,false);
  assert.equal(b.model,'meta-llama/Llama-3.3-70B-Instruct-Turbo');assert.equal(b.max_tokens,1536);
  assert.equal(b.temperature,0);assert.equal(b.top_p,1);assert.equal(b.n,1);assert.equal(b.stream,false);}
});
test('pair differs only in the task, not system/prefix/authors/settings',()=>{
 for(let i=0;i<48;i+=2){const a=m.requests[i],b=m.requests[i+1];assert.equal(a.target,b.target);assert.notEqual(a.arm,b.arm);
  const bodyA=JSON.parse(c.files[a.body.path]),bodyB=JSON.parse(c.files[b.body.path]);
  const base=a.arm==='base'?bodyA:bodyB,next=a.arm==='base'?bodyB:bodyA;
  assert.deepEqual(base.messages[0],next.messages[0]);assert.deepEqual({...base,messages:next.messages},next);
  assert.equal(next.messages[1].content,base.messages[1].content.slice(0,-TASK.length)+CANDIDATE_TASK);}
});
test('counterbalanced first arms in each language',()=>{
 for(const l of ['ro','en'])for(const arm of ['base','evidence-first'])assert.equal(m.requests.filter((q,i)=>i%2===0&&q.inputLanguage===l&&q.arm===arm).length,6);
});
test('physical prefix ends at B, with explicit author and no future',()=>{
 for(const e of corpus){assert.equal(e.messages.at(-1).author,e.target.author);assert.deepEqual(e.target.B,[e.messages.at(-1).id]);
  assert.deepEqual(e.target.eligible_ids,e.messages.map(x=>x.id));
  for(const q of m.requests.filter(q=>q.target===e.id)){const b=JSON.parse(c.files[q.body.path]);
   assert(b.messages[1].content.includes('Autorul contribuției B: '+e.target.author));
   for(const part of e.messages.flatMap(x=>x.parts))assert(b.messages[1].content.includes(part.text));
   for(const other of corpus.filter(x=>x.id!==e.id))assert(!b.messages[1].content.includes(other.id));}
 }
});
test('unknown arms and broken author/eligibility rejected',()=>{
 const template=JSON.parse(c.files[m.requests[0].body.path]);assert.throws(()=>buildBody(template,corpus[0],'other'));
 const e=structuredClone(corpus[0]);e.target.author='other';assert.throws(()=>buildBody(template,e,'base'));
 e.target.author=corpus[0].target.author;e.target.eligible_ids.push('future');assert.throws(()=>buildBody(template,e,'base'));
});
test('fixed references: evidence literal, eligible, never future',()=>{
 for(const e of corpus)for(const r of e.references){assert(['support','counter','abstain'].includes(r.label));assert.equal(r.family,e.family);
  assert.equal(r.provenance.includes('NOT independent'),true);assert.notEqual(r.confidence,'human-gold');
  if(r.label!=='abstain'){assert(r.evidence.length>0);assert(r.evidence.some(x=>e.target.B.includes(x.messageId)));}
  for(const ev of r.evidence){assert(e.target.eligible_ids.includes(ev.messageId));assert.equal(e.messages.find(x=>x.id===ev.messageId).parts.find(p=>p.id===ev.segmentId).text,ev.quote);}
 }
});
test('expression binary; all represented ternary classes and abstention shown',()=>{
 for(const l of ['ro','en']){assert.deepEqual(m.classInventory[l].clarity,{support:10,counter:1,abstain:1});
  assert.deepEqual(m.classInventory[l].continuity,{support:7,counter:1,abstain:4});assert.deepEqual(m.classInventory[l].listening,{support:4,counter:2,abstain:6});
  assert.deepEqual(m.classInventory[l].expression,{support:5,counter:0,abstain:7});}
});
test('history-dependent and constructed controls explicitly separated',()=>{
 assert.equal(corpus.filter(e=>e.requiresHistory).length,2);assert.equal(corpus.filter(e=>e.constructedChallenge).length,4);
 assert.equal(c.refs.filter(r=>r.boundary).length,4);
 const history=corpus.find(e=>e.id==='NEF-06-ro');assert.equal(history.messages.length,4);assert(history.references.every(r=>r.evidence.some(x=>x.messageId===history.messages[0].id)));
});
test('overlap bounded check passed; does not claim independent gold',()=>{
 const o=JSON.parse(c.files['overlap-check.json']);assert.equal(o.historical.exactMatches.length+o.historical.nearMatches.length+o.historical.withinBatchNearMatches.length,0);
 assert.equal(o.recentInspectedFCD.exactMatches.length+o.recentInspectedFCD.nearMatches.length,0);
 assert(recentOverlap(corpus,[corpus[0]]).exactMatches.length>0);
});
test('all body bytes and reservation bounds reproduced',()=>{
 let sum=0;for(const q of m.requests){const bytes=c.files[q.body.path];assert.equal(bytes.length,q.body.bytes);assert.equal(sha(bytes),q.body.sha256);
  assert.equal(q.inputGuard,bytes.length+4096);assert(q.inputGuard<=98304);assert.equal(q.reservationMicroUSD,Math.ceil((q.inputGuard*10+1536*32)*125/10000));sum+=q.reservationMicroUSD;}
 assert.equal(sum,m.budgetMicroUSD.requestedReservation);assert.equal(CURRENT_CAP+sum,m.budgetMicroUSD.requestedCumulativeCap);
});
test('all artifacts and executable source files hashed',async()=>{
 for(const a of m.artifacts)assert.equal(sha(c.files[a.path]),a.sha256);
 for(const a of m.sourceArtifacts)assert.equal(sha(await readFile(a.path)),a.sha256);
});
test('only explicit NEW budget cap and exact manifest hash may approve',()=>{
 const args=['--paid-qa','--manifest-sha256=example','--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap];verifyApproval(args,m,'example');
 assert.throws(()=>verifyApproval(['--paid-qa'],m,'example'));
 assert.throws(()=>verifyApproval(args,m,'other'));
 assert.throws(()=>verifyApproval(args.slice(0,2).concat('--approved-cap-micro-usd='+CURRENT_CAP),m,'example'));
 assert.throws(()=>verifyApproval([...args,'--retry'],m,'example'));
});
test('timeouts and no-retry/no-fallback remain fixed',()=>{
 assert.deepEqual(m.limitsMs.perRequest,LIMITS);assert.equal(TOTAL_MS,13940000);assert.equal(m.limitsMs.total,TOTAL_MS);
 assert.equal(m.retries,0);assert.equal(m.fallback,false);assert.equal(m.redirects,false);assert.equal(m.serial,true);
});
test('analysis decoder rejects empty/malformed/extra fields without repair',()=>{
 assert.equal(validateAnalysis('{"analysis":"text"}').status,'valid');
 for(const s of ['{}','{"analysis":""}','{"analysis":"   "}','{"analysis":null}','{"analysis":"x","label":"support"}','text'])assert.notEqual(validateAnalysis(s).status,'valid');
});
test('literal quote audit is distinct from semantic relevance',()=>{
 const e=corpus[0],s=e.messages.at(-1).parts[0].text;
 assert.equal(auditLiteralCitations('Claritate: „'+s+'”',e.messages).exact,1);
 assert.equal(auditLiteralCitations('Claritate: „'+s.toUpperCase()+'”',e.messages).exact,0);
 const empty=auditLiteralCitations('Fără citate',e.messages);assert.equal(empty.noQuotedText,true);assert.equal(empty.semanticValidity,'not-inferred');
});
test('all old cells retained with unmodified judgments; all 36 problem entries',async()=>{
 const d=JSON.parse(c.files['diagnostic.json']),source=JSON.parse(await readFile(join(BASE,'semantic-judgments.json'),'utf8'));
 assert.equal(d.rows.length,128);assert.equal(d.rows.filter(r=>r.needsIndividualProblemEntry).length,36);assert.equal(d.rows.filter(r=>r.candidateJudgment.referenceBoundaryForDiscussion).length,6);
 for(const r of d.rows){assert.deepEqual(r.candidateJudgment,source.rows.find(x=>x.targetId===r.targetId).cells[r.center]);assert.equal(typeof r.rubric,'string');assert.equal(r.context.futureExposure,false);}
 assert.equal(d.rows.filter(r=>r.regressions.conclusion).length,4);assert(d.rows.every(r=>!r.provenLogicalContradiction));
});
test('CR historical 48 cells and explicit unresolved reconsideration preserved',()=>{
 const d=JSON.parse(c.files['cr-diagnostic.json']);assert.equal(d.rows.length,48);assert(d.rows.every(r=>typeof r.rubric==='string'));
 assert.equal(d.rows.filter(r=>r.ownerContested).length,1);
 assert.equal(d.rows.find(r=>r.targetId==='CRD-07-ro'&&r.center==='reflection').judgment.agreesWithFixedReference,false);
});
test('review has 192 blank cells, no evaluation verdicts prefilled',()=>{
 const r=JSON.parse(c.files['review-blank.json']);assert.equal(r.rows.length,48);
 for(const row of r.rows){assert.equal(row.analysis,null);for(const center of CENTERS)assert(Object.values(row.cells[center]).every(x=>x===null));}
});
