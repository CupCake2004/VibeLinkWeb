import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateContextualCandidates } from '../../frontend/analysis/contextual-evaluator.mjs';
import { localSemanticEvaluator } from '../../frontend/analysis/local-semantic-evaluator.mjs';
import { clearContextualOwner, clearContextualRoom, getOwnContextualCandidates,
  publishContextualCandidates } from '../../frontend/analysis/contextual-session.runtime.mjs';
import { runLocalContextualEvaluation } from '../../tools/qa/run-local-contextual-eval.mjs';

function room(priorText, replyText) {
  return { roomId: 'room-1', ownerUid: 'alice', participants: ['alice', 'bob'], events: [],
    consent: { serverConfirmed: true, roomId: 'room-1', participants: ['alice', 'bob'],
      analysisConsent: { schemaVersion: 1, revision: 2, grants: { alice: true, bob: true } } },
    messages: [
      { schemaVersion: 2, kind: 'text', messageId: 'm1', senderId: 'alice',
        text: priorText, createdAtMs: 1000, revision: 1 },
      { schemaVersion: 2, kind: 'text', messageId: 'm2', senderId: 'bob',
        text: replyText, createdAtMs: 2000, revision: 1 },
    ] };
}
const label = (result, dimension) => result.annotations.find(item => item.dimensionId === dimension)?.label;

test('Romanian clarification is attributed while structural centers abstain', async () => {
  const result = await evaluateContextualCandidates(room(
    'Nu am înțeles filmul despre care vorbești, poți să explici finalul?',
    'Vreau să spun că finalul filmului este deschis deoarece personajul a plecat.'), localSemanticEvaluator);
  assert.equal(result.status, 'candidate-only');
  assert.equal(label(result, 'repair'), 'support');
  assert.equal(label(result, 'clarity'), 'support');
  assert.equal(label(result, 'reciprocity'), 'abstain');
  assert.equal(label(result, 'rhythm'), 'abstain');
  assert.deepEqual(result.annotations.find(item => item.dimensionId === 'repair').evidenceMessageIds, ['m1', 'm2']);
  assert.equal(result.dimensions.every(item => item.value === null), true);
  assert.equal(JSON.stringify(result).includes('personajul'), false);
});

test('English disagreement does not become a negative listening judgment', async () => {
  const result = await evaluateContextualCandidates(room(
    'What kind of movie do you like and why do you like it?',
    'I do not like this movie because the ending makes no sense to me.'), localSemanticEvaluator);
  assert.equal(result.coverage.evaluableOpportunities, 1);
  assert.equal(label(result, 'listening'), 'support');
  assert.equal(label(result, 'clarity'), 'support');
  assert.equal(result.annotations.some(item => item.label === 'counter'), false);
});

test('explicit refusal can contradict a clarification opportunity', async () => {
  const result = await evaluateContextualCandidates(room(
    'I did not understand what you meant, can you explain what happened?',
    'I will not explain what happened because I refuse to clarify the story.'), localSemanticEvaluator);
  assert.equal(label(result, 'repair'), 'counter');
});

test('unknown language and missing mutual consent never produce semantic evidence', async () => {
  const unknown = await evaluateContextualCandidates(room('Hi?', 'Okay!'), localSemanticEvaluator);
  assert.equal(unknown.coverage.evaluableOpportunities, 0);
  assert.deepEqual(unknown.annotations, []);
  const denied = room('Can you explain what happened to the movie?', 'I meant the movie ended because it was late.');
  denied.consent.analysisConsent.grants.bob = false;
  const result = await evaluateContextualCandidates(denied, localSemanticEvaluator);
  assert.equal(result.status, 'no-consent');
  assert.deepEqual(result.annotations, []);
});

test('candidate cache is owner-bound, cleared on revocation and never holds stale edits', async () => {
  clearContextualOwner();
  const first = room('Can you explain what happened to the movie?',
    'I meant the movie ended because the story had finished.');
  const pending = publishContextualCandidates(first);
  const edited = structuredClone(first);
  edited.messages[1].text = 'I meant the movie ended because the story had finished yesterday.';
  edited.messages[1].revision = 2;
  const latest = publishContextualCandidates(edited);
  assert.equal(await pending, null);
  assert.equal((await latest).status, 'candidate-only');
  assert.equal(getOwnContextualCandidates('alice', 'room-1').sourceRevision,
    (await evaluateContextualCandidates(edited, localSemanticEvaluator)).sourceRevision);
  assert.equal(getOwnContextualCandidates('bob', 'room-1'), null);
  clearContextualRoom('alice', 'room-1');
  assert.equal(getOwnContextualCandidates('alice', 'room-1'), null);
  clearContextualOwner();
});

test('private benchmark runner reports only metrics and cannot unlock scores with tiny samples', async () => {
  const report = await runLocalContextualEvaluation([{
    id: 'case-1', language: 'en', dimension: 'repair',
    priorText: 'I did not understand what you meant, can you explain the movie?',
    replyText: 'I meant the movie ended because the character had to leave.',
    eligibleEvidenceIds: ['m1', 'm2'], gold: { label: 'support', evidenceIds: ['m1', 'm2'] },
  }]);
  assert.equal(report.readyForRoEnScores, false);
  assert.equal(report.byLanguage.en.centers.repair.cases, 1);
  assert.equal(JSON.stringify(report).includes('character'), false);
});
