import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {assemble,candidateBody,compareReviewed,verifyApproval,BASE,CURRENT_CAP,TOTAL_MS,ANCHOR,ADDITION,PARSER_SHA} from './probe-full-eight-grounding.mjs';
import {sha,LIMITS} from './prepare-paired-details.mjs';
import {SCHEMA} from './probe-minimal-analysis.mjs';
const c=await assemble(),m=c.manifest,base=c.baselineRows,deficit=JSON.parse(c.files['deficit-audit.json']);
// Artificial review rows below test decision logic ONLY; they are not model results.
const docGain=()=>{const rows=structuredClone(base);for(const r of rows)if(r.correctGroundedConclusionAndExplanation&&!r.fullySupported){r.literalEvidenceConditionMet=true;r.fullySupported=true;}return rows;};
const find=(rows,id)=>rows.find(r=>r.id===id);

test('twelve documented deficits split into ten missing quotations and two nonliteral, not insufficient evidence',()=>{
 assert.equal(deficit.cells.length,12);assert.deepEqual(deficit.counts,{'missing-quote':10,'nonliteral-or-no-eligible-B-quote':2,'insufficient-evidence':0,'other-needs-inspection':0});
 assert.equal(deficit.affectedResponses.length,5);assert(deficit.cells.every(r=>r.originalEvidenceSufficient&&r.originalEvidenceRelevant&&!r.originalLiteralCondition));
 assert.equal(new Set(deficit.cells.filter(r=>r.cause==='missing-quote').map(r=>r.request)).size,4);
 assert(deficit.cells.filter(r=>r.cause!=='missing-quote').every(r=>r.request==='10'&&r.quoteAudit.occurrences[0].quote.startsWith('în programul')));
});
test('other five correct-verdict explanation failures remain separate and unaltered',()=>{
 assert.equal(deficit.outsideThese12.length,5);assert(deficit.outsideThese12.some(r=>r.id==='NEW-RO-02:t11:clarity'&&r.note.includes('stăpânește')));
 assert(deficit.outsideThese12.some(r=>r.id==='NEW-EN-01:t2:listening'&&!r.evidenceSufficient));
});
test('all 24 bodies differ only by the two declared general system sentences',async()=>{
 for(const q of m.requests){const old=await readFile(join(BASE,q.body.path)),b=JSON.parse(old),p=JSON.parse(c.files[q.body.path]);
  assert.deepEqual(candidateBody(b),p);assert.deepEqual(p.messages[1],b.messages[1]);assert.deepEqual({...p,messages:b.messages},b);
  assert.equal(p.messages[0].content.replace('\n'+ADDITION,''),b.messages[0].content);assert.equal(p.messages[0].content.split(ADDITION).length,2);
  assert.deepEqual(Buffer.from(JSON.stringify({...p,messages:b.messages})),old);}
});
test('existing quote language instruction and every literal rubric/note are retained',()=>{
 const before=c.files['baseline-system.txt'].toString(),after=c.files['candidate-system.txt'].toString();assert(before.includes(ANCHOR));assert(after.includes(ANCHOR));
 assert.equal(after.replace('\n'+ADDITION,''),before);for(const line of before.split('\n'))assert(after.includes(line));
 assert(ADDITION.includes('aceeași analiză'));assert(ADDITION.includes('fără să fie repetat'));assert(ADDITION.includes('nedemonstrate'));
});
test('no tested replies, IDs, expected class quota or illustrative chapter answer is added to prompt',()=>{
 for(const text of ['NEW-RO','NEW-EN','t11','cartonaș','cinci minute','size seven','130/144','stăpânește','90–92'])assert(!ADDITION.includes(text));
 assert(!ADDITION.includes('în fiecare secțiune'));assert(!ADDITION.includes('160'));assert.equal(ADDITION.split('. ').length,2);
});
test('sampling, model, endpoint, minimal schema and output maximum remain unchanged',()=>{
 assert.equal(m.model,'meta-llama/Llama-3.3-70B-Instruct-Turbo');assert.equal(m.endpoint,'https://api.deepinfra.com/v1/openai/chat/completions');
 for(const q of m.requests){const b=JSON.parse(c.files[q.body.path]);assert.deepEqual(b.response_format.json_schema.schema,SCHEMA);
  assert.equal(b.temperature,0);assert.equal(b.top_p,1);assert.equal(b.n,1);assert.equal(b.stream,false);assert.equal(b.max_tokens,2304);}
 assert.deepEqual(Object.keys(m.schema.properties),['analysis']);assert.equal(m.schema.additionalProperties,false);
});
test('same target order and physical eligible prefixes; opening A absent for both conversations',async()=>{
 const old=JSON.parse(await readFile(join(BASE,'manifest.json')));assert.deepEqual(m.requests.map(q=>q.target),old.requests.map(q=>q.target));
 for(const q of m.requests){const t=c.targets.find(t=>t.key===q.target);assert.deepEqual(q.visibleMessages,t.prefix.map(m=>m.id));assert.equal(q.author,t.prefix.at(-1).author);
  assert.deepEqual(q.A,t.A);assert.deepEqual(q.B,t.B);assert(q.visibleMessages.length===q.ordinal+1);}
 assert.deepEqual(m.requests.filter(q=>q.ordinal===0).map(q=>q.A),[[],[]]);
});
test('fixed references and five disputes remain byte-identical and separate from payloads',async()=>{
 for(const n of ['references.json','reference-differences.json','conversations.json','targets.json','rubrics.json','structural-facts.json','schema.json','task.txt'])assert.deepEqual(c.files[n],await readFile(join(BASE,n)));
 const refs=JSON.parse(c.files['references.json']);assert.equal(refs.length,144);assert.equal(refs.filter(r=>r.referenceBoundary).length,5);
 assert.equal(refs.filter(r=>r.label==='counter').length,0);assert.equal(m.scope.comparedModelJudgments,288);assert.equal(m.reusedBaselineReplies,24);
});
test('parser v2 and structural calculators unchanged, no second synthesis request',()=>{
 assert.equal(m.parser.verificationSha256,PARSER_SHA);assert.equal(m.parser.changed,false);assert.equal(m.scope.extraSynthesisCalls,0);assert.equal(m.scope.filterApplied,false);
 const p=JSON.parse(c.files['participant-blueprint.json']);assert.equal(p.parserVersion,'full-eight-section-parser-2');assert.equal(p.participants.length,4);
 assert.equal(p.coverage.receivedResults,0);for(const s of c.structural){assert(s.provenance.includes('synthetic'));assert.equal(s.observations.rhythm.pooledReplyTiming.medianMs,18000);}
});
test('candidate review is blank for all 144 cells; baseline review is copied byte-identically',async()=>{
 const blank=JSON.parse(c.files['review-blank.json']);assert.equal(blank.rows.length,144);assert(blank.rows.every(r=>r.interpretedLabel===null&&r.fullySupported===null&&r.conclusionAgreement===null));
 assert.deepEqual(c.files['baseline-semantic-judgments.json'],await readFile(join(BASE,'semantic-judgments.json')));
 assert.equal(JSON.parse(c.files['comparison-blank.json']).rows.length,144);
});
test('predeclared prior gate retained, explicit protection fixed before new inference',()=>{
 const p=JSON.parse(c.files['protocol.json']);assert(p.selection.includes('BOTH RO and EN'));assert(p.selection.includes('no per-center/language drop'));
 assert(p.explicitConservativeProtection.includes('no individual'));assert(p.explicitConservativeProtection.includes('no center/language'));
 assert(p.documentationVsSemantics.includes('documentation-only'));assert.equal(JSON.parse(c.files['protected-behaviors.json']).rows.length,78);
});
test('identity comparison cannot advance',()=>{
 const p=compareReviewed(base,structuredClone(base));assert.equal(p.decision.advance,false);assert.equal(p.changes.fullCorrection,0);assert.equal(p.pairs.length,144);assert.equal(p.disputed.length,5);
 assert.deepEqual(p.decision.gates,[]);assert.deepEqual(p.decision.protectedLost,[]);
});
test('pure citation gains are documentation-only, not new recovered semantic behaviors',()=>{
 const p=compareReviewed(base,docGain());assert.equal(p.decision.advance,true);assert.equal(p.changes.documentationOnlyGain,12);assert.equal(p.changes.newSemanticBehaviorRecovery,0);
 assert.equal(p.aggregate.candidate.conclusionAgreement,130);assert.equal(p.aggregate.candidate.correctGroundedConclusionAndExplanation,125);assert.equal(p.aggregate.candidate.fullySupported,125);
 for(const l of ['ro','en'])assert(p.recovery[l].candidate>p.recovery[l].base);
});
test('a gain confined to RO does not meet the predeclared both-language criterion',()=>{
 const rows=structuredClone(base);for(const r of rows)if(r.language==='ro'&&r.correctGroundedConclusionAndExplanation&&!r.fullySupported){r.literalEvidenceConditionMet=true;r.fullySupported=true;}
 assert.equal(compareReviewed(base,rows).decision.advance,false);
});
test('citation credit elsewhere cannot compensate loss of a correct grounded positive',()=>{
 const rows=docGain(),r=find(rows,'NEW-RO-02:t0:clarity');Object.assign(r,{interpretedLabel:'abstain',conclusionAgreement:false,concreteCorrectExplanation:false,
  correctGroundedConclusionAndExplanation:false,fullySupported:false,evidenceRelevant:false,evidenceSufficient:false,realLackForAbstention:false,positiveSupportOmitted:true});
 const p=compareReviewed(base,rows);assert.equal(p.decision.advance,false);assert(p.decision.protectedLost.includes(r.id));assert(p.decision.gates.some(g=>g.center==='clarity'&&g.language==='ro'));
 assert(p.aggregate.candidate.fullySupported>113);
});
test('increased unjustified observations prevent advance despite more quotes',()=>{
 const rows=docGain(),r=find(rows,'NEW-EN-01:t10:expression');Object.assign(r,{interpretedLabel:'support',unjustifiedObservation:true});
 const p=compareReviewed(base,rows);assert.equal(p.decision.advance,false);assert(p.decision.gates.some(g=>g.center==='expression'&&g.language==='en'));
});
test('a lost grounded abstention is not hidden by documentation gains',()=>{
 const rows=docGain(),r=find(rows,'NEW-EN-01:t9:reflection');Object.assign(r,{concreteCorrectExplanation:false,correctGroundedConclusionAndExplanation:false,fullySupported:false});
 const p=compareReviewed(base,rows);assert.equal(p.decision.advance,false);assert(p.decision.gates.some(g=>g.center==='reflection'&&g.language==='en'));
});
test('candidate scores cannot omit cells, change fixed references, participants or binary classes',()=>{
 assert.throws(()=>compareReviewed(base,base.slice(1)));const rr=structuredClone(base);rr[0].participant='other';assert.throws(()=>compareReviewed(base,rr));
 const b=structuredClone(base);b[0].reference='abstain';assert.throws(()=>compareReviewed(base,b));
 const ex=structuredClone(base);ex.find(r=>r.center==='expression').interpretedLabel='counter';assert.throws(()=>compareReviewed(base,ex));
 const missing=structuredClone(base);missing[0].fullySupported=null;assert.throws(()=>compareReviewed(base,missing));
});
test('incorrect evidence cannot be silently credited as an integral result',()=>{
 const rows=docGain();rows[0].evidenceSufficient=false;assert.throws(()=>compareReviewed(base,rows));
});
test('paired totals and all per-center/language changes reconcile, with disputes retained',()=>{
 const p=compareReviewed(base,docGain());let n=0,corrections=0;for(const l of ['ro','en'])for(const g of Object.values(p.grouped[l])){assert.equal(g.base.n,12);assert.equal(g.candidate.n,12);n+=g.base.n;corrections+=g.changes.fullCorrection;}
 assert.equal(n,144);assert.equal(corrections,p.changes.fullCorrection);assert.equal(p.disputed.length,5);assert.equal(p.decision.perCenterArmMixing,false);
});
test('budget uses exact new body bytes and old 2304 output allowance; no released reserves',()=>{
 let sum=0;for(const q of m.requests){const b=c.files[q.body.path];assert.equal(b.length,q.body.bytes);assert.equal(sha(b),q.body.sha256);assert.equal(q.inputGuard,b.length+4096);
  assert.equal(q.reservationMicroUSD,Math.ceil((q.inputGuard*10+2304*32)*125/10000));sum+=q.reservationMicroUSD;}
 assert.equal(sum,55846);assert.equal(m.budgetMicroUSD.priorReserved,CURRENT_CAP);assert.equal(CURRENT_CAP,1418803);assert.equal(m.budgetMicroUSD.currentAvailable,0);
 assert.equal(m.budgetMicroUSD.requestedCumulativeCap,1474649);assert.equal(m.budgetMicroUSD.retainAllPreviousReservations,true);assert.equal(m.budgetMicroUSD.newReservationApproved,false);
});
test('only exact manifest hash and explicit new cap authorize dispatch; no retry/fallback flags',()=>{
 const args=['--paid-qa','--manifest-sha256=test','--approved-cap-micro-usd=1474649'];verifyApproval(args,m,'test');assert.throws(()=>verifyApproval(args,m,'different'));
 assert.throws(()=>verifyApproval(args.slice(0,2),m,'test'));assert.throws(()=>verifyApproval([...args,'--retry'],m,'test'));
 assert.throws(()=>verifyApproval(['--paid-qa','--manifest-sha256=test','--approved-cap-micro-usd=1418803'],m,'test'));
 assert.equal(m.retries,0);assert.equal(m.fallback,false);assert.equal(m.redirects,false);assert.equal(m.serial,true);assert.equal(m.paidCalls,0);
});
test('same stage deadlines, 24-call limit and no real conversations/deployment/scores',()=>{
 assert.deepEqual(m.limitsMs.perRequest,LIMITS);assert.equal(m.limitsMs.total,TOTAL_MS);assert.equal(TOTAL_MS,6980000);assert.equal(m.requestedCalls,24);
 assert.equal(m.realConversations,false);assert.equal(m.deploy,false);assert.equal(m.productScoresEnabled,false);assert.equal(m.responseBytesMaximum,1048576);
});
test('all source hashes and prepared artifact hashes verify without changing the baseline',async()=>{
 for(const f of m.sourceArtifacts)assert.equal(sha(await readFile(f.path)),f.sha256);for(const f of m.artifacts)assert.equal(sha(c.files[f.path]),f.sha256);
 assert.equal(m.baseline.semanticTotals.verdict,130);assert.equal(m.baseline.semanticTotals.grounded,125);assert.equal(m.baseline.semanticTotals.full,113);
});
