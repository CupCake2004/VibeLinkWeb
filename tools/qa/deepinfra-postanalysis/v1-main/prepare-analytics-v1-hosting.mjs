// Preparation only: authenticated GETs of public Hosting inventory/config,
// public CDN GETs and local writes. No Firebase mutations or deploy command.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, posix } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const project = 'vibelink3-888ba';
const publicOrigin = `https://${project}.web.app`;
const prefix = 'analytics/v1-release/';
const entry = 'analytics/analytics.script.js';
const baseId = 'c8df7ea70c0f2186';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hostingHash = bytes => sha(gzipSync(bytes, { level: 9 }));
const json = value => JSON.stringify(value, null, 2) + '\n';
const releaseDir = join(root, 'output/private-evaluation/2026-11-30-analytics-v1-production-pilot');

const cli = createRequire(join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({ project, projectRoot: root, ...cli('./auth.js').getProjectDefaultAccount(root) });
const headers = { Authorization: `Bearer ${await cli('./apiv2.js').getAccessToken()}` };
const api = 'https://firebasehosting.googleapis.com/v1beta1';
const get = async url => {
  const r = await fetch(url, { headers });
  assert(r.ok, `Hosting read HTTP ${r.status} ${new URL(url).pathname}`);
  return r.json();
};
const live = async () => (await get(`${api}/sites/${project}/releases?pageSize=1`)).releases[0];
const original = await live();
const base = `sites/${project}/versions/${baseId}`;
assert.equal(original.version.name, base, 'Hosting changed: rebase the candidate before preparation');
const version = await get(`${api}/${base}?fields=name,status,fileCount,config`);
assert.equal(version.status, 'FINALIZED');
const baseFiles = new Map();
let next = '';
do {
  const p = await get(`${api}/${base}/files?pageSize=500${next ? '&pageToken=' + encodeURIComponent(next) : ''}`);
  for (const { path, hash } of p.files) baseFiles.set(path.replace(/^\//, ''), hash);
  next = p.nextPageToken;
} while (next);
assert.equal(baseFiles.size, Number(version.fileCount));

const newFiles = new Map(), originalFiles = new Map();
async function readLive(path) {
  if (originalFiles.has(path)) return originalFiles.get(path);
  const hash = baseFiles.get(path);
  assert(hash, `Missing file in Hosting baseline: ${path}`);
  const r = await fetch(`${publicOrigin}/${path}?analytics-v1-baseline=${baseId}`, { cache: 'no-store' });
  assert(r.ok, `Public asset read HTTP ${r.status} ${path}`);
  const bytes = Buffer.from(await r.arrayBuffer());
  assert.equal(hostingHash(bytes), hash, `Live bytes differ from baseline ${path}`);
  originalFiles.set(path, bytes);
  return bytes;
}

const local = path => readFile(join(root, 'frontend', path), 'utf8');
const put = (path, bytes) => newFiles.set(path, Buffer.from(bytes));
const one = (body, from, to) => {
  assert.equal(body.split(from).length, 2, `Expected one anchor: ${from.slice(0, 100)}`);
  return body.replace(from, () => to);
};
const hook = `const v1Release = createAnalyticsReleaseHook({ auth, beforeAuthStateChanged, onAuthStateChanged,\n` +
  `  makeCallable: () => httpsCallable(getFunctions(getApp(), 'us-central1'), 'getConversationReciprocityPageV1', { timeout: 12000 }),\n` +
  `  initLegacy: initAnalytics, disposeLegacy: disposeAnalytics,\n` +
  `});\nwindow.initCharts = v1Release.init;\nwindow.disposeConversationAnalytics = v1Release.dispose;`;
const legacy = (await readLive(entry)).toString('utf8');
const eol = legacy.includes('\r\n') ? '\r\n' : '\n';
put(entry, `import { createAnalyticsReleaseHook } from './v1-release/gate.mjs';${eol}` +
  one(legacy, ['window.initCharts = initAnalytics;', 'window.disposeConversationAnalytics = disposeAnalytics;'].join(eol),
    hook.replaceAll('\n', eol)));

const client = (await readLive('app/app.script.js')).toString('utf8');
assert.match(client, /analytics: 'initCharts'/);
const shell = (await readLive('analytics/analytics.html')).toString('utf8');
for (const id of ['conversation-analytics', 'analytics-subtitle', 'analytics-neural-scene', 'analytics-center-labels',
  'analytics-center-title', 'analytics-center-status', 'analytics-center-description', 'analytics-center-note',
  'analytics-zoom-in', 'analytics-zoom-out', 'analytics-reset', 'analytics-motion', 'analytics-next'])
  assert(shell.includes(`id="${id}"`), `Missing live Analytics mount point: ${id}`);
assert(shell.includes('analytics-header'));
const firebase = (await readLive('login/firebase-config.js')).toString('utf8');
assert(firebase.includes(project) && firebase.includes('initializeAppCheck(') && firebase.includes('/10.11.1/'));

// Allowlist; these files are the same indicator and renderer implementations.
// The existing public Three.js and poster bytes are reused, not duplicated.
const vendor = 'analytics/neural/vendor/dependencies.js';
const poster = 'analytics/neural/poster.svg';
for (const path of [vendor, poster]) {
  assert.equal(hostingHash(await readFile(join(root, 'frontend', path))), baseFiles.get(path), `Shared asset drift: ${path}`);
}
const copies = ['analytics/analytics.model.mjs', 'analytics/analytics.factual.mjs',
  ...['animation', 'config', 'generate', 'geometry', 'index', 'materials', 'quality', 'renderer', 'viewport'].map(f => `analytics/neural/${f}.js`),
  ...['dialogue-observations', 'revealed-game-events', 'structural-observations'].map(f => `analysis/${f}.mjs`),
  ...['calculator', 'demonstrated-observations-v1', 'presentation', 'semantic-observations',
    'structural-window', 'synapse', 'window'].map(f => `analysis/indicators/${f}.mjs`)];
for (const path of copies) {
  let body = await local(path);
  if (path.startsWith('analytics/neural/')) body = body.replaceAll(`'./vendor/dependencies.js'`, `'/${vendor}'`)
    .replaceAll(`'./poster.svg'`, `'/${poster}'`);
  put(prefix + path, body);
}

// Reuse the already tested audience and lease state machines, omitting QA and
// replay entry points. Selection, arithmetic and renderer files remain intact.
const mode = await local('analytics/analytics.v1.mjs');
const flag = /^export const ANALYTICS_V1_RELEASE_ENABLED = false;$/m.exec(mode);
const audienceStart = mode.indexOf('export function createReciprocityAudience(');
assert(flag && audienceStart >= 0);
put(prefix + 'analytics/analytics.v1.mjs', flag[0].replace('false', 'true') + '\n\n' + mode.slice(audienceStart));

const source = await local('analytics/analytics.account-window.mjs');
const sessionStart = source.indexOf('export function createAccountAnalysisSession(');
const sessionBody = source.indexOf('  let owner = null,', sessionStart);
assert(sessionStart !== -1 && sessionBody > sessionStart);
const session = source.slice(sessionBody).replace(/\r\n/g, '\n');
put(prefix + 'session.mjs', `export function createAccountAnalysisSession({ getCurrentOwner, fetchPage, onChange,\n` +
  `  ownerAllowed, readWindow, checkPilotAccess, timeoutMs = 12000 }) {\n` + one(session,
    `const result = await readOnlineQaWindow({ owner: account, isCurrent, fetchPage, openStore, ownerAllowed, inspectStoredCounts, includeRhythm,\n` +
    `          fetchSemanticRoom,includeDemonstrated,receiptScope,observationTrace:observationTrace&&((roomId,stage,code)=>observationTrace(account,roomId,stage,code)) });`,
    'const result = await readWindow({ owner: account, isCurrent, fetchPage });'));
for (const path of ['gate.mjs', 'release.mjs', 'summary-reader.mjs']) {
  put(prefix + path, await readFile(new URL(`production-analytics-src/${path}`, import.meta.url)));
}
const css = await local('analytics/analytics.style.css');
const begin = css.indexOf('#analytics-view #direct-analysis-progress');
const end = css.indexOf('@media', begin);
assert(begin >= 0 && end > begin);
const neuralCss = await local('analytics/neural/neural.css');
const indicatorCss = neuralCss.indexOf('.indicator-synapse ');
assert(indicatorCss !== -1);
put(prefix + 'release.css', css.slice(begin, end).replaceAll('#analytics-view ', '#analytics-view [data-analytics-v1-release] ') +
  neuralCss.slice(indicatorCss).replace(/^\.indicator-synapse /gm, '#analytics-view [data-analytics-v1-release] .indicator-synapse '));

const alreadyLive = new Set(), seen = new Set();
const allowedSdk = /^https:\/\/www\.gstatic\.com\/firebasejs\/10\.11\.1\/firebase-[-a-z]+\.js$/;
const external = new Set();
const specifiers = (path, bytes) => {
  if (path === vendor) return []; // Bundled renderer vendor, pinned to both live and local bytes above.
  const body = bytes.toString('utf8');
  if (/\.m?js$/.test(path)) return [...body.matchAll(/(?:^|[;\n])\s*(?:import|export)(?:\s+[^;'\"]*?\bfrom)?\s*['"]([^'"]+)['"]|\b(?:import\s*\(|new URL\(\s*)['"]([^'"]+)['"]/gm)].map(m => m[1] ?? m[2]);
  if (path.endsWith('.css')) return [...body.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)].map(m => m[1]);
  return [];
};
async function resolveTree(path, phase) {
  const key = `${phase}:${path}`;
  if (seen.has(key)) return;
  seen.add(key);
  const bytes = (phase === 'overlay' && newFiles.get(path)) || await readLive(path);
  if (phase === 'overlay' && !newFiles.has(path)) alreadyLive.add(path);
  for (const ref of specifiers(path, bytes)) {
    if (allowedSdk.test(ref)) { external.add(ref); continue; }
    assert(ref.startsWith('.') || ref.startsWith('/'), `Unexpected import ${path}: ${ref}`);
    const refPath = ref.split('?')[0];
    const asset = refPath.startsWith('/') ? refPath.slice(1) : posix.normalize(posix.join(posix.dirname(path), refPath));
    assert(!asset.startsWith('../') && !asset.startsWith('/'), `Unexpected path ${asset}`);
    await resolveTree(asset, phase);
  }
}
for (const phase of ['baseline', 'overlay']) {
  await resolveTree(entry, phase);
  await resolveTree('analytics/analytics.style.css', phase);
}
const blocked = /(?:^|[/-])(?:qa|worker|qwen|deepinfra|replay)(?:[./-]|$)|direct-base|postanalysis|structural-cloud/i;
for (const [path, bytes] of newFiles) {
  assert(!blocked.test(path), `Forbidden packaged file: ${path}`);
  assert(!/DIRECT_QA_UIDS|LOCAL_QWEN|deviceObservationsOnlineQa|qwen-worker|DeepInfra|structuralQaOrigin/i.test(bytes.toString('utf8')), `Forbidden release code: ${path}`);
  if (path !== entry) assert(!baseFiles.has(path) && seen.has(`overlay:${path}`), `Unexpected replacement or orphan: ${path}`);
}
assert.equal((await live()).version.name, base, 'Hosting changed during file reads');

const functionDir = join(releaseDir, 'function-only');
const fn = await readFile(join(functionDir, 'manifest.json'));
assert.equal(sha(fn), 'b03bf7c26537c668fd224aa12fd6dc7a6e46ba412c9f11c05672988c2c47924c');
for (const { path, sha256 } of JSON.parse(fn).files)
  assert.equal(sha(await readFile(join(functionDir, path))), sha256, `Function package changed: ${path}`);

const stage = await mkdtemp(join(releaseDir, 'frontend-'));
const save = async (path, content) => {
  const absolute = join(stage, path); await mkdir(dirname(absolute), { recursive: true });
  await writeFile(absolute, content, { flag: 'wx' });
};
const frozenBase = json({ project, version: base, releaseTime: original.releaseTime,
  config: version.config, files: Object.fromEntries([...baseFiles].sort()) });
await save('hosting-base.json', frozenBase);
for (const [path, bytes] of originalFiles) await save('reference/' + path, bytes);
for (const [path, bytes] of newFiles) await save('overlay/' + path, bytes);
const entryDiff = json({ originalSha256: sha(originalFiles.get(entry)), importAdded: './v1-release/gate.mjs',
  removed: ['window.initCharts = initAnalytics;', 'window.disposeConversationAnalytics = disposeAnalytics;'],
  installed: hook, otherLegacyCodeChanged: false });
await save('entry-diff.json', entryDiff);
const manifest = json({ project, deployment: 'closed production Analytics V1 pilot', base, hostingConfigChanged: false,
  hostingBaseSha256: sha(frozenBase), entryDiffSha256: sha(entryDiff),
  backendManifestSha256: sha(fn), backendFunction: 'getConversationReciprocityPageV1',
  flag: { source: 'frontend/analytics/analytics.v1.mjs', sourceValue: false, overlayValue: true },
  existingPathsReused: [...alreadyLive].sort(), externalSdkImports: [...external].sort(),
  additions: [...newFiles.keys()].filter(path => !baseFiles.has(path)).length, modifications: 1, deletions: 0,
  files: [...newFiles].sort(([a], [b]) => a.localeCompare(b)).map(([path, bytes]) => ({ path,
    operation: baseFiles.has(path) ? 'modify' : 'add', oldHostingHash: baseFiles.get(path) ?? null,
    sha256: sha(bytes), hostingHash: hostingHash(bytes), bytes: bytes.length })) });
await save('manifest.json', manifest);
console.log(JSON.stringify({ stage, manifestSha256: sha(manifest), files: newFiles.size, liveUnchanged: baseFiles.size - 1,
  readOnlyProject: project }));
