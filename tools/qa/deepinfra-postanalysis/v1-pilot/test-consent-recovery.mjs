// Offline: stubbed callable/SDK, no credentials, cloud writes or model calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createPilotDirectClient,pilotRoomSource} from '../../../../frontend/analysis/direct-base/pilot/client.mjs';
import {DIRECT_QA_UIDS} from '../../../../frontend/analysis/direct-base/pilot/gate.mjs';
import {openEncryptedConversation} from '../../../../frontend/crypto/encrypted-conversation-session.mjs';
import {fingerprint} from '../../../../frontend/analysis/direct-base/browser-demo/controller.mjs';
import ro from '../../../../frontend/analysis/direct-base/pilot/consent-copy.ro.mjs';
import en from '../../../../frontend/analysis/direct-base/pilot/consent-copy.en.mjs';

globalThis.location=new URL('http://127.0.0.1:5501/?directPilot=1&conversationV2Pilot=1&e2eePilot=1');
const uid=DIRECT_QA_UIDS[0],roomId='qa_consent_recovery_0001';
const initial={audience:uid,role:'P1',roomId,fixtureId:roomId,revision:1,snapshotDigest:'a'.repeat(64),state:'pending'};
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r;});return{promise,resolve};}
function fixture(overrides={}){
 let saved=structuredClone(initial),current=true;
 const calls=[],states=[],counts={key:0,reserve:0,list:0,remember:0};
 const store={session:async()=>structuredClone(saved),deliveryKey:async()=>{counts.key++;return'public-test-key';},reserve:async()=>{counts.reserve++;return true;},remember:async b=>{counts.remember++;saved=b;},get:async()=>null,...overrides.store};
 const contentStore={directApp:store,list:async()=>{counts.list++;return[{id:'message_0001',senderUid:uid,body:'Un exemplu fictiv.',sentAtMs:1000}];}};
 const invoke=overrides.invoke|| (async d=>{calls.push(d);if(d.action==='setup')return{ready:true,policy:'direct-qa-external-fiction-1',approvalId:'offline-only'};if(d.action==='consent')return{state:'pending'};throw Error('unexpected-call-'+d.action);});
 const client=createPilotDirectClient({uid,contentStore,invoke,isCurrent:()=>current,onChange:s=>states.push(s)});
 return{client,store,contentStore,calls,states,counts,ownerChanged:()=>{current=false;},setBinding:b=>{saved=b;}};
}
test('restores only own metadata, without transcript, key creation, consent or generation',async()=>{
 const f=fixture();assert.deepEqual(await f.client.restoreConsent(),initial);
 assert.equal(f.states[0].reason,'pilot-consent-binding-restored');assert.equal(f.states[0].recovered,true);
 assert.equal(f.client.mayStart(),false);assert.deepEqual(f.calls,[]);
 assert.deepEqual(f.counts,{key:0,reserve:0,list:0,remember:0});
});
test('explicit consent after restore sends original digest through setup/consent only',async()=>{
 const f=fixture();await f.client.restoreConsent();assert.equal((await f.client.grant()).state,'pending');
 assert.deepEqual(f.calls.map(c=>c.action),['setup','consent']);
 assert.equal(f.calls[1].digest,initial.snapshotDigest);assert.equal(f.calls[1].roomId,roomId);
 assert.equal(f.calls[1].spki,'public-test-key');assert.equal(f.calls[1].fictional,true);assert.equal(f.calls[1].external,true);
 assert.equal(f.counts.reserve,0);await assert.rejects(f.client.start(),/pilot-no-snapshot/);
});
test('missing or cancelled metadata never authorizes consent or a fresh generation',async()=>{
 for(const b of [null,{...initial,state:'cancelled'}]){const f=fixture();f.setBinding(b);
  assert.equal(await f.client.restoreConsent(),null);await assert.rejects(f.client.grant(),/pilot-no-snapshot/);
  assert.equal(f.client.mayStart(),false);assert.deepEqual(f.calls,[]);
 }
});
test('rejects foreign account, room/fixture mismatch, revision, role and malformed digest',async()=>{
 for(const change of [{audience:DIRECT_QA_UIDS[1]},{fixtureId:'foreign_fixture'},{revision:2},{role:'P3'},{snapshotDigest:'bad'}]){
  const f=fixture();f.setBinding({...initial,...change});await assert.rejects(f.client.restoreConsent(),/pilot-consent-binding-invalid/);assert.deepEqual(f.calls,[]);assert.deepEqual(f.states,[]);
 }
});
test('owner change or detach during local restoration cannot expose metadata',async()=>{
 for(const stop of ['ownerChanged','detach']){const d=deferred(),f=fixture({store:{session:()=>d.promise}}),p=f.client.restoreConsent();
  if(stop==='detach')f.client.detach();else f.ownerChanged();d.resolve(initial);
  assert.equal(await p,null);assert.deepEqual(f.states,[]);assert.deepEqual(f.calls,[]);
 }
});
test('owner change while setup awaits prevents key access and consent transmission',async()=>{
 const d=deferred(),calls=[],f=fixture({invoke:async v=>{calls.push(v.action);return d.promise;}});
 await f.client.restoreConsent();const p=f.client.grant();f.ownerChanged();d.resolve({ready:true});
 assert.equal(await p,null);assert.deepEqual(calls,['setup']);assert.equal(f.counts.key,0);
});
test('owner change while delivery key awaits prevents consent transmission',async()=>{
 const d=deferred(),entered=deferred(),f=fixture({store:{deliveryKey:async()=>{entered.resolve();return d.promise;}}});
 await f.client.restoreConsent();const p=f.client.grant();await entered.promise;f.ownerChanged();d.resolve('test-key');
 assert.equal(await p,null);assert.deepEqual(f.calls.map(v=>v.action),['setup']);
});
test('late restoration cannot replace a freshly captured snapshot',async()=>{
 const d=deferred(),f=fixture({store:{session:()=>d.promise}}),restoring=f.client.restoreConsent();
 const captured=await f.client.capture({roomId,room:{participants:DIRECT_QA_UIDS,encryptionMode:'e2ee-v1'}});
 d.resolve({...initial,snapshotDigest:'b'.repeat(64)});assert.equal(await restoring,null);
 assert.equal(f.client.mayStart(),true);await f.client.grant();assert.equal(f.calls.at(-1).digest,captured.binding.snapshotDigest);
});
test('setup unavailability is not mislabeled as an unended room; no dispatch is consumed',async()=>{
 for(const [ready,error]of [[{state:'unavailable',reason:'pilot-setup-incomplete'},'pilot-setup-incomplete'],[{ready:false,state:'pending'},'pilot-room-not-ended'],[{},'pilot-readiness-unavailable']]){
  const calls=[],f=fixture({invoke:async d=>{calls.push(d.action);return ready;}});
  const b=await f.client.capture({roomId,room:{participants:DIRECT_QA_UIDS,encryptionMode:'e2ee-v1'}});await f.client.submit(b);
  await assert.rejects(f.client.start(),new RegExp(error));assert.deepEqual(calls,['ready']);assert.equal(f.counts.reserve,0);assert.equal(f.client.mayStart(),true);
 }
});
test('runtime restores metadata but keeps generation disabled without a RAM snapshot',async()=>{
 const s=await readFile('frontend/analysis/direct-base/pilot/runtime.mjs','utf8');
 assert(s.includes('void action(()=>client.restoreConsent())()'));
 assert(s.includes("r?.state!=='pending'||!client.mayStart()"));
 assert(s.includes("if(!check.checked)throw Error('pilot-explicit-consent-required')"));
 assert.deepEqual(Object.keys(ro).sort(),Object.keys(en).sort());
});
function peer(index){
 const localUid=DIRECT_QA_UIDS[index],otherUid=DIRECT_QA_UIDS[1-index],messages=new Map(),hooks={};let remote;
 const client={registerHook:(name,fn)=>{hooks[name]=fn;},receiveIncomingEnvelopes:async()=>{},stopRelaySubscription(){},
  async send(target,text,options){assert.equal(target,otherUid);assert(Number.isSafeInteger(options.timestamp));const messageId='qa_message_'+String(++networkId).padStart(4,'0');
   await remote.hooks.onMessageDecrypted({messageId,senderId:localUid,content:text,timestamp:options.timestamp});
   return{messageId,timestamp:options.timestamp+700,recipientDeviceCount:1};
  }};
 const store={async put(room,id,m){messages.set(id,{id,...m});},async list(){return[...messages.values()].sort((a,b)=>a.sentAtMs-b.sentAtMs||a.id.localeCompare(b.id));}};
 const localCrypto={transportReady:true,client,contentStore:store,relay:{bindRoom(){},clearRoom(){},subscribe(){return()=>{};},async markDelivered(){}},async preparePeerIdentity(){return{state:{needsConfirmation:false},async assertReady(){}};},async pruneSentContent(){}};
 return{uid:localUid,localCrypto,store,hooks,connect:p=>{remote=p;}};
}
let networkId=0;
test('both ends store the original envelope time despite a different SDK server receipt time',async()=>{
 const a=peer(0),b=peer(1);a.connect(b);b.connect(a);const room={roomId,participants:DIRECT_QA_UIDS,encryptionMode:'e2ee-v1'};
 const one=await openEncryptedConversation({uid:a.uid,room,localCrypto:a.localCrypto,onMessages(){}});
 const two=await openEncryptedConversation({uid:b.uid,room,localCrypto:b.localCrypto,onMessages(){}});
 try{const first=await one.send('Text fictiv din primul cont.');await two.send('Răspuns fictiv din al doilea cont.');
  const ma=await a.store.list(),mb=await b.store.list();assert.deepEqual(ma,mb);
  assert.equal(first.timestamp,ma.find(m=>m.id===first.messageId).sentAtMs+700);
  const sa=pilotRoomSource({room,roomId,messages:ma}).sourceTemplate,sb=pilotRoomSource({room,roomId,messages:mb}).sourceTemplate;
  assert.equal(await fingerprint(sa),await fingerprint(sb));
  // Reproduce the old receipt-time mismatch without changing any historical data.
  const old=structuredClone(sa);old.messages.find(m=>m.id===first.messageId).sentAtMs=first.timestamp;
  assert.notEqual(await fingerprint(old),await fingerprint(sb));
 }finally{await one.close();await two.close();}
});
test('the pinned bundled SDK supports timestamp options and distinguishes relay receipt time',async()=>{
 const s=await readFile('frontend/vendor/open-e2ee-10.1.0/conversation-e2ee.mjs','utf8');
 assert(s.includes('async send(e,r,n){return this.sendWithContext(e,r,n,this.ctx,void 0)}'));
 assert(s.includes('this.cipher.encrypt(e,o,{...n,clientMessageId:l'));
 assert(s.includes('f=n.timestamp??Date.now()'));assert(s.includes('c=y.serverTimestamp'));
});
