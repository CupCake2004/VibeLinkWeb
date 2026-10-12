'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildInteractionSummary, buildConversationOverview } = require('../conversation.analysis');

test('chat and Analytics use the same factual interaction projection', () => {
  const room = { schemaVersion: 2, status: 'ended', participants: ['alice', 'bob'],
    messageCount: 12, promptCount: 2, completedPulseCount: 5, sharedPulseChoiceCount: 3,
    guessCompletedCount: 2, guessFirstTryCount: 1, guessAfterHintCount: 1 };
  const chat = buildInteractionSummary([room]);
  const analytics = buildConversationOverview('alice', [room], 1);
  assert.deepEqual(analytics.interaction, chat);
  assert.equal(chat.coverage.sharedChoices, 3);
  assert.equal(chat.coverage.discoveryRounds, 2);
  assert.equal(chat.compatibility, null);
  assert.equal(chat.similarity, null);
});

test('missing data stays missing rather than becoming a zero-quality judgment', () => {
  const empty = buildInteractionSummary([]);
  assert.equal(empty.status, 'not-enough-data');
  assert.equal(empty.compatibility, null);
  const duplicate = buildInteractionSummary([{ messageCount: -3, completedPulseCount: '4' }]);
  assert.equal(duplicate.coverage.messages, 0);
  assert.equal(duplicate.coverage.answeredTogether, 0);
});
