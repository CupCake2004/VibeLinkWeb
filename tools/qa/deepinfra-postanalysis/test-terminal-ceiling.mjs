import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inspectOutput,scanJSONPrefix,location} from './terminal-output-diagnostic.mjs';
import {assemble,inspectExecuted,raisedBody,executeOne,evaluateSingle,approval,LIMITS,CURRENT_CAP} from './probe-terminal-ceiling.mjs';
import {sha} from './prepare-paired-details.mjs';
import {CENTERS,BEGIN,END} from './terminal-verdict-contract.mjs';
let c,s;const key='offline-ceiling-key-never-sent';
test.before(async()=>{s=await inspectExecuted();c=await assemble();c.manifestSha=sha(Buffer.from(JSON.stringify(c.manifest,null,2)+'\n'));});
const analysis=(labels={})=>CENTERS.map(k=>k+': Text fictiv pentru testul local.').join('\n')+'\n'+BEGIN+'\n'+CENTERS.map(k=>k+'='+(labels[k]??'support')).join('\n')+'\n'+END;
const outcome=(reply,{finish='stop',usage=true,model=c.manifest.model}={})=>({raw:JSON.stringify({model,choices:[{finish_reason:finish,message:{content:reply}}],...(usage?{usage:{prompt_tokens:100,completion_tokens:100,estimated_cost:.000042}}:{})}),httpStatus:200,error:null,stage:'body-complete',timing:{elapsedMs:1}});
async function simulate(send){let attempts=0,saves=0;const result=await executeOne(c,key,{send,saveAttempt:async()=>attempts++,saveResult:async()=>saves++});return{result,attempts,saves};}
test('actual manifest, failed body, receipt, envelope and saved text are all the executed original',()=>{
 assert.equal(s.diagnostic.sourceManifestSha256,'26139dce8677db7670bb9f6747d035ef3c88079c858e45296350c22d027e8841');assert(s.diagnostic.integrity.savedReplyEqualsEnvelopeContent);assert(s.diagnostic.integrity.allOldArtifactsAndSourcesMatched);
 assert.equal(s.body.model,'meta-llama/Llama-3.3-70B-Instruct-Turbo');assert.deepEqual(s.body.messages.map(m=>m.role),['system','user']);assert.equal(s.body.max_tokens,2304);assert.equal(s.body.response_format.json_schema.strict,true);
});
test('actual whitespace position, byte/code-unit lengths and character composition match the saved bytes',()=>{
 const d=s.diagnostic.output,w=d.terminalWhitespace;assert.equal(d.bytes,6327);assert.equal(d.utf16Units,6237);assert.equal(w.utf16Offset,1412);assert.equal(w.utf8ByteOffset,1502);assert.equal(w.utf16Length,4825);assert.deepEqual(w.types,{space:2412,LF:2413,CR:0,TAB:0});assert.equal(w.tokenCount,null);
});
test('actual analysis string is valid and closed before whitespace; root object is still open',()=>{
 const d=s.diagnostic.output;assert.equal(d.syntaxAtWhitespaceStart.classification,'after-analysis-string-before-object-close');assert.equal(d.syntaxAtWhitespaceStart.issues.length,0);assert.equal(d.partialStructure.analysisValueStart,15);assert.equal(d.partialStructure.analysisValueEnd,1412);assert(d.partialStructure.analysisValueStringClosed);assert.equal(d.partialStructure.literalCenterNames.length,6);assert.equal(d.partialStructure.beginMarkerPresent,false);assert.equal(d.partialStructure.endMarkerPresent,false);
});
test('exact native parse error is recorded, not replaced with a generic invented cause',()=>{
 assert.equal(s.diagnostic.output.parse.error.message,"Expected ',' or '}' after property value in JSON at position 6237 (line 2416 column 1)");assert.equal(s.diagnostic.output.parse.error.reportedPosition,6237);assert.equal(s.diagnostic.output.parse.error.location.utf8ByteOffset,6327);
});
test('escaped quotes/backslashes and escaped newline do not prematurely close a JSON string',()=>{
 const v='Un citat "text", un backslash \\ și newline\nîn interior.',raw='{"analysis":'+JSON.stringify(v)+' \t\n';const d=inspectOutput(raw);
 assert.equal(d.syntaxAtWhitespaceStart.classification,'after-analysis-string-before-object-close');assert.equal(d.syntaxAtWhitespaceStart.strings.at(-1).decoded,v);assert.equal(d.terminalWhitespace.utf16Length,3);
});
test('literal trailing whitespace within an unfinished analysis string is a different state',()=>{
 const d=inspectOutput('{"analysis":"text   ');assert.equal(d.syntaxAtWhitespaceStart.classification,'inside-analysis-string');assert.equal(d.partialStructure.analysisValueStringClosed,false);assert.equal(d.terminalWhitespace.utf16Length,3);
});
test('quoted fake syntax does not change object state and other fields remain distinguishable',()=>{
 assert.equal(inspectOutput('{"analysis":"{ \\"fake\\": }"').syntaxAtWhitespaceStart.classification,'after-analysis-string-before-object-close');
 assert.equal(inspectOutput('{"other":"text   ').syntaxAtWhitespaceStart.classification,'inside-other-string');
 const a=inspectOutput(JSON.stringify({analysis:'the text says } and { and "analysis"'})+' \r\n');assert.equal(a.syntaxAtWhitespaceStart.classification,'after-closed-root');assert.equal(a.parse.valid,true);
});
test('unescaped newline in a closed string is a lexical error, not an escaped newline',()=>{
 const d=inspectOutput('{"analysis":"bad\nline"   ');assert(d.syntaxAtWhitespaceStart.issues.includes('invalid-string-literal'));assert.equal(d.parse.valid,false);assert.equal(d.syntaxAtWhitespaceStart.classification,'other-syntactic-state');
});
test('generic nested prefix scanning respects punctuation inside strings, unicode escapes and primitive values',()=>{
 const raw=JSON.stringify({nested:[true,false,null,-1.2e3,{s:'ș " \\'}],analysis:'ok'}).slice(0,-1).replace('ș','\\u0219');
 const a=inspectOutput(raw);assert.equal(a.syntaxAtWhitespaceStart.classification,'after-analysis-string-before-object-close');assert.equal(a.syntaxAtWhitespaceStart.issues.length,0);
 assert.equal(location('ș\n😀',4).utf8ByteOffset,7);assert.equal(scanJSONPrefix('{"analysis":"x"}',1).classification,'other-syntactic-state');
});
test('one explicit SYSTEM exception, unchanged generic prose instructions; no source contradiction asserted',()=>{
 assert.equal(s.diagnostic.endingInstructions.terminalInstructionOccurrences,1);assert.equal(s.diagnostic.endingInstructions.innerBlockEnforcedBySchema,false);assert(s.diagnostic.endingInstructions.conclusion.startsWith('No concrete corrective'));
 assert(s.body.messages[0].content.includes('După proză, în același string analysis'));assert(s.body.messages[1].content.includes('Scrie totul în stringul analysis'));
});
test('only max_tokens differs from actual failed body, not prompt/schema/rubrics/model or sampling',()=>{
 const newer=JSON.parse(c.files['request-01.json']);assert.equal(newer.max_tokens,8192);const restore=structuredClone(newer);restore.max_tokens=2304;assert.deepEqual(restore,s.body);assert.deepEqual(newer,raisedBody(s.body));assert.equal(c.manifest.requests.length,1);assert.equal(c.references.length,6);assert.equal(c.manifest.scope.plannedSemanticCells,6);
});
test('same physically bounded prefix, target participant and six fixed references; no future or answers inserted',()=>{
 assert.deepEqual(c.targets[0].eligible_ids,['m0','m1','m2','m3','m4','m5','m6']);assert.equal(c.targets[0].author,'P1');assert.equal(c.targets[0].key,'NEW-RO-02:t6');assert.equal(c.files['review-blank.json'].toString().includes('"terminalVsProse": null'),true);
 assert.equal(JSON.parse(c.files['request-01.json']).messages[1].content,s.body.messages[1].content);assert(!Object.hasOwn(JSON.parse(c.files['request-01.json']),'references'));
});
test('byte/context guard, extra reserve and explicit transport adjustment are fixed before output',()=>{
 const m=c.manifest,q=m.requests[0];assert.equal(q.body.bytes,8690);assert.equal(q.inputGuard,12786);assert.equal(q.outputMaximum,8192);assert.equal(q.reservationMicroUSD,4876);assert.equal(m.budgetMicroUSD.priorReserved,CURRENT_CAP);assert.equal(m.budgetMicroUSD.requestedCumulativeCap,2044774);assert.equal(m.budgetMicroUSD.unallocatedWithinApprovedCap,0);assert.deepEqual(m.limitsMs,LIMITS);assert.equal(LIMITS.total,410000);
 const doc=JSON.parse(c.files['compatibility.json']);assert.equal(doc.modelSpecificMaximumOutputConfirmed,false);assert.equal(doc.exact8192RequestPreviouslyExecuted,false);assert(doc.transportProposal.rationale.includes('NOT a throughput measurement'));
});
test('old authorization and changed hash cannot start the new one-call probe',()=>{
 approval(['--paid-qa','--manifest-sha256='+c.manifestSha,'--approved-cap-micro-usd=2044774'],c);
 assert.throws(()=>approval(['--paid-qa','--manifest-sha256='+c.manifestSha,'--approved-cap-micro-usd=2039898'],c));assert.throws(()=>approval(['--paid-qa','--manifest-sha256=other','--approved-cap-micro-usd=2044774'],c));
});
test('single injected transport call receives exact bytes and stage limits, and saves once',async()=>{
 let calls=0;const x=await simulate(async(bytes,k,opt)=>{calls++;assert.equal(sha(bytes),c.manifest.requests[0].body.sha256);assert.equal(opt.headerMs,360000);assert.equal(opt.bodyMs,30000);assert.equal(opt.maxBytes,1048576);return outcome(JSON.stringify({analysis:analysis()}));});
 assert.equal(calls,1);assert.equal(x.attempts,1);assert.equal(x.saves,1);const v=evaluateSingle(c,[x.result]);assert.equal(v.mechanics.availableVotes,6);assert.equal(v.mechanicsPass,true);assert.equal(v.semantic,null);assert.equal(v.internalConsistencyPassed,null);assert.equal(v.modelOnlyIndicators.length,6);
});
test('incomplete/invalid/timeout, unknown usage or wrong model never trigger repair, retry or fallback',async()=>{
 const outputs=[outcome(JSON.stringify({analysis:analysis()}),{finish:'length'}),outcome('not-json'),outcome(JSON.stringify({analysis:'No block'})),{raw:null,error:'headers-timeout',stage:'awaiting-headers',timing:{elapsedMs:360000}},outcome('{}',{usage:false}),outcome('{}',{model:'wrong'})];
 for(const out of outputs){let calls=0;const x=await simulate(async()=>{calls++;return out;}),v=evaluateSingle(c,[x.result]);assert.equal(calls,1);assert.equal(x.attempts,1);assert.equal(x.saves,1);assert.equal(v.mechanicsPass,false);assert.equal(v.mechanics.availableVotes,0);assert.equal(v.referenceAgreement,null);}
});
test('failed output retains known usage/cost and all raw whitespace without vote recovery',async()=>{
 const content='{"analysis":"test"'+(' \n'.repeat(12)),x=await simulate(async()=>outcome(content,{finish:'length'}));assert.equal(x.result.reply,content);assert.equal(x.result.providerEstimatedCostUSD,.000042);assert.deepEqual(x.result.usage,{input:100,output:100});assert.equal(x.result.usableAnalysis,false);assert.equal(x.result.terminal.status,'technical-unavailable');assert.equal(evaluateSingle(c,[x.result]).semantic,null);
});
test('vote and calculator remain independent of reference substitutions',async()=>{
 const x=await simulate(async()=>outcome(JSON.stringify({analysis:analysis({expression:'inconclusive',repair:'abstain'})}))),a=evaluateSingle(c,[x.result]),changed={...c,references:c.references.map(r=>({...r,label:r.label==='support'?'abstain':'support'}))},b=evaluateSingle(changed,[x.result]);assert.deepEqual(a.modelVotes,b.modelVotes);assert.deepEqual(a.modelOnlyIndicators,b.modelOnlyIndicators);
 assert.equal(a.modelVotes.find(r=>r.center==='expression').terminalLabel,'inconclusive');assert.equal(a.modelVotes.find(r=>r.center==='repair').terminalLabel,'abstain');
});
test('six-cell semantic re-reading remains separate; wrong source spans, future evidence or nonexistent quotes are rejected',async()=>{
 const x=await simulate(async()=>outcome(JSON.stringify({analysis:analysis()}))),before=evaluateSingle(c,[x.result]),review=JSON.parse(c.files['review-blank.json']);review.provenance='Synthetic unit-test review; not a real semantic assessment';
 for(const j of review.rows)Object.assign(j,{terminalVsProse:'generic-insufficient',proseContradictory:false,explanationSupported:false,evidenceRelevant:false,evidenceSufficient:false,languageCorrect:true,verifiedRelevantBQuoteInProse:false,realLackForAbstain:null,unjustifiedObservation:false,supportBehaviorOmitted:false,counterBehaviorOmitted:false,sourceSpans:[{start:0,end:before.rows[0].prose.length,text:before.rows[0].prose}],relevantMessageIds:[],note:'Artificial test judgment only.'});
 const v=evaluateSingle(c,[x.result],review);assert.equal(v.semantic.genericInsufficient,6);assert.equal(v.semantic.fullySupported,0);assert.equal(v.internalConsistencyPassed,false);assert.deepEqual(v.modelOnlyIndicators,before.modelOnlyIndicators);
 const future=structuredClone(review);future.rows[0].relevantMessageIds=['m7'];assert.throws(()=>evaluateSingle(c,[x.result],future),/future-or-foreign/);
 const changed=structuredClone(review);changed.rows[0].sourceSpans[0].text+=' invented';assert.throws(()=>evaluateSingle(c,[x.result],changed),/review-source-span-changed/);
 const quote=structuredClone(review);quote.rows[0].verifiedRelevantBQuoteInProse=true;assert.throws(()=>evaluateSingle(c,[x.result],quote),/nonexistent-exact-B-quote/);
});
test('all existing source bytes preserved and frozen preparation is reproducible without API',async()=>{
 for(const x of c.manifest.sources)assert.equal(sha(await readFile(x.path)),x.sha256);const again=await assemble();assert.deepEqual(again.manifest,c.manifest);assert.deepEqual(again.files,c.files);
});
