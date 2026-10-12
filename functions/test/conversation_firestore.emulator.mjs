// Run explicitly with FIRESTORE_EMULATOR_HOST=127.0.0.1:8080.
// Never point this integration probe at a real Firebase project.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { loadFactualOverview } from '../../frontend/analytics/analytics.factual.mjs';

const require = createRequire(import.meta.url);
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { createConversationService } = require('../conversation.service.js');
const { createTrendingHandler } = require('../trending.functions.js');
const { riddleForDay } = require('../daily-riddle.logic.js');
const { QUESTIONS: pulseQuestions } = require('../conversation.pulse.js');

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' ||
    process.env.GCLOUD_PROJECT !== 'demo-vibelink')
  throw new Error('This probe requires the local demo Firestore emulator');

test('real Firestore transactions close one room once and page private factual receipts', async () => {
  const app = initializeApp({ projectId: 'demo-vibelink' }, `v2-probe-${randomUUID()}`);
  try {
    const db = getFirestore(app);
    const service = createConversationService({ db });
    const alice = `alice_${randomUUID().replaceAll('-', '')}`;
    const bob = `bob_${randomUUID().replaceAll('-', '')}`;
    await service.match(alice, { requestId: randomUUID(), durationMinutes: 15 });
    const matched = await service.match(bob, { requestId: randomUUID(), durationMinutes: 15 });
    assert.equal(matched.status, 'active');
    const roomId = matched.roomId;
    assert.equal(typeof roomId, 'string');
    const sent = await service.send(alice, { roomId, messageId: randomUUID(), text: 'Salut! Ce mai faci?' });
    assert.equal(sent.accepted, true);
    await Promise.all([service.end(alice, { roomId }), service.end(bob, { roomId })]);
    for (const uid of [alice, bob]) {
      const wallet = (await db.doc(`conversation_wallets/${uid}`).get()).data();
      assert.equal(wallet.availableMinutes, 30);
      assert.equal(wallet.reservedMinutes, 0);
      assert.equal(wallet.spentMinutes, 0);
      const page = await service.analysisPage(uid);
      assert.equal(page.schemaVersion, 2);
      assert.equal(page.generation, 1);
      assert.equal(page.sources.length, 1);
      assert.equal(page.sources[0].roomId, roomId);
      assert.equal(page.coverage.confirmedMessages, 1);
      const preview = await loadFactualOverview((cursor, generation) =>
        service.analysisPage(uid, { cursor, generation }));
      assert.equal(preview.coverage.completedSessions, 1);
      assert.equal(preview.coverage.confirmedMessages, 1);
      assert.equal(preview.dimensions.length, 8);
      assert.ok(preview.dimensions.every(center => center.value === null));
    }
    await service.end(alice, { roomId });
    assert.equal((await service.analysisPage(alice)).generation, 1);
    assert.equal((await service.analysisPage('unrelated')).sources.length, 0);
    const questUid = `quest_${randomUUID().replaceAll('-', '')}`;
    const quest = await service.getDailyQuest(questUid);
    const payload = { questionId: quest.question.id, answer: riddleForDay(quest.day).answer };
    assert.equal((await service.completeDailyQuest(questUid, payload)).awarded, true);
    assert.equal((await service.completeDailyQuest(questUid, payload)).awarded, false);
    assert.equal((await db.doc(`conversation_wallets/${questUid}`).get()).data().availableMinutes, 35);
  } finally {
    await deleteApp(app);
  }
});

test('two emulator accounts match, reconnect, exchange, reveal both games and close once', async () => {
  const app = initializeApp({ projectId: 'demo-vibelink' }, `v2-flow-${randomUUID()}`);
  try {
    const db = getFirestore(app), service = createConversationService({ db });
    const alice = `alice_${randomUUID().replaceAll('-', '')}`;
    const bob = `bob_${randomUUID().replaceAll('-', '')}`;
    await service.match(alice, { requestId: randomUUID(), durationMinutes: 15 });
    const matched = await service.match(bob, { requestId: randomUUID(), durationMinutes: 15 });
    const { roomId } = matched;
    assert.equal((await service.resume(alice)).roomId, roomId);
    assert.equal((await service.resume(bob)).roomId, roomId);
    await service.send(alice, { roomId, messageId: randomUUID(), text: 'Ce muzică asculți?' });
    await service.send(bob, { roomId, messageId: randomUUID(), text: 'Îmi place jazzul.' });
    const roundId = randomUUID(), question = pulseQuestions[0];
    await service.pulse(alice, { roomId, roundId, action: 'start', questionId: question.id });
    await service.pulse(bob, { roomId, roundId, action: 'accept' });
    await service.pulse(alice, { roomId, roundId, action: 'answer', choiceId: question.choices[0].id });
    const hidden = await service.pulseState(bob, { roomId });
    assert.equal(hidden.pulse.choices, undefined);
    const shared = await service.pulse(bob, { roomId, roundId, action: 'answer', choiceId: question.choices[0].id });
    assert.equal(shared.pulse.status, 'revealed');
    const gameId = randomUUID();
    await service.guess(alice, { roomId, gameId, action: 'start', questionId: 'sport', answerId: 'tennis' });
    await service.guess(bob, { roomId, gameId, action: 'accept' });
    const privateAnswer = await service.guessState(bob, { roomId });
    assert.equal(privateAnswer.game.answerId, undefined);
    const revealed = await service.guess(bob, { roomId, gameId, action: 'guess', choiceId: 'tennis' });
    assert.equal(revealed.game.answerId, 'tennis');
    const offerId = randomUUID();
    await service.extend(alice, { roomId, offerId, action: 'offer', minutes: 10 });
    assert.equal((await db.doc(`conversation_wallets/${alice}`).get()).exists, false);
    const extended = await service.extend(bob, { roomId, offerId, action: 'accept' });
    assert.equal(extended.offer.status, 'accepted');
    assert.equal((await db.doc(`conversation_wallets/${alice}`).get()).data().availableMinutes, 20);
    await Promise.all([service.end(alice, { roomId }), service.end(bob, { roomId })]);
    const extensionReceipt = (await db.doc(`conversation_sessions/${roomId}/extensions/${offerId}`).get()).data();
    assert.equal(extensionReceipt.status, 'settled');
    assert.equal(extensionReceipt.refundedMinutes, 10);
    assert.equal((await db.doc(`conversation_wallets/${alice}`).get()).data().availableMinutes, 30);
    assert.equal((await service.resume(alice)).status, 'ended');
    for (const uid of [alice, bob]) {
      const page = await service.analysisPage(uid);
      assert.equal(page.sources.length, 1);
      assert.equal(page.sources[0].messageCount, 2);
      assert.equal(page.sources[0].completedPulseRounds, 1);
      assert.equal(page.sources[0].completedDiscoveryRounds, 1);
      assert.equal((await db.doc(`conversation_wallets/${uid}`).get()).data().reservedMinutes, 0);
    }
  } finally { await deleteApp(app); }
});

test('Trending transaction retracts an edited topic and ignores a stale retry', async () => {
  const app = initializeApp({ projectId: 'demo-vibelink' }, `trending-probe-${randomUUID()}`);
  try {
    const db = getFirestore(app);
    const roomId = `trend_${randomUUID().replaceAll('-', '')}`;
    const day = new Date().toISOString().slice(0, 10);
    const now = Date.now();
    const baseline = (await db.doc(`trending_daily/${day}`).get()).data()?.counts || {};
    await db.doc(`conversation_sessions/${roomId}`).set({ status: 'active', participants: ['alice', 'bob'] });
    const handler = createTrendingHandler({ db, now: () => now });
    const event = (revision, text) => ({ params: { roomId, messageId: 'm1' },
      data: { after: { data: () => ({ kind: 'text', senderId: 'alice', revision,
        text, createdAtMs: now }) } } });
    await handler(event(1, 'concert'), 'conversation_sessions');
    await handler(event(2, 'coffee'), 'conversation_sessions');
    await handler(event(1, 'concert'), 'conversation_sessions');
    const counts = (await db.doc(`trending_daily/${day}`).get()).data().counts;
    assert.equal(counts.music, baseline.music || 0);
    assert.equal(counts.coffee, (baseline.coffee || 0) + 1);
  } finally { await deleteApp(app); }
});

test('real Firestore ID cursors cover 43 receipts and expose a malformed receipt', async () => {
  const app = initializeApp({ projectId: 'demo-vibelink' }, `v2-pages-${randomUUID()}`);
  try {
    const db = getFirestore(app);
    const owner = `owner_${randomUUID().replaceAll('-', '')}`;
    const collection = db.collection(`conversation_memberships/${owner}/analysis_sources`);
    const batch = db.batch();
    for (let index = 0; index < 43; index++) {
      const roomId = `room-${String(index).padStart(12, '0')}`;
      batch.set(collection.doc(roomId), { schemaVersion: 1, source: 'conversation-service-v2',
        uid: owner, roomId, status: 'ended', endedAtMs: 1000 + index, messageCount: 1 });
    }
    await batch.commit();
    const service = createConversationService({ db });
    const overview = await loadFactualOverview((cursor, generation) =>
      service.analysisPage(owner, { cursor, generation }));
    assert.equal(overview.coverage.completedSessions, 43);
    assert.equal(overview.coverage.confirmedMessages, 43);

    const malformedId = 'room-999999999999';
    await collection.doc(malformedId).set({ schemaVersion: 1, source: 'conversation-service-v2',
      uid: owner, roomId: malformedId, status: 'ended', messageCount: 1 });
    await assert.rejects(loadFactualOverview((cursor, generation) =>
      service.analysisPage(owner, { cursor, generation })), /invalid-factual-page/);
  } finally {
    await deleteApp(app);
  }
});
