// Deployment packaging repair only. No provider transport, inference or policy writes.
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir, rename, access, constants} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve, join, dirname, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {verify as verifyCheckpoint, OUT as CHECKPOINT_OUT, hash} from '../checkpoint-1/prepare.mjs';
import {operate as checkpointOperation, APPROVAL as CHECKPOINT_APPROVAL} from '../checkpoint-1/ops.mjs';
import {firebaseReadAccess, PROJECT} from '../cloud-readonly.mjs';

export const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
export const OUT = join(ROOT, 'output/private-evaluation/2026-11-17-direct-pilot-deploy-dependencies-1');
export const STAGE = join(CHECKPOINT_OUT, 'deploy/functions');
export const APPROVAL = 'APROB-DEPLOY-DEPENDENCIES-1230';
export const FAILURE_RECEIPT = join(CHECKPOINT_OUT, 'deploy-1794947567869.json');
const endpointUrl = `https://cloudfunctions.googleapis.com/v2/projects/${PROJECT}/locations/us-central1/functions/postanalyseDirectQaPilot`;
const lockPath = join(CHECKPOINT_OUT, 'owner-operation.lock');
const sources = ['ops.mjs', 'prepare.mjs', 'test.mjs', 'Start-Pilot.ps1'];

export function summarizeEndpoint(r) {
  return {
    state: r?.state ?? null, updateTime: r?.updateTime ?? null,
    build: r?.buildConfig?.build ?? null,
    timeoutSeconds: r?.serviceConfig?.timeoutSeconds ?? null,
    maxInstances: r?.serviceConfig?.maxInstanceCount ?? null,
  };
}

export function assertLocalFailure({log, receipt, lock, checkpointSha256}) {
  assert.equal(receipt.action, 'deploy');
  assert.equal(receipt.manifestSha256, checkpointSha256);
  assert.equal(receipt.mutationOutcome, 'deployment-outcome-unknown');
  assert.equal(receipt.automaticRetry, false);
  assert.equal(receipt.noProviderCall, true);
  assert.deepEqual(Object.keys(lock).sort(), ['action', 'at', 'room']);
  assert.equal(lock.action, 'deploy');
  assert.equal(lock.room, null);
  assert(Number.isFinite(Date.parse(lock.at)) && Date.parse(lock.at) < Date.parse(receipt.at));
  assert.match(log, /Error: Cannot find module 'firebase-functions'/);
  assert.match(log, /Delegate\.findFunctionsBinary/);
  assert.doesNotMatch(log, /Bearer\s+[A-Za-z0-9._~-]{15,}|["'](?:access_token|refresh_token|id_token|client_secret)["']\s*:\s*["'][^"']+|AIza[\w-]{20,}/i,
    'credential-like-value-must-not-be-copied-to-report');
  const queries = [...log.matchAll(/>>> \[apiv2\]\[query\] (GET|POST|PATCH|PUT|DELETE) (https:\/\/[^\s?]+)/g)];
  assert(queries.length > 0, 'firebase-query-trace-required');
  for (const [, method, url] of queries) {
    assert(method === 'GET' || method === 'POST' && url.endsWith(':testIamPermissions'),
      'deployment-log-has-mutation-or-unrecognized-post');
  }
  assert.doesNotMatch(log, /generateUploadUrl|uploading functions|functions source uploaded|\[query\] PATCH/);
  return true;
}

export function assertRecovery({manifest, checkpointSha256, log, receipt, lock, current, lockSha256}) {
  assert.equal(manifest.checkpointManifestSha256, checkpointSha256);
  assert.equal(hash(log), manifest.failure.logSha256);
  assert.equal(hash(JSON.stringify(receipt)), manifest.failure.receiptValueSha256);
  assert.equal(lockSha256, manifest.failure.lockSha256, 'uncertain-lock-has-changed');
  assertLocalFailure({log, receipt, lock, checkpointSha256});
  assert.deepEqual(current, manifest.priorCallable, 'cloud-function-changed-no-redeploy');
  assert.equal(current.state, 'ACTIVE');
  assert.equal(current.timeoutSeconds, 540);
  return true;
}

export async function inspectDependencies() {
  const req = createRequire(join(STAGE, 'package.json'));
  const sdk = req.resolve('firebase-functions');
  assert(sdk.startsWith(join(STAGE, 'node_modules') + sep), 'sdk-must-resolve-from-isolated-package');
  const sdkRoot = join(STAGE, 'node_modules/firebase-functions');
  const pkg = JSON.parse(await readFile(join(sdkRoot, 'package.json'), 'utf8'));
  const binary = join(STAGE, 'node_modules/.bin/firebase-functions' + (process.platform === 'win32' ? '.cmd' : ''));
  await access(binary, constants.F_OK);
  const {loadStack} = req(join(sdkRoot, 'lib/runtime/loader.js'));
  // Loads metadata only: the callable handler is never invoked.
  const stack = await loadStack(STAGE);
  assert.deepEqual(Object.keys(stack.endpoints), ['postanalyseDirectQaPilot']);
  const e = stack.endpoints.postanalyseDirectQaPilot;
  assert.equal(e.platform, 'gcfv2');
  assert.equal(e.timeoutSeconds, 1230);
  assert.equal(e.maxInstances, 1);
  assert(e.callableTrigger);
  const cliRoot = 'C:/Users/MIHAI/AppData/Roaming/npm/node_modules/firebase-tools';
  const {Delegate} = req(join(cliRoot, 'lib/deploy/functions/runtimes/node/index.js'));
  const delegate = new Delegate(PROJECT, dirname(STAGE), STAGE, 'nodejs22');
  assert.equal(delegate.findFunctionsBinary(), join(STAGE, 'node_modules/.bin/firebase-functions'));
  const cliPackage = JSON.parse(await readFile(join(cliRoot, 'package.json'), 'utf8'));
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  // spawnSync cannot execute .cmd directly on Windows; use the bundled npm entry point instead.
  const npmCli = process.platform === 'win32'
    ? join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js') : null;
  const tree = spawnSync(npmCli ? process.execPath : npm,
    [...(npmCli ? [npmCli] : []), 'ls', '--omit=dev', '--all', '--json'],
    {cwd: STAGE, encoding: 'utf8', windowsHide: true, timeout: 30000});
  assert.equal(tree.status, 0, 'installed-production-dependency-tree-invalid');
  JSON.parse(tree.stdout);
  return {node: process.version, sdkVersion: pkg.version, firebaseCliVersion: cliPackage.version,
    resolvedFromStage: true, sdkBinaryPresent: true, productionDependencyTreeValid: true,
    exports: Object.keys(stack.endpoints), platform: e.platform, timeoutSeconds: e.timeoutSeconds,
    maxInstances: e.maxInstances, callableHandlerInvoked: false, providerCalls: 0};
}

export async function verify() {
  const checkpoint = await verifyCheckpoint();
  const bytes = await readFile(join(OUT, 'manifest.json'));
  assert.equal(hash(bytes), (await readFile(join(OUT, 'manifest.sha256'), 'utf8')).trim());
  const manifest = JSON.parse(bytes);
  assert.equal(manifest.checkpointManifestSha256, checkpoint.manifestSha256);
  for (const p of [...manifest.sources, ...manifest.evidence]) {
    assert.equal(hash(await readFile(p.path)), p.sha256, 'deployment-repair-pin-changed:' + p.path);
  }
  const deps = await inspectDependencies();
  assert.deepEqual(deps, manifest.dependencies, 'deployment-dependencies-changed');
  return {manifest, manifestSha256: hash(bytes), checkpoint};
}

async function readEndpoint() {
  const token = await firebaseReadAccess();
  const r = await fetch(endpointUrl, {headers: {Authorization: 'Bearer ' + token},
    signal: AbortSignal.timeout(30000), redirect: 'error'});
  assert(r.ok, 'cloud-function-read-http-' + r.status);
  return summarizeEndpoint(await r.json());
}

export async function operate(action, {approval, readCloud = readEndpoint, deploy = checkpointOperation} = {}) {
  assert(['verify', 'deploy'].includes(action), 'deployment-repair-action-not-supported');
  if (action === 'deploy') assert.equal(approval, APPROVAL, 'fresh-owner-deploy-approval-required');
  const v = await verify();
  if (action === 'verify') return {verified: true, manifestSha256: v.manifestSha256,
    checkpointManifestSha256: v.checkpoint.manifestSha256, dependencies: v.manifest.dependencies,
    providerCalls: 0, deploys: 0};
  // No clearing unknown state merely because the caller asks to deploy.
  const [log, receiptBytes, lockBytes] = await Promise.all([
    readFile(v.manifest.failure.logPath, 'utf8'), readFile(FAILURE_RECEIPT), readFile(lockPath),
  ]);
  const current = await readCloud();
  assertRecovery({manifest: v.manifest, checkpointSha256: v.checkpoint.manifestSha256,
    log, receipt: JSON.parse(receiptBytes), lock: JSON.parse(lockBytes), current, lockSha256: hash(lockBytes)});
  try {await access(join(CHECKPOINT_OUT, 'deployment-receipt.json')); throw Error('deployment-already-recorded');}
  catch (e) {if (e.code !== 'ENOENT') throw e;}
  const reconciliation = {at: new Date().toISOString(), repairManifestSha256: v.manifestSha256,
    priorCheckpointManifestSha256: v.checkpoint.manifestSha256, current,
    reason: 'Missing local SDK before source upload; query trace read-only; exact cloud build/update unchanged.',
    lockSha256: hash(lockBytes), providerCalls: 0, automaticRetry: false};
  await writeFile(join(OUT, 'reconciliation.json'), JSON.stringify(reconciliation, null, 2) + '\n', {flag: 'wx'});
  // Preserve, never delete, the lock of this specifically reconciled failure.
  const archivedLock = join(OUT, 'reconciled-owner-operation.lock');
  try {await access(archivedLock); throw Error('reconciled-lock-already-exists');}
  catch (e) {if (e.code !== 'ENOENT') throw e;}
  await rename(lockPath, archivedLock);
  return deploy('deploy', {approval: CHECKPOINT_APPROVAL.deploy});
}

export async function prepare() {
  const checkpoint = await verifyCheckpoint();
  await mkdir(OUT, {recursive: true});
  const originalLog = join(CHECKPOINT_OUT, 'deploy/firebase-debug.log');
  const [log, receiptBytes, lockBytes] = await Promise.all([
    readFile(originalLog, 'utf8'), readFile(FAILURE_RECEIPT), readFile(lockPath),
  ]);
  const receipt = JSON.parse(receiptBytes), lock = JSON.parse(lockBytes);
  assertLocalFailure({log, receipt, lock, checkpointSha256: checkpoint.manifestSha256});
  const dependencies = await inspectDependencies();
  const run = spawnSync(process.execPath, ['--test', fileURLToPath(new URL('./test.mjs', import.meta.url)),
    fileURLToPath(new URL('../checkpoint-1/ops.test.mjs', import.meta.url))],
    {cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 60000});
  assert.equal(run.status, 0, 'offline-deployment-repair-tests-failed');
  const logPath = join(OUT, 'original-failed-deploy.log');
  await writeFile(logPath, log, {flag: 'wx'});
  const tap = join(OUT, 'offline-tests.tap');
  await writeFile(tap, run.stdout + run.stderr, {flag: 'wx'});
  const pins = async paths => Promise.all(paths.map(async path => ({path, sha256: hash(await readFile(path))})));
  const sourcePins = await pins(sources.map(n => fileURLToPath(new URL('./' + n, import.meta.url))));
  const evidence = await pins([logPath, tap, FAILURE_RECEIPT]);
  const manifest = {version: 'direct-pilot-deploy-dependencies-1', at: new Date().toISOString(),
    checkpointManifestSha256: checkpoint.manifestSha256, priorCallable: checkpoint.manifest.priorCallable,
    failure: {logPath, logSha256: hash(log), receiptValueSha256: hash(JSON.stringify(receipt)),
      lockSha256: hash(lockBytes)}, sources: sourcePins, evidence, dependencies,
    correction: 'npm ci --ignore-scripts --omit=dev --no-audit --no-fund in the original isolated deploy/functions only.',
    codeChanged: false, packageAndLockUnchanged: true, semanticConfigurationChanged: false,
    originalManifestUnchanged: true, tests: Number(run.stdout.match(/# tests (\d+)/)?.[1]),
    authorization: {deploys: 0, cloudMutations: 0, providerCalls: 0, freshOwnerApprovalRequired: true},
    scope: {project: PROJECT, only: 'functions:postanalyseDirectQaPilot', hosting: false, rules: false,
      secretChanges: false, grantChanges: false, budgetChanges: false, trialStart: false},
    noRetry: 'One owner-approved deployment after a fresh read-only reconciliation. Unknown outcomes retain the original safeguards.'};
  const bytes = JSON.stringify(manifest, null, 2) + '\n';
  await writeFile(join(OUT, 'manifest.json'), bytes, {flag: 'wx'});
  await writeFile(join(OUT, 'manifest.sha256'), hash(bytes) + '\n', {flag: 'wx'});
  return {manifestSha256: hash(bytes), tests: manifest.tests, dependencies, providerCalls: 0, deploys: 0};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const action = process.argv[2] || 'verify';
    const approval = process.argv.includes('--approval') ? process.argv[process.argv.indexOf('--approval') + 1] : null;
    console.log(JSON.stringify(action === 'prepare' ? await prepare() : await operate(action, {approval})));
  } catch (e) {
    console.error(/^[a-z0-9 _.:/\\-]+$/i.test(e.message) ? e.message : 'deployment-repair-stopped-no-secret-logged');
    process.exitCode = 1;
  }
}
