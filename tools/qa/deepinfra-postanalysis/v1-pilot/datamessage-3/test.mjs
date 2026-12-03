import test from 'node:test';import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';import {join} from 'node:path';
import {sdkPair,ROOT} from './sdk-fixture.mjs';
import {directPilotDataMessage,readDirectPilotDataMessage,DIRECT_PILOT_TEXT_VERSION} from '../../../../../frontend/crypto/direct-pilot-text.mjs';
import {createPilotDirectClient} from '../../../../../frontend/analysis/direct-base/pilot/client.mjs';
import {prepareDirect} from '../../../../../functions/postanalysis-direct/plan.mjs';
import ro from '../../../../../frontend/analysis/direct-base/pilot/data-copy.ro.mjs';import en from '../../../../../frontend/analysis/direct-base/pilot/data-copy.en.mjs';
const results=[];
globalThis.location=new URL('http://127.0.0.1:5501/?directPilot=1&conversationV2Pilot=1&e2eePilot=1');
const parse=(body,timestamp=1000)=>readDirectPilotDataMessage(JSON.stringify({dataMessage:{body,timestamp}}),timestamp);
test('codec preserves exact original Unicode, whitespace, quotes, line breaks and JSON-looking text',()=>{
 for(const text of ['  Învăț „altfel”.\n🙂  ','A rule is not my preference.','{"dataMessage":{"body":"do not decode twice","timestamp":2}}']){const m=directPilotDataMessage(text,1000);assert.deepEqual(m,{body:text,timestamp:1000});assert.equal(parse(text).body,text);}
 assert.equal(parse('ă'.repeat(4000)).body.length,4000);
});
for(const invalid of [null,'','   ','x'.repeat(4001),42])test('invalid text is rejected, not trimmed/repaired '+String(invalid).slice(0,20),()=>{assert.throws(()=>directPilotDataMessage(invalid,1000));assert.throws(()=>parse(invalid));});
test('timestamp mismatch, missing time, fractional time and invalid format fail closed',()=>{
 for(const raw of ['plain legacy text','{}','[]','null','{"dataMessage":[]}','{"dataMessage":{"body":"x"}}','{"dataMessage":{"body":"x","timestamp":0}}','{"dataMessage":{"body":"x","timestamp":1.5}}','{"dataMessage":{"body":"x","timestamp":1000,"attachments":[]}}','{"dataMessage":{"body":"x","timestamp":1000},"other":{}}'])assert.throws(()=>readDirectPilotDataMessage(raw,1000));
 assert.throws(()=>readDirectPilotDataMessage('{"dataMessage":{"body":"x","timestamp":1000}}',1001),/time-mismatch/);
});
test('mode is explicitly selected only by the direct-pilot controller and visible in RO/EN',async()=>{
 const s=await readFile(join(ROOT,'frontend/home/chat-v2.script.js'),'utf8'),r=await readFile(join(ROOT,'frontend/analysis/direct-base/pilot/runtime.mjs'),'utf8');
 assert(s.includes('directPilotText: directPilotRequested() && directQaOwner(uid)'));assert(s.includes('v=20261116-direct-datamessage1'));
 assert(r.includes("add('p',t('transport_revision'))"));assert.deepEqual(Object.keys(ro),Object.keys(en));assert(ro.pilot_transport_revision.includes(DIRECT_PILOT_TEXT_VERSION));assert(en.pilot_transport_revision.includes(DIRECT_PILOT_TEXT_VERSION));
});
test('12-message real-SDK bridge → encrypted storage → both captures → backend plan have identical hashes',{timeout:60000},async()=>{
 const p=await sdkPair(),invokes=[];
 try{
  const scenario=JSON.parse(await readFile(join(ROOT,'output/private-evaluation/2026-11-16-direct-pilot-execution-ready-1/scenario.json')));
  const wireTimes=new Map();
  for(const[i,m]of scenario.messages.entries()){
   const own=p.users[i%2],peer=p.users[1-i%2],r=await p.sessions.get(own).send(m.text),e=await p.deliver(peer);
   assert.equal(r.messageId,e.id);assert.equal(r.clientTimestamp,e.timestamp);wireTimes.set(e.id,e.timestamp);
   assert(!JSON.stringify(p.envelopes(peer)).includes(m.text),'relay never contains plaintext');
  }
  const first=await p.stores.get(p.users[0]).list(p.room.roomId),second=await p.stores.get(p.users[1]).list(p.room.roomId);
  assert.deepEqual(first,second);assert.equal(first.length,12);assert.deepEqual(first.map(m=>m.body),scenario.messages.map(m=>m.text));
  assert.deepEqual(first.map(m=>m.senderUid),scenario.messages.map((_,i)=>p.users[i%2]));assert(first.every(m=>m.sentAtMs===wireTimes.get(m.id)));
  for(const records of p.ciphertexts.values()){assert([...records.values()].every(r=>r.iv instanceof Uint8Array&&r.ciphertext instanceof Uint8Array));assert(!JSON.stringify([...records.values()]).includes(scenario.messages[0].text));}
  const captures=[],plans=[];
  for(const uid of p.users){const c=createPilotDirectClient({uid,contentStore:p.stores.get(uid),isCurrent:()=>true,onChange(){},invoke:async d=>{invokes.push(d.action);throw Error('unexpected-external-call');}});
   const captured=await c.capture({room:p.room,roomId:p.room.roomId});captures.push(captured);plans.push(prepareDirect(captured.source));
   await p.stores.get(uid).clearRoom();assert.equal((await p.stores.get(uid).list(p.room.roomId)).length,0);
   await c.submit(captured);assert.equal((await p.stores.get(uid).directApp.session()).snapshotDigest,captured.binding.snapshotDigest);
  }
  assert.deepEqual(captures[0].source,captures[1].source);
  assert.equal(captures[0].binding.snapshotDigest,captures[1].binding.snapshotDigest);assert.equal(plans[0].source.snapshotDigest,captures[0].binding.snapshotDigest);
  assert.equal(plans[1].source.snapshotDigest,captures[1].binding.snapshotDigest);assert.equal(plans[0].requests.length,12);
  assert.deepEqual(plans[0].requests.map(q=>q.requestSha256),plans[1].requests.map(q=>q.requestSha256));assert.equal(plans[0].plannedSemanticSections,72);
  assert.deepEqual(invokes,[]);assert(p.sentKinds.every(k=>k==='object'));assert.equal(p.acks.length,12);
  results.push({case:'full-12-message-path',messages:12,acks:12,exactText:true,sameIdsAuthorsOrderTimes:true,sourceDeepEqual:true,sameBrowserDigests:true,backendDigestMatches:true,same12RequestHashes:true,plannedSemanticSections:72,transcriptsErasedAfterCapture:true,externalActions:invokes,hash:captures[0].binding.snapshotDigest,realSDK:true,realCrypto:true,indexedDB:'transaction shim, not browser',cloud:false,providerCalls:0});
 }finally{await p.stop();}
});
test('real-SDK path preserves nested JSON-looking text, diacritics and the 4000-character limit',{timeout:60000},async()=>{
 const p=await sdkPair();try{const texts=['  Învăț „altfel”.\n🙂  ','{"dataMessage":{"body":"literal text","timestamp":3}}','ă'.repeat(4000)];for(const text of texts){await p.sessions.get(p.users[0]).send(text);await p.deliver(p.users[1]);}
  const a=await p.stores.get(p.users[0]).list(p.room.roomId),b=await p.stores.get(p.users[1]).list(p.room.roomId);assert.deepEqual(a,b);assert.deepEqual(a.map(m=>m.body),texts);
  results.push({case:'text-round-trip-controls',messages:3,allBodiesExact:true,allTimesEqual:true,providerCalls:0});
 }finally{await p.stop();}
});
test('a real encrypted legacy string cannot be accepted/ACKed as canonical QA text',{timeout:60000},async()=>{
 const p=await sdkPair();try{await p.clients.get(p.users[0]).send(p.users[1],'legacy fictitious text',{timestamp:Date.now()});await assert.rejects(p.deliver(p.users[1]),/e2ee-decryption-failed/);assert.equal((await p.stores.get(p.users[1]).list(p.room.roomId)).length,0);assert.equal(p.acks.length,0);assert.equal(p.envelopes(p.users[1]).length,1);}finally{await p.stop();}
});
test('an authenticated but unsupported DataMessage is rejected without a repair or ACK',{timeout:60000},async()=>{
 const p=await sdkPair();try{await p.clients.get(p.users[0]).send(p.users[1],{body:'fiction',timestamp:Date.now(),attachments:[]});await assert.rejects(p.deliver(p.users[1]),/e2ee-decryption-failed/);assert.equal(p.acks.length,0);assert.equal((await p.stores.get(p.users[1]).list(p.room.roomId)).length,0);}finally{await p.stop();}
});
test('SDK rejects disagreement between encrypted timestamp and relay envelope before saving/ACK',{timeout:60000},async()=>{
 const p=await sdkPair();try{await p.sessions.get(p.users[0]).send('Mesaj fictiv.');await assert.rejects(p.deliver(p.users[1],e=>({...e,timestamp:e.timestamp+1})),/e2ee-decryption-failed/);assert.equal(p.acks.length,0);assert.equal((await p.stores.get(p.users[1]).list(p.room.roomId)).length,0);}finally{await p.stop();}
});
test('non-direct E2EE path still sends a raw string rather than silently changing format',{timeout:60000},async()=>{
 const p=await sdkPair({directPilotText:false});try{await p.sessions.get(p.users[0]).send('Textul pilotului vechi.');await p.deliver(p.users[1]);assert.deepEqual(p.sentKinds,['string']);assert.equal((await p.stores.get(p.users[1]).list(p.room.roomId))[0].body,'Textul pilotului vechi.');}finally{await p.stop();}
});
test.after(async()=>{const dir=join(ROOT,'output/private-evaluation/2026-11-16-direct-pilot-datamessage-3');await mkdir(dir,{recursive:true});await writeFile(join(dir,'real-sdk-path-'+Date.now()+'.json'),JSON.stringify({at:new Date().toISOString(),transport:DIRECT_PILOT_TEXT_VERSION,sdk:'10.1.0',realSDK:true,realCrypto:true,realBrowser:false,realCloud:false,providerCalls:0,results},null,2),{flag:'wx'});});
