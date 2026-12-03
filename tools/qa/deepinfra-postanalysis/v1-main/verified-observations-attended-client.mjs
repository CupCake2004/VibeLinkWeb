import {DEMONSTRATED_CODES} from '/frontend/analysis/indicators/demonstrated-observations-v1.mjs';
import {clearObservationQaTrace,readCurrentObservationQaTrace} from '/frontend/analysis/indicators/verified-observations-trace.mjs';
import {structuralQaLedgerKey,loadStructuralQaConfig} from '/frontend/app/structural-cloud-qa.mjs';

const sdk=name=>`https://www.gstatic.com/firebasejs/10.11.1/firebase-${name}.js`;
const boot=document.getElementById('attended-config');
const key='qa-verified-observations-attended';
const profileKey=key+'-profile-id';
const service=()=>import('/frontend/login/firebase-config.js');
const errorCode=e=>String(e?.code??'').match(/^(?:appCheck|app-check|auth|functions|installations)\/[a-z0-9-]+$/i)?.[0]??null;
const need=(condition,code)=>{if(!condition)throw Object.assign(Error(code),{code});};
const callable=async (app,name,payload)=>{
 const {getFunctions,httpsCallable}=await import(sdk('functions'));
 return httpsCallable(getFunctions(app,'us-central1'),name,{timeout:12000})(payload);
};
const getState=async path=>{
 const response=await fetch(path+'/state',{cache:'no-store',signal:AbortSignal.timeout(7000)});
 if(!response.ok)throw Error('stare QA indisponibilă');
 return response.json();
};
const send=async (path,route,data)=>{
 const response=await fetch(path+'/'+route,{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(data),signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('etapa nu a putut fi înregistrată ('+response.status+')');
 return response.status===204?null:response.json();
};

if(boot){
 const cfg=JSON.parse(boot.textContent), status=document.querySelector('#attended-status');
 if(cfg.hold)void holdForReturn(cfg,status);
 else {
 document.querySelector('#attended-verify').onclick=async function(){
  this.disabled=true;
  const probe={auth:false,provider:false,posts:0,http:null,authorization:false,appCheck:false,phase:'init',code:null};
  const fetchOriginal=globalThis.fetch;
  try{
   need(JSON.parse(sessionStorage.getItem(key)??'null')?.path!==cfg.path,'profile-already-used-for-trial');
   const {app,auth,appCheck}=await service();
   need(app.options.projectId===cfg.target.project&&app.options.appId===cfg.target.appId&&appCheck,'wrong-browser-app');
   await auth.authStateReady();
   if(cfg.resumeProbe&&auth.currentUser?.uid===cfg.uid){
    const {signOut}=await import(sdk('auth'));await signOut(auth); // local Auth only, do not clear the vault or E2EE identity
   }
   need(!auth.currentUser,'existing-session-do-not-modify');
   const config=await loadStructuralQaConfig();
   need(config?.firebase.projectId===cfg.target.project&&Boolean(config.observationResumeQa)===Boolean(cfg.resumeProbe),'wrong-qa-window');
   const ledgerKey=structuralQaLedgerKey(config,cfg.uid);
   need(JSON.parse(localStorage.getItem(ledgerKey)??'[]').length===0,'profile-has-prior-room-ledger');
   if(cfg.resumeProbe){
    const prior=JSON.parse(localStorage.getItem(structuralQaLedgerKey({...config,observationResumeQa:false},cfg.uid))??'[]');
    need(Array.isArray(prior)&&prior.length===3&&new Set(prior).size===3&&prior.every(id=>typeof id==='string'&&/^[a-z0-9_-]{8,128}$/i.test(id)),
     'original-qa-browser-profile-required');
    if(cfg.invokerProof){
     need(Number.isSafeInteger(cfg.priorWindowStartsAtMs)&&cfg.priorWindowStartsAtMs<config.startsAtMs,'invalid-prior-qa-window');
     const recent=JSON.parse(localStorage.getItem(structuralQaLedgerKey({...config,startsAtMs:cfg.priorWindowStartsAtMs},cfg.uid))??'[]');
     need(Array.isArray(recent)&&recent.length===2&&[...prior,...recent].length===new Set([...prior,...recent]).size&&
      recent.every(id=>typeof id==='string'&&/^[a-z0-9_-]{8,128}$/i.test(id)),'original-resume-browser-profile-required');
     prior.push(...recent);
    }
    const {openLocalConversationStore}=await import('/frontend/crypto/local-conversation-store.mjs');
    const store=await openLocalConversationStore(cfg.uid);
    try{
     need((await Promise.all(prior.map(id=>store.countRoomMessageRecords(id)))).every(count=>count===0),'prior-local-transcript-still-present');
    }finally{store.close();}
   }
   probe.phase='provider';status.textContent='Se verifică atestarea reCAPTCHA Enterprise…';
   const {getToken}=await import(sdk('app-check'));
   let timer,appCheckToken;
   try{
    appCheckToken=(await Promise.race([getToken(appCheck,false),new Promise((_,reject)=>{
     timer=setTimeout(()=>reject(Object.assign(Error('attestation-timeout'),{code:'appCheck/qa-attestation-timeout'})),15000);
    })])).token;
    probe.provider=Boolean(appCheckToken);
   }finally{clearTimeout(timer);}
   need(probe.provider,'provider-no-token');
   probe.phase='access';
   const profile=await navigator.locks.request(profileKey,()=>{
    let id=localStorage.getItem(profileKey);
    if(!id){id=crypto.randomUUID();localStorage.setItem(profileKey,id);}
    return id;
   });
   const credentials=await send(cfg.path,'access',{provider:true,profile});
   probe.phase='auth';status.textContent='Se autentifică doar contul sintetic '+cfg.role+'…';
   const {signInWithEmailAndPassword,setPersistence,browserLocalPersistence}=await import(sdk('auth'));
   await setPersistence(auth,browserLocalPersistence);
   const {user}=await signInWithEmailAndPassword(auth,credentials.email,credentials.password);
   probe.auth=user.uid===cfg.uid&&user.emailVerified===true;
   need(probe.auth,'unexpected-synthetic-owner');
   probe.phase='recovery';
   globalThis.fetch=async (input,init)=>{
    const url=new URL(typeof input==='string'?input:(input.url??input.href),location.href);
    const method=String(init?.method??input.method??'GET').toUpperCase();
    if(url.href!==cfg.target.url||method!=='POST')return fetchOriginal(input,init);
    need(probe.posts++===0,'recovery-probe-dispatched-more-than-once');
    const headers=new Headers(init?.headers??input.headers);
    probe.authorization=headers.has('Authorization');probe.appCheck=headers.has('X-Firebase-AppCheck');
    const r=await fetchOriginal(input,init);probe.http=r.status;return r;
   };
   await callable(app,cfg.target.name,{});
   if(cfg.invokerProof&&cfg.role==='P1'){
    probe.phase='negative-observations';status.textContent='Se verifică respingerea cererilor fără Auth sau fără App Check…';
    const target='https://us-central1-'+cfg.target.project+'.cloudfunctions.net/getVerifiedConversationObservationsQaV1';
    need(cfg.observerUrl===target&&location.origin===cfg.target.origin,'invalid-observation-negative-target');
    const authToken=await user.getIdToken(false);
    need(!!appCheckToken&&!!authToken,'valid-negative-control-credentials-unavailable');
    const negative=async provided=>{
     const headers=new Headers({'content-type':'application/json',...provided});
     const status={hasAuth:headers.has('authorization'),hasAppCheck:headers.has('x-firebase-appcheck'),http:null,unauthenticated:false};
     try{
      const res=await fetchOriginal(target,{method:'POST',mode:'cors',credentials:'omit',redirect:'error',
       signal:AbortSignal.timeout(12000),headers,body:JSON.stringify({data:{}})});
      status.http=res.status;
      const body=await res.json().catch(()=>null);
      status.unauthenticated=body?.error?.status==='UNAUTHENTICATED'&&!Object.hasOwn(body,'result')&&!Object.hasOwn(body,'data');
     }catch{/* absent HTTP is a failed control, never a passing refusal */}
     return status;
    };
    const noAuth=await negative({'X-Firebase-AppCheck':appCheckToken});
    const noAppCheck=await negative({'Authorization':'Bearer '+authToken});
    probe.negative={noAuth,noAppCheck};
    need(noAuth.http===401&&noAuth.unauthenticated&&noAppCheck.http===401&&noAppCheck.unauthenticated,'negative-observations-not-rejected');
   }
   if(cfg.settlePriorC){
    need(cfg.rerun===true&&cfg.role==='P1','prior-c-expiry-wrong-role');
    probe.phase='prior-c-expiry';
    status.textContent='Se închide camera C expirată din proba anterioară. Nu intră în noul progres.';
    const prior=(await callable(app,'resumeConversationV2',{})).data;
    need(prior?.status==='ended'&&prior.room?.status==='ended','prior-c-expiry-not-ended');
    probe.priorCResume=true;
   }
   probe.phase='done';
  }catch(e){probe.code=errorCode(e)??(/^[a-z0-9-]{1,80}$/.test(e?.code??'')?e.code:null);}
  finally{globalThis.fetch=fetchOriginal;}
  try{
   await send(cfg.path,'scan',probe);
   if(probe.phase!=='done'||probe.http!==200||!probe.auth||!probe.authorization||!probe.appCheck){
    status.textContent='Verificarea s-a oprit la '+probe.phase+' · '+(probe.code??'dovadă incompletă')+'. Nu porni conversații.';return;
   }
   clearObservationQaTrace(undefined,cfg.role);
   sessionStorage.setItem(key,JSON.stringify(cfg));
   status.textContent='Auth și App Check confirmate cu HTTP 200. Așteptăm celălalt profil…';
   for(;;){
    const state=await getState(cfg.path);
    if(state.ready){location.replace(cfg.appUrl);break;}
    await new Promise(resolve=>setTimeout(resolve,1500));
   }
  }catch{status.textContent='Proba nu mai este disponibilă. Verifică rezultatul din terminal; nu reporni.';}
 };
 }
}else{
 const cfg=JSON.parse(sessionStorage.getItem(key)??'null');
 if(cfg&&location.pathname==='/frontend/app/app.html'&&location.pathname+location.search===cfg.appUrl)void mountTrial(cfg);
}

async function holdForReturn(cfg,status){
 const button=document.querySelector('#attended-return');
 try{
  if(!(await getState(cfg.path)).parked)await send(cfg.path,'record',{action:'parked'});
  status.textContent='P2 a părăsit pagina conversației. Așteaptă ca P1 să încheie camera B și să confirme 2/3.';
  for(;;){
   if((await getState(cfg.path)).returnAllowed)break;
   await new Promise(resolve=>setTimeout(resolve,1400));
  }
  status.textContent='P1 a confirmat încheierea. Revino acum în aplicație; apoi deschide Analytics.';
  button.disabled=false;
  button.onclick=async()=>{
   button.disabled=true;
   try{await send(cfg.path,'record',{action:'returned'});location.replace(cfg.appUrl);}
   catch{status.textContent='Revenirea nu a putut fi confirmată. Nu reporni proba.';}
  };
 }catch{status.textContent='Pauza nu a putut fi confirmată. Nu reporni proba.';}
}

async function readLocal(uid,ids){
 const {openLocalConversationStore}=await import('/frontend/crypto/local-conversation-store.mjs');
 const dbKey=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(uid))))
  .slice(0,16).map(n=>n.toString(16).padStart(2,'0')).join('');
 const store=await openLocalConversationStore(uid);
 let raw;
 try{
  raw=await new Promise((resolve,reject)=>{
   const request=indexedDB.open('vibelink-e2ee-content-'+dbKey);request.onsuccess=()=>resolve(request.result);request.onerror=reject;
  });
  return await Promise.all(ids.map(async id=>{
   const decoded=await store.getFacts(id);
   const persisted=await new Promise((resolve,reject)=>{
    const request=raw.transaction('facts').objectStore('facts').get(id);request.onsuccess=()=>resolve(request.result);request.onerror=reject;
   });
   return {messageRecords:await store.countRoomMessageRecords(id),codes:decoded?.demonstrated?.codes??null,
    fields:Object.keys(decoded?.demonstrated??{}).sort(),ownerMatches:decoded?.demonstrated?.owner===uid,
    encrypted:Boolean(persisted?.ciphertext&&persisted?.iv)&&Object.keys(persisted).sort().join()==='ciphertext,iv,roomId'};
  }));
 }finally{raw?.close();store.close();}
}

async function mountTrial(cfg){
 const {app,auth}=await service();
 const {structuralQaRoomIds}=await import('/frontend/app/structural-cloud-qa.mjs');
 await auth.authStateReady();
 if(auth.currentUser?.uid!==cfg.uid)return;
 const panel=document.createElement('details');
 panel.open=true;panel.style.cssText='position:fixed;z-index:2147483647;right:12px;bottom:12px;max-width:min(33rem,95vw);max-height:42vh;overflow:auto;background:#142031;color:#fff;padding:10px;font:14px system-ui;box-shadow:0 0 15px #0006;border-radius:8px';
 const title=document.createElement('summary'), status=document.createElement('p'), messages=document.createElement('ol');
 title.textContent='Ghid QA · '+cfg.role+(cfg.rerun?(cfg.role==='P1'?' · profil Codex':' · profil Chrome'):'');status.setAttribute('role','status');panel.append(title,status,messages);document.body.append(panel);
 const park=document.createElement('button');
 park.type='button';park.textContent='P2: ieși din pagină pentru proba de revenire';park.hidden=true;
 park.onclick=()=>{park.disabled=true;location.replace(cfg.path+'/hold');};
 if(cfg.resumeProbe&&cfg.role==='P2')panel.append(park);
 const visit=crypto.randomUUID();
 const isReload=performance.getEntriesByType('navigation')[0]?.type==='reload';
 const pending=()=>new Promise(resolve=>setTimeout(resolve,1800));
 let missing=0, candidateKey=null,candidateAt=0, lastState=null;
 let refreshScriptedTurns=null;
 if(cfg.scriptedTurns){
  try{
   const {mountScriptedTurns}=await import('/__observations-attended/scripted-turns.mjs');
   refreshScriptedTurns=mountScriptedTurns({document,guide:panel,role:cfg.role,getState:()=>lastState});
  }catch{
   status.textContent='Ghidul pentru replici exacte nu s-a încărcat. Nu porni conversații.';
   return;
  }
 }
 if(cfg.resumeProbe&&cfg.role==='P1')document.addEventListener('click',event=>{
  const target=event.target instanceof Element?event.target:null;
  const cNotMatched=cfg.rerun&&lastState?.slot==='C'&&
   !/QA C: (?:fictional messages match|mesajele fictive coincid)/.test(document.querySelector('#qa-verified-fixture-status')?.textContent??'');
  if(target?.closest('#btn-leave-forced')&&(!lastState||lastState.slot==='B'&&!lastState.parked)||
     target?.closest('#btn-leave-forced')&&cNotMatched||
     target?.closest('#qa-delete-own-room-b')&&!lastState?.bothReloaded){
   event.preventDefault();event.stopImmediatePropagation();
    status.textContent=cNotMatched?'Nu încheia C până nu apare „mesajele fictive coincid” în ambele profiluri.':
     'Așteaptă confirmarea din ghidul QA înainte de această acțiune.';
  }
 },{capture:true});
 for(;;){
  try{
   if(auth.currentUser?.uid!==cfg.uid)throw Error('Identitatea nu mai corespunde profilului QA.');
   const state=await getState(cfg.path);
   lastState=state;
   refreshScriptedTurns?.();
   const tracked=structuralQaRoomIds(cfg.uid);
   const active=document.querySelector('#local-chat-view');
   const visibleChat=active&&active.getClientRects().length>0;
   const n=state.progress.length;
   const observed=document.querySelector('#direct-analysis-progress')?.dataset.completed;
   // A room can open before this tab confirms the previous Analytics read.
   // Report only the already completed prefix, never the extra open room.
   if(observed===String(n)&&state.ids.length>=n&&tracked.length>=n&&tracked.length<=n+1&&
    state.ids.slice(0,n).every((id,i)=>id===tracked[i])){
    await send(cfg.path,'record',{action:'progress',count:n,ids:tracked.slice(0,n)});continue;
   }
   let waitingForProgress=false;
   if(visibleChat&&tracked.length===state.ids.length+1&&n>state.completed.length){
    try{await send(cfg.path,'record',{action:'room',ids:tracked});}
    catch(e){if(!/\(409\)$/.test(e.message))throw e;waitingForProgress=true;}
   }
   const lines=state.messages??[];
   if(messages.dataset.slot!==(state.messages?state.slot:'')){
    messages.dataset.slot=state.messages?state.slot:'';
    messages.replaceChildren(...lines.map(({role,text})=>{
     const li=document.createElement('li');li.textContent=role+': '+text;
     if(cfg.rerun){
      if(role===cfg.role){li.textContent+=' ← TRIMITE DIN FILA ASTA';li.style.fontWeight='bold';}
      else{li.textContent+=' ← celălalt profil; nu trimite aici';li.style.opacity='.72';}
     }
     return li;
    }));
   }
   park.hidden=!cfg.resumeProbe||cfg.role!=='P2'||state.slot!=='B'||!!state.parked||!visibleChat||
    !/QA B: (?:fictional messages match|mesajele fictive coincid)/.test(document.querySelector('#qa-verified-fixture-status')?.textContent??'');
   if(!state.slot){
    const stage=!state.initial?'initial':!state.reload?'reload':state.bothReloaded&&!state.deleted&&cfg.role==='P1'?'deleted':
     state.deleted&&!state.final?'final':null;
    if(!state.final&&observed!=='3'&&isReload)document.querySelector('.nav-action[data-page=analytics]')?.click();
    status.textContent=!state.initial?'Deschide Analytics pentru a salva starea 3/3.':
     !state.reload?'Reîncarcă pagina (Ctrl+R) și rămâi în Analytics.':
     !state.bothReloaded?'Așteaptă reîncărcarea în celălalt profil.':
     !state.deleted?(cfg.role==='P1'?'În Analytics, apasă „Șterge rezumatul meu local pentru camera B”.':'Așteaptă ștergerea în profilul P1 (nu șterge nimic aici).'):
     !state.final?'După confirmarea ștergerii la P1, reîncarcă încă o dată (Ctrl+R).':'Verificările din acest profil sunt înregistrate.';
    if(stage&&(!['reload','final'].includes(stage)||isReload)&&observed==='3'&&tracked.length===3&&
      document.querySelector('#structural-qa-window-proof')?.dataset.windowMatch==='true'){
     const cards=[...document.querySelectorAll('#direct-demonstrated-summary article')];
     const ui=cards.map(card=>({state:card.dataset.roomState,codes:[...card.querySelectorAll('li')].map(li=>
      Object.entries(DEMONSTRATED_CODES).find(([,copies])=>Object.values(copies).includes(li.textContent))?.[0]??'unknown')}));
     const hasDeletion=ui[1]?.state==='unavailable';
     const allowed=cfg.role!=='P1'||(stage==='deleted'||stage==='final')===hasDeletion||cfg.resumeProbe&&['initial','reload'].includes(stage);
     if(cards.length===3&&allowed){
      const diagnosis=cfg.resumeProbe?readCurrentObservationQaTrace(cfg.uid):undefined;
      if(candidateKey!==stage){candidateKey=stage;candidateAt=performance.now();}
      const unstable=cfg.resumeProbe&&ui.some((row,i)=>row.state==='unavailable'&&
       !(cfg.role==='P1'&&i===1&&['deleted','final'].includes(stage)));
      if(!unstable||performance.now()-candidateAt>15000)
      try{await send(cfg.path,'record',{action:'display',stage,local:await readLocal(cfg.uid,tracked),ui,visit,trace:diagnosis});}
      catch(e){if(!/\(409\)$/.test(e.message))throw e;}
     }
    }
    if(state.negative){
     const {db}=await service();
     const {doc,getDocFromServer}=await import(sdk('firestore'));
     const oldRoom=await getDocFromServer(doc(db,'conversation_sessions',state.negative.oldRoomId)).then(()=> 'unexpected-success',e=>e.code??'unknown');
     const wrongOwner=state.negative.request?await callable(app,'getVerifiedConversationObservationsQaV1',state.negative.request)
      .then(()=> 'unexpected-success',e=>e.code??'unknown'):null;
     await send(cfg.path,'record',{action:'negative',oldRoom,wrongOwner});
     status.textContent='Gata pentru '+cfg.role+'. Așteaptă raportul și revocarea din terminal.';return;
    }
   }else if(waitingForProgress){
    status.textContent='Așteaptă confirmarea progresului în Analytics în celălalt profil. Nu trimite mesaje.';
   }else if(n<=state.completed.length){
    status.textContent='Deschide Analytics pentru a confirma progresul '+state.completed.length+'/3.';
   }else if(state.messages){
    status.textContent=visibleChat?'Camera '+state.slot+' confirmată. Verificați codul E2EE și trimiteți doar replicile de mai jos, în ordine. '+
     (cfg.resumeProbe&&state.slot==='B'?
      state.parked?'P2 este în așteptare. P1 poate încheia camera acum.':
      'Nu încheiați B înainte ca P2 să apese butonul de ieșire și ghidul să confirme.':'Apoi P1 încheie camera.'):
     'Deschide Analytics pentru a confirma conversația încheiată.';
   }else{
    status.textContent=visibleChat?'Așteptați asocierea aceleiași camere în ambele profiluri. Nu trimiteți încă mesaje.':
     'Camera '+state.slot+': deschide Home, apasă Connect și alege 15 minute în ambele profiluri.';
   }
   missing=0;
  }catch(e){
   status.textContent='Control QA: '+(e?.message??'indisponibil')+'. Nu porni altă cameră.';
   if(++missing>=3)return;
  }
  await pending();
 }
}
