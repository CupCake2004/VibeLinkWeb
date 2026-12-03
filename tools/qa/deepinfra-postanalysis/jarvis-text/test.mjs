import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {load} from '../finalize-qwen-contribution-ai.mjs';
import {sourceLookup,NAME} from './source-tool.mjs';
import {firstBody,TOOL,canonicalRequest,inspectResponse,bytes} from './wire.mjs';
import {makePlan,SELECTION} from './protocol.mjs';
import {runSession} from './session.mjs';
import {MODEL,childEnvironment} from './sdk-adapter.mjs';
import {assemble} from './run.mjs';
const c=await load(),target=c.targets.find(t=>t.key===SELECTION[0][0]),base={...JSON.parse(c.files[c.manifest.requests.find(q=>q.target===target.key).body.path]),model:MODEL};
const plan=makePlan(base,target,'mock');
let fixtureId=0;
const msg=(content,stop_reason='end_turn')=>({model:MODEL,id:'msg_fixture_'+(++fixtureId),type:'message',role:'assistant',content,stop_reason,usage:{input_tokens:100,output_tokens:100}});
const outcome=e=>({raw:JSON.stringify(e),error:null,httpStatus:200,timing:{elapsedMs:1},stage:'body-complete'});
const text='{"analysis":"Claritate: text. Continuitate: text. Ascultare: text. Exprimare: text. Clarificare: text. Reflecție: text."}';
const mockLimits={headers:3000,body:1000,save:1000,total:5000};
test('lookup is exact, prefix-only, chronological and never returns reference/gold fields',async()=>{
 const tool=sourceLookup(target),got=await tool({ids:['m9','m0']}),o=JSON.parse(got.content[0].text);assert.deepEqual(o.messages.map(m=>m.id),['m0','m9']);assert.equal(o.messages[1].text,target.prefix[9].parts.map(p=>p.text).join(''));assert.equal(o.messages[1].author,'P2');assert.equal(o.messages[1].position,9);
 for(const ids of [['m10'],['m999'],['m0','m0'],[]])assert.equal((await tool({ids})).isError,true);assert.equal((await tool({ids:['m0'],references:'forbidden'})).isError,true);assert(!JSON.stringify(o).includes('referenceLabel'));
});
test('wire preserves base semantics and source, strips only captured SDK administration',()=>{
 const b=firstBody(base),sdk={...b,system:[{type:'text',text:b.system},{type:'text',text:"You are a Claude agent, built on Anthropic's Claude Agent SDK."}],tools:[{...TOOL,input_schema:{...TOOL.input_schema,$schema:'http://json-schema.org/draft-07/schema#'}}],output_config:{effort:'high'},stream:true};
 assert.deepEqual(canonicalRequest(sdk,base),b);assert.throws(()=>canonicalRequest({...sdk,model:'claude-unknown'},base));assert.throws(()=>canonicalRequest({...sdk,messages:[{role:'user',content:'changed prefix'}]},base));assert.throws(()=>canonicalRequest({...sdk,tools:[TOOL,{name:'WebSearch'}]},base));assert.throws(()=>canonicalRequest({...sdk,system:'changed rubrics'},base));
});
test('usage and cost survive invalid output; wrong model/incomplete response never becomes abstain',()=>{
 const q=plan.rounds[0];let r=inspectResponse(outcome(msg([{type:'text',text:'not JSON'}])),'fixture-key',q.inputGuard,q.reservationMicroUSD);assert.equal(r.complete,true);assert.equal(r.tariffEstimateUSD,.000042);
 r=inspectResponse(outcome({...msg([{type:'text',text}]),model:'wrong'}),'fixture-key',q.inputGuard,q.reservationMicroUSD);assert.equal(r.error,'provider-model-mismatch');assert(r.usage);
 r=inspectResponse(outcome({...msg([{type:'text',text}]),stop_reason:'max_tokens'}),'fixture-key',q.inputGuard,q.reservationMicroUSD);assert.equal(r.error,'incomplete-provider-output');
});
test('subprocess environment does not inherit actual model provider keys or personal connector settings',()=>{
 const e=childEnvironment({configDir:'qa-only-config',baseURL:'http://127.0.0.1:1',localToken:'local-only'});assert(!Object.hasOwn(e,'DEEPINFRA_QA_TOKEN'));assert(!Object.hasOwn(e,'DEEPINFRA_API_KEY'));assert.equal(e.ANTHROPIC_AUTH_TOKEN,'local-only');assert.equal(e.ANTHROPIC_MODEL,MODEL);assert.equal(e.CLAUDE_CONFIG_DIR,'qa-only-config');
});
test('REAL SDK→local tool→REAL SDK final with two fake provider rounds, no model inference',async()=>{
 let calls=0;const r=await runSession(plan,'not-a-real-provider-key',{workspace:resolve('tools/qa/deepinfra-postanalysis/jarvis-text/workspace/test-two'),deadlineMs:20000,limits:mockLimits,send:async()=>{calls++;return outcome(calls===1?msg([{type:'tool_use',id:'test_tool',name:NAME,input:{ids:['m8','m9']}}],'tool_use'):msg([{type:'text',text}]));}});
 assert.equal(r.fatal,null,JSON.stringify(r.deniedLocalRequests));assert.equal(r.endpointCalls,2);assert.equal(r.toolExecutions,1);assert.equal(r.validation.status,'valid');assert.equal(r.sdkResult.result.subtype,'success');assert.equal(r.finalText,text);assert(r.rounds[1].body.messages[2].content[0].content[0].text.includes('În programul examenului sunt șase capitole.'));
});
test('REAL SDK is cut off after generation3 requests a tool: no fourth dispatch or third tool',async()=>{
 let calls=0;const r=await runSession(plan,'not-a-real-provider-key',{workspace:resolve('tools/qa/deepinfra-postanalysis/jarvis-text/workspace/test-cap'),deadlineMs:20000,limits:mockLimits,send:async()=>{calls++;return outcome(msg([{type:'tool_use',id:'cap_'+calls,name:NAME,input:{ids:['m9']}}],'tool_use'));}});
 assert.equal(calls,3,JSON.stringify(r.deniedLocalRequests));assert.equal(r.toolExecutions,2);assert.equal(r.fatal,'generation-cap-no-final');assert.equal(r.finalText,null);assert.equal(r.validation.status,'not-measured');
});

test('REAL SDK gets only one dispatch on provider rejection: no retry/fallback or paid repair',async()=>{
 let calls=0;const r=await runSession(plan,'not-a-real-provider-key',{workspace:resolve('tools/qa/deepinfra-postanalysis/jarvis-text/workspace/test-reject'),deadlineMs:20000,limits:mockLimits,send:async()=>{calls++;return {raw:'{"error":"fixture-unavailable"}',error:'http-503',httpStatus:503,timing:{elapsedMs:1}};}});
 assert.equal(calls,1);assert.equal(r.fatal,'http-503');assert.equal(r.completeFinal,false);assert.equal(r.finalText,null);assert.equal(r.rounds[0].conservativeKnownUSD,null);assert.equal(r.validation.status,'not-measured');
});

test('final invalid JSON is saved without repair and its metering is kept',async()=>{
 let calls=0;const raw='Not the JSON contract';const r=await runSession(plan,'not-a-real-provider-key',{workspace:resolve('tools/qa/deepinfra-postanalysis/jarvis-text/workspace/test-invalid'),deadlineMs:20000,limits:mockLimits,send:async()=>{calls++;return outcome(msg([{type:'text',text:raw}]));}});
 assert.equal(calls,1);assert.equal(r.finalText,raw);assert.equal(r.fatal,null);assert.equal(r.completeFinal,true);assert.notEqual(r.validation.status,'valid');assert.equal(r.rounds[0].tariffEstimateUSD,.000042);assert.equal(r.toolExecutions,0);
});

test('REAL SDK final can use the third generation, never requiring a fourth',async()=>{
 let calls=0;const r=await runSession(plan,'not-a-real-provider-key',{workspace:resolve('tools/qa/deepinfra-postanalysis/jarvis-text/workspace/test-third-final'),deadlineMs:25000,limits:mockLimits,send:async()=>{calls++;return outcome(calls<3?msg([{type:'tool_use',id:'third_'+calls,name:NAME,input:{ids:['m9']}}],'tool_use'):msg([{type:'text',text}]));}});
 assert.equal(calls,3);assert.equal(r.toolExecutions,2);assert.equal(r.fatal,null,JSON.stringify(r.deniedLocalRequests));assert.equal(r.completeFinal,true);assert.equal(r.finalText,text);
});

test('REAL SDK receives an unknown/future-ID tool error with no leaked source',async()=>{
 let calls=0;const r=await runSession(plan,'not-a-real-provider-key',{workspace:resolve('tools/qa/deepinfra-postanalysis/jarvis-text/workspace/test-ineligible'),deadlineMs:20000,limits:mockLimits,send:async()=>{calls++;return outcome(calls===1?msg([{type:'tool_use',id:'ineligible',name:NAME,input:{ids:['m10']}}],'tool_use'):msg([{type:'text',text}]));}});
 assert.equal(calls,2,JSON.stringify({fatal:r.fatal,denied:r.deniedLocalRequests,sdk:r.sdkResult,tool:r.toolCalls}));assert.equal(r.fatal,null,JSON.stringify(r.deniedLocalRequests));assert.equal(r.toolCalls[0].result.isError,true);const block=r.rounds[1].body.messages.at(-1).content[0];assert.equal(block.is_error,true);assert(!JSON.stringify(block).includes('original-eligible-messages'));
});

test('tool rejects oversize and injected extra fields without truncating/returning source text',async()=>{
 const t=structuredClone(target);t.prefix[0].parts=[{text:'x'.repeat(9000)}];const tool=sourceLookup(t);const r=await tool({ids:['m0']});assert.equal(r.isError,true);assert(!JSON.stringify(r).includes('xxxx'));assert.equal((await tool({ids:['m0'],gold:'support'})).isError,true);
});

test('six exact base bindings, references OUTSIDE wire/tool, fixed maximum budget and role eligibility',async()=>{
 const a=await assemble();assert.equal(a.manifest.scope.plannedSemanticCells,36);assert.equal(a.manifest.scope.presentReferenceFacets,23);assert.equal(a.manifest.sessionsPlan.length,6);assert.equal(a.manifest.maximumEndpointGenerations,18);assert.equal(a.manifest.maximumToolExecutions,12);
 const total=a.plans.reduce((n,p)=>n+p.reservationMicroUSD,0);assert.equal(total,a.manifest.budgetMicroUSD.requestedReservation);assert.equal(a.manifest.budgetMicroUSD.requestedCumulativeCap,2506873+total);
 for(const p of a.plans){assert(p.initialBody.system.startsWith(p.baseBody.messages[0].content));assert.equal(p.initialBody.messages[0].content,p.baseBody.messages[1].content);assert.equal(p.initialBody.model,MODEL);assert.equal(p.initialBody.temperature,0);assert.equal(p.initialBody.top_p,1);assert.equal(p.initialBody.max_tokens,2304);assert.equal(p.initialBody.stream,false);
  assert(!Object.hasOwn(p.initialBody,'response_format'));assert(!Object.hasOwn(p.initialBody,'output_config'));assert.deepEqual(p.target.prefix.map(m=>m.id),p.target.eligible_ids);assert.equal(p.target.prefix.at(-1).author,p.target.author);assert.equal(p.target.prefix.length,p.target.ordinal+1);
  const read=await sourceLookup(p.target)({ids:p.target.eligible_ids});assert(!read.isError);const all=JSON.parse(read.content[0].text);assert.deepEqual(all.messages.map(m=>m.id),p.target.eligible_ids);
  assert(p.rounds.every(r=>r.inputGuard+r.outputMaximum<=131072));assert(p.rounds.every(r=>r.outputMaximum===2304));
 }
 const lock=JSON.parse(a.files['source/package-lock.json']);assert.equal(lock.packages['node_modules/@anthropic-ai/claude-agent-sdk'].version,'0.3.220');
});
