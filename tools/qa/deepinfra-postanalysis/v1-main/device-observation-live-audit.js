// Installed synchronously before any Firebase module. Never store request
// bodies, security headers, credentials, room identifiers or ciphertext.
(()=>{
 const { cloudOrigin,functions,markers,runKey }=JSON.parse(document.getElementById('device-live-audit-config').textContent);
 const permitted=new Set(functions), key='device-live-audit:'+runKey;
 const counters={fetch:0,xhr:0,beacon:0,socket:0,relay:0,relay200:0,ack200:0,recovery200:0,authAndAppCheck:0,blocked:0};
 try{
  const stored=JSON.parse(sessionStorage.getItem(key)??'null');
  for(const k of Object.keys(counters))if(Number.isSafeInteger(stored?.[k])&&stored[k]>=0)counters[k]=stored[k];
 }catch{/* not usable on this profile; counts will not survive reload */}
 const tick=k=>{counters[k]++;sessionStorage.setItem(key,JSON.stringify(counters));};
 const isObj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const envelopeKeys=new Set(['targetUserId','targetDeviceId','senderUserId','senderDeviceId','ciphertext','messageType',
  'deliveryClass','contentKind','timestamp','clientMessageId','operationEpochMilliseconds','recipientRegistrationId','contentHint']);
 function inspect(raw,body){
  const url=new URL(raw,location.href), remote=url.origin===cloudOrigin,name=remote?url.pathname.slice(1):null;
  const wire=url.href+'\n'+(typeof body==='string'?body:body instanceof URLSearchParams?body.toString():'');
  let decoded=wire;try{for(let i=0;i<2;i++)decoded=decodeURIComponent(decoded.replaceAll('+',' '));}catch{/* preserve raw */}
  if(markers.some(m=>wire.toLowerCase().includes(m)||decoded.toLowerCase().includes(m))||
   /qwen|deepinfra|getVerifiedConversationObservationsQaV1/i.test(url.href)||remote&&!permitted.has(name)){
   tick('blocked');throw Error('device-live-egress-blocked');
  }
  if(name==='sendConversationE2eeEnvelopePilot'){
   let payload;try{payload=JSON.parse(body);}catch{/* rejected below */}
   const env=payload?.data?.envelope;
   if(!isObj(env)||Object.keys(payload).join()!=='data'||Object.keys(payload.data).sort().join()!=='envelope,roomId'||
    !Object.keys(env).every(k=>envelopeKeys.has(k))||!['ciphertext','prekey_bundle'].includes(env.messageType)||
    env.deliveryClass!=='user-visible'||env.contentKind!=='message'||typeof env.ciphertext!=='string'||
    env.ciphertext.length<32||!/^[A-Za-z0-9+/]+={0,2}$/.test(env.ciphertext)){
    tick('blocked');throw Error('device-live-non-encrypted-envelope');
   }
   // Do not treat a Base64 string as evidence of encryption by itself.
   // The actual candidate phrases must not appear after decoding either.
   let wireBytes;try{wireBytes=atob(env.ciphertext);}catch{tick('blocked');throw Error('device-live-invalid-envelope-encoding');}
   if(markers.some(m=>wireBytes.toLowerCase().includes(m))){
    tick('blocked');throw Error('device-live-plaintext-in-envelope');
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
})();
