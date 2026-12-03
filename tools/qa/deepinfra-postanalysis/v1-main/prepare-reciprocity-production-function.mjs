import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

// Local packaging only. This script cannot authenticate, deploy or grant access.
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const project = 'vibelink3-888ba';
const codebase = 'analytics-v1-reciprocity';
const callable = 'getConversationReciprocityPageV1';
const wrapper = 'conversation.reciprocity-pilot.functions.js';
const stage = join(root, 'output/private-evaluation/2026-11-30-analytics-v1-production-pilot/function-only');
const allowed = new Set([wrapper, 'conversation.reciprocity-pilot.js', 'conversation.logic.js',
  'conversation.pilot.js', 'conversation.service.js', 'conversation.analysis.js',
  'conversation.pulse.js', 'conversation.guess.js', 'conversation.rewards.js',
  'daily-riddle.logic.js', 'conversation.e2ee.authorization.js']);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => JSON.stringify(value, null, 2) + '\n';
const files = new Map();

async function collect(name) {
  assert(allowed.has(name), `unexpected dependency: ${name}`);
  const key = `cloud/${name}`;
  if (files.has(key)) return;
  const bytes = await readFile(join(root, 'functions', name));
  files.set(key, bytes);
  for (const [, dep] of bytes.toString('utf8').matchAll(/require\(['"]\.\/([a-z0-9.-]+)['"]\)/g))
    await collect(dep.endsWith('.js') ? dep : `${dep}.js`);
}

await collect(wrapper);
assert.equal(files.size, allowed.size);
const handler = files.get(`cloud/${wrapper}`).toString('utf8');
assert.match(handler, /enforceAppCheck:\s*true/);
assert.match(handler, /region:\s*'us-central1'/);
assert.match(handler, /timeoutSeconds:\s*15/);
assert.match(handler, /maxInstances:\s*2/);
assert.doesNotMatch(handler, /secrets\s*:/);

const lock = JSON.parse(await readFile(join(root, 'functions/package-lock.json'), 'utf8'));
const dependencies = Object.fromEntries(['firebase-admin', 'firebase-functions']
  .map(name => [name, lock.packages[`node_modules/${name}`].version]));
const pkg = { name: 'vibelink-analytics-v1-reciprocity', version: '1.0.0', private: true,
  main: 'index.js', engines: { node: '22' }, dependencies, overrides: { '@grpc/grpc-js': '1.14.6' } };
files.set('cloud/package.json', json(pkg));
files.set('cloud/index.js', `'use strict';
const assert = require('node:assert/strict');
const target = ${JSON.stringify(project)};
for (const name of ['GCLOUD_PROJECT', 'GOOGLE_CLOUD_PROJECT']) {
  if (process.env[name]) assert.equal(process.env[name], target, 'unexpected deployment project');
}
if (process.env.FIREBASE_CONFIG?.startsWith('{')) {
  assert.equal(JSON.parse(process.env.FIREBASE_CONFIG).projectId, target, 'unexpected Firebase project');
}
require('firebase-admin/app').initializeApp();
exports.${callable} = require('./${wrapper}').${callable};
assert(exports.${callable}?.__endpoint?.callableTrigger);
`);
files.set('firebase.json', json({ functions: [{ source: 'cloud', codebase, runtime: 'nodejs22',
  ignore: ['node_modules', 'firebase-debug.log', 'firebase-debug.*.log'] }] }));
files.set('.firebaserc', json({ projects: { default: project } }));

await mkdir(join(stage, '..'), { recursive: true });
await mkdir(stage); // Refuse to reuse or overwrite an earlier review package.
await mkdir(join(stage, 'cloud'));
for (const [path, bytes] of files) await writeFile(join(stage, path), bytes, { flag: 'wx' });
// Seed the offline resolver with the app's pinned versions. npm rewrites the
// root package and drops packages not needed by this isolated deployment.
await writeFile(join(stage, 'cloud/package-lock.json'), json(lock), { flag: 'wx' });
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const resolved = spawnSync(npm, ['install', '--package-lock-only', '--offline', '--ignore-scripts',
  '--omit=dev', '--no-audit', '--no-fund'], { cwd: join(stage, 'cloud'), stdio: 'inherit',
  shell: process.platform === 'win32' });
assert.equal(resolved.status, 0, 'standalone offline lock resolution failed');
const lockBytes = await readFile(join(stage, 'cloud/package-lock.json'));
const isolatedLock = JSON.parse(lockBytes);
assert.deepEqual(isolatedLock.packages[''].dependencies, dependencies);
assert(!Object.values(isolatedLock.packages).some(item => item.link || /^file:|^\.\./.test(item.resolved || '')));
files.set('cloud/package-lock.json', lockBytes);
const manifest = json({
  scope: 'function-only; not a release or grant approval', project, codebase, exports: [callable],
  region: 'us-central1', node: 22, timeoutSeconds: 15, maxInstances: 2,
  firebaseAuth: 'required; email verified; not anonymous', enforceAppCheck: true,
  deployHosting: false, deployRules: false, grants: false, inferenceCalls: 0,
  files: [...files].sort(([a], [b]) => a.localeCompare(b)).map(([path, bytes]) => ({ path, sha256: sha(bytes) })),
});
await writeFile(join(stage, 'manifest.json'), manifest, { flag: 'wx' });
console.log(JSON.stringify({ stage, manifestSha256: sha(manifest), files: files.size }));
