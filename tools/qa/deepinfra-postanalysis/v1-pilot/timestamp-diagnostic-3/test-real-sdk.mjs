// Focused OFFLINE diagnostic. Real installed SDK 10.1.0 and cryptography,
// synthetic Firestore/mailbox/identities only. No browser, cloud or model calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createSignalProtocolClient} from '../../../../e2ee/node_modules/@open-e2ee/signal-protocol-sdk/dist/client/compose.js';
import {inMemoryStore} from '../../../../e2ee/node_modules/@open-e2ee/signal-protocol-sdk/dist/local/store/memory/index.js';
import {createCompositeIdentityV1,compositeIdentitiesEqual,evaluateContactIdentityCandidate} from '../../../../e2ee/node_modules/@open-e2ee/signal-protocol-sdk/dist/keys/index.js';
import {generateCompositeSafetyNumber} from '../../../../e2ee/node_modules/@open-e2ee/signal-protocol-sdk/dist/safety/index.js';
import {createPeerIdentityVerifier} from '../../../../../frontend/crypto/e2ee-peer-identity.mjs';
import {createProtocolRetention} from '../../../../../frontend/crypto/e2ee-protocol-retention.mjs';
import {createConversationE2eeRelay} from '../../../../../frontend/crypto/conversation-e2ee-relay.mjs';
import {openEncryptedConversation} from '../../../../../frontend/crypto/encrypted-conversation-session.mjs';
import {pilotRoomSource} from '../../../../../frontend/analysis/direct-base/pilot/client.mjs';
import {fingerprint} from '../../../../../frontend/analysis/direct-base/browser-demo/controller.mjs';
const root=fileURLToPath(new URL('../../../../../',import.meta.url));
const out=join(root,'output/private-evaluation/2026-11-16-pilot-timestamp-sdk-diagnostic-3');
const req=createRequire(import.meta.url);
const {createMemoryFirestore}=req(join(root,'../Documentatii si teste/VibeLinkWeb/tests-backend/fixtures/conversation-firestore.cjs'));
const {createE2eeKeyService}=req(join(root,'functions/conversation.e2ee.keys.js'));
const {createE2eeMailboxService}=req(join(root,'functions/conversation.e2ee.service.js'));
const users=['diagnostic_alice','diagnostic_bob'];
const results=[];
async function pair(){
 const db=createMemoryFirestore(),keys=createE2eeKeyService({db}),mailbox=createE2eeMailboxService({db,now:()=>Date.now()+200});
 const roomId='room_diagnostic_sdk_0001',room={roomId,participants:users,encryptionMode:'e2ee-v1'},clients=new Map(),stores=new Map(),relays=new Map(),listeners=new Map(),saved=new Map(users.map(uid=>[uid,new Map()]));
 for(const uid of users){
  const relay=createConversationE2eeRelay({uid,watchInbox(_room,_uid,fn){listeners.set(uid,fn);return()=>listeners.delete(uid);},call(name,data={}){
   switch(name){
    case'getConversationE2eePreKeyInventoryPilot':return keys.getInventory(uid);
    case'registerConversationE2eeDevicePilot':return keys.registerPrimary(uid,data);
    case'uploadConversationE2eePreKeysPilot':return keys.uploadPreKeys(uid,data);
    case'getConversationE2eeDevicesPilot':return keys.getDevices(uid,data);
    case'getConversationE2eeIdentityPilot':return keys.getIdentity(uid,data);
    case'fetchConversationE2eePreKeyBundlePilot':return keys.fetchBundle(uid,data);
    case'sendConversationE2eeEnvelopePilot':return mailbox.send(uid,data);
    case'acknowledgeConversationE2eeEnvelopePilot':return mailbox.acknowledge(uid,data);
    default:throw Error('unexpected-offline-operation:'+name);
   }
  }});
  const storage=inMemoryStore(),client=await createSignalProtocolClient({identity:{userId:uid,deviceId:1},adapters:{storage,relay},protocol:{postQuantum:'required',braid:'required'},deliveryReceipts:'off',logger:{error(){},warn(){}}});
  assert.equal(client.syncStatus,'synced');clients.set(uid,client);stores.set(uid,storage);relays.set(uid,relay);
 }
 db.seed('conversation_sessions/'+roomId,{schemaVersion:2,...room,status:'active',endsAtMs:Date.now()+900000,messageCount:0,textMessageSenders:[]});
 for(const uid of users)db.seed('conversation_memberships/'+uid,{uid,roomId,status:'active'});
 const content=uid=>({async put(_room,id,m){saved.get(uid).set(id,{...m,id});},async list(){return[...saved.get(uid).values()].sort((a,b)=>a.sentAtMs-b.sentAtMs||a.id.localeCompare(b.id));}});
 async function bridge(uid){const storage=stores.get(uid),client=clients.get(uid),relay=relays.get(uid);return openEncryptedConversation({uid,room,onMessages(){},localCrypto:{transportReady:true,client,relay,contentStore:content(uid),pruneSentContent:createProtocolRetention(storage,null).pruneSentContent,preparePeerIdentity:createPeerIdentityVerifier({uid,storage,client,relay,publicIdentity:createCompositeIdentityV1(await storage.getIdentityKey('aci')),sameIdentity:compositeIdentitiesEqual,classifyIdentity:evaluateContactIdentityCandidate,makeSafetyNumber:generateCompositeSafetyNumber})}});}
 const envelopes=uid=>db.list('conversation_sessions/'+roomId+'/e2ee_envelopes').filter(x=>x.data.targetUserId===uid).map(x=>({...x.data,serverTimestamp:x.data.createdAtMs}));
 return{room,clients,relays,content,bridge,envelopes,async deliver(uid){const inbox=envelopes(uid);assert.equal(inbox.length,1);await listeners.get(uid)(inbox[0]);return inbox[0];},async stop(){await Promise.all([...clients.values()].map(c=>c.stop?.()));}};
}
test('real SDK reproduces the missing content timestamp despite explicit string-send timestamp options',{timeout:60000},async()=>{
 const p=await pair(),sessions=[];
 try{
  for(const uid of users)sessions.push(await p.bridge(uid));
  const scenario=JSON.parse(await readFile(join(root,'output/private-evaluation/2026-11-16-direct-pilot-execution-ready-1/scenario.json')));
  const wires=[];
  for(const [i,m]of scenario.messages.entries()){
   const owner=i%2,peer=1-owner,r=await sessions[owner].send(m.text),e=await p.deliver(users[peer]);
   assert.equal(r.messageId,e.id);wires.push({id:e.id,originalEnvelopeTime:e.timestamp,receiptServerTime:r.timestamp});
  }
  const a=await p.content(users[0]).list(),b=await p.content(users[1]).list();assert.equal(a.length,12);assert.equal(b.length,12);
  assert.deepEqual(a.map(({sentAtMs,...m})=>m),b.map(({sentAtMs,...m})=>m),'all IDs, exact bodies, authors and ordering must match');
  const differences=a.flatMap((m,i)=>m.sentAtMs===b[i].sentAtMs?[]:[{id:m.id,field:'sentAtMs',P1:m.sentAtMs,P2:b[i].sentAtMs,wire:wires.find(w=>w.id===m.id)}]);
  assert(differences.length>0,'diagnostic must reproduce the defect, not assume it');
  const sa=pilotRoomSource({room:p.room,roomId:p.room.roomId,messages:a}).sourceTemplate,sb=pilotRoomSource({room:p.room,roomId:p.room.roomId,messages:b}).sourceTemplate;
  const hashes=[await fingerprint(sa),await fingerprint(sb)];assert.notEqual(hashes[0],hashes[1]);
  results.push({case:'current-app-string-plus-timestamp-options',messages:12,sameBodiesAuthorsIdsAndOrder:true,timestampDifferences:differences.length,details:differences,hashes,reproduced:true,modelCalls:0});
 }finally{for(const s of sessions)await s.close();await p.stop();}
});
test('real SDK typed DataMessage carries the original timestamp through authenticated content',{timeout:60000},async()=>{
 const p=await pair();let received;
 try{
  for(const uid of users)p.relays.get(uid).bindRoom(p.room.roomId);
  p.clients.get(users[1]).registerHook('onMessageDecrypted',m=>{received=m;});
  const time=Date.now(),text='Mesaj fictiv cu diacritice: înțeleg.';
  const r=await p.clients.get(users[0]).send(users[1],{body:text,timestamp:time});
  const inbox=p.envelopes(users[1]);assert.equal(inbox.length,1);
  const processed=await p.clients.get(users[1]).receiveIncomingEnvelopes(inbox);
  assert.equal(processed.failedMessageIds.length,0);assert(received);
  assert.equal(r.clientTimestamp,time);assert.equal(inbox[0].timestamp,time);assert.equal(received.timestamp,time);
  const decoded=JSON.parse(received.content);assert.equal(decoded.dataMessage.body,text);assert.equal(decoded.dataMessage.timestamp,time);
  results.push({case:'sdk-typed-payload-control-only',originalTime:time,returnedClientTimestamp:r.clientTimestamp,receivedTimestamp:received.timestamp,bodyRoundTripExact:true,applicationDecoderAdapted:false,modelCalls:0});
 }finally{await p.stop();}
});
test.after(async()=>{
 await mkdir(out,{recursive:true});
 const sdk=JSON.parse(await readFile(join(root,'tools/e2ee/node_modules/@open-e2ee/signal-protocol-sdk/package.json')));
 const pins=[];for(const file of ['frontend/vendor/open-e2ee-10.1.0/conversation-e2ee.mjs','frontend/crypto/encrypted-conversation-session.mjs','tools/e2ee/node_modules/@open-e2ee/signal-protocol-sdk/dist/client/client.js'])pins.push({path:file,sha256:createHash('sha256').update(await readFile(join(root,file))).digest('hex')});
 await writeFile(join(out,'actual-sdk-results-'+Date.now()+'.json'),JSON.stringify({at:new Date().toISOString(),sdkVersion:sdk.version,pins,results,offline:true,realSDK:true,realCrypto:true,realCloud:false,realBrowser:false,paidCalls:0,actualOwnerSnapshotsCompared:false},null,2),{flag:'wx'});
});
