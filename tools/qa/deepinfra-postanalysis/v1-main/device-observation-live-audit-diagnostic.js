// Offline diagnostic candidate. Not registered by the frozen live runner.
// Installed synchronously before any Firebase module. Never store request
// bodies, security headers, credentials, room identifiers or ciphertext.
(()=>{
 const { cloudOrigin,functions,markers,runKey }=JSON.parse(document.getElementById('device-live-audit-config').textContent);
 const permitted=new Set(functions), key='device-live-audit-diagnostic:'+runKey;
 const counters={fetch:0,xhr:0,beacon:0,socket:0,relay:0,relay200:0,ack200:0,recovery200:0,authAndAppCheck:0,blocked:0};
 const diagnostics={plaintextMarker:0,forbiddenIntegration:0,unlistedCallable:0,invalidEnvelope:0,
  invalidEnvelopeEncoding:0,plaintextInEnvelope:0,cspConnectBlocked:0};
 try{
  const stored=JSON.parse(sessionStorage.getItem(key)??'null');
  for(const [bucket,values] of Object.entries({counters,diagnostics}))for(const k of Object.keys(values))
   if(Number.isSafeInteger(stored?.[bucket]?.[k])&&stored[bucket][k]>=0)values[k]=stored[bucket][k];
 }catch{/* not usable on this profile; counts will not survive reload */}
 const save=()=>sessionStorage.setItem(key,JSON.stringify({counters,diagnostics}));
 const tick=k=>{counters[k]++;save();};
 const block=(reason,error)=>{diagnostics[reason]++;tick('blocked');throw Error(error);};
 // CSP is independent: it can deny a request after this guard has allowed it.
 // Do not read blockedURI, policy text, request bodies or headers for diagnostics.
 globalThis.addEventListener('securitypolicyviolation',event=>{
  if(event.effectiveDirective==='connect-src'&&event.disposition==='enforce'){
   diagnostics.cspConnectBlocked++;save();
  }
 });
 const isObj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const envelopeKeys=new Set(['targetUserId','targetDeviceId','senderUserId','senderDeviceId','ciphertext','messageType',
  'deliveryClass','contentKind','timestamp','clientMessageId','operationEpochMilliseconds','recipientRegistrationId','contentHint']);
 function inspect(raw,body){
  const url=new URL(raw,location.href), remote=url.origin===cloudOrigin,name=remote?url.pathname.slice(1):null;
  const wire=url.href+'\n'+(typeof body==='string'?body:body instanceof URLSearchParams?body.toString():'');
  let decoded=wire;try{for(let i=0;i<2;i++)decoded=decodeURIComponent(decoded.replaceAll('+',' '));}catch{/* preserve raw */}
  if(markers.some(m=>wire.toLowerCase().includes(m)||decoded.toLowerCase().includes(m)))
   block('plaintextMarker','device-live-egress-blocked');
  if(/qwen|deepinfra|getVerifiedConversationObservationsQaV1/i.test(url.href))
   block('forbiddenIntegration','device-live-egress-blocked');
  if(remote&&!permitted.has(name))block('unlistedCallable','device-live-egress-blocked');
  if(name==='sendConversationE2eeEnvelopePilot'){
   let payload;try{payload=JSON.parse(body);}catch{/* rejected below */}
   const env=payload?.data?.envelope;
   if(!isObj(env)||Object.keys(payload).join()!=='data'||Object.keys(payload.data).sort().join()!=='envelope,roomId'||
    !Object.keys(env).every(k=>envelopeKeys.has(k))||!['ciphertext','prekey_bundle'].includes(env.messageType)||
    env.deliveryClass!=='user-visible'||env.contentKind!=='message'||typeof env.ciphertext!=='string'||
    env.ciphertext.length<32||!/^[A-Za-z0-9+/]+={0,2}$/.test(env.ciphertext)){
    block('invalidEnvelope','device-live-non-encrypted-envelope');
   }
   // Do not treat a Base64 string as evidence of encryption by itself.
   // The actual candidate phrases must not appear after decoding either.
   let wireBytes;try{wireBytes=atob(env.ciphertext);}catch{block('invalidEnvelopeEncoding','device-live-invalid-envelope-encoding');}
   if(markers.some(m=>wireBytes.toLowerCase().includes(m))){
    block('plaintextInEnvelope','device-live-plaintext-in-envelope');
   }
   tick('relay');
  }
  return name;
 }
 const original=globalThis.fetch;
 globalThis.fetch=async function(input,init){
  const raw=typeof input==='string'||input instanceof URL?input:input.url;
  const body=init?.body??(input instanceof Request&&input.body?await input.clone().text():null);
  const name=inspect(raw,body);
  tick('fetch');
  if(name==='getConversationE2eeRecoveryStatePilot'){
   const h=new Headers(init?.headers??(input instanceof Request?input.headers:{}));
   if(h.has('Authorization')&&h.has('X-Firebase-AppCheck'))tick('authAndAppCheck');
  }
  const result=await original.call(this,input,init);
  if(result.status===200&&name==='sendConversationE2eeEnvelopePilot')tick('relay200');
  if(result.status===200&&name==='acknowledgeConversationE2eeEnvelopePilot')tick('ack200');
  if(result.status===200&&name==='getConversationE2eeRecoveryStatePilot')tick('recovery200');
  return result;
 };
 const requests=new WeakMap(),open=XMLHttpRequest.prototype.open,send=XMLHttpRequest.prototype.send;
 XMLHttpRequest.prototype.open=function(method,url,...rest){requests.set(this,url);return open.call(this,method,url,...rest);};
 XMLHttpRequest.prototype.send=function(body){inspect(requests.get(this),body);tick('xhr');return send.call(this,body);};
 if(typeof navigator.sendBeacon==='function'){
  const beacon=navigator.sendBeacon.bind(navigator);
  navigator.sendBeacon=(url,body)=>{inspect(url,body);tick('beacon');return beacon(url,body);};
 }
 if(typeof WebSocket==='function'){
  const socket=WebSocket.prototype.send;
  WebSocket.prototype.send=function(body){inspect(this.url,body);tick('socket');return socket.call(this,body);};
 }
 Object.defineProperty(globalThis,'__VIBELINK_DEVICE_LIVE_AUDIT__',{value:()=>({...counters})});
 Object.defineProperty(globalThis,'__VIBELINK_DEVICE_LIVE_AUDIT_DIAGNOSTIC__',{value:()=>({...diagnostics})});
})();
