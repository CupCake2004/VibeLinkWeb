import {auth,db} from '../../../login/firebase-config.js';
import {doc,getDocFromServer,onSnapshot} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
import {signInWithEmailAndPassword,setPersistence,browserSessionPersistence,signOut} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';
import {openLocalConversationStore} from '../../../crypto/local-conversation-store.mjs';
import {ChatV2Controller} from '../../../home/chat-v2.script.js';
import {createDirectAppClient} from './client.mjs';
import {fingerprint,sha} from '../browser-demo/controller.mjs';
import {directEmulatorConfig} from './gate.mjs';
import {projectAccountAnalysis} from '../../indicators/structural-window.mjs';
import {REQUIRED_CONVERSATIONS} from '../../indicators/window.mjs';
import {loadFactualOverview} from '../../../analytics/analytics.factual.mjs';
import {analyticsV1Mode,analyticsV1RhythmEnabled} from '../../../analytics/analytics.v1.mjs';
import {readDemonstratedSummary} from '../../indicators/demonstrated-observations-v1.mjs';
import {finishConversationForAnalysis} from '../../../crypto/finalize-structural-conversation.mjs';
import ro from './copy.ro.mjs';import en from './copy.en.mjs';
import directRo from '../copy.ro.mjs';import directEn from '../copy.en.mjs';
import demoRo from '../browser-demo/copy.ro.mjs';import demoEn from '../browser-demo/copy.en.mjs';
await import('../../../themes/language_manager.script.js');
const config=directEmulatorConfig();if(!config)throw Error('direct-main-emulator-required');
const observationsOnly=config.observationsOnly===true;
const deviceObservations=observationsOnly&&config.deviceObservations===true;
if(observationsOnly&&(analyticsV1Mode(location,config)!=='emulator'||new URLSearchParams(location.search).has('analyticsV1Pilot')||
 new URLSearchParams(location.search).has('analyticsV1IntegratedQa')))throw Error('observation-mode-requires-unscored-emulator-analytics');
const deviceFixtures=deviceObservations?await import('/__device-observations/fixtures.mjs'):null;
const retainDeviceIntervals=deviceObservations&&analyticsV1RhythmEnabled(location,config);
const lp=window.LanguageProvider;Object.assign(lp.translations.ro,ro,directRo,demoRo);Object.assign(lp.translations.en,en,directEn,demoEn);lp.currentLang='ro';
const t=k=>lp.getText('main_direct_'+k),make=(tag,text,parent)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(parent)parent.append(e);return e;};
for(const path of ['home/home.css','home/chat.css','analytics/analytics.style.css','analysis/direct-base/browser-demo/demo.css','analysis/direct-base/main-app/main.css']){const l=make('link');l.rel='stylesheet';l.href='/frontend/'+path;document.head.append(l);}
document.body.dataset.directEmulator='true';document.body.classList.add('loaded');
const home=document.querySelector('#home-view'),analytics=document.querySelector('#analytics-view');
async function loadHTML(path){const text=await fetch('/frontend/'+path).then(r=>r.text()),parsed=new DOMParser().parseFromString(text,'text/html');for(const e of parsed.querySelectorAll('script,link'))e.remove();return parsed.body.innerHTML;}
home.innerHTML=await loadHTML('home/home.html');analytics.innerHTML=await loadHTML('analytics/analytics.html');
const {initAnalytics,disposeAnalytics}=await import('../../../analytics/analytics.script.js');
document.querySelector('.app-header').replaceChildren();const header=document.querySelector('.app-header');make('strong',t('banner'),header);
const label=make('label',t('identity')+' ',header),identity=make('select',undefined,label);identity.id='direct-identity';
for(const p of config.identities){const o=make('option',p.role,identity);o.value=p.role;}
const panel=make('section');panel.className='direct-main-controls';home.prepend(panel);
make('p',deviceObservations?'Mesaje fictive. Regulile rulează în acest browser înainte de ștergere. Niciun apel la model; transportul mesajelor este simulat.':t('boundary'),panel);
const row=make('div',undefined,panel);row.className='direct-main-actions';const fixture=make('select',undefined,row);fixture.id='direct-fixture';fixture.setAttribute('aria-label',t('fixture'));
for(const f of config.fixtures){const o=make('option',f.id+' · '+f.language.toUpperCase(),fixture);o.value=f.id;}
const scenario=make('select',undefined,row);scenario.id='direct-scenario';scenario.setAttribute('aria-label',lp.getText('demo_scenario'));for(const [value,key]of [['normal','normal'],['missing','missing'],['invalid','invalid'],['changed','changed']]){const o=make('option',t(key),scenario);o.value=value;}
scenario.hidden=observationsOnly;
const b=(key,id)=>{const e=make('button',t(key),row);e.type='button';e.id=id;return e;};
const start=b('start','direct-start'),end=b('end','direct-end'),open=b('analytics','direct-open'),erase=b('delete','direct-delete'),check=b('check','direct-check');
const stateNode=make('p','',panel);stateNode.id='direct-state';stateNode.role='status';stateNode.setAttribute('aria-live','polite');
const diagnostics=make('pre','',panel);diagnostics.id='direct-diagnostics';
let store=null,client=null,room=null,uid=null,role=null,epoch=0,state='pending',reason=null,stopRoom=null,channel=null,syncing=false;
async function post(path,data,authenticated=true,signal){const headers={'Content-Type':'application/json','X-Direct-Nonce':config.nonce};if(authenticated){const user=auth.currentUser;if(!user)throw Error('direct-no-identity');headers.Authorization='Bearer '+await user.getIdToken();}const r=await fetch('/__direct/'+path,{method:'POST',headers,body:JSON.stringify(data),signal}),v=await r.json();if(!r.ok){const e=Error(v.error);if(v.details)e.details=v.details;throw e;}return v;}
function stateText(){
 if(observationsOnly)return ({pending:'Conversația nu este încă finalizată.',complete:'Rezumatul cu observații este salvat criptat.',
  unavailable:'Rezumatul cu observații nu este disponibil.',cancelled:'Rezumat local șters.'})[state]??t(state);
 return reason==='no-replay-for-snapshot'?t('no_replay'):t(state)+(reason?' · '+reason:'');
}
function publish(change){state=change.state;reason=change.reason;stateNode.textContent=stateText();stateNode.dataset.state=state;open.disabled=!['complete','partial'].includes(state);window.dispatchEvent(new CustomEvent('vibelink:direct-state'));if(!syncing&&['complete','partial','cancelled'].includes(state))channel?.postMessage({event:'direct-state-changed'});}
function route(page){const isAnalytics=page==='analytics';home.classList.toggle('hidden',isAnalytics);analytics.classList.toggle('hidden',!isAnalytics);for(const n of document.querySelectorAll('.nav-action'))n.classList.toggle('active',n.dataset.page===page);history.replaceState(null,'','#'+page);if(isAnalytics)initAnalytics();else disposeAnalytics();}
const runtime={stateText,async personal(){const binding=await store?.directApp.session();if(!binding||binding.audience!==auth.currentUser?.uid)return null;return store.directApp.get(binding.roomId);},
 readAccountFactsPage:({cursor,generation})=>post('getConversationAnalysisPageV2',{cursor,generation}),
 readAccountReciprocityPage:data=>post('getConversationReciprocityPageV1',data),
 readAccountSemanticQaRoom:({roomId},signal)=>post('readSemanticQaRoom',{roomId},true,signal),
 async analysisWindow(){
  const owner=uid,local=store,current=epoch,isCurrent=()=>epoch===current&&owner===auth.currentUser?.uid&&local===store;
  if(!owner||!local||!isCurrent())return null;
  const progress=await loadFactualOverview(async(cursor,generation)=>{
   if(!isCurrent())throw Error('account-changed');
   return post('getConversationAnalysisPageV2',{cursor,generation});
  });
  if(!isCurrent())return null;
  const facts=progress.roomIds.length===REQUIRED_CONVERSATIONS?await Promise.all(progress.roomIds.map(id=>local.getFacts(id).catch(()=>null))):[];
  if(!isCurrent())return null;
  return projectAccountAnalysis(progress,facts.filter(Boolean));
 },
 async conversationCommand(name,data){if(name!=='endConversationV2')throw Error('direct-command-not-implemented');return post('end',data);}};
globalThis.__VIBELINK_DIRECT_RUNTIME__=runtime;
function renderMessages(source){const area=document.querySelector('#messages-area');area.replaceChildren();for(const m of source.messages){const bubble=make('div',m.parts.map(p=>p.text).join(''),area);bubble.className='message-bubble '+(m.author===role?'msg-me':'msg-partner');bubble.dataset.originalId=m.id;bubble.dataset.author=m.author;}area.scrollTop=0;}
async function readDeviceTerminal(roomId){
 const timeout=AbortSignal.timeout(3500),absent=new Promise(resolve=>timeout.addEventListener('abort',()=>resolve(null),{once:true}));
 const snap=await Promise.race([getDocFromServer(doc(db,'conversation_sessions',roomId)).catch(()=>null),absent]);
 const data=snap?.exists()&&!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites?snap.data():null;
 return data?.status==='ended'&&data.deviceObservations===true?{...data,roomId}:null;
}
async function finalizeDeviceRoom({roomId,owner,ownerStore,current,terminal}){
 // Use the same confirmed writer as the ordinary encrypted chat.
 if(terminal)await finishConversationForAnalysis({uid:owner,room:terminal,serverConfirmed:true,
  isCurrent:current,localCrypto:ownerStore,retainIntervals:retainDeviceIntervals});
 else if(current())await ownerStore.retainOnlyRoom(null,undefined,undefined,{discardUnconfirmed:true});
 const facts=await ownerStore.getFacts(roomId).catch(()=>null);
 if(current())publish({state:readDemonstratedSummary(facts?.demonstrated,{roomId,owner})?'complete':'unavailable'});
}
async function bindRoom(material){
 const ownerEpoch=epoch,ownerStore=store,owner=uid,ownerClient=client;room=material;fixture.value=material.fixtureId;scenario.value=material.scenario;fixture.disabled=true;scenario.disabled=true;
 if(deviceObservations&&(material.deviceObservations!==true||material.observationsOnly!==true||
  material.externalAllowed!==false||material.developmentOnly!==true))throw Error('device-room-mode-mismatch');
 const source=deviceObservations?deviceFixtures.deviceFixtureSource(material.fixtureId,material.startedAtMs):material.sourceTemplate;
 const bindings=deviceObservations?source.messages.map(m=>({storageId:m.id,original:m})):material.messageBindings;
 const current=()=>ownerEpoch===epoch&&uid===owner&&auth.currentUser?.uid===owner;
 const writes=(async()=>{for(const binding of bindings){const m=binding.original;await ownerStore.put(material.roomId,binding.storageId,{body:m.parts.map(p=>p.text).join(''),senderUid:material.participants.find(p=>material.roles[p]===m.author),sentAtMs:m.sentAtMs});}})();
 const finishDevelopmentRoom=deviceObservations?async roomId=>finalizeDeviceRoom({roomId,owner,ownerStore,current,
  terminal:await readDeviceTerminal(roomId)}):observationsOnly?async roomId=>{
  let proof=null;
  try{
   const {binding}=await ownerClient.capture({room:material,roomId});
   if(!current())throw Error('observation-owner-changed');
   const signal=AbortSignal.timeout(2500),timedOut=new Promise(a=>signal.addEventListener('abort',()=>a(null),{once:true}));
   const result=await Promise.race([timedOut,post('readDemonstratedRoom',{roomId,snapshotDigest:binding.snapshotDigest},true,signal)]);
   if(current())proof=readDemonstratedSummary(result,{roomId,owner});
  }catch{/* Unavailable observations must not prevent erasure. */}
  await ownerStore.finishRoom(roomId,null,proof);
  if(current())publish({state:proof?'complete':'unavailable'});
 }:null;
 ChatV2Controller.bindDirectDevelopment({uid,room:material,contentStore:ownerStore,client:observationsOnly?null:ownerClient,drain:writes,finishDevelopmentRoom,onClosed:()=>{stopRoom?.();stopRoom=null;document.body.classList.remove('direct-room-open');room=null;start.disabled=false;end.disabled=true;fixture.disabled=false;scenario.disabled=false;}});
 await writes;if(ownerEpoch!==epoch)return;renderMessages(source);document.body.classList.add('direct-room-open');start.disabled=true;end.disabled=false;
 document.querySelector('#chat-options-btn').textContent='⋮';document.querySelector('#message-input').disabled=true;document.querySelector('#send-btn').disabled=true;
 const snapshotDigest=deviceObservations?await sha(JSON.stringify(['device-observations-v1',material.roomId,material.revision])):
  await fingerprint(material.sourceTemplate);
 await ownerStore.directApp.remember({roomId:material.roomId,fixtureId:material.fixtureId,revision:material.revision,audience:uid,role,snapshotDigest,state:'pending'},()=>ownerEpoch===epoch);
 stopRoom?.();stopRoom=onSnapshot(doc(db,'conversation_sessions',material.roomId),s=>{
  if(ownerEpoch===epoch&&!s.metadata.fromCache&&s.data()?.status==='ended'&&ChatV2Controller.roomId===material.roomId)ChatV2Controller.closeView('Conversație încheiată în emulator.',true);
 });
}
function makeClient(current){const own=uid;return createDirectAppClient({uid,role,contentStore:store,
 invoke:data=>observationsOnly?Promise.reject(Error('observation-qa-no-replay')):post('invoke',data),isCurrent:()=>epoch===current&&auth.currentUser?.uid===own,onState:publish});}
async function switchIdentity(next){
 const current=++epoch;client?.detach();channel?.close();channel=null;stopRoom?.();stopRoom=null;window.dispatchEvent(new CustomEvent('vibelink:direct-owner'));disposeAnalytics();
 document.querySelector('#direct-personal-result')?.remove();ChatV2Controller.cleanupRoom();document.body.classList.remove('direct-room-open');room=null;
 const oldStore=store;store=null;uid=null;role=null;diagnostics.textContent='';open.disabled=true;start.disabled=true;end.disabled=true;
 await Promise.allSettled([ChatV2Controller.pendingRoomFinalization,ChatV2Controller.pendingRoomDrain]);oldStore?.close();await signOut(auth);
 const credentials=await post('login',{role:next},false);await signInWithEmailAndPassword(auth,credentials.email,credentials.password);if(current!==epoch)return;
 uid=auth.currentUser.uid;role=next;sessionStorage.setItem('direct-main-role',role);identity.value=role;
 const includeWindowTiming=!deviceObservations&&(analyticsV1Mode(location,config)!=='emulator'||analyticsV1RhythmEnabled(location,config));
 store=await openLocalConversationStore(uid,{includeWindowTiming});client=makeClient(current);
 if(!observationsOnly){channel=new BroadcastChannel('vibelink-direct-'+uid);channel.onmessage=()=>{if(epoch!==current)return;syncing=true;void client.recover().finally(()=>{syncing=false;});};}
 publish({state:'pending'});document.querySelector('#user-greeting').textContent='Salut, '+role+' · identitate în emulator';document.querySelector('#online-count').textContent='2 QA';
 const analysisOnly=location.hash==='#analytics'&&new URLSearchParams(location.search).get('directReplayDetails')!=='1';
 let binding=await store.directApp.session();
 if(deviceObservations&&binding?.audience===uid){
  const owner=uid,ownerStore=store,isCurrent=()=>current===epoch&&owner===auth.currentUser?.uid&&ownerStore===store;
  const terminal=await readDeviceTerminal(binding.roomId);
  // A reload may discover the end; never reopen old messages or recreate a
  // deleted card. The store's durable claim makes this idempotent.
  if(terminal&&isCurrent())await finalizeDeviceRoom({roomId:binding.roomId,owner,ownerStore,current:isCurrent,terminal});
 }
 const material=observationsOnly?(analysisOnly?null:await post('latest',{})):
  analysisOnly&&binding?.state!=='pending'?null:binding?await post('room',{roomId:binding.roomId}):await post('latest',{});
 if(material){if(!binding&&!observationsOnly){binding={roomId:material.roomId,fixtureId:material.fixtureId,revision:material.revision,audience:uid,role,snapshotDigest:await fingerprint(material.sourceTemplate),state:'pending'};await store.directApp.remember(binding);}if(material.status==='active')await bindRoom(material);else if(!analysisOnly&&!observationsOnly)await client.recover();}
 if(!room){start.disabled=false;fixture.disabled=false;scenario.disabled=false;}end.disabled=!room;route(location.hash==='#analytics'?'analytics':'home');
}
async function action(fn){try{await fn();}catch(e){publish({state:'unavailable',reason:e.message});}}
start.onclick=()=>action(async()=>{if(room)return;start.disabled=true;client?.detach();client=makeClient(epoch);const latest=await post('latest',{});const material=latest?.status==='active'&&latest.fixtureId===fixture.value&&latest.scenario===scenario.value?latest:await post('start',{fixtureId:fixture.value,scenario:scenario.value});publish({state:'pending'});await bindRoom(material);});
document.querySelector('#connect-now-btn').onclick=()=>start.click();
end.onclick=()=>action(async()=>{await ChatV2Controller.endSession();await ChatV2Controller.pendingRoomFinalization;});
open.onclick=()=>route('analytics');
check.onclick=()=>action(async()=>{diagnostics.textContent=JSON.stringify(await client.inspect(),null,2);});
erase.onclick=()=>action(async()=>{window.dispatchEvent(new CustomEvent('vibelink:direct-owner'));
 if(observationsOnly){
  const binding=await store.directApp.session();if(room||binding?.audience!==uid)throw Error('observation-delete-requires-ended-local-room');
  await store.deleteRoomFacts(binding.roomId);publish({state:'cancelled'});
 }else await client.erase();
 diagnostics.textContent=JSON.stringify(await client.inspect(),null,2);
});
identity.onchange=()=>action(()=>switchIdentity(identity.value));
for(const n of document.querySelectorAll('.nav-action'))if(['home','analytics'].includes(n.dataset.page))n.addEventListener('click',()=>route(n.dataset.page));else n.hidden=true;
analytics.querySelector('[data-app-page="home"]').onclick=()=>route('home');analytics.querySelector('[data-app-page="discovery"]').hidden=true;
for(const n of document.querySelectorAll('#search-drawer,#search-overlay,#open-search-button,.more-section,#overlay-container')){n.hidden=true;n.inert=true;}
window.addEventListener('pagehide',()=>{client?.detach();channel?.close();disposeAnalytics();store?.close();});
await setPersistence(auth,browserSessionPersistence);await switchIdentity(sessionStorage.getItem('direct-main-role')||'P1');
