// Local-only structural writer assembly. This is a component package, not a
// Hosting deploy or permission change. The live Home gate is a separate step.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../../../tools/e2ee/node_modules/esbuild/lib/main.js';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const stageRoot = join(root, 'output/private-evaluation/2026-11-30-analytics-v1-production-pilot');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const files = new Map();
const vendor = 'vendor/open-e2ee-10.1.0';
const sdkPath = `${vendor}/conversation-e2ee.mjs`;
const mount = `../../crypto/local-conversation-store.mjs`;
const releaseMount = `../../crypto/structural-conversation-store.mjs`;
const sdk = await readFile(join(root, 'frontend', sdkPath), 'utf8');
assert.equal(sdk.split(mount).length, 2, 'existing SDK entry binding changed');
const toolDeps = join(root, 'tools/e2ee/node_modules');
const sdkPackage = JSON.parse(await readFile(join(toolDeps, '@open-e2ee/signal-protocol-sdk/package.json')));
assert.equal(sdkPackage.version, '10.1.0');
const built = await build({ bundle: true, platform: 'browser', format: 'esm', target: 'es2022', minify: true,
  legalComments: 'none', sourcemap: false, metafile: true, write: false, nodePaths: [toolDeps],
  entryPoints: [join(root, 'frontend/crypto/conversation-e2ee.entry.mjs')],
  outfile: 'conversation-e2ee.mjs', plugins: [{ name: 'factual-vault-only', setup(builder) {
    builder.onResolve({ filter: /^\.\/local-conversation-store\.mjs$/ }, () => ({ path: releaseMount, external: true }));
  } }] });
assert.equal(built.outputFiles.length, 1);
assert(!Object.keys(built.metafile.inputs).some(path => /node_modules[/\\](?:better-sqlite3|expo|react-native)[/\\]/u.test(path)));
files.set(sdkPath, Buffer.from(built.outputFiles[0].contents));
for (const path of [
  'crypto/structural-conversation-store.mjs', 'crypto/local-conversation-facts-store.mjs',
  'crypto/finalize-structural-conversation.mjs', 'crypto/structural-encrypted-conversation.mjs',
  'crypto/encrypted-conversation-session.mjs', 'crypto/e2ee-timed-text.mjs', 'crypto/conversation-e2ee-relay.mjs',
  'analysis/e2ee-factual-summary.mjs',
  'analysis/dialogue-observations.mjs', 'analysis/structural-observations.mjs', 'analysis/revealed-game-events.mjs',
  ...['sqlite-worker.mjs', 'sqlite3.wasm', 'LICENSE', 'LICENSE-APACHE', 'LICENSE-MIT', 'NOTICE', 'THIRD_PARTY_NOTICES.md'].map(path => `${vendor}/${path}`),
]) files.set(path, await readFile(join(root, 'frontend', path)));

// Keep the bundle's E2EE/OPFS worker and WASM; no model assets or model worker.
assert.equal(files.get(sdkPath).toString('utf8').split(releaseMount).length, 2);
for (const [path, bytes] of files) {
  if (!path.endsWith('.mjs')) continue;
  const source = bytes.toString('utf8');
  assert.doesNotMatch(source, /qwen|deepinfra|stable-qa-release|postanalysis|structural-cloud-qa|\/tools\/qa\//iu, path);
  if (path.startsWith(`${vendor}/`)) continue;
  for (const [, ref] of source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) {
    assert(ref.startsWith('.'));
    assert(files.has(posix.normalize(posix.join(posix.dirname(path), ref))), `missing ${path}: ${ref}`);
  }
  assert.doesNotMatch(source, /\bimport\(/);
}

await mkdir(stageRoot, { recursive: true });
const stage = await mkdtemp(join(stageRoot, 'structural-writer-'));
for (const [path, bytes] of files) {
  const target = join(stage, 'overlay', path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes, { flag: 'wx' });
}
const manifest = JSON.stringify({ kind: 'structural-writer-component', eligibleForDeploy: false,
  remaining: ['production Home gate and controller integration', 'isolated online conversation authorization', 'live proof'],
  base: 'sites/vibelink3-888ba/versions/ec6b0cdf32f122a6',
  sdkVersion: sdkPackage.version, sdkOriginalSha256: sha(sdk), sdkChange: { from: mount, to: releaseMount,
    addsCountCheckedFinalization: true },
  policy: { semanticScores: false, modelCalls: 0, persistIntervalSamples: false, cloudWrites: 0 },
  files: [...files].map(([path, bytes]) => ({ path, sha256: sha(bytes), bytes: bytes.length })) }, null, 2) + '\n';
await writeFile(join(stage, 'manifest.json'), manifest, { flag: 'wx' });
console.log(JSON.stringify({ stage, manifestSha256: sha(manifest), files: files.size, cloudWrites: 0 }));
