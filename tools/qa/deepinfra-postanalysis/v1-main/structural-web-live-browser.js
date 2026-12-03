// Run as a DevTools snippet in each approved browser profile. No requests are
// added to the chat transport. Only the summary inspection imports the app's
// own readers, entirely on the live origin. Never prints text, IDs or keys.
(() => {
  if (location.origin !== 'https://vibelink3-888ba.web.app' || location.pathname !== '/app/app.html' ||
      new URLSearchParams(location.search).get('structuralChat') !== '1') throw Error('wrong-qa-origin');
  if(window.vibeStructuralQa)throw Error('timing-already-attached');
  const sent=[], received=[]; let current=null, observer=null;
  const round=v=>Math.round(v*10)/10;
  const stamp=()=>round(performance.timeOrigin+performance.now());
  const number=v=>Number.isFinite(v)&&v>=0?v:null;
  const panel=()=>document.querySelector('[data-structural="structural-preview"]');
  const transcript=()=>panel()?.querySelector('[data-structural="transcript"]');
  const rows=(side)=>transcript()?.querySelectorAll(`.message-bubble.${side}`).length??0;
  let maxIncoming=rows('msg-partner');
  const onSubmit=event=>{
    const form=event.target;
    if(form!==panel()?.querySelector('[data-structural="composer"]'))return;
    const send=form.querySelector('[data-structural="send"]'), input=form.querySelector('[data-structural="message-input"]');
    if(send?.disabled || input?.disabled || !input?.value.trim() || current || sent.length>=3)return;
    current={submitAt:stamp(),ownBefore:rows('msg-me'),pendingDomMs:null,transport:null};
  };
  const onTiming=({detail})=>{
    if(!current||!detail)return;
    if(detail.kind==='transport')current.transport={peerCheckMs:number(detail.peerCheckMs),sdkAndServerMs:number(detail.sdkAndServerMs)};
    if(detail.kind!=='presentation'||!['confirmed','unconfirmed'].includes(detail.state))return;
    const {ownBefore,...row}=current;
    sent.push({...row,state:detail.state,echoMs:number(detail.echoMs),confirmationObservedMs:number(detail.confirmationMs)});
    current=null;
  };
  function attach(){
    const target=transcript();
    if(!target||observer)throw Error('open-structural-room-before-attaching');
    if(rows('msg-partner')||rows('msg-me'))throw Error('attach-before-first-message');
    maxIncoming=0;
    observer=new MutationObserver(()=>{
      if(current && current.pendingDomMs===null && rows('msg-me')>current.ownBefore &&
          target.querySelector('.msg-me[data-delivery="sending"]'))current.pendingDomMs=round(stamp()-current.submitAt);
      const count=rows('msg-partner');
      while(count>maxIncoming && received.length<3){maxIncoming++;received.push({number:maxIncoming,visibleDomAt:stamp()});}
    });
    observer.observe(target,{childList:true});
    document.addEventListener('submit',onSubmit,true);
    window.addEventListener('vibelink:structural-send-timing',onTiming);
    return {phase:'timing-attached'};
  }
  function report(){return {phase:'browser-timings',sent:structuredClone(sent),received:structuredClone(received),inFlight:Boolean(current)};}
  function stop(){
    observer?.disconnect();observer=null;
    document.removeEventListener('submit',onSubmit,true);window.removeEventListener('vibelink:structural-send-timing',onTiming);
    return report();
  }
  const read=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('idb-read'));});
  async function summary(roomId, expectedUid) {
    if(!/^[A-Za-z0-9_-]{8,128}$/.test(roomId??'')||!/^[A-Za-z0-9_-]{1,128}$/.test(expectedUid??''))throw Error('invalid-qa-binding');
    const {auth}=await import('/login/firebase-config.js');
    if(typeof auth.authStateReady==='function')await auth.authStateReady();
    const current=()=>auth.currentUser?.uid===expectedUid && auth.currentUser.emailVerified===true && !auth.currentUser.isAnonymous;
    if(!current())return {status:'wrong-account'};
    const {openReleaseSummaryReader}=await import('/analytics/v1-release/summary-reader.mjs');
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(expectedUid)));
    const suffix=Array.from(hash.subarray(0,16),b=>b.toString(16).padStart(2,'0')).join('');
    let reader, db;
    try{
      reader=await openReleaseSummaryReader(expectedUid,current);
      const facts=await reader.getFacts(roomId);
      const request=indexedDB.open(`vibelink-e2ee-content-${suffix}`);
      request.onupgradeneeded=()=>request.transaction.abort();db=await read(request);
      const rawMessageRecords=await read(db.transaction('messages','readonly').objectStore('messages').index('byRoom').count(IDBKeyRange.only(roomId)));
      if(!current())return {status:'wrong-account'};
      return {status:facts?.status??'summary-missing',messages:number(facts?.coverage?.messages),ownMessages:number(facts?.coverage?.ownMessages),
        turns:number(facts?.coverage?.turns),ownTurns:number(facts?.coverage?.ownTurns),rawMessageRecords};
    }catch{ return {status:'local-summary-unavailable'}; }
    finally{reader?.close();db?.close();}
  }
  window.vibeStructuralQa=Object.freeze({attach,report,stop,summary});
  console.log('VibeLink QA: functions available; no timing collected until attach().');
})();
