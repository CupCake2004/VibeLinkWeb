'use strict';
// Server-side transport only. No Firebase export, browser key, retries or logs.
const {performance} = require('node:perf_hooks');
const MODEL = 'meta-llama/Llama-3.3-70B-Instruct-Turbo';
const URL = 'https://api.deepinfra.com/v1/openai/chat/completions';
const MAX_OUTPUT = 4096;
class DeepInfraQaError extends Error {
  constructor(code) { super(code); this.code = code; }
}
async function runFictionalPostanalysis({fixture, prompt, schema, key, approved = false,
  fetchImpl = globalThis.fetch, signal, timeoutMs = 120000}) {
  if (!approved || fixture?.qaOnly !== true || fixture?.sourceKind !== 'existing-AI-fictional-fragment')
    throw new DeepInfraQaError('qa-authorization-required');
  if (!key || typeof key !== 'string') throw new DeepInfraQaError('deepinfra-secret-not-configured');
  if (typeof prompt !== 'string' || !prompt || !schema || !fixture.payload?.messages?.length)
    throw new DeepInfraQaError('invalid-frozen-input');
  const messages = [{role:'system',content:prompt},{role:'user',content:JSON.stringify(fixture.payload)}];
  // Conservative bytes-based guard, not a claim of exact API tokenization.
  const bytes = Buffer.byteLength(JSON.stringify({messages,schema}),'utf8');
  if (bytes + 4096 > 32768) throw new DeepInfraQaError('input-too-large-no-truncation');
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) throw new DeepInfraQaError('cancelled-before-dispatch');
  signal?.addEventListener('abort',abort,{once:true});
  const timer = setTimeout(abort,timeoutMs), start = performance.now();
  try {
    const response = await fetchImpl(URL,{method:'POST',redirect:'error',signal:controller.signal,
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},
      body:JSON.stringify({model:MODEL,messages,temperature:0,top_p:1,max_tokens:MAX_OUTPUT,n:1,stream:false,
        response_format:{type:'json_schema',json_schema:{name:'vibelink_six_centers_qa_1',strict:true,schema}}})});
    const headersMs = performance.now()-start;
    if (!response.ok) throw new DeepInfraQaError('provider-http-'+response.status);
    // Never retain/log HTTP error bodies, headers or credentials.
    const raw = await response.text();
    if (Buffer.byteLength(raw)>262144) throw new DeepInfraQaError('provider-response-too-large');
    let body; try { body=JSON.parse(raw); } catch {throw new DeepInfraQaError('provider-invalid-envelope');}
    if (body.model !== MODEL) throw new DeepInfraQaError('provider-model-mismatch');
    const choice=body.choices?.[0], usage=body.usage;
    if (!Number.isSafeInteger(usage?.prompt_tokens)||usage.prompt_tokens<0||
        !Number.isSafeInteger(usage?.completion_tokens)||usage.completion_tokens<0)
      throw new DeepInfraQaError('provider-usage-unavailable');
    const usageWithinGuard=usage.prompt_tokens<=32768&&usage.completion_tokens<=MAX_OUTPUT;
    return {model:body.model,providerRequestId:typeof body.id==='string'?body.id:null,
      status:choice?.finish_reason==='stop'&&typeof choice?.message?.content==='string'?'complete':'incomplete',
      finishReason:choice?.finish_reason??null,text:typeof choice?.message?.content==='string'?choice.message.content:null,
      usage:{input:usage.prompt_tokens,output:usage.completion_tokens},usageWithinGuard,
      costUSD:(usage.prompt_tokens*.10+usage.completion_tokens*.32)/1e6,
      timing:{headersMs,completeMs:performance.now()-start,firstContentMs:null,
        note:'Nonstreaming: headers are not first generated content; host wall time, not browser fluency.'}};
  } catch(error) {
    if (error instanceof DeepInfraQaError) throw error;
    throw new DeepInfraQaError(controller.signal.aborted?'aborted-or-timeout-charge-uncertain':'transport-failed-charge-uncertain');
  } finally {clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
module.exports={MODEL,MAX_OUTPUT,runFictionalPostanalysis,DeepInfraQaError};
