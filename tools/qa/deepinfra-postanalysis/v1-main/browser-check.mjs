import {createRequire} from 'node:module';
import {mkdir,writeFile,mkdtemp} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),{chromium}=require(process.argv[2]||'playwright');
const origin='http://127.0.0.1:5520',url=origin+'/frontend/app/app.html?directEmulator=1&conversationV2Pilot=1&directReplayDetails=1';
const out=resolve(process.argv[3]||'output/private-evaluation/2026-11-16-main-direct-emulator-1');await mkdir(out,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'vibelink-main-fictional-')),checks=[],errors=[],external=[];
const context=await chromium.launchPersistentContext(profile,{channel:'chrome',headless:true,viewport:{width:1440,height:1000}});
await context.route('**/*',route=>{const u=route.request().url();if(/^http:\/\/127\.0\.0\.1:(5520|19499|19389)\//.test(u)||u.startsWith('data:'))return route.continue();external.push(u);return route.abort();});
let page=context.pages()[0]||await context.newPage();page.on('pageerror',e=>errors.push(e.message));
const pass=(name,detail)=>{checks.push({name,pass:true,detail});console.log('PASS '+checks.length+' '+name);};
async function ready(p=page){await p.locator('#direct-state').waitFor({state:'attached'});await p.waitForFunction(()=>!document.querySelector('#direct-start').disabled||document.body.classList.contains('direct-room-open'),{timeout:20000});}
async function start(scenario='normal'){await page.locator('#direct-fixture').selectOption('NEW-RO-02');await page.locator('#direct-scenario').selectOption(scenario);await page.locator('#direct-start').focus();await page.keyboard.press('Enter');await page.locator('#messages-area .message-bubble').first().waitFor();}
async function end(){await page.locator('#chat-options-btn').click();await page.locator('#btn-open-leave-modal').click();await page.locator('#btn-leave-forced').click();await page.waitForFunction(()=>['complete','partial','unavailable','cancelled'].includes(document.querySelector('#direct-state').dataset.state),{timeout:20000});}
async function view(){await page.locator('#direct-open').focus();await page.keyboard.press('Enter');await page.locator('#direct-personal-result h2').waitFor();}
async function home(){await page.locator('.nav-action[data-page="home"]').click();}
async function stats(p=page){return p.evaluate(async()=>{const {auth}=await import('/frontend/login/firebase-config.js');return fetch('/__direct/status',{method:'POST',headers:{'Content-Type':'application/json','X-Direct-Nonce':globalThis.__VIBELINK_DIRECT_EMULATOR__.nonce,Authorization:'Bearer '+await auth.currentUser.getIdToken()},body:'{}'}).then(r=>r.json());});}
try{
 await page.goto(url);await ready();if(await page.locator('body').evaluate(n=>n.classList.contains('direct-room-open')))await end();pass('actual main app entry loaded with synthetic Auth emulator identity');
 await page.screenshot({path:join(out,'01-home.png')});await start();
 assert.equal(await page.locator('#messages-area .message-bubble').count(),12);pass('native Home chat UI contains 12 original contributions');
 await page.screenshot({path:join(out,'02-chat.png')});await end();
 assert.equal(await page.locator('#direct-state').getAttribute('data-state'),'complete');pass('ChatV2Controller endSession/closeView and confirmed emulator replay completed');
 await page.locator('#direct-check').click();await page.waitForFunction(()=>document.querySelector('#direct-diagnostics').textContent.includes('indexedDBReal'));
 const info=JSON.parse(await page.locator('#direct-diagnostics').textContent());assert(info.indexedDBReal&&info.keyNonExtractable&&info.encrypted&&info.resultPresent&&info.messages===0);pass('real IDB, nonexportable AES key, encrypted result and erased transcript',info);
 await view();assert.equal(await page.locator('#direct-personal-result .demo-center').count(),8);assert.match(await page.locator('#direct-personal-result h2').textContent(),/P1/);
 assert(!/demo_result_title|demo_binding|demo_citations/.test(await page.locator('#direct-personal-result').textContent()));
 await page.locator('#analytics-next').click();assert.match(await page.locator('#analytics-center-title').textContent(),/Continuitate/);await page.locator('.analytics-center-label[data-center="clarity"]').click();
 await page.screenshot({path:join(out,'03-analytics.png')});await page.locator('#center-listening>summary').click();await page.screenshot({path:join(out,'03-observations.png')});pass('existing Analytics route shows own eight-center result');
 const original=await page.locator('#direct-personal-result').textContent(),beforeReload=await stats();await page.reload();await ready();await page.locator('#direct-personal-result h2').waitFor();assert.equal(await page.locator('#direct-personal-result').textContent(),original);assert.equal((await stats()).jobs,beforeReload.jobs);pass('reload restores personal result without another job');
 await page.locator('#direct-identity').selectOption('P2');await page.waitForFunction(()=>document.querySelector('#direct-identity').value==='P2'&&!document.querySelector('#direct-open').disabled);await page.locator('#direct-personal-result h2').filter({hasText:'P2'}).waitFor();pass('second Auth emulator identity receives own encrypted delivery');
 await page.locator('#direct-identity').selectOption('P1');await page.waitForFunction(()=>!document.querySelector('#direct-open').disabled);await page.locator('#direct-personal-result h2').filter({hasText:'P1'}).waitFor();pass('switch back restores P1 without foreign result');
 const old=page;page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await old.close();await page.goto(url+'#analytics');await ready();await page.locator('#direct-personal-result h2').waitFor();assert.equal(await page.locator('#direct-personal-result').textContent(),original);assert.equal((await stats()).jobs,beforeReload.jobs);pass('page close/reopen recovers encrypted result with no new job');
 await home();await start();const jobsBefore=await stats();
 const peer=await context.newPage();peer.on('pageerror',e=>errors.push(e.message));await peer.goto(url);await ready(peer);await peer.locator('#messages-area .message-bubble').first().waitFor();
 // One server-confirmed end is observed by both actual controllers. Both may
 // finalize/recover, but only one job may be reserved.
 await page.locator('#direct-end').click();
 for(const p of [page,peer])await p.waitForFunction(()=>document.querySelector('#direct-state').dataset.state==='complete',{timeout:15000});
 assert.equal((await stats()).jobs,jobsBefore.jobs+1);pass('two tabs share one Firestore job and recover the same completed result');await peer.close();
 await start();const beforePair=await stats();const other=await context.newPage();other.on('pageerror',e=>errors.push(e.message));await other.goto(url);await ready(other);
 await other.locator('#direct-identity').selectOption('P2');await other.locator('#user-greeting').filter({hasText:'P2'}).waitFor();await other.waitForFunction(()=>!document.querySelector('#direct-start').disabled);
 await other.locator('#direct-start').click();await other.locator('#messages-area .message-bubble').first().waitFor();
 await page.locator('#direct-end').click();for(const p of [page,other])await p.waitForFunction(()=>document.querySelector('#direct-state').dataset.state==='complete',{timeout:15000});
 assert.equal((await stats()).jobs,beforePair.jobs+1);await other.locator('#direct-open').click();await other.locator('#direct-personal-result h2').filter({hasText:'P2'}).waitFor();pass('two synthetic participants observe one confirmed end and get separate encrypted results');await other.close();
 await page.locator('#direct-delete').click();await page.waitForFunction(()=>document.querySelector('#direct-state').dataset.state==='cancelled');
 await page.locator('#direct-check').click();await page.waitForFunction(()=>document.querySelector('#direct-diagnostics').textContent.includes('"resultPresent": false'));
 const deleted=JSON.parse(await page.locator('#direct-diagnostics').textContent());assert(!deleted.resultPresent&&!deleted.factsPresent&&deleted.messages===0);pass('controller removes own encrypted result and local factual summary',deleted);
 await page.reload();await ready();assert.equal(await page.locator('#direct-open').isEnabled(),false);pass('deletion survives reload; recovery does not restart generation');
 for(const scenario of ['changed','missing','invalid']){
  await start(scenario);await end();
  if(scenario==='changed'){assert.equal(await page.locator('#direct-state').getAttribute('data-state'),'unavailable');assert.match(await page.locator('#direct-state').textContent(),/Nu există rezultat de replay/);assert.equal(await page.locator('#direct-open').isEnabled(),false);pass('different input explicitly unavailable; external provider never callable');}
  else{assert.equal(await page.locator('#direct-state').getAttribute('data-state'),'partial');await view();await page.locator('#center-clarity>summary').click();assert.match(await page.locator('#center-clarity').textContent(),/indisponibil tehnic/);await home();pass(scenario+' response remains an explicit technical gap, not a semantic abstention');}
 }
 await start('normal');const interruptedBefore=await stats();
 const started=page.waitForResponse(r=>r.url().endsWith('/__direct/invoke')&&r.request().postDataJSON()?.action==='analyse');
 await page.locator('#direct-end').click();await started;await page.close();page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(url+'#analytics');await ready();await page.locator('#direct-personal-result h2').waitFor();assert.equal((await stats()).jobs,interruptedBefore.jobs+1);pass('initiator closes after dispatch: existing server job recovered without resubmission');await home();
 await start('normal');await end();await view();await page.setViewportSize({width:1000,height:900});await page.locator('#center-listening>summary').click();await page.screenshot({path:join(out,'04-desktop-narrow.png')});
 const finalStats=await stats();assert.equal(finalStats.paidCalls,0);assert.equal(finalStats.externalCallable,false);pass('no paid calls, cloud transport or global score activation',finalStats);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await writeFile(join(out,'browser-checks.json'),JSON.stringify({status:'passed',checks,errors,external,paidCalls:0},null,2));
 console.log(JSON.stringify({status:'passed',checks:checks.length,out}));
}catch(e){await page.screenshot({path:join(out,'failure.png')}).catch(()=>{});await writeFile(join(out,'browser-checks.json'),JSON.stringify({status:'failed',checks,errors,external,error:e.stack},null,2));throw e;}finally{await context.close();}
