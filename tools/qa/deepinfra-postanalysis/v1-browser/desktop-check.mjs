// Isolated browser integration test of our own loopback app, not the user's Chrome profile.
// Uses installed Chrome + supplied Playwright module. No download or inference transport.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile,mkdtemp} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
const require=createRequire(import.meta.url);
const {chromium}=require(process.argv[2]||'playwright');
const origin=process.argv[3]||'http://127.0.0.1:5519';
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))throw Error('loopback-only');
const out=resolve('output/private-evaluation/2026-11-16-direct-v1-browser-demo-1/layout-fix');
await mkdir(out,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'vibelink-fictional-desktop-'));
const checks=[],errors=[],external=[];
const pass=(name,detail)=>{checks.push({name,pass:true,detail});console.log('PASS '+checks.length+' — '+name);};
const launch=()=>chromium.launchPersistentContext(profile,{channel:'chrome',headless:true,viewport:{width:885,height:840}});
let context,page;
async function attach(){
 context=await launch();
 await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(origin+'/')||url.startsWith('data:'))return route.continue();external.push(url);return route.abort();});
 page=context.pages()[0]||await context.newPage();page.on('pageerror',e=>errors.push(e.message));
}
async function open(){await page.goto(origin+'/frontend/app/app.html?directDemo=1#home');await page.waitForFunction(()=>document.querySelector('#demo-status')?.textContent.trim().length>0);}
async function inspect(){await page.locator('#demo-inspect').click();await page.waitForFunction(()=>document.querySelector('#demo-storage')?.textContent.includes('indexedDBReal'));return JSON.parse(await page.locator('#demo-storage').textContent());}
async function end(){await page.locator('#demo-end').click();await page.locator('#demo-open').waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('#demo-open').disabled,{timeout:15000});}
async function result(){await page.locator('#demo-open').click();await page.locator('#demo-result h2').waitFor();}
async function erase(){await page.locator('.nav-action[data-page="home"]').click();await page.locator('#demo-delete').click();await page.waitForFunction(()=>document.querySelector('#demo-status').textContent.includes('șterse local'));}
try{
 await attach();await open();
 assert.equal(await page.locator('#search-drawer').isVisible(),false);
 assert.equal(await page.locator('#open-search-button').isVisible(),false);
 assert.equal(await page.locator('.nav-action:visible').count(),2);
 const geometry=await page.locator('#demo-start').boundingBox();
 assert(geometry.x>=0&&geometry.y>=0&&geometry.x+geometry.width<=885&&geometry.y+geometry.height<=840);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 pass('885px desktop: start button visible, drawer absent, no horizontal overflow',geometry);
 await page.screenshot({path:join(out,'01-home.png')});
 await page.locator('#demo-start').focus();await page.keyboard.press('Enter');
 await page.locator('.demo-message').first().waitFor();
 assert.equal(await page.locator('.demo-message').count(),12);
 const active=await inspect();assert(active.indexedDBReal&&active.keyNonExtractable&&active.keyBits===256&&active.encryptedRecordsHaveNoPlaintext&&active.transcriptPresent&&active.roomMessageCount===12);
 pass('keyboard start → 12 original fictional messages in real encrypted IndexedDB',active);
 const chat=page.locator('.demo-chat');await chat.scrollIntoViewIfNeeded();
 const chatBox=await chat.boundingBox();await page.mouse.move(chatBox.x+chatBox.width/2,chatBox.y+chatBox.height/2);await page.mouse.wheel(0,450);
 await page.waitForFunction(()=>document.querySelector('.demo-chat').scrollTop>0);
 pass('mouse-wheel scroll inside fictional transcript',await chat.evaluate(n=>({top:n.scrollTop,height:n.clientHeight,total:n.scrollHeight})));
 await page.screenshot({path:join(out,'02-conversation.png')});
 await end();const ended=await inspect();assert(ended.resultPresent&&!ended.transcriptPresent&&ended.roomMessageCount===0);
 pass('product finishRoom removes transcript before historical result is saved',ended);
 await page.locator('#demo-open').focus();await page.keyboard.press('Enter');
 await page.locator('#demo-result h2').waitFor();assert.match(await page.locator('#demo-result h2').textContent(),/P1/);
 assert.equal(await page.locator('.demo-center').count(),8);assert.equal(await page.locator('.demo-centers a').count(),8);
 await page.locator('#center-clarity>summary').click();
 await page.screenshot({path:join(out,'03-personal-result.png')});
 pass('keyboard open → eight centers and P1-only result',await page.locator('#demo-result h2').textContent());
 // Mouse-wheel the actual outer scroll container, not document/body.
 await page.mouse.move(700,650);await page.mouse.wheel(0,650);
 await page.waitForFunction(()=>document.querySelector('#analytics-view').scrollTop>0);
 pass('Analytics outer scroll works',await page.locator('#analytics-view').evaluate(n=>n.scrollTop));
 const p1Text=await page.locator('#demo-result').textContent();
 await page.reload();await page.locator('#demo-result h2').waitFor();
 assert.equal(await page.locator('#demo-result').textContent(),p1Text);pass('reload recovers identical P1 result from IndexedDB');
 await page.locator('#demo-account').selectOption('P2');
 await page.locator('#demo-result').getByText('Nu există un rezultat personal pentru acest cont simulat.',{exact:true}).waitFor();
 assert.equal(await page.locator('#demo-result h2').count(),0);assert(!await page.locator('#demo-result').textContent().then(t=>t.includes('Contribuție m')));
 pass('P2 account switch immediately removes P1 personal view');
 await page.locator('.nav-action[data-page="home"]').click();
 await page.locator('#demo-start').click();await page.locator('.demo-message').first().waitFor();await end();await result();
 assert.match(await page.locator('#demo-result h2').textContent(),/P2/);pass('P2 has its own independently encrypted personal result');
 await page.locator('#demo-account').selectOption('P1');await page.locator('#demo-result h2').filter({hasText:'P1'}).waitFor();
 assert.equal(await page.locator('#demo-result').textContent(),p1Text);pass('switch back restores P1 without copying P2 result');
 await context.close();await attach();await open();await page.locator('#demo-open').waitFor();
 await page.waitForFunction(()=>!document.querySelector('#demo-open').disabled);await result();
 assert.equal(await page.locator('#demo-result').textContent(),p1Text);pass('browser close/reopen with same isolated profile recovers identical encrypted result');
 await erase();const removed=await inspect();assert(!removed.resultPresent&&!removed.transcriptPresent&&removed.roomMessageCount===0&&removed.roomFactCount===0);
 pass('controller deletion clears result, transcript and facts',removed);
 await page.reload();await page.locator('#demo-start').waitFor();await page.waitForFunction(()=>!document.querySelector('#demo-start').disabled);
 assert.equal(await page.locator('#demo-result h2').count(),0);pass('deleted result does not return after reload');
 await page.locator('#demo-account').selectOption('P2');await page.waitForFunction(()=>!document.querySelector('#demo-open').disabled);await result();
 assert.match(await page.locator('#demo-result h2').textContent(),/P2/);pass('P1 deletion does not delete P2 result');
 await page.locator('#demo-account').selectOption('P1');await page.locator('.nav-action[data-page="home"]').click();
 for(const scenario of ['missing','invalid']){
  await page.locator('#demo-scenario').selectOption(scenario);await page.locator('#demo-start').click();await page.locator('.demo-message').first().waitFor();await end();await result();
  await page.locator('#center-clarity>summary').click();
  assert.match(await page.locator('#center-clarity').textContent(),/Rezultat indisponibil tehnic/);
  assert.match(await page.locator('#demo-result').textContent(),/5 \/ 6/);
  pass(scenario+' scenario: technical unavailability explicit; no invented abstention');
  await page.screenshot({path:join(out,'04-'+scenario+'.png')});await erase();
 }
 await page.setViewportSize({width:1440,height:900});await page.locator('#demo-scenario').selectOption('normal');
 await page.locator('#demo-start').click();await page.locator('.demo-message').first().waitFor();await end();await result();
 await page.locator('#center-listening>summary').click();await page.screenshot({path:join(out,'05-desktop-wide.png')});
 const final=await page.request.get(origin+'/qa/status').then(r=>r.json());assert.equal(final.paidCalls,0);assert.equal(final.productScoresEnabled,false);
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);pass('no external requests, page errors, paid calls or product scores',final);
 await writeFile(join(out,'checks.json'),JSON.stringify({status:'passed',createdAt:new Date().toISOString(),browser:'installed Chrome, isolated automated profile',viewports:[[885,840],[1440,900]],checks,errors,external,limitations:'Not a test of real Firebase authentication, cloud consent or semantic correctness.'},null,2));
 console.log(JSON.stringify({status:'passed',checks:checks.length,output:out,paidCalls:0}));
}catch(error){
 if(page&&!page.isClosed())await page.screenshot({path:join(out,'failure.png')}).catch(()=>{});
 await writeFile(join(out,'checks.json'),JSON.stringify({status:'failed',checks,errors,external,error:error.stack},null,2));
 throw error;
}finally{await context?.close();}
