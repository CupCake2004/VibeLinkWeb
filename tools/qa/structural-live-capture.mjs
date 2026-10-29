// Explicit opt-in QA instrumentation for the real controller. RAM only.
// No transport, credential, body, ID, UID or absolute-date export.
import {deriveE2eeLocalFacts} from '../../frontend/analysis/e2ee-ephemeral-facts.mjs';
import {aggregateEightCenterObservations} from '../../frontend/analysis/eight-center-contract.mjs';
import {formatEightCenterObservation} from '../../frontend/analytics/analytics.observations.mjs';
import {minimizeStructuralTrace,referenceStructuralTrace} from './structural-arithmetic-reference.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function structuralQaRequested(locationLike=globalThis.location){
 const p=new URLSearchParams(locationLike?.search??'');
 return ['localhost','127.0.0.1'].includes(locationLike?.hostname)&&p.get('conversationV2Pilot')==='1'&&
  p.get('e2eePilot')==='1'&&p.get('structuralQa')==='1';
}
export function createStructuralLiveCapture({onChange=()=>{}}={}){
 let state=null,generation=0;
 const notify=()=>onChange(state?structuredClone(state.proof):null);
 function matches(uid,roomId){return state?.uid===uid&&state?.roomId===roomId;}
 function reset(){generation++;state=null;notify();}
 function fail(code){if(state){state.proof.error=code;state.proof.complete=false;}notify();}
 return{
  reset,fail,
  failFor({uid,roomId},code){if(matches(uid,roomId))fail(code);},
  start({uid,room,serverConfirmed,qaAcknowledged}){
   if(!qaAcknowledged||!uid||!room?.roomId||room.encryptionMode!=='e2ee-v1'||!serverConfirmed||
    room.participants?.length!==2||!room.participants.includes(uid))throw Error('qa-confirmed-test-room-required');
   generation++;state={uid,roomId:room.roomId,generation,proof:{schemaVersion:1,kind:'real-app-structural-qa-1',
    captureId:crypto.randomUUID(),complete:false,error:null,trace:[],observations:null,
    source:{path:'real-ChatV2Controller-to-encrypted-store',qaAcknowledged:true,serverConfirmedRoom:true,
     clock:'message-client-send-timestamps',absoluteDatesExported:false,clockSynchronizationVerified:false,
     noReadingOrAvailabilityInference:true},checks:{realApplication:true,realSendTimestamps:true,unmodifiedTimestamps:true,
     bothRolesObserved:false,burstObserved:false,independentComparison:false,encryptedFinalization:false,
     transcriptUnavailable:false,analyticsReciprocity:false,analyticsRhythm:false},
    productScoresEnabled:false,interpretationAccepted:false}};notify();
  },
  observe({uid,roomId,messages}){
   if(!matches(uid,roomId))return;
   try{
    const facts=deriveE2eeLocalFacts({roomId,ownerUid:uid,messages}),trace=minimizeStructuralTrace(messages,uid),expected=referenceStructuralTrace(trace);
    if(!same(expected.reciprocity,facts.structuralObservations.reciprocity)||!same(expected.rhythm,facts.structuralObservations.rhythm))throw Error();
    const p=state.proof;p.trace=trace;p.observations=structuredClone(facts.structuralObservations);
    p.checks.bothRolesObserved=expected.reciprocity.bothSpeakersObserved;
    p.checks.burstObserved=Math.max(expected.reciprocity.self.largestMessageBurst,expected.reciprocity.partner.largestMessageBurst)>1;
    p.checks.independentComparison=true;notify();
   }catch(_){fail('qa-structural-comparison-failed');}
  },
  ending({uid,roomId}){
   if(!matches(uid,roomId))return null;const current=state,epoch=generation;
   return async({facts,remainingMessages})=>{
    if(state!==current||generation!==epoch)return;
    const p=current.proof;
    if(p.error||facts?.status!=='factual-only'||!same(facts.structuralObservations,p.observations)||remainingMessages!==0){fail('qa-finalization-mismatch');return;}
    p.checks.encryptedFinalization=true;p.checks.transcriptUnavailable=true;
    // Exercise the same typed aggregation as Analytics, without exporting a room ID.
    const a=aggregateEightCenterObservations([facts]);
    if(a.centers.find(c=>c.id==='reciprocity').observations.selfMessages!==p.observations.reciprocity.self.messages){fail('qa-aggregation-mismatch');return;}
    notify();
   };
  },
  async verifyAnalytics({uid,store,center,language,visibleText}){
   const current=state,epoch=generation;
   if(!current||uid!==current.uid||!['reciprocity','rhythm'].includes(center)||!current.proof.checks.encryptedFinalization)throw Error('qa-finalization-required');
   if(typeof store?.listFacts!=='function')throw Error('qa-local-storage-unavailable');
   const facts=await store.listFacts();if(state!==current||generation!==epoch)throw Error('qa-account-changed');
   const own=facts.find(f=>f.roomId===current.roomId);
   if(!own||!same(own.structuralObservations,current.proof.observations))throw Error('qa-retained-summary-mismatch');
   const view=aggregateEightCenterObservations(facts).centers.find(c=>c.id===center),expected=formatEightCenterObservation(view,language);
   if(!visibleText.includes(expected))throw Error('qa-analytics-display-mismatch');
   current.proof.checks[center==='reciprocity'?'analyticsReciprocity':'analyticsRhythm']=true;
   current.proof.complete=!current.proof.error&&Object.values(current.proof.checks).every(Boolean);notify();
   return current.proof.complete;
  },
  get proof(){return state?structuredClone(state.proof):null;},
 };
}

export function mountStructuralQaCapture(controller,{getAuthenticatedUid,locationLike=globalThis.location}={}){
 if(!structuralQaRequested(locationLike))throw Error('loopback-QA-only');
 const panel=document.createElement('details');panel.id='structural-qa-panel';
 panel.style.cssText='position:fixed;right:12px;bottom:12px;z-index:9000;width:min(380px,92vw);max-height:70vh;overflow:auto;background:#172538;color:#fff;border:1px solid #b370dd;border-radius:9px;padding:12px;font:13px system-ui';
 const title=document.createElement('summary');title.textContent='QA factuală — Reciprocitate / Ritm';panel.append(title);
 const label=document.createElement('label'),ack=document.createElement('input');ack.type='checkbox';ack.id='structural-qa-ack';
 label.append(ack,document.createTextNode(' Camera curentă conține numai mesaje fictive de test; permit captura metadatelor locale.'));panel.append(label);
 const status=document.createElement('p');status.id='structural-qa-status';status.setAttribute('role','status');
 const output=document.createElement('pre');output.id='structural-qa-proof';output.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto';
 const capture=createStructuralLiveCapture({onChange:p=>{output.textContent=JSON.stringify(p,null,2);
  status.textContent=p?(p.error?'FAIL: '+p.error:p.complete?'PASS: aritmetică, finalizare criptată și Analytics verificate; fără interpretare.':
   `${p.trace.length} mesaje; finalizare: ${p.checks.encryptedFinalization?'da':'în așteptare'}; Analytics R/R: ${p.checks.analyticsReciprocity}/${p.checks.analyticsRhythm}.`):'Captură nepornită; nu sunt păstrate mesaje sau chei.';}});
 const control=(id,text,action)=>{const b=document.createElement('button');b.type='button';b.id=id;b.textContent=text;b.style.cssText='margin:5px;padding:7px';
  b.onclick=async()=>{try{await action();}catch(e){status.textContent='QA: '+e.message;}};panel.append(b);return b;};
 const owner=()=>{const uid=getAuthenticatedUid?.();if(!uid||uid!==controller.uid)throw Error('qa-account-changed');return uid;};
 control('structural-qa-start','Pornește captura în camera QA',()=>{
  const uid=owner();capture.start({uid,room:controller.room,serverConfirmed:controller.roomServerConfirmed,qaAcknowledged:ack.checked});
  const messages=(controller.conversationMessages??[]).map(m=>({id:m.id,roomId:controller.roomId,senderUid:m.senderId,body:m.text,sentAtMs:m.createdAtMs}));
  capture.observe({uid,roomId:controller.roomId,messages});
  ack.checked=false;
  panel.open=false; // Keep the instrumentation from covering the real send UI.
 });
 control('structural-qa-analytics','Verifică centrul structural afișat în Analytics',async()=>{
  const uid=owner(),root=document.querySelector('#analytics-view #conversation-analytics');
  if(!root||root.closest('.view-section')?.classList.contains('hidden'))throw Error('qa-open-Analytics-first');
  const center=['reciprocity','rhythm'].find(c=>root.querySelector(`[data-center="${c}"][aria-pressed="true"]`));
  if(!center)throw Error('qa-select-Reciprocity-or-Rhythm');
  await capture.verifyAnalytics({uid,store:controller.localCrypto?.contentStore,center,
   language:window.LanguageProvider?.currentLang==='en'?'en':'ro',visibleText:root.querySelector('#analytics-center-note')?.textContent??''});
 });
 control('structural-qa-export','Exportă dovada QA fără text',()=>{
  owner();const p=capture.proof;if(!p)throw Error('qa-no-capture');
  const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download='vibelink-real-structural-qa.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 const reset=capture.reset;capture.reset=()=>{ack.checked=false;reset();};
 panel.append(status,output);document.body.append(panel);capture.reset();
 // A UI host may detach/reattach the app page. This RAM-only metadata must not
 // be cleared by that transient pagehide; account changes still reset it and
 // every export/async completion rechecks its owner. No storage is added.
 return capture;
}
