'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createConversationService } = require('../conversation.service');
const { QUESTIONS } = require('../conversation.guess');

const id = value => `guess_${String(value).padStart(16, '0')}`;
function setup() {
  const db = createMemoryFirestore();
  let time = 1000000;
  const service = createConversationService({ db, now: () => time, newId: () => id('room') });
  const pair = async () => {
    await service.match('alice', { requestId: id('alice'), durationMinutes: 15 });
    return service.match('bob', { requestId: id('bob'), durationMinutes: 15 });
  };
  const play = (uid, roomId, action, extra = {}, game = 'one') =>
    service.guess(uid, { roomId, gameId: id(game), action, ...extra });
  return { db, service, pair, play, advance: ms => { time += ms; } };
}
const rejects = (promise, code, reason) => assert.rejects(promise,
  error => error.code === code && (!reason || error.reason === reason));

test('a deliberately selected answer is server-only before the partner accepts or guesses', async () => {
  const s = setup(), { roomId } = await s.pair();
  const started = await s.play('alice', roomId, 'start', { questionId: 'sport', answerId: 'tennis' });
  assert.equal(started.game.status, 'offered');
  assert.equal(started.game.answerId, undefined);
  assert.equal(started.game.optionIds.length, 3);
  assert.equal(new Set(started.game.optionIds).size, 3);
  assert.ok(started.game.optionIds.includes('tennis'));
  const bob = await s.service.guessState('bob', { roomId });
  assert.equal(bob.myAnswerId, null);
  assert.equal(bob.game.answerId, undefined);
  assert.equal(bob.catalog.find(item => item.id === 'sport').prompt.en, 'Which sport do you prefer?');
  const alice = await s.service.guessState('alice', { roomId });
  assert.equal(alice.myAnswerId, 'tennis');
  assert.deepEqual(s.db.list(`conversation_sessions/${roomId}/guess_answers`).map(item => item.data.answerId), ['tennis']);
  await rejects(s.service.guessState('mallory', { roomId }), 'permission-denied');
  await rejects(s.play('mallory', roomId, 'accept'), 'permission-denied');
});

test('one wrong guess allows a second guess without a hint or revealing the answer', async () => {
  const s = setup(), { roomId } = await s.pair();
  const game = (await s.play('alice', roomId, 'start', { questionId: 'sport', answerId: 'tennis' })).game;
  const wrong = game.optionIds.find(choice => choice !== 'tennis');
  await s.play('bob', roomId, 'accept');
  const first = await s.play('bob', roomId, 'guess', { choiceId: wrong });
  assert.equal(first.game.status, 'secondGuess');
  assert.equal(first.game.answerId, undefined);
  await rejects(s.play('alice', roomId, 'hint', { hint: 'secret' }), 'invalid-argument', 'invalid-guess-action');
  const second = await s.play('bob', roomId, 'guess', { choiceId: 'tennis' });
  assert.equal(second.game.status, 'revealed');
  assert.equal(second.game.outcome, 'second_try');
  assert.equal(second.game.answerId, 'tennis');
  assert.equal(second.game.attempts.length, 2);
  const attempts = s.db.list(`conversation_sessions/${roomId}/events`).filter(row => row.data.type === 'guess_attempt');
  assert.deepEqual(attempts.map(row => row.data.attemptIndex).sort(), [1, 2]);
  assert.equal(attempts.find(row => row.data.attemptIndex === 2).data.afterHint, false);
  assert.equal((await s.play('bob', roomId, 'guess', { choiceId: 'tennis' })).duplicate, true);
  const summary = (await s.service.guessState('alice', { roomId })).summary;
  assert.equal(summary.completedRounds, 1);
  assert.equal(summary.firstTry, 0);
  assert.equal(summary.afterHint, 0);
  assert.deepEqual(summary.directions.find(item => item.ownerUid === 'alice'),
    { ownerUid: 'alice', completed: 1, firstTry: 0, afterHint: 0 });
  assert.equal(summary.directions.find(item => item.ownerUid === 'bob').completed, 0);
});

test('first-try and second-try outcomes are distinct; a third guess is impossible', async () => {
  const s = setup(), { roomId } = await s.pair();
  await s.play('alice', roomId, 'start', { questionId: 'sport', answerId: 'tennis' });
  await s.play('bob', roomId, 'accept');
  const first = await s.play('bob', roomId, 'guess', { choiceId: 'tennis' });
  assert.equal(first.game.outcome, 'first_try');
  assert.equal(first.game.attempts.length, 1);
  const secondGame = (await s.play('bob', roomId, 'start', { questionId: 'music', answerId: 'jazz' }, 'two')).game;
  await s.play('alice', roomId, 'accept', {}, 'two');
  await s.play('alice', roomId, 'guess', { choiceId: secondGame.optionIds.find(choice => choice !== 'jazz') }, 'two');
  const lastWrong = secondGame.optionIds.find(choice => choice !== 'jazz' &&
    choice !== s.db.read(`conversation_sessions/${roomId}/guess_games/${id('two')}`).attempts[0].choiceId);
  const final = await s.play('alice', roomId, 'guess', { choiceId: lastWrong }, 'two');
  assert.equal(final.game.outcome, 'not_guessed');
  assert.equal(final.game.answerId, 'jazz');
  await rejects(s.play('alice', roomId, 'guess', { choiceId: 'jazz' }, 'two'), 'failed-precondition', 'game-not-active');
});

test('decline, skip, timeout, blocking and room close never reveal a secret answer', async () => {
  for (const action of ['decline', 'skip', 'timeout', 'close', 'block']) {
    const s = setup(), { roomId } = await s.pair();
    await s.play('alice', roomId, 'start', { questionId: 'sport', answerId: 'tennis' });
    if (action === 'decline') await s.play('bob', roomId, 'decline');
    if (action === 'skip') await s.play('alice', roomId, 'skip');
    if (action === 'timeout') {
      s.advance(180001);
      const result = await s.play('bob', roomId, 'accept');
      assert.equal(result.reason, 'game-expired');
    }
    if (action === 'close') await s.service.end('bob', { roomId });
    if (action === 'block') {
      s.db.seed('user_blocks/late', { blockerId: 'bob', blockedId: 'alice' });
      const result = await s.play('bob', roomId, 'accept');
      assert.equal(result.accepted, false);
    }
    const game = s.db.read(`conversation_sessions/${roomId}/guess_games/${id('one')}`);
    assert.equal(game.answerId, undefined, action);
    assert.ok(['declined', 'skipped', 'expired', 'cancelled'].includes(game.status), action);
  }
});

test('guess and Answer Together cannot claim the same active slot', async () => {
  const s = setup(), { roomId } = await s.pair();
  await s.play('alice', roomId, 'start', { questionId: 'sport', answerId: 'tennis' });
  await rejects(s.service.pulse('bob', { roomId, roundId: id('pulse'), action: 'start', questionId: 'ideal_evening' }),
    'failed-precondition', 'game-in-progress');
  await s.play('bob', roomId, 'decline');
  await s.service.pulse('alice', { roomId, roundId: id('pulse'), action: 'start', questionId: 'ideal_evening' });
  await rejects(s.play('bob', roomId, 'start', { questionId: QUESTIONS[1].id, answerId: QUESTIONS[1].choices[0].id }, 'two'),
    'failed-precondition', 'pulse-in-progress');
});
