import express from 'express';
import {randomBytes} from 'node:crypto';
import {RECOVERY_TARGET as T} from './verified-observations-recovery-401-probe.mjs';

// Ordinary Chrome, one explicit user gesture. Real reCAPTCHA provider, normal
// synthetic sign-in, App Check enforcement kept. No automation of CAPTCHA.
export const manualAppCheckPage=(path)=>String.raw`<!doctype html><meta charset="utf-8"><title>VibeLink QA – App Check</title>
<main style="max-width:46rem;margin:4rem auto;font:18px system-ui;line-height:1.5;padding:1rem">
<h1>Verificare App Check · P1 QA</h1><p>Un singur apel către funcția de recuperare. Nicio conversație.</p>
<button id="go" type="button" style="font:inherit;padding:.5rem 1rem">Verifică App Check</button>
<p id="status" role="status" aria-live="polite">Apasă o dată. Nu sunt necesare parole introduse manual.</p></main>
<script type="module">
const path=${JSON.stringify(path)}, target=${JSON.stringify(T)};
const baseFetch=globalThis.fetch.bind(globalThis), output=document.querySelector('#status');
const sdk=(name)=>'https://www.gstatic.com/firebasejs/10.11.1/firebase-'+name+'.js';
const publicError=e=>String(e?.code??'').match(/^(?:appCheck|auth|functions|installations)\/[a-z0-9-]+$/i)?.[0]??'unclassified';
const seen={authorization:false,appCheck:false,posts:0,status:null}, exchanges=[];
globalThis.fetch=async (input,init)=>{
 const u=new URL(typeof input==='string'?input:(input.url??input.href),location.href);
 const method=String(init?.method??input.method??'GET').toUpperCase();
 if(u.href===target.url&&method==='POST'){
  if(seen.posts)throw Error('single-post-only');
  seen.posts++;
  const headers=new Headers(init?.headers??input.headers);
  seen.authorization=headers.has('Authorization');seen.appCheck=headers.has('X-Firebase-AppCheck');
  const r=await baseFetch(input,init);seen.status=r.status;return r;
 }
 if(u.hostname.endsWith('.cloudfunctions.net')||u.hostname.endsWith('.run.app'))throw Error('callable-outside-qa-probe');
 if(method==='POST'&&['firebaseappcheck.googleapis.com','content-firebaseappcheck.googleapis.com'].includes(u.hostname)&&
    u.pathname.endsWith(':exchangeRecaptchaEnterpriseToken')){
  const r=await baseFetch(input,init);exchanges.push(r.status);return r;
 }
 return baseFetch(input,init);
};
const send=(route,data)=>baseFetch(path+'/'+route,{method:'POST',headers:{'Content-Type':'application/json'},
 body:JSON.stringify(data),signal:AbortSignal.timeout(6000)});
const progress=(stage)=>send('progress',{stage}).catch(()=>{});
const report=(status)=>send('result',{...status,seen,exchanges});
const by=(ms,promise,code)=>{
 let timeout;
 return Promise.race([promise,new Promise((_,reject)=>{
  timeout=setTimeout(()=>reject({code}),ms);
 })]).finally(()=>clearTimeout(timeout));
};
void progress('script-loaded');
document.querySelector('#go').onclick=async function(){
 this.disabled=true;
 const result={phase:'initialization',auth:false,provider:false,code:null};let auth,authSdk;
 try{
  void progress('clicked');
  output.textContent='Se verifică atestarea reCAPTCHA Enterprise…';
  const services=await by(15000,import('/frontend/login/firebase-config.js'),'appCheck/qa-init-timeout');auth=services.auth;
  if(services.app.options.projectId!==target.project||services.app.options.appId!==target.appId||!services.appCheck){
    result.code='wrong-browser-app';return;}
  await by(12000,auth.authStateReady(),'auth/qa-session-timeout');
  if(auth.currentUser){result.code='existing-session-do-not-modify';return;}
  result.phase='app-check';
  await progress('provider-started');
  const {getToken}=await by(12000,import(sdk('app-check')),'appCheck/qa-sdk-timeout');
  const attestation=await by(15000,getToken(services.appCheck,false),'appCheck/qa-attestation-timeout');
  result.provider=typeof attestation.token==='string'&&attestation.token.length>0;
  if(!result.provider)return;
  await progress('provider-ready');
  output.textContent='Atestare validă. Se pregătește accesul temporar P1…';
  result.phase='activate-p1';
  const r=await baseFetch(path+'/access',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(20000)});
  if(!r.ok){result.code='p1-access-not-ready';return;}
  const credential=await r.json();
  result.phase='auth';
  authSdk=await import(sdk('auth'));
  await authSdk.setPersistence(auth,authSdk.inMemoryPersistence);
  const {user}=await authSdk.signInWithEmailAndPassword(auth,credential.email,credential.password);
  result.auth=user.uid===target.p1&&user.emailVerified;
  if(!result.auth)return;
  await progress('synthetic-authenticated');
  output.textContent='Se trimite un singur apel de recuperare…';
  result.phase='callable';
  const {httpsCallable,getFunctions}=await import(sdk('functions'));
  await httpsCallable(getFunctions(services.app,target.region),target.name,{timeout:12000})({});
  result.phase='done';
 }catch(e){result.code=publicError(e);}
 finally{
  if(authSdk&&result.auth)await by(5000,authSdk.signOut(auth),'auth/qa-signout-timeout').catch(()=>{});
  const saved=await report(result).then(r=>r.ok).catch(()=>false);
  output.textContent=!saved?'Nu am putut salva diagnosticul local. Nu repeta apăsarea.':result.phase==='done'?'Apel confirmat. Runnerul închide acum accesul P1.':
   'Verificare oprită la: '+result.phase+(result.code?' · '+result.code:'')+'. Nu repeta apăsarea.';
 }
};
</script>`;

export function manualAppCheckServer(structural,{openP1,stopped}){
 const server=express(),path='/__appcheck-manual/'+randomBytes(24).toString('hex');
 let finish,accessed=false,activation=null;
 const stages=new Set(['script-loaded','clicked','provider-started','provider-ready','synthetic-authenticated']);
 const activity=[];
 const mark=stage=>{if(!activity.some(e=>e.stage===stage))activity.push({stage,time:new Date().toISOString()});};
 const result=new Promise(resolve=>{finish=resolve;});
 server.disable('x-powered-by');
 server.use((req,res,next)=>{
  if(req.get('host')!==new URL(T.origin).host||stopped())return res.sendStatus(403);
  res.set('Cache-Control','no-store');res.set('Referrer-Policy','strict-origin');
  if(req.method==='POST'&&(req.get('origin')!==T.origin||req.get('sec-fetch-site')!=='same-origin'))return res.sendStatus(403);
  next();
 });
 server.get(path,(_req,res)=>{mark('page-requested');res.type('html').send(manualAppCheckPage(path));});
 server.post(path+'/progress',express.json({limit:'300b'}),(req,res)=>{
  if(!stages.has(req.body?.stage))return res.sendStatus(400);
  mark(req.body.stage);res.sendStatus(204);
 });
 server.post(path+'/access',express.json({limit:'300b'}),async(_req,res)=>{
  if(!activity.some(e=>e.stage==='provider-ready'))return res.sendStatus(412);
  if(accessed)return res.sendStatus(409);
  accessed=true;
  mark('access-requested');
  activation=openP1();
  try{res.json(await activation);}catch{res.sendStatus(503);}
 });
 server.post(path+'/result',express.json({limit:'2kb'}),(req,res)=>{
  mark('result-received');
  const {body}=req;
  const phase=['initialization','app-check','activate-p1','auth','callable','done'].includes(body?.phase)?body.phase:'unknown';
  const code=/^(?:[a-z-]+\/)?[a-z0-9-]{1,80}$/i.test(body?.code??'')?body.code:null;
  const statuses=(Array.isArray(body?.exchanges)?body.exchanges:[]).filter(s=>Number.isInteger(s)&&s>=100&&s<=599).slice(0,10);
  const evidence={phase,code,provider:body?.provider===true,auth:body?.auth===true,exchangeStatuses:statuses,
   request:{posts:body?.seen?.posts===1?1:0,status:Number.isInteger(body?.seen?.status)?body.seen.status:null,
    headers:{Authorization:body?.seen?.authorization===true,'X-Firebase-AppCheck':body?.seen?.appCheck===true}}};
  res.status(200).json({receipt:true});finish(evidence);
 });
 server.use(structural);
 return {server,entry:T.origin+path,result,waitForActivation:()=>activation?.catch(()=>{}),activity:()=>structuredClone(activity)};
}
