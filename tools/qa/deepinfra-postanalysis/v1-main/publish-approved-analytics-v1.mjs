// Only the already approved projection release. Each mutating phase is explicit.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const project = 'vibelink3-888ba', uid = 'gOJVrerFVNQnqiMVJenJXLO6Nhu2';
const cutoff = Date.parse('2026-12-03T20:00:00+02:00');
const base = `sites/${project}/versions/c8df7ea70c0f2186`;
const rolloutId = 'analytics-v1-20261130-ac0de8bb';
const fnName = 'getConversationReciprocityPageV1';
const hostingHash = 'ac0de8bb8105c57c9495ed89c6083eeeea789d4331f3567c8775f74894f13f38';
const functionHash = 'b03bf7c26537c668fd224aa12fd6dc7a6e46ba412c9f11c05672988c2c47924c';
// IDs from the approved clone's first response; resume it, never recreate it.
const cloneOperation = 'projects/349281218255/operations/Ci9zaXRlcy92aWJlbGluazMtODg4YmEvdmVyc2lvbnMvZWM2YjBjZGYzMmYxMjJhNg';
const stagedVersion = `sites/${project}/versions/ec6b0cdf32f122a6`;
const [phase, approval] = process.argv.slice(2);
assert(['hosting', 'resume-hosting', 'resume-uploads', 'activate', 'stop'].includes(phase) && approval === hostingHash);
if (phase !== 'stop') assert(cutoff > Date.now(), 'approved-window-expired');

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const artifacts = join(root, 'output/private-evaluation/2026-11-30-analytics-v1-production-pilot');
const stage = join(artifacts, 'frontend-uIuprA');
const hash = b => createHash('sha256').update(b).digest('hex');
const receipt = (name, value) => writeFile(join(artifacts, name), JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const info = (tag, data = {}) => console.log(JSON.stringify({ phase: tag, ...data }));
const stable = obj => Array.isArray(obj) ? obj.map(stable) : obj && typeof obj === 'object'
  ? Object.fromEntries(Object.keys(obj).sort().map(key => [key, stable(obj[key])])) : obj;
const same = (a, b, label) => assert.equal(JSON.stringify(stable(a)), JSON.stringify(stable(b)), label);

const cli = createRequire(join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({ project, projectRoot: root, ...cli('./auth.js').getProjectDefaultAccount(root) });
const headers = { Authorization: 'Bearer ' + await cli('./apiv2.js').getAccessToken() };
const hosting = 'https://firebasehosting.googleapis.com/v1beta1';
const origin = `https://${project}.web.app`;
const site = `${hosting}/sites/${project}`;
const live = async () => (await api(`${site}/releases?pageSize=1`)).releases[0];
const docRoot = `projects/${project}/databases/(default)/documents`;
const db = 'https://firestore.googleapis.com/v1/' + docRoot;
const controlPath = 'conversation_analytics_rollout/v1_reciprocity';
const grantPath = `conversation_reciprocity_pilots/${uid}`;
const v2Path = `conversation_v2_pilots/${uid}`;
const read = async (url, method = 'GET', body) => {
  const r = await fetch(url, { method, redirect: 'error', signal: AbortSignal.timeout(25000),
    headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await r.json();
  return { status: r.status, ok: r.ok, data };
};
async function api(url, method, body) {
  const { status, ok, data } = await read(url, method, body);
  assert(ok, `${method ?? 'GET'} ${new URL(url).pathname}: ${status} ${data.error?.status ?? ''}`);
  return data;
}
async function closed() {
  const [c, g] = await Promise.all([read(`${db}/${controlPath}`), read(`${db}/${grantPath}`)]);
  assert.equal(c.status, 404, 'pilot-control-exists');
  assert.equal(g.status, 404, 'pilot-grant-exists');
}
async function existingV2() {
  const v = (await api(`${db}/${v2Path}`)).fields;
  assert(v?.uid?.stringValue === uid && v?.schemaVersion?.integerValue === '1' &&
    v?.enabled?.booleanValue === true && Number(v?.expiresAtMs?.integerValue) >= cutoff, 'v2-grant-no-longer-matches');
}

if (phase === 'stop') {
  const c = await api(`${db}/${controlPath}`);
  assert(c.fields?.rolloutId?.stringValue === rolloutId, 'will-not-close-a-different-rollout');
  if (c.fields.enabled?.booleanValue === true) {
    const current = await api(`${db}/${controlPath}?updateMask.fieldPaths=enabled&currentDocument.updateTime=${encodeURIComponent(c.updateTime)}`,
      'PATCH', { fields: { enabled: { booleanValue: false } } });
    assert.equal(current.fields.enabled.booleanValue, false);
  }
  info('closed', { rolloutId });
  process.exit(0);
}

const m = await readFile(join(stage, 'manifest.json'));
assert.equal(hash(m), hostingHash);
const manifest = JSON.parse(m);
const baselineBytes = await readFile(join(stage, 'hosting-base.json'));
assert.equal(hash(baselineBytes), manifest.hostingBaseSha256);
const baseline = JSON.parse(baselineBytes);
assert.equal(baseline.version, base);
assert.equal(manifest.backendManifestSha256, functionHash);
const fnDir = join(artifacts, 'function-only');
const fm = await readFile(join(fnDir, 'manifest.json'));
assert.equal(hash(fm), functionHash);
for (const row of JSON.parse(fm).files) assert.equal(hash(await readFile(join(fnDir, row.path))), row.sha256);
assert.equal(manifest.files.length, 28);
const paths = {}, blobs = new Map();
for (const row of manifest.files) {
  assert(row.path === 'analytics/analytics.script.js' || row.path.startsWith('analytics/v1-release/'));
  const bytes = await readFile(join(stage, 'overlay', row.path));
  assert.equal(hash(bytes), row.sha256);
  const zip = gzipSync(bytes, { level: 9 });
  assert.equal(hash(zip), row.hostingHash);
  assert.equal(baseline.files[row.path] ?? null, row.oldHostingHash);
  paths['/' + row.path] = row.hostingHash;
  blobs.set(row.hostingHash, zip);
}
assert.equal(Object.keys(paths).length, 28);
const expected = { ...baseline.files, ...Object.fromEntries(Object.entries(paths).map(([path, digest]) => [path.slice(1), digest])) };
assert.equal(Object.keys(expected).length, 418);
async function verifyVersion(version, status) {
  const meta = await api(`${hosting}/${version}?fields=status,config,fileCount`);
  assert.equal(meta.status, status);
  same(meta.config, baseline.config, 'hosting-config-differs');
  const actual = {};
  const pending = new Set();
  let token = '';
  do {
    const page = await api(`${hosting}/${version}/files?pageSize=500${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`);
    for (const file of page.files ?? []) {
      actual[file.path.replace(/^\//, '')] = file.hash;
      assert(['ACTIVE', 'EXPECTED'].includes(file.status));
      if (file.status === 'EXPECTED') pending.add(file.hash);
    }
    token = page.nextPageToken;
  } while (token);
  same(actual, expected, 'hosting-inventory-differs');
  return [...pending];
}
async function verifyCdn(version) {
  for (const row of manifest.files) {
    const r = await fetch(`${origin}/${row.path}?analyticsV1Release=${version.split('/').at(-1)}`, {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000),
    });
    assert(r.ok, `cdn-asset-unavailable: ${row.path} (${r.status})`);
    if (row.path.endsWith('.mjs')) assert.match(r.headers.get('content-type') ?? '', /(?:application|text)\/javascript/i);
    assert.equal(hash(Buffer.from(await r.arrayBuffer())), row.sha256, `cdn-bytes-differ: ${row.path}`);
  }
}
const fn = await api(`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/us-central1/functions/${fnName}`);
assert(fn.state === 'ACTIVE' && fn.environment === 'GEN_2' && fn.buildConfig?.entryPoint === fnName, 'callable-not-active');
await Promise.all([closed(), existingV2()]);

if (['hosting', 'resume-hosting', 'resume-uploads'].includes(phase)) {
  assert.equal((await live()).version.name, base, 'hosting-baseline-changed');
  const fnUrl = `https://us-central1-${project}.cloudfunctions.net/${fnName}`;
  const preflight = await fetch(fnUrl, { method: 'OPTIONS', headers: { Origin: origin,
    'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,authorization,x-firebase-appcheck' },
    redirect: 'error', signal: AbortSignal.timeout(15000) });
  assert(preflight.ok && [origin, '*'].includes(preflight.headers.get('access-control-allow-origin')), `callable-preflight-${preflight.status}`);
  const refused = await fetch(fnUrl, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: { mode: 'access' } }), redirect: 'error', signal: AbortSignal.timeout(15000) });
  const negative = await refused.json();
  assert.equal(refused.status, 401, 'unauthenticated-callable-status');
  assert.equal(negative.error?.status, 'UNAUTHENTICATED');
  assert(!Object.hasOwn(negative, 'result'));
  info('callable-verified', { state: fn.state, cors: preflight.status, noAuthNoAppCheck: refused.status });

  let operation = phase !== 'hosting' ? await api(`${hosting}/${cloneOperation}`)
    : await api(`${site}/versions:clone`, 'POST', { sourceVersion: base, finalize: false });
  assert.match(operation.name, /^(?:projects\/349281218255\/)?operations\/[A-Za-z0-9_.-]+$|^sites\/vibelink3-888ba\/.*operations\/[^/]+$/);
  if (phase !== 'hosting') assert.equal(operation.name, cloneOperation);
  for (let i = 0; !operation.done && i < 20; i++) {
    await wait(1500);
    operation = await api(`${hosting}/${operation.name}`);
  }
  assert(operation.done && !operation.error, `clone-incomplete: ${operation.name}, ${operation.error?.code ?? ''}`);
  const version = operation.response?.name;
  assert.match(version, /^sites\/vibelink3-888ba\/versions\/[A-Za-z0-9_-]+$/);
  assert.notEqual(version, base);
  if (phase === 'resume-uploads') assert.equal(version, stagedVersion);
  const draft = await api(`${hosting}/${version}?fields=status,config`);
  assert.equal(draft.status, 'CREATED');
  same(draft.config, baseline.config, 'draft-config-differs');
  info('draft-created', { version });
  const uploads = phase === 'resume-uploads'
    ? { uploadRequiredHashes: await verifyVersion(version, 'CREATED'),
      uploadUrl: `https://upload-firebasehosting.googleapis.com/upload/${version}/files` }
    : await api(`${hosting}/${version}:populateFiles`, 'POST', { files: paths });
  const required = [...(uploads.uploadRequiredHashes ?? [])];
  assert(required.every(digest => blobs.has(digest)), 'unapproved-upload-requested');
  info('pending-approved-uploads', { count: required.length });
  if (required.length) {
    const upload = new URL(uploads.uploadUrl);
    assert.equal(upload.origin, 'https://upload-firebasehosting.googleapis.com');
    assert.equal(upload.pathname, `/upload/${version}/files`);
    assert(!upload.search && !upload.hash);
    let uploadError = null;
    let completed = 0;
    await Promise.all(Array.from({ length: Math.min(3, required.length) }, async () => {
      while (required.length && !uploadError) {
        const digest = required.shift();
        try {
          const r = await fetch(`${upload.href}/${digest}`, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(40000),
            headers: { ...headers, 'Content-Type': 'application/octet-stream' }, body: blobs.get(digest) });
          assert.equal(r.status, 200, 'hosting-gzip-upload-failed');
          await r.arrayBuffer();
          completed++;
        } catch (error) { uploadError ??= error; }
      }
    }));
    info('upload-progress', { completed, remainingUnsent: required.length });
    if (uploadError) throw uploadError;
  }
  assert.deepEqual(await verifyVersion(version, 'CREATED'), [], 'hosting-has-incomplete-uploads');
  await closed();
  assert.equal((await live()).version.name, base, 'other-release-before-finalize');
  const finalized = await api(`${hosting}/${version}?updateMask=status`, 'PATCH', { status: 'FINALIZED' });
  assert.equal(finalized.status, 'FINALIZED');
  same(finalized.config, baseline.config, 'finalized-config-differs');
  assert.deepEqual(await verifyVersion(version, 'FINALIZED'), [], 'hosting-has-incomplete-uploads');
  assert.equal((await live()).version.name, base, 'other-release-before-promotion');
  await closed();
  info('publishing-approved-overlay', { version, selectedFiles: Object.keys(paths).length, completeFiles: 418 });
  const release = await api(`${site}/releases?versionName=${encodeURIComponent(version)}`, 'POST');
  assert.equal(release.version?.name, version);
  assert.equal((await live()).version.name, version);
  info('hosting-is-live-access-closed', { version, release: release.name });
  await verifyCdn(version);
  await closed();
  await receipt('hosting-live-receipt.json', { project, version, release: release.name, base, fn: fn.name, hostingHash, functionHash,
    files: 418, cdnAssetsVerified: 28, pilotOpen: false, cors: preflight.status, noAuthNoAppCheck: refused.status });
  info('hosting-and-cdn-verified', { version, pilotOpen: false });
} else {
  const deployed = JSON.parse(await readFile(join(artifacts, 'hosting-live-receipt.json')));
  assert(deployed.project === project && deployed.hostingHash === hostingHash && deployed.functionHash === functionHash &&
    deployed.fn === fn.name && deployed.pilotOpen === false && deployed.cdnAssetsVerified === 28);
  assert.equal((await live()).version.name, deployed.version, 'hosting-release-changed');
  const rules = await api(`https://firebaserules.googleapis.com/v1/projects/${project}/releases/cloud.firestore`);
  assert(rules.rulesetName.endsWith('/e5205b52-80ad-4316-a332-0d0838734be0'), 'firestore-ruleset-changed');
  await closed(); await existingV2();
  const schema = { integerValue: '1' }, enabled = { booleanValue: true }, rollout = { stringValue: rolloutId };
  const create = (path, fields) => ({ update: { name: `${docRoot}/${path}`, fields }, currentDocument: { exists: false } });
  assert(Date.now() < cutoff, 'approved-window-expired');
  const written = await api(`${db}:commit`, 'POST', { writes: [
    create(grantPath, { schemaVersion: schema, enabled, rolloutId: rollout, uid: { stringValue: uid }, expiresAtMs: { integerValue: String(cutoff) } }),
    create(controlPath, { schemaVersion: schema, enabled, rolloutId: rollout }),
  ] });
  info('firestore-commit', { time: written.commitTime });
  const [control, grant] = await Promise.all([api(`${db}/${controlPath}`), api(`${db}/${grantPath}`)]);
  assert(control.fields.rolloutId.stringValue === rolloutId && control.fields.enabled.booleanValue === true &&
    grant.fields.rolloutId.stringValue === rolloutId && grant.fields.enabled.booleanValue === true &&
    grant.fields.uid.stringValue === uid && Number(grant.fields.expiresAtMs.integerValue) === cutoff);
  await receipt('pilot-activation-receipt.json', { project, version: deployed.version, rolloutId, uid, expiresAt: new Date(cutoff).toISOString(),
    commitTime: written.commitTime, browserVerification: 'pending' });
  info('pilot-active', { rolloutId, expiresAt: new Date(cutoff).toISOString(), browserVerification: 'pending' });
}
