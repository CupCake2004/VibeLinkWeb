// All fixtures are local; no test enters the paid mode.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {access, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {RUN, assemble, verifyFrozen, verifyApproval, assessCompatible} from './probe-reflection-full-compatible.mjs';

const checked = await assemble();
const original = JSON.parse(await readFile('output/private-evaluation/2026-11-02-postanalysis-flow-2/job.json', 'utf8'));
const v2 = JSON.parse(await readFile('output/private-evaluation/2026-11-04-postanalysis-branched-2-probe-1/request-body.json', 'utf8'));
const manifest = checked.manifest;
const key = 'unit-not-a-real-credential';

test('only response_format changes from the explicit v2 prompt; exact prior wire schema and 72 cells', () => {
  const body = JSON.parse(checked.files['request-body.json']);
  assert.deepEqual(body.response_format, original.body.response_format);
  assert.deepEqual({...body, response_format: v2.response_format}, v2);
  assert(!JSON.stringify(body.response_format).includes('"minLength"'));
  assert.match(body.messages[0].content, /EACH cell of ALL six centers/);
  assert.match(body.messages[0].content, /supplied conversation language/);
  assert.equal(JSON.parse(body.messages[1].content).language, 'ro');
  assert.deepEqual(checked.references, original.references);
  assert.equal(checked.references.length, 72);
  assert.equal(manifest.limitsMs.total, 410000);
});

test('stored bytes match the hash; an existing receipt prevents a second dispatch', async () => {
  const attempted = await access(join(RUN, 'attempt.json')).then(() => true, error => {
    if (error.code === 'ENOENT') return false;
    throw error;
  });
  if (attempted) await assert.rejects(verifyFrozen(), /probe-already-attempted/);
  else {
    const frozen = await verifyFrozen();
    assert.equal(createHash('sha256').update(frozen.bytes).digest('hex'), manifest.requestBody.sha256);
    assert.deepEqual(frozen.bytes, checked.files['request-body.json']);
  }
});

test('launch requires both exact hash and the new cap; prior reservations are retained', () => {
  const {priorReserved, requestedReservation, requestedCumulativeCap} = manifest.budgetMicroUSD;
  assert.equal(priorReserved, 1037796);
  assert.equal(priorReserved + requestedReservation, requestedCumulativeCap);
  const args = ['--paid-qa', '--sha256=' + manifest.requestBody.sha256, '--cap-micro-usd=' + requestedCumulativeCap];
  verifyApproval(args, manifest);
  assert.throws(() => verifyApproval(args.slice(0, 2), manifest), /exact-hash-and-cap/);
  assert.throws(() => verifyApproval([...args.slice(0, 2), '--cap-micro-usd=' + priorReserved], manifest), /exact-hash-and-cap/);
  assert.throws(() => verifyApproval([args[0], '--sha256=changed', args[2]], manifest), /exact-hash-and-cap/);
});

test('same wire schema allows empty strings but local v2 refuses them without counting semantic errors', () => {
  const saved = JSON.parse(original.body.messages[1].content);
  const schema = original.body.response_format.json_schema.schema;
  const targets = Object.fromEntries(saved.targets.map(t => [t.id, {centers: Object.fromEntries(
    Object.keys(schema.properties.targets.properties[t.id].properties.centers.properties)
      .map(c => [c, {decision: 'abstain_no_opportunity', reflection: '', missing: 'Lipsește un context în exemplul de test.'}]))}]));
  const raw = JSON.stringify({model: manifest.model, choices: [{finish_reason: 'stop', message: {content: JSON.stringify({targets})}}]});
  const r = assessCompatible({raw, error: null, httpStatus: 200}, checked, key);
  assert.equal(r.contract.status, 'invalid');
  assert.equal(r.review.totals.technicallyRejected, 72);
  assert(r.review.rows.every(row => row.prediction === null && row.verdictCorrect === null && row.behaviorOmitted === null));
});

test('timeout is not measured; a rejection retains its error and the revised metering guard', () => {
  const timeout = assessCompatible({raw: null, error: 'headers-timeout', httpStatus: null}, checked, key);
  assert.equal(timeout.review, null);
  assert.equal(timeout.conservativeCostMicroUSD, null);
  const raw = JSON.stringify({error: {message: 'fixture'}, usage: {prompt_tokens: 100, completion_tokens: 50,
    estimated_cost: (manifest.budgetMicroUSD.requestedReservation + 1) / 1e6}});
  const rejected = assessCompatible({raw, error: 'provider-http-400', httpStatus: 400}, checked, key);
  assert.equal(rejected.rawEnvelope, raw);
  assert.equal(rejected.review, null);
  assert.equal(rejected.outsideReservation, true);
});
