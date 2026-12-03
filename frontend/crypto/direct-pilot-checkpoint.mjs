// QA-only encrypted input checkpoint. Inert outside the explicit local pilot.
// This is not cloud storage, consent, a retry queue or a semantic result.
import {PROFILE} from '../analysis/direct-base/profile.mjs';
import {fingerprint} from '../analysis/direct-base/browser-demo/controller.mjs';
import {directPilotRequested,directQaOwner} from '../analysis/direct-base/pilot/gate.mjs';
export const CHECKPOINT_VERSION='direct-pilot-checkpoint-1';
export const CHECKPOINT_KEY='direct-pilot-checkpoint-1:active';
export const CHECKPOINT_TTL_MS=3600000;
const encoder=new TextEncoder(),decoder=new TextDecoder();
const result=r=>new Promise((a,b)=>{r.onsuccess=()=>a(r.result);r.onerror=()=>b(r.error);});
const done=tx=>new Promise((a,b)=>{tx.oncomplete=a;tx.onerror=tx.onabort=()=>b(tx.error||Error('pilot-checkpoint-write-failed'));});
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
const safeId=s=>typeof s==='string'&&/^[A-Za-z0-9_:.-]{1,128}$/u.test(s);
export async function validatePilotCapture(captured,uid){
 const b=captured?.binding,s=captured?.source;
 if(!b||b.audience!==uid||!['P1','P2'].includes(b.role)||b.fixtureId!==b.roomId||!/^[A-Za-z0-9_-]{8,128}$/.test(b.roomId||'')||b.revision!==1||!/^[a-f0-9]{64}$/.test(b.snapshotDigest||''))throw Error('pilot-checkpoint-binding-invalid');
 if(!s||s.mode!=='fictional-replay'||s.status!=='ended'||s.id!==b.roomId||s.revision!==b.revision||s.participants?.join(',')!=='P1,P2'||!['ro','en','mixed','unknown'].includes(s.language)||!Array.isArray(s.messages)||!s.messages.length||s.messages.length>12)throw Error('pilot-checkpoint-source-invalid');
 const ids=new Set(),parts=new Set();let position=-1;
 for(const m of s.messages){
  if(!safeId(m.id)||ids.has(m.id)||!s.participants.includes(m.author)||m.kind!=='text'||m.confirmed!==true||m.revision!==1||!Number.isSafeInteger(m.position)||m.position<=position||!Number.isSafeInteger(m.sentAtMs)||m.sentAtMs<1||!Array.isArray(m.parts)||!m.parts.length)throw Error('pilot-checkpoint-message-invalid');
  ids.add(m.id);position=m.position;
  for(const p of m.parts){if(!safeId(p.id)||parts.has(p.id)||typeof p.text!=='string'||!p.text.trim())throw Error('pilot-checkpoint-part-invalid');parts.add(p.id);}
  if(m.parts.map(p=>p.text).join('').length>4000)throw Error('pilot-checkpoint-body-too-large');
 }
 if(encoder.encode(JSON.stringify(captured)).length>262144)throw Error('pilot-checkpoint-too-large');
 if(await fingerprint(s)!==b.snapshotDigest)throw Error('pilot-checkpoint-digest-mismatch');
 return captured;
}
export function createPilotCheckpointStore({database,key,uid,revokedKey,attemptKey,clock=Date.now}){
 const selected=()=>directPilotRequested()&&directQaOwner(uid);
 const read=k=>result(database.transaction('meta').objectStore('meta').get(k));
 const header=r=>({version:r.version,roomId:r.roomId,snapshotDigest:r.snapshotDigest,profile:r.profile,createdAtMs:r.createdAtMs,expiresAtMs:r.expiresAtMs});
 const aad=r=>encoder.encode(JSON.stringify({...header(r),audience:uid}));
 const validHeader=r=>r?.version===CHECKPOINT_VERSION&&r.profile===PROFILE.version&&/^[A-Za-z0-9_-]{8,128}$/.test(r.roomId||'')&&/^[a-f0-9]{64}$/.test(r.snapshotDigest||'')&&Number.isSafeInteger(r.createdAtMs)&&r.createdAtMs>0&&r.expiresAtMs===r.createdAtMs+CHECKPOINT_TTL_MS&&r.iv instanceof Uint8Array&&r.ciphertext instanceof Uint8Array;
 async function clear(room){
  const tx=database.transaction('meta','readwrite'),finished=done(tx),s=tx.objectStore('meta'),r=s.get(CHECKPOINT_KEY);let removed=false;
  r.onsuccess=()=>{if(r.result?.roomId===room){s.delete(CHECKPOINT_KEY);removed=true;}};await finished;return removed;
 }
 async function purge(){
  const tx=database.transaction('meta','readwrite'),finished=done(tx),s=tx.objectStore('meta'),r=s.get(CHECKPOINT_KEY);let expired=false;
  r.onsuccess=()=>{if(r.result&&Number.isSafeInteger(r.result.expiresAtMs)&&r.result.expiresAtMs<=clock()){s.delete(CHECKPOINT_KEY);expired=true;}};await finished;return{expired};
 }
 return{
  async save(captured,current=()=>true){
   if(!selected()||!current())throw Error('pilot-checkpoint-not-selected');
   await validatePilotCapture(captured,uid);if(!current())throw Error('direct-owner-changed');
   const createdAtMs=clock(),record={version:CHECKPOINT_VERSION,roomId:captured.binding.roomId,snapshotDigest:captured.binding.snapshotDigest,profile:PROFILE.version,createdAtMs,expiresAtMs:createdAtMs+CHECKPOINT_TTL_MS,iv:crypto.getRandomValues(new Uint8Array(12))};
   record.ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:record.iv,additionalData:aad(record)},key,encoder.encode(JSON.stringify({profile:PROFILE.version,captured}))));
   if(!current())throw Error('direct-owner-changed');
   const tx=database.transaction('meta','readwrite'),finished=done(tx),s=tx.objectStore('meta');let failure=null,chosen=record;
   const revoked=s.get(revokedKey(record.roomId));revoked.onsuccess=()=>{
    if(revoked.result){failure='pilot-checkpoint-revoked';return;}
    const prior=s.get(CHECKPOINT_KEY);prior.onsuccess=()=>{
     if(!current()){failure='direct-owner-changed';return;}
     const old=prior.result;
     if(old&&old.expiresAtMs>clock()){
      if(!validHeader(old)||old.roomId!==record.roomId||old.snapshotDigest!==record.snapshotDigest){failure='pilot-checkpoint-active-conflict';return;}
      chosen=old; // Never extend the original expiry on repeated capture/reload.
     }else s.put(record,CHECKPOINT_KEY);
    };
   };
   await finished;if(failure)throw Error(failure);
   const verified=await this.load(captured.binding,current);
   if(!verified?.captured)throw Error('pilot-checkpoint-save-verification-failed');
   return{version:CHECKPOINT_VERSION,createdAtMs:chosen.createdAtMs,expiresAtMs:chosen.expiresAtMs};
  },
  async load(binding,current=()=>true){
   if(!selected()||!current())throw Error('pilot-checkpoint-not-selected');
   if(binding?.audience!==uid)throw Error('pilot-checkpoint-owner-denied');
   const r=await read(CHECKPOINT_KEY);if(!current())return null;if(!r)return null;
   if(r.roomId!==binding.roomId||r.snapshotDigest!==binding.snapshotDigest)return null;
   if(!validHeader(r))throw Error('pilot-checkpoint-record-invalid');
   if(r.createdAtMs>clock())throw Error('pilot-checkpoint-clock-invalid');
   if(r.expiresAtMs<=clock()){await clear(r.roomId);return{expired:true};}
   if(await read(revokedKey(r.roomId))){await clear(r.roomId);return{revoked:true};}
   const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv,additionalData:aad(r)},key,r.ciphertext);
   const value=JSON.parse(decoder.decode(plaintext));if(!current())return null;
   if(value.profile!==PROFILE.version)throw Error('pilot-checkpoint-profile-invalid');
   await validatePilotCapture(value.captured,uid);const b=value.captured.binding;
   for(const k of ['audience','role','roomId','fixtureId','revision','snapshotDigest'])if(b[k]!==binding[k])throw Error('pilot-checkpoint-source-binding-mismatch');
   if(!current())return null;
   const attempted=Boolean(await read(attemptKey(r.roomId)));if(!current())return null;
   if(await read(revokedKey(r.roomId))){await clear(r.roomId);return{revoked:true};}
   if(!current())return null;
   if(r.expiresAtMs<=clock()){await clear(r.roomId);return{expired:true};}
   return{captured:freeze(value.captured),createdAtMs:r.createdAtMs,expiresAtMs:r.expiresAtMs,attempted};
  },
  clear,purge,
  async inspect(room){const r=await read(CHECKPOINT_KEY);return{version:CHECKPOINT_VERSION,present:r?.roomId===room,encrypted:r?.roomId===room?validHeader(r):null,expiresAtMs:r?.roomId===room?r.expiresAtMs:null};},
 };
}
