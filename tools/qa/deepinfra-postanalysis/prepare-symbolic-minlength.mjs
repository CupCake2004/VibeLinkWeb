// Offline only. No paid mode, credential reads, transport, lock acquisition or reservation writes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {access, mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUN as BASELINE, verify as verifyBaseline, validate as validateBaseline} from './probe-branches.mjs';
import {assemble as verifyLargeManifest} from './prepare-reflection-probe.mjs';

const OUT = resolve('output/private-evaluation/2026-11-04-symbolic-minlength-1');
const LARGE = resolve('output/private-evaluation/2026-11-04-postanalysis-branched-2-probe-1');
const LOCK = resolve('output/private-evaluation/deepinfra-qa-budget-1/active-run.lock');
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const bytes = value => Buffer.from(JSON.stringify(value), 'utf8');
const sha = value => createHash('sha256').update(value).digest('hex');
const put = (path, content) => writeFile(join(OUT, path), content, {flag: 'wx'});

function explanationFields(schema) {
  return Object.values(schema.properties).flatMap(cell => cell.anyOf.map(branch => branch.properties.reflection));
}

export function validateSymbolic(raw, schema) {
  // Use the already-tested validator for all unchanged keywords, then check the
  // one new keyword for every object. No trimming before JSON Schema validation.
  const base = structuredClone(schema);
  for (const field of explanationFields(base)) {
    assert.deepEqual(field, {type: 'string', minLength: 1});
    delete field.minLength;
  }
  const structural = validateBaseline(raw, base);
  if (!structural.objects) return {...structural, conforms: false};
  const parsed = JSON.parse(raw);
  const minima = Object.fromEntries(Object.keys(schema.properties).map(key => [key,
    typeof parsed?.[key]?.reflection === 'string' && Array.from(parsed[key].reflection).length >= 1]));
  const schemaValid = structural.schemaValid && Object.values(minima).every(Boolean);
  return {...structural, schemaValid, minLengthSatisfied: minima,
    conforms: schemaValid && Object.values(structural.objects).every(r => r.requestedDecisionMatches && r.localNonemptyTexts)};
}

export async function assemble() {
  await assert.rejects(access(LOCK), {code: 'ENOENT'});
  const [baseline, baselineResult, large, largeAttempt, largeResult, largeDone] = await Promise.all([
    verifyBaseline(), json(join(BASELINE, 'result.json')), verifyLargeManifest(),
    ...['attempt.json', 'result.json', 'completion.json'].map(name => json(join(LARGE, name)))
  ]);
  assert.equal(baselineResult.compatibilityObserved, true);
  assert.equal(baselineResult.provider.status, 'complete');
  assert.equal(sha(bytes(baseline.body)), baseline.requestDigest);
  assert.equal(baseline.body.model, large.manifest.model);
  assert.equal(largeAttempt.requestSha256, large.manifest.requestBody.sha256);
  assert.equal(sha(await readFile(join(LARGE, 'request-body.json'))), largeAttempt.requestSha256);
  assert.equal(largeAttempt.reservationMicroUSD, large.manifest.budgetMicroUSD.requestedReservation);
  assert.equal(largeAttempt.priorReservedMicroUSD + largeAttempt.reservationMicroUSD, largeAttempt.capMicroUSD);
  assert.equal(largeAttempt.capMicroUSD, 1037796);
  assert.equal(largeDone.error, 'headers-timeout');
  assert.equal(largeDone.noNextRun, true);
  assert.equal(largeResult.transport.requestId, null);
  assert.equal(largeResult.transport.httpStatus, null);
  assert.equal(largeResult.meteringUnknown, true);

  const body = structuredClone(baseline.body), target = body.response_format.json_schema;
  target.name = 'vibelink_branch_compatibility_2';
  for (const field of explanationFields(target.schema)) {
    assert.deepEqual(field, {type: 'string'});
    field.minLength = 1;
  }
  assert.equal(explanationFields(target.schema).length, 8);
  assert.equal(body.max_tokens, 512);
  assert.equal(body.stream, false);
  const priorText = baselineResult.provider.text;
  assert(validateSymbolic(priorText, target.schema).conforms, 'symbolic-baseline-fixture-not-valid');
  const sample = JSON.parse(priorText);
  let offlineChecks = 1;
  for (const key of Object.keys(sample)) {
    for (const value of [undefined, '', ' \t ']) {
      const fixture = structuredClone(sample);
      if (value === undefined) delete fixture[key].reflection;
      else fixture[key].reflection = value;
      const review = validateSymbolic(JSON.stringify(fixture), target.schema);
      assert.equal(review.schemaValid, value === ' \t '); // minLength alone permits spaces.
      assert.equal(review.conforms, false);
      offlineChecks++;
    }
  }
  const extra = structuredClone(sample);
  extra.abstain.evidence_B = 'bN';
  assert.equal(validateSymbolic(JSON.stringify(extra), target.schema).schemaValid, false);
  assert.equal(validateSymbolic('{', target.schema).schemaValid, false);
  offlineChecks += 2;

  const wire = bytes(body), inputGuard = wire.length + 4096;
  assert(inputGuard <= 8192);
  const reservation = Math.ceil((inputGuard * 10 + body.max_tokens * 32) * 125 / 10000);
  const priorReserved = largeAttempt.capMicroUSD;
  const manifest = {
    version: 'symbolic-anyof-minlength-1', state: 'prepared-not-approved-not-dispatched',
    purpose: 'Observe a complete conforming answer for one small schema, not model quality or full-schema compatibility.',
    method: 'POST', endpoint: large.manifest.endpoint, model: body.model, stream: body.stream,
    approvedCalls: 0, proposedCalls: 1, paidCalls: 0, retries: 0, fallback: false, redirects: false,
    body: {file: 'request-body.json', bytes: wire.length, sha256: sha(wire), encoding: 'exact compact UTF-8 without trailing newline'},
    baseline: {requestSha256: baseline.requestDigest, completedMs: baselineResult.provider.completeMs,
      changes: ['schema name', 'minLength: 1 on reflection in all eight branches']},
    schema: {symbolicObjects: 4, branchesPerObject: 2, realConversations: false, semanticEvaluation: false},
    inputGuard, outputMaximum: body.max_tokens, responseBytesMaximum: baseline.responseBytesMaximum,
    limitsMs: {prepare: 10000, headers: 60000, body: 10000, save: 10000, total: 90000},
    budgetMicroUSD: {currentCap: priorReserved, priorReserved, currentAvailable: 0,
      proposedAdditionalReservation: reservation, proposedCumulativeCap: priorReserved + reservation,
      newlyReserved: 0, previousReservationsRetained: true,
      basis: 'ceil(1.25 * (inputGuard * 0.10 + 512 * 0.32)) in microUSD; estimated, not billed'},
    offlineChecksPassed: offlineChecks,
    resultCriteria: 'HTTP success, finish_reason stop, exact schema validation including minLength, all four requested symbolic decisions, nonblank trimmed text. Preserve any provider rejection; a timeout is inconclusive.',
    limitations: 'A conforming response does not prove the endpoint enforced minLength, that larger schemas work, or why the large request timed out.',
    history: {windowBucharest: '2026-11-04 18:23:46–18:29:46', windowUTC: '2026-11-04 16:23:46–16:29:46',
      localOutcome: 'headers-timeout', providerRequestId: null, providerStatus: null, providerDurationMs: null, providerCostUSD: null,
      attribution: 'No matching record identified; Usage displayed monthly per-model aggregates, and no authenticated logs API credential was available.'}
  };
  return {manifest, wire};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 2, 'offline-only-no-arguments');
  const {manifest, wire} = await assemble();
  await mkdir(OUT);
  await put('request-body.json', wire);
  assert.deepEqual(await readFile(join(OUT, 'request-body.json')), wire);
  await put('manifest.json', JSON.stringify(manifest, null, 2) + '\n');
  console.log(JSON.stringify({directory: OUT, ...manifest}, null, 2));
}
