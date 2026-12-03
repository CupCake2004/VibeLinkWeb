// Local assembly acceptance on the frozen Hosting paths. Only Firebase SDK
// endpoints and account state are simulated. Chrome uses real IDB and WebCrypto.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, posix, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { deriveE2eeLocalFacts } from '../../../../frontend/analysis/e2ee-ephemeral-facts.mjs';
import { deriveAccountWindowTiming } from '../../../../frontend/analysis/indicators/structural-window.mjs';

assert(process.argv[2], 'Pass the staged frontend directory');
const stage = resolve(process.argv[2]);
const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const { chromium } = createRequire(import.meta.url)(join(repo,
  'output/private-evaluation/analytics-v1-browser-deps/node_modules/playwright'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const zipped = bytes => sha(gzipSync(bytes, { level: 9 }));
const get = path => readFile(join(stage, path));
const manifestBytes = await get('manifest.json');
const manifest = JSON.parse(manifestBytes), baselineBytes = await get('hosting-base.json');
const baseline = JSON.parse(baselineBytes), diffBytes = await get('entry-diff.json');
const entry = 'analytics/analytics.script.js';
const prefix = 'analytics/v1-release/';
assert.equal(sha(baselineBytes), manifest.hostingBaseSha256);
assert.equal(sha(diffBytes), manifest.entryDiffSha256);
assert.equal(baseline.version, manifest.base);
assert.equal(manifest.project, 'vibelink3-888ba');
const overlay = new Map();
for (const row of manifest.files) {
  const bytes = await get('overlay/' + row.path);
  assert.equal(sha(bytes), row.sha256, row.path);
  assert.equal(zipped(bytes), row.hostingHash, row.path);
  assert.equal(baseline.files[row.path] ?? null, row.oldHostingHash, row.path);
  assert(!overlay.has(row.path)); overlay.set(row.path, bytes);
}
async function inventory(path) {
  const contents = await readdir(join(stage, 'overlay', path), { withFileTypes: true });
  return (await Promise.all(contents.map(child => {
    const next = posix.join(path, child.name);
    assert(child.isDirectory() || child.isFile(), `Unexpected staged entry ${next}`);
    return child.isDirectory() ? inventory(next) : [next];
  }))).flat();
}
assert.deepEqual((await inventory('')).sort(), [...overlay.keys()].sort());
const oldEntry = await get('reference/' + entry);
const diff = JSON.parse(diffBytes), eol = oldEntry.includes('\r\n') ? '\r\n' : '\n';
assert.equal(overlay.get(entry).toString().split(eol).slice(1).join(eol).replace(diff.installed.replaceAll('\n', eol),
  diff.removed.join(eol)), oldEntry.toString(), 'legacy code must remain byte-identical');
assert.equal(sha(oldEntry), diff.originalSha256);
assert.deepEqual(manifest.files.filter(f => f.operation === 'modify').map(f => f.path), [entry]);
assert.equal(manifest.additions, overlay.size - 1);
assert.equal(manifest.deletions, 0);
assert(![...overlay.keys()].some(path => /(?:-qa|\.qa|qwen|worker|postanalysis|direct-base)/i.test(path)));

const origin = 'https://vibelink-hosting-local-check.test';
const pilot = 'host-check-inside', denied = 'host-check-outside', noVault = 'host-check-without-vault';
const ids = ['local_room_first', 'local_room_second', 'local_room_third'];
const rows = [[[0,0],[1,1000],[0,4000],[1,7000]], [[0,0],[1,2000],[0,6000]], [[0,0],[1,2000],[0,7000]]];
const facts = ids.map((roomId, i) => {
  const messages = rows[i].map(([p, offset], j) => ({ id: 'local_msg_' + j, roomId,
    senderUid: p ? 'host-check-peer' : pilot, sentAtMs: 10000 + offset, body: 'Local example' }));
  const value = deriveE2eeLocalFacts({ roomId, ownerUid: pilot, messages });
  // Deliberately missing the timing of the last room on this pass.
  if (i !== 2) value.windowTiming = deriveAccountWindowTiming(messages, pilot, value.structuralObservations);
  if (i !== 2) value.demonstrated = { roomId, owner: pilot, version: 1, codes: i === 0 ? ['offered-choice'] : [] };
  return value;
});
const receipts = ids.map((roomId, i) => ({ roomId, endedAtMs: i + 1, messageCount: rows[i].length,
  completedPulseRounds: 0, sharedPulseChoices: 0, completedDiscoveryRounds: 0, firstTryDiscoveries: 0, afterHintDiscoveries: 0 }));
const mock = `const opts = window.releaseFixture;
const listeners = new Set(), before = new Set();
const user = uid => uid ? {uid,emailVerified:true,isAnonymous:false} : null;
export const auth = {currentUser:user(opts.uid)};
export const getApp = () => ({});
export const getFunctions = () => ({});
export const beforeAuthStateChanged = (_auth, fn) => {before.add(fn);return () => before.delete(fn);};
export const onAuthStateChanged = (_auth, fn) => {listeners.add(fn);queueMicrotask(() => { if(listeners.has(fn))fn(auth.currentUser); });return () => listeners.delete(fn);};
opts.switchUser = async uid => { const next=user(uid);for(const fn of [...before])await fn(next);
  auth.currentUser=next;for(const fn of [...listeners])fn(next); };
export const httpsCallable = (_functions,name) => async payload => {
  opts.calls.push({name,keys:Object.keys(payload || {}).sort().join(','),mode:payload?.mode??'page'});
  if(name === 'getConversationOverviewV2') throw Object.assign(Error('old backend not exercised'),{code:'functions/failed-precondition'});
  if(name !== 'getConversationReciprocityPageV1') throw Error('unexpected callable');
  if(!opts.allowed.includes(auth.currentUser?.uid)) throw Object.assign(Error('denied'),{code:'functions/permission-denied'});
  if(payload.mode==='access')return {data:{leaseMs:60000}};
  const sources=[...opts.receipts].reverse();
  return {data:{schemaVersion:2,source:'conversation-service-v2',window:'page',generation:1,
    sources,examinedSources:sources.length,hasMore:false}};
};`;
const html = (await get('reference/analytics/analytics.html')).toString();
const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const issues = [];
const setup = async (candidate, uid) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.addInitScript({ content: `window.releaseFixture = ${JSON.stringify({ uid, allowed: [pilot, noVault], receipts, calls: [] })};
    window.LanguageProvider={currentLang:'ro'};
    window.idbActivity=[];
    const dbOpen=IDBFactory.prototype.open,dbTx=IDBDatabase.prototype.transaction;
    IDBFactory.prototype.open=function(...args){window.idbActivity.push({type:'open'});return dbOpen.apply(this,args);};
    IDBDatabase.prototype.transaction=function(stores,mode,...other){
      window.idbActivity.push({type:'transaction',stores,mode:mode||'readonly'});
      return dbTx.call(this,stores,mode,...other);
    };` });
  const paths = [];
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (req.method() === 'GET' && /^https:\/\/www\.gstatic\.com\/firebasejs\/10\.11\.1\/firebase-(app|auth|functions)\.js$/.test(url.href))
      return route.fulfill({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': origin },
        body: `export * from "${origin}/fixture-sdk.mjs";` });
    if (req.method() !== 'GET' || url.origin !== origin) { issues.push('unexpected-origin-or-method'); return route.abort(); }
    const file = url.pathname.slice(1); paths.push(file);
    if (file === 'app/app.html') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8">
      <link rel="stylesheet" href="/analytics/analytics.style.css">
      <main id="analytics-view" class="view-section">${html}</main>
      <script type="module">import '/${entry}';window.initCharts();</script>` });
    if (file === 'vault-fixture') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8">' });
    if (file === 'login/firebase-config.js' || file === 'fixture-sdk.mjs')
      return route.fulfill({ contentType: 'text/javascript', body: file.startsWith('login/') ? 'export { auth } from "/fixture-sdk.mjs";' : mock });
    if (!/^[a-zA-Z0-9_./-]+$/.test(file) || file.includes('..')) { issues.push('invalid-path'); return route.abort(); }
    try {
      const bytes = candidate && overlay.has(file) ? overlay.get(file) : await get('reference/' + file);
      if ((!candidate || !overlay.has(file)) && zipped(bytes) !== baseline.files[file]) throw Error('baseline asset altered');
      const contentType = file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.css') ? 'text/css' : 'text/javascript';
      return route.fulfill({ contentType, body: bytes });
    } catch { issues.push('missing-or-altered:' + file); return route.abort(); }
  });
  const page = await context.newPage();
  page.on('pageerror', err => issues.push(err.message));
  return { context, page, paths };
};
const ordinarySnapshot = async page => {
  await page.goto(origin + '/app/app.html');
  await page.locator('#analytics-center-labels button').nth(7).waitFor();
  // Do not rely on WebGL coordinates for checking the legacy branch.
  return page.locator('#conversation-analytics').evaluate(root => ({
    text: root.innerText, buttons: [...root.querySelectorAll('#analytics-center-labels button')].map(b => b.textContent),
    title: root.querySelector('#analytics-center-title').textContent,
  }));
};

try {
  const original = await setup(false, denied);
  const expected = await ordinarySnapshot(original.page);
  await original.context.close();
  const ordinary = await setup(true, denied);
  assert.deepEqual(await ordinarySnapshot(ordinary.page), expected);
  await ordinary.page.waitForFunction(() => window.releaseFixture.calls.some(c => c.mode === 'access'));
  await ordinary.page.reload();
  await ordinary.page.waitForFunction(() => window.releaseFixture.calls.some(c => c.mode === 'access'));
  assert.equal(await ordinary.page.locator('[data-analytics-v1-release]').count(), 0);
  assert(!ordinary.paths.some(p => p === prefix + 'release.mjs' || p === prefix + 'release.css'));
  assert.deepEqual(await ordinary.page.evaluate(() => window.idbActivity), []);
  await ordinary.context.close();

  const selected = await setup(true, pilot);
  const page = selected.page;
  await page.goto(origin + '/vault-fixture');
  await page.evaluate(async ({ uid, summaries }) => {
    const enc = value => new TextEncoder().encode(value);
    const suffix = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', enc(uid))).slice(0,16),
      v => v.toString(16).padStart(2, '0')).join('');
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt','decrypt']);
    const sealed = await Promise.all(summaries.map(async data => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv,
        additionalData: enc('vibelink-facts-v1\0' + uid + '\0' + data.roomId) }, key, enc(JSON.stringify(data))));
      return { roomId: data.roomId, iv, ciphertext };
    }));
    const request = indexedDB.open('vibelink-e2ee-content-' + suffix, 2);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('meta'); request.result.createObjectStore('facts', { keyPath: 'roomId' });
      request.result.createObjectStore('messages', { keyPath: 'key' });
    };
    const db = await new Promise((ok, no) => { request.onsuccess = () => ok(request.result); request.onerror = no; });
    await new Promise((ok, no) => {
      const tx = db.transaction(['meta','facts','messages'], 'readwrite'); tx.oncomplete = ok; tx.onerror = no;
      tx.objectStore('meta').put(key, 'content-key');
      for (const record of sealed) tx.objectStore('facts').put(record);
      tx.objectStore('messages').put({ key: 'unrelated' });
    });
    db.close();
  }, { uid: pilot, summaries: facts });
  await page.goto(origin + '/app/app.html');
  const realLabel = '60% · 6 din 10 ture';
  const checkPilot = async () => {
    await page.locator('#direct-analysis-progress[data-phase="ready"][data-completed="3"]').waitFor();
    const card = page.locator('#indicator-card-reciprocity');
    assert.equal(await card.locator('strong').innerText(), realLabel);
    assert.equal(await card.locator('meter').evaluate(meter => meter.value), 60);
    assert.equal(await page.locator('#analytics-center-labels [data-center="reciprocity"]').getAttribute('data-value'), '60');
    assert.equal(await page.locator('#indicator-card-rhythm').getAttribute('data-status'), 'unavailable');
    assert.equal(await page.locator('#direct-analysis-cards meter').count(), 1);
    assert.deepEqual(await page.locator('#direct-demonstrated-summary article').evaluateAll(r => r.map(n => n.dataset.roomState)),
      ['observed', 'none', 'unavailable']);
    assert.match(await page.locator('#direct-demonstrated-summary').innerText(), /Ai ales explicit una dintre opțiunile oferite/);
    const vault = await page.evaluate(() => window.idbActivity);
    assert.deepEqual(vault.filter(x => x.type === 'transaction').map(x => x.stores).sort(), ['facts','facts','facts','meta']);
    assert(vault.every(x => x.type === 'open' || x.mode === 'readonly'));
  };
  await checkPilot();
  await page.reload(); await checkPilot();
  const calls = await page.evaluate(() => window.releaseFixture.calls.filter(c => c.name === 'getConversationReciprocityPageV1'));
  assert.deepEqual([...new Set(calls.map(c => c.keys))].sort(), ['cursor,generation', 'mode']);
  await page.evaluate(() => { window.releaseFixture.allowed = []; window.dispatchEvent(new Event('focus')); });
  await page.locator('[data-analytics-v1-release]').waitFor({ state: 'detached' });
  assert.equal(await page.locator('#direct-analysis-progress').count(), 0);
  assert.equal(await page.locator('#analytics-center-labels [data-value]').count(), 0);
  await selected.context.close();

  const empty = await setup(true, noVault);
  await empty.page.goto(origin + '/app/app.html');
  await empty.page.locator('#direct-analysis-progress[data-phase="ready"][data-completed="3"]').waitFor();
  assert.equal(await empty.page.locator('#indicator-card-reciprocity').getAttribute('data-status'), 'unavailable');
  assert.equal(await empty.page.locator('#direct-analysis-cards meter').count(), 0);
  assert.equal(await empty.page.evaluate(async () => (await indexedDB.databases()).length), 0);
  await empty.page.evaluate(uid => window.releaseFixture.switchUser(uid), denied);
  await empty.page.locator('[data-analytics-v1-release]').waitFor({ state: 'detached' });
  await empty.context.close();
  assert.deepEqual(issues, []);
  const receipt = { passed: true, frontendManifestSha256: sha(manifestBytes), backendManifestSha256: manifest.backendManifestSha256,
    baseline: manifest.base, modified: 1, added: manifest.additions, deleted: 0, unchangedLiveFiles: Object.keys(baseline.files).length - 1,
    ordinaryMatchesActiveLegacy: true, deniedHasNoPilotLoadOrVaultReads: true,
    approvedAt3Of3: { label: realLabel, meter: 60, node: 60, afterReload: true, missingRhythmKeepsReciprocity: true,
      observationStates: ['observed', 'none', 'unavailable'] }, accessRevocationRestoresOrdinary: true,
    emptyVaultAt3Of3: { unavailable: true, databaseCreated: false }, noModelOrQaAssets: true,
    fetchesFromProductionInBrowser: 0, firebaseCallsInBrowser: 0, newModelCalls: 0 };
  await writeFile(join(stage, 'browser-verification.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify(receipt));
} finally { await browser.close(); }
