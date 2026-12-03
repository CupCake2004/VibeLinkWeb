// Single offline desktop acceptance pass on the actual Analytics route.
// Only Auth, the existing server entitlement/receipts and the vault are
// substituted. Nothing is sent out of the isolated browser context.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {deriveE2eeLocalFacts} from '../../../../frontend/analysis/e2ee-ephemeral-facts.mjs';
import {deriveAccountWindowTiming} from '../../../../frontend/analysis/indicators/structural-window.mjs';

const root=new URL('../../../../',import.meta.url), asset=path=>readFile(new URL(path,root),'utf8');
const {chromium}=createRequire(import.meta.url)(process.argv[2]||'playwright');
const origin='https://vibelink-analytics-fixture.test',sdk='https://www.gstatic.com/firebasejs/10.11.1/firebase-';
const analysed='qa-release-analysis-p2',outside='qa-release-not-in-cohort';
const ids=['qa_release_room1','qa_release_room2','qa_release_room3'];
const pageSource=await asset('frontend/analytics/analytics.html');
const releaseModule='frontend/analytics/analytics.v1.mjs';
const flagOff='export const ANALYTICS_V1_RELEASE_ENABLED = false;';
const releaseSource=await asset(releaseModule);
assert.equal(releaseSource.split(flagOff).length,2,'real release flag must be off');
const final=JSON.parse(await asset('output/private-evaluation/2026-11-30-device-observations-live-qa-v4/run-1/result.json'));
assert.equal(final.phase,'passed');assert.equal(final.revocation.confirmed,true);
assert.deepEqual(final.browser.P2.reload.codes,['offered-choice']);
assert.deepEqual(final.browser.P1.reload.codes,[]);
const fixtures=[
 [[0,0],[1,1000],[0,4000],[1,7000]],
 [[0,0],[1,2000],[0,6000]],
 [[0,0],[1,2000],[0,7000]],
];
const localFacts=Object.fromEntries(ids.map((id,i)=>{
 const messages=fixtures[i].map(([speaker,offset],index)=>({
  id:'qa_message_'+index,roomId:id,senderUid:speaker===0?analysed:'qa_release_peer',
  sentAtMs:10_000+offset,body:'Mesaj fictiv; nu se afișează.',
 }));
 const fact=deriveE2eeLocalFacts({roomId:id,ownerUid:analysed,messages});
 return [id,{...fact,windowTiming:deriveAccountWindowTiming(messages,analysed,fact.structuralObservations),
  ...(i===2?{}:{demonstrated:{version:1,owner:analysed,roomId:id,codes:final.browser[i===0?'P2':'P1'].reload.codes}})}];
}));
const receipt=(roomId,endedAtMs,messageCount)=>({roomId,endedAtMs,messageCount,completedPulseRounds:0,
 sharedPulseChoices:0,completedDiscoveryRounds:0,firstTryDiscoveries:0,afterHintDiscoveries:0});
const receipts=ids.map((id,i)=>receipt(id,i+1,fixtures[i].length));
const mock=String.raw`
 const auth={currentUser:null},before=new Set(),sessions=new Set();
 const turnOn=(set,fn)=>{set.add(fn);return ()=>set.delete(fn);};
 export {auth};
 export const app={};
 export const getApp=()=>app;
 export const getFunctions=()=>({});
 export const beforeAuthStateChanged=(_auth,fn)=>turnOn(before,fn);
 export const onAuthStateChanged=(_auth,fn)=>{
  const off=turnOn(sessions,fn);queueMicrotask(()=>{if(sessions.has(fn))fn(auth.currentUser);});return off;
 };
 const state=window.qaReleaseFixture;
 state.changeUser=async uid=>{
  const current=uid?{uid,emailVerified:true,isAnonymous:false}:null;
  for(const fn of [...before])await fn(current);
  auth.currentUser=current;
  for(const fn of [...sessions])fn(current);
 };
 export const httpsCallable=(_functions,name)=>async payload=>{
  state.calls.push({name,mode:payload.mode??'page',keys:Object.keys(payload).sort()});
  if(name!=='getConversationReciprocityPageV1')throw Error('unexpected-callable');
  if(!state.granted||auth.currentUser?.uid!==state.owner)
   throw Object.assign(Error('not granted'),{code:'functions/permission-denied',details:{reason:'reciprocity-pilot-unavailable'}});
  if(payload.mode==='access')return {data:{leaseMs:60000}};
  const confirmed=state.receipts.slice(0,state.completed);
  const sources=[state.empty,...(state.completed===3?[state.fourth]:[]),...confirmed.reverse()];
  return {data:{schemaVersion:2,source:'conversation-service-v2',window:'page',generation:1,
   sources,examinedSources:sources.length,hasMore:false}};
 };
 export const openLocalConversationStore=async owner=>({
  listFacts:async()=>[],
  getFacts:async id=>{
   state.reads.push({owner,id});
   if(owner!==state.owner||!state.facts[id])throw Error('wrong release window');
   const fact=structuredClone(state.facts[id]);
   if(state.noTiming&&id===state.receipts[1].roomId)delete fact.windowTiming;
   return fact;
  },
  close(){},
 });
`;
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const rejected=[],errors=[],sdkStubs=new Set(['app.js','auth.js','functions.js'].map(s=>sdk+s));
 const context=await browser.newContext({viewport:{width:1420,height:1020},reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(fixtures=>{window.LanguageProvider={currentLang:'ro'};window.qaReleaseFixture=fixtures;},{
  owner:analysed,granted:true,completed:2,noTiming:false,receipts,facts:localFacts,calls:[],reads:[],
  empty:receipt('qa_empty',0,0),fourth:receipt('qa_fourth',99,2),
 });
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.method()==='GET'&&sdkStubs.has(url.href))
   return route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':origin},
    body:'export * from "'+origin+'/mock.mjs";'});
  const stampedPilot=url.pathname==='/frontend/app/conversation-pilot.mjs'&&url.search==='?v=20261010-analytics-module-recovery';
  if(req.method()!=='GET'||url.origin!==origin||url.search&&!stampedPilot){
   rejected.push('unexpected-request');return route.abort();
  }
  if(url.pathname==='/mock.mjs')return route.fulfill({contentType:'text/javascript',body:mock});
  if(['/frontend/login/firebase-config.js','/frontend/crypto/local-conversation-store.mjs'].includes(url.pathname))
   return route.fulfill({contentType:'text/javascript',body:'export * from "/mock.mjs";'});
  if(url.pathname==='/frontend/app/app.html')return route.fulfill({contentType:'text/html',body:
   '<!doctype html><meta charset="utf-8"><title>Analytics</title><link rel="stylesheet" href="/frontend/analytics/analytics.style.css">'+
   '<style>:root{--text-main:#e9f0ff;--card-bg:#19253d;--nav-icon-active:#71c7f5;background:#0e172b}</style>'+
   '<main id="analytics-view" class="view-section">'+pageSource+'</main>'+
   '<script type="module">import {initAnalytics} from "/frontend/analytics/analytics.script.js";initAnalytics();</script>'});
  if(url.pathname==='/'+releaseModule)
   return route.fulfill({contentType:'text/javascript',body:releaseSource.replace(flagOff,flagOff.replace('false','true'))});
  const ext=/^\/frontend\/[a-z0-9_./-]+\.(m?js|css|svg)$/i.exec(url.pathname)?.[1];
  if(!ext||url.pathname.includes('..')){rejected.push('unexpected-asset');return route.abort();}
  return route.fulfill({contentType:ext==='svg'?'image/svg+xml':ext==='css'?'text/css':'text/javascript',
   body:await asset(url.pathname.slice(1))});
 });
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(origin+'/frontend/app/app.html');
 await page.waitForFunction(()=>typeof window.qaReleaseFixture.changeUser==='function'&&typeof window.initCharts==='function');
 const switchUser=uid=>page.evaluate(id=>window.qaReleaseFixture.changeUser(id),uid);
 await switchUser(outside);
 await page.waitForFunction(()=>window.qaReleaseFixture.calls.length>=1);
 assert.equal(await page.locator('#direct-analysis-window').count(),0);
 assert.deepEqual(await page.evaluate(()=>window.qaReleaseFixture.reads),[]);
 await switchUser(analysed);
 await page.locator('#direct-analysis-progress[data-phase="ready"][data-completed="2"]').waitFor();
 assert.equal(await page.locator('#direct-analysis-window').isVisible(),false);
 assert.equal(await page.locator('#direct-demonstrated-summary').isVisible(),false);
 assert.deepEqual(await page.evaluate(()=>window.qaReleaseFixture.reads),[]);
 await page.evaluate(()=>{window.qaReleaseFixture.completed=3;});
 await page.locator('#account-analysis-refresh').click();
 await page.locator('#direct-analysis-progress[data-phase="ready"][data-completed="3"]').waitFor();
 const turnCard=page.locator('#indicator-card-reciprocity'),rhythmCard=page.locator('#indicator-card-rhythm');
 const turnLabel='60% · 6 din 10 ture';
 assert.equal(await turnCard.locator('strong').innerText(),turnLabel);
 assert.equal(await turnCard.locator('meter').evaluate(node=>node.value),60);
 const turnNode=page.locator('#analytics-center-labels [data-center="reciprocity"]');
 assert.equal(await turnNode.getAttribute('data-value'),'60');
 await turnNode.click();
 assert.equal(await page.locator('#analytics-center-status').innerText(),turnLabel);
 assert.match(await rhythmCard.locator('strong').innerText(),/4 s$/);
 assert.match(await rhythmCard.innerText(),/3 intervale comparabile/);
 assert.equal(await rhythmCard.locator('meter').count(),0);
 const cards=page.locator('#direct-demonstrated-summary article');
 assert.deepEqual(await cards.evaluateAll(rows=>rows.map(r=>r.dataset.roomState)),['observed','none','unavailable']);
 assert.match(await cards.nth(0).innerText(),/Ai ales explicit una dintre opțiunile oferite/);
 assert.match(await cards.nth(1).innerText(),/Analizat, fără observații/);
 assert.match(await cards.nth(2).innerText(),/Date indisponibile pe acest dispozitiv/);
 assert.equal(await page.locator('#direct-analysis-cards meter').count(),1);
 assert.equal(await page.locator('#direct-personal-result, #structural-qa-window-proof, #qa-verified-observation-trace').count(),0);
 assert.doesNotMatch(await page.locator('#direct-analysis-window').innerText(),/emulator|sintetic|referințe QA/i);
 await page.evaluate(()=>{window.qaReleaseFixture.noTiming=true;});
 await page.locator('#account-analysis-refresh').click();
 await page.locator('#indicator-card-rhythm[data-status="unavailable"]').waitFor();
 assert.equal(await turnCard.locator('strong').innerText(),turnLabel);
 assert.deepEqual(await page.evaluate(()=>window.qaReleaseFixture.reads),
  [...ids,...ids].map(id=>({owner:analysed,id})));
 await page.evaluate(()=>{window.qaReleaseFixture.granted=false;window.dispatchEvent(new Event('focus'));});
 await page.locator('#direct-analysis-window').waitFor({state:'detached'});
 assert.equal(await page.locator('#direct-demonstrated-summary').count(),0);
 assert.equal(await page.locator('#analytics-center-labels [data-value]').count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(rejected,[]);
 const calls=await page.evaluate(()=>window.qaReleaseFixture.calls);
 assert(calls.every(c=>c.name==='getConversationReciprocityPageV1'&&
  c.keys.join(',')===(c.mode==='access'?'mode':'cursor,generation')));
 console.log(JSON.stringify({passed:true,screen:'real Analytics route, offline mocked entitlement, receipts and vault',
  flagEnabledInMemoryOnly:true,turnLabel,rhythmSeconds:4,intervals:3,rooms:['observed','none','unavailable'],
  checks:['denied-no-release','locked-at-2/3','first-three-only','read-only-observations','no-semantic-meters',
   'absent-timing-keeps-reciprocity','access-revoked-clears-pilot'],
  firebaseRequests:0,externalRequests:0,modelCalls:0}));
}finally{await browser.close();}
