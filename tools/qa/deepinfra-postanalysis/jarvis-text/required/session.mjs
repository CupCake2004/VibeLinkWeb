// Isolated bounded session. No reference labels, semantic filter or retry loop.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {runSdk} from './sdk.mjs';
import {canonicalRequest} from './contract.mjs';
import {assessCondition} from './condition.mjs';
import {bytes,inspectResponse,toolHistoryBlock} from '../wire.mjs';
import {sseMessage} from '../sse.mjs';
import {validateAnalysis} from '../../probe-minimal-analysis.mjs';
import {splitSixV3} from '../../full-eight-parser-v3.mjs';
import {sha} from '../../prepare-paired-details.mjs';
const LIMIT={headers:360000,body:30000,save:10000,total:410000};
export async function runSession(plan,key,{send,workspace,onAttempt=async()=>{},onRound=async()=>{},onTool=async()=>{},deadlineMs=1260000,limits=LIMIT}){
 await mkdir(workspace,{recursive:true});await mkdir(workspace+'/config',{recursive:true});
 const localToken=randomUUID(),controller=new AbortController(),start=performance.now(),rounds=[],toolCalls=[],sdkEvents=[],denied=[],history=[],trace=[];
 const event=(type,data={})=>trace.push({type,atMs:performance.now()-start,...data});
 let fatal=null,closed=false,inFlight=false,finalText=null,sdkResult=null,saving=Promise.resolve();
 const fatalError=code=>{fatal??=code;closed=true;};
 const server=createServer(async(req,res)=>{
  if(new URL(req.url,'http://127.0.0.1').pathname!=='/v1/messages'){denied.push({path:new URL(req.url,'http://127.0.0.1').pathname,reason:'not-a-generation-route'});res.writeHead(404,{'content-type':'application/json'});res.end('{"error":"local-route-not-enabled"}');return;}
  const fail=code=>{fatalError(code);res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({type:'error',error:{type:'invalid_request_error',message:code}}));controller.abort();};
  if(req.method!=='POST'||![req.headers['x-api-key'],req.headers.authorization?.replace(/^Bearer /u,'')].includes(localToken)){fail('local-access-denied');return;}
  if(closed||inFlight||rounds.length>=3){fail('session-request-cap-or-state');return;}inFlight=true;
  try{
   const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;assert(size<=98304,'sdk-wire-too-large');chunks.push(chunk);}const sdk=JSON.parse(Buffer.concat(chunks).toString());
   const body=canonicalRequest(sdk,plan.baseBody,history),n=rounds.length+1,spec=plan.rounds[n-1],wire=bytes(body);assert(wire.length<=spec.maximumBodyBytes,'round-body-limit');
   if(n===1)assert.equal(sha(wire),plan.initialBodySha256,'initial-body-sha256');assert(performance.now()+limits.total<start+deadlineMs,'session-deadline');
   await onAttempt({round:n,body,sha256:sha(wire)});
   event('dispatch',{round:n,bodySha256:sha(wire),toolChoice:body.tool_choice??null,returnedToolUseIds:body.messages.flatMap(m=>Array.isArray(m.content)?m.content.filter(b=>b.type==='tool_result').map(b=>b.tool_use_id):[])});
   const out=await send(body,key,{headerMs:limits.headers,bodyMs:limits.body,networkUntil:performance.now()+limits.total-limits.save,maxBytes:1048576});
   const r={round:n,body,bodySha256:sha(wire),...inspectResponse(out,key,spec.inputGuard,spec.reservationMicroUSD)};rounds.push(r);event('provider-response',{round:n,httpStatus:r.transport.httpStatus,stopReason:r.stopReason,error:r.error});
   if(!r.complete){await onRound(r);fail(r.error??'provider-failed');return;}
   if(rounds.slice(0,-1).some(old=>old.responseId===r.responseId)){r.error='provider-response-id-reused';await onRound(r);fail(r.error);return;}
   const tools=r.content.filter(b=>b.type==='tool_use');
   if(tools.length>1||r.stopReason==='tool_use'&&!tools.length||r.stopReason==='end_turn'&&tools.length){r.error='tool-protocol-mismatch';await onRound(r);fail(r.error);return;}
   if(tools.length&&(Object.keys(tools[0].input).length!==1||!Array.isArray(tools[0].input.ids)||!/^[A-Za-z0-9_.:-]{1,160}$/u.test(tools[0].id)||history.some(m=>m.role==='assistant'&&m.content.some(b=>b.type==='tool_use'&&b.id===tools[0].id)))){r.error='invalid-or-reused-tool-input';await onRound(r);fail(r.error);return;}
   if(tools.length)event('model-tool-request',{round:n,toolUseId:tools[0].id,ids:tools[0].input.ids});
   if(tools.length&&n===3){r.error='generation-cap-no-final';await onRound(r);fail(r.error);return;}
   history.push({role:'assistant',content:r.content.map(b=>b.type==='text'?{type:'text',text:b.text}:{type:'tool_use',id:b.id,name:b.name,input:b.input})});
   if(!tools.length){finalText=r.content.map(b=>b.text).join('');closed=true;event('provider-final-analysis',{round:n,sourceExecutionsBeforeFinal:toolCalls.length});}
   await onRound(r);
   const env=JSON.parse(r.rawEnvelope);res.writeHead(200,{'content-type':sdk.stream?'text/event-stream':'application/json'});res.end(sdk.stream?sseMessage(env):r.rawEnvelope);
  }catch(e){denied.push({reason:'local-integrity-or-transport-error',detail:/^[A-Za-z0-9_-]{1,100}$/u.test(e.message)?e.message:e.code??'local-error',site:e.stack?.split('\n').find(s=>s.includes('file:'))??null});fail('local-integrity-or-transport-error');}finally{inFlight=false;}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const timer=setTimeout(()=>{fatalError('session-timeout');controller.abort();},deadlineMs);
 try{
  sdkResult=await runSdk({target:plan.target,system:plan.baseBody.messages[0].content,user:plan.baseBody.messages[1].content,baseURL:'http://127.0.0.1:'+server.address().port,localToken,workspace,configDir:workspace+'/config',abortController:controller,
   onTool:e=>{const last=rounds.at(-1),call=last?.content?.find(b=>b.type==='tool_use');assert(call&&toolCalls.length<2,'unplanned-tool-execution');
    const output={...e,round:last.round,toolUseId:call.id};toolCalls.push(output);history.push({role:'user',content:[toolHistoryBlock(call.id,e.result)]});event('source-executed',{round:last.round,toolUseId:call.id,ids:e.ids,isError:e.result.isError===true});saving=saving.then(()=>onTool(output));return saving;},
   onEvent:e=>{sdkEvents.push(e);if(e.subtype==='api_retry')fatalError('sdk-retry-blocked');}});
  await saving;
 }finally{clearTimeout(timer);controller.abort();server.closeAllConnections();await new Promise(r=>server.close(r));}
 if(sdkResult?.error&&!fatal)fatal=sdkResult.error;
 const validation=finalText===null?{status:'not-measured',analysis:null,errors:[]}:validateAnalysis(finalText),condition=assessCondition(plan.target,rounds,toolCalls,finalText),completeFinal=finalText!==null&&!fatal;
 const usableMechanismAnalysis=completeFinal&&validation.status==='valid'&&condition.met;
 return {target:plan.target.key,rounds,toolCalls,sdkEvents,deniedLocalRequests:denied,sdkResult,finalText,validation,parsed:splitSixV3(validation.status==='valid'?validation.analysis:null,plan.target.prefix),conditionEligibleParsed:splitSixV3(usableMechanismAnalysis?validation.analysis:null,plan.target.prefix),fatal,trace,condition,usableMechanismAnalysis,
  elapsedMs:performance.now()-start,endpointCalls:rounds.length,toolExecutions:toolCalls.length,completeFinal,semanticStatus:'pending-offline-review; consultation is condition,NOT semantic credit',actualInvoiceUSD:null};
}
