import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveE2eeLocalFacts } from '../../../../frontend/analysis/e2ee-ephemeral-facts.mjs';
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const folder = join(root, 'output/private-evaluation/2026-11-30-analytics-v1-production-pilot');
const { chromium } = createRequire(import.meta.url)(join(root, 'output/private-evaluation/analytics-v1-browser-deps/node_modules/playwright'));
const original = await readFile(join(folder, 'diagnostic-rezumate-analytics-v1.js'), 'utf8');
const uid = 'analytics-diagnostic-fixture', roomIds = ['summary-fixture-1', 'summary-fixture-2', 'summary-fixture-3'];
const origin = 'https://analytics-facts-fixture.test';
const anchor = /const result = await diagnoseLocalFacts\(\{ \.\.\.\{[^\n]+\}, aggregateE2eeStructuralFacts \}\);/g;
assert.equal([...original.matchAll(anchor)].length, 1);
const fixture = original.replace(anchor, `const result = await diagnoseLocalFacts({ ...${JSON.stringify({ uid, roomIds, origin })}, aggregateE2eeStructuralFacts });`)
  .replace("console.log('VibeLink diagnostic:', JSON.stringify(result));", 'return result;');
assert(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|readwrite|\.setItem\(|getAll\(/.test(original));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', route => route.request().url() === `${origin}/`
    ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8">' }) : route.abort());
  const page = await context.newPage();
  assert.deepEqual(await page.evaluate(fixture), { status: 'wrong-origin' });
  await page.goto(origin + '/');
  assert.deepEqual(await page.evaluate(fixture), { status: 'vault-missing' });
  assert.equal(await page.evaluate(async () => (await indexedDB.databases()).length), 0);
  const messages = (roomId) => [
    { id: 'fixture-message-1', roomId, senderUid: uid, sentAtMs: 10000, body: 'Fictiv' },
    { id: 'fixture-message-2', roomId, senderUid: 'analytics-fixture-peer', sentAtMs: 12000, body: 'Fictiv' },
  ];
  const first = deriveE2eeLocalFacts({ roomId: roomIds[0], ownerUid: uid, messages: messages(roomIds[0]) });
  assert(first.structuralObservations);
  const older = { schemaVersion: 1, roomId: roomIds[1], status: 'factual-only' };
  await page.evaluate(async ({ uid, first, older }) => {
    const encode = value => new TextEncoder().encode(value);
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', encode(uid))).subarray(0,16);
    const name = `vibelink-e2ee-content-${Array.from(hash, b => b.toString(16).padStart(2,'0')).join('')}`;
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt','decrypt']);
    const records = await Promise.all([first,older].map(async data => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv,
        additionalData: encode('vibelink-facts-v1\0' + uid + '\0' + data.roomId) }, key, encode(JSON.stringify(data)));
      return { roomId: data.roomId, iv, ciphertext };
    }));
    const open = indexedDB.open(name, 2);
    open.onupgradeneeded = () => {
      open.result.createObjectStore('meta');
      open.result.createObjectStore('facts', { keyPath:'roomId' });
    };
    const db = await new Promise((ok,no)=>{open.onsuccess=()=>ok(open.result);open.onerror=()=>no(open.error);});
    const tx = db.transaction(['meta','facts'],'readwrite');
    const done = new Promise((ok,no)=>{tx.oncomplete=ok;tx.onerror=()=>no(tx.error);});
    tx.objectStore('meta').add(key,'content-key');
    for (const record of records) tx.objectStore('facts').add(record);
    await done; db.close(); window.fixtureDb = name;
    const originalTransaction = IDBDatabase.prototype.transaction;
    window.diagnosticTransactions = [];
    IDBDatabase.prototype.transaction = function (stores, mode, options) {
      window.diagnosticTransactions.push({stores,mode});
      return originalTransaction.call(this, stores, mode, options);
    };
  }, { uid, first, older });
  const read = await page.evaluate(fixture);
  assert.equal(read.valid, 1);
  assert.deepEqual(read.results.map(row => row.state), ['structural-data-valid', 'no-structural-data', 'summary-missing']);
  assert.deepEqual(await page.evaluate(() => window.diagnosticTransactions), ['meta','facts','facts','facts'].map(stores=>({stores,mode:'readonly'})));
  await page.evaluate(async roomId => {
    const open = indexedDB.open(window.fixtureDb);
    const db = await new Promise((ok,no)=>{open.onsuccess=()=>ok(open.result);open.onerror=()=>no(open.error);});
    const tx = db.transaction('facts','readwrite');
    const done = new Promise((ok,no)=>{tx.oncomplete=ok;tx.onerror=()=>no(tx.error);});
    tx.objectStore('facts').add({ roomId, iv: new Uint8Array(12), ciphertext: new Uint8Array(24) });
    await done; db.close();
  }, roomIds[2]);
  assert.equal((await page.evaluate(fixture)).results[2].state, 'decrypt-error');
  console.log(JSON.stringify({ passed: true, scope:'fixture only', wrongOriginRejected:true, vaultMissingWithoutCreation:true,
    valid:true, oldWithoutStructure:true, recordMissing:true, decryptionFailure:true, readonlyTransactions:true }));
} finally { await browser.close(); }
