import test from 'node:test';
import assert from 'node:assert/strict';
import { projectRevealedGameEvents } from '../../frontend/analysis/revealed-game-events.mjs';
import { aggregateOwnDialogue, observeConfirmedDialogue } from '../../frontend/analysis/dialogue-observations.mjs';

const scope = { roomId: 'room-one', participants: ['alice', 'bob'] };
const pulse = { id: 'pulse_revealed_round-one', schemaVersion: 2, type: 'pulse_revealed',
  roomId: scope.roomId, roundId: 'round-one', sameChoice: false, questionId: 'sport', createdAtMs: 1000 };
const guess = { id: 'guess_revealed_game-one', schemaVersion: 2, type: 'guess_revealed',
  roomId: scope.roomId, gameId: 'game-one', actorUid: 'alice', ownerUid: 'bob',
  outcome: 'after_hint', attemptCount: 2, hintUsed: true, questionId: 'music',
  answerId: 'secret-answer', createdAtMs: 2000 };
const observe = events => observeConfirmedDialogue({ ...scope, ownerUid: 'alice', messages: [], events });

test('only server reveal events count; hidden attempts and answer IDs never enter observations', () => {
  const hidden = { ...guess, id: 'guess_attempt_game-one_1', type: 'guess_attempt', correct: true };
  const before = projectRevealedGameEvents({ ...scope, events: [hidden] });
  assert.equal(before.coverage.completedDiscoveryRounds, 0);
  const after = projectRevealedGameEvents({ ...scope, events: [hidden, pulse, guess] });
  assert.deepEqual([after.coverage.completedPulseRounds, after.coverage.sharedPulseChoices,
    after.coverage.completedDiscoveryRounds, after.coverage.afterHintDiscoveries], [1, 0, 1, 1]);
  assert.equal(after.coverage.byOwner.bob.afterHintDiscoveries, 1);
  assert.equal(after.coverage.byOwner.alice.afterHintDiscoveries, 0);
  assert.equal(after.observations.length, 2);
  assert.doesNotMatch(JSON.stringify(after), /secret-answer|music|sport|guess_attempt/);
  assert.deepEqual(projectRevealedGameEvents({ ...scope, events: [guess, pulse, pulse] }), after);
  assert(after.observations.every(item => item.evidenceMessageIds.length === 0));
});

test('invalid and conflicting reveal data abstain instead of inventing a count', () => {
  assert.equal(projectRevealedGameEvents(scope).status, 'unavailable');
  assert.equal(projectRevealedGameEvents({ ...scope, events: [] }).coverage.completedPulseRounds, 0);
  assert.equal(projectRevealedGameEvents({ ...scope, events: [
    { ...guess, actorUid: 'bob' }, { ...guess, outcome: 'second_try' },
  ] }).status, 'invalid');
  const conflicting = projectRevealedGameEvents({ ...scope, events: [pulse,
    { ...pulse, id: 'another-id', sameChoice: true }] });
  assert.equal(conflicting.status, 'conflict');
  assert.equal(conflicting.coverage, null);
  assert.equal(projectRevealedGameEvents({ ...scope, events: [
    { ...guess, outcome: 'second_try', hintUsed: true },
  ] }).coverage, null);
});

test('reveal changes the local revision; aggregates refuse partial game-event coverage', () => {
  const unknown = observe(null), empty = observe([]), revealed = observe([pulse, guess]);
  assert.notEqual(unknown.sourceRevision, empty.sourceRevision);
  assert.notEqual(empty.sourceRevision, revealed.sourceRevision);
  assert.notEqual(revealed.sourceRevision, observe([{ ...pulse, sameChoice: true }, guess]).sourceRevision);
  assert.equal(revealed.coverage.revealedGameStatus, 'ready');
  assert.equal(revealed.coverage.revealedGames.completedDiscoveryRounds, 1);
  assert(revealed.dimensions.every(item => item.value === null));
  const secondUnknown = observeConfirmedDialogue({ ...scope, roomId: 'room-two',
    ownerUid: 'alice', messages: [] });
  const partial = aggregateOwnDialogue('alice', [revealed, secondUnknown]);
  assert.equal(partial.coverage.revealedGameRoomsReady, 1);
  assert.equal(partial.coverage.revealedGames, null);
  assert.equal(partial.status, 'incomplete');
  assert.deepEqual(aggregateOwnDialogue('alice', [revealed]).coverage.revealedGames,
    { completedPulseRounds: 1, sharedPulseChoices: 0, completedDiscoveryRounds: 1,
      firstTryDiscoveries: 0, afterHintDiscoveries: 1 });
});
