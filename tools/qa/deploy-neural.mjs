// Add only /analytics/neural assets to a clone of the currently published version.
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

const source = resolve(root, 'frontend/analytics/neural');
const selected = [];
for (const entry of await readdir(source, { withFileTypes: true })) {
  if (entry.isFile() && /\.(html|css|js|svg|md)$/.test(entry.name)) selected.push(entry.name);
}
for (const directory of ['vendor', 'licenses']) {
  for (const entry of await readdir(resolve(source, directory), { withFileTypes: true })) {
    if (entry.isFile()) selected.push(`${directory}/${entry.name}`);
  }
}
const files = {}, contents = new Map();
for (const name of selected) {
  const compressed = gzipSync(await readFile(resolve(source, name)), { level: 9 });
  const hash = createHash('sha256').update(compressed).digest('hex');
  files[`/analytics/neural/${name}`] = hash; contents.set(hash, compressed);
}
if (!process.argv.includes('--deploy')) {
  console.log(JSON.stringify({ dryRun: true, newFiles: Object.keys(files), noRemoteChanges: true }, null, 2));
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
  message: 'Publish Analytics neural graphics assets; preserve all other live files and hosting configuration.',
});
console.log(JSON.stringify({ action: 'released', version, release: release.name, preservedFiles: previousFiles.size, uploadedFiles: selected.length }));

for (const name of selected) {
  const url = `https://${site}.web.app/analytics/neural/${name}`;
  const response = await fetch(url, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200, url);
  const remote = Buffer.from(await response.arrayBuffer());
  assert.deepEqual(remote, await readFile(resolve(source, name)), `Published content differs: ${name}`);
}
const report = { checkedAt: new Date().toISOString(), site, sourceVersion, version, release: release.name,
  preservedFiles: previousFiles.size, verifiedFiles: selected.length,
  url: `https://${site}.web.app/analytics/neural/`, remoteConfigPreserved: true,
  visualVerification: 'Blocked: Computer Use could not establish browser URL confidently.' };
await writeFile(resolve(root, 'artifacts/neural-deploy-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
