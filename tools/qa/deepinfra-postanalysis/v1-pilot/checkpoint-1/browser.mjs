// Real browser IDB and WebCrypto; synthetic identity labels, NO Firebase or LLM transport.
import {loadOrCreateLocalContentKey,sealLocalMessage,openLocalMessage} from '/frontend/crypto/local-conversation-store.mjs';
import {createDirectAppStore} from '/frontend/crypto/postanalysis-direct-app-store.mjs';
import {createPilotDirectClient} from '/frontend/analysis/direct-base/pilot/client.mjs';
import {DIRECT_QA_UIDS} from '/frontend/analysis/direct-base/pilot/gate.mjs';
import {fingerprint,sha} from '/frontend/analysis/direct-base/browser-demo/controller.mjs';
import {CHECKPOINT_KEY,CHECKPOINT_TTL_MS} from '/frontend/crypto/direct-pilot-checkpoint.mjs';
const report=document.querySelector('#report'),button=document.querySelector('#reload'),checks=[];
const ok=(name,value)=>{checks.push({name,pass:Boolean(value)});if(!value)throw Error('qa-check-failed: '+name);};
const req=r=>new Promise((a,b)=>{r.onsuccess=()=>a(r.result);r.onerror=()=>b(r.error);});
const done=t=>new Promise((a,b)=>{t.oncomplete=a;t.onerror=t.onabort=()=>b(t.error);});
const sessionKey='vibelink-qa-checkpoint-1-database';
let dbName=sessionStorage.getItem(sessionKey);if(!dbName){dbName='vibelink-qa-checkpoint-'+crypto.randomUUID();sessionStorage.setItem(sessionKey,dbName);}
let db;
const output=x=>{report.textContent=JSON.stringify({qaOnly:true,realIndexedDB:db instanceof IDBDatabase,paidCalls:0,cloudCalls:0,database:dbName,checks,...x},null,2);};
try{
 const open=indexedDB.open(dbName,1);open.onupgradeneeded=()=>{const d=open.result;d.createObjectStore('meta');d.createObjectStore('messages',{keyPath:'key'});d.createObjectStore('facts',{keyPath:'roomId'});};db=await req(open);
 const get=(store,key)=>req(db.transaction(store).objectStore(store).get(key));
 const put=async(store,key,value)=>{const t=db.transaction(store,'readwrite'),p=done(t);if(key===null)t.objectStore(store).put(value);else t.objectStore(store).put(value,key);await p;};
 const key=await loadOrCreateLocalContentKey(db),uid=DIRECT_QA_UIDS[0],app=createDirectAppStore({database:db,key,uid}),calls=[],events=[];
 const contentStore={directApp:app,list:async room=>{const rows=await req(db.transaction('messages').objectStore('messages').getAll());const messages=await Promise.all(rows.filter(r=>r.roomId===room).map(record=>openLocalMessage({uid,roomId:room,messageId:record.messageId,key,record})));return messages.sort((a,b)=>a.sentAtMs-b.sentAtMs||a.id.localeCompare(b.id));},clearRoom:async room=>{const t=db.transaction('messages','readwrite'),p=done(t),s=t.objectStore('messages'),r=s.getAll();r.onsuccess=()=>{for(const row of r.result)if(row.roomId===room)s.delete(row.key);};await p;},deleteRoomFacts:async room=>{const t=db.transaction('facts','readwrite'),p=done(t);t.objectStore('facts').delete(room);await p;}};
 const invoke=async d=>{calls.push(d.action);if(d.action==='ready')return{ready:true};if(d.action==='key')return{state:'pending'};if(d.action==='analyse'||d.action==='status')return{state:'partial'};if(d.action==='revoke')throw Error('qa-mock-server-revocation-failure');throw Error('unexpected-qa-stub-action');};
 const make=()=>createPilotDirectClient({uid,contentStore,invoke,isCurrent:()=>true,onChange:e=>events.push(e),checkpointRequired:true});
 let expected=await get('meta','qa-expected'),finished=await get('meta','qa-finished');
 if(finished){output(finished);}
 else if(!expected){
  const scenario=await fetch('/output/private-evaluation/2026-11-16-direct-pilot-execution-ready-1/scenario.json').then(r=>{if(!r.ok)throw Error('qa-fiction-unavailable');return r.json();});
  const roomId='qa_browser_'+crypto.randomUUID();
  for(const [i,m]of scenario.messages.entries()){const record=await sealLocalMessage({uid,roomId,messageId:'message_'+String(i).padStart(4,'0'),key,message:{body:m.text,senderUid:DIRECT_QA_UIDS[i%2],sentAtMs:1000+i*10000}});await put('messages',null,record);}
  const client=make(),captured=await client.capture({roomId,room:{participants:DIRECT_QA_UIDS,encryptionMode:'e2ee-v1'}});await client.submit(captured);
  expected={roomId,sourceSha256:await sha(JSON.stringify(captured.source)),digest:captured.binding.snapshotDigest,messages:captured.source.messages.length,expiresAtMs:(await app.pilotCheckpoint.inspect(roomId)).expiresAtMs};await put('meta','qa-expected',expected);
  await contentStore.clearRoom(roomId);
  ok('12 fictional original messages captured',expected.messages===12);ok('original message records erased after successful encrypted capture',(await contentStore.list(roomId)).length===0);ok('no automatic callable or model action',calls.length===0);ok('non-extractable AES-256 key',!key.extractable&&key.algorithm.length===256);
  output({phase:'captured-awaiting-real-page-reload',passed:true,expected});button.hidden=false;button.onclick=()=>location.reload();
 }else{
  const binding=await app.session(),client=make();await client.restoreConsent();const restored=await app.pilotCheckpoint.load(binding);
  ok('snapshot recovered after actual page reload',Boolean(restored?.captured));ok('browser reports a real reload',performance.getEntriesByType('navigation')[0]?.type==='reload');ok('all original bytes and fields retained',await sha(JSON.stringify(restored.captured.source))===expected.sourceSha256);ok('same original digest',await fingerprint(restored.captured.source)===expected.digest);ok('12 messages recovered without message-store reconstruction',restored.captured.source.messages.length===12&&(await contentStore.list(expected.roomId)).length===0);ok('reload issued no setup/consent/reserve/analysis',calls.length===0);ok('same fixed expiration after reload',restored.expiresAtMs===expected.expiresAtMs);ok('manual start remains available before attempt',client.mayStart());
  const original=await get('meta',CHECKPOINT_KEY);ok('record contains ciphertext, not source text',original.ciphertext instanceof Uint8Array&&!JSON.stringify(original).includes(restored.captured.source.messages[0].parts[0].text));
  const wrong=createDirectAppStore({database:db,key,uid:DIRECT_QA_UIDS[1]});let denied=false;try{await wrong.pilotCheckpoint.load({...binding,audience:DIRECT_QA_UIDS[1],role:'P2'});}catch{denied=true;}ok('another account cannot decrypt using copied database and key',denied);
  const tampered=structuredClone(original);tampered.ciphertext[0]^=1;await put('meta',CHECKPOINT_KEY,tampered);denied=false;try{await app.pilotCheckpoint.load(binding);}catch{denied=true;}ok('tampered ciphertext rejected',denied);await put('meta',CHECKPOINT_KEY,original);
  const parallelRoom='qa_parallel_'+crypto.randomUUID(),racing=await Promise.all([app.reserve(parallelRoom),app.reserve(parallelRoom)]);ok('real IDB parallel reservation has exactly one winner',racing.filter(Boolean).length===1);
  const second=make();await second.restoreConsent();await client.start();denied=false;try{await second.start();}catch{denied=true;}ok('second live client cannot generate after persisted attempt',denied&&calls.filter(a=>a==='analyse').length===1);
  const reloadClient=make();const before=calls.length;await reloadClient.restoreConsent();ok('attempted job never restarts on restoration',!reloadClient.mayStart()&&calls.length===before);ok('partial input still retained encrypted for bounded recovery',(await app.pilotCheckpoint.inspect(expected.roomId)).present);
  const outcomes=await reloadClient.erase();ok('local deletion still executes if mock server revoke fails',outcomes.some(r=>r.status==='rejected')&&!(await app.pilotCheckpoint.inspect(expected.roomId)).present);denied=false;try{await app.reserve(expected.roomId);}catch{denied=true;}ok('revoked local job cannot be reserved again',denied);
  let clock=Date.now();const timed=createDirectAppStore({database:db,key,uid,checkpointClock:()=>clock}),source=structuredClone(restored.captured.source),roomId='qa_expiry_'+crypto.randomUUID();source.id=roomId;const digest=await fingerprint(source),capture={source,binding:{...binding,roomId,fixtureId:roomId,snapshotDigest:digest}};await timed.pilotCheckpoint.save(capture);const first=(await timed.pilotCheckpoint.inspect(roomId)).expiresAtMs;clock+=1000;await timed.pilotCheckpoint.save(capture);ok('saving same capture does not extend TTL',(await timed.pilotCheckpoint.inspect(roomId)).expiresAtMs===first);clock+=CHECKPOINT_TTL_MS;await timed.pilotCheckpoint.purge();ok('expired checkpoint physically removed during active access',!(await timed.pilotCheckpoint.inspect(roomId)).present);
  ok('real IDB database and persisted non-extractable key',db instanceof IDBDatabase&&!key.extractable);ok('no external provider transport exists in this QA runner',performance.getEntriesByType('resource').every(r=>new URL(r.name).origin===location.origin));
  const proof={phase:'verified-after-real-reload',passed:true,checks,checksPassed:checks.length,stubAnalysisActions:calls.filter(a=>a==='analyse').length,realAnalysisActions:0,sourceSha256:expected.sourceSha256,digest:expected.digest};await put('meta','qa-finished',proof);output(proof);
 }
}catch(e){output({phase:'failed',passed:false,error:e.name+': '+e.message});}
