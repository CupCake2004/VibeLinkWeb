import { createOptimisticStructuralSend } from './structural-web-optimistic.mjs';
import { openStructuralEncryptedConversation } from '../crypto/structural-encrypted-conversation.mjs';
import { finalizeStructuralConversation } from '../crypto/finalize-structural-conversation.mjs';

const text = {
  ro: { title:'Conversație criptată', note:'Mesajele sunt criptate. La încheiere, pe acest dispozitiv rămâne doar un rezumat al turelor.',
    start:'Pornește sau reia', cancel:'Anulează căutarea', end:'Încheie conversația', send:'Trimite', input:'Mesaj',
    waiting:'Așteptăm celălalt participant…', preparing:'Se pregătește criptarea…', sending:'Se trimite…',
    unconfirmed:'Trimitere neconfirmată', ready:'Conversație activă', done:'Conversație încheiată. Rezumat salvat pe acest dispozitiv.',
    missing:'Conversație încheiată. Rezumatul nu este disponibil pe acest dispozitiv.', bad:'Operația nu a putut fi confirmată.',
    leave:'Ascunde', confirm:'Confirmă codul comparat cu partenerul', verify:'Cod de siguranță', verifyFirst:'Verifică identitatea înainte să trimiți.',
    initializing:'Se stabilește legătura criptată…', reauth:'Autentifică-te din nou pentru a relua criptarea.', idle:'',
    peerBlocked:'Raportarea și blocarea închide conversația.', report:'Raportează', block:'Blochează' },
  en: { title:'Encrypted conversation', note:'Messages are encrypted. When the conversation ends, only a turn summary stays on this device.',
    start:'Start or resume', cancel:'Cancel search', end:'End conversation', send:'Send', input:'Message',
    waiting:'Waiting for the other participant…', preparing:'Preparing encryption…', sending:'Sending…',
    unconfirmed:'Send unconfirmed', ready:'Conversation active', done:'Conversation ended. Summary saved on this device.',
    missing:'Conversation ended. The summary is unavailable on this device.', bad:'The operation could not be confirmed.',
    leave:'Hide', confirm:'Confirm the code compared with your partner', verify:'Safety code', verifyFirst:'Verify the identity before sending.',
    initializing:'Opening the encrypted link…', reauth:'Sign in again before resuming encryption.', idle:'',
    peerBlocked:'Reporting or blocking ends this conversation.', report:'Report', block:'Block' },
};

// App shell adapter. All server state is obtained by the authenticated scoped
// callable; snapshots are wakeups, not claims about room/receipt contents.
export function mountStructuralWebChat({ anchor, uid, scopeId, current, call, openCrypto, watchMembership,
  moderate = null, lang = 'ro', timing = () => {} }) {
  const c = text[lang] ?? text.ro, doc = anchor.ownerDocument;
  const el = (parent, tag, label, name) => {
    const node=doc.createElement(tag); if (label) node.textContent=label;
    if (name) node.dataset.structural = name; parent.append(node); return node;
  };
  const host=el(anchor,'section',null,'structural-preview');host.className='structural-web-chat';
  el(host,'h2',c.title); el(host,'p',c.note);
  const status=el(host,'p',null,'status');status.setAttribute('role','status');
  const buttons=el(host,'div',null,'controls');
  const btn=(where, label, key) => {const node=el(where,'button',label,key);node.type='button';return node;};
  const start=btn(buttons,c.start,'start'), cancel=btn(buttons,c.cancel,'cancel');
  const end=btn(buttons,c.end,'end');
  const report=btn(buttons,c.report,'report'), block=btn(buttons,c.block,'block');
  const transcript=el(host,'div',null,'transcript');transcript.className='structural-transcript';transcript.setAttribute('role','log');
  const proof=el(host,'div',null,'security');
  const code=el(proof,'p',null,'safety-number'), verifyInput=el(proof,'input',null,'peer-code');
  verifyInput.setAttribute('aria-label',c.verify);verifyInput.autocomplete='off';
  const confirm=btn(proof,c.confirm,'confirm');
  const form=el(host,'form',null,'composer'), input=el(form,'input',null,'message-input');
  input.setAttribute('aria-label',c.input);input.placeholder=c.input;input.maxLength=4000;input.autocomplete='off';
  const send=btn(form,c.send,'send');send.type='submit';
  const savedHidden=anchor.querySelector('#connect-now-btn');
  const wasHidden=savedHidden?.hidden;
  anchor.setAttribute('data-structural-chat-active','');
  if(savedHidden)savedHidden.hidden=true;

  let state='idle', disposed=false, handle=null, room=null, session=null, confirmed=[], needsConfirmation=false;
  let requestId=null, finalRoomId=null, confirmedEnd=null, unsubscribe=null, tail=Promise.resolve(), spinning=0,
    wake=false, wakeAgain=false, deadlineTimer=null;
  let optimistic;
  const active=()=>!disposed&&current();
  const signal=code=>{if(active())status.textContent=c[code]??c.bad;};
  const setState=(next, label=next)=>{state=next;host.dataset.state=next;signal(label);render();};
  const ownRoom = value => value?.structuralScope===scopeId && value.encryptionMode==='e2ee-v1' &&
    Array.isArray(value.participants) && value.participants.length===2 && value.participants.includes(uid) &&
    typeof value.roomId==='string';

  function render() {
    if(!active())return;
    start.hidden=!['idle','unavailable'].includes(state);start.disabled=spinning>0;
    cancel.hidden=state!=='queued';cancel.disabled=spinning>0;
    end.hidden=!['active','reading'].includes(state);end.disabled=spinning>0 || !session;
    report.hidden=block.hidden=!moderate||state!=='active';report.disabled=block.disabled=spinning>0;
    form.hidden=state!=='active';input.disabled=state!=='active'||needsConfirmation||spinning>0;
    send.disabled=input.disabled||Boolean(optimistic?.busy());
    proof.hidden=state!=='active'||!needsConfirmation;
    const seen = new Set(confirmed.map(msg=>msg.id));
    const rows = [...confirmed.map(msg=>({ body:msg.body,mine:msg.senderUid===uid })),
      ...(optimistic?.rows()??[]).filter(msg=>!seen.has(msg.messageId)).map(msg=>({ body:msg.text,mine:true,status:msg.state }))];
    transcript.replaceChildren(...rows.map(msg=>{
      const b=doc.createElement('div');b.className=`message-bubble ${msg.mine?'msg-me':'msg-partner'}`;
      el(b,'span',msg.body,'message-body');
      if(msg.status){b.dataset.delivery=msg.status;el(b,'small',c[msg.status],'delivery');}
      return b;
    }));
    transcript.scrollTop=transcript.scrollHeight;
  }
  const closeTransport = async () => {
    const old = session; session = null;
    const pending = optimistic; optimistic = null;
    pending?.dispose(); await old?.close();
  };
  const enqueue=action=>{
    spinning++;render();
    const run=tail.then(async()=>{if(active())await action();}).catch(error=>{
      if(!active())return;
      if(state==='active'&&session)signal('bad'); // keep the current transport on recoverable errors
      else if(state==='queued')signal('bad');
      else setState('unavailable',error?.message==='reauthentication-required'?'reauth':'bad');
    }).finally(()=>{spinning--;render();});
    tail=run;return run;
  };

  async function finish(ended) {
    if(!ownRoom(ended)||ended.status!=='ended'||(room && room.roomId!==ended.roomId))throw new Error('ineligible-end');
    if(finalRoomId===ended.roomId)return;
    confirmedEnd=ended;
    setState('closing','preparing');
    await optimistic?.drain();
    await closeTransport();
    if(!active())return;
    const written=await finalizeStructuralConversation({uid,room:ended,serverConfirmed:true,isCurrent:active,localCrypto:handle});
    if(written.status!=='finalized')throw new Error('local-finalization-incomplete');
    const fact=await handle.contentStore.getFacts(ended.roomId);
    if(!active())return;
    confirmed=[];input.value='';verifyInput.value='';code.textContent='';needsConfirmation=false;room=null;confirmedEnd=null;
    finalRoomId=ended.roomId; setState('ended',fact?.status==='factual-only'?'done':'missing');
    unsubscribe?.();unsubscribe=null;
  }
  async function apply(data) {
    if(!active())return;
    clearTimeout(deadlineTimer);
    const deadline=data?.status==='queued'?data.leaseExpiresAtMs:data?.room?.status==='active'?data.room.endsAtMs:null;
    if(Number.isSafeInteger(deadline)&&Number.isSafeInteger(data?.serverNowMs))
      deadlineTimer=setTimeout(refresh,Math.max(500,deadline-data.serverNowMs+100));
    if(data?.room?.status==='ended')return finish(data.room);
    if(data?.status==='queued'){
      if(data.structuralScope!==scopeId||typeof data.requestId!=='string')throw new Error('ineligible-queue');
      requestId=data.requestId;setState('queued','waiting');return;
    }
    if(data?.status!=='active'){
      if(room?.roomId)throw new Error('lost-active-room');
      requestId=null;setState('idle');return;
    }
    if(!ownRoom(data.room)||data.room.status!=='active')throw new Error('ineligible-room');
    if(session&&room?.roomId===data.room.roomId){room=data.room;return;}
    if(room?.roomId&&room.roomId!==data.room.roomId)throw new Error('room-changed');
    room=data.room; confirmed=[]; setState('reading','initializing');
    const opened=await openStructuralEncryptedConversation({uid,room,localCrypto:handle,
      onMessages(messages){if(active()){confirmed=messages;render();}},
      onError(){signal('bad');},onReceiveError(){signal('bad');},
      onSendTiming(t){if(active())timing({kind:'transport',...t});},
      onSendReceipt(id){if(active())optimistic?.bindReceipt(id);},
      onSecurity(security){if(!active())return;needsConfirmation=security.needsConfirmation;code.textContent=security.numeric??'';render();},
    });
    if(!active()){await opened.close();return;}
    session=opened;
    optimistic=createOptimisticStructuralSend({render,send:body=>{
      if(!active()||!session||state!=='active')throw new Error('structural-web-not-ready');return session.send(body);
    },timing:t=>timing({kind:'presentation',...t})});
    setState('active',needsConfirmation?'verifyFirst':'ready');
  }
  const refresh=()=>{
    if(!handle||!active()||finalRoomId)return;
    if(wake){wakeAgain=true;return;}
    wake=true;void enqueue(async()=>{await apply(await call({mode:'resume'}));}).finally(()=>{
      wake=false;
      if(wakeAgain){wakeAgain=false;refresh();}
    });
  };
  start.onclick=()=>void enqueue(async()=>{
    if(confirmedEnd){await finish(confirmedEnd);return;}
    if(!handle){
      setState('preparing','preparing');
      const prepared=await openCrypto(uid);
      if(!active()){await prepared.close();return;}
      handle=prepared;
    }
    const data=await call({mode:'resume'});
    if(['queued','active'].includes(data?.status)||data?.room?.status==='ended')await apply(data);
    else {
      requestId ??= crypto.randomUUID();
      await apply(await call({mode:'start',requestId,durationMinutes:15}));
    }
    if(active()&&!unsubscribe&&!finalRoomId)unsubscribe=watchMembership(refresh,()=>signal('bad'));
  });
  cancel.onclick=()=>void enqueue(async()=>{if(requestId)await apply(await call({mode:'cancel',requestId}));});
  end.onclick=()=>void enqueue(async()=>{
    if(!room||!session)return;
    // Transport remains active until the last outgoing request settles.
    await optimistic?.drain();
    if(!active())return;
    await apply(await call({mode:'end',roomId:room.roomId}));
  });
  confirm.onclick=()=>void enqueue(async()=>{if(session){await session.confirmPeer(verifyInput.value);verifyInput.value='';signal('ready');}});
  if(moderate)for(const [button,op] of [[report,'report'],[block,'block']])button.onclick=()=>void enqueue(async()=>{
    if(!room||!session)return;
    await optimistic?.drain(); if(!active())return;
    await moderate({roomId:room.roomId,operationId:crypto.randomUUID(),action:op,...(op==='report'?{reason:'other'}:{})});
    await apply(await call({mode:'resume'}));
  });
  form.onsubmit=event=>{
    event.preventDefault();
    if(active()&&state==='active'&&!needsConfirmation&&!spinning&&optimistic?.submit(input.value)){
      input.value='';input.focus();
    }
  };
  setState('idle');
  return () => {
    if(disposed)return;
    disposed=true;clearTimeout(deadlineTimer);unsubscribe?.();unsubscribe=null;
    host.remove();anchor.removeAttribute('data-structural-chat-active');if(savedHidden)savedHidden.hidden=wasHidden;
    const closing=closeTransport();
    void Promise.allSettled([closing,tail]).then(()=>handle?.close()).catch(()=>{});
  };
}
