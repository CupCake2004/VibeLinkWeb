import {HOME_ENCRYPTED_ANALYSIS_ENABLED,selectEncryptedHomeRoute} from './route.mjs';

export async function prepareEncryptedHome({app,auth}) {
  if(!HOME_ENCRYPTED_ANALYSIS_ENABLED)return null;
  // A cold server start can exceed one short wait: retry before giving up.
  const attempt=timeoutMs=>selectEncryptedHomeRoute({
    locationLike:location,authReady:()=>auth.authStateReady(),currentUser:()=>auth.currentUser,timeoutMs,
    readRecovery:async()=>{
      const {getFunctions,httpsCallable}=await import('https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js');
      return (await httpsCallable(getFunctions(app,'us-central1'),
        'getConversationE2eeRecoveryStatePilot',{timeout:timeoutMs})({})).data;
    },
  });
  let route=await attempt(8000);
  for(let i=0;route.kind==='blocked'&&i<2;i++){await new Promise(r=>setTimeout(r,1500*(i+1)));route=await attempt(15000);}
  if(route.kind==='legacy')return null;
  const blocked={
    init:()=>{},
    openTimeSelection(){
      // No error text: reload once to start cleanly (at most once per minute).
      const key='vibelink-home-reload-at',last=Number(sessionStorage.getItem(key))||0;
      if(Date.now()-last>60000){sessionStorage.setItem(key,String(Date.now()));location.reload();}
    },
  };
  if(route.kind!=='encrypted')return blocked;
  try{
    const [{ChatV2Controller},response]=await Promise.all([
      import('./controller.mjs'),fetch(new URL('./shell.html',import.meta.url),{redirect:'error',signal:AbortSignal.timeout(6000)}),
    ]);
    if(!response.ok||auth.currentUser?.uid!==route.uid)return blocked;
    const shell=document.createElement('template');shell.innerHTML=await response.text();
    const replacements=['time-selection-overlay','matchmaking-overlay','local-chat-view','leave-chat-modal','report-user-modal'];
    const additions=['home-encryption-status','conversation-analysis-handoff','e2ee-pilot-recovery','e2ee-identity-recovery-form',
      'e2ee-pilot-replace-identity'];
    const ready=()=>auth.currentUser?.uid===route.uid&&auth.currentUser.emailVerified===true&&auth.currentUser.isAnonymous===false;
    let active=false;
    return {
      init(onClosed){
        if(!ready())return blocked.openTimeSelection();
        const swaps=replacements.map(id=>[document.getElementById(id),shell.content.querySelector('#'+id)]);
        const items=additions.map(id=>shell.content.querySelector('#'+id));
        const anchor=document.getElementById('connect-now-btn');
        if(!anchor||swaps.some(row=>row.some(el=>!el))||items.some(x=>!x))return blocked.openTimeSelection();
        const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./chat.css',import.meta.url).href;
        document.head.append(css);
        for(const [prev,next]of swaps)prev.replaceWith(next.cloneNode(true));
        anchor.after(...items.map(el=>el.cloneNode(true)));
        ChatV2Controller.init(onClosed,{encryptedHome:route});
        active=true;
      },
      openTimeSelection(start){
        if(!active||!ready())return blocked.openTimeSelection();
        if(!ChatV2Controller.roomId)start();
        ChatV2Controller.openTimeSelection();
      },
    };
  }catch{return blocked;}
}
