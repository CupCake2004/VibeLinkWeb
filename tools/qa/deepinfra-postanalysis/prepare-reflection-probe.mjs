// Offline preparation only: no credentials, dispatch, run lock or budget reservation.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile, access} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {CENTERS, PROMPT, SCHEMA_NAME, VERSION, prepareContract} from '../../../functions/conversation.postanalysis.contract-v2.mjs';
import {verify as verifyPrevious, RUN as PREVIOUS} from './probe-transport-continuation.mjs';
import {reviewReflectionContract} from './review-reflection-contract.mjs';

const OUT = resolve('output/private-evaluation/2026-11-04-postanalysis-branched-2-probe-1');
const LOCK = resolve('output/private-evaluation/deepinfra-qa-budget-1/active-run.lock');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const bytesOf = value => Buffer.from(JSON.stringify(value), 'utf8');
const pretty = value => Buffer.from(JSON.stringify(value, null, 2) + '\n', 'utf8');
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const fileInfo = (path, bytes) => ({path, bytes: bytes.length, sha256: sha(bytes)});

export async function assemble({heldLockToken = null} = {}) {
  if (heldLockToken === null) await assert.rejects(access(LOCK), {code: 'ENOENT'});
  else assert.equal((await json(LOCK)).token, heldLockToken, 'shared-lock-not-held');
  const prior = await verifyPrevious();
  const [attempt, done, result] = await Promise.all(['attempt.json', 'completion.json', 'result.json'].map(n => json(join(PREVIOUS, n))));
  const old = prior.manifest;
  assert.equal(attempt.requestSha256, old.requestSha256);
  assert.equal(attempt.id, old.version);
  assert.equal(attempt.reservedMicroUSD, old.budgetMicroUSD.newReservation);
  assert.equal(attempt.totalReservedMicroUSD, old.budgetMicroUSD.cumulativeCap);
  assert.deepEqual(result.manifest, old);
  assert.equal(done.noNextRun, true);
  assert.equal(result.noNextRun, true);
  assert(result.conservativeCostMicroUSD <= attempt.reservedMicroUSD && result.outsideReservation === false);

  const prepared = prepareContract(prior.prepared.source);
  const originalBody = JSON.parse(prior.bytes);
  assert.equal(prepared.source.id, 'NEW-RO-02');
  assert.equal(prepared.source.language, 'ro');
  assert.equal(prepared.targets.length, 12);
  assert.deepEqual(prepared.targets, prior.prepared.targets);
  assert.deepEqual(prepared.segments, prior.prepared.segments);
  assert.deepEqual({...prepared.payload, version: prior.prepared.version}, JSON.parse(originalBody.messages[1].content));
  const body = {...originalBody,
    messages: [{...originalBody.messages[0], content: PROMPT}, {...originalBody.messages[1], content: JSON.stringify(prepared.payload)}],
    response_format: {...originalBody.response_format, json_schema: {
      ...originalBody.response_format.json_schema, name: SCHEMA_NAME, schema: prepared.schema
    }}};
  assert.deepEqual({...body, messages: originalBody.messages, response_format: originalBody.response_format}, originalBody);
  assert.equal(body.model, old.model);
  assert.equal(body.max_tokens, old.outputMaximum);
  assert.equal(body.stream, false);
  const wire = bytesOf(body), inputGuard = wire.length + 4096;
  assert.notEqual(sha(wire), old.requestSha256);
  assert(inputGuard <= 98304, 'existing-input-guard-ceiling');
  const reserve = Math.ceil((inputGuard * 10 + body.max_tokens * 32) * 125 / 10000);
  const currentCap = old.budgetMicroUSD.cumulativeCap;
  const newCumulativeCap = attempt.totalReservedMicroUSD + reserve;

  const sheet = {contract: VERSION, conversationId: prepared.source.id, language: prepared.source.language,
    state: 'blank-awaiting-model-response', plannedCells: 72, developmentOnly: true,
    instructions: 'Fill nothing until response and mechanical validation. Derive technical status and reference agreement first; then document evidence, explanation and the reality of the claimed lack on valid cells only. Use null for pending or inapplicable judgments.',
    cells: prepared.targets.flatMap(t => CENTERS.map(center => ({targetId: t.id, center, author: t.author,
      technical: null, prediction: null, verdictCorrect: null, evidenceSufficient: null,
      explanationCorrect: null, explanationInLanguage: null, abstainLackReal: null,
      unjustifiedObservation: null, behaviorOmitted: null, integrallyCorrect: null, note: null}))) };
  const pending = reviewReflectionContract(prepared, null, prior.references);
  assert.equal(pending.totals.planned, sheet.cells.length);
  assert.equal(sheet.cells.length, 72);
  assert(sheet.cells.every(c => Object.entries(c).every(([key, value]) => ['targetId', 'center', 'author'].includes(key) || value === null)));
  const refs = pretty(prior.references), review = pretty(sheet);
  const referenceInventory = Object.fromEntries(['support','counter','abstain'].map(l => [l, prior.references.filter(r => r.label === l).length]));
  assert.equal(referenceInventory.counter, 0);

  const manifest = {
    version: 'reflection-contract-development-probe-1', state: 'prepared-not-approved-not-dispatched',
    approvalRequired: true, approvedNewCalls: 0, requestedCalls: 1, retries: 0, redirects: false, paidCalls: 0,
    qaOnly: true, developmentOnly: true, productScoresEnabled: false, realConversations: false, deploy: false,
    contract: VERSION, conversationId: prepared.source.id, language: prepared.source.language,
    plannedTargets: prepared.targets.length, plannedCells: sheet.cells.length, referenceInventory,
    endpoint: old.endpoint, method: 'POST', model: old.model, stream: false,
    inputGuard, outputMaximum: body.max_tokens, schemaBytes: bytesOf(prepared.schema).length,
    responseBytesMaximum: old.responseBytesMaximum, limitsMs: old.limitsMs,
    timing: 'Separate local preparation, dispatch to headers, headers to complete body, and validation/save. One total deadline.',
    requestBody: {...fileInfo('request-body.json', wire), encoding: 'UTF-8, exact compact JSON bytes, no trailing newline'},
    previousRequestSha256: old.requestSha256,
    changed: ['explicit per-cell explanation in system prompt', 'contract version in payload',
      'JSON schema name', 'reflection.minLength=1 only, in applicable branches'],
    compatibility: 'minLength untested at DeepInfra; no automatic fallback on rejection',
    references: fileInfo('references.json', refs), blankReview: fileInfo('review-blank.json', review),
    budgetMicroUSD: {priorReserved: attempt.totalReservedMicroUSD, currentCap,
      currentAvailable: currentCap - attempt.totalReservedMicroUSD, requestedReservation: reserve,
      requestedCumulativeCap: newCumulativeCap, incrementAboveCurrentCap: newCumulativeCap - currentCap,
      newFundsReserved: 0, retainAllPreviousReservations: true,
      tariffUSDPerMillion: {input: 0.10, output: 0.32, basis: 'unchanged pinned QA estimates from preceding manifest, not a billing confirmation'},
      rule: 'ceil(1.25 * (inputGuard * 0.10 + outputMaximum * 0.32)) microUSD; guard is a byte-based conservative estimate, not tokenizer output'},
    reportSeparately: ['technically valid / rejected / unavailable out of 72',
      'verdict agreement with fixed development reference, with valid and planned denominators',
      'integrally correct: verdict plus correct in-language explanation and sufficient evidence (or real lack for abstain)',
      'unjustified observations, missed observed behaviors and pending judgments']
  };
  return {manifest, prepared, references: prior.references,
    files: {'request-body.json': wire, 'references.json': refs, 'review-blank.json': review}};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // This script has no paid mode. Persist the manifest last, only after the inputs match.
  assert.equal(process.argv.length, 2, 'offline-preparation-takes-no-arguments');
  const {manifest, files} = await assemble();
  await mkdir(OUT);
  for (const [name, bytes] of Object.entries(files)) {
    await writeFile(join(OUT, name), bytes, {flag: 'wx'});
    assert.deepEqual(await readFile(join(OUT, name)), bytes);
  }
  await writeFile(join(OUT, 'manifest.json'), pretty(manifest), {flag: 'wx'});
  console.log(JSON.stringify({directory: OUT, ...manifest}, null, 2));
}
