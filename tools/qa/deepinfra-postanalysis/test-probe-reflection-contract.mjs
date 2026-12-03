// Offline fixtures only. Never enter the paid path.
import assert from 'node:assert/strict';
import {access} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {assemble} from './prepare-reflection-probe.mjs';
import {RUN, verifyFrozen, assessReflectionProbe} from './probe-reflection-contract.mjs';

const checked = await assemble();
const key = 'unit-not-a-real-credential';
const outcome = (raw, error = null, httpStatus = 200) => ({raw, error, httpStatus, stage: 'body-complete'});

test('read-only preflight verifies the approved bytes or refuses a consumed attempt', async () => {
  const attempted = await access(join(RUN, 'attempt.json')).then(() => true, e => {
    if (e.code === 'ENOENT') return false;
    throw e;
  });
  if (attempted) await assert.rejects(verifyFrozen(), /probe-already-attempted/);
  else {
    const verified = await verifyFrozen();
    assert.deepEqual(verified.bytes, checked.files['request-body.json']);
    assert.equal(verified.manifest.requestBody.sha256, '2a224ddfa57d7ca5232971d972240b7e93cf325c2933e9f906e348e188cadfd5');
    assert.equal(verified.manifest.limitsMs.total, 410000);
    assert.equal(verified.manifest.budgetMicroUSD.requestedCumulativeCap, 1037796);
  }
});

test('a provider schema rejection is preserved exactly, with no decoded or scored cells', () => {
  for (const raw of ['{"error":{"message":"unsupported fixture keyword"}}', 'fixture proxy error']) {
    const result = assessReflectionProbe(outcome(raw, 'provider-http-400', 400), checked, key);
    assert.equal(result.rawEnvelope, raw);
    assert.equal(result.transport.httpStatus, 400);
    assert.equal(result.transport.error, 'provider-http-400');
    assert.equal(result.contract, null);
    assert.equal(result.review, null);
    assert.equal(result.conservativeCostMicroUSD, null);
  }
});

test('literal and JSON-escaped credential echoes are not saved', () => {
  for (const raw of [key, JSON.stringify({error: key}).replace(key, '\\u0075' + key.slice(1))]) {
    assert.equal(assessReflectionProbe(outcome(raw, 'provider-http-400', 400), checked, key).rawEnvelope, null);
  }
});

function envelope(content, finish_reason = 'stop') {
  return JSON.stringify({model: checked.manifest.model, choices: [{finish_reason, message: {content}}],
    usage: {prompt_tokens: 100, completion_tokens: 50, estimated_cost: .000026}});
}

test('completed valid output records agreement but does not manufacture manual judgments', () => {
  const targets = Object.fromEntries(checked.prepared.targets.map(t => [t.id, {centers: Object.fromEntries(
    Object.keys(checked.prepared.schema.properties.targets.properties[t.id].properties.centers.properties)
      .map(c => [c, {decision: 'abstain_no_opportunity', reflection: 'Explicație fictivă pentru testul mecanic.',
        missing: 'În acest test nu este disponibilă o judecată semantică.'}]))}]));
  const result = assessReflectionProbe(outcome(envelope(JSON.stringify({targets}))), checked, key);
  assert.equal(result.contract.status, 'complete');
  assert.equal(result.review.totals.technicallyValid, 72);
  assert.equal(result.review.totals.verdictCorrect, 28);
  assert.equal(result.review.totals.integrallyCorrect, 0);
  assert.equal(result.review.totals.integralUndecided, 28);
  assert.equal(result.manualSemanticReview, 'pending-not-a-semantic-score');
  assert.equal(result.conservativeCostMicroUSD, 26);
});

test('incomplete output keeps usage but is not semantic failure; timeout keeps cost unknown', () => {
  const incomplete = assessReflectionProbe(outcome(envelope('{', 'length')), checked, key);
  assert.equal(incomplete.contract.status, 'incomplete');
  assert.equal(incomplete.review.totals.technicallyRejected, 72);
  assert.equal(incomplete.review.totals.behaviorOmissions, 0);
  assert.equal(incomplete.conservativeCostMicroUSD, 26);
  const timeout = assessReflectionProbe({raw: null, httpStatus: null, error: 'headers-timeout'}, checked, key);
  assert.equal(timeout.conservativeCostMicroUSD, null);
  assert.equal(timeout.review, null);
});
