import ro from '../../../frontend/analysis/postanalysis.copy.ro.mjs';
import en from '../../../frontend/analysis/postanalysis.copy.en.mjs';
import {openLocalConversationStore} from '../../../frontend/crypto/local-conversation-store.mjs';
import {createPreparedPostanalysisClient} from '../../../frontend/analysis/postanalysis-client.prepared.mjs';
if(new URL(location.href).searchParams.get('postanalysisFlow')==='2'){
 if(!window.LanguageProvider)await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/frontend/themes/language_manager.script.js';s.onload=resolve;s.onerror=reject;document.head.append(s);});
 const lp=window.LanguageProvider;Object.assign(lp.translations.ro,ro);Object.assign(lp.translations.en,en);const text=k=>lp.getText('pa_'+k);
 const section=document.createElement('section'),h=document.createElement('h2'),note=document.createElement('p'),status=document.createElement('p'),pre=document.createElement('pre');section.id='postanalysis-flow-2';
 h.textContent=text('title');note.textContent=text('note');status.textContent=text('ready');const buttons={};
 for(const k of ['run','close','receive','revoke']){const b=document.createElement('button');b.textContent=text(k);buttons[k]=b;section.append(b);}
 section.prepend(h,note,status);section.append(pre);document.body.append(section);
 const session=await(await fetch('/qa/session')).json(),f=session.fixture,stores={},clients={};let receipt=null;
 const invoke=uid=>async data=>{const r=await fetch('/qa/invoke',{method:'POST',headers:{'Content-Type':'application/json','X-QA-Nonce':session.nonce},body:JSON.stringify({uid,data})}),v=await r.json();if(!r.ok)throw Error(v.error?.reason||'controlled-test-failed');return v;};
 for(const uid of ['qa_alice','qa_bob']){stores[uid]=await openLocalConversationStore(uid);clients[uid]=createPreparedPostanalysisClient({uid,vault:stores[uid],invoke:invoke(uid),isCurrent:()=>true,onState:s=>status.textContent=text(s.replaceAll('-','_'))});}
 async function run(detach){for(const b of Object.values(buttons))b.disabled=true;try{
  for(const uid of Object.keys(stores))for(const m of f.messages)await stores[uid].put(f.roomId,m.id,{body:m.text,senderUid:m.author,sentAtMs:m.sentAtMs});
  // Authenticated local vault records are independently read in both QA clients.
  const snapshots={};for(const uid of Object.keys(stores))snapshots[uid]=(await stores[uid].list(f.roomId)).map(m=>({id:m.id,author:m.senderUid,text:m.body,sentAtMs:m.sentAtMs}));
  await clients.qa_alice.consent(f.roomId,true,snapshots.qa_alice);const consent=await clients.qa_bob.consent(f.roomId,true,snapshots.qa_bob);
  receipt={consentRevision:consent.revision};buttons.revoke.disabled=false;
  await fetch('/qa/end',{method:'POST',headers:{'Content-Type':'application/json','X-QA-Nonce':session.nonce},body:JSON.stringify({uid:'qa_alice',data:{roomId:f.roomId}})});
  for(const s of Object.values(stores))await s.finishRoom(f.roomId); // Normal existing erasure; never await the model here.
  const running=clients.qa_alice.run({...f,messages:snapshots.qa_alice,ended:true,consentRevision:consent.revision});
  if(detach)setTimeout(()=>clients.qa_alice.detach(),100);
  let a;try{a=await running;}catch(e){if(!detach)throw e;}
  const b=await clients.qa_bob.receive(f.roomId);if(detach)a=await clients.qa_alice.receive(f.roomId);
  const facts=await stores.qa_alice.getFacts(f.roomId),counts=await(await fetch('/qa/session')).json();
  receipt={mode:session.mode,providerCallsSimulated:counts.simulatedCalls,paidCalls:0,contractComplete:a.analysis.status==='complete',bothDelivered:a.audience==='qa_alice'&&b.audience==='qa_bob'&&a.snapshotDigest===b.snapshotDigest,erasedMessages:(await stores.qa_alice.list(f.roomId)).length===0&&(await stores.qa_bob.list(f.roomId)).length===0,encryptedReload:!!await stores.qa_alice.getPostanalysis(f.roomId),centers:[...new Set(a.analysis.cells.map(c=>c.center)),'reciprocity','rhythm'],structuralObservations:facts.structuralObservations,semanticCorrectness:'NOT-MEASURED',scoresEnabled:false,consentRevision:consent.revision};
  pre.textContent=JSON.stringify(receipt,null,2);buttons.revoke.disabled=false;
 }catch(e){status.textContent=text('unavailable');pre.textContent=e.message;}}
 buttons.run.onclick=()=>run(false);buttons.close.onclick=()=>run(true);buttons.revoke.disabled=true;
 buttons.receive.onclick=async()=>{try{const a=await clients.qa_alice.receive(f.roomId),b=await clients.qa_bob.receive(f.roomId),counts=await(await fetch('/qa/session')).json();receipt={recovery:true,aliceStatus:a?.status,bobStatus:b?.status,bothDelivered:a?.status==='candidate-only'&&a.audience==='qa_alice'&&b.audience==='qa_bob'&&a.snapshotDigest===b.snapshotDigest,aliceOwnCells:a.analysis?.cells?.length,bobOwnCells:b.analysis?.cells?.length,participantScoped:a.audience==='qa_alice'&&b.audience==='qa_bob',simulatedCalls:counts.simulatedCalls,paidCalls:0,semanticCorrectness:'NOT-MEASURED',consentRevision:a.consentRevision};pre.textContent=JSON.stringify(receipt,null,2);buttons.revoke.disabled=!receipt.bothDelivered;}catch(e){pre.textContent=e.message;}};
 buttons.revoke.onclick=async()=>{const r=await clients.qa_alice.revoke(f.roomId,receipt.consentRevision);pre.textContent=JSON.stringify({revocation:r,localErased:await stores.qa_alice.getPostanalysis(f.roomId)===null,semanticCorrectness:'NOT-MEASURED'},null,2);};
 section.scrollIntoView();
}
