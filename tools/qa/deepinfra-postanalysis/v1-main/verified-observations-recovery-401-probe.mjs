// Browser diagnostics only. This module never creates a user, grants access,
// launches a browser, changes App Check, or runs when imported. Use only in a
// dedicated approved P1 session, with no Home/Analytics boot or other probe.
export const RECOVERY_TARGET=Object.freeze({
 origin:'http://127.0.0.1:5542',project:'vibelink-structural-qa-7c92',
 appId:'1:825874147388:web:8e188b7cae94b7fbf27b39',
 p1:'qa-observation-p1-7c92',region:'us-central1',name:'getConversationE2eeRecoveryStatePilot',
 url:'https://us-central1-vibelink-structural-qa-7c92.cloudfunctions.net/getConversationE2eeRecoveryStatePilot',
});

export function headerPresence(headers){
 const names=new Set(Object.keys(headers??{}).map(name=>name.toLowerCase()));
 return {Authorization:names.has('authorization'),'X-Firebase-AppCheck':names.has('x-firebase-appcheck')};
}
export function safeInitCode(message){
 const code=String(message??'').match(/\b(?:auth|functions|app-check|appCheck|installations)\/[a-z0-9-]+\b/i)?.[0];
 return code??null;
}
export function initStage(url){
 try{
  const {hostname,pathname}=new URL(url);
  if(hostname==='identitytoolkit.googleapis.com'&&pathname.includes('signInWithPassword'))return 'auth-sign-in';
  if(hostname==='securetoken.googleapis.com')return 'auth-refresh';
  if(['firebaseappcheck.googleapis.com','content-firebaseappcheck.googleapis.com'].includes(hostname)&&
    pathname.endsWith(':exchangeRecaptchaEnterpriseToken'))return 'app-check-exchange';
  if(hostname==='firebaseinstallations.googleapis.com')return 'firebase-installation';
  if(pathname.includes('/recaptcha/')&&['www.google.com','www.gstatic.com','www.recaptcha.net'].includes(hostname))return 'recaptcha';
 }catch{/* Do not retain arbitrary URL text. */}
 return null;
}

// Attach before loading Firebase in the dedicated page. allHeaders() values
// remain in memory just long enough to derive the two booleans. No HAR, no
// tracing/video, no response bodies, no URLs with query strings, no claims.
export async function attachRecoveryRecorder(page){
 const {url}=RECOVERY_TARGET;
 const recoveryHost=new URL(url).hostname;
 const endpointGlob=/^https:\/\/(?:[^/]+\.cloudfunctions\.net|[^/]+\.run\.app)\//u;
 const record={requests:[],init:[],duplicateBlocked:0,otherCallableBlocked:0};
 let armed=false,dispatches=0;
 const isTarget=req=>req.url()===url&&req.method()==='POST';
 const start=()=>new Date().toISOString();
 const onRequest=req=>{
  const step=initStage(req.url());
  if(step)record.init.push({step,event:'started',time:start()});
 };
 const onResponse=res=>{
  const req=res.request();
  const step=initStage(req.url());
  if(step)record.init.push({step,event:'response',status:res.status(),time:start()});
  if(isTarget(req)&&record.requests[0])record.requests[0].status=res.status();
 };
 const onFailed=req=>{
  const step=initStage(req.url());
  if(step)record.init.push({step,event:'requestfailed',error:String(req.failure()?.errorText??'').match(/^net::ERR_[A-Z0-9_]+$/)?.[0]??null,time:start()});
 };
 const sdkError=message=>{const code=safeInitCode(message);if(code)record.init.push({step:'sdk',event:'error',code,time:start()});};
 const onPageError=error=>sdkError(error?.message);
 const onConsole=message=>{if(['error','warning'].includes(message.type()))sdkError(message.text());};
 const guard=async route=>{
  const req=route.request();
  if(req.url()===url&&req.method()==='OPTIONS')return route.continue();
  if(!isTarget(req)||!armed){record.otherCallableBlocked++;return route.abort();}
  if(dispatches){record.duplicateBlocked++;return route.abort();}
  dispatches++;
  const row={time:start(),host:recoveryHost,method:'POST',headers:null,status:null};
  record.requests.push(row);
  try{row.headers=headerPresence(await req.allHeaders());}catch{row.headers=null;}
  return route.continue(); // Do not add or change headers.
 };
 page.on('request',onRequest);page.on('response',onResponse);page.on('requestfailed',onFailed);
 page.on('pageerror',onPageError);page.on('console',onConsole);
 await page.route(endpointGlob,guard);
 return {arm(){if(armed)throw Error('diagnostic-already-armed');armed=true;},
  async stop(){
   armed=false;
   page.off('request',onRequest);page.off('response',onResponse);page.off('requestfailed',onFailed);
   page.off('pageerror',onPageError);page.off('console',onConsole);await page.unroute(endpointGlob,guard);
   return structuredClone(record);
  }};
}

// On the minimal diagnostic page, normal sign-in is already complete and
// Firebase must have been configured via the identical QA origin and Web app.
// No App Check prewarming: it could mask the original cold-start failure.
export function makeSingleRecoveryCheck(page,recorder){
 let used=false;
 return async()=>{
  if(used)throw Error('diagnostic-already-attempted');used=true;
  if(new URL(page.url()).origin!==RECOVERY_TARGET.origin)throw Error('wrong-diagnostic-origin');
  recorder.arm();
  return page.evaluate(async target=>{
   const safe=err=>String(err?.code??'').match(/^(?:auth|functions|app-check|appCheck|installations)\/[a-z0-9-]+$/i)?.[0]??'code-not-available';
   const {app,auth}=await import('/frontend/login/firebase-config.js');
   await auth.authStateReady();
   const result={configuration:{origin:location.origin,project:app.options.projectId,appId:app.options.appId,
     authDomain:app.options.authDomain,url:target.url},auth:{signedInAsP1:auth.currentUser?.uid===target.p1,
     emailVerified:auth.currentUser?.emailVerified===true},callable:null,authAfter:null};
   if(app.options.projectId!==target.project||app.options.appId!==target.appId||
     app.options.authDomain!==target.project+'.firebaseapp.com'||!result.auth.signedInAsP1||!result.auth.emailVerified)
    return {...result,blocked:'app-or-synthetic-user-mismatch'};
   const {getFunctions,httpsCallable}=await import('https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js');
   try{await httpsCallable(getFunctions(app,target.region),target.name,{timeout:10000})({});result.callable={ok:true};}
   catch(error){result.callable={ok:false,code:safe(error)};}
   // Inspect only claim matches after the measurement, not the token itself.
   try{const {claims}=await auth.currentUser.getIdTokenResult();result.authAfter={projectMatches:claims.aud===target.project,
     issuerMatches:claims.iss==='https://securetoken.google.com/'+target.project,subjectMatchesP1:claims.sub===target.p1};}
   catch(error){result.authAfter={code:safe(error)};}
   return result;
  },RECOVERY_TARGET);
 };
}
