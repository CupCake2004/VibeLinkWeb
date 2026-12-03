import assert from 'node:assert/strict';
import {request as httpsRequest} from 'node:https';
import {receive} from '../probe-transport-continuation.mjs';
import {NAME,TOOL_DESCRIPTION,TOOL_INSTRUCTION} from './source-tool.mjs';
import {MODEL} from './sdk-adapter.mjs';
export const ENDPOINT='https://api.deepinfra.com/anthropic/v1/messages';
export const MAX_OUTPUT=2304,ROUND_BYTES=[null,32768,49152];
export const TOOL={name:NAME,description:TOOL_DESCRIPTION,input_schema:{type:'object',properties:{ids:{type:'array',items:{type:'string'}}},required:['ids']}};
export const reserve=guard=>Math.ceil((guard*10+MAX_OUTPUT*32)*125/10000);
export const bytes=x=>Buffer.from(JSON.stringify(x));
export function toolHistoryBlock(id,result){
 assert(Array.isArray(result.content));
 // Captured SDK behavior: a single MCP error text becomes a string-valued
 // tool_result, unchanged. Successful text blocks remain an array.
 if(result.isError){assert.equal(result.content.length,1);assert.equal(result.content[0].type,'text');return {type:'tool_result',tool_use_id:id,content:result.content[0].text,is_error:true};}
 return {type:'tool_result',tool_use_id:id,content:result.content};
}
export function firstBody(base){return {model:MODEL,system:base.messages[0].content+TOOL_INSTRUCTION,messages:[{role:'user',content:base.messages[1].content}],tools:[TOOL],max_tokens:MAX_OUTPUT,temperature:0,top_p:1,stream:false};}
const plainBlock=b=>{assert(b&&typeof b==='object');const {cache_control,...x}=b;return x;};
function firstUser(m,expected){
 assert.equal(m.role,'user');if(typeof m.content==='string'){assert.equal(m.content,expected);return expected;}
 assert(Array.isArray(m.content));const blocks=m.content.map(plainBlock),actual=blocks.filter(b=>b.type==='text'&&b.text===expected);
 assert.equal(actual.length,1,'base-user-not-exact');
 for(const b of blocks.filter(b=>b!==actual[0]))assert(b.type==='text'&&/^<system-reminder>\nAs you answer the user's questions,[\s\S]*# currentDate\nToday's date is \d{4}-\d{2}-\d{2}\.\n[\s\S]*<\/system-reminder>\s*$/u.test(b.text)&&b.text.length<700,'unexpected-sdk-user-context');return expected;
}
export function canonicalRequest(sdk,base,history=[]){
 assert.equal(sdk.model,MODEL,'unexpected-sdk-model');assert.equal(sdk.max_tokens,MAX_OUTPUT,'sdk-output-cap-drift');assert(Array.isArray(sdk.tools)&&sdk.tools.length===1,'unexpected-sdk-tool');
 const tool=structuredClone(sdk.tools[0]);if(tool.input_schema)delete tool.input_schema.$schema;assert.deepEqual(tool,TOOL,'source-tool-definition-drift');
 const system=base.messages[0].content+TOOL_INSTRUCTION,sys=typeof sdk.system==='string'?[{type:'text',text:sdk.system}]:sdk.system;
 assert(Array.isArray(sys)&&sys.filter(b=>b.type==='text'&&b.text===system).length===1,'base-system-not-exact');
 for(const b of sys.filter(b=>b.text!==system))assert(b.type==='text'&&(b.text==="You are a Claude agent, built on Anthropic's Claude Agent SDK."||/^x-anthropic-billing-header: cc_version=[A-Za-z0-9._-]+; cc_entrypoint=sdk-ts;$/u.test(b.text)),'unexpected-sdk-system-context');
 assert(Array.isArray(sdk.messages)&&sdk.messages.length===1+history.length,'unexpected-sdk-conversation-length');
 firstUser(sdk.messages[0],base.messages[1].content);
 const actual=sdk.messages.slice(1).map(m=>({role:m.role,content:Array.isArray(m.content)?m.content.map(plainBlock).map(b=>b.type==='tool_result'?{...b,content:Array.isArray(b.content)?b.content.map(plainBlock):b.content}:b):m.content}));
 assert.deepEqual(actual,history,'sdk-history-drift');
 return {...firstBody(base),messages:[{role:'user',content:base.messages[1].content},...structuredClone(history)]};
}
export function receiveAnthropic(body,key,options){return receive(bytes(body),key,{...options,request:(_old,init,done)=>httpsRequest(ENDPOINT,{...init,headers:{...init.headers,'anthropic-version':'2023-06-01'}},done)});}
export function inspectResponse(out,key,guard,reservation){
 const {raw,...transport}=out;let envelope=null;try{envelope=JSON.parse(raw);}catch{}
 const u=envelope?.usage,input=u?.input_tokens,output=u?.output_tokens,cacheWrite=u?.cache_creation_input_tokens??0,cacheRead=u?.cache_read_input_tokens??0;
 const usage=[input,output,cacheWrite,cacheRead].every(v=>Number.isSafeInteger(v)&&v>=0)?{input,output,cacheWrite,cacheRead,conservativeInput:input+cacheWrite+cacheRead}:null;
 const providerEstimate=Number.isFinite(u?.estimated_cost)&&u.estimated_cost>=0?u.estimated_cost:null;
 const tariffEstimate=usage?(usage.conservativeInput*.10+usage.output*.32)/1e6:null,knownEstimate=tariffEstimate===null?providerEstimate:Math.max(tariffEstimate,providerEstimate??0);
 const r={transport,rawEnvelope:raw,responseId:typeof envelope?.id==='string'?envelope.id:null,usage,providerEstimateUSD:providerEstimate,tariffEstimateUSD:tariffEstimate,conservativeKnownUSD:knownEstimate,actualInvoiceUSD:null,complete:false,error:out.error??null,stopReason:envelope?.stop_reason??null,content:null,
  outsideReservation:usage!==null&&(usage.conservativeInput>guard||usage.output>MAX_OUTPUT||Math.ceil((knownEstimate??0)*1e6)>reservation)};
 if(typeof raw==='string'&&(raw.includes(key)||JSON.stringify(envelope).includes(key))){r.rawEnvelope=null;r.error='credential-echo-withheld';return r;}
 if(!envelope||typeof envelope!=='object'){r.error??='invalid-provider-envelope';return r;}
 if(envelope.model!==MODEL)r.error??='provider-model-mismatch';
 if(typeof r.responseId!=='string'||!/^[A-Za-z0-9_.:-]{1,160}$/u.test(r.responseId))r.error??='provider-response-id-missing-or-invalid';
 if(!usage)r.error??='usage-unknown';if(r.outsideReservation)r.error??='reservation-exceeded';
 const blocks=envelope.content;
 if(!Array.isArray(blocks)||!blocks.length||blocks.some(b=>!b||!['text','tool_use'].includes(b.type)||b.type==='text'&&typeof b.text!=='string'||b.type==='tool_use'&&(typeof b.id!=='string'||b.name!==NAME||!b.input||typeof b.input!=='object'||Array.isArray(b.input))))r.error??='unsupported-provider-content';
 if(!['end_turn','tool_use'].includes(envelope.stop_reason))r.error??='incomplete-provider-output';
 if(!r.error){r.content=blocks;r.complete=true;}return r;
}
