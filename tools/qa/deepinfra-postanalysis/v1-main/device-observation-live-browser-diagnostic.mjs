import {loadStructuralQaConfig,structuralQaRoomIds,DEVICE_OBSERVATIONS_QA_MODE,VERIFIED_OBSERVATIONS_QA_PAIR} from '/frontend/app/structural-cloud-qa.mjs';
import {readDemonstratedSummary} from '/frontend/analysis/indicators/demonstrated-observations-v1.mjs';
const boot=document.querySelector('#device-live-trial'), savedKey='device-live-trial', audit=globalThis.__VIBELINK_DEVICE_LIVE_AUDIT__;
const categories=globalThis.__VIBELINK_DEVICE_LIVE_AUDIT_DIAGNOSTIC__;
const safeCode=code=>typeof code==='string'&&/^[-a-z0-9/]{1,80}$/i.test(code)?code:'indisponibil';
const readyAudit=()=>typeof audit==='function'&&typeof categories==='function';
const sleep=()=>new Promise(r=>setTimeout(r,1100));
const sdk=name=>`https://www.gstatic.com/firebasejs/10.11.1/firebase-${name}.js`;
const need=(x,code)=>{if(!x)throw Error(code);};
const send=async (path,action,value)=>{
 const r=await fetch(path+'/'+action,{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(value),signal:AbortSignal.timeout(16000)});
 if(r.status===409)throw Error(safeCode((await r.json().catch(()=>null))?.code??'qa-stage-refused'));
 need(r.ok,'cerere-qa-refuzata-'+r.status);
 return r.status===204?true:r.json();
};
const record=(path,fields)=>send(path,'record',{...fields,audit:audit(),categories:categories()});
const describe=code=>{
 const counts=categories(), flags=Object.entries(counts).filter(([,n])=>n>0).map(([k,n])=>k+': '+n);
 return 'Proba oprită: '+safeCode(code)+(flags.length?' · '+flags.join(' · '):'')+'. Așteaptă raportul din terminal.';
};
const read=async path=>{
 const r=await fetch(path+'/state',{cache:'no-store',signal:AbortSignal.timeout(7000)});
 need(r.ok,'stare-qa-indisponibila');return r.json();
};
if(boot){
 const cfg=JSON.parse(boot.textContent), status=document.querySelector('#device-live-status');
 const button=document.querySelector('#device-live-signin');
 button.onclick=async()=>{
  button.disabled=true;
  let clientFailure='configuration';
  try{
   need(readyAudit(),'diagnostic-retea-nepornit');
   const c=await loadStructuralQaConfig();
   need(c?.mode===DEVICE_OBSERVATIONS_QA_MODE&&c.firebase.projectId===cfg.project,'configuratie-qa-gresita');
   const {app,auth,appCheck}=await import('/frontend/login/firebase-config.js');
   await auth.authStateReady();
   const {signInWithEmailAndPassword,setPersistence,browserLocalPersistence,signOut}=await import(sdk('auth'));
   if([cfg.uid,VERIFIED_OBSERVATIONS_QA_PAIR[cfg.role==='P1'?0:1]].includes(auth.currentUser?.uid))await signOut(auth);
   need(!auth.currentUser,'profilul-are-alt-cont');
   clientFailure='app-check';
   const {getToken}=await import(sdk('app-check'));
   const timeout=AbortSignal.timeout(18000),stop=new Promise(r=>timeout.addEventListener('abort',()=>r(null),{once:true}));
   const tokenReady=await Promise.race([getToken(appCheck,false).then(x=>Boolean(x.token)),stop]);
   need(tokenReady,'app-check-indisponibil');
   clientFailure='browser-profile';
   const profile=await navigator.locks.request('device-live-profile',()=>{
    let id=localStorage.getItem('device-live-profile');
    if(!id){id=crypto.randomUUID();localStorage.setItem('device-live-profile',id);}
    return id;
   });
   clientFailure='access';
   need(!audit().blocked,'network-audit-blocked');
   const credentials=await send(cfg.path,'access',{profile,appCheck:true});
   clientFailure='auth';
   await setPersistence(auth,browserLocalPersistence);
   const {user}=await signInWithEmailAndPassword(auth,credentials.email,credentials.password);
   need(user.uid===cfg.uid&&user.emailVerified,'alt-cont');
   clientFailure='recovery';
   const {getFunctions,httpsCallable}=await import(sdk('functions'));
   await httpsCallable(getFunctions(app,'us-central1'),'getConversationE2eeRecoveryStatePilot',{timeout:12000})({});
   const counts=audit();
   need(counts.recovery200>=1&&counts.authAndAppCheck>=1&&!counts.blocked,'preflight-retea-incomplet');
   await record(cfg.path,{step:'ready'});
   sessionStorage.setItem(savedKey,JSON.stringify(cfg));
   status.textContent='Auth și App Check trecute. Aștept celălalt profil.';
   for(;;){
    const state=await read(cfg.path);
    if(state.failure||audit().blocked)throw Error(state.failure?.code??'network-audit-blocked');
    if(state.ready){location.replace(cfg.appUrl);break;}
    await sleep();
   }
  }catch(e){
   if(readyAudit())await record(cfg.path,{step:'diagnostic',clientFailure}).catch(()=>null);
   status.textContent=readyAudit()?describe(e.message):'Preflight oprit: diagnostic-retea-nepornit.';
  }
 };
}else{
 const cfg=JSON.parse(sessionStorage.getItem(savedKey)??'null');
 if(cfg&&location.pathname+location.search===cfg.appUrl)void mount(cfg);
}
async function vault(owner,roomId){
 const {openLocalConversationStore}=await import('/frontend/crypto/local-conversation-store.mjs');
 const store=await openLocalConversationStore(owner);
 try{
  const facts=await store.getFacts(roomId), summary=readDemonstratedSummary(facts?.demonstrated,{owner,roomId});
  const messages=await store.countRoomMessageRecords(roomId);
  const suffix=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(owner)))].slice(0,16)
   .map(x=>x.toString(16).padStart(2,'0')).join('');
  const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  const database=await request(indexedDB.open('vibelink-e2ee-content-'+suffix,2));
  try{
   const row=await request(database.transaction('facts').objectStore('facts').get(roomId));
   return {messages,codes:summary?.codes??null,exactFields:Boolean(summary),
    noText:!/(?:copper badge|paper lantern)/i.test(JSON.stringify(facts??{})),
    encrypted:Boolean(row&&Object.keys(row).sort().join(',')==='ciphertext,iv,roomId'&&
     row.ciphertext instanceof Uint8Array&&row.iv instanceof Uint8Array)};
  }finally{database.close();}
 }finally{store.close();}
}
async function mount(cfg){
 const {auth,db}=await import('/frontend/login/firebase-config.js');
 await auth.authStateReady();
 if(auth.currentUser?.uid!==cfg.uid||!readyAudit())return;
 const panel=document.createElement('aside'), label=document.createElement('strong'), status=document.createElement('p'), fill=document.createElement('button');
 panel.style.cssText='position:fixed;z-index:2147483647;right:12px;bottom:12px;max-width:36rem;background:#172437;color:white;padding:12px;border-radius:8px;font:14px system-ui';
 panel.id='device-observation-live-diagnostic';label.textContent='QA pe dispozitiv · '+cfg.role;
 status.setAttribute('role','status');fill.type='button';fill.textContent='Pune replica exactă în chat';fill.hidden=true;
 panel.append(label,status,fill);document.body.append(panel);
 const visit=crypto.randomUUID(),reloaded=performance.getEntriesByType('navigation')[0]?.type==='reload';
 let s=null,pending=false,reportedCsp=0,diagnosticAttempted=false;
 async function verifyFirestore(roomId){
  try{
   const {doc,getDocFromServer,collection,getDocsFromServer,query,where,limit}=await import(sdk('firestore'));
   const room=await getDocFromServer(doc(db,'conversation_sessions',roomId));
   need(room.exists()&&!room.metadata.fromCache&&!room.metadata.hasPendingWrites&&room.data().status==='active'&&
    room.data().encryptionMode==='e2ee-v1'&&room.data().messageCount===0,'room-metadata-not-ready');
   const inbox=await getDocsFromServer(query(collection(db,'conversation_sessions',roomId,'e2ee_envelopes'),
     where('targetUserId','==',cfg.uid),limit(100)));
   need(!inbox.metadata.fromCache&&inbox.empty,'inbox-not-empty-or-unconfirmed');
   return {step:'firestore',roomReadable:true,inboxReadable:true};
  }catch(e){
   const code=e.code??e.message;
   return {step:'firestore',code:typeof code==='string'&&/^[a-z0-9/-]{1,80}$/i.test(code)?code:'firestore-read-failed'};
  }
 }
 const rows=()=>[...document.querySelectorAll('#local-chat-view #messages-area > .message-bubble')].map(e=>
  ({text:e.textContent,role:e.classList.contains('msg-me')?cfg.role:cfg.role==='P1'?'P2':'P1'}));
 const prefix=(lines,seen)=>seen.length<=lines.length&&seen.every((x,i)=>x.role===lines[i].role&&x.text===lines[i].text);
 const current=()=>auth.currentUser?.uid===cfg.uid;
 const ownTurn=()=>{
  if(!current()||s?.failure||audit().blocked||!s?.roomId||!s?.lines||!document.querySelector('#local-chat-view')?.getClientRects().length)return null;
  const seen=rows();
  return prefix(s.lines,seen)&&s.lines[seen.length]?.role===cfg.role&&!pending?s.lines[seen.length]:null;
 };
 fill.onclick=()=>{
  const next=ownTurn(), field=document.querySelector('#message-input');
  if(!next||!field||field.disabled)return;
  field.value=next.text;field.focus();
 };
 const guard=e=>{
  if(!current())return;
  const hit=e.target?.closest?.(e.type==='keydown'?'#message-input':'#send-btn');
  if(hit&&(e.type!=='keydown'||e.key==='Enter'&&!e.isComposing)){
   const next=ownTurn();
   if(next&&document.querySelector('#message-input')?.value===next.text){pending=true;return;}
   e.preventDefault();e.stopImmediatePropagation();
  }
  if(e.type==='click'&&e.target?.closest?.('#btn-leave-forced')&&(!s?.bothMatched||s?.failure||audit().blocked||cfg.role!=='P1')){
   e.preventDefault();e.stopImmediatePropagation();
  }
 };
 document.addEventListener('click',guard,true);document.addEventListener('keydown',guard,true);
 for(;;){
  try{
   need(current(),'cont-schimbat');
   if(audit().blocked){
    diagnosticAttempted=true;await record(cfg.path,{step:'diagnostic'});throw Error('network-audit-blocked');
   }
   s=await read(cfg.path);
   if(s.failure){
    diagnosticAttempted=true;await record(cfg.path,{step:'diagnostic'});throw Error(s.failure.code);
   }
   const csp=categories().cspConnectBlocked;
   if(csp>reportedCsp){await record(cfg.path,{step:'diagnostic'});reportedCsp=csp;}
   if(s.done){status.textContent='Diagnostic înregistrat. Așteaptă raportul și revocarea din terminal.';fill.hidden=true;return;}
   const id=structuralQaRoomIds(cfg.uid)[0], visible=Boolean(document.querySelector('#local-chat-view')?.getClientRects().length);
   fill.hidden=!ownTurn()||document.querySelector('#message-input')?.disabled;
   if(!id){
    status.textContent='Deschide singura cameră cu 15 minute în ambele profiluri. Nu începe altă cameră.';
   }else if(!s.roomId){
    status.textContent='Aștept legarea aceleiași camere în ambele file.';
    if(visible&&!s.proposed)await record(cfg.path,{step:'room',roomId:id});
   }else{
    need(s.roomId===id,'camera-nu-coincide');
    if(!s.firestoreReady){
     status.textContent='Verific dacă acest cont poate citi camera și inboxul E2EE. Nu trimite încă.';
     const check=await verifyFirestore(id);
     await record(cfg.path,check);
    }else if(!s.lines){
     status.textContent='Citire confirmată. Așteaptă verificarea inboxului în celălalt profil.';
    }else{
    const seen=rows();
    if(visible){
     status.textContent=s.bothMatched?'Ambele file au primit și deschis cele două replici. P1 poate încheia acum.':
      fill.hidden?'Așteaptă rândul sau compară cheia E2EE, dacă aplicația o cere.':'Pune replica în câmp și apasă Trimite. Nu o rescrie.';
     if(!s.matched&&seen.length===2&&prefix(s.lines,seen)){
      status.textContent='Ambele replici sunt vizibile. Verific releul, confirmarea și stocarea locală.';
      if(audit().relay200===1&&audit().ack200>=1)
       await record(cfg.path,{step:'matched',messages:(await vault(cfg.uid,id)).messages});
     }
    }else if(s.bothMatched&&!s.done){
     const local=await vault(cfg.uid,id);
     if(!s.sealed&&local.messages===0&&local.encrypted)
      await record(cfg.path,{step:'sealed',local,visit});
     else if(s.sealed&&s.bothSealed&&reloaded&&!s.reloaded){
      if(await record(cfg.path,{step:'reload',local,visit})){
       status.textContent='Diagnostic înregistrat. Așteaptă raportul și revocarea din terminal.';
       return;
      }
     }
     status.textContent=s.sealed?(s.bothSealed?'Reîncarcă fila cu Ctrl+R pentru verificarea rezumatului.':'Rezumat local verificat; așteaptă celălalt profil.'):
      'Așteaptă finalizarea locală. Nu porni altă cameră.';
    }
    }
   }
  }catch(e){
   fill.hidden=true;
   s={failure:true};
   if(!diagnosticAttempted)await record(cfg.path,{step:'diagnostic',clientFailure:'browser-step'}).catch(()=>null);
   status.textContent=describe(e.message);
   return;
  }
  await sleep();
 }
}
