// One approved development request. Sends the saved bytes, never a regenerated body.
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {open, readFile, readdir, unlink} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {decode} from '../../../functions/conversation.postanalysis.contract-v2.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {assemble} from './prepare-reflection-probe.mjs';
import {reviewReflectionContract} from './review-reflection-contract.mjs';

export const RUN = resolve('output/private-evaluation/2026-11-04-postanalysis-branched-2-probe-1');
const LOCK = resolve('output/private-evaluation/deepinfra-qa-budget-1/active-run.lock');
const SHA = '2a224ddfa57d7ca5232971d972240b7e93cf325c2933e9f906e348e188cadfd5';
const LIMITS = Object.freeze({prepare: 10000, headers: 360000, body: 30000, save: 10000, total: 410000});
const APPROVAL = Object.freeze({calls: 1, retries: 0, priorReservedMicroUSD: 1020754,
  reservationMicroUSD: 17042, capMicroUSD: 1037796, requestSha256: SHA});
const FIXED = ['manifest.json', 'references.json', 'request-body.json', 'review-blank.json'];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const read = async p => JSON.parse(await readFile(p, 'utf8'));
const now = () => performance.now();

async function exclusive(path, obj) {
  const file = await open(path, 'wx');
  try { await file.writeFile(JSON.stringify(obj, null, 2) + '\n'); await file.sync(); }
  finally { await file.close(); }
}

export async function verifyFrozen(heldLockToken = null) {
  assert.deepEqual((await readdir(RUN)).sort(), FIXED, 'probe-already-attempted-or-directory-changed');
  const [expected, manifest] = await Promise.all([assemble({heldLockToken}), read(join(RUN, 'manifest.json'))]);
  assert.deepEqual(manifest, expected.manifest, 'manifest-changed');
  assert.deepEqual(manifest.limitsMs, LIMITS);
  assert.equal(manifest.requestBody.sha256, SHA);
  assert.equal(manifest.requestedCalls, APPROVAL.calls);
  assert.equal(manifest.retries, APPROVAL.retries);
  assert.equal(manifest.budgetMicroUSD.priorReserved, APPROVAL.priorReservedMicroUSD);
  assert.equal(manifest.budgetMicroUSD.requestedReservation, APPROVAL.reservationMicroUSD);
  assert.equal(manifest.budgetMicroUSD.requestedCumulativeCap, APPROVAL.capMicroUSD);
  const bytes = await readFile(join(RUN, manifest.requestBody.path));
  for (const [entry, saved] of [[manifest.requestBody, bytes], [manifest.references, await readFile(join(RUN, manifest.references.path))],
    [manifest.blankReview, await readFile(join(RUN, manifest.blankReview.path))]]) {
    assert.equal(hash(saved), entry.sha256, 'artifact-sha256-mismatch');
    assert.equal(saved.length, entry.bytes, 'artifact-size-mismatch');
    assert.deepEqual(saved, expected.files[entry.path], 'artifact-bytes-mismatch');
  }
  return {manifest, bytes, prepared: expected.prepared, references: expected.references};
}

export function assessReflectionProbe(outcome, checked, key) {
  const {raw, ...transport} = outcome;
  const result = {transport, responseId: null, rawEnvelope: null, finishReason: null, usage: null,
    providerEstimatedCostUSD: null, conservativeCostMicroUSD: null, actualChargeUSD: null,
    outsideReservation: null, contract: null, review: null, manualSemanticReview: 'not-available', productScoresEnabled: false};
  if (raw === null) return result;
  if (raw.includes(key)) { transport.error ??= 'credential-echo-withheld'; return result; }
  let envelope;
  try { envelope = JSON.parse(raw); } catch {
    result.rawEnvelope = raw; transport.error ??= 'invalid-http-envelope'; return result;
  }
  if (JSON.stringify(envelope).includes(key)) { transport.error ??= 'credential-echo-withheld'; return result; }
  // Retain the exact provider error envelope on non-2xx; do not decode or resubmit it.
  result.rawEnvelope = raw;
  if (typeof envelope?.id === 'string' && /^[A-Za-z0-9_.:-]{1,160}$/.test(envelope.id)) result.responseId = envelope.id;
  const u = envelope?.usage;
  if (Number.isFinite(u?.estimated_cost) && u.estimated_cost >= 0) result.providerEstimatedCostUSD = u.estimated_cost;
  if ([u?.prompt_tokens, u?.completion_tokens].every(n => Number.isSafeInteger(n) && n >= 0)) {
    result.usage = {input: u.prompt_tokens, output: u.completion_tokens};
    const metered = (u.prompt_tokens * .10 + u.completion_tokens * .32) / 1e6;
    result.conservativeCostMicroUSD = Math.ceil(Math.max(metered, result.providerEstimatedCostUSD ?? 0) * 1e6);
    result.outsideReservation = u.prompt_tokens > checked.manifest.inputGuard ||
      u.completion_tokens > checked.manifest.outputMaximum || result.conservativeCostMicroUSD > APPROVAL.reservationMicroUSD;
  }
  if (transport.error) return result;
  if (envelope?.model !== checked.manifest.model) { transport.error = 'provider-model-mismatch'; return result; }
  const choice = envelope.choices?.[0], content = choice?.message?.content;
  result.finishReason = typeof choice?.finish_reason === 'string' ? choice.finish_reason : null;
  const complete = result.finishReason === 'stop' && typeof content === 'string';
  result.contract = decode(typeof content === 'string' ? content : '', checked.prepared, {complete});
  result.review = reviewReflectionContract(checked.prepared, result.contract, checked.references);
  if (complete && result.review.totals.technicallyValid) result.manualSemanticReview = 'pending-not-a-semantic-score';
  return result;
}

async function paid(key) {
  assert(typeof key === 'string' && /^[A-Za-z0-9._~+/-]+=*$/.test(key), 'setup-blocker-key-missing-or-invalid-in-this-process');
  const start = now(), hardStop = start + LIMITS.total, prepareUntil = start + LIMITS.prepare, token = randomUUID();
  const stopAt = (deadline, code) => setTimeout(() => { console.error(code); process.exit(1); }, Math.max(0, Math.ceil(deadline - now())));
  const watchdog = stopAt(hardStop, 'total-deadline-reservation-if-attempted-kept-no-retry');
  let phase = stopAt(prepareUntil, 'preparation-deadline-no-dispatch'), ownsLock = false;
  try {
    await exclusive(LOCK, {token, pid: process.pid, run: RUN});
    ownsLock = true;
    const checked = await verifyFrozen(token);
    assert(now() < prepareUntil, 'preparation-deadline-no-dispatch');
    await exclusive(join(RUN, 'attempt.json'), {at: new Date().toISOString(), contract: checked.manifest.contract,
      conversationId: checked.manifest.conversationId, ...APPROVAL, limitsMs: LIMITS, qaOnly: true});
    console.log('Încercare unică înregistrată. Urmează cererea; aștept antetele până la 360 s. Nu relansa comanda.');
    assert.equal(hash(checked.bytes), SHA, 'request-integrity-before-send');
    assert(now() < prepareUntil, 'preparation-deadline-no-dispatch-reservation-kept');
    clearTimeout(phase);
    const preparationMs = now() - start;
    const transport = await receive(checked.bytes, key, {headerMs: LIMITS.headers, bodyMs: LIMITS.body,
      maxBytes: checked.manifest.responseBytesMaximum, networkUntil: hardStop - LIMITS.save});
    phase = stopAt(Math.min(now() + LIMITS.save, hardStop), 'receipt-deadline-reservation-kept-no-retry');
    const result = assessReflectionProbe(transport, checked, key);
    await exclusive(join(RUN, 'result.json'), {...result, preparationMs, approval: APPROVAL,
      meteringUnknown: result.conservativeCostMicroUSD === null, noNextRun: true});
    const summary = {at: new Date().toISOString(), elapsedMs: now() - start, stage: transport.stage,
      error: result.transport.error, httpStatus: transport.httpStatus, contract: result.contract?.status ?? 'unavailable',
      technicallyValid: result.review?.totals.technicallyValid ?? null, verdictAgreement: result.review?.totals.verdictCorrect ?? null,
      manualSemanticReview: result.manualSemanticReview, providerEstimatedCostUSD: result.providerEstimatedCostUSD, noNextRun: true};
    await exclusive(join(RUN, 'completion.json'), summary);
    return summary;
  } finally {
    try { if (ownsLock && (await read(LOCK)).token === token) await unlink(LOCK); }
    finally { clearTimeout(phase); clearTimeout(watchdog); }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const mode = process.argv[2];
    assert(process.argv.length <= 3 && [undefined, '--paid-qa'].includes(mode), 'one-explicit-mode');
    if (mode === '--paid-qa') console.log(JSON.stringify(await paid(process.env.DEEPINFRA_QA_TOKEN || process.env.DEEPINFRA_API_KEY)));
    else {
      await verifyFrozen();
      console.log(JSON.stringify({status: 'verified-not-dispatched', requestSha256: SHA,
        keyConfiguredInThisProcess: Boolean(process.env.DEEPINFRA_QA_TOKEN || process.env.DEEPINFRA_API_KEY), paidCalls: 0}));
    }
  } catch (e) {
    console.error(/^[a-z0-9-]{1,140}$/.test(e.message) ? e.message : 'local-check-failed');
    process.exitCode = 1;
  }
}
