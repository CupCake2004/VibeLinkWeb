import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assemble,qwenBody,assessQwen,approve,execute,reservation,verifyReceipt,MODEL,SETTINGS,RATES,CURRENT_CAP,TOTAL,PARENT} from './probe-qwen-terminal.mjs';
import {blankReview,evaluateQwen,qwenReport} from './qwen-terminal-report.mjs';
import {sha} from './prepare-paired-details.mjs';
import {BEGIN,END,CENTERS} from './terminal-verdict-contract.mjs';
import {ORDER} from './terminal-verdict-protocol.mjs';
let c;const key='offline-QA-test-token-never-sent';
test.before(async()=>{c=await assemble();c.manifestSha=sha(Buffer.from(JSON.stringify(c.manifest,null,2)+'\n'));});
const prose='Claritate: Text fictiv pentru test.\nContinuitate: Text fictiv pentru test.\nAscultare: Text fictiv pentru test.\nExprimare: Text fictiv pentru test.\nClarificare: Text fictiv pentru test.\nReflecție: Text fictiv pentru test. ';
const analysis=(labels={})=>prose+BEGIN+'\n'+CENTERS.map(k=>k+'='+(labels[k]??'support')).join('\n')+'\n'+END;
const response=(content,{model=MODEL,finish='stop',usage=true,cost=.000064,error=null}={})=>({raw:JSON.stringify({model,choices:[{finish_reason:finish,message:{content}}],...(usage?{usage:{prompt_tokens:100,completion_tokens:100,...(cost===null?{}:{estimated_cost:cost})}}:{})}),error,stage:'body-complete',httpStatus:error?400:200,timing:{elapsedMs:1}});
async function simulate(send,extra={}){const attempts=[],saved=[];const out=await execute(c,key,{send,deadline:performance.now()+TOTAL,saveAttempt:async q=>attempts.push(q.id),saveResult:async r=>saved.push(r),...extra});return{...out,attempts,saved};}

test('exact 12 targets, six RO/six EN and 72 fixed reference cells; no Llama regeneration',()=>{
 assert.equal(c.manifest.requestedCalls,12);assert.deepEqual(c.targets.map(t=>t.key),ORDER);assert.deepEqual(c.manifest.requests.map(q=>q.target),ORDER);assert.equal(c.manifest.requests[0].target,'NEW-RO-02:t6');assert.equal(c.manifest.requests[0].id,'01');assert.equal(c.manifest.requests.filter(q=>q.inputLanguage==='ro').length,6);assert.equal(c.manifest.requests.filter(q=>q.inputLanguage==='en').length,6);assert.equal(c.references.length,72);assert.equal(c.terminalCells.length,72);assert.equal(c.baselineCells.length,72);assert.equal(c.manifest.scope.llamaReexecutions,0);
});
test('all reference bytes, policy2 labels and two disputes unchanged',async()=>{
 assert.deepEqual(c.files['references.json'],await readFile(PARENT+'/references.json'));assert.equal(c.references.filter(r=>r.referenceBoundary).length,2);assert(c.references.filter(r=>r.center==='expression').every(r=>r.label!=='counter'));assert.equal(c.references.filter(r=>r.label==='support').length,40);assert.equal(c.references.filter(r=>r.label==='counter').length,3);assert.equal(c.references.filter(r=>r.label==='abstain').length,29);
});
test('exact Qwen Instruct model and only specified configuration changes; all message/schema bytes identical',async()=>{
 for(const q of c.manifest.requests){const b=JSON.parse(c.files[q.body.path]);assert.equal(b.model,MODEL);for(const[k,v]of Object.entries(SETTINGS))assert.equal(b[k],v);const old=JSON.parse(await readFile(q.id==='01'?c.manifest.sources.find(s=>s.path.endsWith('terminal-ceiling-1\\request-01.json')).path:PARENT+'/'+q.body.path));assert.deepEqual(b.messages,old.messages);assert.deepEqual(b.response_format,old.response_format);const reverse=structuredClone(b);reverse.model=old.model;reverse.temperature=old.temperature;reverse.top_p=old.top_p;reverse.max_tokens=old.max_tokens;delete reverse.top_k;delete reverse.min_p;assert.deepEqual(reverse,old);assert.deepEqual(qwenBody(old),b);assert.equal(sha(b.messages[0].content),c.manifest.identity.systemSha256);}
});
test('no thinking switches, tier change, new examples, translated input, output fields or minLength',()=>{
 for(const q of c.manifest.requests){const b=JSON.parse(c.files[q.body.path]);assert(!Object.hasOwn(b,'enable_thinking'));assert(!Object.hasOwn(b,'reasoning'));assert(!Object.hasOwn(b,'reasoning_effort'));assert(!Object.hasOwn(b,'chat_template_kwargs'));assert(!Object.hasOwn(b,'extra_body'));assert(!Object.hasOwn(b,'service_tier'));assert.deepEqual(b.response_format.json_schema.schema,{type:'object',properties:{analysis:{type:'string'}},required:['analysis'],additionalProperties:false});}
});
test('eligible original prefixes, target author, A/B and no future/cross-request predictions',()=>{
 for(const q of c.manifest.requests){const t=c.targets.find(t=>t.key===q.target),b=JSON.parse(c.files[q.body.path]);assert.equal(q.author,t.prefix.at(-1).author);assert.deepEqual(q.B,[t.prefix.at(-1).id]);assert.deepEqual(q.visibleMessages,t.eligible_ids);assert.equal(t.prefix.length,t.ordinal+1);assert.equal(b.messages.length,2);for(const m of t.prefix)assert(b.messages[1].content.includes('['+m.id+' | '));assert(!b.messages[1].content.includes('[m'+(t.ordinal+1)+' | '));assert(!Object.hasOwn(b,'references'));assert(!Object.hasOwn(b,'previousResults'));}
});
test('body hashes, conservative byte guards, 16384 ceiling and documented context budget',()=>{
 for(const q of c.manifest.requests){assert.equal(q.body.bytes,c.files[q.body.path].length);assert.equal(q.body.sha256,sha(c.files[q.body.path]));assert.equal(q.inputGuard,q.body.bytes+4096);assert.equal(q.outputMaximum,16384);assert(q.inputGuard+q.outputMaximum<262144);assert.equal(q.reservationMicroUSD,reservation(q.inputGuard,16384));}
});
test('rates bound to exact new model; full safety reservation and all old reservations retained',()=>{
 const b=c.manifest.budgetMicroUSD;assert.equal(CURRENT_CAP,2097929);assert.deepEqual(b.rates,RATES);assert.equal(b.requestedReservation,c.manifest.requests.reduce((n,q)=>n+q.reservationMicroUSD,0));assert.equal(b.requestedCumulativeCap,CURRENT_CAP+b.requestedReservation);assert.equal(b.unallocatedWithinApprovedCap,0);assert(b.oldReservationsRetained);assert.equal(b.currentApprovedCap,CURRENT_CAP);
});
test('official exact-model documentation frozen, distinguishing documented from observed compatibility',()=>{
 const d=JSON.parse(c.files['documentation.json']);assert.equal(d.model,MODEL);assert.equal(d.requestSettings.top_k,20);assert.equal(d.requestSettings.min_p,0);assert.equal(d.parameterAcceptanceObservedForExactRequest,false);assert.equal(d.exactModelOutputMaximumNumericallyConfirmed,false);assert(d.sources.some(s=>s.url.includes('Qwen/Qwen3-235B-A22B-Instruct-2507')));assert(d.sources.some(s=>s.url.includes('api-reference/chat-completions')));assert(d.sources.some(s=>s.url.includes('10.1371')));
});
test('all parser/math versions identical to old hashed implementations',()=>{
 const x=c.manifest.identity.implementations;assert.equal(x.parser.sha256,'8956c16d3d1687ca60d9de6e7cd3853a63b149b17bd12a691f1a18741a5672fd');assert.equal(x.sectionParser.sha256,'acf4f04888fe04695cd914f814a7c2e9b4678615fd10b2e86e4a8a709ff6149b');assert.equal(x.calculator.sha256,'19ab669d8595ac458f0c2d44f7877a1afdcb9eca6e92f40b22d168f3354cacb4');
});
test('transport remains nonstream/410 seconds; twelve requests plus preparation/report total bounded',()=>{
 assert.deepEqual(c.manifest.limitsMs.perRequest,{prepare:10000,headers:360000,body:30000,save:10000,total:410000});assert.equal(c.manifest.limitsMs.total,4940000);assert.equal(TOTAL,4940000);assert.equal(c.manifest.retries,0);assert.equal(c.manifest.fallback,false);assert.equal(c.manifest.redirects,false);
});
test('only exact new manifest and cap authorize this batch; old approvals cannot authorize it',()=>{
 approve(['--paid-qa','--manifest-sha256='+c.manifestSha,'--approved-cap-micro-usd='+c.manifest.budgetMicroUSD.requestedCumulativeCap],c);for(const cap of [1000000,2044774,2097929])assert.throws(()=>approve(['--paid-qa','--manifest-sha256='+c.manifestSha,'--approved-cap-micro-usd='+cap],c));assert.throws(()=>approve(['--paid-qa','--manifest-sha256=changed','--approved-cap-micro-usd='+c.manifest.budgetMicroUSD.requestedCumulativeCap],c));
});
test('72 semantic assessments genuinely blank before predictions, none inherited from Llama',()=>{
 const j=JSON.parse(c.files['review-blank.json']);assert.equal(j.rows.length,72);for(const r of j.rows){assert.equal(r.reviewOrigin,null);assert.equal(r.labelFromProse,null);assert.equal(r.note,null);assert.equal(r.sourceSpans,null);}assert.equal(j.rows.filter(r=>r.referenceDisputed).length,2);
});
test('twelve serial independent mock calls, t6 is a NEW Qwen call, no extra request',async()=>{
 let active=0,max=0;const hashes=[],run=await simulate(async(b,k,opt)=>{active++;max=Math.max(max,active);assert.equal(k,key);assert.equal(opt.headerMs,360000);assert.equal(opt.bodyMs,30000);hashes.push(sha(b));await Promise.resolve();active--;return response(JSON.stringify({analysis:analysis()}));});assert.equal(max,1);assert.equal(run.results.length,12);assert.equal(run.stopped,null);assert.deepEqual(run.attempts,c.manifest.requests.map(q=>q.id));assert.deepEqual(hashes,c.manifest.requests.map(q=>q.body.sha256));assert.equal(run.results[0].target,'NEW-RO-02:t6');assert(run.results.every(r=>r.rateBinding.model===MODEL));
});
test('Qwen metering uses 0.09/0.55, not reused Llama hardcoded 0.10/0.32',()=>{
 const q={...c.manifest.requests[0],inputGuard:1000,outputMaximum:200,reservationMicroUSD:60};const r=assessQwen(response(JSON.stringify({analysis:analysis()}),{cost:null}),q,key);assert.equal(r.conservativeCostMicroUSD,64);assert.equal(r.outsideReservation,true);assert.equal(r.providerEstimatedCostUSD,null);assert.equal(r.usage.input,100);assert.equal(r.usage.output,100);
});
test('provider estimate larger than token-rate estimate remains counted by budget guard',()=>{
 const q={...c.manifest.requests[0],reservationMicroUSD:100};const r=assessQwen(response(JSON.stringify({analysis:analysis()}),{cost:.0002}),q,key);assert.equal(r.conservativeCostMicroUSD,200);assert.equal(r.outsideReservation,true);assert.equal(r.providerEstimatedCostUSD,.0002);
});
test('complete invalid JSON or absent terminal continues serially with known cost retained',async()=>{
 for(const content of ['not JSON',JSON.stringify({analysis:'Proză completă fără bloc terminal.'})]){const run=await simulate(async()=>response(content));assert.equal(run.results.length,12);assert.equal(run.stopped,null);assert(run.results.every(r=>r.providerEstimatedCostUSD===.000064));const x=evaluateQwen(c,run.results);assert.equal(x.mechanics.complete,12);assert.equal(x.mechanics.availableVotes,0);assert.equal(x.overall.counts.abstain,0);assert.equal(x.overall.counts.inconclusive,0);assert.equal(x.overall.unavailable,72);assert.equal(x.conclusion.semanticReviewComplete,false);}
});
test('a forbidden expression counter invalidates block, not repaired to abstain',async()=>{
 const run=await simulate(async()=>response(JSON.stringify({analysis:analysis({expression:'counter'})})));assert.equal(run.results.length,12);const x=evaluateQwen(c,run.results);assert.equal(x.mechanics.validBlocks,0);assert.equal(x.mechanics.availableVotes,0);assert.equal(x.overall.counts.abstain,0);
});
test('length/incomplete output stops without retry, usage preserved',async()=>{
 const run=await simulate(async()=>response(JSON.stringify({analysis:analysis()}),{finish:'length'}));assert.equal(run.results.length,1);assert.equal(run.stopped,'incomplete-or-empty-raw-reply');assert.equal(run.saved[0].providerEstimatedCostUSD,.000064);const x=evaluateQwen(c,run.results);assert.equal(x.mechanics.unattempted.length,11);assert.equal(x.mechanics.availableVotes,0);
});
test('wrong model, endpoint rejection and timeout stop at first call without fallback',async()=>{
 for(const out of [response('anything',{model:'meta-llama/Llama-3.3-70B-Instruct-Turbo'}),response('anything',{error:'http-400'}),{raw:null,error:'headers-timeout',stage:'awaiting-headers',httpStatus:null,timing:{elapsedMs:360000}}]){const run=await simulate(async()=>out);assert.equal(run.results.length,1);assert(run.stopped);assert.equal(run.attempts.length,1);}
});
test('missing usage stops without inventing cost, no planned next request',async()=>{
 const run=await simulate(async()=>response(JSON.stringify({analysis:analysis()}),{usage:false}));assert.equal(run.results.length,1);assert.equal(run.stopped,'usage-missing-reserve-retained');assert.equal(run.results[0].providerEstimatedCostUSD,null);assert.equal(run.results[0].usage,null);
});
test('known usage/cost survive rejection and model mismatch',()=>{
 for(const out of [response('x',{error:'http-400'}),response('x',{model:'wrong-model'})]){const r=assessQwen(out,c.manifest.requests[0],key);assert(r.transport.error);assert.equal(r.providerEstimatedCostUSD,.000064);assert.deepEqual(r.usage,{input:100,output:100});assert.equal(r.completeReply,false);}
});
test('saved raw envelope must reproduce labels, analysis, usage and all receipt flags',async()=>{
 const run=await simulate(async()=>response(JSON.stringify({analysis:analysis()}))),q=c.manifest.requests[0],r=run.results[0];assert.equal(verifyReceipt(q,r,c.manifestSha),r);for(const mutate of [x=>x.analysis+='changed',x=>x.usage.output++,x=>x.terminalV2.votes[0].label='counter',x=>x.completeReply=false]){const bad=structuredClone(r);mutate(bad);assert.throws(()=>verifyReceipt(q,bad,c.manifestSha));}
});
test('secret echo withheld, never saved as analysis',()=>{
 const r=assessQwen(response(JSON.stringify({analysis:key})),c.manifest.requests[0],key);assert.equal(r.transport.error,'credential-echo-withheld');assert.equal(r.reply,null);assert.equal(r.analysis,null);assert.equal(r.rawEnvelope,null);
});
test('hash tampering stops before first dispatch; no time also stops before dispatch',async()=>{
 let calls=0;const bad={...c,files:{...c.files,[c.manifest.requests[0].body.path]:Buffer.from('changed')}};await assert.rejects(()=>execute(bad,key,{send:async()=>{calls++;},saveAttempt:async()=>{calls++;},saveResult:async()=>{}}),/request-hash-before-dispatch/);assert.equal(calls,0);const run=await simulate(async()=>{calls++;},{deadline:performance.now()+10});assert.equal(run.results.length,0);assert.equal(calls,0);
});
test('report compares 72 planned cells to base and common66 to historical terminal; no Llama replacement',async()=>{
 const run=await simulate(async()=>response(JSON.stringify({analysis:analysis()}))),x=evaluateQwen(c,run.results);assert.equal(x.mechanics.availableVotes,72);assert.equal(x.mechanics.validBlocks,12);assert.equal(x.rows.length,72);assert.equal(x.comparisons[0].overall.common,72);assert.equal(x.comparisons[1].overall.common,66);assert.equal(x.comparisons[0].overall.reference.referenceAgreement,61);assert.equal(x.comparisons[1].overall.reference.referenceAgreement,48);assert.equal(x.comparisons[1].overall.reference.fullySupported,29);assert.equal(x.allThreeCommon.cells,66);assert.equal(x.statistics.length,42);assert.equal(x.citations.length,12);assert.equal(x.conclusion.decision,'pending-AI-rereading');assert(x.resources.noLlamaReexecution);
});
test('same availability numeric reference, missing response never supplies implicit zeros',async()=>{
 const run=await simulate(async()=>({raw:null,error:'headers-timeout',stage:'awaiting-headers',httpStatus:null,timing:{elapsedMs:1}})),x=evaluateQwen(c,run.results);assert.equal(x.modelVotes.length,72);assert(x.statistics.every(s=>s.model.validVotes===s.reference.validVotes));assert(x.statistics.filter(s=>s.center!=='expression').every(s=>s.model.raw.percentage===null&&s.reference.raw.percentage===null));assert(x.modelIndicators.filter(s=>s.center==='expression').every(s=>s.identifiedOwnContributions===null));
});
test('references and QA rereading cannot enter model-only votes or calculations',async()=>{
 const run=await simulate(async()=>response(JSON.stringify({analysis:analysis()}))),x=evaluateQwen(c,run.results),changed={...c,references:c.references.map(r=>({...r,label:r.label==='support'?'abstain':'support'}))},y=evaluateQwen(changed,run.results);assert.deepEqual(x.modelVotes,y.modelVotes);assert.deepEqual(x.modelIndicators,y.modelIndicators);assert(x.modelIndicators.every(s=>s.referencesUsed===false));assert(x.modelVotes.some(r=>r.terminalLabel!==c.references.find(ref=>ref.id===r.id).label));
});
async function artificialReview(){const run=await simulate(async()=>response(JSON.stringify({analysis:analysis()}))),x=evaluateQwen(c,run.results),j=blankReview(c.targets,c.references);j.provenance='Synthetic unit-test data, NOT judgments of actual model outputs.';for(const row of j.rows){const r=x.rows.find(r=>r.id===row.id);Object.assign(row,{labelFromProse:'inconclusive',terminalVsProse:'generic-insufficient',proseContradictory:false,explanationSupported:false,evidenceRelevant:false,evidenceSufficient:false,languageCorrect:true,verifiedRelevantBQuoteInProse:false,realLackForAbstain:null,unjustifiedObservation:false,supportBehaviorOmitted:false,counterBehaviorOmitted:false,sourceSpans:[{start:0,end:r.prose.length,text:r.prose}],relevantMessageIds:[],note:'Artificial test row only.',sourceAnalysisSha256:r.sourceAnalysisSha256,sourceProseSha256:r.sourceProseSha256,reviewOrigin:{kind:'synthetic-unit-test-only'}});}return{run,j};}
test('AI review schema validates all72 with exact source spans/hashes and never promotes generic judgments',async()=>{
 const {run,j}=await artificialReview(),x=evaluateQwen(c,run.results,j);assert.equal(x.overall.reviewedProse,72);assert.equal(x.overall.semantic.genericInsufficient,72);assert.equal(x.overall.fullySupported,0);assert.equal(x.conclusion.unchangedQualityGuardsPassed,false);assert.notEqual(x.conclusion.decision,'next-QA-candidate-not-product-accepted');assert(qwenReport(x).includes('Toate cele 72 celule'));
});
test('review rejects future evidence, edited spans, false B-quote claims or identical labels marked disagrees',async()=>{
 const {run,j}=await artificialReview();for(const mutate of [r=>r.relevantMessageIds=['future-m999'],r=>r.sourceSpans[0].text+='changed',r=>r.verifiedRelevantBQuoteInProse=true,r=>{r.labelFromProse='support';r.terminalVsProse='disagrees';}]){const bad=structuredClone(j);mutate(bad.rows[0]);assert.throws(()=>evaluateQwen(c,run.results,bad));}
});
test('review rejects expression counter, changed hash, incomplete booleans and missing rows',async()=>{
 const {run,j}=await artificialReview();for(const mutate of [r=>r.rows.find(r=>r.center==='expression').labelFromProse='counter',r=>r.rows[0].sourceProseSha256='changed',r=>r.rows[0].explanationSupported=null,r=>r.rows.pop()]){const bad=structuredClone(j);mutate(bad);assert.throws(()=>evaluateQwen(c,run.results,bad));}
});
test('all historical cells and original documents remain byte-identical after mock comparisons',async()=>{
 for(const s of c.manifest.sources)assert.equal(sha(await readFile(s.path)),s.sha256);assert.equal(c.manifest.sources.filter(s=>s.path.endsWith('qwen-terminal-compatibility.json')).length,1);
});
