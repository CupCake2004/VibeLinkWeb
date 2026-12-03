import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {once} from 'node:events';
import {request} from 'node:http';
import {accounts,lines,markers,PROJECT,APP_ID,ORIGIN,MODE,TRIAL,WINDOW_MS,cloudOrigin,functions,PRIOR_CHAT_TRIAL,PRIOR_CHAT_EXPIRY} from './device-observation-live-scenario.mjs';
import {createDeviceObservationLiveServer,safeDeviceAudit,safeDeviceResult} from './device-observation-live-server.mjs';
import {deviceGrantWrites} from './device-observation-live-cloud.mjs';
import {finishDeviceObservationsOnline} from '../../../../frontend/analysis/indicators/device-observations-online-qa.mjs';
import * as rules from '../../../../functions/postanalysis-adaptive/attributed-facts-qa.mjs';
import {validateStructuralQaConfig,recordStructuralQaRoom,deviceObservationQaRoom,
 DEVICE_OBSERVATIONS_QA_QUERY,VERIFIED_OBSERVATIONS_QA_PAIR,verifiedObservationsCloudQaRequested,structuralQaTimingAllowed} from '../../../../frontend/app/structural-cloud-qa.mjs';

const example=JSON.parse(await readFile(new URL('./structural-cloud-config.example.json',import.meta.url),'utf8'));
const at=1700000000000, pair=accounts.map(a=>a.uid), roomId='qa_live_only_one', config={
 ...example,schemaVersion:1,mode:MODE,trialId:TRIAL,accounts,startsAtMs:at,expiresAtMs:at+WINDOW_MS,
 firebase:{...example.firebase,apiKey:'AIza'+'x'.repeat(35)},appCheckSiteKey:'dummy_'.repeat(8),
};
const room={roomId,participants:pair,encryptionMode:'e2ee-v1',schemaVersion:2,mode:'anonymous',status:'ended',
 startedAtMs:at+100,endedAtMs:at+1100,messageCount:2,encryptedMessageCount:2,contentRevision:2};
const auditCode=await readFile(new URL('./device-observation-live-audit.js',import.meta.url),'utf8');
const diagnosticCode=await readFile(new URL('./device-observation-live-audit-diagnostic.js',import.meta.url),'utf8');
const ready={fetch:3,xhr:1,beacon:0,socket:0,relay:0,relay200:0,ack200:0,recovery200:1,authAndAppCheck:1,blocked:0};
const sent={...ready,relay:1,relay200:1,ack200:1};
const local=codes=>({messages:0,exactFields:true,noText:true,encrypted:true,codes});

test('device live QA has its own exact host, pair, ledger limit and no server-observation or timing mode',()=>{
 assert.equal(validateStructuralQaConfig(config,at).firebase.projectId,PROJECT);
 assert.equal(validateStructuralQaConfig(config,at).firebase.appId,APP_ID);
 for(const patch of [{accounts:accounts.map((a,i)=>({...a,uid:VERIFIED_OBSERVATIONS_QA_PAIR[i]}))},{expiresAtMs:at+WINDOW_MS+1},{observationResumeQa:true}])
  assert.throws(()=>validateStructuralQaConfig({...config,...patch},at),/invalid-structural/);
 const map=new Map(), storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 const loc=new URL(ORIGIN+'/frontend/app/app.html'+DEVICE_OBSERVATIONS_QA_QUERY), opt={config,storage,loc,now:at+100};
 const who=accounts[0].uid;
 recordStructuralQaRoom(who,{...room,status:'active'},opt);
 assert.equal(deviceObservationQaRoom(who,roomId,opt).owner,who);
 assert.equal(deviceObservationQaRoom(who,roomId,{...opt,loc:new URL('https://example.net'+loc.search)}),null);
 assert.equal(deviceObservationQaRoom(who,roomId,{...opt,now:config.expiresAtMs}),null);
 assert.equal(verifiedObservationsCloudQaRequested(loc,config,at+100),false);
 assert.equal(structuralQaTimingAllowed(who,roomId,opt),false);
 assert.throws(()=>recordStructuralQaRoom(who,{...room,roomId:'second_room_x',status:'active'},opt),/room-limit/);
});

test('online room proof derives the code locally, binds it to P2 and fails closed on unavailable or altered source metadata',async()=>{
 const messages=lines.map(({text},i)=>({id:'live_msg_'+i,roomId,body:text,senderUid:pair[i],sentAtMs:at+150+i}));
 for(const [i,owner] of pair.entries()){
  const admission={project:PROJECT,owner,roomId,participants:pair,startsAtMs:at,expiresAtMs:at+WINDOW_MS};
  const tryRoom=async(header,source=messages)=>{
   let erased=false,result;
   const contentStore={finishRoom:async(id,semantic,resolve)=>{
    assert.equal(id,roomId);assert.equal(semantic,null);
    result=await resolve(source);erased=true;
   }};
   await finishDeviceObservationsOnline({admission,roomId,owner,contentStore,isCurrent:()=>!erased,
    readTerminal:async (...args)=>{assert.deepEqual(args,[roomId]);return header;},loadRules:async()=>rules});
   assert.equal(erased,true);return result;
  };
  assert.deepEqual(await tryRoom(room),{version:1,owner,roomId,codes:i?['offered-choice']:[]});
  assert.equal(await tryRoom(room,[]),null);
  assert.equal(await tryRoom({...room,encryptedMessageCount:1}),null);
  assert.equal(await tryRoom({...room,participants:[pair[0],'stranger']}),null);
 }
});

test('network instrumentation permits the encrypted relay and blocks plaintext, misleading fields and the old callable',async()=>{
 const transmitted=[],storage=new Map();
 class XHR{open(){} send(){transmitted.push('xhr');}}
 const context={URL,URLSearchParams,Request,Headers,atob,XMLHttpRequest:XHR,
  navigator:{},location:{href:ORIGIN},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  fetch:async url=>{transmitted.push(url);return {status:200};},
  document:{getElementById:()=>({textContent:JSON.stringify({cloudOrigin,functions,markers,runKey:at})})}};
 runInNewContext(auditCode,context);
 await context.fetch(cloudOrigin+'/getConversationE2eeRecoveryStatePilot',{headers:{Authorization:'test','X-Firebase-AppCheck':'test'}});
 const payload={data:{roomId,envelope:{ciphertext:'A'.repeat(48),messageType:'ciphertext',deliveryClass:'user-visible',contentKind:'message'}}};
 const relay=cloudOrigin+'/sendConversationE2eeEnvelopePilot';
 await context.fetch(relay,{body:JSON.stringify(payload)});
 await context.fetch(cloudOrigin+'/acknowledgeConversationE2eeEnvelopePilot',{body:'{}'});
 assert(safeDeviceAudit(context.__VIBELINK_DEVICE_LIVE_AUDIT__(),{sent:true}));
 await assert.rejects(context.fetch(ORIGIN+'/local',{body:'text=paper%20lantern'}),/egress-blocked/);
 await assert.rejects(context.fetch(cloudOrigin+'/getVerifiedConversationObservationsQaV1'),/egress-blocked/);
 await assert.rejects(context.fetch(relay,{body:JSON.stringify({data:{...payload.data,text:'unexpected'}})}),/non-encrypted-envelope/);
 const wrapped={data:{...payload.data,envelope:{...payload.data.envelope,ciphertext:Buffer.from(lines[0].text).toString('base64')}}};
 await assert.rejects(context.fetch(relay,{body:JSON.stringify(wrapped)}),/plaintext-in-envelope/);
 assert.equal(transmitted.length,3);
 assert.equal(context.__VIBELINK_DEVICE_LIVE_AUDIT__().blocked,4);
});

test('offline diagnostic distinguishes two different block reasons from a CSP denial without retaining request data',async()=>{
 const forwarded=[],storage=new Map();
 function load(){
  const listeners={};
  class XHR{open(){} send(){}}
  const context={URL,URLSearchParams,Request,Headers,atob,XMLHttpRequest:XHR,
   navigator:{},location:{href:ORIGIN},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
   addEventListener:(name,fn)=>{listeners[name]=fn;},
   fetch:async url=>{forwarded.push(url);return {status:200};},
   document:{getElementById:()=>({textContent:JSON.stringify({cloudOrigin,functions,markers,runKey:at})})}};
  runInNewContext(diagnosticCode,context);
  return {context,listeners};
 }
 const {context,listeners}=load();
 await context.fetch(cloudOrigin+'/getConversationE2eeRecoveryStatePilot',{headers:{Authorization:'test-auth-marker','X-Firebase-AppCheck':'test-check-marker'}});
 const envelope={ciphertext:'A'.repeat(48),messageType:'ciphertext',deliveryClass:'user-visible',contentKind:'message'};
 await context.fetch(cloudOrigin+'/sendConversationE2eeEnvelopePilot',{body:JSON.stringify({data:{roomId,envelope}})});
 await context.fetch(cloudOrigin+'/acknowledgeConversationE2eeEnvelopePilot');
 assert(safeDeviceAudit(context.__VIBELINK_DEVICE_LIVE_AUDIT__(),{sent:true}));
 await assert.rejects(context.fetch(cloudOrigin+'/SyntheticOutOfScope'),/egress-blocked/);
 await assert.rejects(context.fetch(ORIGIN+'/local',{body:'text=paper%20lantern'}),/egress-blocked/);
 listeners.securitypolicyviolation({effectiveDirective:'connect-src',disposition:'enforce',blockedURI:'do-not-record-this-uri'});
 listeners.securitypolicyviolation({effectiveDirective:'connect-src',disposition:'report',blockedURI:'report-only'});
 assert.equal(forwarded.length,3);
 const reloaded=load().context;
 const audit=reloaded.__VIBELINK_DEVICE_LIVE_AUDIT__();
 assert.equal(audit.blocked,2);
 assert.equal(audit.relay200,1);
 assert.equal(audit.ack200,1);
 assert.equal(safeDeviceAudit(audit,{sent:true}),null);
 assert.deepEqual({...reloaded.__VIBELINK_DEVICE_LIVE_AUDIT_DIAGNOSTIC__()},
  {plaintextMarker:1,forbiddenIntegration:0,unlistedCallable:1,invalidEnvelope:0,
   invalidEnvelopeEncoding:0,plaintextInEnvelope:0,cspConnectBlocked:1});
 const stored=[...storage.values()].join('');
 assert(!/(test-auth-marker|test-check-marker|SyntheticOutOfScope|paper.lantern|do-not-record-this-uri|qa_live_only_one)/i.test(stored));
});

test('grant changes are four CAS-bound writes and cleanup rejects drift, without old observation-control writes',()=>{
 const old=pair.flatMap(uid=>[0,1].map(()=>({uid,schemaVersion:1,enabled:false,trialId:PRIOR_CHAT_TRIAL,expiresAtMs:PRIOR_CHAT_EXPIRY})));
 const current=old.map((value,i)=>({value,updateTime:'time'+i}));
 const expiresAtMs=at+WINDOW_MS, writes=deviceGrantWrites(old,current,expiresAtMs);
 assert.equal(writes.length,4);
 assert(writes.every(x=>/\/conversation_(v2|e2ee)_pilots\//.test(x.update.name)&&x.currentDocument.updateTime));
 assert.deepEqual(deviceGrantWrites(old,current,expiresAtMs,true),[]);
 const activated=current.map(r=>({...r,value:{...r.value,enabled:true,trialId:TRIAL,expiresAtMs}}));
 assert.equal(deviceGrantWrites(old,activated,expiresAtMs,true).length,4);
 activated[0].value={...activated[0].value,trialId:'other'};
 assert.throws(()=>deviceGrantWrites(old,activated,expiresAtMs,true),/grant-drift/);
});

test('local attended server requires both peers, exact role attribution and a different visit on reload',async()=>{
 const calls=[], h=createDeviceObservationLiveServer({config,enable:async role=>({email:role,password:'synthetic-test-only'}),
  verifyRoom:async (...args)=>{calls.push(args);return true;},now:()=>at+1});
 const l=h.server.listen(0,'127.0.0.1');await once(l,'listening');
 const get=path=>new Promise((resolve,reject)=>{
  const req=request({hostname:'127.0.0.1',port:l.address().port,path,headers:{Host:'127.0.0.1:5542'}},res=>{
   let body='';res.setEncoding('utf8');res.on('data',v=>body+=v);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));
  });req.on('error',reject);req.end();
 });
 const send=(role,path,body)=>new Promise((resolve,reject)=>{
  const req=request({hostname:'127.0.0.1',port:l.address().port,path:new URL(h.entries[role]).pathname+'/'+path,method:'POST',
   headers:{Host:'127.0.0.1:5542',Origin:ORIGIN,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'}},
   res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});
  req.on('error',reject);req.end(JSON.stringify(body));
 });
 const visit='11111111-1111-4111-8111-111111111111',next='22222222-2222-4222-8222-222222222222';
 try{
  const appPath='/frontend/app/app.html'+DEVICE_OBSERVATIONS_QA_QUERY;
  assert.equal((await get(appPath)).status,412);
  assert.equal(safeDeviceResult('P1',local(['offered-choice'])),null);
  assert.equal(safeDeviceResult('P2',local(null)),null);
  for(const [role,profile] of [['P1',visit],['P2',next]]){
   assert.equal(await send(role,'access',{profile,appCheck:true}),200);
   assert.equal(await send(role,'record',{step:'ready',audit:ready}),204);
  }
  const app=await get(appPath), head=app.body.indexOf('id="device-live-audit-config"'), entry=app.body.indexOf('app.entry.mjs');
  assert.equal(app.status,200);assert(head>=0&&head<entry);
  assert(!app.headers['content-security-policy'].includes('getVerifiedConversationObservationsQaV1'));
  for(const role of ['P1','P2'])assert.equal(await send(role,'record',{step:'room',roomId}),204);
  assert.deepEqual(calls,[[roomId,'active']]);
  const state=async role=>JSON.parse((await get(new URL(h.entries[role]).pathname+'/state')).body);
  assert.equal((await state('P1')).lines,null);
  assert.equal(await send('P1','record',{step:'matched',messages:2,audit:sent}),409);
  assert.equal(await send('P1','record',{step:'firestore',roomReadable:true,inboxReadable:true}),204);
  assert.equal((await state('P1')).lines,null);
  assert.equal(await send('P2','record',{step:'firestore',roomReadable:true,inboxReadable:true}),204);
  assert.deepEqual((await state('P1')).lines,lines);
  // Only the blocked counter changes, matching the visible Chrome counters.
  const reported={...sent,fetch:226,xhr:0,beacon:1,recovery200:2,authAndAppCheck:2};
  assert.equal(await send('P2','record',{step:'matched',messages:2,audit:{...reported,blocked:2}}),409);
  assert.equal((await state('P2')).matched,false);
  assert.equal(await send('P2','record',{step:'matched',messages:2,audit:reported}),204);
  assert.equal((await state('P2')).matched,true);
  assert.equal(await send('P1','record',{step:'matched',messages:2,audit:sent}),204);
  assert.equal(await send('P1','record',{step:'sealed',visit,audit:sent,local:local(['offered-choice'])}),409);
  for(const [role,codes] of [['P1',[]],['P2',['offered-choice']]]){
   assert.equal(await send(role,'record',{step:'sealed',visit,audit:sent,local:local(codes)}),204);
  }
  for(const [role,codes] of [['P1',[]],['P2',['offered-choice']]]){
   assert.equal(await send(role,'record',{step:'reload',visit,audit:sent,local:local(codes)}),409);
   assert.equal(await send(role,'record',{step:'reload',visit:next,audit:sent,local:local(codes)}),204);
  }
  assert.equal(await h.result,true);
 }finally{h.abort();l.close();}
});
