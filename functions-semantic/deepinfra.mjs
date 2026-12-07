// Minimal DeepInfra transport for the product analysis. Never logs request or response text.
export const ENDPOINT='https://api.deepinfra.com/v1/openai/chat/completions';
export const RATES=Object.freeze({inputMicroUSDPerToken:0.09,outputMicroUSDPerToken:0.55}); // Qwen3-235B-A22B-Instruct-2507, standard tier
export const RESERVE_PER_CALL_MICROUSD=900; // Minimum reserve, not a bound for long prefixes.

export function reserveForCall(body){
 // Same conservative byte-count + framing allowance as the pinned engine input guard.
 return Math.max(RESERVE_PER_CALL_MICROUSD,Math.ceil(
  (Buffer.byteLength(JSON.stringify(body))+4096)*RATES.inputMicroUSDPerToken+
  body.max_tokens*RATES.outputMicroUSDPerToken));
}

export function makeSender({apiKey,fetchImpl=globalThis.fetch,timeoutMs=90000}){
 if(typeof apiKey!=='string'||apiKey.length<16)throw new Error('deepinfra-secret-not-configured');
 return async body=>{
   let res;
   try{res=await fetchImpl(ENDPOINT,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+apiKey},
    body:JSON.stringify(body),signal:AbortSignal.timeout(timeoutMs)});}
   catch{return {content:null,costMicroUSD:null,httpStatus:null,finishReason:null};}
   let json=null;try{json=await res.json();}catch{/* invalid envelope */}
   const u=json?.usage,cost=Number.isSafeInteger(u?.prompt_tokens)&&u.prompt_tokens>=0&&Number.isSafeInteger(u?.completion_tokens)&&u.completion_tokens>=0?
    Math.ceil(u.prompt_tokens*RATES.inputMicroUSDPerToken+u.completion_tokens*RATES.outputMicroUSDPerToken):null;
   const ch=json?.choices?.[0],meta={httpStatus:res.status,finishReason:typeof ch?.finish_reason==='string'?ch.finish_reason.slice(0,32):null};
   if(!res.ok||json?.model!==body.model||json?.choices?.length!==1||ch?.finish_reason!=='stop'||typeof ch?.message?.content!=='string')
    return {content:null,costMicroUSD:cost,...meta};
   return {content:ch.message.content,costMicroUSD:cost,...meta};
 };
}
