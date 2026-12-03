import {createRequire} from 'node:module';
import {createHash,randomBytes} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {once} from 'node:events';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createStructuralCloudServer} from './structural-cloud-serve.mjs';
import {getToken as getCliToken} from './structural-cloud-ops.mjs';
import {attachRecoveryRecorder,initStage,RECOVERY_TARGET as T} from './verified-observations-recovery-401-probe.mjs';
import {allowQaEnterpriseAppCheckExchange} from './verified-observations-appcheck-route.mjs';
import {manualAppCheckServer} from './verified-observations-appcheck-manual.mjs';

const root=fileURLToPath(new URL('../../../../',import.meta.url));
const dest=join(root,'output/private-evaluation/verified-observations-appcheck-diagnostic-1');
const expectedRules='78cc2d9684852bfd6e7b6bdc6fd99df14e8657eb97baa638b1b94fc0224aece5';
const trial='analysis-v1-verified-observations-firebase-qa-1';
const p2='qa-observation-p2-7c92';
const email='qa.observation.p1@vibelink-structural-qa.example';
const grantPaths=['v2','e2ee'].map(name=>`conversation_${name}_pilots/${T.p1}`);
const need=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{code});};
const errorCode=e=>typeof e?.code==='string'&&/^[a-z0-9/_-]{1,96}$/i.test(e.code)?e.code:e?.name==='TimeoutError'?'timeout':'unclassified';
const allowed=new Set(['www.gstatic.com','fonts.gstatic.com','fonts.googleapis.com','www.google.com','www.recaptcha.net',
 'identitytoolkit.googleapis.com','securetoken.googleapis.com','firebaseappcheck.googleapis.com','firestore.googleapis.com',
 'firebaseinstallations.googleapis.com','recaptchaenterprise.googleapis.com',`${T.project}.firebaseapp.com`,new URL(T.url).hostname]);
const req=createRequire(new URL('../../../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=req('firebase-admin/app');
const {getAuth}=req('firebase-admin/auth');
const waitFor=(p,ms)=>{let timer;return Promise.race([p,new Promise((_,reject)=>{
 timer=setTimeout(()=>reject(Object.assign(Error('timeout'),{code:'timeout'})),ms);
 })]).finally(()=>clearTimeout(timer));};

async function adminSession(){
 need(!process.env.FIRESTORE_EMULATOR_HOST&&!process.env.FIREBASE_AUTH_EMULATOR_HOST,'unexpected-emulator');
 const readToken=await getCliToken();
 const app=initializeApp({projectId:T.project,credential:{getAccessToken:async()=>({access_token:await readToken(),expires_in:300})}},'qa-appcheck-p1-only');
 const auth=getAuth(app);
 async function request(url,body){
  const r=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+await readToken(),'Content-Type':'application/json'},
   ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000),redirect:'error'});
  need(r.ok,'admin-http-'+r.status);return r.json();
 }
 const ref=`projects/${T.project}/databases/(default)/documents`;
 const fs='https://firestore.googleapis.com/v1/'+ref;
 const get=path=>request(`${fs}/${path}`);
 async function patch(patches){
  need(patches.length<=2&&patches.every(p=>grantPaths.includes(p.path)&&p.previous?.updateTime&&
   Object.keys(p.fields).every(k=>['enabled','expiresAtMs'].includes(k))),'write-outside-approved-p1-grants');
  if(!patches.length)return;
  await request(fs+':commit',{writes:patches.map(({path,previous,fields})=>({
   currentDocument:{updateTime:previous.updateTime},update:{name:`${ref}/${path}`,fields},updateMask:{fieldPaths:Object.keys(fields)},
  }))});
 }
 return {app,auth,request,get,patch};
}
const stat=d=>({uid:d.fields?.uid?.stringValue,trial:d.fields?.trialId?.stringValue,
 enabled:d.fields?.enabled?.booleanValue,expiry:Number(d.fields?.expiresAtMs?.integerValue)});
const proveClosed=doc=>doc.fields.enabled?.booleanValue===false;

async function cloudPreflight(ad,needAccess){
 const b='https://firebaserules.googleapis.com/v1/projects/'+T.project;
 const rel=await ad.request(b+'/releases/cloud.firestore');
 need(new RegExp(`^projects/${T.project}/rulesets/[a-zA-Z0-9-]+$`).test(rel.rulesetName),'unexpected-ruleset');
 const active=await ad.request(b+'/rulesets/'+rel.rulesetName.split('/').at(-1));
 need(active.source?.files?.length===1&&createHash('sha256').update(active.source.files[0].content).digest('hex')===expectedRules,'rules-drift');
 const [firebase,registration,fn]=await Promise.all([
  ad.request(`https://firebase.googleapis.com/v1beta1/projects/${T.project}/webApps/${T.appId}/config`),
  ad.request(`https://firebaseappcheck.googleapis.com/v1/projects/825874147388/apps/${T.appId}/recaptchaEnterpriseConfig`),
  ad.request(`https://cloudfunctions.googleapis.com/v2/projects/${T.project}/locations/${T.region}/functions/${T.name}?fields=name,state,url`),
 ]);
 need(firebase.appId===T.appId&&firebase.projectId===T.project&&fn.url===T.url&&fn.state==='ACTIVE','target-mismatch');
 need(typeof registration.siteKey==='string'&&registration.siteKey.length>0,'qa-appcheck-not-configured');
 let prior=null;
 if(needAccess){
  const [u1,u2,control,...grants]=await Promise.all([ad.auth.getUser(T.p1),ad.auth.getUser(p2),
   ad.get('conversation_verified_observations_qa/'+trial),...grantPaths.map(ad.get)]);
  need(u1.email===email&&u1.emailVerified&&u1.disabled&&u2.disabled&&proveClosed(control),'unexpected-active-account-or-trial');
  need(grants.every(g=>{const s=stat(g);return s.uid===T.p1&&s.trial===trial&&s.enabled===false&&Number.isSafeInteger(s.expiry);}), 'unexpected-p1-grants');
  prior=grants;
 }
 return {firebase,siteKey:registration.siteKey,prior};
}

let stopping=false;
const traceError=x=>String(x??'').match(/^net::ERR_[A-Z0-9_]+$/)?.[0]??null;
function refusalReason(body){
 const code=body?.error?.details?.find(d=>typeof d.reason==='string')?.reason;
 if(/^[A-Z0-9_]{2,75}$/.test(code??''))return code;
 const message=String(body?.error?.message??'');
 if(/referr|domain/i.test(message))return 'referrer-or-domain';
 if(/attestation/i.test(message))return 'attestation-rejected';
 if(/api key/i.test(message))return 'api-key-rejected';
 if(/not.*enabl|has not been used/i.test(message))return 'service-not-enabled';
 return null;
}

async function browserCase(browser,scenario,{password,entry}){
 const context=await browser.newContext({locale:'ro-RO',serviceWorkers:'block'});
 const facts={scenario,blockedProvider:[],providerExchange:[],browserIssues:[]};
 try {
  await context.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin===T.origin||u.protocol==='https:'&&allowed.has(u.hostname)||
      allowQaEnterpriseAppCheckExchange(u,route.request().method()))return route.continue();
   if(/google|recaptcha|firebase/.test(u.hostname)&&u.hostname.length<95)facts.blockedProvider.push(u.hostname);
   return route.abort();
  });
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const rec=await attachRecoveryRecorder(page);
  const pending=[];
  page.on('response',res=>{
   if(initStage(res.url())!=='app-check-exchange'||res.request().method()!=='POST')return;
   const entry={http:res.status(),reason:null};facts.providerExchange.push(entry);
   if(!res.ok())pending.push(res.json().then(body=>{entry.reason=refusalReason(body);}).catch(()=>{}));
  });
  page.on('requestfailed',request=>{
   if(initStage(request.url()))facts.browserIssues.push({step:initStage(request.url()),code:traceError(request.failure()?.errorText)});
  });
  try {
   await page.goto(entry,{waitUntil:'domcontentloaded',timeout:12000});
   if(password){
    const state=await waitFor(page.evaluate(async ({target,email,password})=>{
     try {
      const {app,auth}=await import('/frontend/login/firebase-config.js');
      if(app.options.projectId!==target.project||app.options.appId!==target.appId)return {ok:false,code:'wrong-browser-app'};
      const {signInWithEmailAndPassword}=await import('https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js');
      const {user}=await signInWithEmailAndPassword(auth,email,password);
      return {ok:user.uid===target.p1&&user.emailVerified};
     }catch(e){return {ok:false,code:String(e?.code??'').match(/^auth\/[a-z0-9-]+$/)?.[0]??'sign-in-unknown'};}
    },{target:T,email,password}),18000);
    facts.signIn=state;need(state.ok,state.code??'synthetic-sign-in-failed');
    await page.reload({waitUntil:'domcontentloaded',timeout:12000});
    rec.arm();
   }
   facts.browser=await waitFor(page.evaluate(async ({target,scenario})=>{
    const diagnostic={initialization:null,token:null,callable:null,auth:null};
    const code=e=>String(e?.code??'').match(/^(?:functions|appCheck|app-check|auth|installations)\/[a-z0-9-]+$/i)?.[0]??'unclassified';
    let services;
    try{
     services=await import('/frontend/login/firebase-config.js');
     const {app,appCheck}=services;
     if(app.options.projectId!==target.project||app.options.appId!==target.appId||!appCheck)
      return {...diagnostic,initialization:{ok:false,code:'wrong-browser-app-or-missing-appcheck-instance'}};
     diagnostic.initialization={ok:true,sameApp:appCheck.app===app};
    }catch(e){return {...diagnostic,initialization:{ok:false,code:code(e)}};}
    const {app,auth,appCheck}=services;
    async function getAttestation(){
     let timer;
     try {
      const {getToken}=await import('https://www.gstatic.com/firebasejs/10.11.1/firebase-app-check.js');
      const result=await Promise.race([getToken(appCheck,false),new Promise((_,reject)=>{
       timer=setTimeout(()=>reject({code:'appCheck/diagnostic-timeout'}),12000);
      })]);
      return {ready:typeof result.token==='string'&&result.token.length>0};
     }catch(e){return {ready:false,code:code(e)};}finally{clearTimeout(timer);}
    }
    if(scenario==='provider-only'){diagnostic.token=await getAttestation();return diagnostic;}
    await auth.authStateReady();
    diagnostic.auth={ready:auth.currentUser?.uid===target.p1&&auth.currentUser?.emailVerified===true};
    if(!diagnostic.auth.ready)return diagnostic;
    try{
     const {getFunctions,httpsCallable}=await import('https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js');
     await httpsCallable(getFunctions(app,target.region),target.name,{timeout:12000})({});
     diagnostic.callable={ok:true};
    }catch(e){diagnostic.callable={ok:false,code:code(e)};}
    diagnostic.token=await getAttestation();
    return diagnostic;
   },{target:T,scenario}),42000);
  }catch(e){facts.failure=errorCode(e);}
  await Promise.allSettled(pending);
  facts.network=await rec.stop().catch(()=>null);
  facts.blockedProvider=[...new Set(facts.blockedProvider)];
  return facts;
 }finally{await context.close();}
}

async function revoke(ad,receipt){
 need(receipt.p1===T.p1&&receipt.project===T.project&&Number.isSafeInteger(receipt.expiresAtMs)&&
  receipt.original?.length===2&&receipt.original.every((x,i)=>x.path===grantPaths[i]&&x.enabled===false&&Number.isSafeInteger(x.expiry)),
 'unsafe-revocation-receipt');
 const results=await Promise.allSettled([(async()=>{
  const grants=await Promise.all(grantPaths.map(ad.get));
  const wanted=[];
  for(const [i,doc] of grants.entries()){
   const live=stat(doc),previous=receipt.original[i];
   need(live.uid===T.p1&&live.trial===trial,'unexpected-grant-owner-during-revoke');
   if(live.enabled===false&&live.expiry===previous.expiry)continue;
   need(live.expiry===receipt.expiresAtMs,'grant-changed-outside-diagnostic');
   wanted.push({path:previous.path,previous:doc,fields:{enabled:{booleanValue:false},expiresAtMs:{integerValue:String(previous.expiry)}}});
  }
  await ad.patch(wanted);
  const check=await Promise.all(grantPaths.map(ad.get));
  return check.every((d,i)=>stat(d).enabled===false&&stat(d).expiry===receipt.original[i].expiry);
 })(),(async()=>{
  const u=await ad.auth.getUser(T.p1);need(u.email===email,'unexpected-p1-identity');
  if(!u.disabled)await ad.auth.updateUser(T.p1,{disabled:true});
  const t=Math.floor(Date.now()/1000)*1000;
  await ad.auth.revokeRefreshTokens(T.p1);
  const v=await ad.auth.getUser(T.p1);
  return v.disabled&&Date.parse(v.tokensValidAfterTime)>=t-5000;
 })()]);
 const p2StillDisabled=await ad.auth.getUser(p2).then(u=>u.disabled).catch(()=>false);
 return {p1GrantsRestored:results[0].status==='fulfilled'&&results[0].value,
  p1DisabledAndSessionsRevoked:results[1].status==='fulfilled'&&results[1].value,p2StillDisabled,
  confirmed:results.every(r=>r.status==='fulfilled'&&r.value)&&p2StillDisabled};
}

async function main(){
 const [mode,playwright,tag]=process.argv.slice(2);
 need(['--provider-only','--verify','--manual','--close'].includes(mode)&&/^[a-z0-9-]{1,32}$/.test(tag??''),'invalid-mode-or-receipt-tag');
 await mkdir(dest,{recursive:true});
 const path=join(dest,tag+'-activation.json');
 let ad,browser,listener,receipt,deadline,manual;
 const report={project:T.project,target:T.name,mode,tag,providerOnly:mode==='--provider-only',modelCalls:0,revocation:null};
 let stopManual;
 const interrupted=new Promise(resolve=>{stopManual=resolve;});
 const stop=()=>{stopping=true;stopManual(null);if(browser)void browser.close().catch(()=>{});};
 process.on('SIGINT',stop);process.on('SIGTERM',stop);
 try {
  ad=await adminSession();
  if(mode==='--close'){receipt=JSON.parse(await readFile(path,'utf8'));return;}
  const access=mode!=='--provider-only';
  const ready=await cloudPreflight(ad,access);
  if(mode!=='--manual'){
   const {chromium}=createRequire(import.meta.url)(resolve(playwright));
   browser=await chromium.launch({channel:'chrome',headless:true});
  }
  const start=Date.now(),expiresAtMs=start+300000;
  const cfg={schemaVersion:1,mode:'isolated-firebase-verified-observations-qa',trialId:trial,startsAtMs:start,expiresAtMs,
   firebase:ready.firebase,appCheckProvider:'recaptcha-enterprise',appCheckSiteKey:ready.siteKey,
   accounts:[{role:'P1',uid:T.p1},{role:'P2',uid:p2}]};
  const {server}=createStructuralCloudServer(cfg);
  async function openP1(){
   need(!receipt&&!stopping&&Date.now()<expiresAtMs,'access-already-opened-or-expired');
   const password=randomBytes(24).toString('base64url');
   const seal={project:T.project,p1:T.p1,expiresAtMs,original:ready.prior.map((doc,i)=>({path:grantPaths[i],enabled:false,expiry:stat(doc).expiry}))};
   await writeFile(path,JSON.stringify(seal,null,2)+'\n',{flag:'wx'});receipt=seal;
   deadline=setTimeout(stop,Math.max(0,expiresAtMs-Date.now()));
   await ad.patch(ready.prior.map((previous,i)=>({path:grantPaths[i],previous,fields:{enabled:{booleanValue:true},expiresAtMs:{integerValue:String(expiresAtMs)}}})));
   need(!stopping,'interrupted-before-auth');await ad.auth.updateUser(T.p1,{disabled:false,password});
   return {email,password};
  }
  server.get('/__appcheck-diagnostic',(req,res)=>res.type('html').send('<!doctype html><title>VibeLink QA – App Check</title>'));
  if(mode==='--manual')manual=manualAppCheckServer(server,{openP1,stopped:()=>stopping});
  listener=(manual?.server??server).listen(5542,'127.0.0.1');await once(listener,'listening');
  need(!stopping,'interrupted-before-access');
  report.startedAt=new Date().toISOString();
  if(manual){
   console.log(JSON.stringify({entry:manual.entry,accessOpen:false,waitMs:135000}));
   report.browser=await waitFor(Promise.race([manual.result,interrupted]),135000);
   need(report.browser,'manual-test-interrupted');
   report.passed=report.browser.phase==='done'&&report.browser.request?.posts===1&&report.browser.request?.status===200&&
    report.browser.request.headers.Authorization&&report.browser.request.headers['X-Firebase-AppCheck'];
   if(!report.passed)process.exitCode=1;
  }else{
   const p1=access?await openP1():null;
   report.browser=await browserCase(browser,mode.slice(2),{password:p1?.password??null,entry:T.origin+'/__appcheck-diagnostic'});
  }
  if(mode==='--verify'){
   const sent=report.browser.network?.requests??[];
   report.passed=report.browser.browser?.callable?.ok===true&&sent.length===1&&sent[0].status===200&&
    sent[0].headers?.Authorization===true&&sent[0].headers?.['X-Firebase-AppCheck']===true;
   if(!report.passed)process.exitCode=1;
  }
 }catch(e){report.failure=errorCode(e);process.exitCode=1;}
 finally{
  stopping=true;
  await manual?.waitForActivation();
  if(manual)report.manualActivity=manual.activity();
  clearTimeout(deadline);
  if(receipt&&ad){try{report.revocation=await revoke(ad,receipt);if(!report.revocation.confirmed)process.exitCode=1;}
   catch(e){report.revocation={confirmed:false,code:errorCode(e)};process.exitCode=1;}}
  await browser?.close().catch(()=>{});listener?.close();if(ad)await deleteApp(ad.app);
  report.finishedAt=new Date().toISOString();
  await writeFile(join(dest,tag+(mode==='--close'?'-close':'')+'-result.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify(report));
 }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
