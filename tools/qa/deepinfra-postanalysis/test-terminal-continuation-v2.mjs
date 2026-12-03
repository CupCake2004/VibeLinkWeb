import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assemble,executeNew,approval,CURRENT_CAP,TOTAL} from './probe-terminal-continuation-v2.mjs';
import {evaluate,modelOnly,FIELDS} from './terminal-continuation-report-v2.mjs';
import {sha} from './prepare-paired-details.mjs';
import {BEGIN,END,CENTERS} from './terminal-verdict-contract.mjs';
import {ORDER} from './terminal-verdict-protocol.mjs';
let c;const key='offline-continuation-key-never-sent';
test.before(async()=>{c=await assemble();c.manifestSha=sha(Buffer.from(JSON.stringify(c.manifest,null,2)+'\n'));});
const prose='Claritate: Text fictiv pentru test.\nContinuitate: Text fictiv pentru test.\nAscultare: Text fictiv pentru test.\nExprimare: Text fictiv pentru test.\nClarificare: Text fictiv pentru test.\nReflecție: Text fictiv pentru test. ';
const analysis=(labels={})=>prose+BEGIN+'\n'+CENTERS.map(k=>k+'='+(labels[k]??'support')).join('\n')+'\n'+END;
const outcome=(content,{finish='stop',model='meta-llama/Llama-3.3-70B-Instruct-Turbo',usage=true}={})=>({raw:JSON.stringify({model,choices:[{finish_reason:finish,message:{content}}],...(usage?{usage:{prompt_tokens:100,completion_tokens:100,estimated_cost:.000042}}:{})}),error:null,stage:'body-complete',httpStatus:200,timing:{elapsedMs:1}});
async function simulate(send,extra={}){const attempts=[],saved=[];const run=await executeNew(c,key,{send,deadline:performance.now()+TOTAL,saveAttempt:async q=>attempts.push(q.id),saveResult:async r=>saved.push(r),...extra});return{...run,attempts,saved};}
test('exact original selection: t6 reused once, eleven new calls, 5 RO/6 EN, total 12/72',()=>{
 assert.deepEqual(c.targets.map(t=>t.key),ORDER);assert.deepEqual(c.manifest.requests.map(q=>q.target),ORDER.slice(1));assert.deepEqual(c.manifest.requests.map(q=>q.id),['02','03','04','05','06','07','08','09','10','11','12']);assert.equal(c.manifest.requests.length,11);assert.equal(c.manifest.scope.plannedCells,72);assert.equal(c.manifest.scope.reusedCells,6);assert.equal(c.manifest.scope.newCells,66);assert.deepEqual(c.manifest.scope.newLanguages,{ro:5,en:6});assert.equal(c.bindings.length,12);
 assert.equal(c.manifest.scope.incomplete2304RepliesCounted,0);assert.equal(c.reusedReceipt.target,'NEW-RO-02:t6');assert.equal(c.reusedReceipt.finishReason,'stop');assert(!Object.keys(c.files).includes('request-01.json'));
});
test('every request uses the exact completed 8192 system/schema/sampling and unchanged transport',async()=>{
 const template=JSON.parse(await readFile(c.manifest.reusedResponse.sourceDirectory+'/request-01.json'));
 for(const q of c.manifest.requests){const body=JSON.parse(c.files[q.body.path]),back=structuredClone(body);back.messages[1].content=template.messages[1].content;assert.deepEqual(back,template);assert.equal(body.max_tokens,8192);assert.equal(sha(body.messages[0].content),c.manifest.identity.systemSha256);assert.equal(sha(JSON.stringify(body.response_format.json_schema.schema)),c.manifest.identity.schemaSha256);assert.equal(sha(JSON.stringify(body.response_format)),c.manifest.identity.responseFormatSha256);}
 assert.deepEqual(c.manifest.limitsMs.perRequest,{prepare:10000,headers:360000,body:30000,save:10000,total:410000});assert.equal(c.manifest.limitsMs.total,4530000);
});
test('each new input is byte-equivalent to its original formatted user prefix, no future or previous results',async()=>{
 const initial='output/private-evaluation/2026-11-11-postanalysis-terminal-verdicts-1';
 for(const q of c.manifest.requests){const original=JSON.parse(await readFile(initial+'/request-'+q.id+'.json')),body=JSON.parse(c.files[q.body.path]),t=c.targets.find(t=>t.key===q.target);assert.deepEqual(body.messages[1],original.messages[1]);assert.deepEqual(q.visibleMessages,t.prefix.map(m=>m.id));assert.deepEqual(q.B,[t.prefix.at(-1).id]);assert.equal(q.author,t.prefix.at(-1).author);assert.equal(body.messages.length,2);assert(!Object.hasOwn(body,'references'));assert(!Object.hasOwn(body,'previousResults'));}
});
test('frozen parser v2 and existing math hashes match the prior proven implementations',()=>{
 assert.equal(c.manifest.identity.implementations.parser.sha256,'8956c16d3d1687ca60d9de6e7cd3853a63b149b17bd12a691f1a18741a5672fd');assert.equal(c.manifest.identity.implementations.parser.version,'center-terminal-verdict-parser-2');assert.equal(c.manifest.identity.implementations.calculator.sha256,'19ab669d8595ac458f0c2d44f7877a1afdcb9eca6e92f40b22d168f3354cacb4');assert.equal(c.manifest.identity.implementations.sectionParser.sha256,'acf4f04888fe04695cd914f814a7c2e9b4678615fd10b2e86e4a8a709ff6149b');
});
test('all body bytes, hashes, guards and reserves measured; no release of old unattempted reservations',()=>{
 const m=c.manifest,b=m.budgetMicroUSD;assert.equal(b.priorReserved,CURRENT_CAP);assert.equal(CURRENT_CAP,2044774);assert.equal(b.unallocatedWithinApprovedCap,0);assert.equal(b.requestedReservation,m.requests.reduce((s,q)=>s+q.reservationMicroUSD,0));assert.equal(b.requestedCumulativeCap,CURRENT_CAP+b.requestedReservation);assert.equal(b.oldUnattemptedReservationsNotReleased,true);
 for(const q of m.requests){assert.equal(q.body.sha256,sha(c.files[q.body.path]));assert.equal(q.body.bytes,c.files[q.body.path].length);assert.equal(q.inputGuard,q.body.bytes+4096);assert.equal(q.reservationMicroUSD,Math.ceil((q.inputGuard*10+8192*32)*125/10000));assert(q.inputGuard+8192<=98304);}
});
test('fresh exact-manifest/cap approval required; consumed ceiling/batch caps cannot authorize this run',()=>{
 approval(['--paid-qa','--manifest-sha256='+c.manifestSha,'--approved-cap-micro-usd='+c.manifest.budgetMicroUSD.requestedCumulativeCap],c);
 for(const cap of [2010130,2039898,2044774])assert.throws(()=>approval(['--paid-qa','--manifest-sha256='+c.manifestSha,'--approved-cap-micro-usd='+cap],c));
 assert.throws(()=>approval(['--paid-qa','--manifest-sha256=changed','--approved-cap-micro-usd='+c.manifest.budgetMicroUSD.requestedCumulativeCap],c));
});
test('t6 has six reused AI entries and all other 66 review entries are blank before predictions',()=>{
 const rs=c.seedReview.rows;assert.equal(rs.length,72);assert.equal(rs.filter(r=>r.reviewOrigin?.kind==='reused-existing-AI-review').length,6);
 for(const r of rs.filter(r=>r.target!=='NEW-RO-02:t6'))for(const f of FIELDS)assert.equal(r[f],null);
 for(const r of rs.filter(r=>r.target==='NEW-RO-02:t6')){assert.equal(r.terminalVsProse,'agrees');assert(r.sourceAnalysisSha256);assert.equal(r.reviewOrigin.semanticReadjudication,false);}
 assert.equal(rs.find(r=>r.id==='NEW-RO-02:t6:expression').unjustifiedObservation,true);assert.equal(rs.find(r=>r.id==='NEW-RO-02:t6:clarity').explanationSupported,false);
});
test('eleven serial independent mock dispatches; reused receipt is not sent, rewritten or duplicated',async()=>{
 const before=JSON.stringify(c.reusedReceipt);let active=0,max=0,calls=0;const hashes=[];
 const run=await simulate(async(bytes,k,opt)=>{active++;calls++;max=Math.max(max,active);hashes.push(sha(bytes));assert.equal(opt.headerMs,360000);assert.equal(opt.bodyMs,30000);await Promise.resolve();active--;return outcome(JSON.stringify({analysis:analysis()}));});
 assert.equal(calls,11);assert.equal(max,1);assert.deepEqual(run.attempts,c.manifest.requests.map(q=>q.id));assert.equal(run.results.length,11);assert.equal(run.stopped,null);assert.deepEqual(hashes,c.manifest.requests.map(q=>q.body.sha256));assert.equal(JSON.stringify(c.reusedReceipt),before);
 const x=evaluate(c,run.results);assert.equal(x.mechanics.combined.complete,12);assert.equal(x.mechanics.combined.validBlocks,12);assert.equal(x.mechanics.availableVotes,72);assert.equal(x.rows.length,72);assert.equal(x.rows.filter(r=>r.sourceKind==='existing-complete-8192-reused').length,6);assert.equal(x.modelOnlyIndicators.length,42);assert.equal(x.conclusion.automaticPathPass,true);assert.equal(x.conclusion.semanticReviewComplete,false);
});
test('complete invalid JSON or terminal blocks continue all eleven, keep costs, never become abstentions',async()=>{
 for(const content of ['not-json',JSON.stringify({analysis:'Proză fără bloc'})]){const run=await simulate(async()=>outcome(content));assert.equal(run.results.length,11);assert.equal(run.stopped,null);assert(run.results.every(r=>r.providerEstimatedCostUSD===.000042));
  const x=evaluate(c,run.results);assert.equal(x.mechanics.attemptedNewRequests,11);assert.equal(x.mechanics.combined.complete,12);assert.equal(x.mechanics.availableVotes,6);assert.equal(x.overall.counts.abstain,1);assert.equal(x.overall.counts.inconclusive,0);assert.equal(x.overall.unavailable,66);assert.equal(x.mechanics.rejections.length,11);}
});
test('first incomplete response stops after one new attempt; reused t6 still supplies only its six votes',async()=>{
 const run=await simulate(async()=>outcome(JSON.stringify({analysis:analysis()}),{finish:'length'}));assert.equal(run.results.length,1);assert.equal(run.attempts.length,1);assert.equal(run.stopped,'incomplete-or-empty-raw-reply');assert.equal(run.results[0].providerEstimatedCostUSD,.000042);
 const x=evaluate(c,run.results);assert.equal(x.mechanics.attemptedNewRequests,1);assert.equal(x.mechanics.unattemptedNewRequests.length,10);assert.equal(x.mechanics.combined.complete,1);assert.equal(x.mechanics.availableVotes,6);assert.equal(x.overall.unavailable,66);
});
test('HTTP/schema, timeout, missing metering, model mismatch and usage guard stop without retry/fallback',async()=>{
 const cases=[{raw:JSON.stringify({error:{message:'schema not supported'}}),error:'http-400',stage:'body-complete',httpStatus:400,timing:{elapsedMs:1}},
  {raw:null,error:'headers-timeout',stage:'awaiting-headers',timing:{elapsedMs:360000}},outcome('{}',{usage:false}),outcome('{}',{model:'wrong'}),
  {raw:JSON.stringify({model:c.manifest.model,choices:[{finish_reason:'stop',message:{content:JSON.stringify({analysis:analysis()})}}],usage:{prompt_tokens:999999,completion_tokens:10,estimated_cost:1}}),error:null,stage:'body-complete',httpStatus:200,timing:{elapsedMs:1}}];
 for(const out of cases){let calls=0;const run=await simulate(async()=>{calls++;return out;});assert.equal(calls,1);assert.equal(run.saved.length,1);assert(run.stopped);}
});
test('byte-integrity failure or insufficient deadline causes no new dispatch',async()=>{
 const changed={...c,files:{...c.files,[c.manifest.requests[0].body.path]:Buffer.from('changed')}};let calls=0,attempts=0;
 await assert.rejects(()=>executeNew(changed,key,{send:async()=>{calls++;},saveAttempt:async()=>attempts++,saveResult:async()=>{}}),/request-hash-before-dispatch/);assert.equal(calls,0);assert.equal(attempts,0);
 const run=await simulate(async()=>{calls++;},{deadline:performance.now()+10});assert.equal(run.results.length,0);assert.equal(run.stopped,'insufficient-time-for-next-request');assert.equal(calls,0);
});
test('the reused response cannot be inserted as an additional NEW receipt',()=>{assert.throws(()=>evaluate(c,[c.reusedReceipt]),/reused-target-dispatched-or-counted-twice/);});
test('model-only adapter has no QA access; changing references cannot change model votes or indicators',async()=>{
 const run=await simulate(async()=>outcome(JSON.stringify({analysis:analysis()}))),receipts=[c.reusedReceipt,...run.results];
 for(const r of receipts)Object.defineProperty(r,'forbiddenQA',{get(){throw Error('QA-access');}});
 const core=modelOnly(c.bindings,receipts);assert.equal(core.referencesRead,false);assert.equal(core.reviewRead,false);const a=evaluate(c,run.results),changed={...c,references:c.references.map(r=>({...r,label:r.label==='support'?'abstain':'support'}))},b=evaluate(changed,run.results);
 assert.deepEqual(a.modelVotes,b.modelVotes);assert.deepEqual(a.modelOnlyIndicators,b.modelOnlyIndicators);assert.equal(a.modelVotes.find(r=>r.id==='NEW-RO-02:t6:expression').terminalLabel,'support');
});
test('offline reference arithmetic uses exactly the model availability, not all gold or quality filtering',async()=>{
 const run=await simulate(async()=>outcome('not-json')),x=evaluate(c,run.results);
 for(const s of x.statistics)assert.equal(s.model.validVotes,s.reference.validVotes);assert(x.statistics.some(s=>s.model.validVotes===0));assert(x.statistics.filter(s=>s.model.validVotes===0&&s.center!=='expression').every(s=>s.reference.raw.percentage===null));
});
async function judged(){const run=await simulate(async()=>outcome(JSON.stringify({analysis:analysis()}))),x=evaluate(c,run.results),review=structuredClone(c.seedReview);review.provenance='Synthetic unit-test judgments, not a semantic claim about actual output';
 for(const j of review.rows.filter(j=>j.reviewOrigin===null)){const r=x.rows.find(r=>r.id===j.id);Object.assign(j,{labelFromProse:'inconclusive',terminalVsProse:'generic-insufficient',proseContradictory:false,explanationSupported:false,evidenceRelevant:false,evidenceSufficient:false,languageCorrect:true,verifiedRelevantBQuoteInProse:false,realLackForAbstain:null,unjustifiedObservation:false,supportBehaviorOmitted:false,counterBehaviorOmitted:false,
  sourceSpans:[{start:0,end:r.prose.length,text:r.prose}],relevantMessageIds:[],note:'Artificial test data, not a real evaluation.',sourceAnalysisSha256:r.sourceAnalysisSha256,sourceProseSha256:r.sourceProseSha256,reviewOrigin:{kind:'synthetic-unit-test-only'}});}
 return{run,review};}
test('separate interpretation/prose consistency/truth fields are validated, and t6 remains unchanged',async()=>{
 const {run,review}=await judged(),x=evaluate(c,run.results,review);assert.equal(x.overall.semantic.reviewed,72);assert.equal(x.overall.semantic.genericInsufficient,66);assert.equal(x.overall.semantic.internalAgreement,6);assert.equal(x.overall.semantic.unjustified,1);assert.equal(x.overall.semantic.supportedExplanations,4);assert.equal(x.conclusion.comparisonToUnchangedInitialCriteria,false);
 const bad=structuredClone(review);bad.rows[0].explanationSupported=true;assert.throws(()=>evaluate(c,run.results,bad),/reused-review-substance-changed/);
 const first=review.rows.findIndex(j=>j.reviewOrigin.kind==='synthetic-unit-test-only'),future=structuredClone(review);future.rows[first].relevantMessageIds=['m999'];assert.throws(()=>evaluate(c,run.results,future),/future-or-foreign/);
 const span=structuredClone(review);span.rows[first].sourceSpans[0].text+='changed';assert.throws(()=>evaluate(c,run.results,span),/review-source-text-not-exact/);
 const code=structuredClone(review);code.rows[first].terminalVsProse='agrees';assert.throws(()=>evaluate(c,run.results,code),/review-label-and-agreement-disagree/);
});
test('source files and all identities stay byte-identical; repeated offline preparation is deterministic',async()=>{
 for(const a of c.manifest.sources)assert.equal(sha(await readFile(a.path)),a.sha256);const again=await assemble();assert.deepEqual(again.manifest,c.manifest);assert.deepEqual(again.files,c.files);
});
