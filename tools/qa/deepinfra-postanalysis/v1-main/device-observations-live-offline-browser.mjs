// Real Chrome / IndexedDB with no external requests. Only the terminal room
// metadata and already-received messages are simulated, not the resolver.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {lines,PROJECT} from './device-observation-live-scenario.mjs';

const {chromium}=createRequire(import.meta.url)(process.argv[2]||'playwright');
const origin='http://127.0.0.1:5527';
const root=new URL('../../../../',import.meta.url);
const participants=['qa-offline-p1','qa-offline-p2'];
const at=1700000000000,complete='qa_offline_complete',incomplete='qa_offline_incomplete';
const observedRequests=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
async function checkGuide(){
 const context=await browser.newContext({serviceWorkers:'block'});
 const cloudOrigin='https://qa.invalid',path='/synthetic-entry',service='/__device-observation-live';
 const auditConfig={cloudOrigin,functions:[],markers:['fixture-do-not-record'],runKey:at};
 const cfg={uid:participants[1],role:'P2',path,appUrl:'/proof'};
 const records=[],notAllowed=[];
 try{
  const html=`<!doctype html><html><head>
   <script id="device-live-audit-config" type="application/json">${JSON.stringify(auditConfig)}</script>
   <script src="${service}/audit.js"></script>
   <script>
    sessionStorage.setItem('device-live-trial',${JSON.stringify(JSON.stringify(cfg))});
    void fetch('/forbidden-local',{method:'POST',body:'fixture-do-not-record'}).catch(()=>{});
    void fetch('${cloudOrigin}/NotAnAllowedFunction').catch(()=>{});
   </script>
   </head><body><script type="module" src="${service}/browser.mjs"></script></body></html>`;
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===origin&&url.pathname===path+'/record'&&req.method()==='POST'){
    records.push(req.postDataJSON());return route.fulfill({status:204,body:''});
   }
   if(url.origin===origin&&req.method()==='GET'){
    if(url.pathname==='/proof')return route.fulfill({contentType:'text/html',body:html});
    if(url.pathname==='/frontend/login/firebase-config.js')
     return route.fulfill({contentType:'text/javascript',body:`export const db={},auth={currentUser:{uid:${JSON.stringify(cfg.uid)}},authStateReady:async()=>{}};`});
    for(const [endpoint,file] of [[service+'/audit.js','./device-observation-live-audit-diagnostic.js'],
     [service+'/browser.mjs','./device-observation-live-browser-diagnostic.mjs']]){
     if(url.pathname===endpoint)return route.fulfill({contentType:'text/javascript',body:await readFile(new URL(file,import.meta.url),'utf8')});
    }
    if(/^\/frontend\/[a-z0-9_/.-]+\.mjs$/i.test(url.pathname)&&!url.pathname.includes('..'))
     return route.fulfill({contentType:'text/javascript',body:await readFile(new URL(url.pathname.slice(1),root),'utf8')});
   }
   notAllowed.push('unexpected-request');return route.abort();
  });
  const page=await context.newPage();
  await page.goto(origin+'/proof');
  const warning=page.locator('#device-observation-live-diagnostic [role=status]');
  await warning.filter({hasText:'network-audit-blocked'}).waitFor();
  assert.match(await warning.textContent(),/plaintextMarker: 1/);
  assert.match(await warning.textContent(),/unlistedCallable: 1/);
  assert.equal(records.length,1);
  assert.equal(records[0].step,'diagnostic');
  assert.equal(records[0].audit.blocked,2);
  assert.deepEqual(records[0].categories,{plaintextMarker:1,forbiddenIntegration:0,unlistedCallable:1,
   invalidEnvelope:0,invalidEnvelopeEncoding:0,plaintextInEnvelope:0,cspConnectBlocked:0});
  assert(!/fixture-do-not-record|NotAnAllowedFunction/.test(JSON.stringify(records)));
  assert.deepEqual(notAllowed,[]);
  return {blocked:2,categories:records[0].categories,diagnosticPosts:1,externalRequests:0};
 }finally{await context.close();}
}
try{
 const results={};
 for(const [index,owner] of participants.entries()){
  const context=await browser.newContext({serviceWorkers:'block'});
  try{
   // No route is continued: even local module loads are served from files.
   await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==origin||request.method()!=='GET'||url.search){
     observedRequests.push('unexpected-request');
     return route.abort();
    }
    if(url.pathname==='/proof')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Device observation offline proof</title>'});
    if(!/^\/(frontend|functions)\/[a-z0-9_/.-]+\.mjs$/i.test(url.pathname)||url.pathname.includes('..')){
     observedRequests.push('unexpected-resource');return route.abort();
    }
    return route.fulfill({contentType:'text/javascript',body:await readFile(new URL(url.pathname.slice(1),root),'utf8')});
   });
   const page=await context.newPage();
   await page.goto(origin+'/proof');
   const metadataReads=await page.evaluate(async({lines,PROJECT,owner,participants,at,complete,incomplete})=>{
    const {openLocalConversationStore}=await import('/frontend/crypto/local-conversation-store.mjs');
    const {finishDeviceObservationsOnline}=await import('/frontend/analysis/indicators/device-observations-online-qa.mjs');
    const store=await openLocalConversationStore(owner);
    let reads=0;
    try{
     for(const [roomId,size] of [[complete,2],[incomplete,1]]){
      for(const [i,{text}] of lines.slice(0,size).entries())
       await store.put(roomId,'fictional_msg_'+i,{body:text,senderUid:participants[i],sentAtMs:at+150+i});
      if(await store.countRoomMessageRecords(roomId)!==size)throw Error('fixture-not-committed');
      await finishDeviceObservationsOnline({owner,roomId,contentStore:store,isCurrent:()=>true,
       admission:{project:PROJECT,owner,roomId,participants,startsAtMs:at,expiresAtMs:at+10000},
       readTerminal:async (...args)=>{
        if(args.length!==1||args[0]!==roomId)throw Error('unexpected-metadata-arguments');
        reads++;
        return {roomId,participants,encryptionMode:'e2ee-v1',schemaVersion:2,mode:'anonymous',status:'ended',
         startedAtMs:at+100,endedAtMs:at+1100,messageCount:2,encryptedMessageCount:2,contentRevision:2};
       },
       loadRules:()=>import('/functions/postanalysis-adaptive/attributed-facts-qa.mjs')});
     }
    }finally{store.close();}
    return reads;
   },{lines,PROJECT,owner,participants,at,complete,incomplete});
   assert.equal(metadataReads,2);
   const read=()=>page.evaluate(async({owner,complete,incomplete,lines})=>{
    const {openLocalConversationStore}=await import('/frontend/crypto/local-conversation-store.mjs');
    const {projectDemonstratedRooms,readDemonstratedSummary}=await import('/frontend/analysis/indicators/demonstrated-observations-v1.mjs');
    const store=await openLocalConversationStore(owner);
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(owner));
    const suffix=Array.from(new Uint8Array(hash)).slice(0,16).map(b=>b.toString(16).padStart(2,'0')).join('');
    const idb=request=>new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    const database=await idb(indexedDB.open('vibelink-e2ee-content-'+suffix,2));
    try{
     const rooms=[complete,incomplete],facts=await Promise.all(rooms.map(id=>store.getFacts(id)));
     return await Promise.all(projectDemonstratedRooms(owner,rooms,facts).map(async(row,i)=>{
      const id=rooms[i],summary=readDemonstratedSummary(facts[i]?.demonstrated,{owner,roomId:id});
      const stored=await idb(database.transaction('facts').objectStore('facts').get(id));
      return {...row,messages:await store.countRoomMessageRecords(id),
       schemaKeys:summary?Object.keys(summary).sort():[],
       noTranscript:lines.every(({text})=>!JSON.stringify(facts[i]??{}).includes(text)),
       encrypted:Boolean(stored&&Object.keys(stored).sort().join(',')==='ciphertext,iv,roomId'&&
        stored.ciphertext instanceof Uint8Array&&stored.iv instanceof Uint8Array)};
     }));
    }finally{database.close();store.close();}
   },{owner,complete,incomplete,lines});
   const before=await read();
   await page.reload();
   const after=await read();
   assert.deepEqual(after,before);
   const local={messages:0,noTranscript:true,encrypted:true};
   assert.deepEqual(after,[
    {number:1,status:index?'observed':'none',codes:index?['offered-choice']:[],
     schemaKeys:['codes','owner','roomId','version'],...local},
    {number:2,status:'unavailable',codes:[],schemaKeys:[],...local},
   ]);
   results['P'+(index+1)]={afterReload:after,metadataReads};
  }finally{await context.close();}
 }
 assert.deepEqual(observedRequests,[]);
 const guide=await checkGuide();
 console.log(JSON.stringify({passed:true,mode:'offline-chrome-real-indexeddb-simulated-reception',results,guide,
  unexpectedRequests:0,cloudCalls:0,modelCalls:0}));
}finally{await browser.close();}
