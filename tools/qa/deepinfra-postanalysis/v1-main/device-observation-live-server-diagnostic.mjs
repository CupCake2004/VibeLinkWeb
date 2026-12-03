import express from 'express';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createStructuralCloudServer} from './structural-cloud-serve.mjs';
import {PROJECT,ORIGIN,accounts,cloudOrigin,functions,markers,lines} from './device-observation-live-scenario.mjs';
const route='/__device-observation-live', host=new URL(ORIGIN).host;
const uuid=/^[0-9a-f-]{36}$/i, id=/^[A-Za-z0-9_-]{8,128}$/;
const file=url=>fileURLToPath(new URL(url,import.meta.url));
const rules=['postanalysis-adaptive/attributed-facts-qa.mjs','postanalysis-adaptive/evidence.mjs','postanalysis-direct/profile.mjs'];
import {safeDeviceAudit,safeDeviceResult} from './device-observation-live-server.mjs';
const auditKeys=['fetch','xhr','beacon','socket','relay','relay200','ack200','recovery200','authAndAppCheck','blocked'];
const blockCategories=['plaintextMarker','forbiddenIntegration','unlistedCallable','invalidEnvelope',
 'invalidEnvelopeEncoding','plaintextInEnvelope'];
const categoryKeys=[...blockCategories,'cspConnectBlocked'];
const firestoreFailures=new Set(['permission-denied','unavailable','failed-precondition','deadline-exceeded',
 'room-metadata-not-ready','inbox-not-empty-or-unconfirmed','firestore-read-failed']);
const clientFailures=new Set(['configuration','app-check','browser-profile','access','auth','recovery','browser-step']);
const validCount=n=>Number.isSafeInteger(n)&&n>=0&&n<100_000;
export function safeDeviceDiagnostic(audit,categories){
 if(!audit||!auditKeys.every(k=>validCount(audit[k]))||!categories||
  Object.keys(categories).length!==categoryKeys.length||!categoryKeys.every(k=>validCount(categories[k]))||
  blockCategories.reduce((sum,k)=>sum+categories[k],0)!==audit.blocked)return null;
 return {blocked:audit.blocked,categories:Object.fromEntries(categoryKeys.map(k=>[k,categories[k]]))};
}
export function createDeviceObservationDiagnosticServer({config,enable,verifyRoom,now=Date.now,diagnosticGraceMs=2500}){
 const {server:staticServer,appUrl}=createStructuralCloudServer(config,now);
 const server=express();server.disable('x-powered-by');
 const consentPaths=Object.fromEntries(accounts.map(a=>[a.role,route+'/entry/'+randomBytes(24).toString('hex')]));
 const entries=Object.fromEntries(Object.entries(consentPaths).map(([role,path])=>[role,ORIGIN+path]));
 const allowedFiles=new Map([
  [route+'/audit.js',file('./device-observation-live-audit-diagnostic.js')],
  [route+'/browser.mjs',file('./device-observation-live-browser-diagnostic.mjs')],
  ...rules.map(p=>[route+'/rules/'+p,file('../../../../functions/'+p)]),
 ]);
 const profiles=new Set(), enabling={}, state={}, evidence={};
 let roomId=null,checkingRoom=null,done=false,settle,failure=null,graceTimer;
 const result=new Promise(r=>{settle=r;});
 const complete=()=>{done=true;settle(true);};
 const abort=()=>{clearTimeout(graceTimer);done=true;settle(false);};
 const both=step=>accounts.every(({role})=>Boolean(state[role]?.[step]));
 const stageFor=role=>{
  const s=state[role];
  return !s.ready?'preflight':!roomId?'room':!s.firestore?'firestore':!s.matched?'matched':!s.sealed?'sealed':!s.reload?'reload':'complete';
 };
 const pendingStage=()=>['preflight','room','firestore','matched','sealed','reload','complete']
  .find(step=>accounts.some(({role})=>stageFor(role)===step));
 const fail=(role,code)=>{
  if(!failure){
   failure={role,stage:stageFor(role),code};
   // Admit only diagnostics during this short window so the peer can report too.
   graceTimer=setTimeout(abort,diagnosticGraceMs);
  }
  return failure.code;
 };
 const refuse=(res,role,code)=>res.status(409).json({code:fail(role,code)});
 const configTag=`<script id="device-live-audit-config" type="application/json">${JSON.stringify({cloudOrigin,functions,markers,runKey:config.startsAtMs})}</script><script src="${route}/audit.js"></script>`;
 const guideTag=`<script type="module" src="${route}/browser.mjs"></script>`;
 const connect=[...functions.map(n=>cloudOrigin+'/'+n),'https://identitytoolkit.googleapis.com','https://securetoken.googleapis.com',
  'https://firestore.googleapis.com','https://firebaseappcheck.googleapis.com','https://content-firebaseappcheck.googleapis.com',
  'https://firebaseinstallations.googleapis.com','https://www.google.com/recaptcha/','https://recaptchaenterprise.googleapis.com','https://www.recaptcha.net/recaptcha/'];
 server.use((req,res,next)=>{
  if(req.get('host')!==host||done||now()>=config.expiresAtMs){res.sendStatus(403);return;}
  res.set('Cache-Control','no-store');res.set('Referrer-Policy','no-referrer');res.set('X-Content-Type-Options','nosniff');
  res.set('Content-Security-Policy',`connect-src 'self' ${connect.join(' ')}; form-action 'self'; object-src 'none'; frame-ancestors 'none'`);
  next();
 });
 for(const [url,path] of allowedFiles)server.get(url,(_req,res)=>res.type('text/javascript').sendFile(path));
 server.get('/frontend/app/app.html',async(req,res,next)=>{
  if(req.originalUrl!==appUrl)return next();
  if(!both('ready'))return res.status(412).send('Completează Auth și App Check în ambele file.');
  try{
   const html=await readFile(file('../../../../frontend/app/app.html'),'utf8');
   res.type('html').send(html.replace(/<head>/i,'<head>'+configTag).replace(/<\/body>/i,guideTag+'</body>'));
  }catch{res.sendStatus(500);}
 });
 for(const {role,uid} of accounts){
  const path=consentPaths[role];state[role]={};evidence[role]={};
  server.get(path,(_req,res)=>res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><title>VibeLink QA · ${role}</title>${configTag}</head>
   <body><main><h1>Proba E2EE reală · ${role}</h1><p>Folosește profilul de browser QA al acestui cont, nu un cont personal.</p>
   <button id="device-live-signin">Verifică Auth și App Check</button><p id="device-live-status" role="status"></p></main>
   <script id="device-live-trial" type="application/json">${JSON.stringify({path,role,uid,project:PROJECT,appUrl})}</script>${guideTag}</body></html>`));
  const post=(suffix,handle)=>server.post(path+'/'+suffix,express.json({limit:'4kb'}),async(req,res)=>{
   if(req.get('origin')!==ORIGIN||req.get('sec-fetch-site')!=='same-origin')return res.sendStatus(403);
   try{await handle(req.body??{},res);}catch(error){
    const code=['qa-one-room-only','qa-room-mismatch','device-qa-room-mismatch','device-qa-room-already-used'].includes(error?.code??error?.message)
     ?error.code??error.message:'qa-step-failed';
    refuse(res,role,code);
   }
  });
  post('access',async(p,res)=>{
   if(failure)return res.status(409).json({code:failure.code});
   if(p.appCheck!==true||!uuid.test(p.profile??'')||profiles.has(p.profile)||enabling[role])return refuse(res,role,'access-precondition-failed');
   profiles.add(p.profile);
   enabling[role]=enable(role,randomBytes(24).toString('base64url'));
   const creds=await enabling[role];state[role].authorized=true;res.json(creds);
  });
  server.get(path+'/state',(_req,res)=>{
   if(failure)return res.json({failure});
   if(!state[role].ready)return res.sendStatus(403);
   const s=state[role];
   res.json({ready:both('ready'),proposed:Boolean(s.room),roomId,firestoreReady:Boolean(s.firestore),lines:roomId&&both('firestore')?lines:null,
    matched:Boolean(s.matched),bothMatched:both('matched'),sealed:Boolean(s.sealed),bothSealed:both('sealed'),
    reloaded:Boolean(s.reload),done:false});
  });
  post('record',async(p,res)=>{
   const s=state[role], e=evidence[role];
   const d=safeDeviceDiagnostic(p.audit,p.categories);
   if(!d)return refuse(res,role,'invalid-audit-diagnostic');
   // Keep only cumulative numeric snapshots and never clear an observed block.
   const saved=e.diagnostics;
   if(!saved||categoryKeys.every(k=>d.categories[k]>=saved.categories[k]))e.diagnostics=d;
   if(p.step==='diagnostic'){
    if(d.blocked>0||e.diagnostics.blocked>0)fail(role,'network-audit-blocked');
    else if(clientFailures.has(p.clientFailure))fail(role,'client-'+p.clientFailure+'-failed');
    res.sendStatus(204);return;
   }
   if(failure)return res.status(409).json({code:failure.code});
   if(d.blocked>0||e.diagnostics.blocked>0)return refuse(res,role,'network-audit-blocked');
   if(!s.authorized)return res.sendStatus(403);
   if(p.step==='ready'){
    const audit=safeDeviceAudit(p.audit);
    if(!audit||s.ready)return refuse(res,role,'preflight-audit-unconfirmed');
    s.ready=true;e.preflight=audit;
   }else if(!both('ready'))return refuse(res,role,'peer-preflight-unconfirmed');
   else if(p.step==='room'){
    if(roomId||!id.test(p.roomId??'')||s.room&&s.room!==p.roomId)throw Error('qa-one-room-only');
    s.room=p.roomId;
    if(both('room')){
     if(state.P1.room!==state.P2.room)throw Error('qa-room-mismatch');
     checkingRoom??=verifyRoom(p.roomId,'active');
     if(await checkingRoom!==true)throw Error('qa-room-mismatch');
     if(!failure)roomId=p.roomId;
    }
   }else if(p.step==='firestore'){
    if(!roomId||s.firestore)return refuse(res,role,'firestore-step-out-of-order');
    if(p.roomReadable!==true||p.inboxReadable!==true){
     const code=firestoreFailures.has(p.code)?p.code:'firestore-read-unconfirmed';
     e.firestore={confirmed:false,code};
     return refuse(res,role,code);
    }
    s.firestore=true;e.firestore={confirmed:true,roomReadable:true,ownEmptyInboxReadable:true};
   }else if(p.step==='matched'){
    const audit=safeDeviceAudit(p.audit,{sent:true});
    if(!roomId||!both('firestore')||s.matched)return refuse(res,role,'matched-step-out-of-order');
    if(!audit)return refuse(res,role,'relay-or-ack-unconfirmed');
    if(p.messages!==2)return refuse(res,role,'local-message-count-not-two');
    s.matched=true;e.received={ownSend:1,peerMessageSeen:true,localMessagesBeforeEnd:2,audit};
   }else if(['sealed','reload'].includes(p.step)){
    const audit=safeDeviceAudit(p.audit,{sent:true}), local=safeDeviceResult(role,p.local), reload=p.step==='reload';
    if(!both('matched')||s[p.step]||reload&&(!both('sealed')||s.sealed===p.visit)||!uuid.test(p.visit??''))
     return refuse(res,role,'summary-step-out-of-order');
    if(!audit)return refuse(res,role,'relay-or-ack-unconfirmed');
    if(!local)return refuse(res,role,'local-summary-unconfirmed');
    s[p.step]=p.visit;e[p.step]={...local,audit};
   }else return res.sendStatus(400);
   res.sendStatus(204);
   if(both('reload'))complete();
  });
 }
 server.use(staticServer);
 return {server,entries,result,abort,evidence,roomId:()=>roomId,ready:()=>both('ready'),
  failure:()=>failure,pendingStage,
  waitAccess:()=>Promise.allSettled(Object.values(enabling))};
}
