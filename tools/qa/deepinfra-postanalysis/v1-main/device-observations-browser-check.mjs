// Browser-level integration of the development app with a real Auth and
// Firestore emulator and a separate encrypted IndexedDB for each profile.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {deviceFixtureMetadata,deviceFixtureSource} from './device-observation-fixtures.mjs';
const {chromium}=createRequire(import.meta.url)(process.argv[2]||'playwright');
const reflectionCheck=process.argv.includes('--reflection');
const port=Number(process.argv.find(arg=>arg.startsWith('--port='))?.slice(7)??5522);
assert(Number.isSafeInteger(port)&&port>=5521&&port<=5530);
const origin='http://127.0.0.1:'+port,url=origin+'/frontend/app/app.html?directEmulator=1&conversationV2Pilot=1&analyticsV1=1'+
 (reflectionCheck?'&analyticsV1Rhythm=1':'');
const config=await fetch(origin+'/__direct/config').then(r=>r.json());
assert(config.qaOnly&&config.observationsOnly&&config.deviceObservations&&config.externalCallable===false);
const cases=deviceFixtureMetadata(),candidateTexts=cases.flatMap(c=>deviceFixtureSource(c.id,1700000000000).messages.map(m=>m.parts[0].text));
const expected={
 P1:[['receipt-only'],['clarified-meaning','own-choice'],reflectionCheck?[]:null],
 P2:[['offered-choice'],[],[]],
};
const browser=await chromium.launch({channel:'chrome',headless:true});
const external=[],requests=[],leaks=[],errors=[];
const allowed=new Set([origin,'http://127.0.0.1:19499','http://127.0.0.1:19389']);
const nav=(page,tab)=>page.locator(`.nav-action[data-page=${tab}]`).click();
const waitState=async(page,state)=>{
 try{await page.locator(`#direct-state[data-state="${state}"]`).waitFor({timeout:20000});}
 catch(error){const actual=await page.locator('#direct-state').getAttribute('data-state');
  throw Error(`expected-finalization-${state}; saw-${actual??'missing'}`,{cause:error});}
};
const ready=(page,role)=>page.locator('#user-greeting').filter({hasText:role}).waitFor({state:'attached',timeout:25000});
const progress=(page,n)=>page.locator(`#direct-analysis-progress[data-completed="${n}"]`).waitFor({timeout:15000});
const call=(page,route,data)=>page.evaluate(async({route,data})=>{
 const {auth}=await import('/frontend/login/firebase-config.js');
 const response=await fetch('/__direct/'+route,{method:'POST',headers:{'Content-Type':'application/json',
  'X-Direct-Nonce':globalThis.__VIBELINK_DIRECT_EMULATOR__.nonce,
  Authorization:'Bearer '+await auth.currentUser.getIdToken()},body:JSON.stringify(data)});
 return {status:response.status,value:await response.json()};
},{route,data});
async function account(role){
 const context=await browser.newContext({viewport:{width:1450,height:1000},reducedMotion:'reduce'});
 await context.route('**/*',r=>{
  const url=new URL(r.request().url());
  if(allowed.has(url.origin)||url.protocol==='data:')return r.continue();
  external.push(url.hostname);return r.abort();
 });
 await context.addInitScript(role=>{if(location.protocol==='http:')sessionStorage.setItem('direct-main-role',role);},role);
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.name));
 page.on('request',r=>{
  const path=new URL(r.url()).pathname;
  requests.push({method:r.method(),path});
  const wire=r.url()+'\n'+(r.postData()??'');
  let decoded=wire;try{decoded=decodeURIComponent(wire);}catch{/* still check raw */}
  if(candidateTexts.some(s=>wire.includes(s)||decoded.includes(s)||wire.includes(JSON.stringify(s).slice(1,-1))||
   decoded.includes(JSON.stringify(s).slice(1,-1))))leaks.push({method:r.method(),path});
 });
 await page.goto(url);await ready(page,role);
 return page;
}
async function storeView(page,roomIds,wipeRoom=null){
 return page.evaluate(async ({roomIds,wipeRoom,candidateTexts})=>{
  const {auth}=await import('/frontend/login/firebase-config.js');
  const {openLocalConversationStore}=await import('/frontend/crypto/local-conversation-store.mjs');
  const uid=auth.currentUser.uid,store=await openLocalConversationStore(uid);
  const request=r=>new Promise((ok,fail)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);});
  const key=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(uid)))].slice(0,16)
   .map(b=>b.toString(16).padStart(2,'0')).join('');
  const database=await request(indexedDB.open('vibelink-e2ee-content-'+key,2));
  try{
   if(wipeRoom)await store.clearRoom(wipeRoom);
   const sealed=await request(database.transaction('facts').objectStore('facts').getAll());
   return await Promise.all(roomIds.map(async roomId=>{
    const facts=await store.getFacts(roomId),summary=facts?.demonstrated,record=sealed.find(row=>row.roomId===roomId);
    return {messages:await store.countRoomMessageRecords(roomId),codes:summary?.codes??null,
     schemaKeys:summary?Object.keys(summary).sort():[],ownerMatch:summary?.owner===uid&&summary?.roomId===roomId,
     ...(facts?.windowTiming?{timing:{...facts.windowTiming}}:{}),
     containsText:candidateTexts.some(s=>JSON.stringify(facts??{}).includes(s)),
     factSealed:Boolean(record&&Object.keys(record).sort().join(',')==='ciphertext,iv,roomId'&&
      record.ciphertext instanceof Uint8Array&&record.iv instanceof Uint8Array)};
   }));
  }finally{database.close();store.close();}
 },{roomIds,wipeRoom,candidateTexts});
}
const assertRoom=(record,codes)=>{
 assert.deepEqual(record.codes,codes);
 assert.equal(record.messages,0);
 assert.equal(record.containsText,false);
 assert.equal(record.factSealed,true);
 assert.equal(record.ownerMatch,codes!==null);
 assert.deepEqual(record.schemaKeys,codes===null?[]:['codes','owner','roomId','version']);
};
async function verifyAnalytics(page,role,ids){
 await progress(page,3);
 const state=expected[role].map(c=>c===null?'unavailable':c.length?'observed':'none');
 const rendered=await page.locator('#direct-demonstrated-summary article').evaluateAll(rows=>rows.map(x=>x.dataset.roomState));
 assert.deepEqual(rendered,state);
 const cards=page.locator('#direct-demonstrated-summary article');
 assert.match(await cards.first().innerText(),role==='P1'?/Ai confirmat primirea/:/Ai ales explicit/);
 assert.match(await cards.nth(1).innerText(),role==='P1'?/Ai precizat ce sens/:/Verificat, fără observații/);
 assert.match(await cards.last().innerText(),role==='P1'&&!reflectionCheck?/indisponibil/:/Verificat, fără observații/);
 assert.equal(await page.locator('#direct-analysis-cards article').count(),8);
 assert.equal(await page.locator('#direct-analysis-cards article:not([data-center="reciprocity"]):not([data-center="rhythm"]) meter').count(),0);
 const rows=await storeView(page,ids);rows.forEach((row,i)=>assertRoom(row,expected[role][i]));
 if(reflectionCheck){
  const reflection=page.locator('#analysis-final-reflection');
  await reflection.getByRole('heading',{name:'Reflecția finală'}).waitFor();
  const own=role==='P1'?5:4;
  const node=page.locator('.indicator-synapse-node[data-center="reciprocity"]');
  const card=page.locator('#indicator-card-reciprocity');
  const label=await card.locator('strong').innerText();
  assert.match(label,new RegExp(own+' din 9 ture'));
  assert.equal(Number(await node.getAttribute('data-value')),100*own/9);
  assert.equal(await card.locator('meter').evaluate(n=>n.value),100*own/9);
  assert((await node.getAttribute('aria-label')).includes(label));
  assert((await reflection.locator('[data-center="reciprocity"]').innerText()).includes(label));
  const rhythm=page.locator('#indicator-card-rhythm'),r=reflection.locator('[data-center="rhythm"]');
  const intervals=rows.flatMap(row=>{
   assert.deepEqual(Object.keys(row.timing).sort(),['selfIntervalsMs','version']);
   assert.equal(row.timing.version,1);
   assert(row.timing.selfIntervalsMs.every(n=>n===1));
   return row.timing.selfIntervalsMs;
  });
  assert.equal(intervals.length,role==='P1'?4:2);
  assert.equal(await rhythm.getAttribute('data-status'),role==='P1'?'visible':'insufficient');
  assert.equal(await r.getAttribute('data-status'),await rhythm.getAttribute('data-status'));
  assert.equal(await rhythm.locator('meter').count(),0);
  if(role==='P1')assert((await r.innerText()).includes(await rhythm.locator('strong').innerText()));
  else assert.match(await r.innerText(),/Prea puține intervale/);
  assert.match(await reflection.locator('[data-status="not-validated"]').innerText(),/Claritate.*Reflecție/);
  assert.deepEqual(await reflection.locator('[data-room-state]').evaluateAll(items=>items.map(x=>x.dataset.roomState)),state);
  return {states:rendered,records:rows,reciprocity:label,rhythm:await r.innerText()};
 }
 return {states:rendered,records:rows};
}
try{
 const a=await account('P1'),b=await account('P2'),accounts=[['P1',a],['P2',b]],ids=[];
 for(const [,page] of accounts){await nav(page,'analytics');await progress(page,0);await nav(page,'home');}
 for(const [index,fixture] of cases.entries()){
  for(const [,page] of accounts)await page.locator('#direct-fixture').selectOption(fixture.id);
  const opened=a.waitForResponse(r=>r.url().endsWith('/__direct/start')&&r.ok());
  await a.locator(reflectionCheck?'#connect-now-btn':'#direct-start').click();
  const metadata=await (await opened).json(),{roomId}=metadata;
  assert.equal(metadata.messageCount,fixture.authors.length);
  assert(!Object.hasOwn(metadata,'sourceTemplate')&&!Object.hasOwn(metadata,'messageBindings')&&!Object.hasOwn(metadata,'codes'));
  ids.push(roomId);
  await b.locator(reflectionCheck?'#connect-now-btn':'#direct-start').click();
  for(const [,page] of accounts){
   await page.locator('#messages-area .message-bubble').nth(fixture.authors.length-1).waitFor();
   assert.equal((await storeView(page,[roomId]))[0].messages,fixture.authors.length);
  }
  if(index===1){
   // P1 learns about B's end only on return, with local encrypted messages.
   await a.goto('about:blank');
   await b.locator('#direct-end').click();await waitState(b,'complete');
   await a.goto(url);await ready(a,'P1');await waitState(a,'complete');
  }else{
   if(index===2&&!reflectionCheck)assert.equal((await storeView(a,[roomId],roomId))[0].messages,0);
   await a.locator('#direct-end').click();
  }
  for(const [role,page] of accounts){
   await waitState(page,expected[role][index]===null?'unavailable':'complete');
   assertRoom((await storeView(page,[roomId]))[0],expected[role][index]);
   assert.deepEqual(await call(page,'room',{roomId}),{status:200,value:null});
   await nav(page,'analytics');await progress(page,index+1);if(index<2)await nav(page,'home');
  }
 }
 const verified={};
 for(const [role,page] of accounts){
  const first=await verifyAnalytics(page,role,ids);
  await page.reload();await ready(page,role);
  const afterReload=await verifyAnalytics(page,role,ids);assert.deepEqual(afterReload,first);
  verified[role]=afterReload;
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(leaks,[]);
 for(const endpoint of ['/__direct/readDemonstratedRoom','/__direct/readSemanticQaRoom','/__direct/invoke'])
  assert(!requests.some(r=>r.path===endpoint));
 const refused=await call(b,'readDemonstratedRoom',{roomId:ids[0],snapshotDigest:'0'.repeat(64)});
 assert.deepEqual(refused,{status:400,value:{error:'device-observations-no-server-projection'}});
 assert.deepEqual(await call(b,'status',{}),{status:200,value:{jobs:0,paidCalls:0,externalCallable:false}});
 const result={project:config.projectId,passed:true,mode:'device-observations',fixtures:cases.map(c=>c.id),
  input:'fictional messages seeded locally; encrypted IndexedDB, Auth and Firestore emulator are real; Signal relay simulated',
  progress:[0,1,2,3],verified,returnProof:'P1 observed room B after returning, before local erasure',
  missingProof:reflectionCheck?'Not injected; both profiles used complete transcripts.':
   'P1 room C had no local text; unavailable while P2 has verified-empty',
  persistedTextInSummaries:0,localTranscriptRecordsAfterEnd:0,outboundMessageTextRequests:0,externalRequests:0,
  serverResolutionCallsFromApp:0,serverProjectionNegativeControl:refused.status,modelCalls:0};
 if(!reflectionCheck){
  const out=resolve('output/private-evaluation/2026-11-28-device-observations-emulator');
  await mkdir(out,{recursive:true});
  await writeFile(resolve(out,'browser-result.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
 }
 console.log(JSON.stringify(result));
}finally{await browser.close();}
