// Builds a review-only, standalone callable and Home overlay from a captured LIVE base.
// No network or deploy. --verify checks payload hashes against the sealed manifest.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHomeAssets } from '../release/production-home-src/assemble.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const [action, stageArg] = process.argv.slice(2);
assert(process.argv.length === 4 && ['--build', '--seal', '--verify'].includes(action) && stageArg, 'expected --build | --seal | --verify <stage>');
const stage = resolve(stageArg);
assert(/^(vibelink-chat-activity-release-[a-f0-9]{32}|conversation-activity-[a-f0-9]{16})$/u.test(basename(stage)), 'unexpected activity stage folder');
const target = 'vibelink3-888ba', fn = 'conversationActivityV1', region = 'us-central1';
const referenceCommit = '99daa81f980b4a1868e1ffc49e76d9bcf2706c4d';
const overlayPaths = ['home/encrypted-v1/chat.css', 'home/encrypted-v1/controller.mjs', 'home/encrypted-v1/shell.html'];
const deps = ['conversation.activities.functions.js', 'conversation.activities.js', 'conversation.e2ee.authorization.js',
  'conversation.logic.js', 'conversation.product.js', 'conversation.pulse.js'];
const fnNames = ['index.js', 'package.json', 'package-lock.json', ...deps].sort();
const payload = ['firebase.functions.json', 'home-overlay.json', 'analytics-overlay.json',
  ...fnNames.map(p => `functions/${p}`), ...overlayPaths.map(p => `overlay/${p}`)].sort();
const sha = data => createHash('sha256').update(data).digest('hex');
const read = p => readFile(join(stage, p));
const json = async p => JSON.parse(await read(p));
const write = async (p, value) => {
  const out = join(stage, p);
  await mkdir(dirname(out), { recursive: true });
  return writeFile(out, value, { flag: 'wx' });
};
const save = (p, value) => write(p, JSON.stringify(value, null, 2) + '\n');
const fileInfo = async path => {
  const bytes = await read(path);
  return { path, sha256: sha(bytes), bytes: bytes.length };
};
async function base() {
  const b = await json('hosting-base.json');
  const match = b.version?.match(/^sites\/vibelink3-888ba\/versions\/([a-f0-9]{16})$/u);
  assert(b.project === target && b.status === 'FINALIZED' && match, 'unexpected live project or version');
  assert(Object.keys(b.files).length === b.fileCount && b.release?.startsWith(`sites/${target}/releases/`));
  return { ...b, versionId: match[1] };
}
function renderConfig() {
  return { functions: [{ source: 'functions', codebase: 'default', runtime: 'nodejs22',
    ignore: ['node_modules', '.git', 'firebase-debug.log', 'firebase-debug.*.log', '*.local'] }] };
}
async function build() {
  const b = await base();
  const bundler = await import('../e2ee/node_modules/esbuild/lib/main.js');
  const readLive = p => read(`live/${p}`);
  const [home, shell] = await Promise.all([readLive('home/home.script.js'), readLive('home/home.html')]);
  const liveHome = home.toString().replace('./encrypted-v1/entry.mjs?v=20261204-product-v1','./encrypted-v1/entry.mjs?v=20261204-encrypted-home');
  assert.notEqual(liveHome, home.toString(), 'unexpected live Home entry');
  const git = path => execFileSync('git', ['show', `${referenceCommit}:${path}`], { cwd: root, encoding: 'utf8' });
  const referenceSources = { chatController: git('frontend/home/chat-v2.script.js'), homeHtml: git('frontend/home/home.html'), chatCss: git('frontend/home/chat.css') };
  const { assets: previous } = await buildHomeAssets(root, liveHome, shell.toString(), { productRelease: true, bundler, referenceSources });
  const { assets, audit } = await buildHomeAssets(root, liveHome, shell.toString(), { productRelease: true, bundler });
  assert.deepEqual([...previous.keys()].sort(), [...assets.keys()].sort());
  const changed = [], normalize = bytes => bytes.toString().replace(/\r\n/gu, '\n');
  for (const [path, data] of assets) {
    assert(b.files[path], `not present in captured version: ${path}`);
    const live = await readLive(path), prev = previous.get(path);
    if (path.endsWith('.html') || path.endsWith('.css'))
      assert.equal(sha(normalize(live)), sha(normalize(prev)), `reference differs beyond line endings: ${path}`);
    else assert.equal(sha(live), sha(prev), `reference differs: ${path}`);
    if (data.equals(live)) continue;
    assert(overlayPaths.includes(path), `unexpected Home change: ${path}`);
    changed.push({ path, sha256: sha(data), bytes: data.length, liveSha256: sha(live), baseHostingHash: b.files[path] });
  }
  assert.deepEqual(changed.map(f => f.path).sort(), overlayPaths);
  assert(audit.callables.includes(fn) && audit.controllerInputs.some(p => p.endsWith('/anonymous-activities.mjs')));
  const html = assets.get('home/encrypted-v1/shell.html').toString();
  assert(html.includes('id="anonymous-chat-tools"') && html.includes('data-aa-send-label'));
  for (const f of changed) await write(`overlay/${f.path}`, assets.get(f.path));
  await save('home-overlay.json', { versionId: b.versionId, files: changed });
  await save('analytics-overlay.json', { files: [] }); // publisher merges both; no Analytics changes.

  const lock = JSON.parse(await readFile(join(root, 'functions', 'package-lock.json'), 'utf8'));
  const dependencies = Object.fromEntries(['firebase-admin', 'firebase-functions'].map(p => [p, lock.packages[`node_modules/${p}`].version]));
  const packageJson = { name: 'vibelink-conversation-activity', version: '1.0.0', private: true, main: 'index.js',
    engines: { node: '22' }, dependencies, overrides: { '@grpc/grpc-js': '1.14.6' } };
  lock.name = packageJson.name; lock.version = packageJson.version;
  lock.packages[''] = { name: packageJson.name, version: packageJson.version, engines: packageJson.engines, dependencies };
  await save('functions/package.json', packageJson);
  await save('functions/package-lock.json', lock); // npm lock-only prunes this to the two dependencies before sealing.
  await write('functions/index.js', "'use strict';\nconst {getApps, initializeApp} = require('firebase-admin/app');\nif (!getApps().length) initializeApp();\nmodule.exports = require('./conversation.activities.functions');\n");
  for (const file of deps) await copyFile(join(root, 'functions', file), join(stage, 'functions', file));
  await save('firebase.functions.json', renderConfig());
  console.log(JSON.stringify({ status: 'built-not-published', base: b.versionId, hosting: changed.map(f => f.path), function: fn }));
}

async function structuralChecks() {
  const b = await base(), home = await json('home-overlay.json'), analytics = await json('analytics-overlay.json');
  assert.equal(home.versionId, b.versionId);
  assert.deepEqual(home.files.map(f => f.path).sort(), overlayPaths);
  assert.deepEqual(analytics, { files: [] });
  assert.deepEqual(await json('firebase.functions.json'), renderConfig());
  assert.deepEqual((await readdir(join(stage, 'functions'))).filter(p => p !== 'node_modules').sort(), fnNames);
  for (const f of home.files) assert.equal((await fileInfo(`overlay/${f.path}`)).sha256, f.sha256, f.path);
  const pkg = await json('functions/package.json'), lock = await json('functions/package-lock.json');
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['firebase-admin','firebase-functions']);
  assert.deepEqual(lock.packages[''].dependencies, pkg.dependencies);
  for (const [name, value] of Object.entries(lock.packages)) {
    assert(!value.link && !String(value.resolved ?? '').startsWith('file:'), `outside-package dependency ${name}`);
  }
  assert(!Object.keys(lock.packages).some(p => /open-e2ee|simplewebauthn|stripe|nodemailer/u.test(p)), 'lockfile was not pruned');
  return { b, home };
}
async function seal() {
  const { b, home } = await structuralChecks();
  const require = createRequire(join(stage, 'functions/index.js'));
  const exported = require('./index.js');
  assert.deepEqual(Object.keys(exported), [fn]);
  const endpoint = exported[fn].__endpoint;
  assert.equal(endpoint.platform, 'gcfv2');
  assert.deepEqual(endpoint.region, [region]);
  assert(endpoint.callableTrigger);
  assert.match((await read('functions/conversation.activities.functions.js')).toString(), /enforceAppCheck: true/u);
  const firestore = require('firebase-admin/firestore').getFirestore();
  assert.equal(String(firestore._serializer.encodeValue(new Date(1_800_000_000_000)).timestampValue.seconds), '1800000000');
  const browser = await json('verification/offline-browser.json');
  assert(browser.chromeAndEdge && browser.privateUntilSecond && browser.countBeforePercentage && browser.restoredAfterReload);
  assert(browser.retention?.confirmedDiscard && browser.retention?.idempotent && browser.retention?.managedTTLNotRun);
  const source = await json('verification/production-readonly.json');
  assert.equal(source.project, target); assert.equal(source.ttl.adminHttp, 200); assert.equal(source.ttl.state, null);
  assert.equal(source.function.adminHttp, 404);
  const manifest = {
    id: `conversation-activity-${b.versionId}`, schemaVersion: 1, project: target, status: 'proposed-not-published',
    changes: ['State removed after confirmed room close; Firestore TTL fallback when clients disappear',
      'Counts before percentages, no data visually distinct from measured 0%'],
    base: { version: b.version, versionId: b.versionId, release: b.release, files: b.fileCount, sourceReference: referenceCommit },
    function: { id: fn, region, runtime: 'nodejs22', codebase: 'default', auth: true, appCheck: true,
      deploySelector: `functions:default:${fn}`, previousState: 'not-found' },
    hosting: { files: home.files, fileCountChange: 0, analytics: 'preserve-live', config: 'preserve-live' },
    retention: { collectionGroup: 'product_activity', database: '(default)', field: 'expiresAt', type: 'timestamp',
      immediate: 'idempotent discard only on server-confirmed ended room for an authenticated current participant device',
      fallback: 'room.endsAtMs plus 60 minutes; refresh on an activity read/write if a confirmed extension changes endsAtMs',
      currentPolicy: 'not-enabled', releasePrerequisite: 'enable TTL with zero offset and confirm ACTIVE',
      scope: 'game state only; no messages, Analytics, rules, indexes or other collection groups change' },
    deployOrder: ['Verify manifest/payload and active Hosting version', 'Enable TTL product_activity.expiresAt; await ACTIVE',
      `Deploy only ${fn}`, 'Publish only the listed Home overlay over the approved live version',
      'One live test with two eligible accounts in separate profiles'],
    liveAcceptance: ['Game opens for both participants', 'First choice remains hidden for the other participant',
      'After both answer, both see the same counts and bar', 'Both can send and receive regular chat messages during play',
      'End the conversation and check in read-only mode that only the game state is gone; no message export'],
    rollback: 'Restore the previous Hosting release if the live check fails; do not disable message or consent paths. The endpoint stays guarded; removing it or reverting TTL is a separate cloud change.',
    verification: { localInstall: 'npm ci --omit=dev in standalone staged package, no repository dependencies',
      callableDiscovery: 'single v2 callable initialized locally', timestampSerialization: true, cloudWrites: 0, modelCalls: 0,
      evidence: await Promise.all(['hosting-base.json','verification/offline-browser.json','verification/production-readonly.json',
        'verification/desktop-games.png','verification/desktop-results.png','verification/mobile-emoji.png'].map(fileInfo)) },
    payload: await Promise.all(payload.map(fileInfo))
  };
  await save('release-manifest.json', manifest);
  console.log(JSON.stringify({ manifest: 'release-manifest.json', sha256: (await fileInfo('release-manifest.json')).sha256,
    published: false, function: fn, hosting: overlayPaths }));
}
async function verify() {
  await structuralChecks();
  const m = await json('release-manifest.json');
  assert(m.project === target && m.status === 'proposed-not-published' && m.function.id === fn);
  assert.deepEqual(m.payload, await Promise.all(payload.map(fileInfo)));
  console.log(JSON.stringify({ verified: true, sha256: (await fileInfo('release-manifest.json')).sha256 }));
}
if (action === '--build') await build();
else if (action === '--seal') await seal();
else await verify();
