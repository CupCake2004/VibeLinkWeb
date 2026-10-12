import test from 'node:test';
import assert from 'node:assert/strict';
import { CENTER_IDS, detectMessageLanguage, surfaceDialogueActs, jaccardKnown, medianAndIqr,
  recencyWeight, languageStyleMatching, aggregateOwnDialogue,
  observeConfirmedDialogue } from '../../frontend/analysis/dialogue-observations.mjs';

const base = (messages, extra = {}) => ({ roomId: 'room-owned', ownerUid: 'alice',
  participants: ['alice', 'bob'], messages, ...extra });
const message = (id, senderId, text, createdAtMs, extra = {}) => ({ schemaVersion: 2,
  kind: 'text', messageId: id, senderId, text, createdAtMs, ...extra });

test('Romanian, English, mixed and unknown messages are distinguished without using UI locale', () => {
  assert.equal(detectMessageLanguage('Ce faci acum? Vreau să discutăm.'), 'ro');
  assert.equal(detectMessageLanguage('What would you like to discuss?'), 'en');
  assert.equal(detectMessageLanguage('Vreau să discutăm about what you like.'), 'mixed');
  assert.equal(detectMessageLanguage('👍'), 'unknown');
});

test('surface dialogue acts recognize explicit RO/EN cues but never assert successful understanding', () => {
  assert.deepEqual(surfaceDialogueActs('Ce vrei să spui? Mulțumesc!'),
    ['question_marker', 'clarification_request_candidate', 'thanks_marker']);
  assert.deepEqual(surfaceDialogueActs('Could you clarify what you mean? Thanks.'),
    ['question_marker', 'clarification_request_candidate', 'thanks_marker']);
  assert.deepEqual(surfaceDialogueActs('Nu chiar.'), []);
});

test('only confirmed participant text contributes, retries and system prompts do not multiply evidence', () => {
  const a = message('a', 'alice', 'What would you like to try?', 1000);
  const b = message('b', 'bob', 'Vreau să încerc ceva nou.', 2500);
  const input = [a, a, b, message('c', 'mallory', 'Anything', 3000),
    { ...message('d', 'alice', 'Ignored', 3200), kind: 'conversation_prompt' },
    { ...message('e', 'alice', 'Deleted', 3300), deletedAtMs: 3400 },
    { ...message('f', 'alice', 'Unconfirmed', 3500), schemaVersion: 1 }];
  const snapshot = observeConfirmedDialogue(base(input));
  assert.equal(snapshot.coverage.messages, 2);
  assert.equal(snapshot.coverage.turns, 2);
  assert.equal(snapshot.coverage.questionMarkers, 1);
  assert.equal(snapshot.coverage.questionsFollowedByTurn, 1);
  assert.equal(snapshot.coverage.activeTurnTransitions, 1);
  assert.deepEqual(snapshot.coverage.activeReplyTiming, { medianMs: 1500, iqrMs: null, samples: 1 });
  assert.equal(snapshot.observations.length, 2);
  assert.equal(snapshot.observations[1].actorUid, 'bob');
  assert.equal(snapshot.dimensions.length, CENTER_IDS.length);
  assert(snapshot.dimensions.every(center => center.value === null));
  assert.doesNotMatch(JSON.stringify(snapshot), /What would|Vreau să|Anything|Unconfirmed/);
  assert.deepEqual(observeConfirmedDialogue(base([...input].reverse())), snapshot);
});

test('a later message after an inactive gap does not count as a question follow-up', () => {
  const gap = 31 * 60 * 1000;
  const snapshot = observeConfirmedDialogue(base([
    message('a', 'alice', 'What would you like to do?', 1000),
    message('b', 'bob', 'I am here now.', 1000 + gap),
  ]));
  assert.equal(snapshot.coverage.turns, 2);
  assert.equal(snapshot.coverage.questionMarkers, 1);
  assert.equal(snapshot.coverage.questionsFollowedByTurn, 0);
  assert.equal(snapshot.coverage.activeTurnTransitions, 0);
  assert.equal(snapshot.coverage.activeReplyTiming, null);
});

test('message edits change cache revision; silence and one-sided messages do not invent a quality score', () => {
  const original = [message('a', 'alice', 'How are you?', 1000), message('b', 'alice', 'Are you there?', 2000)];
  const first = observeConfirmedDialogue(base(original));
  const edited = observeConfirmedDialogue(base([...original,
    message('b', 'alice', 'Could we talk tomorrow?', 2000, { revision: 2 })]));
  assert.notEqual(first.sourceRevision, edited.sourceRevision);
  const retimed = observeConfirmedDialogue(base([
    message('a', 'alice', 'How are you?', 1500), original[1],
  ]));
  assert.notEqual(first.sourceRevision, retimed.sourceRevision);
  assert.equal(first.coverage.turns, 1);
  assert.equal(first.coverage.activeReplyTiming, null);
  assert(first.dimensions.every(center => center.value === null));
  assert.throws(() => observeConfirmedDialogue(base(original, { ownerUid: 'mallory' })), TypeError);
});

test('a newer tombstone invalidates every older copy of that message regardless of input order', () => {
  const old = message('a', 'alice', 'How are you?', 1000, { revision: 1 });
  const deleted = message('a', 'alice', '', 1000, { revision: 2, deletedAtMs: 2000 });
  const live = observeConfirmedDialogue(base([old]));
  const after = observeConfirmedDialogue(base([old, deleted]));
  assert.equal(after.coverage.messages, 0);
  assert.equal(after.coverage.turns, 0);
  assert.notEqual(after.sourceRevision, live.sourceRevision);
  assert.deepEqual(observeConfirmedDialogue(base([deleted, old])), after);
});

test('conflicting copies of a confirmed message fail closed instead of depending on input order', () => {
  const original = message('a', 'alice', 'How are you?', 1000, { revision: 1 });
  const conflicting = { ...original, text: 'Something else' };
  assert.throws(() => observeConfirmedDialogue(base([original, conflicting])),
    /conflicting-message-revision/);
  assert.throws(() => observeConfirmedDialogue(base([conflicting, original])),
    /conflicting-message-revision/);
  assert.throws(() => observeConfirmedDialogue(base([original,
    { ...original, senderId: 'bob', revision: 2 }])), /conflicting-message-revision/);
});

test('known-choice overlap and reply timing remain descriptors, not compatibility scores', () => {
  assert.equal(jaccardKnown([], []), null);
  assert.equal(jaccardKnown([], ['music']), null);
  assert.equal(jaccardKnown(['music', 'hiking'], ['music', 'reading']), 1 / 3);
  assert.deepEqual(medianAndIqr([500, 100, 300, 200, 400, -2, NaN]),
    { medianMs: 300, iqrMs: 300, samples: 5 });
});

test('recency and style primitives abstain without a supported language window', () => {
  assert.equal(recencyWeight(1000, 1000), 0.5);
  assert.throws(() => recencyWeight(-1, 1000), RangeError);
  assert.equal(languageStyleMatching({ language: 'ro', tokens: 20, categories: {} },
    { language: 'ro', tokens: 20, categories: {} }), null);
  assert.equal(languageStyleMatching({ language: 'ro', tokens: 200, categories: { a: 10, b: 12, c: 15 } },
    { language: 'en', tokens: 200, categories: { a: 11, b: 13, c: 14 } }), null);
  const descriptor = languageStyleMatching({ language: 'ro', tokens: 200, categories: { a: 10, b: 12, c: 15 } },
    { language: 'ro', tokens: 200, categories: { a: 11, b: 13, c: 14 } });
  assert.equal(descriptor.status, 'research-only');
  assert.equal(descriptor.categories, 3);
  assert(descriptor.descriptor > 0 && descriptor.descriptor <= 1);
});

test('personal aggregation deduplicates rooms, preserves missing centers and rejects foreign accounts', () => {
  const own = observeConfirmedDialogue(base([message('a', 'alice', 'How are you?', 1000)]));
  const aggregate = aggregateOwnDialogue('alice', [own, own]);
  assert.equal(aggregate.coverage.rooms, 1);
  assert.equal(aggregate.coverage.messages, 1);
  assert.equal(aggregate.coverage.ownTurns, 1);
  assert.equal(aggregate.coverage.otherTurns, 0);
  assert.equal(aggregate.coverage.activeTurnTransitions, 0);
  assert.doesNotMatch(JSON.stringify(aggregate), /bob/);
  assert(aggregate.dimensions.every(center => center.value === null));
  assert.throws(() => aggregateOwnDialogue('bob', [own]), TypeError);
  const changed = { ...own, sourceRevision: 'different' };
  assert.throws(() => aggregateOwnDialogue('alice', [own, changed]), /conflicting/);
  const forged = structuredClone(own);
  forged.coverage.messages = 3;
  assert.throws(() => aggregateOwnDialogue('alice', [own, forged]), /conflicting/);
  assert.equal(aggregateOwnDialogue('alice', [own, structuredClone(own)]).coverage.rooms, 1);
  const second = observeConfirmedDialogue(base([
    message('b', 'bob', 'Salut!', 2000),
    message('c', 'alice', 'Bună!', 3000),
  ], { roomId: 'room-second', events: [] }));
  const joined = aggregateOwnDialogue('alice', [own, second]);
  assert.equal(joined.coverage.rooms, 2);
  assert.equal(joined.coverage.ownTurns, 2);
  assert.equal(joined.coverage.otherTurns, 1);
  assert.equal(joined.coverage.activeTurnTransitions, 1);
});

test('unavailable message history stays unknown even when another room or game events are ready', () => {
  const pending = observeConfirmedDialogue(base(null, { events: [{
    id: 'pulse_revealed_round-one', schemaVersion: 2, type: 'pulse_revealed',
    roomId: 'room-owned', roundId: 'round-one', sameChoice: true, createdAtMs: 2000,
  }] }));
  const empty = observeConfirmedDialogue(base([], { events: [] }));
  assert.notEqual(pending.sourceRevision, empty.sourceRevision);
  assert.equal(pending.coverage.messages, null);
  assert.equal(pending.coverage.turns, null);
  assert.equal(pending.coverage.revealedGames.sharedPulseChoices, 1);
  const other = observeConfirmedDialogue(base([message('a', 'alice', 'How are you?', 1000)],
    { roomId: 'room-other', events: [] }));
  const total = aggregateOwnDialogue('alice', [pending, other]);
  assert.equal(total.coverage.messageRoomsReady, 1);
  assert.equal(total.coverage.messages, null);
  assert.equal(total.coverage.turns, null);
  assert.equal(total.coverage.ownTurns, null);
  assert.equal(total.coverage.otherTurns, null);
  assert.equal(total.coverage.activeTurnTransitions, null);
  assert.equal(total.coverage.languageCounts, null);
  assert.equal(total.coverage.revealedGames.sharedPulseChoices, 1);
  assert.equal(total.status, 'incomplete');
  assert.throws(() => observeConfirmedDialogue(base('not-a-message-list')), TypeError);
});
