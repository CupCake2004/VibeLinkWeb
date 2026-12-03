// Same Jarvis-derived SDK/MCP pattern and pinned runtime as the optional arm.
// Only its source-use instruction changes. No upstream bridge is executed.
import {query,createSdkMcpServer,tool} from '../runtime/node_modules/@anthropic-ai/claude-agent-sdk/sdk.mjs';
import {z} from '../runtime/node_modules/zod/index.js';
import {NAME,TOOL_DESCRIPTION,sourceLookup} from '../source-tool.mjs';
import {MODEL,childEnvironment} from '../sdk-adapter.mjs';
import {INSTRUCTION} from './contract.mjs';
export async function runSdk({target,system,user,baseURL,localToken,workspace,configDir,abortController=new AbortController(),onTool=()=>{},onEvent=()=>{}}){
 let tools=0;const lookup=sourceLookup(target,e=>onTool(e));
 const source=createSdkMcpServer({name:'vibelink_source',version:'1.0.0',alwaysLoad:true,tools:[tool('lookup_messages',TOOL_DESCRIPTION,{ids:z.array(z.string()).min(1).max(12)},async args=>{if(++tools>2)throw Error('tool-call-cap-reached');return lookup(args);})]});
 const permit=name=>name===NAME;
 const session=query({prompt:user,options:{systemPrompt:system+INSTRUCTION,model:MODEL,tools:[],allowedTools:[],mcpServers:{vibelink_source:source},settingSources:[],strictMcpConfig:true,persistSession:false,cwd:workspace,maxTurns:3,abortController,
  env:childEnvironment({baseURL,localToken,configDir}),permissionMode:'default',includePartialMessages:false,
  hooks:{PreToolUse:[{hooks:[async input=>permit(input.tool_name)?{}:{hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:'Only the isolated source lookup is permitted.'}}]}]},
  canUseTool:async name=>permit(name)?{behavior:'allow'}:{behavior:'deny',message:'Only source lookup is allowed.'},stderr:chunk=>onEvent({type:'stderr',bytes:Buffer.byteLength(chunk)})}});
 let final=null,assistant=[],error=null,result=null;
 try{for await(const m of session){onEvent({type:m.type,subtype:m.subtype??null,...(m.subtype==='api_retry'?{attempt:m.attempt,errorStatus:m.error_status,maxRetries:m.max_retries}:{})});if(m.subtype==='api_retry'){error='sdk-retry-blocked';abortController.abort();break;}if(m.type==='assistant'){
   const blocks=m.message?.content??[];assistant.push(blocks);if(blocks.every(b=>b.type==='text'))final=blocks.map(b=>b.text).join('');
  }if(m.type==='result')result={subtype:m.subtype,num_turns:m.num_turns??null,SDKCostNotAuthoritative:m.total_cost_usd??null};}
 }catch{error??='sdk-execution-failed';}finally{session.close();}
 return {final,assistant,result,error,toolCalls:tools};
}
