// Only the explicitly approved fictional QA request. No changes to runtime limits or artifacts.
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {open, mkdir, readFile, readdir, unlink} from 'node:fs/promises';
import {request as httpsRequest} from 'node:https';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import provider from '../../../functions/conversation.postanalysis.transport-v2.js';
import {decode} from '../../../functions/conversation.postanalysis.contract.mjs';
import {RUN as OLD, verify as verifyOld} from './probe-real-schema.mjs';

export const RUN = resolve('output/private-evaluation/2026-11-04-postanalysis-transport-1');
const COMMON = resolve('output/private-evaluation/deepinfra-qa-budget-1');
const manifestFile = new URL('./transport-continuation-manifest.json', import.meta.url);
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const SHA = '0106baf4d4bd9e8053d9319e002e9a56b3dfa94d0f050cbe9c365d964d9d4d23';
const limits = Object.freeze({prepare: 10000, headers: 360000, body: 30000, save: 10000, total: 410000});
const budget = Object.freeze({priorReserved: 1004051, newReservation: 16703, cumulativeCap: 1020754});
const now = () => performance.now();
const attemptFile = join(RUN, 'attempt.json');

async function exclusive(path, value) {
  const file = await open(path, 'wx');
  try { await file.writeFile(JSON.stringify(value, null, 2) + '\n'); await file.sync(); }
  finally { await file.close(); }
}

export async function verify() {
  const [manifest, job, attempt, result, completion] = await Promise.all([
    read(manifestFile), verifyOld(), read(join(OLD, 'attempt-real.json')),
    read(join(OLD, 'result-real.json')), read(join(OLD, 'completion-real.json'))
  ]);
  assert.deepEqual(manifest.limitsMs, limits, 'approved-deadlines-changed');
  assert.deepEqual(manifest.budgetMicroUSD, budget, 'approved-budget-changed');
  assert.equal(manifest.requests, 1);
  assert.equal(manifest.retries, 0);
  assert.equal(manifest.requestSha256, SHA);
  assert.equal(manifest.endpoint, provider.URL);
  assert.equal(manifest.model, provider.MODEL);
  assert.equal(job.source.id, manifest.sourceId);
  assert.equal(attempt.requestHash, SHA);
  assert.equal(attempt.reservedMicroUSD, budget.newReservation);
  assert.equal(job.plan.prior.reservedMicroUSD + attempt.reservedMicroUSD, budget.priorReserved);
  assert.equal(result.budget.totalReservedMicroUSD, budget.priorReserved);
  assert.equal(result.budget.unknownCost, true);
  assert.equal(result.metering, null);
  assert.equal(completion.received, false);
  assert.equal(completion.noNextRun, true);
  const bytes = Buffer.from(JSON.stringify(job.body), 'utf8');
  const plan = await provider.plan(job.source);
  assert.equal(hash(bytes), SHA, 'request-integrity');
  assert.deepEqual(bytes, Buffer.from(JSON.stringify(plan.body), 'utf8'), 'request-bytes-changed');
  assert.equal(bytes.length, manifest.bodyBytes);
  assert.equal(plan.size.schemaBytes, manifest.schemaBytes);
  assert.equal(plan.inputGuard, manifest.inputGuard);
  assert.equal(plan.body.max_tokens, manifest.outputMaximum);
  assert.equal(plan.body.stream, false);
  assert.equal(plan.prepared.version, manifest.contract);
  assert.equal(plan.size.targets, manifest.plannedTargets);
  assert.equal(plan.size.plannedCells, manifest.plannedCells);
  assert.equal(job.references.length, manifest.plannedCells);
  assert.equal(plan.reservedMicroUSD, budget.newReservation);
  assert.equal(budget.priorReserved + plan.reservedMicroUSD, budget.cumulativeCap);
  assert.equal(manifest.responseBytesMaximum, provider.LIMITS.responseBytes);
  return {manifest, bytes, prepared: plan.prepared, references: job.references};
}

// Dependency injection for offline tests; the CLI always uses node:https with normal TLS.
export function receive(bytes, key, {request = httpsRequest, headerMs = limits.headers,
  bodyMs = limits.body, networkUntil = Infinity, maxBytes = provider.LIMITS.responseBytes} = {}) {
  const start = now();
  return new Promise(resolveResult => {
    let req, res, timer, settled = false, stage = 'awaiting-headers', receivedBytes = 0;
    const chunks = [];
    const timing = {requestFlushedMs: null, headersMs: null, firstBodyByteMs: null, bodyCompleteMs: null};
    const allowedId = value => typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,160}$/.test(value) && !value.includes(key) ? value : null;
    const finish = (error, complete = false) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const outcome = {stage, error, httpStatus: res?.statusCode ?? null,
        requestId: allowedId(res?.headers['x-request-id']), receivedBytes,
        timing: {...timing, elapsedMs: now() - start},
        raw: complete ? Buffer.concat(chunks, receivedBytes).toString('utf8') : null};
      if (!complete) { res?.destroy(); req?.destroy(); }
      resolveResult(outcome);
    };
    let deadline = Math.min(start + headerMs, networkUntil);
    const expired = () => now() >= deadline;
    const timeout = () => finish(stage === 'awaiting-headers' ? 'headers-timeout' : 'body-timeout');
    const arm = () => { clearTimeout(timer); timer = setTimeout(timeout, Math.max(0, Math.ceil(deadline - now()))); };
    if (expired()) return timeout();
    arm();
    try {
      req = request(provider.URL, {method: 'POST', agent: false, rejectUnauthorized: true, headers: {
        'Content-Type': 'application/json', 'Content-Length': bytes.length, Authorization: 'Bearer ' + key
      }}, response => {
        res = response;
        if (settled) { res.destroy(); return; }
        res.on('error', () => finish('body-connection-error'));
        if (expired()) return timeout();
        timing.headersMs = now() - start;
        stage = 'receiving-body';
        deadline = Math.min(now() + bodyMs, networkUntil);
        arm();
        res.on('data', chunk => {
          if (settled) return;
          if (expired()) return timeout();
          timing.firstBodyByteMs ??= now() - start;
          receivedBytes += chunk.length;
          if (receivedBytes > maxBytes) return finish('response-too-large');
          chunks.push(chunk);
        });
        res.on('aborted', () => finish('body-aborted'));
        res.on('close', () => { if (!res.complete) finish('body-truncated'); });
        res.on('end', () => {
          if (settled) return;
          if (expired()) return timeout();
          if (!res.complete) return finish('body-truncated');
          timing.bodyCompleteMs = now() - start;
          stage = 'body-complete';
          finish(res.statusCode >= 200 && res.statusCode < 300 ? null : 'provider-http-' + res.statusCode, true);
        });
      });
      req.on('finish', () => { timing.requestFlushedMs = now() - start; });
      req.on('error', () => finish(stage === 'awaiting-headers' ? 'connection-before-headers' : 'body-connection-error'));
      req.end(bytes);
    } catch { finish('request-setup-failed'); }
  });
}

export function assess(transport, checked, key) {
  const {raw, ...diagnostic} = transport;
  const receipt = {transport: diagnostic, rawEnvelope: null, responseId: null, usage: null,
    conservativeCostMicroUSD: null, providerEstimatedCostUSD: null, actualChargeUSD: null,
    contract: null, semantic: {status: 'not-measured', plannedCells: checked.manifest.plannedCells},
    productScoresEnabled: false};
  if (raw === null) return receipt;
  if (raw.includes(key)) { receipt.transport.error = 'credential-echo-withheld'; return receipt; }
  let envelope;
  try { envelope = JSON.parse(raw); } catch { receipt.transport.error ??= 'invalid-http-envelope'; return receipt; }
  if (JSON.stringify(envelope).includes(key)) { receipt.transport.error = 'credential-echo-withheld'; return receipt; }
  receipt.rawEnvelope = raw;
  if (typeof envelope?.id === 'string' && /^[A-Za-z0-9_.:-]{1,160}$/.test(envelope.id)) receipt.responseId = envelope.id;
  const u = envelope?.usage;
  if (Number.isFinite(u?.estimated_cost) && u.estimated_cost >= 0) receipt.providerEstimatedCostUSD = u.estimated_cost;
  if ([u?.prompt_tokens, u?.completion_tokens].every(n => Number.isSafeInteger(n) && n >= 0)) {
    receipt.usage = {input: u.prompt_tokens, output: u.completion_tokens};
    const cost = Math.max((u.prompt_tokens * .10 + u.completion_tokens * .32) / 1e6, receipt.providerEstimatedCostUSD ?? 0);
    receipt.conservativeCostMicroUSD = Math.ceil(cost * 1e6);
    receipt.outsideReservation = u.prompt_tokens > checked.manifest.inputGuard ||
      u.completion_tokens > checked.manifest.outputMaximum || receipt.conservativeCostMicroUSD > budget.newReservation;
  }
  if (transport.error) return receipt;
  if (envelope?.model !== provider.MODEL) { receipt.transport.error = 'provider-model-mismatch'; return receipt; }
  const choice = envelope?.choices?.[0];
  const complete = choice?.finish_reason === 'stop' && typeof choice?.message?.content === 'string';
  receipt.finishReason = typeof choice?.finish_reason === 'string' ? choice.finish_reason : null;
  receipt.contract = decode(typeof choice?.message?.content === 'string' ? choice.message.content : '', checked.prepared, {complete});
  if (!complete) receipt.contract.status = 'incomplete';
  if (complete) {
    const cells = new Map(receipt.contract.cells.map(c => [c.targetId + ':' + c.center, c]));
    const comparisons = checked.references.map(r => {
      const c = cells.get(r.targetId + ':' + r.dimension);
      return {targetId: r.targetId, center: r.dimension, reference: r.label,
        prediction: c?.valid ? c.value.label : null, labelMatches: c?.valid ? c.value.label === r.label : null};
    });
    receipt.semantic = {status: 'label-comparison-only-evidence-and-explanations-pending',
      plannedCells: checked.manifest.plannedCells, comparableCells: comparisons.filter(c => c.labelMatches !== null).length,
      matchingLabels: comparisons.filter(c => c.labelMatches === true).length, comparisons};
  }
  return receipt;
}

async function paid(key, started) {
  assert(typeof key === 'string' && /^[A-Za-z0-9._~+/-]+=*$/.test(key), 'setup-blocker-key-missing-or-invalid-in-this-process');
  const hardStop = started + limits.total, prepareUntil = started + limits.prepare;
  const lock = join(COMMON, 'active-run.lock'), token = randomUUID();
  let ownsLock = false;
  // If an OS operation hangs, the watchdog prevents dispatch or a second attempt.
  // An exclusive persisted attempt is kept even if finalization is interrupted.
  const stopAt = (deadline, code) => setTimeout(() => { console.error(code); process.exit(1); }, Math.max(0, Math.ceil(deadline - now())));
  let phaseTimer = stopAt(prepareUntil, 'preparation-deadline-no-dispatch');
  try {
    await exclusive(lock, {token, pid: process.pid, run: RUN});
    ownsLock = true;
    await mkdir(RUN, {recursive: true});
    assert.equal((await readdir(RUN)).length, 0, 'continuation-directory-not-empty-no-retry');
    const checked = await verify();
    assert(now() < prepareUntil, 'preparation-deadline-no-dispatch');
    await exclusive(attemptFile, {id: checked.manifest.version, at: new Date().toISOString(),
      requestSha256: SHA, reservedMicroUSD: budget.newReservation, cumulativeCapMicroUSD: budget.cumulativeCap,
      totalReservedMicroUSD: budget.cumulativeCap, retries: 0, limitsMs: limits, qaOnly: true});
    assert.equal(hash(checked.bytes), SHA, 'request-integrity-before-send');
    assert(now() < prepareUntil, 'preparation-deadline-no-dispatch-reservation-kept');
    clearTimeout(phaseTimer);
    const preparationMs = now() - started;
    const outcome = await receive(checked.bytes, key, {networkUntil: hardStop - limits.save});
    const saveUntil = Math.min(now() + limits.save, hardStop);
    phaseTimer = stopAt(saveUntil, 'receipt-deadline-reservation-kept-no-retry');
    const result = assess(outcome, checked, key);
    await exclusive(join(RUN, 'result.json'), {...result, manifest: checked.manifest, preparationMs,
      meteringUnknown: result.conservativeCostMicroUSD === null, noNextRun: true});
    await exclusive(join(RUN, 'completion.json'), {at: new Date().toISOString(), elapsedMs: now() - started,
      stage: outcome.stage, error: result.transport.error, contractStatus: result.contract?.status ?? 'unavailable',
      meteringKnown: result.conservativeCostMicroUSD !== null, noNextRun: true});
    return {stage: outcome.stage, error: result.transport.error, httpStatus: outcome.httpStatus,
      contract: result.contract?.status ?? 'unavailable', comparableCells: result.semantic.comparableCells ?? 0,
      costMicroUSD: result.conservativeCostMicroUSD, noNextRun: true};
  } finally {
    try { if (ownsLock && (await read(lock)).token === token) await unlink(lock); }
    finally { clearTimeout(phaseTimer); }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const started = now();
  try {
    const mode = process.argv[2];
    assert(process.argv.length <= 3 && [undefined, '--paid-qa'].includes(mode), 'one-explicit-mode');
    if (mode === '--paid-qa') {
      // Outside limit also covers waiting on the shared lock before any preparation can proceed.
      const watchdog = setTimeout(() => { console.error('total-deadline-reservation-if-attempted-kept'); process.exit(1); }, limits.total);
      try { console.log(JSON.stringify(await paid(process.env.DEEPINFRA_QA_TOKEN || process.env.DEEPINFRA_API_KEY, started))); }
      finally { clearTimeout(watchdog); }
    } else {
      const checked = await verify();
      const files = await readdir(RUN).catch(e => { if (e.code === 'ENOENT') return []; throw e; });
      console.log(JSON.stringify({status: files.length ? 'continuation-evidence-exists-do-not-run' : 'verified-not-dispatched',
        requestSha256: hash(checked.bytes), manifest: checked.manifest,
        keyConfiguredInThisProcess: Boolean(process.env.DEEPINFRA_QA_TOKEN || process.env.DEEPINFRA_API_KEY)}));
    }
  } catch (error) {
    console.error(/^[a-z0-9-]{1,140}$/.test(error.message) ? error.message : 'local-check-failed');
    process.exitCode = 1;
  }
}
