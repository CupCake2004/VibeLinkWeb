import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {loadRecorded} from '../review-results.mjs';
import {sourceLookup,NAME,TOOL_INSTRUCTION as OPTIONAL} from '../source-tool.mjs';
import {TOOL,inspectResponse,toolHistoryBlock} from '../wire.mjs';
import {MODEL,childEnvironment} from '../sdk-adapter.mjs';
import {INSTRUCTION,FIRST_CHOICE,makePlan,canonicalRequest,PRIOR_CAP} from './contract.mjs';
import {runSession} from './session.mjs';
import {assessCondition,returnedMessages} from './condition.mjs';
import {assemble} from './run.mjs';
const old=await loadRecorded(),t=old.plans[0].target,base=old.plans[0].baseBody,plan=makePlan(base,t,'offline');
const text=JSON.stringify({analysis:'Claritate: text. Continuitate: text. Ascultare: text. Exprimare: text. Clarificare: text. Reflecție: text.'});
const mockLimits={headers:3000,body:1000,save:1000,total:5000};let nextId=0;
const msg=(content,stop_reason='end_turn')=>({model:MODEL,id:'required_fixture_'+(++nextId),type:'message',role:'assistant',content,stop_reason,usage:{input_tokens:100,output_tokens:100}});
const tool=(id,ids)=>msg([{type:'tool_use',id,name:NAME,input:{ids}}],'tool_use');
const final=(content=text)=>msg([{type:'text',text:content}]);
const outcome=e=>({raw:JSON.stringify(e),error:null,httpStatus:200,timing:{elapsedMs:1},stage:'body-complete'});
async function session(name,reply,changedPlan=plan){let calls=0;const bodies=[];const result=await runSession(changedPlan,'offline-provider-fixture-key-only',{workspace:resolve('tools/qa/deepinfra-postanalysis/jarvis-text/workspace/required-test-'+name),deadlineMs:25000,limits:mockLimits,send:async body=>{bodies.push(body);calls++;return reply(calls,body);}});return {result,calls,bodies};}

test('only mandatory operational block + first-only named tool choice change versus optional',()=>{
 const p=plan.initialBody;assert.equal(p.system,base.messages[0].content+INSTRUCTION);assert(!p.system.includes('Poți folosi lookup_messages'));assert.equal(p.messages[0].content,base.messages[1].content);
 assert.deepEqual(p.tool_choice,FIRST_CHOICE);assert.equal(p.temperature,0);assert.equal(p.top_p,1);assert.equal(p.max_tokens,2304);assert.equal(p.stream,false);assert.deepEqual(p.tools,[TOOL]);assert(!Object.hasOwn(p,'response_format'));assert(!Object.hasOwn(p,'output_config'));
 const inverse={...p,system:base.messages[0].content+OPTIONAL};delete inverse.tool_choice;assert.deepEqual(inverse,old.plans[0].initialBody);
});
test('frozen SDK normalization preserves required instruction, rejects changed user/model/tool and unexpected SDK choice',()=>{
 const sdk={...plan.initialBody,system:[{type:'text',text:plan.initialBody.system},{type:'text',text:"You are a Claude agent, built on Anthropic's Claude Agent SDK."}],tools:[{...TOOL,input_schema:{...TOOL.input_schema,$schema:'http://json-schema.org/draft-07/schema#'}}],output_config:{effort:'high'},stream:true};delete sdk.tool_choice;
 assert.deepEqual(canonicalRequest(sdk,base),plan.initialBody);assert.throws(()=>canonicalRequest({...sdk,tool_choice:{type:'auto'}},base));assert.throws(()=>canonicalRequest({...sdk,model:'another-model'},base));assert.throws(()=>canonicalRequest({...sdk,messages:[{role:'user',content:'changed'}]},base));assert.throws(()=>canonicalRequest({...sdk,tools:[TOOL,{name:'WebSearch'}]},base));assert.throws(()=>canonicalRequest({...sdk,system:base.messages[0].content+OPTIONAL},base));
});
test('REAL SDK two-round source call executes and exact tool_result is actually sent before final',async()=>{
 const x=await session('two',n=>outcome(n===1?tool('req_two',['m9','m8','m0']):final()));const r=x.result;assert.equal(x.calls,2);assert.equal(r.fatal,null,JSON.stringify(r.deniedLocalRequests));assert.equal(r.toolExecutions,1);assert.equal(r.condition.met,true);assert.equal(r.usableMechanismAnalysis,true);assert.deepEqual(x.bodies[0].tool_choice,FIRST_CHOICE);assert(!Object.hasOwn(x.bodies[1],'tool_choice'));
 assert.deepEqual(r.condition.deliveredIds,['m0','m8','m9']);assert.equal(r.condition.finalRound,2);assert.equal(r.condition.consultations[0].sentIn[0].round,2);assert.equal(r.condition.consultations[0].sentIn[0].bodySha256,r.rounds[1].bodySha256);
 const types=r.trace.map(e=>e.type);assert(types.indexOf('model-tool-request')<types.indexOf('source-executed'));assert(types.indexOf('source-executed')<types.lastIndexOf('dispatch'));assert(types.lastIndexOf('dispatch')<types.indexOf('provider-final-analysis'));
 assert.equal(r.condition.sourceUseIsSemanticCredit,false);assert.equal(r.condition.internalReasoningUseProven,false);assert(r.semanticStatus.startsWith('pending-offline-review'));
});
test('direct final/self-report without tool is saved but NOT condition-eligible, with exactly one generation',async()=>{
 const direct=JSON.stringify({analysis:'Claritate: Am verificat mesajele. Continuitate: text. Ascultare: text. Exprimare: text. Clarificare: text. Reflecție: text.'});
 const x=await session('direct',()=>outcome(final(direct))),r=x.result;assert.equal(x.calls,1);assert.equal(r.fatal,null);assert.equal(r.finalText,direct);assert.equal(r.completeFinal,true);assert.equal(r.validation.status,'valid');assert.equal(r.toolExecutions,0);assert.equal(r.condition.met,false);assert.equal(r.usableMechanismAnalysis,false);assert.equal(r.parsed.sections.clarity.status,'available');assert.equal(r.conditionEligibleParsed.status,'no-usable-analysis');
});
test('reading B but not A cannot satisfy required coverage; no automatic corrective turn',async()=>{
 const x=await session('missing-A',n=>outcome(n===1?tool('only_B',['m9']):final()));assert.equal(x.calls,2);assert.equal(x.result.condition.met,false);assert.deepEqual(x.result.condition.missingRequiredIds,['m8']);assert.equal(x.result.usableMechanismAnalysis,false);assert.equal(x.result.finalText,text);
});
test('two separate successful reads can supply B+A within three generations, first choice not repeated',async()=>{
 const x=await session('three',n=>outcome(n===1?tool('read_B',['m9']):n===2?tool('read_A',['m8']):final())),r=x.result;assert.equal(x.calls,3);assert.equal(r.fatal,null,JSON.stringify(r.deniedLocalRequests));assert.equal(r.toolExecutions,2);assert.equal(r.condition.met,true);assert.equal(r.condition.finalRound,3);assert.equal(r.usableMechanismAnalysis,true);assert(x.bodies.slice(1).every(b=>!Object.hasOwn(b,'tool_choice')));
});
test('third-round tool request never executes a third tool or dispatches a fourth generation',async()=>{
 const x=await session('cap',n=>outcome(tool('cap_'+n,['m9','m8']))),r=x.result;assert.equal(x.calls,3);assert.equal(r.toolExecutions,2);assert.equal(r.fatal,'generation-cap-no-final');assert.equal(r.finalText,null);assert.equal(r.condition.met,false);assert.equal(r.validation.status,'not-measured');
});
test('endpoint rejection on named mode keeps error/unknown cost and dispatches no fallback/retry',async()=>{
 const x=await session('reject',()=>({raw:'{"error":{"message":"fixture-unsupported-tool-choice"}}',error:'http-400',httpStatus:400,timing:{elapsedMs:1}}));assert.equal(x.calls,1);assert.equal(x.result.fatal,'http-400');assert.equal(x.result.rounds[0].conservativeKnownUSD,null);assert.equal(x.result.toolExecutions,0);assert.equal(x.result.condition.met,false);assert.deepEqual(x.bodies[0].tool_choice,FIRST_CHOICE);
});
test('future/unknown source ID returns no message, cannot be credited even if final claims success',async()=>{
 const x=await session('future',n=>outcome(n===1?tool('future',['m10']):final())),r=x.result;assert.equal(x.calls,2);assert.equal(r.fatal,null,JSON.stringify(r.deniedLocalRequests));assert.equal(r.toolExecutions,1);assert.equal(r.toolCalls[0].result.isError,true);assert.equal(r.condition.met,false);assert(!r.condition.consultations[0].successful);assert.deepEqual(r.condition.deliveredIds,[]);assert(!JSON.stringify(r.toolCalls[0].result).includes('original-eligible-messages'));
});
test('lookup remains exact, chronological, read-only and scope-limited, never given reference fields',async()=>{
 const lookup=sourceLookup(t),r=await lookup({ids:['m9','m0','m8']}),parsed=JSON.parse(r.content[0].text);assert.deepEqual(parsed.messages.map(m=>m.id),['m0','m8','m9']);for(const m of parsed.messages){assert.equal(m.text,t.prefix[m.position].parts.map(p=>p.text).join(''));assert.equal(m.author,t.prefix[m.position].author);}
 for(const args of [{ids:['m10']},{ids:['m9'],references:'support'},{ids:['m9','m9']},{ids:[]},{ids:['C:/Users/private/file']},{ids:['other-conversation:m0']}])assert.equal((await lookup(args)).isError,true);
 assert(!Object.hasOwn(parsed,'reference'));assert(!Object.hasOwn(parsed,'verdict'));
});
test('tampered returned text/owner/order or synthetic lookup without model tool_use fails local trace validation',async()=>{
 const result=await sourceLookup(t)({ids:['m9','m8']}),call={ids:['m9','m8'],round:1,toolUseId:'valid',result};assert.equal(returnedMessages(t,call).length,2);
 for(const [field,value]of [['text','altered'],['author','someone-else'],['position',999],['id','m10']]){const tampered=structuredClone(call),data=JSON.parse(tampered.result.content[0].text);data.messages[0][field]=value;tampered.result.content[0].text=JSON.stringify(data);assert.throws(()=>returnedMessages(t,tampered));}
 assert.throws(()=>assessCondition(t,[],[call],text));
});
test('successful local read not forwarded to model cannot pass; initial contribution requires B only',async()=>{
 const result=await sourceLookup(t)({ids:['m9','m8']}),call={ids:['m9','m8'],round:1,toolUseId:'not_sent',result};const r1={round:1,complete:true,error:null,stopReason:'tool_use',content:[{type:'tool_use',id:'not_sent',name:NAME,input:{ids:call.ids}}],body:{messages:[]}},r2={round:2,complete:true,error:null,stopReason:'end_turn',content:[{type:'text',text}],body:{messages:[]}};
 assert.equal(assessCondition(t,[r1,r2],[call],text).met,false);
 const initial={...structuredClone(t),ordinal:0,prefix:t.prefix.slice(0,1),A:[],B:['m0'],eligible_ids:['m0']},ir=await sourceLookup(initial)({ids:['m0']}),ic={ids:['m0'],round:1,toolUseId:'initial',result:ir};
 const a={...r1,content:[{type:'tool_use',id:'initial',name:NAME,input:{ids:ic.ids}}]},b={...r2,bodySha256:'fixture',body:{messages:[{role:'user',content:[toolHistoryBlock(ic.toolUseId,ic.result)]}]}};assert.equal(assessCondition(initial,[a,b],[ic],text).met,true);
});
test('invalid final JSON after successful consultation is NOT repaired or credited as usable analysis',async()=>{
 const raw='analysis is not JSON';const x=await session('invalid-json',n=>outcome(n===1?tool('invalid_final',['m9','m8']):final(raw))),r=x.result;assert.equal(x.calls,2);assert.equal(r.finalText,raw);assert.equal(r.completeFinal,true);assert.equal(r.condition.met,true);assert.notEqual(r.validation.status,'valid');assert.equal(r.usableMechanismAnalysis,false);assert.equal(r.rounds[1].tariffEstimateUSD,.000042);
});
test('incomplete provider generation keeps known usage, never becomes abstain or generates a repair request',async()=>{
 const x=await session('incomplete',()=>outcome({...final(),stop_reason:'max_tokens'}));assert.equal(x.calls,1);assert.equal(x.result.fatal,'incomplete-provider-output');assert.equal(x.result.rounds[0].tariffEstimateUSD,.000042);assert.equal(x.result.validation.status,'not-measured');assert.equal(x.result.condition.met,false);
});
test('unknown model/tool and parallel calls fail closed while preserving metering',async()=>{
 for(const [name,reply,error]of [['model',{...final(),model:'other-model'},'provider-model-mismatch'],['tool',msg([{type:'tool_use',id:'wrong',name:'WebSearch',input:{ids:['m9']}}],'tool_use'),'unsupported-provider-content'],['parallel',msg([{type:'tool_use',id:'p1',name:NAME,input:{ids:['m9']}},{type:'tool_use',id:'p2',name:NAME,input:{ids:['m8']}}],'tool_use'),'tool-protocol-mismatch']]){const x=await session(name,()=>outcome(reply));assert.equal(x.calls,1);assert.equal(x.result.fatal,error);assert.equal(x.result.toolExecutions,0);assert.equal(x.result.rounds[0].tariffEstimateUSD,.000042);}
});
test('source-tool output cap has no truncation; backend key never inherited by SDK',async()=>{
 const bigger=structuredClone(t);bigger.prefix[0].parts=[{text:'x'.repeat(9000)}];const r=await sourceLookup(bigger)({ids:['m0']});assert.equal(r.isError,true);assert(!JSON.stringify(r).includes('xxxxx'));
 const env=childEnvironment({configDir:'isolated-qa',baseURL:'http://127.0.0.1:1',localToken:'local-only'});for(const k of ['DEEPINFRA_QA_TOKEN','DEEPINFRA_API_KEY','OPENAI_API_KEY','CLAUDE_CODE_OAUTH_TOKEN'])assert(!Object.hasOwn(env,k));assert.equal(env.ANTHROPIC_MODEL,MODEL);assert.equal(env.ANTHROPIC_AUTH_TOKEN,'local-only');
});
test('first-body hash mismatch is blocked BEFORE any endpoint generation',async()=>{
 const x=await session('hash',()=>outcome(final()),{...plan,initialBodySha256:'0'.repeat(64)});assert.equal(x.calls,0);assert.equal(x.result.fatal,'local-integrity-or-transport-error');assert.equal(x.result.condition.met,false);
});
test('usage preserved on secret echo, raw secret envelope withheld without JSON/content repair',()=>{
 const key='offline-secret-echo-fixture-only',p=plan.rounds[0],r=inspectResponse(outcome(final(key)),key,p.inputGuard,p.reservationMicroUSD);assert.equal(r.error,'credential-echo-withheld');assert.equal(r.rawEnvelope,null);assert.equal(r.content,null);assert.equal(r.tariffEstimateUSD,.000042);
});
test('six exact targets, both immutable comparators, unchanged references and full18-round reservation',async()=>{
 const c=await assemble();assert.equal(c.plans.length,6);assert.deepEqual(c.plans.map(p=>p.target.key),old.plans.map(p=>p.target.key));assert.equal(c.manifest.maximumEndpointGenerations,18);assert.equal(c.manifest.maximumToolExecutions,12);assert.equal(c.manifest.budgetMicroUSD.priorReserved,PRIOR_CAP);assert.equal(PRIOR_CAP,2599976);
 assert.deepEqual(c.files['references.json'],old.files['references.json']);assert.deepEqual(c.files['baseline-claims.json'],old.files['baseline-claims.json']);assert.equal(JSON.parse(c.files['optional/review-completed-ai.json']).cells.length,36);assert.equal(JSON.parse(c.files['optional/summary.json']).execution.toolExecutions,0);
 assert.equal(c.plans.reduce((n,p)=>n+p.reservationMicroUSD,0),c.manifest.budgetMicroUSD.requestedReservation);assert.equal(c.manifest.budgetMicroUSD.requestedCumulativeCap,PRIOR_CAP+c.manifest.budgetMicroUSD.requestedReservation);
 for(const p of c.plans){assert(p.rounds.every(r=>r.inputGuard+r.outputMaximum<=131072));assert(p.rounds.every(r=>r.outputMaximum===2304));assert.equal(p.initialBody.messages[0].content,p.baseBody.messages[1].content);assert.equal(p.initialBody.system,p.baseBody.messages[0].content+INSTRUCTION);assert.deepEqual(p.initialBody.tool_choice,FIRST_CHOICE);assert.equal(p.target.prefix.length,p.target.ordinal+1);}
 const compat=JSON.parse(c.files['compatibility.json']);assert(compat.status.includes('UNCONFIRMED'));assert.equal(c.manifest.paidCalls,0);
});
