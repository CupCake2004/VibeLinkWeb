import { app, auth, db } from '../login/firebase-config.js';
import { beforeAuthStateChanged, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';
import { doc, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';

export const STRUCTURAL_WEB_ENABLED = false;
const origin = 'https://vibelink3-888ba.web.app';
const sessionHooks = new WeakMap();

export function wireStructuralHome(button) {
  if (!STRUCTURAL_WEB_ENABLED || location.origin !== origin || new URLSearchParams(location.search).get('structuralChat') !== '1' ||
      !button || sessionHooks.has(button)) return;
  const functions = getFunctions(app,'us-central1');
  const make = (name,timeout=14000) => async input => (await httpsCallable(functions,name,{timeout})(input)).data;
  const call = make('conversationStructuralWebV1');
  const section = button.closest('.view-section');
  let generation = 0, leaseUntil = 0, scope, mounted, expiry, refreshTimer, pending, stopped = false;
  const reset = () => {
    generation++;leaseUntil=0;scope=null;clearTimeout(expiry);clearTimeout(refreshTimer);mounted?.();mounted=null;
  };
  const attached = () => button.isConnected && !section?.classList.contains('hidden');
  async function check(user) {
    if(stopped||pending===generation||!attached()||!user?.uid||user.isAnonymous||user.emailVerified!==true||auth.currentUser?.uid!==user.uid)return;
    const tag=generation,start=performance.now(),uid=user.uid;
    pending=tag;
    const same=()=>!stopped&&attached()&&tag===generation&&auth.currentUser?.uid===uid;
    try{
      const {scopeId,leaseMs}=await call({mode:'access'});
      if(!same())return;
      if(!/^[A-Za-z0-9_-]{8,128}$/.test(scopeId??'')||!Number.isSafeInteger(leaseMs)||leaseMs<1||leaseMs>60000||
         performance.now()>=start+leaseMs||(scope&&scope!==scopeId)){reset();return;}
      leaseUntil=start+leaseMs;scope=scopeId;
      const current=()=>same()&&performance.now()<leaseUntil;
      clearTimeout(expiry);clearTimeout(refreshTimer);
      expiry=setTimeout(()=>{if(same()&&performance.now()>=leaseUntil)reset();},leaseUntil-performance.now()+20);
      refreshTimer=setTimeout(()=>void check(user),Math.min(30000,Math.max(500,(leaseUntil-performance.now())/2)));
      if(mounted)return;
      const {mountStructuralWebChat}=await import('./structural-web-chat.mjs');
      if(!current()||mounted)return;
      const styles=document.createElement('link');styles.rel='stylesheet';styles.href=new URL('./structural-web.css',import.meta.url).href;
      document.head.append(styles);
      const close=mountStructuralWebChat({anchor:button.parentElement,uid,scopeId,current,call,
        async openCrypto(owner){
          if(!current()||owner!==uid)throw new Error('structural-web-owner-changed');
          const recovery=await make('getConversationE2eeRecoveryStatePilot')({});
          if(recovery.reauthenticationRequired)throw new Error('reauthentication-required');
          const [{openLocalE2eeClient},{createFirebaseConversationE2eeRelay}]=await Promise.all([
            import('../vendor/open-e2ee-10.1.0/conversation-e2ee.mjs'),import('../crypto/firebase-conversation-e2ee-relay.mjs'),
          ]);
          if(!current())throw new Error('structural-web-owner-changed');
          return openLocalE2eeClient({uid,relay:createFirebaseConversationE2eeRelay(uid),generation:recovery.generation});
        },
        watchMembership(wake,onError){
          let previous;
          return onSnapshot(doc(db,'conversation_memberships',uid),snapshot=>{
            if(!current()||snapshot.metadata.fromCache)return;
            const state=snapshot.data();
            const signal=JSON.stringify([state?.status,state?.requestId,state?.roomId,state?.structuralScope]);
            // Relay writes also update rate-limit counters on this document.
            // They do not require a separate conversation-resume request.
            if(signal!==previous){previous=signal;wake();}
          },onError);
        },
        moderate:make('moderateConversationV2'),lang:window.LanguageProvider?.currentLang,
        timing: timing => {if(current())window.dispatchEvent(new CustomEvent('vibelink:structural-send-timing',{detail:timing}));},
      });
      mounted=()=>{try{close();}finally{styles.remove();}};
    }catch{if(same())reset();}
    finally{if(pending===tag)pending=null;}
  }
  const before=beforeAuthStateChanged(auth, next=>{if(next?.uid!==auth.currentUser?.uid)reset();});
  const off=onAuthStateChanged(auth,user=>{reset();void check(user);});
  let visible=attached();
  const route=new MutationObserver(()=>{
    if(!button.isConnected){stopped=true;route.disconnect();before();off();reset();}
    else {
      const next=attached();
      if(next!==visible){visible=next;if(!visible)reset();else void check(auth.currentUser);}
    }
  });
  if(section)route.observe(section,{attributes:true,attributeFilter:['class']});
  route.observe(button.ownerDocument.getElementById('home-view')??button.ownerDocument.body,{childList:true,subtree:true});
  sessionHooks.set(button,true);
}
