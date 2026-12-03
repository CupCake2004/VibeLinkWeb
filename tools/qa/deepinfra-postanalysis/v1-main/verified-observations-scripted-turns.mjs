const roleOk=role=>role==='P1'||role==='P2';

export function scriptedTurn(plan,seen,role){
 if(!roleOk(role)||!Array.isArray(plan)||!plan.length||!Array.isArray(seen)||
    plan.some(x=>!roleOk(x?.role)||typeof x.text!=='string'||!x.text||x.text.trim()!==x.text))return {state:'waiting'};
 if(seen.length>plan.length||seen.some((x,i)=>x?.role!==plan[i].role||x.text!==plan[i].text))
  return {state:'mismatch'};
 if(seen.length===plan.length)return {state:'complete'};
 const next=plan[seen.length];
 return {state:next.role===role?'mine':'partner',index:seen.length,role:next.role,text:next.text};
}

export function guardedScriptedSend(turn,draft,key,pendingKey){
 if(turn.state!=='mine')return {allowed:false,code:turn.state};
 if(key===pendingKey)return {allowed:false,code:'pending'};
 if(draft!==turn.text)return {allowed:false,code:'draft-mismatch'};
 return {allowed:true};
}

// QA guide only: inspect the text already visible in this tab, never persist
// or export it. The user still sends through the existing E2EE composer.
export function mountScriptedTurns({document,guide,role,getState}){
 const tip=document.createElement('p'), fill=document.createElement('button');
 tip.setAttribute('role','status');
 fill.type='button';fill.textContent='Pune replica exactă în chat';
 guide.append(tip,fill);
 let submitted=null;
 const read=()=>{
  const s=getState(), chat=document.querySelector('#local-chat-view'), input=chat?.querySelector('#message-input');
  if(!chat?.getClientRects().length||!input||!s?.slot||!s?.ids?.length||!s.messages)
   return {turn:{state:'waiting'},input};
  const peer=role==='P1'?'P2':'P1';
  const bubbles=[...chat.querySelectorAll('#messages-area > .message-bubble')];
  const seen=bubbles.map(x=>({role:x.classList.contains('msg-me')&&!x.classList.contains('msg-partner')?role:
   x.classList.contains('msg-partner')&&!x.classList.contains('msg-me')?peer:null,text:x.textContent}));
  const turn=scriptedTurn(s.messages,seen,role);
  return {turn,input,key:s.ids.at(-1)+':'+turn.index};
 };
 const texts={waiting:'Așteaptă asocierea camerei.',complete:'Toate replicile sunt în chat. Așteaptă confirmarea testului în ambele file.',
  mismatch:'Replicile afișate nu coincid cu scenariul. Nu retrimite și nu încheia.',
  pending:'Replica este în curs de confirmare. Nu o trimite din nou.',
  'draft-mismatch':'Textul nu coincide exact. Folosește „Pune replica exactă în chat”, apoi Trimite.'};
 const update=()=>{
  const {turn,key}=read(), pending=turn.state==='mine'&&key===submitted;
  fill.hidden=turn.state!=='mine'||pending;
  if(pending)tip.textContent=texts.pending;
  else if(turn.state==='mine'){
   if(!tip.textContent?.startsWith('Textul nu coincide')&&!tip.textContent?.startsWith('Replica exactă este'))
    tip.textContent='Este rândul profilului '+role+'.';
  }else if(turn.state==='partner')tip.textContent='Așteaptă replica din profilul '+turn.role+'.';
  else tip.textContent=texts[turn.state]??'';
 };
 fill.addEventListener('click',()=>{
  const {turn,input,key}=read();
  if(turn.state!=='mine'||key===submitted){update();return;}
  input.value=turn.text;
  input.dispatchEvent(new Event('input',{bubbles:true}));
  input.focus();
  tip.textContent='Replica exactă este în câmp. Apasă tu Trimite.';
 });
 function guard(event){
  const hit=event.target?.closest?.(event.type==='keydown'?'#message-input':'#send-btn');
  if(!hit||event.type==='keydown'&&(event.key!=='Enter'||event.isComposing))return;
  const {turn,input,key}=read();
  const decision=guardedScriptedSend(turn,input?.value,key,submitted);
  if(decision.allowed){submitted=key;return;}
  event.preventDefault();event.stopImmediatePropagation();
  tip.textContent=decision.code==='partner'?'Acum trimite profilul '+turn.role+', nu acesta.':
   texts[decision.code]??'Așteaptă confirmarea camerei.';
 }
 document.addEventListener('click',guard,{capture:true});
 document.addEventListener('keydown',guard,{capture:true});
 update();
 return update;
}
