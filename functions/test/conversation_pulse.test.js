'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createConversationService } = require('../conversation.service');
const { QUESTIONS } = require('../conversation.pulse');

const id = value => `pulse_${String(value).padStart(16, '0')}`;
function setup() {
  const db = createMemoryFirestore();
  let time = 1000000;
  const service = createConversationService({ db, now: () => time, newId: () => id('room') });
  const pair = async () => {
    await service.match('alice', { requestId: id('alice'), durationMinutes: 15 });
    return service.match('bob', { requestId: id('bob'), durationMinutes: 15 });
  };
  const start = async (uid, roomId, round = 'round', questionId = QUESTIONS[0].id) => {
    await service.pulse(uid, { roomId, roundId: id(round), action: 'start', questionId });
    return service.pulse(uid === 'alice' ? 'bob' : 'alice', { roomId, roundId: id(round), action: 'accept' });
  };
  const answer = (uid, roomId, round = 'round', choiceId = QUESTIONS[0].choices[0].id) =>
    service.pulse(uid, { roomId, roundId: id(round), action: 'answer', choiceId });
  return { db, service, pair, start, answer, advance: ms => { time += ms; } };
}
const rejects = (promise, code, reason) => assert.rejects(promise,
  error => error.code === code && (!reason || error.reason === reason));

test('Answer Together needs a separate partner acceptance before either answer', async () => {
  const s = setup(), { roomId } = await s.pair();
  const offered = await s.service.pulse('alice', { roomId, roundId: id('round'),
    action: 'start', questionId: QUESTIONS[0].id });
  assert.equal(offered.pulse.status, 'offered');
  assert.equal(offered.pulse.inviterUid, 'alice');
  await rejects(s.answer('alice', roomId), 'failed-precondition', 'pulse-not-active');
  await rejects(s.service.pulse('alice', { roomId, roundId: id('round'), action: 'accept' }),
    'failed-precondition', 'pulse-invite-not-active');
  assert.equal((await s.service.pulse('bob', { roomId, roundId: id('round'), action: 'accept' })).pulse.status, 'open');
  assert.equal((await s.service.pulse('bob', { roomId, roundId: id('round'), action: 'accept' })).duplicate, true);
});

test('the shared question is visible, but first answer remains private until both submit', async () => {
  const s = setup(), { roomId } = await s.pair();
  const started = await s.start('alice', roomId);
  assert.equal(started.pulse.status, 'open');
  assert.equal(started.pulse.questionId, QUESTIONS[0].id);
  assert.equal(started.pulse.choices, undefined);
  await s.answer('alice', roomId);
  const bob = await s.service.pulseState('bob', { roomId });
  assert.equal(bob.answered, false);
  assert.equal(bob.pulse.submittedCount, 1);
  assert.equal(bob.pulse.choices, undefined);
  const alice = await s.service.pulseState('alice', { roomId });
  assert.equal(alice.answered, true);
  assert.equal(s.db.list(`conversation_sessions/${roomId}/pulse_answers`).length, 1);
  const result = await s.answer('bob', roomId);
  assert.equal(result.pulse.status, 'revealed');
  assert.equal(result.pulse.sameChoice, true);
  assert.equal(result.pulse.choices.length, 2);
  assert.equal(s.db.list(`conversation_sessions/${roomId}/events`).filter(row => row.data.type === 'pulse_revealed').length, 1);
});

test('concurrent answers reveal once and retries cannot change a choice', async () => {
  const s = setup(), { roomId } = await s.pair();
  await s.start('alice', roomId);
  await Promise.all([s.answer('alice', roomId, 'round', 'talk'), s.answer('bob', roomId, 'round', 'movie')]);
  const pulse = (await s.service.pulseState('alice', { roomId })).pulse;
  assert.equal(pulse.sameChoice, false);
  assert.equal(pulse.submittedCount, 2);
  assert.equal((await s.answer('alice', roomId, 'round', 'talk')).duplicate, true);
  await rejects(s.answer('alice', roomId, 'round', 'movie'), 'already-exists', 'answer-already-submitted');
  assert.equal(s.db.list(`conversation_sessions/${roomId}/events`).filter(row => row.data.type === 'pulse_revealed').length, 1);
});

test('only a current participant may start or answer; closed sessions reject new play', async () => {
  const s = setup(), { roomId } = await s.pair();
  await rejects(s.start('mallory', roomId), 'permission-denied');
  await s.start('alice', roomId);
  await rejects(s.answer('mallory', roomId), 'permission-denied');
  await rejects(s.answer('bob', roomId, 'round', 'forged'), 'invalid-argument', 'invalid-choice');
  await s.service.end('alice', { roomId });
  await rejects(s.answer('bob', roomId), 'failed-precondition', 'pulse-not-active');
  await rejects(s.start('bob', roomId, 'next', QUESTIONS[1].id), 'failed-precondition', 'session-not-active');
});

test('one open round at a time; timeout permits a new question without revealing a lone answer', async () => {
  const s = setup(), { roomId } = await s.pair();
  await s.start('alice', roomId);
  await s.answer('alice', roomId);
  await rejects(s.start('bob', roomId, 'next', QUESTIONS[1].id), 'failed-precondition', 'pulse-in-progress');
  s.advance(120001);
  await s.start('bob', roomId, 'next', QUESTIONS[1].id);
  assert.equal(s.db.read(`conversation_sessions/${roomId}/pulses/${id('round')}`).status, 'expired');
  assert.equal(s.db.read(`conversation_sessions/${roomId}/pulses/${id('round')}`).choices, undefined);
  await rejects(s.start('alice', roomId, 'again', QUESTIONS[0].id), 'failed-precondition', 'pulse-in-progress');
});

test('a round id cannot change question and a used question cannot repeat', async () => {
  const s = setup(), { roomId } = await s.pair();
  await s.start('alice', roomId);
  assert.equal((await s.start('alice', roomId)).duplicate, true);
  await rejects(s.start('alice', roomId, 'round', QUESTIONS[1].id), 'already-exists', 'round-id-reused');
  await s.answer('alice', roomId); await s.answer('bob', roomId);
  await rejects(s.start('alice', roomId, 'another', QUESTIONS[0].id), 'failed-precondition', 'question-already-used');
});

test('skip never reveals a submitted secret and allows a different question', async () => {
  const s = setup(), { roomId } = await s.pair();
  await s.start('alice', roomId);
  await s.answer('alice', roomId);
  const skipped = await s.service.pulse('bob', { roomId, roundId: id('round'), action: 'skip' });
  assert.equal(skipped.pulse.status, 'skipped');
  assert.equal(skipped.pulse.choices, undefined);
  assert.equal((await s.service.pulse('bob', { roomId, roundId: id('round'), action: 'skip' })).duplicate, true);
  await rejects(s.answer('bob', roomId), 'failed-precondition', 'pulse-not-active');
  assert.equal((await s.start('alice', roomId, 'next', QUESTIONS[1].id)).pulse.status, 'open');
});

test('closing or blocking a session cancels an unfinished pulse without exposing answers', async () => {
  for (const blocked of [false, true]) {
    const s = setup(), { roomId } = await s.pair();
    await s.start('alice', roomId);
    await s.answer('alice', roomId);
    if (blocked) {
      s.db.seed('user_blocks/late', { blockerId: 'bob', blockedId: 'alice' });
      const result = await s.answer('bob', roomId, 'round', 'movie');
      assert.equal(result.accepted, false);
    } else await s.service.end('bob', { roomId });
    const round = s.db.read(`conversation_sessions/${roomId}/pulses/${id('round')}`);
    assert.equal(round.status, 'cancelled');
    assert.equal(round.choices, undefined);
  }
});

test('shared choices remain descriptive and unavailable as a compatibility score before three completed rounds', async () => {
  const s = setup(), { roomId } = await s.pair();
  for (let index = 0; index < 3; index++) {
    const round = `round${index}`;
    await s.start('alice', roomId, round, QUESTIONS[index].id);
    await s.answer('alice', roomId, round, QUESTIONS[index].choices[0].id);
    await s.answer('bob', roomId, round, QUESTIONS[index].choices[index === 1 ? 1 : 0].id);
    const summary = (await s.service.pulseState('alice', { roomId })).sharedChoices;
    assert.equal(summary.completedRounds, index + 1);
    assert.equal(summary.status, index < 2 ? 'insufficient' : 'descriptive');
    assert.equal(summary.score, undefined);
  }
  const summary = (await s.service.pulseState('bob', { roomId })).sharedChoices;
  assert.deepEqual(summary, { completedRounds: 3, sameChoices: 2, status: 'descriptive' });
  assert.equal(s.db.read(`conversation_sessions/${roomId}`).completedPulseCount, 3);
  assert.equal(s.db.read(`conversation_sessions/${roomId}`).sharedPulseChoiceCount, 2);
});
