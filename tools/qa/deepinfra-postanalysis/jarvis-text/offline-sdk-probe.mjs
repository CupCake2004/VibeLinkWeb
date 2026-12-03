// Real SDK and real local MCP, against a deterministic loopback fixture ONLY.
import {createServer} from 'node:http';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {runSdk,MODEL} from './sdk-adapter.mjs';
import {sseMessage} from './sse.mjs';
export async function probe({target,system,user,ids=target.B}){
 const wire=[],toolCalls=[],events=[],controller=new AbortController(),workspace=resolve('tools/qa/deepinfra-postanalysis/jarvis-text/workspace/offline');await mkdir(workspace,{recursive:true});await mkdir(workspace+'/config',{recursive:true});
 const server=createServer(async(req,res)=>{const chunks=[];for await(const chunk of req)chunks.push(chunk);let body;try{body=JSON.parse(Buffer.concat(chunks).toString());}catch{body=null;}wire.push({path:req.url,body});
  if(!req.url.startsWith('/v1/messages')||!body?.messages){res.writeHead(404,{'content-type':'application/json'});res.end(JSON.stringify({type:'error',error:{type:'invalid_request_error',message:'offline fixture endpoint'}}));return;}
  const tool=body.tools?.find(t=>t.name.endsWith('lookup_messages')),n=wire.filter(w=>w.body?.messages).length;
  const message={id:'msg_mock_'+n,type:'message',role:'assistant',model:MODEL,content:n===1&&tool?[{type:'tool_use',id:'tool_mock_1',name:tool.name,input:{ids}}]:[{type:'text',text:'{"analysis":"Fixture offline: niciun model nu a fost apelat."}'}],stop_reason:n===1&&tool?'tool_use':'end_turn',stop_sequence:null,usage:{input_tokens:100,output_tokens:100}};
  res.writeHead(200,{'content-type':body.stream?'text/event-stream':'application/json'});res.end(body.stream?sseMessage(message):JSON.stringify(message));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const timer=setTimeout(()=>controller.abort(),20000);
 try{const result=await runSdk({target,system,user,baseURL:'http://127.0.0.1:'+server.address().port,localToken:'offline-fixture-not-a-provider-key',workspace,configDir:workspace+'/config',abortController:controller,onTool:e=>toolCalls.push(e),onEvent:e=>events.push(e)});return {result,wire,toolCalls,events};}
 finally{clearTimeout(timer);server.closeAllConnections();await new Promise(r=>server.close(r));}
}
if(process.argv[1]?.endsWith('offline-sdk-probe.mjs')){
 const {load}=await import('../finalize-qwen-contribution-ai.mjs'),c=await load(),t=c.targets.find(t=>t.key==='NEW-RO-02:t9'),q=c.manifest.requests.find(q=>q.target===t.key),body=JSON.parse(c.files[q.body.path]);
 const r=await probe({target:t,system:body.messages[0].content,user:body.messages[1].content});console.log(JSON.stringify(r,null,2));
}
