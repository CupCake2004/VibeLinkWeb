// Development QA only. Default is read-only; --prepare is offline; the paid mode
// requires the exact request hash and an explicit cumulative cap on the CLI.
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {mkdir, open, readFile, readdir, unlink} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assemble as assembleCandidate} from './prepare-reflection-probe.mjs';
import {assessReflectionProbe} from './probe-reflection-contract.mjs';
import {receive} from './probe-transport-continuation.mjs';

export const RUN = resolve('output/private-evaluation/2026-11-04-postanalysis-full-compatible-1');
const LOCAL = resolve('output/private-evaluation');
const PRIOR = join(LOCAL, '2026-11-04-postanalysis-branched-2-probe-1');
const LOCK = join(LOCAL, 'deepinfra-qa-budget-1', 'active-run.lock');
const FIXED = ['manifest.json', 'references.json', 'request-body.json', 'review-blank.json'];
const LIMITS = Object.freeze({prepare: 10000, headers: 360000, body: 30000, save: 10000, total: 410000});
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const compact = value => Buffer.from(JSON.stringify(value), 'utf8');
const info = (path, bytes) => ({path, bytes: bytes.length, sha256: sha(bytes)});
const now = () => performance.now();

async function writeExclusive(path, bytes) {
  const file = await open(path, 'wx');
  try { await file.writeFile(bytes); await file.sync(); }
  finally { await file.close(); }
}
const receipt = (name, value) => writeExclusive(join(RUN, name), JSON.stringify(value, null, 2) + '\n');

export async function assemble(heldLockToken = null) {
  const [candidate, priorManifest, attempt, result, done, originalJob, originalResult, symbolicFiles] = await Promise.all([
    assembleCandidate({heldLockToken}), json(join(PRIOR, 'manifest.json')), json(join(PRIOR, 'attempt.json')),
    json(join(PRIOR, 'result.json')), json(join(PRIOR, 'completion.json')),
    json(join(LOCAL, '2026-11-02-postanalysis-flow-2', 'job.json')),
    json(join(LOCAL, '2026-11-04-postanalysis-transport-1', 'result.json')),
    readdir(join(LOCAL, '2026-11-04-symbolic-minlength-1'))
  ]);
  assert.deepEqual(symbolicFiles.sort(), ['manifest.json', 'request-body.json'], 'symbolic-budget-needs-reconciliation');
  assert.deepEqual(priorManifest, candidate.manifest, 'prior-manifest-changed');
  for (const [name, bytes] of Object.entries(candidate.files)) assert.deepEqual(await readFile(join(PRIOR, name)), bytes);
  assert.equal(attempt.requestSha256, candidate.manifest.requestBody.sha256);
  assert.equal(attempt.capMicroUSD, 1037796);
  assert.equal(attempt.priorReservedMicroUSD + attempt.reservationMicroUSD, attempt.capMicroUSD);
  assert.equal(attempt.reservationMicroUSD, candidate.manifest.budgetMicroUSD.requestedReservation);
  assert.equal(done.noNextRun, true);
  assert.equal(done.error, 'headers-timeout');
  assert.equal(result.noNextRun, true);
  assert.equal(result.meteringUnknown, true);
  assert.equal(result.approval.requestSha256, attempt.requestSha256);
  assert.equal(result.approval.capMicroUSD, attempt.capMicroUSD);
  assert.equal(sha(compact(originalJob.body)), originalResult.manifest.requestSha256);
  assert.equal(originalResult.transport.httpStatus, 200);
  assert.equal(originalResult.transport.stage, 'body-complete');
  assert.equal(originalResult.finishReason, 'stop');
  assert.deepEqual(originalResult.contract.errors, []);

  const v2 = JSON.parse(candidate.files['request-body.json']);
  // The transmitted response_format is EXACTLY the observed v1 format. The
  // prompt, payload and local decoder are the stricter v2 ones.
  const body = {...v2, response_format: originalJob.body.response_format};
  assert(!JSON.stringify(body.response_format).includes('"minLength"'));
  assert.equal(body.model, originalJob.body.model);
  assert.equal(body.stream, false);
  const wire = compact(body), inputGuard = wire.length + 4096;
  assert(inputGuard <= 98304);
  const reservation = Math.ceil((inputGuard * 10 + body.max_tokens * 32) * 125 / 10000);
  const priorReserved = attempt.capMicroUSD;
  const refs = candidate.files['references.json'], blank = candidate.files['review-blank.json'];
  const manifest = {...candidate.manifest,
    version: 'reflection-full-compatible-probe-1', state: 'prepared-not-dispatched-user-launch-only',
    schemaBytes: compact(body.response_format.json_schema.schema).length,
    requestBody: {...info('request-body.json', wire), encoding: 'exact compact UTF-8 without trailing newline'},
    inputGuard, limitsMs: LIMITS, fallback: false,
    previousRequestSha256: attempt.requestSha256,
    previouslyCompletedSchemaRequestSha256: originalResult.manifest.requestSha256,
    changed: ['use exact previously completed response_format without minLength', 'keep explicit v2 explanation prompt and v2 local validation'],
    compatibility: 'observed completion for this wire schema with the earlier prompt; this exact combined request is untested',
    localValidation: 'postanalysis-branched-2 rejects missing, blank, placeholder and overlength explanations; language, evidence and meaning are reviewed separately',
    references: info('references.json', refs), blankReview: info('review-blank.json', blank),
    budgetMicroUSD: {...candidate.manifest.budgetMicroUSD, priorReserved, currentCap: priorReserved,
      currentAvailable: 0, requestedReservation: reservation, requestedCumulativeCap: priorReserved + reservation,
      incrementAboveCurrentCap: reservation, newFundsReserved: 0},
    launchGate: 'User runs --paid-qa with exact SHA-256 and cumulative cap in integer microUSD. One durable attempt, no automatic next call.'};
  return {manifest, prepared: candidate.prepared, references: candidate.references,
    files: {'request-body.json': wire, 'references.json': refs, 'review-blank.json': blank}};
}

export async function verifyFrozen(heldLockToken = null) {
  assert.deepEqual((await readdir(RUN)).sort(), FIXED, 'probe-already-attempted-or-directory-changed');
  const [checked, manifest] = await Promise.all([assemble(heldLockToken), json(join(RUN, 'manifest.json'))]);
  assert.deepEqual(manifest, checked.manifest, 'manifest-changed');
  const bytes = await readFile(join(RUN, manifest.requestBody.path));
  for (const [entry, saved] of [[manifest.requestBody, bytes],
    [manifest.references, await readFile(join(RUN, manifest.references.path))],
    [manifest.blankReview, await readFile(join(RUN, manifest.blankReview.path))]]) {
    assert.equal(sha(saved), entry.sha256, 'artifact-sha256-mismatch');
    assert.deepEqual(saved, checked.files[entry.path], 'artifact-bytes-mismatch');
  }
  return {...checked, bytes};
}

export function verifyApproval(args, manifest) {
  assert.deepEqual(args, ['--paid-qa', '--sha256=' + manifest.requestBody.sha256,
    '--cap-micro-usd=' + manifest.budgetMicroUSD.requestedCumulativeCap], 'exact-hash-and-cap-required');
}

export function assessCompatible(outcome, checked, key) {
  const result = assessReflectionProbe(outcome, checked, key);
  if (result.usage) result.outsideReservation = result.usage.input > checked.manifest.inputGuard ||
    result.usage.output > checked.manifest.outputMaximum ||
    result.conservativeCostMicroUSD > checked.manifest.budgetMicroUSD.requestedReservation;
  return result;
}

async function paid(args, key) {
  assert(typeof key === 'string' && /^[A-Za-z0-9._~+/-]+=*$/.test(key), 'setup-blocker-key-missing-or-invalid-in-this-process');
  const start = now(), hardStop = start + LIMITS.total, prepareUntil = start + LIMITS.prepare, token = randomUUID();
  const stopAt = (deadline, code) => setTimeout(() => { console.error(code); process.exit(1); }, Math.max(0, Math.ceil(deadline - now())));
  const watchdog = stopAt(hardStop, 'total-deadline-reservation-if-attempted-kept-no-retry');
  let phase = stopAt(prepareUntil, 'preparation-deadline-no-dispatch'), ownsLock = false;
  try {
    await writeExclusive(LOCK, JSON.stringify({token, pid: process.pid, run: RUN}));
    ownsLock = true;
    const checked = await verifyFrozen(token);
    const m = checked.manifest;
    verifyApproval(args, m);
    const approval = {calls: 1, retries: 0, fallback: false, requestSha256: m.requestBody.sha256,
      priorReservedMicroUSD: m.budgetMicroUSD.priorReserved, reservationMicroUSD: m.budgetMicroUSD.requestedReservation,
      capMicroUSD: m.budgetMicroUSD.requestedCumulativeCap};
    assert(now() < prepareUntil, 'preparation-deadline-no-dispatch');
    await receipt('attempt.json', {at: new Date().toISOString(), contract: m.contract, conversationId: m.conversationId,
      ...approval, limitsMs: LIMITS, qaOnly: true});
    console.log('Încercare unică înregistrată. Urmează cererea; aștept antetele până la 360 s. Nu relansa comanda.');
    assert.equal(sha(checked.bytes), approval.requestSha256, 'request-integrity-before-send');
    assert(now() < prepareUntil, 'preparation-deadline-no-dispatch-reservation-kept');
    clearTimeout(phase);
    const preparationMs = now() - start;
    const outcome = await receive(checked.bytes, key, {headerMs: LIMITS.headers, bodyMs: LIMITS.body,
      maxBytes: m.responseBytesMaximum, networkUntil: hardStop - LIMITS.save});
    phase = stopAt(Math.min(now() + LIMITS.save, hardStop), 'receipt-deadline-reservation-kept-no-retry');
    const result = assessCompatible(outcome, checked, key);
    await receipt('result.json', {...result, preparationMs, approval, meteringUnknown: result.conservativeCostMicroUSD === null, noNextRun: true});
    const summary = {at: new Date().toISOString(), elapsedMs: now() - start, stage: outcome.stage,
      error: result.transport.error, httpStatus: outcome.httpStatus, contract: result.contract?.status ?? 'unavailable',
      technicallyValid: result.review?.totals.technicallyValid ?? null, verdictAgreement: result.review?.totals.verdictCorrect ?? null,
      manualSemanticReview: result.manualSemanticReview, providerEstimatedCostUSD: result.providerEstimatedCostUSD, noNextRun: true};
    await receipt('completion.json', summary);
    return summary;
  } finally {
    try { if (ownsLock && (await json(LOCK)).token === token) await unlink(LOCK); }
    finally { clearTimeout(phase); clearTimeout(watchdog); }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args[0] === '--paid-qa' && args.length === 3) {
      console.log(JSON.stringify(await paid(args, process.env.DEEPINFRA_QA_TOKEN || process.env.DEEPINFRA_API_KEY)));
    } else if (args.length === 1 && args[0] === '--prepare') {
      const checked = await assemble();
      await mkdir(RUN);
      for (const [name, bytes] of Object.entries(checked.files)) await writeExclusive(join(RUN, name), bytes);
      await receipt('manifest.json', checked.manifest);
      await verifyFrozen();
      console.log(JSON.stringify(checked.manifest, null, 2));
    } else if (args.length === 0) {
      const {manifest} = await verifyFrozen();
      console.log(JSON.stringify({status: 'verified-not-dispatched', requestSha256: manifest.requestBody.sha256,
        budgetMicroUSD: manifest.budgetMicroUSD, paidCalls: 0}));
    } else throw new Error('one-explicit-mode-required');
  } catch (e) {
    console.error(/^[a-z0-9-]{1,140}$/.test(e.message) ? e.message : 'local-check-failed');
    process.exitCode = 1;
  }
}
