'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createConversationService } = require('../conversation.service');
const { QUEUE_LEASE_MS } = require('../conversation.logic');
const { riddleForDay } = require('../daily-riddle.logic');

const id = value => `reward_${String(value).padStart(16, '0')}`;
function setup(start = Date.UTC(2026, 9, 7, 12)) {
  const db = createMemoryFirestore();
  let time = start, nextRoom = 0;
  const service = createConversationService({ db, now: () => time, newId: () => id(`room${++nextRoom}`) });
  const match = (uid, request, durationMinutes = 15) =>
    service.match(uid, { requestId: id(request), durationMinutes });
  const wallet = uid => db.read(`conversation_wallets/${uid}`);
  const reservation = (uid, request) => db.read(`conversation_wallets/${uid}/reservations/${id(request)}`);
  return { db, service, match, wallet, reservation, advance: ms => { time += ms; } };
}

test('each selected base duration is free, including repeated searches and 45-minute rooms', async () => {
  const s = setup();
  await s.match('alice', 'first');
  assert.equal(s.wallet('alice'), undefined);
  await s.match('alice', 'first');
  await s.service.cancel('alice', { requestId: id('first') });
  assert.equal(s.reservation('alice', 'first'), undefined);
  await s.match('alice', 'second', 45);
  s.advance(QUEUE_LEASE_MS + 1);
  await s.service.resume('alice');
  assert.equal(s.wallet('alice'), undefined);
  assert.equal(s.reservation('alice', 'second'), undefined);
});

test('45-minute searches do not require a Time Bank balance', async () => {
  const s = setup();
  assert.equal((await s.match('alice', 'long', 45)).status, 'queued');
  assert.equal(s.db.list('conversation_match_pools/45/members').length, 1);
  assert.equal(s.wallet('alice'), undefined);
});

test('correct daily riddle credits five minutes once per UTC day through the server wallet', async () => {
  const s = setup();
  const question = await s.service.getDailyQuest('alice', { locale: 'ro' });
  const answer = riddleForDay(question.day).answer;
  const first = await s.service.completeDailyQuest('alice', { questionId: question.question.id, answer });
  const retry = await s.service.completeDailyQuest('alice', { questionId: question.question.id, answer });
  assert.equal(first.awarded, true);
  assert.equal(retry.awarded, false);
  assert.equal(s.wallet('alice').availableMinutes, 35);
  assert.equal(s.wallet('alice').currentStreak, 0);
  s.advance(24 * 60 * 60000);
  const tomorrow = await s.service.getDailyQuest('alice', { locale: 'en' });
  assert.equal((await s.service.completeDailyQuest('alice', { questionId: tomorrow.question.id,
    answer: riddleForDay(tomorrow.day).answer })).awarded, true);
  assert.equal(s.wallet('alice').availableMinutes, 40);
  assert.equal(s.wallet('alice').currentStreak, 0);
});

test('free users get one attempt; premium gets two, with the same five-minute ceiling', async () => {
  const s = setup();
  const quest = await s.service.getDailyQuest('alice');
  const wrong = riddleForDay(quest.day).answer === '0' ? '1' : '0';
  const first = await s.service.completeDailyQuest('alice', { questionId: quest.question.id, answer: wrong });
  const retry = await s.service.completeDailyQuest('alice', { questionId: quest.question.id,
    answer: riddleForDay(quest.day).answer });
  assert.equal(first.correct, false);
  assert.equal(retry.awarded, false);
  assert.equal(s.wallet('alice'), undefined);
  s.db.seed('subscription_entitlements/bob', { premium: true, status: 'active',
    periodEnd: Date.UTC(2026, 10, 7), billingRestricted: false });
  const premium = await s.service.getDailyQuest('bob');
  assert.equal(premium.maxAttempts, 2);
  await s.service.completeDailyQuest('bob', { questionId: premium.question.id, answer: wrong });
  const success = await s.service.completeDailyQuest('bob', { questionId: premium.question.id,
    answer: riddleForDay(premium.day).answer });
  assert.equal(success.awarded, true);
  assert.equal(s.wallet('bob').availableMinutes, 35);
  await assert.rejects(s.service.completeDailyQuest('bob', { questionId: 'stale', answer: '1' }),
    error => error.reason === 'daily-question-changed');
});

test('a reward claimed through the old daily journal cannot be claimed again on cutover day', async () => {
  const s = setup();
  s.db.seed('home/alice', { lastDailyQuest: new Date(Date.UTC(2026, 9, 7, 9)) });
  const quest = await s.service.getDailyQuest('alice');
  assert.equal(quest.legacyCompleted, true);
  assert.equal(quest.attemptsUsed, quest.maxAttempts);
  const result = await s.service.completeDailyQuest('alice', {
    questionId: quest.question.id, answer: riddleForDay(quest.day).answer,
  });
  assert.equal(result.awarded, false);
  assert.equal(result.reason, 'legacy-completed');
  assert.equal(s.wallet('alice'), undefined);
});

test('cleaning a stale candidate does not debit either wallet', async () => {
  const s = setup();
  await s.match('alice', 'old');
  s.advance(120001);
  assert.equal((await s.match('bob', 'new')).status, 'queued');
  assert.equal(s.wallet('alice'), undefined);
  assert.equal(s.reservation('alice', 'old'), undefined);
});

test('ending a free base session preserves both Time Banks', async () => {
  const s = setup();
  await s.match('alice', 'alice');
  const joined = await s.match('bob', 'bob');
  s.advance(61000);
  await Promise.all(['alice', 'bob'].map(uid => s.service.end(uid, { roomId: joined.roomId })));
  for (const [uid, request] of [['alice', 'alice'], ['bob', 'bob']]) {
    assert.equal(s.wallet(uid).availableMinutes, 30);
    assert.equal(s.wallet(uid).reservedMinutes, 0);
    assert.equal(s.wallet(uid).spentMinutes, 0);
    assert.equal(s.reservation(uid, request), undefined);
  }
});

test('an extension is charged only after partner acceptance, once, to the initiator', async () => {
  const s = setup();
  await s.match('alice', 'alice', 45);
  const joined = await s.match('bob', 'bob', 45);
  const roomId = joined.roomId, offerId = id('offer1');
  const originalEnd = joined.room.endsAtMs;
  const offered = await s.service.extend('alice', { roomId, offerId, action: 'offer', minutes: 12 });
  assert.equal(offered.offer.status, 'offered');
  assert.equal(s.wallet('alice'), undefined);
  assert.equal(s.db.read(`conversation_sessions/${roomId}`).endsAtMs, originalEnd);
  await assert.rejects(s.service.extend('alice', { roomId, offerId, action: 'accept' }),
    error => error.code === 'permission-denied');
  const accepted = await s.service.extend('bob', { roomId, offerId, action: 'accept' });
  assert.equal(accepted.endsAtMs, originalEnd + 12 * 60000);
  assert.equal(s.wallet('alice').availableMinutes, 18);
  assert.equal(s.wallet('alice').spentMinutes, 12);
  assert.equal(s.wallet('bob'), undefined);
  assert.equal((await s.service.extend('bob', { roomId, offerId, action: 'accept' })).duplicate, true);
  assert.equal(s.wallet('alice').availableMinutes, 18);
  s.advance(50 * 60000);
  await s.service.end('alice', { roomId });
  assert.equal(s.wallet('alice').availableMinutes, 25);
  assert.equal(s.wallet('alice').spentMinutes, 5);
  assert.equal(s.db.read(`conversation_sessions/${roomId}/extensions/${offerId}`).refundedMinutes, 7);
  assert.equal(s.wallet('bob').availableMinutes, 30);
});

test('all accepted extension minutes return if the conversation ends before its free duration', async () => {
  const s = setup();
  await s.match('alice', 'alice'); const { roomId } = await s.match('bob', 'bob');
  const offerId = id('early');
  await s.service.extend('alice', { roomId, offerId, action: 'offer', minutes: 20 });
  await s.service.extend('bob', { roomId, offerId, action: 'accept' });
  assert.equal(s.wallet('alice').availableMinutes, 10);
  s.advance(5 * 60000);
  await s.service.end('bob', { roomId });
  assert.equal(s.wallet('alice').availableMinutes, 30);
  assert.equal(s.wallet('alice').spentMinutes, 0);
  assert.equal(s.db.read(`conversation_sessions/${roomId}/extensions/${offerId}`).refundedMinutes, 20);
});

test('multiple extensions settle used minutes in accepted order for their respective payers', async () => {
  const s = setup();
  await s.match('alice', 'alice'); const { roomId } = await s.match('bob', 'bob');
  await s.service.extend('alice', { roomId, offerId: id('first-extra'), action: 'offer', minutes: 10 });
  await s.service.extend('bob', { roomId, offerId: id('first-extra'), action: 'accept' });
  await s.service.extend('bob', { roomId, offerId: id('second-extra'), action: 'offer', minutes: 10 });
  await s.service.extend('alice', { roomId, offerId: id('second-extra'), action: 'accept' });
  s.advance(28 * 60000);
  await s.service.end('alice', { roomId });
  assert.equal(s.wallet('alice').availableMinutes, 20);
  assert.equal(s.wallet('alice').spentMinutes, 10);
  assert.equal(s.wallet('bob').availableMinutes, 27);
  assert.equal(s.wallet('bob').spentMinutes, 3);
});

test('declined and cancelled extension offers never spend minutes', async () => {
  const s = setup();
  await s.match('alice', 'alice'); const { roomId } = await s.match('bob', 'bob');
  await s.service.extend('alice', { roomId, offerId: id('decline'), action: 'offer', minutes: 30 });
  await s.service.extend('bob', { roomId, offerId: id('decline'), action: 'decline' });
  await s.service.extend('alice', { roomId, offerId: id('cancel'), action: 'offer', minutes: 7 });
  await s.service.extend('alice', { roomId, offerId: id('cancel'), action: 'cancel' });
  assert.equal(s.wallet('alice'), undefined);
  assert.equal(s.wallet('bob'), undefined);
});

test('simultaneous acceptance retries debit the initiator only once', async () => {
  const s = setup();
  await s.match('alice', 'alice'); const { roomId } = await s.match('bob', 'bob');
  const offerId = id('race');
  await s.service.extend('alice', { roomId, offerId, action: 'offer', minutes: 9 });
  const results = await Promise.all(Array.from({ length: 3 }, () =>
    s.service.extend('bob', { roomId, offerId, action: 'accept' })));
  assert.equal(results.filter(item => !item.duplicate).length, 1);
  assert.equal(s.wallet('alice').availableMinutes, 21);
  assert.equal(s.wallet('alice').spentMinutes, 9);
  assert.equal(s.db.read(`conversation_sessions/${roomId}`).extensionsUsedMinutes, 9);
});

test('V1 base charges migrate back to available minutes exactly once', async () => {
  const s = setup();
  s.db.seed('conversation_wallets/alice', { schemaVersion: 1, uid: 'alice',
    availableMinutes: 18, reservedMinutes: 0, spentMinutes: 12,
    currentStreak: 0, lastStreakDay: null, updatedAtMs: 1 });
  const first = await s.service.getDailyQuest('alice');
  const second = await s.service.getDailyQuest('alice');
  assert.equal(first.availableMinutes, 30);
  assert.equal(second.availableMinutes, 30);
  assert.equal(s.wallet('alice').schemaVersion, 2);
  assert.equal(s.wallet('alice').legacyBaseRefundedMinutes, 12);
  assert.equal(s.wallet('alice').spentMinutes, 0);
});

test('streak needs a completed two-sided exchange or five active minutes, not a single message', async () => {
  const s = setup();
  await s.match('alice', 'a1'); const first = await s.match('bob', 'b1');
  await s.service.send('alice', { roomId: first.roomId, messageId: id('msg1'), text: 'Salut' });
  s.advance(1000);
  await s.service.end('alice', { roomId: first.roomId });
  assert.equal(s.wallet('alice').currentStreak, 0);
  await s.match('alice', 'a2'); const second = await s.match('bob', 'b2');
  await s.service.send('alice', { roomId: second.roomId, messageId: id('msg2'), text: 'Ce faci?' });
  await s.service.send('bob', { roomId: second.roomId, messageId: id('msg3'), text: 'Bine, tu?' });
  assert.equal(s.wallet('alice').currentStreak, 0);
  await s.service.end('bob', { roomId: second.roomId });
  assert.equal(s.wallet('alice').currentStreak, 1);
  assert.equal(s.wallet('bob').currentStreak, 1);
  await s.service.end('alice', { roomId: second.roomId });
  assert.equal(s.wallet('alice').currentStreak, 1);
});

test('five-minute active room awards once per UTC day and consecutive days increment', async () => {
  const s = setup();
  await s.match('alice', 'a1'); const first = await s.match('bob', 'b1');
  s.advance(5 * 60000);
  await s.service.resume('alice');
  await s.service.resume('alice');
  assert.equal(s.wallet('alice').currentStreak, 1);
  assert.equal(s.wallet('bob').currentStreak, 1);
  await s.service.end('bob', { roomId: first.roomId });
  assert.equal(s.wallet('bob').currentStreak, 1);
  s.advance(24 * 60 * 60000);
  await s.match('alice', 'a2'); const second = await s.match('bob', 'b2');
  await s.service.send('alice', { roomId: second.roomId, messageId: id('msg4'), text: 'Salut' });
  await s.service.send('bob', { roomId: second.roomId, messageId: id('msg5'), text: 'Salut' });
  await s.service.end('alice', { roomId: second.roomId });
  assert.equal(s.wallet('alice').currentStreak, 2);
});
