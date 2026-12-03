// Real browser integration test against the existing main app, using two
// isolated synthetic Auth/Firestore Emulator identities and real IndexedDB.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {prepareDirect} from '../../../../functions/postanalysis-direct/plan.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.argv[2]||'playwright');
const port=Number(process.argv[3]||5521);assert(Number.isSafeInteger(port)&&port>=5521&&port<=5530);
const origin='http://127.0.0.1:'+port,url=origin+'/frontend/app/app.html?directEmulator=1&conversationV2Pilot=1&analyticsV1=1';
const config=await fetch(origin+'/__direct/config').then(r=>r.json());
assert(config.observationsOnly===true&&config.qaOnly===true&&config.externalCallable===false);
const out=resolve('output/private-evaluation/2026-11-23-analysis-v1-demonstrated-emulator-1');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[],external=[],calls=[],verified={};
const copy={choice:'Ai ales explicit una dintre opțiunile oferite.',
 receipt:'Ai confirmat primirea mesajului. Replica nu arată cum ai folosit informația.',
 clarify:'Ai precizat ce sens aveai în vedere, ca răspuns la întrebarea interlocutorului.',empty:'Verificat, fără observații.'};
async function account(role){
 const context=await browser.newContext({viewport:{width:1500,height:1050},reducedMotion:'reduce'});
 await context.route('**/*',r=>[origin,'http://127.0.0.1:19499','http://127.0.0.1:19389'].includes(new URL(r.request().url()).origin)||r.request().url().startsWith('data:')?
  r.continue():(external.push(new URL(r.request().url()).hostname),r.abort()));
 await context.addInitScript(role=>sessionStorage.setItem('direct-main-role',role),role);
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>calls.push({role,path:new URL(r.url()).pathname}));
 await page.goto(url);await page.locator('#user-greeting').filter({hasText:role}).waitFor({timeout:30000});
 await page.waitForFunction(()=>!document.querySelector('#direct-start').disabled);
 return page;
}
const nav=(page,route)=>page.locator(`.nav-action[data-page=${route}]`).click();
async function progress(page,n){
 await page.locator(`#direct-analysis-progress[data-completed="${n}"]`).waitFor({timeout:15000});
 assert.equal(await page.locator('#direct-demonstrated-summary').isVisible(),n===3);
}
async function call(page,route,data){
 return page.evaluate(async({route,data})=>{
  const {auth}=await import('/frontend/login/firebase-config.js');
  const r=await fetch('/__direct/'+route,{method:'POST',headers:{'Content-Type':'application/json',
   'X-Direct-Nonce':globalThis.__VIBELINK_DIRECT_EMULATOR__.nonce,Authorization:'Bearer '+await auth.currentUser.getIdToken()},body:JSON.stringify(data)});
  return {ok:r.ok,value:await r.json()};
 },{route,data});
}
async function storage(page,ids){
 return page.evaluate(async ids=>{
  const {auth}=await import('/frontend/login/firebase-config.js'),{openLocalConversationStore}=await import('/frontend/crypto/local-conversation-store.mjs');
  const uid=auth.currentUser.uid,store=await openLocalConversationStore(uid);
  const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  const suffix=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(uid)))].slice(0,16)
   .map(b=>b.toString(16).padStart(2,'0')).join('');
  const database=await request(indexedDB.open('vibelink-e2ee-content-'+suffix,2));
  try{
   const records=await request(database.transaction('facts').objectStore('facts').getAll());
   return await Promise.all(ids.map(async roomId=>{
    const f=await store.getFacts(roomId),metadata=f?.demonstrated;
    const record=records.find(r=>r.roomId===roomId);
    return {messages:await store.countRoomMessageRecords(roomId),codes:metadata?.codes??null,
     currentBinding:metadata?.roomId===roomId&&metadata.owner===uid,
     persistedKeys:metadata?Object.keys(metadata).sort():[],
     encrypted:record?Object.keys(record).sort().join(',')==='ciphertext,iv,roomId'&&record.ciphertext instanceof Uint8Array&&record.iv instanceof Uint8Array:false};
   }));
  }finally{database.close();store.close();}
 },ids);
}
async function assertion(page,role){
 await progress(page,3);
 const visible=(await page.locator('#direct-demonstrated-summary article').allInnerTexts()).map(text=>text.replace(/\n\n+/g,'\n'));
 assert.deepEqual(visible,role==='P1'?[`Conversația 1\n${copy.choice}`,`Conversația 2\n${copy.receipt}`,`Conversația 3\n${copy.empty}`]:
  [`Conversația 1\n${copy.empty}`,`Conversația 2\n${copy.clarify}`,`Conversația 3\n${copy.empty}`]);
 assert.equal(await page.locator('#direct-analysis-cards article').count(),8);
 assert.equal(await page.locator('#direct-analysis-cards article:not([data-center="reciprocity"]):not([data-center="rhythm"]) meter').count(),0);
 for(const [center,text] of Object.entries(role==='P1'?{expression:copy.choice,listening:copy.receipt}:{repair:copy.clarify})){
  await page.locator(`#analytics-center-labels button[data-center="${center}"]`).click();
  assert.equal(await page.locator('#analytics-center-note').innerText(),text);
  assert.equal(await page.locator(`#indicator-card-${center} p`).innerText(),text);
  assert.equal(await page.locator(`#analytics-center-labels button[data-center="${center}"]`).getAttribute('data-value'),null);
 }
 await page.locator(`#analytics-center-labels button[data-center="${role==='P1'?'expression':'repair'}"]`).click();
 return visible;
}
try{
 const a=await account('P1'),b=await account('P2'),accounts=[[a,'P1'],[b,'P2']],ids=[];
 for(const [p] of accounts){await nav(p,'analytics');await progress(p,0);await nav(p,'home');}
 for(const [i,fixture] of ['QA-OBS-CHOICE','QA-OBS-REPAIR','QA-OBS-EMPTY'].entries()){
  for(const [p] of accounts)await p.locator('#direct-fixture').selectOption(fixture);
  const opened=a.waitForResponse(r=>r.url().endsWith('/__direct/start')&&r.ok());
  await a.locator('#direct-start').click();const {roomId,sourceTemplate}=await (await opened).json();
  const snapshotDigest=prepareDirect(sourceTemplate).source.snapshotDigest;
  await b.locator('#direct-start').click();
  for(const [p] of accounts){await p.locator('#messages-area .message-bubble').first().waitFor();await nav(p,'analytics');await progress(p,i);await nav(p,'home');}
  assert.deepEqual(await call(a,'readDemonstratedRoom',{roomId,snapshotDigest}),{ok:true,value:null});
  await a.locator('#direct-end').click();
  ids.push(roomId);
  for(const [p,role] of accounts){
   await p.locator('#direct-state[data-state="complete"]').waitFor({timeout:25000});
   const [record]=await storage(p,[roomId]);assert.equal(record.messages,0);assert(record.encrypted&&record.currentBinding);
   assert.deepEqual(record.persistedKeys,['codes','owner','roomId','version']);
   assert.deepEqual(record.codes,role==='P1'?[['offered-choice'],['receipt-only'],[]][i]:[[],['clarified-meaning'],[]][i]);
   assert.deepEqual(await call(p,'room',{roomId}),{ok:true,value:null});
   await nav(p,'analytics');await progress(p,i+1);if(i<2)await nav(p,'home');
  }
  assert.deepEqual(await call(a,'readDemonstratedRoom',{roomId,snapshotDigest:'0'.repeat(64)}),{ok:true,value:null});
 }
 for(const [page,role] of accounts){
  const first=await assertion(page,role),records=await storage(page,ids),proofReads=calls.filter(c=>c.role===role&&c.path==='/__direct/readDemonstratedRoom').length;
  await page.locator('#direct-analysis-progress').scrollIntoViewIfNeeded();
  await page.screenshot({path:resolve(out,`${role}-3of3.png`),animations:'disabled'});
  await page.reload();const afterReload=await assertion(page,role);
  assert.deepEqual(afterReload,first);assert.deepEqual(await storage(page,ids),records);
  assert.equal(calls.filter(c=>c.role===role&&c.path==='/__direct/readDemonstratedRoom').length,proofReads);
  await page.locator('#direct-analysis-progress').scrollIntoViewIfNeeded();
  await page.screenshot({path:resolve(out,`${role}-reload.png`),animations:'disabled'});
  verified[role]={first,afterReload,records};
 }
 await nav(a,'home');await a.locator('#direct-delete').click();await a.locator('#direct-state[data-state="cancelled"]').waitFor();
 assert.equal((await storage(a,[ids[2]]))[0].codes,null);assert.deepEqual((await storage(b,[ids[2]]))[0].codes,[]);
 await nav(a,'analytics');await progress(a,3);
 assert.match(await a.locator('#direct-demonstrated-summary article').last().innerText(),/Rezultatul observațiilor este indisponibil/);
 await a.reload();await progress(a,3);assert.equal(await a.locator('#direct-demonstrated-summary article').last().getAttribute('data-room-state'),'unavailable');
 await assertion(b,'P2');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 assert(!calls.some(x=>x.path==='/__direct/invoke'||x.path==='/__direct/readSemanticQaRoom'));
 const status=await call(b,'status',{});assert.deepEqual(status,{ok:true,value:{jobs:0,paidCalls:0,externalCallable:false}});
 const result={project:'demo-vibelink-direct-v1',progress:[0,1,2,3],verified,postDeletion:'P1 own local third summary unavailable; P2 unchanged; both at 3/3; no recomputation.',
  noSemanticMeters:true,modelCalls:0,replayJobs:0,externalRequests:0,errors:0};
 await writeFile(resolve(out,'browser-result.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(result));
}finally{await browser.close();}
