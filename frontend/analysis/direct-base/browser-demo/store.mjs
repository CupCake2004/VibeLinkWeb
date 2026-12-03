// Development adapter over the product content store and direct result vault.
// Dedicated fictional UIDs on the demo origin; never opens an authenticated user's DB.
import {openLocalConversationStore, loadOrCreateLocalContentKey} from '../../../crypto/local-conversation-store.mjs';
import {createDirectVault} from '../../../crypto/postanalysis-direct-vault.prepared.mjs';

export const SESSION_KEY='direct-desktop-demo-session-1';
const transcriptKey=room=>'direct-desktop-demo-transcript-1:'+room;
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const complete=tx=>new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error||Error('demo-idb-failed'));});
const ownerId=owner=>{if(!['P1','P2'].includes(owner))throw Error('demo-invalid-owner');return 'QA_DIRECT_DESKTOP_'+owner;};

export async function openDemoStore(owner){
 const uid=ownerId(owner),content=await openLocalConversationStore(uid);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(uid));
 const suffix=[...new Uint8Array(digest)].slice(0,16).map(n=>n.toString(16).padStart(2,'0')).join('');
 const database=await request(indexedDB.open('vibelink-e2ee-content-'+suffix,2));
 database.onversionchange=()=>database.close();
 const key=await loadOrCreateLocalContentKey(database);
 const vault=createDirectVault({database,key,uid:owner});
 const aad=name=>new TextEncoder().encode('direct-desktop-demo-1\0'+owner+'\0'+name);
 const read=name=>request(database.transaction('meta').objectStore('meta').get(name));
 async function save(name,value){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(name)},key,new TextEncoder().encode(JSON.stringify(value))));
  const tx=database.transaction('meta','readwrite'),done=complete(tx);tx.objectStore('meta').put({iv,ciphertext},name);await done;
 }
 async function open(name){const record=await read(name);if(!record)return null;return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv,additionalData:aad(name)},key,record.ciphertext)));}
 async function removeTranscript(room){const tx=database.transaction('meta','readwrite'),done=complete(tx);tx.objectStore('meta').delete(transcriptKey(room));await done;}
 return {...vault,owner,
  getSession:()=>open(SESSION_KEY),saveSession:value=>save(SESSION_KEY,value),getTranscript:room=>open(transcriptKey(room)),
  async start(source,scenario){
   if(source.mode!=='fictional-replay'||!source.participants.includes(owner))throw Error('demo-fictional-only');
   const previous=await open(SESSION_KEY);
   if(previous&&!['deleted'].includes(previous.status))throw Error('demo-existing-session-delete-first');
   const roomId='demo_'+crypto.randomUUID().replaceAll('-','');
   // These are physical storage keys only. Original semantic IDs stay untouched in source.
   for(const [index,m] of source.messages.entries())await content.put(roomId,'qa_message_'+String(index).padStart(6,'0'),{
    body:m.parts.map(p=>p.text).join(''),senderUid:m.author,sentAtMs:m.sentAtMs});
   await save(transcriptKey(roomId),source);
   const session={version:1,owner,fixtureId:source.id,roomId,status:'active',scenario,revision:source.revision};
   await save(SESSION_KEY,session);return session;
  },
  async finishTranscript(room){
   // Product finalization computes encrypted facts, closes the room and removes messages.
   await content.finishRoom(room);await removeTranscript(room);
   if((await content.list(room)).length||await read(transcriptKey(room)))throw Error('demo-transcript-retained');
  },
  async deleteLocal(session){
   // Independent of remote revocation. Retain job/finished-room tombstones to prevent replay.
   await vault.revokePostanalysis(session.roomId,session.revision);
   const outcomes=await Promise.allSettled([content.clearRoom(session.roomId),removeTranscript(session.roomId)]);
   const tx=database.transaction('facts','readwrite'),done=complete(tx);tx.objectStore('facts').delete(session.roomId);await done;
   if(outcomes.some(x=>x.status==='rejected'))throw Error('demo-local-delete-partial');
   await save(SESSION_KEY,{...session,status:'deleted'});
  },
  async inspect(session){
   const tx=database.transaction(['meta','messages','facts']);
   const [keys,values,messages,facts]=await Promise.all([
    request(tx.objectStore('meta').getAllKeys()),request(tx.objectStore('meta').getAll()),
    request(tx.objectStore('messages').getAll()),request(tx.objectStore('facts').getAll())]);
   const encrypted=values.filter((_,i)=>keys[i]===SESSION_KEY||String(keys[i]).includes(':result')||String(keys[i]).startsWith('direct-desktop-demo-transcript-'));
   return {owner,database:database.name,indexedDBReal:database instanceof IDBDatabase,
    keyNonExtractable:key.extractable===false,keyAlgorithm:key.algorithm.name,keyBits:key.algorithm.length,
    encryptedRecords:encrypted.length,encryptedRecordsHaveNoPlaintext:encrypted.every(v=>v.iv instanceof Uint8Array&&v.ciphertext instanceof Uint8Array&&Object.keys(v).sort().join(',')==='ciphertext,iv'),
    transcriptPresent:Boolean(session&&await read(transcriptKey(session.roomId))),
    roomMessageCount:messages.filter(m=>m.roomId===session?.roomId).length,
    roomFactCount:facts.filter(f=>f.roomId===session?.roomId).length,
    resultPresent:Boolean(session&&await vault.getPostanalysis(session.roomId))};
  },
  close(){content.close();database.close();}
 };
}
