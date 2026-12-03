import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {assemble,participantViews,executeSerial,transportSummary,verifyApproval,userText} from './probe-fresh-paired-eight.mjs';
import {ARMS,compareFresh} from './fresh-paired-comparison.mjs';
import {candidateBody,BASE as OLD_BASE,RUN as OLD_CANDIDATE} from './probe-full-eight-grounding.mjs';
import {sha,LIMITS} from './prepare-paired-details.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';

const c=await assemble(),m=c.manifest,refs=c.references;
const body=q=>JSON.parse(c.files[q.body.path]);
const allReviewed=()=>ARMS.flatMap(arm=>refs.map(ref=>({arm,id:ref.id,presentationStatus:'available',reviewLocator:{method:'parser-v2',spans:[{start:0,end:1}]},
 technicalUnavailable:false,interpretedLabel:ref.label,concreteCorrectExplanation:true,evidenceRelevant:true,evidenceSufficient:true,explanationFullyInRequestedLanguage:true,
 verifiedRelevantBQuoteInAnalysis:ref.label!=='abstain',realLackForAbstention:ref.label==='abstain',contradiction:false,note:'Synthetic row for offline decision tests, not a provider output.'})));
const makeGain=(arm='candidate',languages=['ro','en'])=>{const r=allReviewed();for(const l of languages){
 for(const ref of refs.filter(r=>r.language===l&&!r.referenceBoundary&&r.label==='support').slice(0,2))r.find(r=>r.id===ref.id&&r.arm!==arm).verifiedRelevantBQuoteInAnalysis=false;
 }return r;};

test('eight new distinct families, both participants, every turn, 576 planned judgments',()=>{
 assert.equal(c.conversations.length,8);assert.equal(new Set(c.conversations.map(x=>x.family)).size,8);assert.equal(c.targets.length,48);assert.equal(m.scope.semanticJudgments,576);
 assert.equal(m.scope.reusedReplies,0);for(const l of ['ro','en'])assert.equal(c.conversations.filter(x=>x.language===l).length,4);
 for(const v of c.conversations)for(const a of ['P1','P2'])assert.equal(c.targets.filter(t=>t.conversationId===v.id&&t.author===a).length,3);
});
test('adjacent serial pairs have deterministic balance by language, family and participant',()=>{
 assert.equal(m.requests.length,96);const first=m.requests.filter(q=>q.withinPair===1);
 for(const arm of ARMS){assert.equal(first.filter(q=>q.arm===arm).length,24);
  for(const l of ['ro','en'])for(const a of ['P1','P2'])assert.equal(first.filter(q=>q.arm===arm&&q.inputLanguage===l&&q.author===a).length,6);
  for(const v of c.conversations)assert.equal(first.filter(q=>q.arm===arm&&q.conversationId===v.id).length,3);}
 for(let i=0;i<96;i+=2){const [a,b]=m.requests.slice(i,i+2);assert.equal(a.target,b.target);assert.equal(a.pair,b.pair);assert.notEqual(a.arm,b.arm);assert.deepEqual([a.withinPair,b.withinPair],[1,2]);}
});
test('frozen prompts and generation reused, and user payload identical within each pair',async()=>{
 const before=JSON.parse(await readFile(join(OLD_BASE,'request-01.json'),'utf8')),after=JSON.parse(await readFile(join(OLD_CANDIDATE,'request-01.json'),'utf8'));
 for(const t of c.targets){const b=body(m.requests.find(q=>q.target===t.key&&q.arm==='base')),a=body(m.requests.find(q=>q.target===t.key&&q.arm==='candidate'));
  assert.deepEqual(candidateBody(b),a);assert.deepEqual(b.messages[1],a.messages[1]);assert.deepEqual({...b,messages:before.messages},before);assert.deepEqual({...a,messages:after.messages},after);
  assert.deepEqual(a.messages[0],after.messages[0]);assert.deepEqual(b.messages[0],before.messages[0]);assert.equal(a.max_tokens,2304);assert.deepEqual(a.response_format.json_schema.schema,m.schema);}
});
test('prefixes contain only eligible turns and never annotation, timestamps or previous outputs',async()=>{
 const task=await readFile(join(OLD_BASE,'task.txt'),'utf8');
 for(const q of m.requests){const t=c.targets.find(t=>t.key===q.target),v=c.conversations.find(x=>x.id===t.conversationId),text=body(q).messages[1].content;
  assert.equal(text,userText(t,task));assert.deepEqual(t.prefix,v.messages.slice(0,t.ordinal+1));assert.deepEqual(q.visibleMessages,t.prefix.map(x=>x.id));
  assert(text.includes('Autorul contribuției B: '+t.author));assert(!text.includes('1800000000000'));assert(!text.includes('referenceBoundary'));assert(!text.includes('providerPredictionsSeen'));
  for(const msg of v.messages)assert.equal(text.includes('['+msg.id+' | '),t.eligible_ids.includes(msg.id));}
});
test('all active classes represented in non-disputed references; binary Expression stays binary',()=>{
 assert.equal(refs.length,288);assert.equal(refs.filter(r=>r.referenceBoundary).length,8);
 for(const l of ['ro','en'])for(const center of SEMANTIC){const rs=refs.filter(r=>r.language===l&&r.center===center);assert.equal(rs.length,24);
  const expected=center==='expression'?['abstain','support']:['abstain','counter','support'];
  assert.deepEqual([...new Set(rs.filter(r=>!r.referenceBoundary).map(r=>r.label))].sort(),expected);}
});
test('references are AI pre-prediction and all evidence is literal and eligible',()=>{
 for(const r of refs){assert.equal(r.provenance.providerPredictionsSeen,false);assert.equal(r.provenance.independentHuman,false);assert(r.rationale);
  const t=c.targets.find(t=>t.key===r.targetKey);assert.deepEqual(r.eligibleIds,t.eligible_ids);
  if(r.label==='abstain'){assert.equal(r.evidence.length,0);assert(r.missing);}else assert(r.evidence.some(e=>t.B.includes(e.id)));
  for(const e of r.evidence){const msg=t.prefix.find(m=>m.id===e.id);assert(msg);assert.equal(Array.from(msg.parts.map(p=>p.text).join('')).slice(e.start,e.end).join(''),e.quote);}
  if(r.referenceBoundary){assert(r.boundaryReason);assert.notEqual(r.label,r.alternative);}}
});
test('novelty check inspected historical corpora without reusing substantive turns',()=>{
 const a=JSON.parse(c.files['novelty-audit.json']);assert.equal(a.families.length,8);assert(a.historicalNormalizedMessages>100);assert.equal(a.checkedCorpusFiles.length,11);assert.deepEqual(a.longDuplicates,[]);
});
test('historical failed candidate remains historical; fresh review and decision are blank',()=>{
 const h=JSON.parse(c.files['historical-decision.json']),n=JSON.parse(c.files['fresh-decision.json']),r=JSON.parse(c.files['review-blank.json']);
 assert.deepEqual(h.integral,{base:113,candidate:123});assert.equal(h.decision.advance,false);assert.equal(h.appliesToFreshComparison,false);
 assert.equal(n.state,'pending-no-fresh-predictions');assert.equal(r.rows.length,576);assert(r.rows.every(x=>x.interpretedLabel===null&&x.technicalUnavailable===null));
 assert.throws(()=>compareFresh(refs,r.rows));
});
test('parser and local structural views are identical implementations in both arms',()=>{
 const views=participantViews(c,[],true);assert.deepEqual(c.structural.map(x=>x.independentArithmeticAgreement),Array(16).fill(true));
 for(const arm of ARMS){const v=views[arm];assert.equal(v.participants.length,16);assert.equal(v.plannedSemanticJudgments,288);assert.equal(v.parserVersion,m.parser.version);
  assert.equal(v.coverage.receivedResults,0);assert.equal(v.coverage.unattributedOrUnavailable,288);assert.equal(v.extraSynthesisCalls,0);
  for(const p of v.participants){assert.equal(p.plannedContributions,3);assert.equal(Object.keys(p.centers).length,8);assert.equal(p.centers.rhythm.score,null);}}
 assert.deepEqual(views.base.participants.map(p=>p.centers.rhythm),views.candidate.participants.map(p=>p.centers.rhythm));
});
test('exact budget reservation uses wire bytes, existing cap, and no release or implicit approval',()=>{
 let total=0;for(const q of m.requests){assert.equal(q.body.sha256,sha(c.files[q.body.path]));assert.equal(q.inputGuard,c.files[q.body.path].length+4096);
  assert.equal(q.reservationMicroUSD,Math.ceil((q.inputGuard*10+2304*32)*125/10000));total+=q.reservationMicroUSD;}
 const b=m.budgetMicroUSD;assert.equal(b.priorReserved,1474649);assert.equal(b.currentAvailable,0);assert.equal(b.requestedReservation,total);assert.equal(b.requestedCumulativeCap,1474649+total);
 assert.equal(b.newReservationApproved,false);assert.equal(b.retainAllPreviousReservations,true);assert.equal(m.paidCalls,0);assert.equal(m.retries,0);assert.equal(m.fallback,false);
 assert.deepEqual(m.limitsMs.perRequest,LIMITS);
});
test('only exact new cap and manifest SHA pass launch gate',()=>{
 const args=['--paid-qa','--manifest-sha256=expected','--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap];verifyApproval(args,m,'expected');
 assert.throws(()=>verifyApproval(args,m,'changed'));assert.throws(()=>verifyApproval([...args,'--retry'],m,'expected'));assert.throws(()=>verifyApproval([args[0],args[1],'--approved-cap-micro-usd=1474649'],m,'expected'));
});
const mock=(content,usage={prompt_tokens:1000,completion_tokens:100})=>({raw:JSON.stringify({model:m.model,choices:[{finish_reason:'stop',message:{content}}],usage}),error:null,httpStatus:200});
async function simulated(send){const attempts=[],saved=[];
 const r=await executeSerial(c,'test-key-never-a-real-secret',{deadline:Infinity,send,saveAttempt:async q=>attempts.push(q.id),saveResult:async r=>saved.push(r.request)});return{...r,attempts,saved};
}
test('serial mock sends exactly the frozen bytes once each, keeps complete invalid JSON without retry',async()=>{
 let i=0;const r=await simulated(async b=>{assert.deepEqual(b,c.files[m.requests[i].body.path]);return mock(i++===0?'not-json':JSON.stringify({analysis:'offline mock'}));});
 assert.equal(i,96);assert.equal(r.results.length,96);assert.equal(r.stopped,null);assert.equal(r.results[0].usableAnalysis,false);assert.equal(r.results[1].usableAnalysis,true);
 assert.deepEqual(r.attempts,m.requests.map(q=>q.id));assert.deepEqual(r.attempts,r.saved);
});
test('fatal transport or budget stop saves attempted receipt and never dispatches next arm',async()=>{
 for(const outcome of [{raw:null,error:'headers-timeout',httpStatus:null},mock(JSON.stringify({analysis:'offline mock'}),{prompt_tokens:999999,completion_tokens:0})]){
  let calls=0;const r=await simulated(async()=>{calls++;return outcome;});assert.equal(calls,1);assert.equal(r.results.length,1);assert(r.stopped);
  assert.deepEqual(r.attempts,['01']);assert.deepEqual(r.saved,['01']);const p=participantViews(c,r.results,true);assert.equal(p.candidate.coverage.receivedResults,0);}
});
test('missing billing remains unknown and unattempted requests are distinct from failures',async()=>{
 const r=await simulated(async()=>({raw:null,error:'headers-timeout',httpStatus:null}));
 const t=transportSummary(m.requests,r.results);
 assert.equal(t.receipts,1);assert.equal(t.unattempted.length,95);assert.equal(t.complete,0);
 assert.deepEqual(t.providerEstimatedCostUSD,{known:0,unknown:1,sumKnown:null});assert.equal(t.actualInvoicedCostUSD,null);
});
test('candidate can clear the gate through document gains without claiming semantic recovery',()=>{
 const a=compareFresh(refs,makeGain());assert.equal(a.decision.outcome,'clear-candidate-advantage');assert.equal(a.aggregate.documentaryGains,4);assert.equal(a.aggregate.newlyGroundedPresent,0);
 assert.equal(a.technical.reviewablePairs,288);assert.equal(a.participants.length,16);assert(a.participants.every(p=>p.base.n===18&&p.candidate.n===18));
 assert.equal(a.conversations.length,8);assert(a.conversations.every(c=>c.base.n===36&&c.candidate.n===36));
});
test('mirrored rule distinguishes clear base advantage from mixed or one-language-only gains',()=>{
 assert.equal(compareFresh(refs,makeGain('base')).decision.outcome,'clear-base-advantage');
 assert.equal(compareFresh(refs,makeGain('candidate',['ro'])).decision.outcome,'mixed-no-clear-advantage');
 assert.equal(compareFresh(refs,allReviewed()).decision.outcome,'mixed-no-clear-advantage');
});
test('false observations cannot be compensated by more correct citations',()=>{
 const rs=makeGain(),ref=refs.find(r=>r.language==='ro'&&r.center==='listening'&&r.label==='abstain'&&!r.referenceBoundary);
 rs.find(r=>r.arm==='candidate'&&r.id===ref.id).interpretedLabel='support';const a=compareFresh(refs,rs);
 assert.equal(a.decision.outcome,'mixed-no-clear-advantage');assert(a.decision.candidate.groupViolations.some(g=>g.center==='listening'&&g.unjustified===1));
 assert.equal(a.grouped.ro.listening.candidate.falseSupport,1);assert.equal(a.grouped.ro.listening.changes.unjustified.regressions,1);
});
test('correct verdict with insufficient evidence remains distinct from false verdict and blocks a net increase',()=>{
 const rs=makeGain(),ref=refs.find(r=>r.language==='ro'&&r.center==='listening'&&r.label==='support'&&!r.referenceBoundary);
 const row=rs.find(r=>r.arm==='candidate'&&r.id===ref.id);row.evidenceSufficient=false;
 const a=compareFresh(refs,rs),pair=a.pairs.find(p=>p.id===ref.id);
 assert.equal(pair.candidate.conclusionAgreement,true);assert.equal(pair.candidate.fullySupported,false);
 assert.equal(pair.candidate.unjustifiedObservation,false);assert.equal(pair.candidate.unsubstantiatedPresentObservation,true);
 assert.equal(a.decision.outcome,'mixed-no-clear-advantage');assert(a.decision.candidate.groupViolations.some(g=>g.center==='listening'&&g.unsubstantiated===1));
});
test('protected counter loss is a semantic regression, not just an aggregate loss',()=>{
 const rs=makeGain(),ref=refs.find(r=>r.center==='reflection'&&r.label==='counter'),r=rs.find(r=>r.arm==='candidate'&&r.id===ref.id);r.interpretedLabel='abstain';
 const a=compareFresh(refs,rs);assert.equal(a.decision.outcome,'mixed-no-clear-advantage');assert(a.decision.candidate.protectedLost.includes(ref.id));assert.equal(a.aggregate.candidate.counterOmitted,1);
});
test('an unavailable cell stays in denominator and cannot be scored as an abstention or gain',()=>{
 const rs=makeGain(),r=rs.find(r=>r.arm==='candidate'&&r.interpretedLabel==='support');
 Object.assign(r,{technicalUnavailable:true,interpretedLabel:null,reviewLocator:null,presentationStatus:'technical-unavailable',concreteCorrectExplanation:false,evidenceRelevant:false,evidenceSufficient:false,explanationFullyInRequestedLanguage:false,verifiedRelevantBQuoteInAnalysis:false});
 const a=compareFresh(refs,rs);assert.equal(a.decision.outcome,'inconclusive-technical');assert.equal(a.aggregate.candidate.n,288);assert.equal(a.aggregate.candidate.presentUnmeasured,1);
 assert.equal(a.aggregate.candidate.positiveSupportOmitted,0);assert.equal(a.technical.reviewablePairs,287);assert.equal(a.pairs.find(p=>p.id===r.id).changes.semanticComparable,false);
});
test('manual raw span recovers reviewability but does not increase automatic parser coverage',()=>{
 const rs=makeGain(),r=rs.find(r=>r.arm==='candidate');r.presentationStatus='center-not-delimited';assert.throws(()=>compareFresh(refs,rs));
 r.reviewLocator.method='manual-raw-span';const a=compareFresh(refs,rs);assert.equal(a.technical.reviewablePairs,288);assert.equal(a.aggregate.candidate.automaticSections,287);
 assert.equal(a.aggregate.candidate.manualRawSections,1);assert.equal(a.decision.outcome,'clear-candidate-advantage');
});
test('all frozen source/artifact hashes verify without network',async()=>{
 for(const f of m.sourceArtifacts)assert.equal(sha(await readFile(f.path)),f.sha256);for(const f of m.artifacts)assert.equal(sha(c.files[f.path]),f.sha256);
});
