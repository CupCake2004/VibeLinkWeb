// Same product IDB meta/key; account UID is bound in every AAD. No raw key export.
import {PROFILE} from '../analysis/direct-base/profile.mjs';
import {DIRECT_RESULT_VERSION} from '../analysis/direct-base/results.mjs';
import {VERSION as PARSER_VERSION} from '../analysis/direct-base/parser-v3.mjs';
import {createPilotCheckpointStore,CHECKPOINT_KEY} from './direct-pilot-checkpoint.mjs';
export const APP_DIRECT_VERSION='direct-app-emulator-1';
const result=r=>new Promise((a,b)=>{r.onsuccess=()=>a(r.result);r.onerror=()=>b(r.error);});
const done=tx=>new Promise((a,b)=>{tx.oncomplete=a;tx.onerror=tx.onabort=()=>b(tx.error||Error('direct-store-write-failed'));});
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
export function createDirectAppStore({database,key,uid,checkpointClock=Date.now}){
 const prefix='direct-app-emulator-1:',name=(room,kind)=>{if(!/^[A-Za-z0-9_-]{8,128}$/.test(room))throw Error('direct-room-invalid');return prefix+room+':'+kind;};
 const read=k=>result(database.transaction('meta').objectStore('meta').get(k));
 const aad=k=>new TextEncoder().encode(APP_DIRECT_VERSION+'\0'+uid+'\0'+k);
 async function encrypted(k,value){const iv=crypto.getRandomValues(new Uint8Array(12)),ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(k)},key,new TextEncoder().encode(JSON.stringify(value))));return{iv,ciphertext};}
 async function open(k){const r=await read(k);if(!r)return null;return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv,additionalData:aad(k)},key,r.ciphertext)));}
 async function save(k,value,current=()=>true){const record=await encrypted(k,value);if(!current())throw Error('direct-owner-changed');const tx=database.transaction('meta','readwrite'),finished=done(tx);tx.objectStore('meta').put(record,k);await finished;}
 return{
  pilotCheckpoint:createPilotCheckpointStore({database,key,uid,revokedKey:room=>name(room,'revoked'),attemptKey:room=>name(room,'job'),clock:checkpointClock}),
  async remember(binding,current){if(binding.audience!==uid)throw Error('direct-owner-denied');await save(prefix+'session',binding,current);},
  session:()=>open(prefix+'session'),
  async deliveryKey(room){let pair=await read(name(room,'delivery'));if(!pair){const candidate=await crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['encrypt','decrypt']);const tx=database.transaction('meta','readwrite'),finished=done(tx),s=tx.objectStore('meta'),r=s.get(name(room,'delivery'));r.onsuccess=()=>{pair=r.result||candidate;if(!r.result)s.put(pair,name(room,'delivery'));};await finished;}return b64(await crypto.subtle.exportKey('spki',pair.publicKey));},
  async accept(room,envelope,current,binding){
   const expected=JSON.stringify({version:APP_DIRECT_VERSION,roomId:room,audience:uid});
   if(!current()||envelope?.aad!==expected)throw Error('direct-delivery-audience-denied');
   const pair=await read(name(room,'delivery'));if(!pair)throw Error('direct-delivery-key-missing');
   const raw=new Uint8Array(await crypto.subtle.decrypt({name:'RSA-OAEP'},pair.privateKey,bytes(envelope.wrappedKey)));
   let value;try{const aes=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);value=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(envelope.iv),additionalData:new TextEncoder().encode(expected)},aes,bytes(envelope.ciphertext))));}finally{raw.fill(0);}
   const view=value.directResult;
   if(!current()||value.audience!==uid||value.roomId!==room||view?.productScoresEnabled!==false||view.profile!==PROFILE.version||view.version!==DIRECT_RESULT_VERSION||view.parser!==PARSER_VERSION||view.globalScore!==null||view.owner!==value.role||!Array.isArray(view.analyses)||view.analyses.some(a=>a.author!==value.role))throw Error('direct-result-binding-denied');
   if(!binding||value.role!==binding.role||view.conversationId!==binding.fixtureId||value.revision!==binding.revision||value.snapshotDigest!==binding.snapshotDigest||view.snapshotDigest!==binding.snapshotDigest)throw Error('direct-source-binding-denied');
   if(value.qaRawReplies!==undefined&&(!Array.isArray(value.qaRawReplies)||value.qaRawReplies.some(r=>r.author!==value.role||!view.analyses.some(a=>a.target===r.target)||typeof r.rawEnvelope!=='string')))throw Error('direct-raw-reply-binding-denied');
   if(value.qaRawReplies!==undefined&&(!Array.isArray(value.qaRawReplies)||value.qaRawReplies.some(r=>r.author!==value.role||!view.analyses.some(a=>a.target===r.target)||typeof r.rawEnvelope!=='string'||r.rawEnvelope.length>1048576)))throw Error('direct-raw-reply-binding-denied');
   const stored=await encrypted(name(room,'result'),value),tx=database.transaction('meta','readwrite'),finished=done(tx),s=tx.objectStore('meta'),r=s.get(name(room,'revoked'));let saved=false;
   r.onsuccess=()=>{if(!r.result&&current()){s.put(stored,name(room,'result'));saved=true;}};await finished;if(!saved)throw Error('direct-result-revoked');return value;
  },
  async get(room){if(await read(name(room,'revoked')))return null;const value=await open(name(room,'result'));if(value&&value.audience!==uid)throw Error('direct-owner-denied');return value;},
  async reserve(room){const tx=database.transaction('meta','readwrite'),finished=done(tx),s=tx.objectStore('meta'),rev=s.get(name(room,'revoked'));let reserved=false,denied=false;rev.onsuccess=()=>{if(rev.result){denied=true;return;}const r=s.get(name(room,'job'));r.onsuccess=()=>{if(!r.result){s.put({attempted:true},name(room,'job'));reserved=true;}};};await finished;if(denied)throw Error('direct-result-revoked');return reserved;},
  async revoke(room){const tx=database.transaction('meta','readwrite'),finished=done(tx),s=tx.objectStore('meta');s.put(true,name(room,'revoked'));s.delete(name(room,'result'));s.delete(name(room,'delivery'));const r=s.get(CHECKPOINT_KEY);r.onsuccess=()=>{if(r.result?.roomId===room)s.delete(CHECKPOINT_KEY);};await finished;},
  async inspect(room){const tx=database.transaction('meta'),s=tx.objectStore('meta'),[keys,values]=await Promise.all([result(s.getAllKeys()),result(s.getAll())]);const relevant=values.filter((_,i)=>keys[i]===prefix+'session'||keys[i]===name(room,'result'));return{owner:uid,indexedDBReal:database instanceof IDBDatabase,keyNonExtractable:!key.extractable,keyBits:key.algorithm.length,encrypted:relevant.every(v=>v.iv instanceof Uint8Array&&v.ciphertext instanceof Uint8Array),resultPresent:Boolean(await this.get(room)),jobMarker:Boolean(await read(name(room,'job')))};}
 };
}
