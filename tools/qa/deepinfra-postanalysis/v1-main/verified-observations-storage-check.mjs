import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {demonstratedFixtures} from './demonstrated-fixtures.mjs';
import {APP_ID,CONTROL,PAIR,PROJECT,TRIAL,makeVerifiedObservationsQaRead} from './verified-observations-cloud-candidate.mjs';

// Isolated offline regression: actual browser IndexedDB, WebCrypto and
// Analytics/Synapse; callable logic runs against in-memory fixture metadata
// through a test-intercepted HTTP boundary. No Firebase or model request.
const playwright=process.argv[2];
assert(playwright,'supply the installed Playwright index.js path');
const {chromium}=createRequire(import.meta.url)(resolve(playwright));
const frontend=fileURLToPath(new URL('../../../../frontend/',import.meta.url));
const app=express();
const analytics=await readFile(resolve(frontend,'analytics/analytics.html'),'utf8');
app.get('/',(_req,res)=>res.type('html').send('<!doctype html><title>Verified QA storage regression</title>'+
 '<style>#analytics-neural-scene{width:900px;height:460px;position:relative}</style>'+analytics));
app.use('/frontend',express.static(frontend));
const server=app.listen(0,'127.0.0.1');
let browser;
try {
 await once(server,'listening');
 const origin=`http://127.0.0.1:${server.address().port}`;
 browser=await chromium.launch({channel:'chrome',headless:true});
 const accounts=Object.entries(PAIR).map(([role,uid])=>({role,uid}));
 const fixtures=demonstratedFixtures();
 const rooms=fixtures.map(({source},index)=>({index,roomId:`qa-no-cloud-room-${index}`,
  messages:source.messages.map(m=>({id:`qa-msg-${index}-${m.position}`,
   body:m.parts.map(p=>p.text).join(''),senderUid:PAIR[m.author],sentAtMs:m.sentAtMs}))}));
 const expected={P1:[['offered-choice'],['receipt-only'],[]],P2:[[],['clarified-meaning'],[]]};
 const endpoint='https://us-central1-'+PROJECT+'.cloudfunctions.net/getVerifiedConversationObservationsQaV1';
 const records=new Map(), now=2_000_000, startsAtMs=now-10_000, endedAtMs=now-1000, expiresAtMs=startsAtMs+3600_000;
 records.set(CONTROL,{schemaVersion:1,enabled:true,trialId:TRIAL,startsAtMs,expiresAtMs,accountsByRole:PAIR,
  physicalRoomIdsByFixture:Object.fromEntries(fixtures.map(({source},i)=>[source.id,rooms[i].roomId]))});
 for(const uid of Object.values(PAIR)){
  for(const family of ['v2','e2ee'])records.set(`conversation_${family}_pilots/${uid}`,{schemaVersion:1,enabled:true,uid,trialId:TRIAL,expiresAtMs});
  records.set(`conversation_e2ee_accounts/${uid}/devices/1`,{registered:true,enabled:true});
 }
 const snapshots=rooms.map(({roomId,messages})=>{
  const terminal={roomId,encryptionMode:'e2ee-v1',status:'ended',messageCount:messages.length,contentRevision:messages.length,
   participants:Object.values(PAIR),startedAtMs:startsAtMs,endedAtMs};
  records.set('conversation_sessions/'+roomId,terminal);
  for(const uid of Object.values(PAIR))records.set(`conversation_memberships/${uid}/analysis_sources/${roomId}`,
   {schemaVersion:1,uid,roomId,source:'conversation-service-v2',status:'ended',endedAtMs,messageCount:messages.length,contentRevision:messages.length});
  return terminal;
 });
 const handle=makeVerifiedObservationsQaRead({projectId:PROJECT,withReadSnapshot:body=>body(async path=>records.get(path)),now:()=>now});
 const transport={P1:[],P2:[]};
 const pages={};
 for (const [role,owner] of Object.entries(PAIR)) {
  const profile=await browser.newContext({serviceWorkers:'block'});
  await profile.route('**/*',async route=>{
   const req=route.request(), url=req.url();
   if(url.startsWith(origin+'/'))return route.continue();
   if(url!==endpoint)return route.abort();
   const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   assert.equal(req.method(),'POST');
   try{
    const value=await handle({app:{appId:APP_ID},auth:{uid:owner,token:{email_verified:true}},data:req.postDataJSON().data});
    transport[role].push(200);return route.fulfill({status:200,headers,json:value});
   }catch(error){
    const status=error.code==='permission-denied'?403:400;
    transport[role].push(status);return route.fulfill({status,headers,json:{code:'functions/'+error.code,reason:error.message}});
   }
  });
  const page=await profile.newPage();pages[role]=page;await page.goto(origin);
  const result=await page.evaluate(async ({rooms,owner,accounts,trialId,snapshots,endpoint})=>{
   const {openLocalConversationStore}=await import('/frontend/crypto/local-conversation-store.mjs');
   const {chooseVerifiedQaResumeEnd,finalizeBeforeGenericRetention,finishVerifiedQaRoom}=
    await import('/frontend/analysis/indicators/verified-observations-cloud-qa.mjs');
   const {appendObservationQaTrace,readObservationQaTrace}=await import('/frontend/analysis/indicators/verified-observations-trace.mjs');
   const store=await openLocalConversationStore(owner), concurrent=await openLocalConversationStore(owner);
   const callOnce=async payload=>{
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:payload})});
    const data=await response.json();
    if(!response.ok)throw Object.assign(Error('synthetic HTTP failure'),{code:data.code,details:{reason:data.reason}});
    return data;
   };
   const context=index=>({index,accounts,trialId});
   const trace=slot=>(s,c)=>appendObservationQaTrace(slot,s,c);
   const finish=(end,source,report,contentStore=store)=>finishVerifiedQaRoom({...end,contentStore,owner,source,trace:report,
    isCurrent:()=>true,readConfirmedRoom:async id=>snapshots.find(r=>r.roomId===id),callOnce,observeTransport:true});
   try {
    // Reproduce the old ordering: generic resume stores facts and removes
    // the transcript before an observation resolver gets its durable claim.
    const legacy='qa-legacy-order';
    for(const message of rooms[1].messages)await store.put(legacy,message.id,message);
    const legacyTrace=[];
    await store.retainOnlyRoom(null,undefined,()=> (...r)=>legacyTrace.push(r));
    await finish({roomId:legacy,room:{...snapshots[1],roomId:legacy},context:context(1)},'resume',(...r)=>legacyTrace.push(r));
    const legacyResult={trace:legacyTrace,code:(await store.getFacts(legacy))?.demonstrated??null,remaining:await store.countRoomMessageRecords(legacy)};

    for(const fixture of rooms){
     const {index,roomId,messages}=fixture;
     for(const m of messages)await store.put(roomId,m.id,m);
     const {contentRevision,...projection}=snapshots[index];
     const end=chooseVerifiedQaResumeEnd({status:'ended',roomId,room:projection},()=>context(index));
     const report=trace('ABC'[index]);
     if(index===1)await finalizeBeforeGenericRetention(end,async candidate=>{
      await Promise.all([finish(candidate,'resume',report),finish(candidate,'resume',report,concurrent)]);
     },()=>store.retainOnlyRoom(null));
     else await finish({...end,room:snapshots[index]},'live',report);
    }
    const unavailable='qa-room-read-error';
    for(const m of rooms[0].messages)await store.put(unavailable,m.id,m);
    await finish({roomId:unavailable,room:{...snapshots[0],roomId:unavailable},context:context(0)},'live',trace('untracked'));
    return {legacyResult,trace:readObservationQaTrace(),zeroAfterError:await store.countRoomMessageRecords(unavailable),
     codesOnError:(await store.getFacts(unavailable))?.demonstrated??null};
   }finally{store.close();concurrent.close();}
  },{rooms,owner,accounts,trialId:TRIAL,snapshots,endpoint});
  assert.deepEqual(result.legacyResult,{trace:[['route','generic'],['storage','stored-factual-only'],['storage','erased'],
   ['route','observation-resume'],['claim','already-claimed']],code:null,remaining:0});
  assert.equal(result.zeroAfterError,0);assert.equal(result.codesOnError,null);
  const code=(slot,stage,value)=>result.trace[slot].some(e=>e.stage===stage&&e.code===value);
  assert(code('B','route','observation-resume')&&code('B','terminal','read-started')&&code('B','claim','already-claimed'));
  assert(code('untracked','network','http-403')&&code('untracked','request','qa-room-not-approved'));
  for(const [i,slot] of [...'ABC'].entries()){
   assert(code(slot,'input','verified')&&code(slot,'network','http-200'));
   assert(code(slot,'storage',expected[role][i].length?'stored-observations':'stored-empty')&&code(slot,'storage','erased'));
  }
  assert.deepEqual(transport[role],[200,200,200,403]);
 }
 const read=async role=>pages[role].evaluate(async ({owner,roomIds,center})=>{
  const {openLocalConversationStore}=await import('/frontend/crypto/local-conversation-store.mjs');
  const {readOnlineQaWindow}=await import('/frontend/analytics/analytics.account-window.mjs');
  const {mountAnalysisWindowView}=await import('/frontend/analysis/direct-base/main-app/analytics.mjs');
  const fetchPage=async()=>({schemaVersion:2,source:'conversation-service-v2',window:'page',generation:1,examinedSources:3,hasMore:false,
   sources:roomIds.map((roomId,i)=>({roomId,endedAtMs:i+100,messageCount:[2,3,2][i],completedPulseRounds:0,sharedPulseChoices:0,
    completedDiscoveryRounds:0,firstTryDiscoveries:0,afterHintDiscoveries:0}))});
  const trace=[];
  const result=await readOnlineQaWindow({owner,isCurrent:()=>true,ownerAllowed:()=>true,fetchPage,openStore:openLocalConversationStore,
   inspectStoredCounts:true,includeRhythm:false,includeDemonstrated:true,observationTrace:(_id,stage,code)=>trace.push([stage,code])});
  const container=document.querySelector('#conversation-analytics');
  const view=mountAnalysisWindowView(container,{onlineQa:true,observationsQa:true});
  try{
   view.render('ready',result.view);
   container.querySelector(`#analytics-center-labels [data-center="${center}"]`).click();
   return {view:result.view.demonstrated,messageCounts:result.localMessageRecords,trace,
    progress:container.querySelector('#direct-analysis-progress').dataset.completed,
    cards:[...container.querySelectorAll('#direct-demonstrated-summary article')].map(a=>({state:a.dataset.roomState,text:a.innerText})),
    detail:container.querySelector('#analytics-center-note').innerText,centerCard:container.querySelector(`#indicator-card-${center} p`).innerText};
  }finally{view.destroy();}
 },{owner:PAIR[role],roomIds:rooms.map(r=>r.roomId),center:role==='P1'?'expression':'repair'});
 const first={};
 for(const role of Object.keys(PAIR)){
  first[role]=await read(role);assert.deepEqual(first[role].messageCounts,[0,0,0]);
  assert.deepEqual(first[role].view.map(r=>r.codes),expected[role]);
  assert.equal(first[role].progress,'3');assert(first[role].trace.some(row=>row.join()==='card-read,factual-record'));
  assert.equal(first[role].detail,first[role].centerCard);
  assert.match(first[role].detail,role==='P1'?/Ai ales explicit/:/Ai precizat ce sens/);
  assert.match(first[role].cards[2].text,/Verificat, fără observații/);
  await pages[role].reload();assert.deepEqual(await read(role),first[role]);
 }
 const duplicate=await pages.P1.evaluate(async ({owner,roomId})=>{
  const {openLocalConversationStore}=await import('/frontend/crypto/local-conversation-store.mjs');
  const store=await openLocalConversationStore(owner);
  try {
   await store.deleteRoomFacts(roomId);
   let calls=0;
   await store.finishRoom(roomId,null,async()=>{calls++;return null;});
   return calls;
  }finally{store.close();}
 },{owner:PAIR.P1,roomId:rooms[1].roomId});
 assert.equal(duplicate,0);
 await Promise.all(Object.values(pages).map(page=>page.reload()));
 const one=await read('P1'),two=await read('P2');
 assert.deepEqual(one.view.map(r=>r.status),['observed','unavailable','none']);
 assert.deepEqual(two,first.P2);
 assert.deepEqual(one.messageCounts,[0,0,0]);
 assert.equal(one.progress,'3');assert.match(one.cards[1].text,/Rezultatul observațiilor este indisponibil/);
 assert.deepEqual(transport,{P1:[200,200,200,403],P2:[200,200,200,403]});
 console.log(JSON.stringify({profiles:2,rooms:3,firstFailureReproduced:'generic-retention-before-observation-claim',
  localHttp:transport,repeatReads:0,zeroMessages:true,p1RoomB:'unavailable',p2RoomB:'clarified-meaning',
  retainedAfterReload:true,synapseMatchesCard:true,cloudCalls:0}));
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
