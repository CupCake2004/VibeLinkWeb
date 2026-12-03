import {demonstratedFixtures} from './demonstrated-fixtures.mjs';
import {DEMONSTRATED_CODES} from '../../../../frontend/analysis/indicators/demonstrated-observations-v1.mjs';
import {PAIR,PROJECT,TRIAL,fixtureDigest} from './verified-observations-cloud-candidate.mjs';
import {allowQaEnterpriseAppCheckExchange} from './verified-observations-appcheck-route.mjs';

const origin='http://127.0.0.1:5542';
const functionsHost=`us-central1-${PROJECT}.cloudfunctions.net`;
const safeGoogle=new Set(['www.gstatic.com','fonts.gstatic.com','fonts.googleapis.com','www.google.com','www.recaptcha.net',
 'identitytoolkit.googleapis.com','securetoken.googleapis.com','firebaseappcheck.googleapis.com','firestore.googleapis.com',
 'firebaseinstallations.googleapis.com','recaptchaenterprise.googleapis.com',`${PROJECT}.firebaseapp.com`,functionsHost]);
const endpoint='getVerifiedConversationObservationsQaV1';
const timeout=35_000;
const requireStep=(value,code)=>{if(!value)throw Object.assign(Error(code),{code});};
const codesByUser={P1:[['offered-choice'],['receipt-only'],[]],P2:[[],['clarified-meaning'],[]]};
const fixtureText=/mesajele fictive coincid|fictional messages match/;
const isRecognizedError=value=>typeof value==='string'&&/^[a-zA-Z0-9/_-]{1,100}$/.test(value);

async function account(browser,credentials,appUrl,stats) {
 const context=await browser.newContext({viewport:{width:1360,height:940},locale:'ro-RO',reducedMotion:'reduce',serviceWorkers:'block'});
 await context.route('**/*',route=>{
  const url=new URL(route.request().url());
  return url.origin===origin||url.protocol==='https:'&&safeGoogle.has(url.hostname)||
   allowQaEnterpriseAppCheckExchange(url,route.request().method())?route.continue():route.abort();
 });
 const page=await context.newPage();page.setDefaultTimeout(timeout);
 page.on('request',req=>{
  const u=new URL(req.url());
  if(req.method()==='POST'&&u.hostname===functionsHost&&u.pathname===`/${endpoint}`)stats.observationCalls++;
 });
 page.on('response',res=>{
  const u=new URL(res.url());
  if(u.hostname!==functionsHost||res.request().method()!=='POST'||res.ok())return;
  const name=u.pathname.slice(1);
  if(!/^(?:getConversationAnalysisPageV2|getVerifiedConversationObservationsQaV1|\w+E2ee\w+Pilot|startConversationE2eePilot|endConversationV2)$/.test(name))return;
  void res.json().then(data=>{
    const reason=data?.error?.details?.reason??data?.error?.message;
    stats.failureResponses.push({name,http:res.status(),status:isRecognizedError(data?.error?.status)?data.error.status:null,
     reason:isRecognizedError(reason)?reason:null});
  }).catch(()=>{});
 });
 // Synthetic test identity through Firebase's regular web SDK, not a user
 // login dialog, cookie injection, custom token or App Check bypass.
 await page.goto(origin+'/frontend/app/structural-cloud-login.html',{waitUntil:'domcontentloaded'});
 const signIn=await page.evaluate(async ({uid,email,password,project})=>{
  try{
   const {app,auth,structuralQa}=await import('/frontend/login/firebase-config.js');
   if(app.options.projectId!==project||structuralQa?.mode!=='isolated-firebase-verified-observations-qa')return 'unexpected-web-config';
   const {signInWithEmailAndPassword}=await import('https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js');
   const {user}=await signInWithEmailAndPassword(auth,email,password);
   if(user.uid!==uid||!user.emailVerified)return 'unexpected-synthetic-owner';
   return 'ok';
  }catch(error){return error?.code??'sdk-or-auth-failed';}
 },{...credentials,project:PROJECT});
 requireStep(signIn==='ok',isRecognizedError(signIn)?signIn:'auth-sign-in-failed');
 stats.signIn=true;
 await page.goto(origin+appUrl,{waitUntil:'domcontentloaded'});
 return page;
}

const navigation=(p,name)=>p.locator(`.nav-action[data-page=${name}]`).click();
async function progress(page,count){
 await page.locator(`#direct-analysis-progress[data-completed="${count}"]`).waitFor();
 requireStep(await page.locator('#direct-analysis-window').isVisible()===(count===3),'analysis-unlocked-at-wrong-progress');
}

async function currentRoom(page,uid,prior){
 await page.locator('#local-chat-view').waitFor();
 return page.evaluate(async ({uid,prior})=>{
  const {structuralQaRoomIds}=await import('/frontend/app/structural-cloud-qa.mjs');
  const tracked=structuralQaRoomIds(uid);
  return tracked.length===prior.length+1&&prior.every((r,i)=>r===tracked[i])?tracked.at(-1):null;
 },{uid,prior});
}

async function openPair(pages,index,ids){
 for(const page of Object.values(pages)){
  await navigation(page,'home');
  await page.locator('body[data-e2ee-pilot-status="relay-keys-ready"]').waitFor();
  await page.locator('#connect-now-btn').click();
  await page.locator('#time-selection-overlay:not(.hidden) .time-btn[data-time="15"]').click();
 }
 const [a,b]=await Promise.all([currentRoom(pages.P1,PAIR.P1,ids),currentRoom(pages.P2,PAIR.P2,ids)]);
 requireStep(a&&a===b&&ids.length===index,'pair-room-id-mismatch');
 return a;
}

async function prepareKeys(pages){
 const trusts=await Promise.all(Object.values(pages).map(page=>page.locator('body[data-e2ee-pilot-peer-trust]').waitFor()));
 const pairNumbers=await Promise.all(Object.values(pages).map(page=>page.locator('#e2ee-safety-number').textContent()));
 requireStep(pairNumbers[0]&&pairNumbers[0]===pairNumbers[1],'different-e2ee-key-numbers');
 for(const [i,page] of Object.values(pages).entries()){
  const state=await page.locator('body').getAttribute('data-e2ee-pilot-peer-trust');
  if(state!=='comparison-required'){requireStep(state==='ready','unexpected-key-state');continue;}
  await page.locator('#e2ee-partner-code').fill(pairNumbers[1-i]);
  await page.locator('#e2ee-verify-confirm').click();
  await page.locator('body[data-e2ee-pilot-peer-trust="ready"]').waitFor();
 }
}

async function sendFiction(pages,fixture){
 for(const [position,row] of fixture.messages.entries()){
  const text=row.parts.map(p=>p.text).join(''), page=pages[row.author];
  await page.locator('#message-input').fill(text);await page.locator('#send-btn').click();
  for(const participant of Object.values(pages))await participant.waitForFunction(count=>document.querySelectorAll('#messages-area .message-bubble').length===count,position+1);
 }
 for(const page of Object.values(pages))await page.locator('#qa-verified-fixture-status').filter({hasText:fixtureText}).waitFor();
}

async function readLocal(page,knownIds){
 return page.evaluate(async ids=>{
  const {auth}=await import('/frontend/login/firebase-config.js');
  const {openLocalConversationStore}=await import('/frontend/crypto/local-conversation-store.mjs');
  const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(auth.currentUser.uid))))
   .slice(0,16).map(n=>n.toString(16).padStart(2,'0')).join('');
  const store=await openLocalConversationStore(auth.currentUser.uid);
  const raw=await new Promise((resolve,reject)=>{
   const open=indexedDB.open('vibelink-e2ee-content-'+key);open.onsuccess=()=>resolve(open.result);open.onerror=reject;
  });
  try{
   return await Promise.all(ids.map(async id=>{
    const decoded=await store.getFacts(id);
    const persisted=await new Promise((resolve,reject)=>{
     const request=raw.transaction('facts').objectStore('facts').get(id);request.onsuccess=()=>resolve(request.result);request.onerror=reject;
    });
    return {messageRecords:await store.countRoomMessageRecords(id),codes:decoded?.demonstrated?.codes??null,
     fields:Object.keys(decoded?.demonstrated??{}).sort(),ownerMatches:decoded?.demonstrated?.owner===auth.currentUser.uid,
     encrypted:Boolean(persisted?.ciphertext&&persisted?.iv)&&Object.keys(persisted).sort().join()==='ciphertext,iv,roomId'};
   }));
  }finally{raw.close();store.close();}
 },knownIds);
}

async function display(page,role,ids,states,expected){
 await progress(page,3);
 await page.locator('#structural-qa-window-proof[data-window-match="true"]').waitFor();
 const cards=page.locator('#direct-demonstrated-summary article');
 await page.waitForFunction(states=>Array.from(document.querySelectorAll('#direct-demonstrated-summary article')).map(x=>x.dataset.roomState).join()===states.join(),states);
 for(let i=0;i<3;i++){
  const ui=await cards.nth(i).locator('li').allTextContents();
  requireStep(ui.length===(expected[i]?.length??0)&&ui.every((line,j)=>Object.values(DEMONSTRATED_CODES[expected[i][j]]).includes(line)),'unexpected-rendered-observation');
 }
 const local=await readLocal(page,ids);
 requireStep(local.every((row,i)=>row.messageRecords===0&&(expected[i]===null?row.codes===null&&!row.encrypted:
  row.encrypted&&row.ownerMatches&&row.fields.join()==='codes,owner,roomId,version'&&row.codes?.join()===expected[i].join())),`local-inventory-${role}-mismatch`);
 return local;
}

async function rejectOwner(page,roomId,revision){
 return page.evaluate(async data=>{
  const {app}=await import('/frontend/login/firebase-config.js');
  const {httpsCallable,getFunctions}=await import('https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js');
  try{await httpsCallable(getFunctions(app,'us-central1'),'getVerifiedConversationObservationsQaV1')(data);return 'unexpected-success';}
  catch(error){return error.code??'unknown';}
 },{trialId:TRIAL,roomId,fixtureDigest:fixtureDigest(demonstratedFixtures()[1].source),contentRevision:revision,owner:PAIR.P2});
}

async function rejectOld(page,roomId){
 return page.evaluate(async id=>{
  const {db}=await import('/frontend/login/firebase-config.js');
  const {doc,getDocFromServer}=await import('https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js');
  try{await getDocFromServer(doc(db,'conversation_sessions',id));return 'unexpected-success';}catch(e){return e.code??'unknown';}
 },roomId);
}

export async function exercise({browser,credentials,appUrl,ids,evidence,onPhase,bind,oldRoomId}) {
 const pages={},stats={P1:{observationCalls:0,failureResponses:[],progress:[]},P2:{observationCalls:0,failureResponses:[],progress:[]}};
 evidence.browser=stats;
 for(const accountData of credentials){
  const role=accountData.role;
  onPhase('web-auth-'+role);pages[role]=await account(browser,accountData,appUrl,stats[role]);
  onPhase('app-check-progress-0-'+role);await navigation(pages[role],'analytics');await progress(pages[role],0);stats[role].progress.push(0);
 }
 for(const [index,{source}] of demonstratedFixtures().entries()){
  const slot='ABC'[index];
  onPhase('open-room-'+slot);const roomId=await openPair(pages,index,ids);await bind(index,roomId);
  onPhase('verify-e2ee-'+slot);await prepareKeys(pages);
  onPhase('send-fixed-fixture-'+slot);await sendFiction(pages,source);
  onPhase('end-room-'+slot);
  const p1=pages.P1;
  await p1.locator('#chat-options-btn').click();await p1.locator('#btn-open-leave-modal').click();await p1.locator('#btn-leave-forced').click();
  for(const [role,page] of Object.entries(pages)){
   await page.locator('#local-chat-view').waitFor({state:'hidden'});
   await navigation(page,'analytics');await progress(page,index+1);stats[role].progress.push(index+1);
  }
  evidence.completedSlots.push(slot);
 }
 onPhase('personal-results-and-reload');
 const initialStates={P1:['observed','observed','none'],P2:['none','observed','none']};
 for(const [role,page] of Object.entries(pages)) {
  stats[role].beforeReload=await display(page,role,ids,initialStates[role],codesByUser[role]);
  await page.reload({waitUntil:'domcontentloaded'});await navigation(page,'analytics');
  stats[role].afterReload=await display(page,role,ids,initialStates[role],codesByUser[role]);
  requireStep(stats[role].observationCalls===3,'observation-calls-not-exactly-three-per-account');
 }
 onPhase('delete-local-summary-b-p1');
 await pages.P1.locator('#qa-delete-own-room-b').click();
 await display(pages.P1,'P1',ids,['observed','unavailable','none'],[codesByUser.P1[0],null,[]]);
 for(const [role,page] of Object.entries(pages)){
  await page.reload({waitUntil:'domcontentloaded'});await navigation(page,'analytics');
  stats[role].afterDeletion=await display(page,role,ids,
   role==='P1'?['observed','unavailable','none']:initialStates.P2,role==='P1'?[codesByUser.P1[0],null,[]]:codesByUser.P2);
  requireStep(stats[role].observationCalls===3,'reload-or-deletion-retriggered-observation');
 }
 onPhase('negative-access-controls');
 const wrongOwner=await rejectOwner(pages.P1,ids[1],3);
 const oldRoom=await Promise.all(Object.values(pages).map(p=>rejectOld(p,oldRoomId)));
 evidence.negative={wrongOwner,oldRoom};
 requireStep(wrongOwner==='functions/invalid-argument'&&oldRoom.every(c=>c==='permission-denied'),'negative-permission-control-failed');
}
