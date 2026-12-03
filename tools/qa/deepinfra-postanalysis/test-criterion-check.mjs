import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {assemble,candidateBody,OLD_CORE,NEW_CORE,BASE,BASE_SHA,CURRENT_CAP,TOTAL_MS,verifyApproval,REGISTER,REGISTER_SHA} from './probe-criterion-check.mjs';
import {TASK} from './probe-four-centers.mjs';
import {SCHEMA,validateAnalysis} from './probe-minimal-analysis.mjs';
import {sha,LIMITS} from './prepare-paired-details.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';

const c=await assemble(),m=c.manifest,base=JSON.parse(await readFile(join(BASE,'manifest.json'),'utf8'));
test('one candidate only; preparation does not approve or dispatch',()=>{
 assert.equal(m.requestedCalls,24);assert.equal(m.reusedBaselineResponses,24);assert.equal(m.paidCalls,0);
 assert.equal(m.budgetMicroUSD.newReservationApproved,false);assert.equal(m.productScoresEnabled,false);assert.equal(m.realConversations,false);assert.equal(m.deploy,false);
 assert(m.requests.every(q=>q.arm==='criterion-check'));assert.equal(m.baseline.arm,'base');assert.equal(m.baseline.rerun,false);
});
test('confirmed registry and historical manifest hashes remain pinned',async()=>{
 assert.equal(sha(await readFile(REGISTER)),REGISTER_SHA);assert.equal(sha(await readFile(join(BASE,'manifest.json'))),BASE_SHA);
 assert.equal(m.baseline.registerSha256,REGISTER_SHA);assert.equal(m.baseline.manifestSha256,BASE_SHA);
});
test('exactly one system block changes; all 24 user messages are byte-equivalent strings',async()=>{
 for(const q of m.requests){const old=base.requests.find(x=>x.id===q.baselineRequest),b=JSON.parse(await readFile(join(BASE,old.body.path),'utf8')),n=JSON.parse(c.files[q.body.path]);
  assert.equal(n.messages[0].content,b.messages[0].content.replace(OLD_CORE,NEW_CORE));assert.deepEqual(n.messages[1],b.messages[1]);
  assert.deepEqual({...n,messages:b.messages},b);assert.equal(n.messages[1].content.endsWith(TASK),true);
 }
});
test('literal rubrics, policy 2 and unchanged shared system instructions preserved',()=>{
 const b=c.files['baseline-system.txt'].toString(),n=c.files['candidate-system.txt'].toString();
 assert.equal(b.slice(0,b.indexOf(OLD_CORE)),n.slice(0,n.indexOf(NEW_CORE)));
 assert.equal(b.slice(b.indexOf(OLD_CORE)+OLD_CORE.length),n.slice(n.indexOf(NEW_CORE)+NEW_CORE.length));
 for(const line of b.split('\n').filter(l=>/^(clarity:|continuity:|listening:|expression \(policy 2;)/.test(l)))assert(n.includes(line));
 assert(n.includes('Nu traduce în interiorul ghilimelelor.'));assert(n.includes('Centrele pot avea rezultate diferite'));
});
test('not another evidence-first ordering or target-answer prompt',()=>{
 assert.equal(NEW_CORE.split('\n').length,4);
 for(const s of ['NEF-','FCD-','CRD-','90','92','96','Am notat','Noted','Începe prin citat','pornește de la un detaliu observabil'])assert(!NEW_CORE.includes(s));
 assert(NEW_CORE.includes('istoricul eligibil'));assert(NEW_CORE.includes('contextul disponibil'));
 assert(!NEW_CORE.includes('anyOf'));assert(!NEW_CORE.includes('160'));
});
test('schema, response format, model and all generation settings identical',()=>{
 for(const q of m.requests){const b=JSON.parse(c.files[q.body.path]);assert.deepEqual(b.response_format.json_schema.schema,SCHEMA);
  assert.equal(b.response_format.json_schema.name,'vibelink_analysis_string_1');assert.equal(b.response_format.json_schema.strict,true);
  assert.equal(b.model,'meta-llama/Llama-3.3-70B-Instruct-Turbo');assert.equal(b.temperature,0);assert.equal(b.top_p,1);assert.equal(b.max_tokens,1536);assert.equal(b.n,1);assert.equal(b.stream,false);}
});
test('input corpus, references and rubrics exactly copied, no re-adjudication',async()=>{
 for(const n of ['corpus.json','references.json','rubrics.json'])assert.deepEqual(c.files[n],await readFile(join(BASE,n)));
 assert.equal(c.corpus.length,24);assert.equal(c.refs.length,96);assert.equal(new Set(c.corpus.map(e=>e.family)).size,12);
 assert.equal(c.refs.filter(r=>r.boundary).length,4);assert.equal(m.scope.alreadyInspected,true);assert.equal(m.scope.wholeConversationAnalysis,false);
});
test('order follows frozen base, not previous candidate or per-center cherry-picking',()=>{
 assert.deepEqual(m.requests.map(q=>q.target),base.requests.filter(q=>q.arm==='base').map(q=>q.target));
 const review=JSON.parse(c.files['baseline-judgments.json']);assert.equal(review.rows.length,96);assert(review.rows.every(r=>r.arm==='base'));
});
test('same physical causal prefixes, authors and message identity',()=>{
 for(const q of m.requests){const e=c.corpus.find(e=>e.id===q.target),b=JSON.parse(c.files[q.body.path]);assert.deepEqual(q.visibleMessages,e.messages.map(x=>x.id));
  assert.deepEqual(q.B,[e.messages.at(-1).id]);assert.equal(e.messages.at(-1).author,q.author);assert(b.messages[1].content.includes('Autorul contribuției B: '+q.author));
  assert.equal(new Set(q.visibleMessages).size,q.visibleMessages.length);}
});
test('existing protection inventories unchanged; no new criterion invented',()=>{
 const p=JSON.parse(c.files['protected-baseline-inventory.json']);assert.equal(p.recognized.length,54);assert.equal(p.grounded.length,52);assert.equal(p.abstentions.length,21);
 const protocol=JSON.parse(c.files['protocol.json']);assert(protocol.preservation.includes('not a new post-hoc acceptance threshold'));
});
test('same review, metric and selection text, with explicit temporal/development limitation',async()=>{
 const old=JSON.parse(await readFile(join(BASE,'protocol.json'),'utf8')),n=JSON.parse(c.files['protocol.json']);
 for(const k of ['review','metrics','selection','coverage','boundaries'])assert.deepEqual(n[k],old[k]);
 assert(n.confounds.includes('Provider nondeterminism/time/load'));assert(n.totalTarget.includes('NOT a selection criterion'));
});
test('independent axes in blank review, no candidate assessments prefilled',()=>{
 const r=JSON.parse(c.files['review-blank.json']);assert.equal(r.rows.length,24);
 for(const row of r.rows){assert.equal(row.analysis,null);assert.equal(Object.keys(row.cells).length,4);for(const cell of Object.values(row.cells))assert(Object.values(cell).every(v=>v===null));}
 const pairs=JSON.parse(c.files['comparison-blank.json']);assert.equal(pairs.rows.length,96);
});
test('all frozen bytes drive guards and reservations; prior amounts not released',()=>{
 let sum=0;for(const q of m.requests){const b=c.files[q.body.path];assert.equal(sha(b),q.body.sha256);assert.equal(b.length,q.body.bytes);
  assert.equal(q.inputGuard,b.length+4096);assert(q.inputGuard<=98304);assert.equal(q.reservationMicroUSD,Math.ceil((q.inputGuard*10+1536*32)*125/10000));sum+=q.reservationMicroUSD;}
 assert.equal(m.budgetMicroUSD.priorReserved,CURRENT_CAP);assert.equal(m.budgetMicroUSD.currentAvailable,0);assert.equal(m.budgetMicroUSD.requestedReservation,sum);assert.equal(m.budgetMicroUSD.requestedCumulativeCap,CURRENT_CAP+sum);
});
test('approval requires exact manifest and NEW cap; insufficient old cap rejected',()=>{
 const args=['--paid-qa','--manifest-sha256=test','--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap];verifyApproval(args,m,'test');
 assert.throws(()=>verifyApproval(args,m,'wrong'));assert.throws(()=>verifyApproval(['--paid-qa'],m,'test'));
 assert.throws(()=>verifyApproval(args.slice(0,2).concat('--approved-cap-micro-usd='+CURRENT_CAP),m,'test'));
 assert.throws(()=>verifyApproval([...args,'--retry'],m,'test'));
});
test('same transport, finite total, no retry/fallback/redirects',()=>{
 assert.deepEqual(m.limitsMs.perRequest,LIMITS);assert.equal(TOTAL_MS,6980000);assert.equal(m.limitsMs.total,TOTAL_MS);
 assert.equal(m.retries,0);assert.equal(m.fallback,false);assert.equal(m.redirects,false);assert.equal(m.serial,true);
});
test('mechanical JSON and citations do not become semantic scoring or repairs',()=>{
 assert.equal(validateAnalysis('{"analysis":"x"}').status,'valid');assert.notEqual(validateAnalysis('{"analysis":" "}').status,'valid');
 const e=c.corpus[0],text=e.messages.at(-1).parts[0].text,a=auditLiteralCitations('„'+text+'”',e.messages);assert.equal(a.exact,1);assert.equal(a.semanticValidity,'not-inferred');
 assert.equal(auditLiteralCitations('„'+text.toUpperCase()+'”',e.messages).exact,0);
});
test('executable sources and report snapshots verified without modifying originals',async()=>{
 for(const f of m.sourceArtifacts)assert.equal(sha(await readFile(f.path)),f.sha256);
 for(const f of JSON.parse(c.files['baseline-outputs.json']))for(const k of ['body','receipt','analysis','reply'])assert.equal(sha(await readFile(f[k].path)),f[k].sha256);
 for(const a of m.artifacts)assert.equal(sha(c.files[a.path]),a.sha256);
});
test('bad baseline/modified format cannot be silently treated as compatible',()=>{
 const first=JSON.parse(c.files[m.requests[0].body.path]);assert.throws(()=>candidateBody(first));
 first.messages[0].content=first.messages[0].content.replace(NEW_CORE,OLD_CORE);first.messages[1].content+=' other';assert.throws(()=>candidateBody(first));
});
