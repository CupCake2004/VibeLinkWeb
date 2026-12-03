// Attended, one ordinary Firebase callable. No test App Check token or bypass.
const cfg=JSON.parse(document.querySelector('#expiry-config').textContent);
const button=document.querySelector('#close-expired'),status=document.querySelector('#expiry-status');
const sdk=name=>'https://www.gstatic.com/firebasejs/10.11.1/firebase-'+name+'.js';
const original=globalThis.fetch.bind(globalThis);
const allowedError=e=>/^(auth|appcheck|functions|installations)\/[a-z0-9-]{1,66}$/i.test(e?.code??'')?e.code:'expiry-browser-failed';
const send=async(action,body)=>{
 const r=await original(cfg.path+'/'+action,{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(body),signal:AbortSignal.timeout(22000)});
 if(!r.ok)throw Object.assign(Error('local-expiry-operation-failed'),{code:'functions/qa-local-'+r.status});
 return r.status===204?null:r.json();
};
button.onclick=async()=>{
 button.disabled=true;
 const e={stage:'app-check',authorized:false,attested:false,posts:0,http:null,authHeader:false,appCheckHeader:false,ended:false,code:null};
 let auth,signOut;
 try{
  const [{initializeApp},{initializeAppCheck,ReCaptchaEnterpriseProvider,getToken},a,f]=
   await Promise.all(['app','app-check','auth','functions'].map(name=>import(sdk(name))));
  const app=initializeApp(cfg.firebase,'vibelink-qa-expiry-only');
  const appCheck=initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider(cfg.siteKey),isTokenAutoRefreshEnabled:false});
  auth=a.initializeAuth(app,{persistence:a.inMemoryPersistence});signOut=a.signOut;
  if(auth.currentUser||app.options.projectId!==cfg.project||app.options.appId!==cfg.appId)throw Error('expiry-wrong-profile');
  e.attested=Boolean((await getToken(appCheck,false)).token);
  if(!e.attested)throw Error('expiry-attestation-missing');
  e.stage='access';
  status.textContent='App Check confirmat. Deschid accesul temporar doar pentru P1.';
  const {email,password}=await send('access',{attested:true});
  e.stage='auth';
  const {user}=await a.signInWithEmailAndPassword(auth,email,password);
  e.authorized=user.uid===cfg.uid&&user.emailVerified===true;
  if(!e.authorized)throw Error('expiry-wrong-account');
  e.stage='resume';
  globalThis.fetch=async(input,init)=>{
   const url=new URL(typeof input==='string'?input:input.url??input.href,location.href);
   if(url.href===cfg.url&&String(init?.method??input?.method??'GET').toUpperCase()==='POST'){
    if(e.posts!==0)throw Error('expiry-single-call-only');
    const h=new Headers(init?.headers??input?.headers);
    e.authHeader=h.has('Authorization');e.appCheckHeader=h.has('X-Firebase-AppCheck');
    if(!e.authHeader||!e.appCheckHeader)throw Error('expiry-required-headers-missing');
    e.posts++;
    const r=await original(input,init);e.http=r.status;return r;
   }
   if(url.hostname.endsWith('.cloudfunctions.net')||url.hostname.endsWith('.run.app'))throw Error('expiry-callable-out-of-scope');
   return original(input,init);
  };
  status.textContent='Trimit o singură cerere de încheiere a camerei expirate.';
  const {data}=await f.httpsCallable(f.getFunctions(app,'us-central1'),'resumeConversationV2',{timeout:12000})({});
  e.ended=data?.status==='ended'&&data.room?.status==='ended'&&data.room?.endReason==='expired'&&
   (data.roomId===cfg.roomId||data.room?.roomId===cfg.roomId);
  e.stage='done';
 }catch(error){e.code=allowedError(error);}
 finally{
  globalThis.fetch=original;
  if(auth?.currentUser&&signOut)void signOut(auth).catch(()=>{});
  const saved=await send('result',e).then(()=>true).catch(()=>false);
  status.textContent=!saved?'Raportul nu a ajuns. Nu apăsa din nou; verifică terminalul.':
   'Verificarea a ajuns la terminal. Așteaptă confirmarea încheierii și a revocării accesului.';
 }
};
