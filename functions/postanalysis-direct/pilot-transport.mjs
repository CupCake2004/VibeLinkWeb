import {PROFILE} from './profile.mjs';
import {bindDirectResponse,hash} from './plan.mjs';
export async function sendDirectPilot(q,key,{signal,timeoutMs,prices,fetchImpl=globalThis.fetch,deadlineMs=null,now=Date.now}={}){
 if(!key||typeof key!=='string'||q.profile!==PROFILE.version||q.requestSha256!==hash(q.body)||q.body.model!==PROFILE.model)throw Error('pilot-transport-not-ready');
 if(!Number.isFinite(timeoutMs)||timeoutMs<=0||!prices)throw Error('pilot-deadline-before-dispatch');
 const ctrl=new AbortController(),abort=()=>ctrl.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)ctrl.abort();
 const timer=setTimeout(abort,timeoutMs),started=performance.now();let metering=null,dispatchStarted=false,stage='before-dispatch',requestId=null,headersMs=null,rawEnvelope=null;
 const id=x=>typeof x==='string'&&x.length<=180&&/^[A-Za-z0-9_.:-]+$/.test(x)?x:null;
 const transport=()=>({stage,elapsedMs:performance.now()-started,headersMs,providerRequestId:requestId,dispatchStarted});
 try{
  if(ctrl.signal.aborted)throw Error('pilot-cancelled');
  if(deadlineMs!==null&&deadlineMs-now()<timeoutMs+10000)throw Error('pilot-deadline-before-dispatch');
  dispatchStarted=true;stage='awaiting-headers';
  const r=await fetchImpl(PROFILE.endpoint,{method:'POST',redirect:'error',signal:ctrl.signal,headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(q.body)});
  headersMs=performance.now()-started;requestId=id(r.headers.get('x-request-id'));stage='reading-body';
  if(!r.ok)throw Error('provider-http-'+r.status);const reader=r.body.getReader(),chunks=[];let bytes=0;
  while(true){const p=await reader.read();if(p.done)break;bytes+=p.value.length;if(bytes>1048576){await reader.cancel();throw Error('pilot-response-too-large');}chunks.push(p.value);}
  stage='decoding-response';rawEnvelope=Buffer.concat(chunks).toString('utf8');const e=JSON.parse(rawEnvelope),u=e.usage;requestId=id(e.id)||requestId;
  if(Number.isSafeInteger(u?.prompt_tokens)&&u.prompt_tokens>=0&&Number.isSafeInteger(u?.completion_tokens)&&u.completion_tokens>=0)metering={input:u.prompt_tokens,output:u.completion_tokens,costMicroUSD:Math.ceil(u.prompt_tokens*prices.inputUSDPerMillion+u.completion_tokens*prices.outputUSDPerMillion),headersMs,completeMs:performance.now()-started,providerRequestId:requestId};
  const bound=bindDirectResponse(q,e);stage='complete';return{bound,metering,costUnknown:!metering,dispatchStarted,transport:transport(),rawEnvelope};
 }catch(error){const safe=Error(ctrl.signal.aborted?'pilot-cancelled-or-timeout':'pilot-provider-unavailable');if(/^provider-http-\d+$/.test(error.message)||/^pilot-[a-z-]+$/.test(error.message))safe.message=error.message;safe.responseInvalid=rawEnvelope!==null&&error instanceof SyntaxError;if(safe.responseInvalid)safe.message='pilot-invalid-response-envelope';safe.metering=metering;safe.costUnknown=dispatchStarted&&!metering;safe.dispatchStarted=dispatchStarted;safe.transport=transport();safe.rawEnvelope=rawEnvelope;throw safe;
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
