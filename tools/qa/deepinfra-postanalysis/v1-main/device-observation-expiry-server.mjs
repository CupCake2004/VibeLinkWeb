import express from 'express';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {PROJECT,APP_ID,ORIGIN,accounts} from './device-observation-live-scenario.mjs';
import {RESUME_URL} from './device-observation-expiry-cloud.mjs';

export function openExpiryPage({ready,authorize,stopped}){
 const server=express(),path='/__device-observation-expiry/'+randomBytes(24).toString('hex');
 const cfg={path,project:PROJECT,appId:APP_ID,uid:accounts[0].uid,roomId:ready.target.id,
  url:RESUME_URL,firebase:ready.firebase,siteKey:ready.siteKey};
 const script=path+'/browser.mjs',file=fileURLToPath(new URL('./device-observation-expiry-browser.mjs',import.meta.url));
 const trustedHosts=['https://www.gstatic.com','https://www.google.com','https://www.recaptcha.net','https://recaptchaenterprise.googleapis.com'];
 const connect=[RESUME_URL,...trustedHosts,'https://identitytoolkit.googleapis.com','https://securetoken.googleapis.com',
  'https://firebaseappcheck.googleapis.com','https://content-firebaseappcheck.googleapis.com','https://firebaseinstallations.googleapis.com'];
 let pending=null,finished=false,finish;
 const result=new Promise(r=>{finish=r;});
 const abort=()=>{finished=true;finish(null);};
 server.disable('x-powered-by');
 server.use((req,res,next)=>{
  if(req.get('host')!==new URL(ORIGIN).host||stopped()||finished)return res.sendStatus(403);
  if(req.method==='POST'&&(req.get('origin')!==ORIGIN||req.get('sec-fetch-site')!=='same-origin'))return res.sendStatus(403);
  res.set('Cache-Control','no-store');res.set('Referrer-Policy','strict-origin');res.set('X-Content-Type-Options','nosniff');
  res.set('Content-Security-Policy',`connect-src 'self' ${connect.join(' ')}; script-src 'self' ${trustedHosts.join(' ')};
   frame-src ${trustedHosts.join(' ')}; object-src 'none'; form-action 'self'; frame-ancestors 'none'`.replace(/\s+/g,' '));
  next();
 });
 server.get(path,(_req,res)=>res.type('html').send(`<!doctype html><html lang="ro"><meta charset="utf-8">
 <title>VibeLink QA · Camera expirată</title><main>
 <h1>Închidere cameră QA expirată · P1</h1>
 <p>Un singur apel de finalizare. Nu deschide o conversație și nu pornește Analiza.</p>
 <button id="close-expired" type="button">Închide camera QA expirată</button>
 <p id="expiry-status" role="status">Folosește profilul Chrome QA. Apasă o singură dată.</p>
 </main><script id="expiry-config" type="application/json">${JSON.stringify(cfg).replace(/</g,'\\u003c')}</script>
 <script type="module" src="${script}"></script></html>`));
 server.get(script,(_req,res)=>res.type('text/javascript').sendFile(file));
 server.post(path+'/access',express.json({limit:'256b'}),async(req,res)=>{
  if(pending||req.body?.attested!==true)return res.sendStatus(409);
  pending=Promise.resolve().then(()=>authorize(randomBytes(24).toString('base64url')));
  try{res.json(await pending);}catch{res.sendStatus(503);}
 });
 server.post(path+'/result',express.json({limit:'1kb'}),(req,res)=>{
  const row=req.body??{};
  const stage=['app-check','access','auth','resume','done'].includes(row.stage)?row.stage:'unknown';
  const code=/^(auth|appcheck|functions|installations)\/[a-z0-9-]{1,66}$/i.test(row.code??'')?row.code:
   row.code==='expiry-browser-failed'?row.code:null;
  const proof={stage,code,authorized:row.authorized===true,attested:row.attested===true,posts:pending&&row.posts===1?1:0,
   http:Number.isInteger(row.http)&&row.http>=100&&row.http<=599?row.http:null,
   authHeader:row.authHeader===true,appCheckHeader:row.appCheckHeader===true,ended:row.ended===true};
  res.sendStatus(204);finished=true;finish(proof);
 });
 return {server,entry:ORIGIN+path,result,abort,waitForActivation:async()=>{await pending?.catch(()=>null);}};
}
