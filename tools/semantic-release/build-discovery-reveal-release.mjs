// Offline approval-stage builder. Never publishes or modifies Firebase.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHomeAssets } from '../release/production-home-src/assemble.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const [action, stageArg, previousArg] = process.argv.slice(2);
assert(stageArg && (action === '--build' ? previousArg && process.argv.length === 5
  : ['--seal', '--verify'].includes(action) && process.argv.length === 4), 'expected --build <stage> <approved previous package>, --seal <stage> or --verify <stage>');
const stage = resolve(stageArg);
assert(/^(vibelink-reveal-release-[a-f0-9]{32}|conversation-reveal-[a-f0-9]{16})$/u.test(basename(stage)), 'unexpected Reveal stage');
const project = 'vibelink3-888ba', name = 'conversationActivityV1', region = 'us-central1';
const previousSha = '28eabd36bdf22803de88f99844b8abe3c9b3b803205d5d7d2cee5f21c5f9d956';
const sourceReference = '99daa81f980b4a1868e1ffc49e76d9bcf2706c4d';
const homePaths = ['home/encrypted-v1/chat.css', 'home/encrypted-v1/controller.mjs', 'home/encrypted-v1/shell.html'];
const discoverPaths = ['discovery/discovery.html', 'discovery/discovery.script.js'];
const changedPaths = [...discoverPaths, ...homePaths];
const updatedFunctions = ['conversation.activities.functions.js', 'conversation.activities.js', 'conversation.discovery-reveal.js', 'conversation.logic.js'];
const unchangedFunctions = ['conversation.e2ee.authorization.js', 'conversation.product.js', 'conversation.pulse.js', 'index.js', 'package.json'];
const functionPaths = [...updatedFunctions, ...unchangedFunctions, 'package-lock.json'].sort();
const payload = ['analytics-overlay.json', 'firebase.functions.json', 'home-overlay.json',
  ...functionPaths.map(p => 'functions/'+p), ...changedPaths.map(p => 'overlay/'+p)].sort();
const evidence = ['hosting-base.json', 'verification/production-readonly.json', 'verification/previous-approval.json', 'verification/reveal-local-result.json'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const read = p => readFile(join(stage, p));
const readJson = async p => JSON.parse(await read(p));
const live = p => read('live/'+p);
const norm = bytes => bytes.toString().replace(/\r\n/gu, '\n');
const log = record => console.log(JSON.stringify(record));
const put = async (path, bytes) => {
  const file = join(stage, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, bytes, { flag: 'wx' });
};
const save = (path, doc) => put(path, JSON.stringify(doc, null, 2)+'\n');
const info = async path => {
  const bytes = await read(path);
  return { path, sha256: sha(bytes), bytes: bytes.length };
};
async function baseInfo() {
  const base = await readJson('hosting-base.json');
  const match = base.version?.match(/^sites\/vibelink3-888ba\/versions\/([a-f0-9]{16})$/u);
  assert(base.project === project && base.status === 'FINALIZED' && match);
  assert.equal(base.fileCount, Object.keys(base.files).length);
  assert(base.release?.startsWith(`sites/${project}/releases/`));
  return { ...base, versionId: match[1] };
}
const config = () => ({ functions: [{ source: 'functions', codebase: 'default', runtime: 'nodejs22',
  ignore: ['node_modules', '.git', 'firebase-debug.log', 'firebase-debug.*.log', '*.local'] }] });

async function build() {
  const base = await baseInfo(), prev = resolve(previousArg);
  const previousBytes = await readFile(join(prev, 'release-manifest.json'));
  assert.equal(sha(previousBytes), previousSha, 'previous approval mismatch');
  const previous = JSON.parse(previousBytes);
  const receipt = JSON.parse(await readFile(join(prev, 'published-2026-12-10', 'hosting-live-verification.json')));
  const previousFunction = JSON.parse(await readFile(join(prev, 'published-2026-12-10', 'function-active-receipt.json')));
  const observed = await readJson('verification/production-readonly.json');
  assert.equal(receipt.project, project); assert.equal(receipt.version, base.version, 'live Hosting moved since the approved release');
  assert.equal(receipt.cdnVerified, homePaths.length);
  assert.equal(observed.version, base.version); assert.equal(observed.project, project);
  assert.equal(observed.function.revision, previousFunction.revision, 'live function revision changed');
  assert.equal(observed.function.updateTime, previousFunction.updateTime, 'live function update time changed');
  assert.equal(observed.function.state, 'ACTIVE'); assert.equal(observed.function.sameServiceAccountAsEncryptedRoomStart, true);
  assert.equal(observed.ttl.state, 'ACTIVE'); assert.equal(observed.cloudWrites, 0);
  const oldHashes = new Map(previous.payload.map(file => [file.path, file.sha256]));
  for (const path of homePaths) {
    const bytes = await live(path);
    assert.equal(sha(bytes), oldHashes.get('overlay/'+path), 'live Home drift: '+path);
    assert(receipt.files.some(entry => entry.path === path && entry.sha256 === sha(bytes)));
  }
  const np = await live('home/home.script.js'), shell = await live('home/home.html');
  const inputJs = np.toString().replace('./encrypted-v1/entry.mjs?v=20261204-product-v1','./encrypted-v1/entry.mjs?v=20261204-encrypted-home');
  assert.notEqual(inputJs, np.toString(), 'unexpected Home entry');
  const bundler = await import('../e2ee/node_modules/esbuild/lib/main.js');
  const { assets, audit } = await buildHomeAssets(root, inputJs, shell.toString(), { productRelease: true, bundler });
  assert(audit.callables.includes(name));
  assert(audit.controllerInputs.some(p => p.endsWith('/anonymous-discovery-reveal.mjs')));
  assert(audit.controllerInputs.some(p => p.endsWith('/discovery.model.mjs')));
  for (const path of [...discoverPaths, 'discovery/discovery.model.mjs', 'discovery/discovery.session.mjs']) {
    const sourcePath = 'frontend/'+path, old = await live(path);
    const oldGit = execFileSync('git', ['show', `${sourceReference}:${sourcePath}`], { cwd: root, encoding: 'utf8' });
    assert.equal(norm(old), norm(oldGit), 'Discovery live base does not match Git: '+path);
    const current = await readFile(join(root, sourcePath));
    if (discoverPaths.includes(path)) assets.set(path, current);
    else assert.equal(norm(current), norm(old), 'unexpected Discovery dependency change: '+path);
  }
  const changes = [];
  for (const [path, data] of assets) {
    assert(base.files[path], 'unknown Hosting path: '+path);
    const old = await live(path);
    if (data.equals(old)) continue;
    assert(changedPaths.includes(path), 'unexpected Hosting change: '+path);
    changes.push({ path, sha256: sha(data), bytes: data.length, liveSha256: sha(old), baseHostingHash: base.files[path] });
  }
  changes.sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  assert.deepEqual(changes.map(f => f.path), changedPaths);
  for (const entry of changes) await put('overlay/'+entry.path, assets.get(entry.path));
  await save('home-overlay.json', { versionId: base.versionId, files: changes });
  await save('analytics-overlay.json', { files: [] });
  const oldConfig = await readFile(join(prev, 'firebase.functions.json'));
  assert.equal(sha(oldConfig), oldHashes.get('firebase.functions.json'));
  assert.deepEqual(JSON.parse(oldConfig), config());
  await put('firebase.functions.json', oldConfig);
  for (const path of unchangedFunctions) {
    const bytes = await readFile(join(prev, 'functions', path));
    assert.equal(sha(bytes), oldHashes.get('functions/'+path), 'unapproved function dependency: '+path);
    await put('functions/'+path, bytes);
  }
  const oldLock = await readFile(join(prev, 'functions', 'package-lock.json'));
  assert.equal(sha(oldLock), oldHashes.get('functions/package-lock.json'));
  const lock = JSON.parse(oldLock), removed = [];
  // The earlier npm lock retained an extraneous snapshot of its parent project.
  // Remove only that unused metadata; do not resolve or upgrade dependencies.
  for (const [path, entry] of Object.entries(lock.packages)) {
    assert(!entry.link && !String(entry.resolved ?? '').startsWith('file:'), 'linked dependency: '+path);
    if (path === '' || path.startsWith('node_modules/')) continue;
    assert(path === '..' && entry.extraneous === true, 'unexpected external lock record: '+path);
    delete lock.packages[path]; removed.push(path);
  }
  await save('functions/package-lock.json', lock);
  for (const path of updatedFunctions) await put('functions/'+path, await readFile(join(root, 'functions', path)));
  await save('verification/previous-approval.json', {
    manifestSha256: previousSha, hostingVersion: receipt.version, hostingRelease: receipt.release,
    functionRevision: previousFunction.revision, functionUpdateTime: previousFunction.updateTime,
    pinnedUnchangedFunctions: unchangedFunctions.map(p => ({ file: p, sha256: oldHashes.get('functions/'+p) })),
    lock: { previousSha256: sha(oldLock), currentSha256: (await info('functions/package-lock.json')).sha256,
      removedExtraneousRecords: removed, dependenciesChanged: false },
  });
  log({ phase: 'built-not-published', base: base.versionId, hosting: changedPaths, function: name });
}

async function structuralChecks() {
  const base = await baseInfo(), home = await readJson('home-overlay.json');
  assert.equal(home.versionId, base.versionId);
  assert.deepEqual(home.files.map(f => f.path), changedPaths);
  assert.deepEqual(await readJson('analytics-overlay.json'), { files: [] });
  assert.deepEqual(await readJson('firebase.functions.json'), config());
  assert.deepEqual((await readdir(join(stage,'functions'))).filter(p => p !== 'node_modules').sort(), functionPaths);
  for (const entry of home.files) {
    assert.equal(base.files[entry.path], entry.baseHostingHash);
    assert.equal((await info('overlay/'+entry.path)).sha256, entry.sha256);
    assert.notEqual(entry.sha256, entry.liveSha256);
  }
  const pkg = await readJson('functions/package.json'), lock = await readJson('functions/package-lock.json');
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['firebase-admin','firebase-functions']);
  assert.deepEqual(lock.packages[''].dependencies, pkg.dependencies);
  for (const [path, entry] of Object.entries(lock.packages)) {
    assert((path === '' || path.startsWith('node_modules/')) && !entry.link && !String(entry.resolved ?? '').startsWith('file:'), 'dependency outside package: '+path);
  }
  return { base, home };
}

async function seal() {
  const { base, home } = await structuralChecks();
  const observed = await readJson('verification/production-readonly.json');
  const replay = await readJson('verification/reveal-local-result.json');
  assert.equal(observed.version, base.version); assert.equal(observed.ttl.state, 'ACTIVE');
  assert(replay.chromeAndEdge && replay.nothingAfterOneConsent && replay.profileReadIsolatedBeforeBoth && replay.noBirthDate &&
    replay.noRawValuesStored && replay.withdrawal && replay.staleConsentRejected && replay.profileChangeClosesDisclosure && replay.cleanup);
  assert.equal(replay.cloudCalls, 0); assert.equal(replay.modelCalls, 0);
  const require = createRequire(join(stage,'functions/index.js')), exported = require('./index.js');
  assert.deepEqual(Object.keys(exported), [name]);
  const endpoint = exported[name].__endpoint;
  assert.equal(endpoint.platform, 'gcfv2'); assert.deepEqual(endpoint.region, [region]); assert(endpoint.callableTrigger);
  assert.match((await read('functions/conversation.activities.functions.js')).toString(), /enforceAppCheck: true/u);
  await save('release-manifest.json', {
    id: `conversation-reveal-${base.versionId}`, schemaVersion: 1, project, state: 'prepared-not-published',
    sourceReference, previousApprovalSha256: previousSha,
    hosting: { base: base.version, versionId: base.versionId, release: base.release, fileCount: base.fileCount,
      add: 0, delete: 0, files: home.files, config: 'preserve-live', analytics: 'preserve-live' },
    function: { id: name, codebase: 'default', region, runtime: 'nodejs22', selector: `functions:default:${name}`,
      currentRevision: observed.function.revision, currentUpdateTime: observed.function.updateTime,
      currentState: observed.function.state, retainRuntimeServiceAccount: observed.function.serviceAccount,
      auth: 'verified Firebase Auth, App Check, paired active product room and device',
      operations: ['revealState','revealConsent','revealWithdraw'], legacyGuessFunctions: 'unchanged' },
    firestore: { existingTTL: 'product_activity.expiresAt ACTIVE; leave unchanged', rules: 'unchanged', indexes: 'unchanged', accessChanges: false },
    privacy: {
      threshold: 'The callable computes 10 points per completed A/B round plus 10 per match, capped at 100.',
      scope: 'At 100 each participant explicitly confirms their own selected fields. Disclosure requires both consents to remain valid in the active room.',
      projection: 'Only selected, still-permitted fields from the existing private Discover Me profiles. Birth date is projected to age only.',
      withdrawal: 'A withdrawal, changed profile or ineligible peer blocks subsequent reads; an already seen answer cannot be unseen.',
      storage: 'Only consent metadata in existing game state; no copied profile values, messages or Analytics inputs.',
      transport: 'Reveal facts are returned by the authenticated callable from existing private profile records; encrypted chat transport is not changed.',
    },
    orderAfterApproval: [
      'Recheck the sealed package, live Hosting base/raw hashes, live function revision, and TTL ACTIVE; stop if anything drifted.',
      'Deploy only the standalone conversationActivityV1, with the current runtime service account and unchanged Auth/App Check.',
      'Confirm the new function is ACTIVE. Publish only the five listed files as an overlay over the approved live Hosting version and verify CDN hashes.',
      'Perform at most one two-account live test, with no paid inference.',
    ],
    commandsForApprovedRelease: {
      verify: 'node .\\tools\\semantic-release\\build-discovery-reveal-release.mjs --verify $ReleaseStage',
      hostingReadOnly: `node .\\tools\\semantic-release\\publish-hosting-overlay.mjs $ReleaseStage ${base.versionId}`,
      function: `firebase deploy --config (Join-Path $ReleaseStage 'firebase.functions.json') --only 'functions:default:${name}' --project '${project}' --non-interactive`,
      hostingAfterFunctionActive: `node .\\tools\\semantic-release\\publish-hosting-overlay.mjs $ReleaseStage ${base.versionId} --publish`,
      note: 'Do not run publication commands before approval. Install the packaged, locked dependencies locally in the staged functions directory for Firebase CLI analysis.',
    },
    liveTrial: {
      status: 'not-run', rooms: 1, accounts: 2, abRounds: 5, maxNewModelCalls: 0, retry: false,
      readiness: ['Use two already-eligible verified test accounts, with separate browser profiles; no access changes. Disable AI Analysis on at least one test account before the room opens.',
        'In their own Discover Me settings, P1 enables Music (Jazz) and Hobby (Reading); P2 enables Drink (Tea) and Place (Mountains). Use fictional selections only.'],
      steps: [
        'In one new room, P1 opens A/B Preferences and P2 accepts. For each of five rounds, both select A. Confirm the shared bar reaches 100 only after round five completes. Reaching 100 starts no disclosure.',
        'Both open Reveal. P1 selects only Music and confirms. Leave P2 unconfirmed through a status refresh (at least six seconds with both windows visible): neither sees a fact about the partner.',
        'P2 selects only Drink and confirms. P1 sees Tea; P2 sees Jazz. Neither sees the partner’s other permitted fields.',
        'End the room normally. Do not retry or create another room if a check fails; record only the step, status and visible field labels, not passwords or tokens.',
      ],
    },
    rollback: 'Restore the previous Hosting version d136948fbaf740dd if the new UI fails. For a privacy failure, stop the test and restore the previously approved conversationActivityV1 only; do not broaden access or disable TTL.',
    verification: { localInstall: 'standalone Node 22 npm ci --omit=dev', callable: 'single v2 callable loaded',
      liveChecks: 'read-only Hosting inventory, function revision and existing TTL; no live game started',
      evidence: await Promise.all(evidence.map(info)) },
    files: await Promise.all(payload.map(info)),
  });
  log({ phase: 'sealed-not-published', file: 'release-manifest.json', sha256: (await info('release-manifest.json')).sha256 });
}

if (action === '--build') await build();
else if (action === '--seal') await seal();
else {
  const { base, home } = await structuralChecks();
  const manifest = await readJson('release-manifest.json');
  assert.equal(manifest.project, project); assert.equal(manifest.function.id, name);
  assert.equal(manifest.hosting.base, base.version); assert.deepEqual(manifest.hosting.files, home.files);
  assert.deepEqual(manifest.files, await Promise.all(payload.map(info)));
  assert.deepEqual(manifest.verification.evidence, await Promise.all(evidence.map(info)));
  log({ phase: 'verified-not-published', sha256: (await info('release-manifest.json')).sha256 });
}
