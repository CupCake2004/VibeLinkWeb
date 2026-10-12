// Publish selected integrated assets, or all current runtime frontend assets with --all,
// while preserving the live Hosting configuration and unrelated remote files.
// The Firebase CLI path is supplied by the caller; credentials are never printed.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const root = process.cwd();
const site = JSON.parse(await readFile(resolve(root, '.firebaserc'), 'utf8')).projects.default;
assert.equal(site, 'vibelink3-888ba');
const cli = process.argv[2];
if (!cli) throw new Error('Supply the installed firebase-tools directory.');
const require = createRequire(resolve(cli, 'package.json'));
const auth = require('./lib/auth.js');
const account = auth.getProjectDefaultAccount(root);
if (!account?.tokens?.refresh_token) throw new Error('Firebase login is required. No credentials were printed.');
const token = await auth.getAccessToken(account.tokens.refresh_token, ['https://www.googleapis.com/auth/cloud-platform']);
const apiBase = 'https://firebasehosting.googleapis.com/v1beta1/';
async function api(path, method = 'GET', body) {
  const response = await fetch(apiBase + path, {
    method, headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error(`Hosting API ${method} ${path.split('?')[0]} returned ${response.status}`);
  return response.json();
}
async function fileMap(version) {
  const files = new Map(); let page = '';
  do {
    const result = await api(`${version}/files?pageSize=1000${page ? '&pageToken=' + encodeURIComponent(page) : ''}`);
    for (const file of result.files || []) files.set(file.path, file.hash);
    page = result.nextPageToken || '';
  } while (page);
  return files;
}
const current = await api(`sites/${site}/channels/live`);
const sourceVersion = current.release.version.name;
const previousFiles = await fileMap(sourceVersion);
const previousVersion = await api(sourceVersion);
console.log(JSON.stringify({ action: 'prepare', site, sourceVersion, existingFiles: previousFiles.size }));

const source = resolve(root, 'frontend');
const allRuntimeAssets = process.argv.includes('--all');
async function runtimeAssets(directory = source, prefix = '') {
  const names = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    if (entry.isDirectory()) {
      if (['node_modules', 'tests', 'tools'].includes(entry.name)) continue;
      names.push(...await runtimeAssets(resolve(directory, entry.name), prefix + entry.name + '/'));
    } else if (entry.isFile()) {
      if (['package.json', 'package-lock.json'].includes(entry.name)) continue;
      if (!/\.(?:html|css|js|mjs|json|png|webp|jpe?g|gif|svg|ico|woff2?|ttf|otf|txt|webmanifest|pdf|mp3|mp4)$/i.test(entry.name)) continue;
      names.push(prefix + entry.name);
    }
  }
  return names.sort();
}
const selected = allRuntimeAssets ? await runtimeAssets() : [
  'app/app.html', 'app/app.script.js', 'achievements/achievements.style.css',
  'home/home.html', 'home/home.css', 'home/home.script.js', 'home/chat.script.js',
  'conversation-flow.runtime.mjs',
  'discovery/discovery.html', 'discovery/discovery.style.css', 'discovery/discovery.script.js',
  'discovery/discovery.model.mjs', 'discovery/discovery.session.mjs',
  'analytics/analytics.html', 'analytics/analytics.style.css', 'analytics/analytics.script.js',
  'analytics/analytics.model.mjs', 'analytics/analytics.session.mjs', 'analytics/analytics.source.mjs',
  'analytics/neural/index.js', 'analytics/neural/config.js', 'analytics/neural/generate.js',
  'analytics/neural/renderer.js', 'analytics/neural/viewport.js',
  'analytics/neural/geometry.js', 'analytics/neural/materials.js', 'analytics/neural/animation.js',
  'analytics/neural/quality.js', 'analytics/neural/neural.css',
  'analytics/neural/poster.svg', 'analytics/neural/vendor/dependencies.js',
];
const dependencies = [
  'home/conversation-library.mjs', 'home/conversation-catalog.mjs', 'home/conversation-library.css',
];
for (const name of allRuntimeAssets ? [] : dependencies) {
  const hash = createHash('sha256').update(gzipSync(await readFile(resolve(source, name)), { level: 9 })).digest('hex');
  assert.equal(previousFiles.get('/' + name), hash, 'Required unchanged live dependency differs: ' + name);
}
const files = {}, contents = new Map();
for (const name of selected) {
  const compressed = gzipSync(await readFile(resolve(source, name)), { level: 9 });
  const hash = createHash('sha256').update(compressed).digest('hex');
  files[`/${name}`] = hash; contents.set(hash, compressed);
}
const changed = selected.filter(name => previousFiles.get('/' + name) !== files['/' + name]);
if (!process.argv.includes('--deploy')) {
  console.log(JSON.stringify({ dryRun: true, allRuntimeAssets, selectedFiles: selected.length,
    changedFiles: changed, preservedRemoteFiles: [...previousFiles.keys()].filter(path => !(path in files)).length,
    noRemoteChanges: true }, null, 2));
  process.exit(0);
}
let operation = await api(`sites/${site}/versions:clone`, 'POST', { sourceVersion, finalize: false });
for (let attempts = 0; !operation.done; attempts++) {
  if (attempts >= 60) throw new Error('Version clone timed out. Nothing was released.');
  await new Promise(resolve => setTimeout(resolve, 1000));
  operation = await api(operation.name);
}
if (operation.error) throw new Error('Version clone failed. Nothing was released.');
const version = operation.response.name;
if (!version || !version.includes(`/sites/${site}/`) && !version.startsWith(`sites/${site}/`)) throw new Error('Unexpected cloned version.');
const populated = await api(`${version}:populateFiles`, 'POST', { files });
for (const hash of populated.uploadRequiredHashes || []) {
  const response = await fetch(`${populated.uploadUrl}/${hash}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': 'application/octet-stream' },
    body: contents.get(hash), signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error(`Asset upload failed: ${response.status}. Nothing was released.`);
}
const staged = await fileMap(version);
for (const [path, hash] of previousFiles) {
  if (!(path in files)) assert.equal(staged.get(path), hash, `Unrelated remote file changed: ${path}`);
}
for (const [path, hash] of Object.entries(files)) assert.equal(staged.get(path), hash, `Missing staged asset: ${path}`);
assert.equal(staged.size, new Set([...previousFiles.keys(), ...Object.keys(files)]).size);
const stagedVersion = await api(version);
assert.deepEqual(stagedVersion.config, previousVersion.config, 'Hosting configuration must be preserved.');
await api(`${version}?updateMask=status`, 'PATCH', { status: 'FINALIZED' });
const latest = await api(`sites/${site}/channels/live`);
assert.equal(latest.release.name, current.release.name, 'Another deploy occurred; aborting to preserve it.');
const release = await api(`sites/${site}/releases?versionName=${encodeURIComponent(version)}`, 'POST', {
  message: allRuntimeAssets
    ? 'Publish current VibeLink frontend runtime assets. Preserve live Hosting configuration and unrelated files; no functions or rules deployment.'
    : 'Integrate eight-center neural Analytics, simplify private Discovery and connect Home navigation; match Achievements UI to app palette. Backend remains disabled. Preserve unrelated assets/configuration.',
});
console.log(JSON.stringify({ action: 'released', version, release: release.name, preservedFiles: previousFiles.size, selectedFiles: selected.length, changedFiles: changed.length }));

for (const name of allRuntimeAssets ? changed : selected) {
  const url = `https://${site}.web.app/${name}`;
  const response = await fetch(url, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200, url);
  const remote = Buffer.from(await response.arrayBuffer());
  assert.deepEqual(remote, await readFile(resolve(source, name)), `Published content differs: ${name}`);
}
const report = { checkedAt: new Date().toISOString(), site, sourceVersion, version, release: release.name,
  preservedFiles: previousFiles.size, selectedFiles: selected.length,
  verifiedFiles: allRuntimeAssets ? changed.length : selected.length,
  url: `https://${site}.web.app/app/app.html`, remoteConfigPreserved: true,
  files: allRuntimeAssets ? changed : selected, backendDeployed: false, rulesDeployed: false, analysisSourceEnabled: false,
  visualVerification: allRuntimeAssets
    ? 'Published changed asset bytes checked. Browser-level signed-in journeys, dark/light and mobile visual acceptance were not run in this deployment.'
    : 'Real local app: dark/light, contrast, desktop routes; responsive fixture and real local mobile navigation. Published asset bytes checked. App Check blocks local real saves; two-account acceptance not tested.' };
await writeFile(resolve(root, allRuntimeAssets ? 'artifacts/current-hosting-deploy-report.json' : 'artifacts/integrated-analysis-deploy-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
