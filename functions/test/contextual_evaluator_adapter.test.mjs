import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateContextualCandidates } from '../../frontend/analysis/contextual-evaluator.mjs';

function sample() {
  return { roomId: 'room-1', ownerUid: 'alice', participants: ['alice', 'bob'],
    consent: { serverConfirmed: true, roomId: 'room-1', participants: ['alice', 'bob'],
      analysisConsent: { schemaVersion: 1, revision: 2, grants: { alice: true, bob: true } } },
    events: [], messages: [
      { schemaVersion: 2, kind: 'text', messageId: 'm1', senderId: 'alice',
        text: 'Cum a fost pentru tine filmul despre care am vorbit ieri?', createdAtMs: 1000, revision: 1 },
      { schemaVersion: 2, kind: 'text', messageId: 'm2', senderId: 'bob',
        text: 'A fost bun pentru mine, dar nu am inteles finalul filmului.', createdAtMs: 2000, revision: 1 },
    ] };
}

test('candidate evaluator needs both participants consent and a local provider', async () => {
  const input = sample();
  const unavailable = await evaluateContextualCandidates(input);
  assert.equal(unavailable.status, 'model-unavailable');
  assert.equal(unavailable.dimensions.every(item => item.value === null), true);
  input.consent.analysisConsent.grants.bob = false;
  let called = false;
  const denied = await evaluateContextualCandidates(input, { version: 'test',
    evaluateBatch: () => { called = true; return []; } });
  assert.equal(denied.status, 'no-consent');
  assert.equal(called, false);
});

test('local, cached or unrelated consent cannot launch an evaluator', async () => {
  for (const consent of [
    { alice: true, bob: true },
    { ...sample().consent, serverConfirmed: false },
    { ...sample().consent, roomId: 'another-room' },
  ]) {
    let called = false;
    const result = await evaluateContextualCandidates({ ...sample(), consent }, { version: 'test',
      evaluateBatch: () => { called = true; return []; } });
    assert.equal(result.status, 'no-consent');
    assert.equal(called, false);
  }
});

test('unavailable confirmed messages are not treated as an empty analyzed room', async () => {
  const result = await evaluateContextualCandidates({ ...sample(), messages: null }, { version: 'test',
    evaluateBatch: () => { throw new Error('must not run'); } });
  assert.equal(result.status, 'source-unavailable');
  assert.equal(result.dimensions.every(item => item.value === null), true);
});

test('attributed candidate references stay in the room and never become a score', async () => {
  const input = sample();
  const result = await evaluateContextualCandidates(input, { version: 'test-local-1',
    async evaluateBatch({ opportunities }) {
      assert.equal(opportunities.length, 1);
      return [{ dimensionId: 'listening', opportunityId: opportunities[0].id,
        actorUid: 'bob', label: 'support', evidenceMessageIds: ['m1', 'm2'],
        reason: 'text-must-not-be-retained' }];
    } });
  assert.equal(result.status, 'candidate-only');
  assert.equal(result.coverage.evaluableOpportunities, 1);
  assert.equal(result.dimensions.every(item => item.value === null), true);
  assert.equal(JSON.stringify(result).includes('text-must-not-be-retained'), false);
  assert.equal(JSON.stringify(result).includes('finalul filmului'), false);
});

test('foreign evidence and forged actor invalidate the entire candidate batch', async () => {
  const input = sample();
  for (const item of [
    { actorUid: 'bob', evidenceMessageIds: ['other-room-message'] },
    { actorUid: 'mallory', evidenceMessageIds: ['m1'] },
  ]) {
    await assert.rejects(evaluateContextualCandidates(input, { version: 'test',
      async evaluateBatch({ opportunities }) { return [{ dimensionId: 'clarity',
        opportunityId: opportunities[0].id, label: 'support', ...item }]; } }),
    /invalid-contextual-prediction/);
  }
});

test('editing a confirmed message changes the source revision', async () => {
  const first = await evaluateContextualCandidates(sample());
  const edited = sample(); edited.messages[1].text = 'Am înteles finalul după ce mi-ai explicat.';
  edited.messages[1].revision = 2;
  const second = await evaluateContextualCandidates(edited);
  assert.notEqual(first.sourceRevision, second.sourceRevision);
});
