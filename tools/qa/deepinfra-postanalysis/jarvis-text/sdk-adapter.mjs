// Adapted from Jarvis's query()+in-process MCP server pattern, MIT, Aditya
// Dewaskar2026. See THIRD-PARTY-NOTICES.md. No upstream bridge is executed.
import {query,createSdkMcpServer,tool} from './runtime/node_modules/@anthropic-ai/claude-agent-sdk/sdk.mjs';
import {z} from './runtime/node_modules/zod/index.js';
import {NAME,TOOL_DESCRIPTION,sourceLookup,TOOL_INSTRUCTION} from './source-tool.mjs';
export const MODEL='meta-llama/Llama-3.3-70B-Instruct-Turbo';
export function childEnvironment({configDir,baseURL,localToken}){
 const env={};for(const k of ['PATH','Path','SystemRoot','WINDIR','COMSPEC','PATHEXT','TEMP','TMP','LOCALAPPDATA'])if(process.env[k])env[k]=process.env[k];
 return {...env,ANTHROPIC_BASE_URL:baseURL,ANTHROPIC_AUTH_TOKEN:localToken,ANTHROPIC_API_KEY:localToken,ANTHROPIC_MODEL:MODEL,
  ANTHROPIC_DEFAULT_OPUS_MODEL:MODEL,ANTHROPIC_DEFAULT_SONNET_MODEL:MODEL,ANTHROPIC_DEFAULT_HAIKU_MODEL:MODEL,ANTHROPIC_DEFAULT_FABLE_MODEL:MODEL,CLAUDE_CODE_SUBAGENT_MODEL:MODEL,
  CLAUDE_CONFIG_DIR:configDir,CLAUDE_CODE_MAX_CONTEXT_TOKENS:'131072',CLAUDE_CODE_MAX_OUTPUT_TOKENS:'2304',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',DISABLE_TELEMETRY:'1',DISABLE_ERROR_REPORTING:'1',DISABLE_AUTOUPDATER:'1',DISABLE_AUTO_COMPACT:'1',MAX_THINKING_TOKENS:'0',ANTHROPIC_MAX_RETRIES:'0',ENABLE_TOOL_SEARCH:'false'};
}
export async function runSdk({target,system,user,baseURL,localToken,workspace,configDir,abortController=new AbortController(),onTool=()=>{},onEvent=()=>{}}){
 let tools=0;const lookup=sourceLookup(target,e=>onTool(e));
 const source=createSdkMcpServer({name:'vibelink_source',version:'1.0.0',alwaysLoad:true,tools:[tool('lookup_messages',TOOL_DESCRIPTION,{ids:z.array(z.string()).min(1).max(12)},async args=>{if(++tools>2)throw Error('tool-call-cap-reached');return lookup(args);})]});
 const permit=name=>name===NAME;
 const session=query({prompt:user,options:{systemPrompt:system+TOOL_INSTRUCTION,model:MODEL,tools:[],allowedTools:[],mcpServers:{vibelink_source:source},settingSources:[],strictMcpConfig:true,persistSession:false,cwd:workspace,maxTurns:3,abortController,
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
