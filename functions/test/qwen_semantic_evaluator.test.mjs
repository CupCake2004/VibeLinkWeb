import test from 'node:test';
import assert from 'node:assert/strict';
import {
  continuityCandidates,
  localQwenPilotRequested,
  QWEN_CANDIDATE_VERSION,
} from '../../frontend/analysis/qwen-semantic-evaluator.mjs';

const location = (hostname, search) => ({ hostname, search });
const opportunity = {
  id: 'reply:m1:m2',
  priorText: 'Îmi plac filmele de aventură',
  replyText: 'Și mie îmi plac poveștile de aventură',
  evidenceMessageIds: ['m1', 'm2'],
};
const abstain = {
  dimensionId: 'continuity', opportunityId: opportunity.id,
  actorUid: 'u2', label: 'abstain', evidenceMessageIds: [],
};

test('Qwen loads only in the local V2 pilot with explicit semantic opt-in', () => {
  assert.match(QWEN_CANDIDATE_VERSION, /candidate/);
  assert.equal(localQwenPilotRequested(location('127.0.0.1', '?conversationV2Pilot=1&semanticModel=qwen')), true);
  assert.equal(localQwenPilotRequested(location('localhost', '?conversationV2Pilot=1&semanticModel=qwen')), true);
  assert.equal(localQwenPilotRequested(location('vibelink.app', '?conversationV2Pilot=1&semanticModel=qwen')), false);
  assert.equal(localQwenPilotRequested(location('127.0.0.1', '?semanticModel=qwen')), false);
  assert.equal(localQwenPilotRequested(location('127.0.0.1', '?conversationV2Pilot=1')), false);
});

test('similarity can only produce an unvalidated topical continuity candidate', () => {
  const result = continuityCandidates([abstain], [opportunity], [0.9]);
  assert.equal(result[0].label, 'support');
  assert.deepEqual(result[0].evidenceMessageIds, ['m1', 'm2']);
  assert.equal(continuityCandidates([abstain], [opportunity], [0.2])[0].label, 'abstain');
  assert.throws(() => continuityCandidates([abstain], [opportunity], [Number.NaN]), TypeError);
});

test('semantic similarity never changes unrelated directions or negative evidence', () => {
  const negative = { ...abstain, label: 'counter', evidenceMessageIds: ['m1', 'm2'] };
  const listening = { ...abstain, dimensionId: 'listening' };
  assert.deepEqual(continuityCandidates([negative, listening], [opportunity], [0.99]), [negative, listening]);
});
