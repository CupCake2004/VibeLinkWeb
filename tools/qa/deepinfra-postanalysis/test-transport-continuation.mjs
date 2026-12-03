// Offline only. The HTTP adapter is replaced by in-memory streams for every transport test.
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import test from 'node:test';
import {verify, receive, assess} from './probe-transport-continuation.mjs';

const checked = await verify();
const key = 'unit-not-a-real-credential';
const opts = {headerMs: 250, bodyMs: 250};

function simulated(onEnd) {
  const seen = {calls: 0, requestDestroyed: false, responseDestroyed: false};
  const request = (url, options, respond) => {
    seen.calls++;
    assert.equal(url, checked.manifest.endpoint);
    assert.equal(options.method, 'POST');
    assert.equal(options.agent, false);
    assert.equal(options.rejectUnauthorized, true);
    assert.equal(options.headers['Content-Length'], checked.bytes.length);
    const req = new EventEmitter();
    req.destroy = () => { seen.requestDestroyed = true; };
    req.end = bytes => {
      assert.deepEqual(bytes, checked.bytes);
      req.emit('finish');
      onEnd((statusCode = 200) => {
        const res = new EventEmitter();
        Object.assign(res, {statusCode, headers: {'x-request-id': 'test-header-id'}, complete: false,
          destroy() { seen.responseDestroyed = true; }});
        respond(res);
        return res;
      });
    };
    return req;
  };
  return {seen, request};
}
const run = (sim, extra = {}) => receive(checked.bytes, key, {...opts, request: sim.request, ...extra});

test('frozen bytes and original reservation match the approved one-request manifest', () => {
  assert.equal(checked.bytes.length, 77094);
  assert.equal(checked.manifest.schemaBytes, 68446);
  assert.equal(checked.manifest.stream, false);
  assert.equal(checked.manifest.plannedCells, 72);
  const {priorReserved, newReservation, cumulativeCap} = checked.manifest.budgetMicroUSD;
  assert.equal(priorReserved + newReservation, cumulativeCap);
  assert.equal(cumulativeCap, 1020754);
});

test('header deadline aborts once, without status, usage or retry', async () => {
  const sim = simulated(() => {});
  const r = await run(sim, {headerMs: 20});
  assert.equal(r.error, 'headers-timeout');
  assert.equal(r.stage, 'awaiting-headers');
  assert.equal(r.httpStatus, null);
  assert.equal(r.timing.headersMs, null);
  assert.equal(assess(r, checked, key).conservativeCostMicroUSD, null);
  assert.equal(sim.seen.calls, 1);
  assert.equal(sim.seen.requestDestroyed, true);
});

test('body deadline keeps status and byte count, not a fabricated complete envelope', async () => {
  const sim = simulated(respond => { const res = respond(); res.emit('data', Buffer.from('{')); });
  const r = await run(sim, {bodyMs: 20});
  assert.equal(r.error, 'body-timeout');
  assert.equal(r.httpStatus, 200);
  assert.equal(r.requestId, 'test-header-id');
  assert.equal(r.stage, 'receiving-body');
  assert.equal(r.receivedBytes, 1);
  assert.equal(r.raw, null);
  assert.equal(r.timing.bodyCompleteMs, null);
  assert.equal(sim.seen.calls, 1);
  assert.equal(sim.seen.responseDestroyed, true);
});

test('outer deadline wins and an expired budget never starts the request', async () => {
  const sim = simulated(() => {});
  const r = await run(sim, {networkUntil: performance.now() - 1});
  assert.equal(r.error, 'headers-timeout');
  assert.equal(sim.seen.calls, 0);
  const stalled = simulated(respond => { respond(); });
  const b = await run(stalled, {networkUntil: performance.now() + 40});
  assert.equal(b.error, 'body-timeout');
  assert.equal(stalled.seen.calls, 1);
});

test('redirect is recorded, never followed; truncated and oversized bodies are rejected', async () => {
  const redirect = simulated(respond => { const res = respond(302); res.complete = true; res.emit('end'); });
  assert.equal((await run(redirect)).error, 'provider-http-302');
  assert.equal(redirect.seen.calls, 1);
  const partial = simulated(respond => respond().emit('close'));
  assert.equal((await run(partial)).error, 'body-truncated');
  const large = simulated(respond => respond().emit('data', Buffer.alloc(33)));
  assert.equal((await run(large, {maxBytes: 32})).error, 'response-too-large');
});

const envelope = (content, finish_reason = 'stop') => JSON.stringify({id: 'test-envelope-id',
  model: checked.manifest.model, usage: {prompt_tokens: 100, completion_tokens: 50, estimated_cost: .000026},
  choices: [{finish_reason, message: {content}}]});

test('completed HTTP is measured separately from contract and semantic correctness', async () => {
  const wire = envelope('{}');
  const sim = simulated(respond => {
    const res = respond();
    res.emit('data', Buffer.from(wire));
    res.complete = true;
    res.emit('end');
  });
  const r = await run(sim);
  assert.equal(r.stage, 'body-complete');
  assert.ok(r.timing.headersMs <= r.timing.firstBodyByteMs);
  assert.ok(r.timing.firstBodyByteMs <= r.timing.bodyCompleteMs);
  const receipt = assess(r, checked, key);
  assert.equal(receipt.contract.status, 'invalid');
  assert.equal(receipt.semantic.comparableCells, 0);
  assert.equal(receipt.conservativeCostMicroUSD, 26);
  assert.equal(receipt.actualChargeUSD, null);
  assert.equal(receipt.responseId, 'test-envelope-id');
});

test('incomplete generation preserves known metering but does not score labels', () => {
  const r = assess({raw: envelope('{', 'length'), httpStatus: 200, error: null}, checked, key);
  assert.equal(r.contract.status, 'incomplete');
  assert.equal(r.semantic.status, 'not-measured');
  assert.equal(r.conservativeCostMicroUSD, 26);
});

test('structurally valid fixture still labels evidence/interpretation review pending', () => {
  const targets = Object.fromEntries(checked.prepared.targets.map(t => [t.id, {
    centers: Object.fromEntries(Object.keys(checked.prepared.schema.properties.targets.properties[t.id].properties.centers.properties)
      .map(c => [c, {decision: !t.A.length && ['continuity','listening'].includes(c) ? 'abstain_no_opportunity' : 'abstain_insufficient_evidence',
        reflection: 'Test mecanic.', missing: 'Nu există o predicție semantică în test.'}]))
  }]));
  const r = assess({raw: envelope(JSON.stringify({targets})), httpStatus: 200, error: null}, checked, key);
  assert.equal(r.contract.status, 'complete');
  assert.equal(r.semantic.comparableCells, 72);
  assert.equal(r.semantic.status, 'label-comparison-only-evidence-and-explanations-pending');
  assert.equal(r.productScoresEnabled, false);
});

test('credential echoes are not persisted, including JSON-escaped characters', () => {
  const raw = envelope(key).replace(key, '\\u0075' + key.slice(1));
  const r = assess({raw, httpStatus: 200, error: null}, checked, key);
  assert.equal(r.rawEnvelope, null);
  assert.equal(r.transport.error, 'credential-echo-withheld');
});
