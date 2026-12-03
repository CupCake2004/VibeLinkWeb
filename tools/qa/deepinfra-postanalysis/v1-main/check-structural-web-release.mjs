import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile,writeFile } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('../../../../',import.meta.url)), req=createRequire(import.meta.url);
assert(process.argv[2]);const stage=resolve(process.argv[2]);
const sha=b=>createHash('sha256').update(b).digest('hex');
const manifestBytes=await readFile(join(stage,'manifest.json')),manifest=JSON.parse(manifestBytes);
const assets=new Map();
for(const row of manifest.hosting.files){const b=await readFile(join(stage,'overlay',row.path));assert.equal(sha(b),row.sha256);assets.set(row.path,b);}
for(const row of manifest.backend.files)assert.equal(sha(await readFile(join(stage,'backend',row.path))),row.sha256);
const cloud=p=>req(join(stage,'backend/cloud',p));
const {createMemoryFirestore}=req(join(root,'../Documentatii si teste/VibeLinkWeb/tests-backend/fixtures/conversation-firestore.cjs'));
const db=createMemoryFirestore(), keys=cloud('conversation.e2ee.keys.js').createE2eeKeyService({db});
const documentId=record=>record.path.split('/').at(-1);
const mailbox=cloud('conversation.e2ee.service.js').createE2eeMailboxService({db}),service=cloud('conversation.service.js').createConversationService({db});
const {readStructuralWebScope,CONTROL}=cloud('conversation.structural-web.policy.js');
const ids=['home-web-fixture-A','home-web-fixture-B','home-web-fixture-excluded'];
const scopeId='home-web-fixture-scope', start=Date.now();
db.seed(CONTROL,{schemaVersion:1,enabled:true,scopeId,participants:ids.slice(0,2),expiresAtMs:start+1200000});
for(const uid of ids)for(const col of ['conversation_v2_pilots','conversation_e2ee_pilots'])
  db.seed(`${col}/${uid}`,{schemaVersion:1,uid,enabled:true,expiresAtMs:start+1800000});
const readerPath='analytics/v1-release/summary-reader.mjs';
const readerBytes=await readFile(join(stage,'reference',readerPath));
assert.equal(sha(readerBytes),manifest.hosting.analyticsReaderSha256);
assets.set(readerPath,readerBytes);
const old=await readFile(join(stage,'reference/home/home.script.js'),'utf8'), hooked=assets.get('home/home.script.js').toString('utf8');
const nl=old.includes('\r\n')?'\r\n':'\n';
assert.equal(hooked.split(nl).slice(1).join(nl).replace(nl+"        wireStructuralHome(document.getElementById('connect-now-btn'));",''),old);
assert.equal(JSON.stringify(manifest.hosting.modified),'["home/home.script.js"]');
assert.match((await readFile(join(stage,'reference/home/home.html'),'utf8')), /id="connect-now-btn"/);
const eligible=(uid,action)=>action==='access'?db.runTransaction(async tx=>{
  const {scopeId,leaseMs}=await readStructuralWebScope(db,tx,uid,Date.now());return {scopeId,leaseMs};
}):null;
// An already eligible older E2EE client is online in the ordinary queue;
// the approved pair must never pick it. Only metadata of a fake device.
const legacyUid=ids[2], legacyDevice=`conversation_e2ee_accounts/${legacyUid}/devices/1`;
db.seed(`conversation_e2ee_accounts/${legacyUid}`,{identity:{fixture:true},generation:1});
db.seed(legacyDevice,{registered:true,enabled:true,generation:1,registrationId:10,ecSignedPreKeyId:11,kemLastResortPreKeyId:12});
db.seed(`${legacyDevice}/prekeys/ecSignedPreKey_11`,{status:'active'});
db.seed(`${legacyDevice}/prekeys/kemLastResortPreKey_12`,{status:'active'});
// Invoke the staged callable's real request dispatcher; only Firestore is
// replaced. .run() is local and does not exercise Firebase's App Check layer.
const firebaseFsPath=req.resolve('firebase-admin/firestore',{paths:[join(stage,'backend/cloud')]});
const firebaseFs=req(firebaseFsPath), fsCache=req.cache[firebaseFsPath];
fsCache.exports={...firebaseFs,getFirestore:()=>db};
const structuralCallable=cloud('conversation.structural-web.functions.js').conversationStructuralWebV1;
fsCache.exports=firebaseFs;
assert.equal(typeof structuralCallable.run,'function');
const firebaseRequest=(uid,data)=>({data,auth:{uid,token:{email_verified:true,firebase:{sign_in_provider:'password'},auth_time:Math.floor(start/1000)}}});
await assert.rejects(structuralCallable.run({data:{mode:'access'}}),e=>e.code==='unauthenticated');
await assert.rejects(structuralCallable.run(firebaseRequest(ids[0],{mode:'access',uid:ids[1]})),e=>e.code==='invalid-argument');
await assert.rejects(structuralCallable.run(firebaseRequest(ids[0],{mode:'start',durationMinutes:30,requestId:'long-invalid-fixture'})),e=>e.code==='invalid-argument');
const sendDelay=750, outbound=[], commands=[];
const operations={
  conversationStructuralWebV1:(uid,x)=>{commands.push({uid,mode:x.mode});return structuralCallable.run(firebaseRequest(uid,x));},
  getConversationE2eeRecoveryStatePilot:()=>({generation:1,reauthenticationRequired:false}),
  registerConversationE2eeDevicePilot:(uid,x)=>keys.registerPrimary(uid,x),
  uploadConversationE2eePreKeysPilot:(uid,x)=>keys.uploadPreKeys(uid,x),
  getConversationE2eePreKeyInventoryPilot:(uid,x)=>keys.getInventory(uid,x),
  getConversationE2eeDevicesPilot:(uid,x)=>keys.getDevices(uid,x),
  getConversationE2eeIdentityPilot:(uid,x)=>keys.getIdentity(uid,x),
  getConversationE2eeIdentityStatusPilot:(uid,x)=>keys.getIdentityStatus(uid,x),
  fetchConversationE2eePreKeyBundlePilot:(uid,x)=>keys.fetchBundle(uid,x),
  sendConversationE2eeEnvelopePilot:async(uid,x)=>{outbound.push(structuredClone(x));await wait(sendDelay);return mailbox.send(uid,x);},
  acknowledgeConversationE2eeEnvelopePilot:(uid,x)=>mailbox.acknowledge(uid,x),
};
const fakeSdk=`
export const auth={currentUser:{uid:window.testUid,emailVerified:true,isAnonymous:false}}, app={}, db={};
export const beforeAuthStateChanged=()=>()=>{};
export const onAuthStateChanged=(_auth,fn)=>{queueMicrotask(()=>fn(auth.currentUser));return ()=>{};};
export const getFunctions=()=>({});
export const httpsCallable=(_,name)=>async data=>({data:await window.webCall(name,data)});
export const doc=(_, ...segments)=>({segments,kind:'doc'});
export const collection=(_, ...segments)=>({segments,kind:'collection'});
export const limit=value=>({limit:value});
export const where=(key,_,value)=>({key,value});
export const query=(target,...constraints)=>({...target,constraints});
export function onSnapshot(target,onNext,onFailure){
 let prior=null,running=false,active=true;const seen=new Set();
 const poll=async()=>{
  if(!active||running)return;running=true;
  try{
   const data=await window.webSnapshot(target);if(!active)return;
   const signature=JSON.stringify(data);if(prior===signature)return;prior=signature;
   if(target.kind==='doc')onNext({metadata:{fromCache:false},data:()=>data});
   else {
    const changes=data.filter(x=>!seen.has(x.id)).map(x=>{seen.add(x.id);return {type:'added',doc:{id:x.id,data:()=>x}};});
    onNext({metadata:{fromCache:false},docChanges:()=>changes});
   }
  }catch(e){if(active)onFailure(e);}finally{running=false;}
 };
 const timer=setInterval(poll,120);void poll();return ()=>{active=false;clearInterval(timer);};
}`;

const {chromium}=req(join(root,'output/private-evaluation/analytics-v1-browser-deps/node_modules/playwright'));
const browser=await chromium.launch({channel:'chrome',headless:true});
const origin='https://vibelink3-888ba.web.app', path='/app/app.html?structuralChat=1';
const issues=[];
try{
 const pages=[];
 for(const uid of ids){
  const context=await browser.newContext({serviceWorkers:'block'});
  const requested=[];
  await context.addInitScript(id=>{window.testUid=id;window.structuralTimings=[];window.addEventListener('vibelink:structural-send-timing',e=>window.structuralTimings.push(e.detail));},uid);
  await context.exposeBinding('webCall',async(_,name,data)=>{
   assert(Object.hasOwn(operations,name),name);try{return await operations[name](uid,data);}
   catch(error){if(uid!==ids[2])console.error(JSON.stringify({fixtureAction:name,mode:data?.mode,reason:error.reason??error.code??'unknown'}));throw error;}
  });
  await context.exposeBinding('webSnapshot',(_,target)=>{
   const segments=target.segments;
   if(target.kind==='doc'){
    assert.deepEqual(segments,['conversation_memberships',uid]);
    return db.read(segments.join('/'))??null;
   }
   assert(segments.length===3&&segments[0]==='conversation_sessions'&&segments[2]==='e2ee_envelopes');
   assert(target.constraints.some(x=>x.key==='targetUserId'&&x.value===uid));
   return db.list(segments.join('/')).filter(x=>x.data.targetUserId===uid).map(x=>({...x.data,id:documentId(x)}));
  });
  await context.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname.slice(1);requested.push(p);
   if(req.method()!=='GET'){issues.push('unexpected-method');return route.abort();}
   if(/^https:\/\/www\.gstatic\.com\/firebasejs\/10\.11\.1\/firebase-(auth|firestore|functions)\.js$/.test(u.href))
    return route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':origin,'Cross-Origin-Resource-Policy':'cross-origin'},body:`export * from '${origin}/fixture-sdk.mjs';`});
   if(u.origin!==origin){issues.push('unexpected-origin');return route.abort();}
   // Do not add COOP/COEP in the fixture; the Hosting base does not enable them.
   const headers={};
   if(p==='app/app.html')return route.fulfill({contentType:'text/html',headers,body:`<!doctype html><meta charset="utf-8"><main id="home-view" class="view-section"><div><button id="connect-now-btn">Home legacy</button></div></main><script type="module">import {wireStructuralHome} from '/home/structural-web-gate.mjs';wireStructuralHome(document.getElementById('connect-now-btn'));</script>`});
   if(['fixture-sdk.mjs','login/firebase-config.js'].includes(p))return route.fulfill({contentType:'text/javascript',headers,body:p==='fixture-sdk.mjs'?fakeSdk:'export {app,auth,db} from "/fixture-sdk.mjs";'});
   if(!assets.has(p)){issues.push('unknown-asset:'+p);return route.abort();}
   return route.fulfill({contentType:p.endsWith('.wasm')?'application/wasm':p.endsWith('.css')?'text/css':'text/javascript',headers,body:assets.get(p)});
  });
  const page=await context.newPage();page.on('pageerror',e=>issues.push(e.message));
  await page.goto(origin+path);
  pages.push({page,requested,context});
 }
 const [a,b,excluded]=pages.map(x=>x.page);
 const selector=key=>`[data-structural="${key}"]`;
 const viewState=async(page,state)=>{
  try{await page.locator(`${selector('structural-preview')}[data-state="${state}"]`).waitFor({timeout:15000});}
  catch(error){console.error(JSON.stringify({wanted:state,state:await page.locator(selector('structural-preview')).getAttribute('data-state').catch(()=>null),
    status:await page.locator(selector('status')).innerText().catch(()=>null),issues}));throw error;}
 };
 await assert.rejects(eligible(ids[2],'access'),/structural-web-unavailable/);
 assert.equal(await excluded.locator(selector('structural-preview')).count(),0);
 assert(await excluded.locator('#connect-now-btn').isVisible());
 assert(!pages[2].requested.includes('home/structural-web-chat.mjs'));

 await a.locator(selector('start')).click(); await viewState(a,'queued');
 const preparedLegacy=await service.matchE2ee(ids[2],{requestId:'old_fixture_try_1',durationMinutes:15});
 assert.equal(preparedLegacy.status,'queued');
 assert.equal(db.list('conversation_match_pools/15/e2ee_members').length,1);
 await b.locator(selector('start')).click(); await Promise.all([viewState(a,'active'),viewState(b,'active')]);
 const room=db.list('conversation_sessions').find(r=>r.data.structuralScope===scopeId);
 assert(room);assert.deepEqual([...room.data.participants].sort(),ids.slice(0,2).sort());
 const roomId=documentId(room);
 assert.equal(db.list('conversation_match_pools/15/e2ee_members').length,1);
 await assert.rejects(service.matchE2ee(ids[0],{requestId:'legacy_try_from_pair',durationMinutes:15}),/conversation-scope-conflict/);
 await assert.rejects(service.resume(ids[0]),/conversation-scope-conflict/);
 await assert.rejects(service.end(ids[0],{roomId}),/conversation-scope-conflict/);
 // Let the initial membership-listener callbacks finish before timing sends.
 await wait(300);
 await a.waitForFunction(()=>document.querySelector('[data-structural="send"]:enabled'));
 await b.waitForFunction(()=>document.querySelector('[data-structural="send"]:enabled'));
 const resumeCount=()=>commands.filter(x=>x.mode==='resume').length;
 const resumesBefore=resumeCount();
 const messages=['Fictiv: astăzi testăm chatul web.', 'Fictiv: văd mesajul tău.', 'Fictiv: încheiem testul.'];
 for(const [i,body] of messages.entries()){
  const sender=i%2?b:a, recipient=i%2?a:b;
  await sender.locator(selector('message-input')).fill(body);
  await sender.locator(selector('message-input')).press('Enter');
  await sender.locator('[data-delivery="sending"]').waitFor();
  assert.equal(await recipient.getByText(body,{exact:true}).count(),0,'recipient cannot see an unconfirmed local echo');
  await recipient.getByText(body,{exact:true}).waitFor();
  await sender.locator('[data-delivery="sending"]').waitFor({state:'detached'});
  assert.equal(await sender.getByText(body,{exact:true}).count(),1);
 }
 assert.equal(outbound.length,3);assert(messages.every(x=>!JSON.stringify(outbound).includes(x)));
 assert.equal(resumeCount(),resumesBefore,'relay rate-limit updates must not cause resume calls');
 const timings=(await Promise.all([a,b].map(page=>page.evaluate(()=>window.structuralTimings)))).flat();
 const visible=timings.filter(x=>x.kind==='presentation');
 assert.equal(visible.length,3);assert(visible.every(x=>x.state==='confirmed'&&x.echoMs<100&&x.confirmationMs>=sendDelay));
 assert.equal(timings.filter(t=>t.kind==='transport').length,3);

 // A server-side stop must deny even a client with a still valid UI lease.
 // Replay only an existing *fictional* envelope to check that the service
 // refuses before returning a receipt; nothing is sent to a real relay.
 const openControl=db.read(CONTROL);
 db.seed(CONTROL,{...openControl,enabled:false});
 await assert.rejects(mailbox.send(ids[0],outbound[0]),/structural-web-unavailable/);
 await assert.rejects(eligible(ids[0],'access'),/structural-web-unavailable/);
 db.seed(CONTROL,openControl);

 await a.locator(selector('end')).click(); await Promise.all([viewState(a,'ended'),viewState(b,'ended')]);
 await assert.rejects(service.matchStructuralWeb(ids[0],{requestId:'another_fixture_room',durationMinutes:15}),/structural-web-room-already-used/);
 assert.equal(db.list('conversation_sessions').length,1);
 assert.equal(db.list(`conversation_sessions/${roomId}/e2ee_envelopes`).length,0);
 const summaries=[];
 for(const [i,page] of [a,b].entries()){
  assert.equal(await page.locator(selector('message-body')).count(),0);
  await page.reload();
  const result=await page.evaluate(async({uid,roomId})=>{
   const {openReleaseSummaryReader}=await import('/analytics/v1-release/summary-reader.mjs');
   const read=await openReleaseSummaryReader(uid,()=>true);
   try{const facts=await read.getFacts(roomId);return {status:facts?.status,ownTurns:facts?.structuralObservations?.reciprocity?.self?.turns,
    otherTurns:facts?.structuralObservations?.reciprocity?.partner?.turns,hasIntervals:Object.hasOwn(facts,'windowTiming')};}
   finally{read.close();}
  },{uid:ids[i],roomId});
  assert.deepEqual(result,{status:'factual-only',ownTurns:i===0?2:1,otherTurns:i===0?1:2,hasIntervals:false});
  summaries.push(result);
 }
 assert.deepEqual(issues,[]);
 const evidence={passed:true,scope:'Home adapter, real browser encryption/storage, in-memory Firebase services; no external calls',
  manifestSha256:sha(manifestBytes), approvedPairIsolated:true, excludedHomeUnchanged:true,roomCount:1,
  transportEnvelopes:3,artificialDelayMs:sendDelay,echoMs:visible.map(x=>x.echoMs),confirmationMs:visible.map(x=>x.confirmationMs),
  transportPhases:timings.filter(x=>x.kind==='transport'),relayRevocationEnforced:true,extraResumeOnSend:0,summaries,cloudWrites:0,modelCalls:0};
 await writeFile(join(stage,'web-browser-verification.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(evidence));
}finally{await browser.close();}
