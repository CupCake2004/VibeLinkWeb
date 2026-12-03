// Offline only: genuine SDK 10.1.0 + crypto; synthetic mailbox, identities,
// IndexedDB transaction shim and encrypted message records held in memory.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createSignalProtocolClient} from '../../../../e2ee/node_modules/@open-e2ee/signal-protocol-sdk/dist/client/compose.js';
import {inMemoryStore} from '../../../../e2ee/node_modules/@open-e2ee/signal-protocol-sdk/dist/local/store/memory/index.js';
import {createCompositeIdentityV1,compositeIdentitiesEqual,evaluateContactIdentityCandidate} from '../../../../e2ee/node_modules/@open-e2ee/signal-protocol-sdk/dist/keys/index.js';
import {generateCompositeSafetyNumber} from '../../../../e2ee/node_modules/@open-e2ee/signal-protocol-sdk/dist/safety/index.js';
import {createPeerIdentityVerifier} from '../../../../../frontend/crypto/e2ee-peer-identity.mjs';
import {createProtocolRetention} from '../../../../../frontend/crypto/e2ee-protocol-retention.mjs';
import {createConversationE2eeRelay} from '../../../../../frontend/crypto/conversation-e2ee-relay.mjs';
import {openEncryptedConversation} from '../../../../../frontend/crypto/encrypted-conversation-session.mjs';
import {sealLocalMessage,openLocalMessage} from '../../../../../frontend/crypto/local-conversation-store.mjs';
import {createDirectAppStore} from '../../../../../frontend/crypto/postanalysis-direct-app-store.mjs';
import {vault} from '../../v1-local/fixtures.mjs';
import {DIRECT_QA_UIDS} from '../../../../../frontend/analysis/direct-base/pilot/gate.mjs';
export const ROOT=fileURLToPath(new URL('../../../../../',import.meta.url));
const req=createRequire(import.meta.url);
const {createMemoryFirestore}=req(join(ROOT,'../Documentatii si teste/VibeLinkWeb/tests-backend/fixtures/conversation-firestore.cjs'));
const {createE2eeKeyService}=req(join(ROOT,'functions/conversation.e2ee.keys.js'));
const {createE2eeMailboxService}=req(join(ROOT,'functions/conversation.e2ee.service.js'));
export async function sdkPair({directPilotText=true}={}){
 const users=DIRECT_QA_UIDS,roomId='sdk_direct_qa_datamessage_0003',room={roomId,participants:users,encryptionMode:'e2ee-v1'};
 const db=createMemoryFirestore(),keys=createE2eeKeyService({db}),mailbox=createE2eeMailboxService({db,now:()=>Date.now()+200});
 const clients=new Map(),protocolStores=new Map(),relays=new Map(),listeners=new Map(),stores=new Map(),ciphertexts=new Map(),sessions=new Map(),sentKinds=[],acks=[];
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
    case'acknowledgeConversationE2eeEnvelopePilot':
     assert(ciphertexts.get(uid)?.has(data.messageId),'encrypted local save must precede ACK');acks.push({uid,id:data.messageId});return mailbox.acknowledge(uid,data);
    default:throw Error('unexpected-offline-operation:'+name);
   }
  }});
  const storage=inMemoryStore(),client=await createSignalProtocolClient({identity:{userId:uid,deviceId:1},adapters:{storage,relay},protocol:{postQuantum:'required',braid:'required'},deliveryReceipts:'off',logger:{error(){},warn(){}}});
  assert.equal(client.syncStatus,'synced');const send=client.send.bind(client);
  client.send=(target,content,options)=>{sentKinds.push(typeof content);return send(target,content,options);};
  clients.set(uid,client);protocolStores.set(uid,storage);relays.set(uid,relay);
  const {database,key}=await vault(uid),records=new Map();ciphertexts.set(uid,records);
  stores.set(uid,{directApp:createDirectAppStore({database,key,uid}),
   async put(room,id,message){records.set(id,await sealLocalMessage({uid,roomId:room,messageId:id,key,message}));},
   async list(room){const a=await Promise.all([...records.entries()].map(([id,record])=>openLocalMessage({uid,roomId:room,messageId:id,key,record})));return a.sort((a,b)=>a.sentAtMs-b.sentAtMs||a.id.localeCompare(b.id));},
   async clearRoom(){const n=records.size;records.clear();return n;},
  });
 }
 db.seed('conversation_sessions/'+roomId,{schemaVersion:2,...room,status:'active',endsAtMs:Date.now()+900000,messageCount:0,textMessageSenders:[]});
 for(const uid of users)db.seed('conversation_memberships/'+uid,{uid,roomId,status:'active'});
 for(const uid of users){const storage=protocolStores.get(uid),client=clients.get(uid),relay=relays.get(uid);
  sessions.set(uid,await openEncryptedConversation({uid,room,directPilotText,onMessages(){},localCrypto:{transportReady:true,client,relay,contentStore:stores.get(uid),pruneSentContent:createProtocolRetention(storage,null).pruneSentContent,preparePeerIdentity:createPeerIdentityVerifier({uid,storage,client,relay,publicIdentity:createCompositeIdentityV1(await storage.getIdentityKey('aci')),sameIdentity:compositeIdentitiesEqual,classifyIdentity:evaluateContactIdentityCandidate,makeSafetyNumber:generateCompositeSafetyNumber})}}));
 }
 const envelopes=uid=>db.list('conversation_sessions/'+roomId+'/e2ee_envelopes').filter(x=>x.data.targetUserId===uid).map(x=>({...x.data,serverTimestamp:x.data.createdAtMs}));
 return{users,room,db,clients,stores,ciphertexts,sessions,sentKinds,acks,envelopes,
  async deliver(uid,transform=x=>x){const inbox=envelopes(uid);assert.equal(inbox.length,1);const e=transform(inbox[0]);await listeners.get(uid)(e);return e;},
  async stop(){await Promise.all([...sessions.values()].map(s=>s.close()));await Promise.all([...clients.values()].map(c=>c.stop?.()));},
 };
}
