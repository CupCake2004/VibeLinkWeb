// Synchronous and injected only on the isolated online QA page. Firebase
// 10.11.1 binds fetch when registering its Functions component.
(() => {
 const host=globalThis;
 if(host.location.origin!=='http://127.0.0.1:5542'||host.location.pathname!=='/frontend/app/app.html'||
  new URLSearchParams(host.location.search).get('verifiedObservationsOnlineQa')!=='1')return;
 const key=Symbol.for('vibelink-qa-observation-transport-v1'), listeners=new Set();
 if(host[key])return;
 const target='https://us-central1-vibelink-structural-qa-7c92.cloudfunctions.net/getVerifiedConversationObservationsQaV1';
 const original=host.fetch.bind(host);
 const emit=code=>{for(const notify of listeners)try{notify(code);}catch{/* a diagnostic must not affect the call */}};
 Object.defineProperty(host,key,{value:Object.freeze({
  subscribe(notify){listeners.add(notify);return ()=>listeners.delete(notify);},
 })});
 host.fetch=async (input,init)=>{
  const url=typeof input==='string'?input:input?.url??input?.href;
  if(url!==target||String(init?.method??input?.method??'GET').toUpperCase()!=='POST'||!listeners.size)return original(input,init);
  emit('fetch-invoked');
  try{
   const response=await original(input,init);
   emit(Number.isInteger(response.status)&&response.status>=100&&response.status<=599?'http-'+response.status:'not-observed');
   return response;
  }catch(error){emit('fetch-rejected');throw error;}
 };
})();
