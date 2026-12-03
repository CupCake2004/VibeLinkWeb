'use strict';
// Versioned extension of the existing server transport; QA v1 remains immutable.
const { MODEL, DeepInfraQaError } = require('./conversation.postanalysis.deepinfra');
const {performance}=require('node:perf_hooks');
const URL='https://api.deepinfra.com/v1/openai/chat/completions';
const LIMITS=Object.freeze({inputGuard:98304,output:16384,providerMs:120000,backendSeconds:180,clientMs:200000,responseBytes:1048576});
const error=code=>new DeepInfraQaError(code);
async function plan(source){
 const c=await import('./conversation.postanalysis.contract.mjs');let prepared;
 try{prepared=c.prepareContract(source);}catch{throw error('analysis-input-invalid-or-too-large');}
 const size=c.measure(prepared);
 if(size.inputGuard>LIMITS.inputGuard||size.plannedCells>72)throw error('analysis-input-too-large-no-truncation');
 const body={model:MODEL,messages:[{role:'system',content:c.PROMPT},{role:'user',content:JSON.stringify(prepared.payload)}],temperature:0,top_p:1,max_tokens:LIMITS.output,n:1,stream:false,response_format:{type:'json_schema',json_schema:{name:'vibelink_postanalysis_branched_1',strict:true,schema:prepared.schema}}};
 const inputGuard=Buffer.byteLength(JSON.stringify(body),'utf8')+4096;
 if(inputGuard>LIMITS.inputGuard)throw error('analysis-input-too-large-no-truncation');
 return{prepared,body,inputGuard,size,reservedMicroUSD:Math.ceil(1.25*(inputGuard*.10+LIMITS.output*.32))};
}
async function send(p,key,{fetchImpl=globalThis.fetch,signal,timeoutMs=LIMITS.providerMs}={}){
 if(typeof key!=='string'||!key.trim())throw error('deepinfra-secret-not-configured');
 if(signal?.aborted)throw error('analysis-cancelled');
 if(!Number.isFinite(timeoutMs)||timeoutMs<1||timeoutMs>LIMITS.providerMs)throw error('analysis-deadline-before-start');
 let metering=null;const ctrl=new AbortController(),abort=()=>ctrl.abort();signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,timeoutMs),start=performance.now();
 try{const r=await fetchImpl(URL,{method:'POST',redirect:'error',signal:ctrl.signal,headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(p.body)});
  const headersMs=performance.now()-start;
  if(!r.ok)throw error('provider-http-'+r.status);const reader=r.body.getReader(),chunks=[];let size=0;
  while(true){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>LIMITS.responseBytes){await reader.cancel();throw error('provider-response-too-large');}chunks.push(x.value);}
  let envelope;try{envelope=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw error('provider-invalid-envelope');}
  if(envelope.model!==MODEL)throw error('provider-model-mismatch');const u=envelope.usage,choice=envelope.choices?.[0];
  if(!Number.isSafeInteger(u?.prompt_tokens)||u.prompt_tokens<0||!Number.isSafeInteger(u?.completion_tokens)||u.completion_tokens<0)throw error('provider-usage-unavailable');
  const billed=(u.prompt_tokens*.10+u.completion_tokens*.32)/1e6;
  metering={usage:{input:u.prompt_tokens,output:u.completion_tokens},costMicroUSD:Math.ceil(billed*1e6),timing:{headersMs,completeMs:performance.now()-start,firstContentMs:null}};
  if(u.prompt_tokens>p.inputGuard||u.completion_tokens>LIMITS.output)throw error('provider-usage-outside-reserve');
  if(!Number.isSafeInteger(p.reservedMicroUSD)||Math.ceil(billed*1e6)>p.reservedMicroUSD)throw error('provider-cost-outside-reserve');
  if(choice?.finish_reason!=='stop'||typeof choice.message?.content!=='string')throw error('provider-incomplete');
  const c=await import('./conversation.postanalysis.contract.mjs'),decoded=c.decode(choice.message.content,p.prepared);
  if(decoded.status!=='complete')throw error('provider-result-invalid');
  return{decoded,usage:{input:u.prompt_tokens,output:u.completion_tokens},costMicroUSD:Math.ceil(billed*1e6),timing:{headersMs,completeMs:performance.now()-start,firstContentMs:null},compatibility:'real-schema-not-accepted-for-product'};
 }catch(e){const safe=e instanceof DeepInfraQaError?e:error(ctrl.signal.aborted?'analysis-cancelled-or-timeout-cost-unknown':'provider-unavailable-cost-unknown');if(metering)safe.metering=metering;throw safe;}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
module.exports={MODEL,URL,LIMITS,plan,send};
