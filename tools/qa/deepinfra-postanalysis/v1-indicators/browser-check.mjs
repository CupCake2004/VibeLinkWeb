import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {startPreview,pageRoot} from './serve.mjs';
const {chromium}=createRequire(import.meta.url)(process.argv[2]||'playwright');
const {server,origin}=await startPreview(0);
let browser;
try{
  browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:430,height:850},reducedMotion:'reduce'}),errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():(external.push(r.request().url()),r.abort()));
  await page.goto(origin+pageRoot+'preview.html');
  const card=c=>page.locator(`article[data-center=${c}]`);
  const progress=step=>page.waitForFunction(n=>document.querySelector('#progress-count').textContent.startsWith(`${n}/3 `),step);
  await progress(0);
  await page.keyboard.press('Tab');assert.equal(await page.locator(':focus').getAttribute('id'),'participant');
  for(let step=0;step<=3;step++){
    for(const owner of ['Ada','Dan']){
      await page.locator('#participant').selectOption(owner);
      await page.reload();await progress(step);
      assert.equal(await page.locator('#participant').inputValue(),owner);
      assert.equal(await page.locator('#selection').innerText(),'Rezultatul pentru '+owner);
      assert.equal(await page.locator('#window-result').isVisible(),step===3);
      assert.equal(await page.locator('#result article').count(),step===3?8:0);
      if(step===3){
        assert.equal(await page.locator('#preview-synapse-labels button').count(),8);
        const node=page.locator('#preview-synapse-labels [data-center=clarity]'),meter=card('clarity').locator('meter');
        assert.equal(Number(await node.getAttribute('data-value')),await meter.evaluate(m=>m.value));
        assert.match(await node.innerText(),owner==='Ada'?/66,7%/:/78,6%/);
        await page.locator('#preview-synapse-labels [data-center=reflection]').click();
        assert.equal(await page.locator('#preview-synapse-scene').getAttribute('data-selected-center'),'reflection');
        assert.match(await page.locator('#preview-synapse-detail').innerText(),/Reflecție/);
      }
      if(step===3&&owner==='Ada'){
        assert.match(await card('rhythm').innerText(),/11 s/);
        assert.equal(await card('clarity').locator('meter').evaluate(m=>m.value),100*10/15);
        assert.equal(await card('repair').locator('meter').count(),0);
        assert.match(await card('repair').innerText(),/O observație favorabilă/);
        assert.match(await card('reflection').innerText(),/Nu avem dovezi/);
        assert.equal(await card('reciprocity').locator('meter').evaluate(m=>m.value),52);
      }
    }
    if(step<3){await page.locator('#finish-conversation').focus();await page.keyboard.press('Enter');await progress(step+1);}
  }
  assert(await page.locator('#finish-conversation').isDisabled());
  assert.match(await card('rhythm').innerText(),/8,5 s/);
  assert.match(await card('listening').innerText(),/11 din 12/);
  assert.equal(await card('listening').locator('meter').count(),0);
  assert.equal(await card('reciprocity').locator('meter').evaluate(m=>m.value),48);
  assert.doesNotMatch(await page.locator('#result').innerText(),/Wilson|Counter|Passage|\bAda\b/);
  await page.locator('#language').selectOption('en');await page.reload();await progress(3);
  assert.equal(await page.locator('html').getAttribute('lang'),'en');assert.match(await card('listening').innerText(),/11 of 12/);
  await page.locator('#reset-preview').click();await page.reload();await progress(0);
  assert.equal(await page.locator('#result article').count(),0);
  await page.goto(origin+pageRoot+'qa.html');
  await page.locator('#pairs article').first().waitFor();
  assert.equal(await page.locator('#pairs article').count(),4);assert.match(await page.locator('#pairs').innerText(),/Nemăsurat/);
  await page.locator('#dataset').selectOption('six');
  assert.match(await page.locator('#diagnostic').innerText(),/58,33/);
  await page.locator('#dataset').selectOption('three');
  assert.match(await page.locator('#diagnostic').innerText(),/80/);
  await page.locator('#alpha').fill('0');assert.match(await page.locator('#error').innerText(),/pozitivi/);
  await page.locator('#alpha').fill('1');await page.locator('#beta').fill('1');assert.equal(await page.locator('#error').textContent(),'');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('Chrome: 0/3–3/3 și reload pentru Ada/Dan, opt centre după deblocare, izolare, RO/EN, reset, diagnostic QA, zero cereri externe.');
}finally{await browser?.close();await new Promise(yes=>server.close(yes));}
