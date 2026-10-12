import test from 'node:test';
import assert from 'node:assert/strict';
import { clearDialogueOwner, getOwnDialogueAggregate, getOwnDialogueSnapshots,
  publishConfirmedDialogue } from '../../frontend/analysis/analysis-session.runtime.mjs';

const input = (ownerUid, roomId) => ({ ownerUid, roomId, participants: [ownerUid, 'partner'],
  messages: [{ schemaVersion: 2, messageId: 'message-1', kind: 'text', senderId: ownerUid,
    createdAtMs: 1000, text: 'What would you like?' }] });

test('shared local observations are owner-bound, copied on read and erased on account change', () => {
  clearDialogueOwner();
  publishConfirmedDialogue(input('alice', 'room-a'));
  assert.equal(getOwnDialogueSnapshots('alice').length, 1);
  assert.equal(getOwnDialogueAggregate('alice').coverage.rooms, 1);
  assert.equal(getOwnDialogueSnapshots('bob').length, 0);
  assert.equal(getOwnDialogueAggregate('bob'), null);
  const copy = getOwnDialogueSnapshots('alice');
  copy[0].coverage.messages = 999;
  assert.equal(getOwnDialogueSnapshots('alice')[0].coverage.messages, 1);
  publishConfirmedDialogue(input('bob', 'room-b'));
  assert.equal(getOwnDialogueSnapshots('alice').length, 0);
  assert.equal(getOwnDialogueSnapshots('bob').length, 1);
  clearDialogueOwner();
  assert.equal(getOwnDialogueSnapshots('bob').length, 0);
});

test('publishing a newly revealed game replaces the same room snapshot without adding a room', () => {
  clearDialogueOwner();
  const current = input('alice', 'room-a');
  const before = publishConfirmedDialogue({ ...current, events: [] });
  const after = publishConfirmedDialogue({ ...current, events: [{
    id: 'pulse_revealed_round-one', schemaVersion: 2, type: 'pulse_revealed',
    roomId: 'room-a', roundId: 'round-one', sameChoice: true, createdAtMs: 2000,
  }] });
  assert.notEqual(before.sourceRevision, after.sourceRevision);
  assert.equal(getOwnDialogueSnapshots('alice').length, 1);
  assert.equal(getOwnDialogueAggregate('alice').coverage.revealedGames.sharedPulseChoices, 1);
  clearDialogueOwner();
});

test('a server-confirmed message list replaces an unavailable cached read in the same room', () => {
  clearDialogueOwner();
  const current = input('alice', 'room-a');
  const pending = publishConfirmedDialogue({ ...current, messages: null, events: [] });
  assert.equal(pending.coverage.messages, null);
  assert.equal(getOwnDialogueAggregate('alice').coverage.messages, null);
  const ready = publishConfirmedDialogue({ ...current, events: [] });
  assert.notEqual(pending.sourceRevision, ready.sourceRevision);
  assert.equal(getOwnDialogueAggregate('alice').coverage.messages, 1);
  clearDialogueOwner();
});

test('contradictory confirmed messages invalidate the prior room snapshot without crashing chat', () => {
  clearDialogueOwner();
  const current = input('alice', 'room-a');
  publishConfirmedDialogue({ ...current, events: [] });
  const conflicting = { ...current.messages[0], text: 'Contradictory copy' };
  const pending = publishConfirmedDialogue({ ...current,
    messages: [...current.messages, conflicting], events: [] });
  assert.equal(pending.coverage.messages, null);
  assert.equal(pending.coverage.revealedGameStatus, 'unavailable');
  assert.equal(getOwnDialogueAggregate('alice').coverage.messages, null);
  const recovered = publishConfirmedDialogue({ ...current, events: [] });
  assert.equal(recovered.coverage.messages, 1);
  clearDialogueOwner();
});
