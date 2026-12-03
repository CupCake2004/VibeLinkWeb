import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {referenceStructuralWindow} from './structural-online-trial.mjs';
const {chromium}=createRequire(import.meta.url)(process.argv[2]||'playwright');
const integrated=process.argv.includes('--v1-integrated');
const pilot=process.argv.includes('--v1-pilot'),rhythmV1=integrated||process.argv.includes('--v1-rhythm');
assert(!(pilot&&rhythmV1),'release pilot is Reciprocity-only');
const v1=pilot||rhythmV1||process.argv.includes('--v1');
const origin='http://127.0.0.1:5520',v1Url=origin+'/frontend/app/app.html?directEmulator=1&conversationV2Pilot=1'+(v1?'&analyticsV1=1':'');
const url=v1Url+(integrated?'&analyticsV1IntegratedQa=1':rhythmV1?'&analyticsV1Rhythm=1':pilot?'&analyticsV1Pilot=1':'');
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[],external=[];
const traces=[];
const appRequests=new Map();
let control, grantDocs, approve;
async function pilotFixture(){
 const config=await fetch(origin+'/__direct/config',{redirect:'error',signal:AbortSignal.timeout(5000)}).then(r=>r.json());
 assert(config.qaOnly&&config.externalCallable===false&&config.projectId==='demo-vibelink-direct-v1');
 assert.equal(config.firestorePort,19389);
 process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:19389';
 const req=createRequire(new URL('../../../../functions/package.json',import.meta.url));
 const {initializeApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
 const {CONTROL,GRANTS}=req('./conversation.reciprocity-pilot');
 const db=getFirestore(initializeApp({projectId:config.projectId},'reciprocity-pilot-test'));
 const rolloutId='local-reciprocity-beta';
 control=db.doc(CONTROL);
 grantDocs=Object.fromEntries(config.identities.map(({role,uid})=>[role,db.doc(GRANTS+'/'+uid)]));
 approve=async role=>{
  const {uid}=config.identities.find(identity=>identity.role===role);
  const grant={schemaVersion:1,uid,enabled:true,expiresAtMs:Date.now()+5*60_000};
  const batch=db.batch();
  batch.set(db.doc('conversation_v2_pilots/'+uid),grant);
  batch.set(grantDocs[role],{...grant,rolloutId});
  await batch.commit();
 };
 assert.equal((await control.get()).exists,false);
 return ()=>control.set({schemaVersion:1,enabled:true,rolloutId});
}
async function account(role,{analysisOnly=false,requests=[]}={}){
 const context=await browser.newContext({viewport:{width:1250,height:950},reducedMotion:'reduce'});
 await context.route('**/*',r=>/^http:\/\/127\.0\.0\.1:(5520|19499|19389)\//.test(r.request().url())||r.request().url().startsWith('data:')?r.continue():(external.push(r.request().url()),r.abort()));
 if(analysisOnly)await context.addInitScript(role=>{sessionStorage.setItem('direct-main-role',role);},role);
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>requests.push(new URL(r.url()).pathname));
 await page.goto(url+(analysisOnly?'#analytics':''));
 if(analysisOnly)return page;
 await page.locator('#direct-identity').waitFor();await ready(page,'P1');
 if(role==='P2'){await page.locator('#direct-identity').selectOption(role);await ready(page,role);}
 return page;
}
async function ready(page,role){
 await page.locator('#user-greeting').filter({hasText:role}).waitFor({timeout:30000});
 await page.waitForFunction(()=>!document.querySelector('#direct-start').disabled||document.body.classList.contains('direct-room-open'));
}
const nav=(page,route)=>page.locator(`.nav-action[data-page=${route}]`).click();
async function qaCall(page,route,data){
 const {ok,response}=await page.evaluate(async({route,data})=>{
  const {auth}=await import('/frontend/login/firebase-config.js');
  const r=await fetch('/__direct/'+route,{method:'POST',headers:{'Content-Type':'application/json',
    'X-Direct-Nonce':globalThis.__VIBELINK_DIRECT_EMULATOR__.nonce,Authorization:'Bearer '+await auth.currentUser.getIdToken()},body:JSON.stringify(data)});
  return {ok:r.ok,response:await r.json()};
 },{route,data});
 assert(ok,`emulator ${route}: ${response?.error??'unexpected response'}`);
 return response;
}
const facts=page=>qaCall(page,'getConversationAnalysisPageV2',{cursor:null,generation:null});
async function progress(page,count){
 await page.locator(`#direct-analysis-progress[data-completed="${count}"]`).waitFor({timeout:15000});
 assert.equal(await page.locator('#direct-analysis-window').isVisible(),count===3);
 assert.equal(await page.locator('#direct-analysis-cards article').count(),count===3?8:0);
}
async function proof(page,role){
 await page.locator('#direct-check').click();
 await page.waitForFunction(()=>document.querySelector('#direct-diagnostics').textContent.includes('resultPresent'));
 const d=JSON.parse(await page.locator('#direct-diagnostics').textContent());
 assert(d.encrypted&&d.keyNonExtractable&&d.indexedDBReal&&d.resultPresent&&d.factsPresent);
 assert.equal(d.messages,0,`${role}: transcript retained`);
 assert.equal((await page.evaluate(()=>window.__VIBELINK_DIRECT_RUNTIME__.personal())).role,role);
}
async function checkResult(page,role){
 await progress(page,3);
 const reference=referenceStructuralWindow(traces),expected=reference.byRole[role];
 const seconds=new Intl.NumberFormat('ro-RO',{maximumFractionDigits:1}).format(expected.medianSeconds);
 const card=page.locator('#indicator-card-rhythm');
 if(v1){
  assert.match(await page.locator('#analytics-subtitle').innerText(),/Analytics V1/);
  assert.equal(await card.getAttribute('data-status'),rhythmV1?'visible':'unavailable');
  const receipts=(await facts(page)).sources.filter(s=>s.messageCount>0);
  const saved=await page.evaluate(async ids=>{
   const {auth}=await import('/frontend/login/firebase-config.js');
   const {openLocalConversationStore}=await import('/frontend/crypto/local-conversation-store.mjs');
   const store=await openLocalConversationStore(auth.currentUser.uid);
   try{return await Promise.all(ids.map(async id=>{
    const fact=await store.getFacts(id);
    return {roomId:fact?.roomId,status:fact?.status,timing:fact?.windowTiming??null};
   }));}finally{store.close();}
  },receipts.map(s=>s.roomId));
  assert.deepEqual(saved.map(({roomId,status})=>({roomId,status})),receipts.map(({roomId})=>({roomId,status:'factual-only'})));
  if(rhythmV1){
   for(const {timing} of saved){
    assert.deepEqual(Object.keys(timing).sort(),['selfIntervalsMs','version']);
    assert.equal(timing.version,1);
    assert.deepEqual(timing.selfIntervalsMs,[...timing.selfIntervalsMs].sort((a,b)=>a-b));
   }
   assert.deepEqual(saved.flatMap(({timing})=>timing.selfIntervalsMs).sort((a,b)=>a-b),expected.intervalsMs);
  }else assert(saved.every(({timing})=>timing===null));
 }
 if(!v1||rhythmV1){
  assert((await card.innerText()).includes(seconds+' s'));
  assert((await card.innerText()).includes(expected.samples+' intervale'));
 }
 assert.equal(await card.locator('meter').count(),0);
 const share=await page.locator('#indicator-card-reciprocity meter').evaluate(m=>m.value);
 assert.equal(share,expected.turnSharePct);
 assert.equal(Number(await page.locator('#analytics-center-labels [data-center=reciprocity]').getAttribute('data-value')),share);
 assert((await page.locator('#indicator-card-reciprocity').innerText()).includes(expected.turns+' din '+reference.totalTurns+' ture'));
 if(integrated)await checkSemanticCards(page,role);
 else{
  assert.equal(await page.locator('#analytics-center-labels [data-center=clarity]').getAttribute('data-state'),'not-validated');
  assert.equal(await page.locator('#indicator-card-clarity meter').count(),0);
 }
 const selected=v1&&!rhythmV1?'reciprocity':'rhythm';
 await page.locator('#analytics-center-labels [data-center='+selected+']').click();
 assert.equal(await page.locator('#analytics-neural-scene').getAttribute('data-selected-center'),selected);
 const detail=selected==='rhythm'?seconds+' s':new Intl.NumberFormat('ro-RO',{maximumFractionDigits:1}).format(share)+'%';
 assert((await page.locator('#analytics-center-status').innerText()).includes(detail));
 console.log(`${role}: ${expected.turns}/${reference.totalTurns} turns; ${rhythmV1||!v1?`${expected.medianSeconds} s / ${expected.samples} intervals`:'Rhythm disabled'}; independent reference matched.`);
}
// Independent counts from the selected archived QA references (disputes not counted).
const semanticExpected={P1:{clarity:1500/17,continuity:1100/12,listening:1000/11,expression:100,repair:600/8,reflection:80},
 P2:{clarity:1600/17,continuity:1500/16,listening:1000/13,expression:100,repair:700/8,reflection:null}};
async function checkSemanticCards(page,role){
 assert.match(await page.locator('#direct-analysis-window').innerText(),/referințe QA fixate, nu predicții/);
 for(const [center,value] of Object.entries(semanticExpected[role])){
  const card=page.locator('#indicator-card-'+center),node=page.locator(`#analytics-center-labels [data-center=${center}]`),meter=card.locator('meter');
  assert.equal(await card.getAttribute('data-status'),value===null?'insufficient':'visible');
  if(value===null){
   assert.equal(await meter.count(),0);assert.equal(await node.getAttribute('data-value'),null);
   await node.click();assert.match(await page.locator('#analytics-center-note').innerText(),/Prea puține observații/);
  }else{
   assert.equal(await meter.evaluate(m=>m.value),value);
   assert.equal(Number(await node.getAttribute('data-value')),value);
  }
 }
}
try{
 const aRequests=[],bRequests=[];
 const a=await account('P1',{requests:aRequests}),b=await account('P2',{requests:bRequests}),accounts=[[a,'P1'],[b,'P2']];
 appRequests.set(a,aRequests);appRequests.set(b,bRequests);
 if(pilot){
  const turnOn=await pilotFixture();
  for(const [page] of accounts){
   await nav(page,'analytics');
   await page.locator('#direct-analysis-progress[data-phase=denied]').waitFor();
   assert.equal(await page.locator('#direct-analysis-window').isVisible(),false);
   await nav(page,'home');
  }
  await turnOn();
  await approve('P1');
  await nav(a,'analytics');await progress(a,0);
  await nav(b,'analytics');await b.locator('#direct-analysis-progress[data-phase=denied]').waitFor();
  await nav(a,'home');await nav(b,'home');
  await approve('P2');
 }
 for(const [page] of accounts){await nav(page,'analytics');await progress(page,0);await nav(page,'home');}
 if(integrated)assert([...appRequests.values()].every(requests=>!requests.includes('/__direct/readSemanticQaRoom')));
 const empty=await qaCall(a,'start',{fixtureId:'NEW-RO-02',scenario:'empty'});
 await a.evaluate(roomId=>window.__VIBELINK_DIRECT_RUNTIME__.conversationCommand('endConversationV2',{roomId}),empty.roomId);
 for(const [page] of accounts){
  const p=await facts(page);
  assert.deepEqual(p.sources.map(s=>[s.roomId,s.messageCount]),[[empty.roomId,0]]);assert.equal(p.generation,1);
  await nav(page,'analytics');await progress(page,0);await nav(page,'home');
 }
 const completed=[];
 for(const [i,fixture] of ['NEW-RO-02','FRESH-EN-02','CA-NEW-RO-01'].entries()){
  for(const [page] of accounts)await page.locator('#direct-fixture').selectOption(fixture);
  const created=a.waitForResponse(r=>r.url().endsWith('/__direct/start')&&r.ok());
  await a.locator('#direct-start').click();const {roomId,sourceTemplate}=await (await created).json();
  if(integrated)assert.equal(await qaCall(a,'readSemanticQaRoom',{roomId}),null,'active room cannot provide reference votes');
  traces.push(sourceTemplate.messages.map(({author:speaker,sentAtMs})=>({speaker,offsetMs:sentAtMs-sourceTemplate.messages[0].sentAtMs})));
  await b.locator('#direct-start').click();
  for(const [page] of accounts){await page.locator('#messages-area .message-bubble').first().waitFor();await nav(page,'analytics');await progress(page,i);await nav(page,'home');}
  await a.locator('#direct-end').click();
  for(const [page,role] of accounts){
   await page.locator('#direct-state[data-state="complete"]').waitFor({timeout:25000});
   await proof(page,role);
  }
  // A repeat of the confirmed end cannot increment Firestore's distinct-room count.
  await a.evaluate(roomId=>window.__VIBELINK_DIRECT_RUNTIME__.conversationCommand('endConversationV2',{roomId}),roomId);
  completed.push(roomId);
  for(const [page,role] of accounts){
   const p=await facts(page);assert.equal(p.generation,i+2);assert.equal(p.sources.length,i+2);
   const ordered=p.sources.filter(s=>s.messageCount>0).sort((a,b)=>a.endedAtMs-b.endedAtMs||(a.roomId<b.roomId?-1:1)).map(s=>s.roomId);
   assert.deepEqual(ordered,completed);
   await nav(page,'analytics');await progress(page,i+1);await page.reload();await progress(page,i+1);
  }
  console.log(`P1 & P2: ${i+1}/3, after duplicate end and browser reload; encrypted replay, transcript count 0.`);
  if(i<2)for(const [page] of accounts)await nav(page,'home');
 }
 for(const [page,role] of accounts)await checkResult(page,role);
 if(integrated){
  for(const [page,role] of accounts){await page.reload();await progress(page,3);await checkSemanticCards(page,role);}
  assert([...appRequests.values()].every(requests=>requests.includes('/__direct/readSemanticQaRoom')));
  const failedRoom=route=>route.request().postDataJSON()?.roomId===completed[0]?route.abort():route.continue();
  await a.route('**/__direct/readSemanticQaRoom',failedRoom);
  await a.reload();await progress(a,3);
  assert.equal(await a.locator('#indicator-card-listening').getAttribute('data-status'),'unavailable');
  assert.equal(await a.locator('#indicator-card-listening meter').count(),0);
  assert(await a.locator('#indicator-card-reciprocity meter').isVisible());
  assert.equal(await a.locator('#indicator-card-rhythm').getAttribute('data-status'),'visible');
  await a.unroute('**/__direct/readSemanticQaRoom',failedRoom);
  await a.reload();await progress(a,3);await checkSemanticCards(a,'P1');
  console.log('P1: one failed reference read leaves structural cards and 3/3 available; restored after reload.');
 }
 if(rhythmV1)for(const [page] of accounts){
  await page.goto(v1Url+'#analytics');
  await progress(page,3);
  assert.equal(await page.locator('#indicator-card-rhythm').getAttribute('data-status'),'unavailable');
  assert(await page.locator('#indicator-card-reciprocity meter').isVisible());
 }
 for(const role of ['P1','P2']){
  const requests=[],fresh=await account(role,{analysisOnly:true,requests});
  for(let attempt=0;attempt<2;attempt++){
   await progress(fresh,3);
   for(const center of ['reciprocity','rhythm']){
    const card=fresh.locator('#indicator-card-'+center),node=fresh.locator(`#analytics-center-labels [data-center=${center}]`);
    assert.equal(await card.getAttribute('data-status'),'unavailable');assert.equal(await card.locator('meter').count(),0);
    assert.equal(await node.getAttribute('data-state'),'unavailable');assert.equal(await node.getAttribute('data-value'),null);
   }
   if(integrated)await checkSemanticCards(fresh,role);
   if(attempt===0)await fresh.reload();
  }
  assert(requests.includes(pilot?'/__direct/getConversationReciprocityPageV1':'/__direct/getConversationAnalysisPageV2'));
  assert(!requests.some(x=>['/__direct/room','/__direct/latest','/__direct/invoke'].includes(x)));
  console.log(`${role} in fresh profile: 3/3 with structural data unavailable, including reload; no replay recovery.`);
 }
 if(pilot){
  const pauseAndObserve=async page=>{
   await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
   await page.locator('#direct-analysis-progress[data-phase=denied]').waitFor({timeout:45000});
   assert.equal(await page.locator('#indicator-card-reciprocity meter').count(),0);
   assert.equal(await page.locator('#analytics-center-labels [data-center=reciprocity]').getAttribute('data-value'),null);
  };
  assert([...appRequests.values()].every(requests=>requests.includes('/__direct/getConversationReciprocityPageV1')));
  await grantDocs.P1.update({enabled:false});
  await pauseAndObserve(a);
  await progress(b,3);
  await control.update({enabled:false});
  await pauseAndObserve(b);
  await b.reload();
  await b.locator('#direct-analysis-progress[data-phase=denied]').waitFor();
  console.log('Pilot: starts off, only approved accounts pass; personal revocation and global pause clear visible results, including reload.');
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log(rhythmV1?'V1 Rhythm QA: minimal intervals verified in the local summaries; removing the opt-in hides Rhythm without removing Reciprocity.'
  :v1?'V1: no interval retention and no Rhythm output.':'Historical QA: both structural centers verified.');
 console.log(integrated?'Eight nodes/cards; scoped QA reference values with distinct states; zero external requests.'
  :'Eight nodes/cards; no semantic scores; zero external requests.');
}finally{await browser.close();}
