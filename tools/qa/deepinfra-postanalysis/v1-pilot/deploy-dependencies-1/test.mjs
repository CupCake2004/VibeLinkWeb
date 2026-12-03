import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assertLocalFailure, assertRecovery, summarizeEndpoint, inspectDependencies, operate} from './ops.mjs';
import {hash} from '../checkpoint-1/prepare.mjs';

function fixture() {
  const checkpointSha256 = 'a'.repeat(64);
  const log = "Error: Cannot find module 'firebase-functions'\n at Delegate.findFunctionsBinary\n>>> [apiv2][query] GET https://firebase.googleapis.com/v1beta1/projects/qa/adminSdkConfig\n>>> [apiv2][query] POST https://iam.googleapis.com/serviceAccounts/qa:testIamPermissions\n";
  const lock = {action: 'deploy', room: null, at: '2026-11-17T20:32:34.118Z'};
  const receipt = {action: 'deploy', at: '2026-11-17T20:32:47.869Z',
    manifestSha256: checkpointSha256, mutationOutcome: 'deployment-outcome-unknown',
    automaticRetry: false, noProviderCall: true};
  const current = {state: 'ACTIVE', updateTime: 'unchanged', build: 'same-build', timeoutSeconds: 540, maxInstances: 1};
  const lockSha256 = hash(JSON.stringify(lock));
  const manifest = {checkpointManifestSha256: checkpointSha256, priorCallable: structuredClone(current),
    failure: {logSha256: hash(log), receiptValueSha256: hash(JSON.stringify(receipt)), lockSha256}};
  return {checkpointSha256, log, lock, receipt, current, lockSha256, manifest};
}

test('only this concrete missing-SDK pre-upload failure is eligible for reconciliation', () => {
  assert.equal(assertRecovery(fixture()), true);
});
for (const key of ['PATCH', 'PUT', 'DELETE', 'unknown-POST', 'upload']) {
  test('a mutation or upload in the trace blocks recovery: ' + key, () => {
    const f = fixture();
    f.log += key === 'upload' ? 'generateUploadUrl' :
      `\n>>> [apiv2][query] ${key === 'unknown-POST' ? 'POST' : key} https://cloudfunctions.googleapis.com/v2/projects/qa/functions\n`;
    assert.throws(() => assertLocalFailure(f));
  });
}
for (const key of ['state', 'updateTime', 'build', 'timeoutSeconds', 'maxInstances']) {
  test('a changed cloud ' + key + ' blocks recovery', () => {
    const f = fixture(); f.current[key] = 'changed'; assert.throws(() => assertRecovery(f));
  });
}
test('changed lock, receipt and log are not silently released', () => {
  for (const key of ['lockSha256', 'log', 'receipt']) {
    const f = fixture(); if (key === 'receipt') f.receipt.action = 'activate'; else f[key] += 'changed';
    assert.throws(() => assertRecovery(f));
  }
});
test('wrong action, provider call and absent local failure cause stop', () => {
  for (const change of [f => f.lock.action = 'activate', f => f.receipt.noProviderCall = false,
    f => f.log = 'unrelated error', f => f.lock.at = 'later']) {
    const f = fixture(); change(f); assert.throws(() => assertLocalFailure(f));
  }
});
test('credential-like material in a diagnostic log blocks copying and recovery', () => {
  const f = fixture(); f.log += '\nAuthorization: Bearer ' + 'x'.repeat(25);
  assert.throws(() => assertLocalFailure(f), /credential-like-value/);
});
test('cloud summary includes only deployment metadata, not credentials or runtime secret config', () => {
  const r = summarizeEndpoint({state: 'ACTIVE', updateTime: 'time', buildConfig: {build: 'build'},
    serviceConfig: {timeoutSeconds: 540, maxInstanceCount: 1, secretEnvironmentVariables: ['never-copy']}});
  assert.deepEqual(r, {state: 'ACTIVE', updateTime: 'time', build: 'build', timeoutSeconds: 540, maxInstances: 1});
});
test('fresh deployment approval is checked before filesystem, credentials or cloud access', async () => {
  let calls = 0;
  await assert.rejects(operate('deploy', {approval: 'NO', readCloud: async () => calls++, deploy: async () => calls++}),
    /fresh-owner-deploy-approval-required/);
  assert.equal(calls, 0);
});
test('unsupported operations cannot start inference, alter grants or raise the budget', async () => {
  for (const action of ['analyse', 'retry', 'activate', 'secret', 'grant', 'budget']) {
    await assert.rejects(operate(action), /not-supported/);
  }
});
test('actual isolated dependencies load the one callable without invoking its handler', async () => {
  const r = await inspectDependencies();
  assert.equal(r.resolvedFromStage, true);
  assert.equal(r.productionDependencyTreeValid, true);
  assert.equal(r.timeoutSeconds, 1230);
  assert.equal(r.callableHandlerInvoked, false);
  assert.equal(r.providerCalls, 0);
});
test('PowerShell defaults to verification and asks specifically for the targeted redeploy', async () => {
  const s = await readFile(new URL('./Start-Pilot.ps1', import.meta.url), 'utf8');
  assert.match(s, /\$Phase='verify'/);
  assert.match(s, /-cne 'APROB'/);
  assert.match(s, /postanalyseDirectQaPilot/);
  assert.doesNotMatch(s, /DEEPINFRA_API_KEY|DEEPINFRA_QA_TOKEN|--paid-qa|--force/);
});
