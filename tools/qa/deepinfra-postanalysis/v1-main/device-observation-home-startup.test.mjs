// Isolate the real Home module and real QA audit. Firebase SDK, DOM and the
// ChatV2Controller attachment are in-memory stubs; no external request exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
import {request} from 'node:http';
import {createContext,SourceTextModule,SyntheticModule,runInContext} from 'node:vm';
import {accounts,cloudOrigin,functions,markers,lines,MODE,ORIGIN,TRIAL,WINDOW_MS} from './device-observation-live-scenario.mjs';
import {createDeviceObservationDiagnosticServer} from './device-observation-live-server-diagnostic.mjs';
import {DEVICE_OBSERVATIONS_QA_QUERY} from '../../../../frontend/app/structural-cloud-qa.mjs';

const fromRoot=path=>readFile(new URL('../../../../'+path,import.meta.url),'utf8');
const [home,audit,structural,pilot,example]=await Promise.all([
 fromRoot('frontend/home/home.script.js'),
 readFile(new URL('./device-observation-live-audit-diagnostic.js',import.meta.url),'utf8'),
 fromRoot('frontend/app/structural-cloud-qa.mjs'),
 fromRoot('frontend/app/conversation-pilot.mjs'),
 readFile(new URL('./structural-cloud-config.example.json',import.meta.url),'utf8').then(JSON.parse),
]);
function exactlyOnce(source,from,to){
 assert.equal(source.split(from).length,2,'candidate source no longer matches Home');
 return source.replace(from,to);
}
// Run the fixed client verbatim; revert only the two guard edits in memory
// to preserve an executable regression control without modifying the archive.
const beforeGuard=exactlyOnce(exactlyOnce(home,'import { structuralQaOrigin, deviceObservationsCloudQaRequested }',
 'import { structuralQaOrigin }'),
 'if (!CHAT_V2_UI_ENABLED || !uid || deviceObservationsCloudQaRequested()) return;',
 'if (!CHAT_V2_UI_ENABLED || !uid) return;');

async function simulate(source,{device=true,role='P1',roomTest=false}={}){
 const authObservers=[],attempted=[],forwarded=[];
 let dashboard,timeSelectionOpened=false;
 const noop=()=>{};
 const connectButton={};
 const launch={cloneNode:()=>connectButton,parentNode:{replaceChild:noop}};
 const greeting={textContent:''};
 const storage=new Map();
 const location=new URL(ORIGIN+'/frontend/app/app.html'+(device?DEVICE_OBSERVATIONS_QA_QUERY:
  '?conversationV2Pilot=1&e2eePilot=1&structuralOnlineQa=1&onlineAnalysisQa=1'));
 const cx=createContext({location,URL,URLSearchParams,Headers,Request,atob,navigator:{},addEventListener:noop,
  document:{body:{dataset:{}},getElementById:key=>({
   'connect-now-btn':launch,'user-greeting':greeting,
   'device-live-audit-config':{textContent:JSON.stringify({cloudOrigin,functions,markers,runKey:'offline'})},
  }[key]??null),querySelector:()=>null,querySelectorAll:()=>[]},
  window:{},XMLHttpRequest:class{open(){}send(){}},setTimeout:noop,console:{warn:noop},
  sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  fetch:async url=>{forwarded.push(url);return {status:200};},
 });
 const js=body=>new SourceTextModule(body,{context:cx});
 const fake=entries=>new SyntheticModule(Object.keys(entries),function(){
  for(const [name,value] of Object.entries(entries))this.setExport(name,value);
 },{context:cx});
 const simple=names=>fake(Object.fromEntries(names.split(' ').map(name=>[name,noop])));
 const qa=js(structural);
 await qa.link(()=>{throw Error('unexpected QA config dependency');});
 await qa.evaluate();
 const at=Date.now();
 await qa.namespace.loadStructuralQaConfig(location,async()=>({ok:true,json:async()=>({
  ...example,mode:device?MODE:example.mode,trialId:device?TRIAL:example.trialId,accounts,
  startsAtMs:at-1000,expiresAtMs:at-1000+WINDOW_MS,appCheckSiteKey:'a'.repeat(40),
  firebase:{...example.firebase,apiKey:'AIza'+'a'.repeat(35)},
 })}));
 assert.equal(qa.namespace.deviceObservationsCloudQaRequested(location),device);
 runInContext(audit,cx);
 const sdk='https://www.gstatic.com/firebasejs/10.11.1/firebase-';
 const call=async(name,data={},headers={})=>{
  attempted.push(name);
  await cx.fetch(cloudOrigin+'/'+name,{method:'POST',body:JSON.stringify({data}),headers});
  return {data:{schemaVersion:1,entries:[]}};
 };
 const modules=new Map([
  ['../login/firebase-config.js',fake({app:{},auth:{},db:{}})],
  ['../app/structural-cloud-qa.mjs',qa],
  ['../app/conversation-pilot.mjs?v=20261009-home-module-recovery',js(pilot)],
  ['./chat.script.js',fake({ChatController:{}})],
  [sdk+'firestore.js',simple('doc onSnapshot getDoc setDoc updateDoc serverTimestamp arrayUnion')],
  [sdk+'auth.js',fake({beforeAuthStateChanged:noop,signOut:noop,updateProfile:noop,
   onAuthStateChanged:(_auth,fn)=>authObservers.push(fn)})],
  [sdk+'database.js',simple('getDatabase ref get onValue onDisconnect set remove push serverTimestamp')],
  [sdk+'functions.js',fake({getFunctions:()=>({}),httpsCallable:(_f,name)=>data=>call(name,data)})],
 ]);
 const entry=new SourceTextModule(source,{context:cx,importModuleDynamically:async name=>{
  assert.equal(name,'./chat-v2.script.js?v=20261018-assisted-head1');
  const chat=fake({ChatV2Controller:{init:fn=>{dashboard=fn;},openTimeSelection:()=>{timeSelectionOpened=true;}}});
  await chat.link(()=>{throw Error('unexpected chat stub dependency');});
  await chat.evaluate();
  return chat;
 }});
 await entry.link(name=>{
  assert(modules.has(name),'unstubbed dependency: '+name);return modules.get(name);
 });
 await entry.evaluate();
 assert.equal(authObservers.length,1);
 await authObservers[0]({uid:accounts.find(a=>a.role===role).uid,displayName:role,emailVerified:true});
 assert.match(greeting.textContent,new RegExp(role));
 const snapshot=()=>({attempted:[...attempted],forwarded:[...forwarded],counts:{...cx.__VIBELINK_DEVICE_LIVE_AUDIT_DIAGNOSTIC__()}});
 if(roomTest)return {snapshot,proof:()=>({audit:cx.__VIBELINK_DEVICE_LIVE_AUDIT__(),categories:cx.__VIBELINK_DEVICE_LIVE_AUDIT_DIAGNOSTIC__()}),
  fakeRecovery:()=>call('getConversationE2eeRecoveryStatePilot',{},{
   Authorization:'test-auth-present','X-Firebase-AppCheck':'test-appcheck-present'}),
  fakeChooseDuration:async()=>{
   connectButton.onclick();assert.equal(timeSelectionOpened,true);
   return call('startConversationE2eePilot',{durationMinutes:15});
  }};
 const startup=snapshot();
 dashboard();
 const returned=snapshot();
 // Control: the diagnostic still forwards an in-scope function and blocks
 // an unlisted one. This invokes only the in-memory transport above.
 await call('resumeConversationV2');
 await assert.rejects(call('syntheticUnlistedCallable'),/egress-blocked/);
 return {startup,returned,control:snapshot()};
}

test('regression control reproduces one unlisted history call before the chat is opened',async()=>{
 for(const role of ['P1','P2']){
  const r=await simulate(beforeGuard,{role});
  assert.deepEqual(r.startup.attempted,['getConversationHistoryV2']);
  assert.deepEqual(r.startup.forwarded,[]);
  assert.equal(r.startup.counts.unlistedCallable,1);
  assert.equal(Object.values(r.startup.counts).reduce((a,b)=>a+b,0),1);
  assert.deepEqual(r.returned.attempted,['getConversationHistoryV2','getConversationHistoryV2']);
 }
});

test('applied guard suppresses optional Home history in this mode, even on return, without expanding the allowlist',async()=>{
 const fixed=await simulate(home);
 assert.deepEqual(fixed.startup.attempted,[]);
 assert.deepEqual(fixed.returned.attempted,[]);
 assert.equal(fixed.returned.counts.unlistedCallable,0);
 assert.deepEqual(fixed.control.forwarded,[cloudOrigin+'/resumeConversationV2']);
 assert.equal(fixed.control.counts.unlistedCallable,1);
 const other=await simulate(home,{device:false});
 assert.deepEqual(other.startup.attempted,['getConversationHistoryV2']);
 assert.deepEqual(other.returned.attempted,['getConversationHistoryV2','getConversationHistoryV2']);
});

test('both corrected Home startups let the real QA harness reach confirmed room and own-inbox checks',async()=>{
 const at=Date.now(), config={...example,mode:MODE,trialId:TRIAL,accounts,startsAtMs:at-1000,
  expiresAtMs:at-1000+WINDOW_MS,appCheckSiteKey:'a'.repeat(40),firebase:{...example.firebase,apiKey:'AIza'+'a'.repeat(35)}};
 const roomId='qa_one_mock_room', checked=[], roles=['P1','P2'];
 const h=createDeviceObservationDiagnosticServer({config,enable:async role=>({email:role,password:'synthetic-test-only'}),
  verifyRoom:async (id,status)=>{checked.push([id,status]);return id===roomId&&status==='active';},now:()=>at});
 const listener=h.server.listen(0,'127.0.0.1');await once(listener,'listening');
 const wire=(role,action,data)=>new Promise((resolve,reject)=>{
  const path=new URL(h.entries[role]).pathname+'/'+action;
  const req=request({hostname:'127.0.0.1',port:listener.address().port,path,method:data?'POST':'GET',
   headers:{Host:'127.0.0.1:5542',Origin:ORIGIN,'Sec-Fetch-Site':'same-origin',
    ...(data?{'Content-Type':'application/json'}:{})}},res=>{
   let body='';res.setEncoding('utf8');res.on('data',item=>{body+=item;});
   res.on('end',()=>resolve({status:res.statusCode,body}));
  });
  req.on('error',reject);req.end(data?JSON.stringify(data):undefined);
 });
 const state=async role=>JSON.parse((await wire(role,'state')).body);
 try{
  const profiles=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
  const clients=new Map();
  const record=(role,data)=>wire(role,'record',{...data,...clients.get(role).proof()});
  for(const [i,role] of roles.entries()){
   assert.equal((await wire(role,'access',{profile:profiles[i],appCheck:true})).status,200);
   const client=await simulate(home,{role,roomTest:true});clients.set(role,client);
   assert.deepEqual(client.snapshot().attempted,[]);
   await client.fakeRecovery();
   assert.equal((await record(role,{step:'ready'})).status,204);
  }
  for(const role of roles){
   await clients.get(role).fakeChooseDuration();
   assert.equal((await record(role,{step:'room',roomId})).status,204);
  }
  assert.deepEqual(checked,[[roomId,'active']]);
  assert.equal((await state('P1')).lines,null);
  for(const role of roles){
   assert.equal((await record(role,{step:'firestore',roomReadable:true,inboxReadable:true})).status,204);
   assert.equal(h.evidence[role].diagnostics.blocked,0);
  }
  for(const role of roles){
   assert.deepEqual((await state(role)).lines,lines);
   assert.deepEqual(clients.get(role).snapshot().attempted,['getConversationE2eeRecoveryStatePilot','startConversationE2eePilot']);
  }
  assert.equal(h.failure(),null);
 }finally{h.abort();listener.close();}
});
