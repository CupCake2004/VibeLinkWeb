'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createConversationService } = require('../conversation.service.js');

test('immutable factual pages cover more than 25 ended rooms without leaking a partner or hidden answers', async () => {
  const db = createMemoryFirestore();
  for (let i = 0; i < 45; i++) {
    const roomId = `room-${String(i).padStart(12, '0')}`;
    db.seed(`conversation_memberships/alice/analysis_sources/${roomId}`,
      { schemaVersion: 1, source: 'conversation-service-v2', uid: 'alice', roomId,
        status: 'ended', endedAtMs: 2000 + Math.floor(i / 2), messageCount: 2,
      completedPulseCount: 1, sharedPulseChoiceCount: 0, secretAnswer: 'never-project' });
    db.seed(`conversation_memberships/alice/requests/request-${String(i).padStart(12, '0')}`,
      { uid: 'alice', roomId, updatedAtMs: 9000 - i });
  }
  const service = createConversationService({ db });
  const pages = [];
  let cursor = null, generation = null;
  do {
    const page = await service.analysisPage('alice', { cursor, generation });
    pages.push(page);
    cursor = page.nextCursor; generation = page.generation;
  } while (cursor);
  assert.deepEqual(pages.map(page => page.sources.length), [20, 20, 5]);
  assert(pages.every(page => page.schemaVersion === 2 && page.generation === 0));
  assert.equal(pages.reduce((sum, page) => sum + page.coverage.confirmedMessages, 0), 90);
  assert.equal(new Set(pages.flatMap(page => page.sources.map(source => source.roomId))).size, 45);
  assert.equal(pages.at(-1).hasMore, false);
  assert.doesNotMatch(JSON.stringify(pages), /bob|secretAnswer|never-project|participants|messageText/);
  assert.equal((await service.analysisPage('carol')).sources.length, 0);
  await assert.rejects(service.analysisPage('carol', { cursor: 'room-000000000020', generation: 0 }),
    error => error.reason === 'invalid-analysis-cursor');
});

test('a page excludes forged, foreign and unfinished source receipts without ending the scan', async () => {
  const db = createMemoryFirestore();
  const base = { schemaVersion: 1, source: 'conversation-service-v2', uid: 'alice',
    status: 'ended', endedAtMs: 1, messageCount: 0 };
  db.seed('conversation_memberships/alice/analysis_sources/one',
    { ...base, roomId: 'one', guessCompletedCount: 1, guessFirstTryCount: 1 });
  db.seed('conversation_memberships/alice/analysis_sources/foreign',
    { ...base, roomId: 'foreign', uid: 'bob', endedAtMs: 2, messageCount: 4 });
  db.seed('conversation_memberships/alice/analysis_sources/open',
    { ...base, roomId: 'open', status: 'active', endedAtMs: 3 });
  db.seed('conversation_memberships/alice/analysis_sources/mismatch',
    { ...base, roomId: 'different', endedAtMs: 4 });
  const result = await createConversationService({ db }).analysisPage('alice');
  assert.equal(result.examinedSources, 4);
  assert.deepEqual(result.sources.map(source => source.roomId), ['one']);
  assert.equal(result.coverage.completedDiscoveryRounds, 1);
  assert.equal(result.coverage.firstTryDiscoveries, 1);
  assert.equal(result.coverage.confirmedMessages, 0);
});

test('malformed own cursor cannot widen a factual scan', async () => {
  const db = createMemoryFirestore();
  db.seed('conversation_memberships/alice/analysis_sources/room-000000000001',
    { schemaVersion: 1, source: 'conversation-service-v2', uid: 'alice',
      roomId: 'room-000000000001', status: 'ended', endedAtMs: 1, messageCount: 0 });
  db.seed('conversation_memberships/alice/analysis_sources/room-000000000002',
    { schemaVersion: 1, source: 'conversation-service-v2', uid: 'alice',
      roomId: 'room-000000000002', status: 'ended', messageCount: 0 });
  const service = createConversationService({ db });
  assert.equal((await service.analysisPage('alice')).sources.length, 1);
  await assert.rejects(service.analysisPage('alice', { cursor: 'room-000000000002', generation: 0 }),
    error => error.reason === 'invalid-analysis-cursor');
});

test('document ID pagination examines even a source missing its sort timestamp', async () => {
  const db = createMemoryFirestore();
  const source = { schemaVersion: 1, source: 'conversation-service-v2', uid: 'alice',
    status: 'ended', messageCount: 1 };
  db.seed('conversation_memberships/alice/analysis_sources/room-000000000001',
    { ...source, roomId: 'room-000000000001', endedAtMs: 1 });
  db.seed('conversation_memberships/alice/analysis_sources/room-000000000002',
    { ...source, roomId: 'room-000000000002' });
  const page = await createConversationService({ db }).analysisPage('alice');
  assert.equal(page.examinedSources, 2);
  assert.deepEqual(page.sources.map(item => item.roomId), ['room-000000000001']);
});

test('ending a room writes one owner-scoped source for each participant, despite retry', async () => {
  const db = createMemoryFirestore();
  const roomId = 'room-000000000001';
  let time = 1000;
  const service = createConversationService({ db, now: () => time, newId: () => roomId });
  await service.match('alice', { requestId: 'request-000000000001', durationMinutes: 15 });
  await service.match('bob', { requestId: 'request-000000000002', durationMinutes: 15 });
  await service.send('alice', { roomId, messageId: 'message-000000000001', text: 'Salut!' });
  time += 5000;
  await service.end('alice', { roomId });
  await service.end('bob', { roomId });
  for (const uid of ['alice', 'bob']) {
    const source = db.read(`conversation_memberships/${uid}/analysis_sources/${roomId}`);
    assert.equal(source.uid, uid);
    assert.equal(source.endedAtMs, time);
    assert.equal(source.messageCount, 1);
    assert.equal(db.list(`conversation_memberships/${uid}/analysis_sources`).length, 1);
    assert.equal(db.read(`conversation_memberships/${uid}/analysis_meta/index`).generation, 1);
  }
  assert.equal((await service.analysisPage('alice')).generation, 1);
  assert.equal((await service.analysisPage('alice')).coverage.confirmedMessages, 1);
});

test('a room closing between pages invalidates the old generation and a fresh scan succeeds', async () => {
  const db = createMemoryFirestore();
  for (let i = 0; i < 24; i++) {
    const roomId = `room-${String(i).padStart(12, '0')}`;
    db.seed(`conversation_memberships/alice/analysis_sources/${roomId}`,
      { schemaVersion: 1, source: 'conversation-service-v2', uid: 'alice', roomId,
        status: 'ended', endedAtMs: 100 + i, messageCount: 1 });
  }
  let time = 1000;
  const service = createConversationService({ db, now: () => time,
    newId: () => 'room-999999999999' });
  const first = await service.analysisPage('alice');
  assert.equal(first.generation, 0);
  assert.equal(first.hasMore, true);
  await assert.rejects(service.analysisPage('alice', { cursor: first.nextCursor }),
    error => error.reason === 'invalid-analysis-generation');
  await service.match('alice', { requestId: 'request-000000000001', durationMinutes: 15 });
  await service.match('bob', { requestId: 'request-000000000002', durationMinutes: 15 });
  time += 5000;
  await service.end('alice', { roomId: 'room-999999999999' });
  await assert.rejects(service.analysisPage('alice', {
    cursor: first.nextCursor, generation: first.generation,
  }), error => error.reason === 'analysis-history-changed');
  assert.equal((await service.analysisPage('alice')).generation, 1);
  assert.equal(db.read('conversation_memberships/alice/analysis_meta/index').generation, 1);
  assert.equal(db.read('conversation_memberships/bob/analysis_meta/index').generation, 1);
  await service.end('bob', { roomId: 'room-999999999999' });
  assert.equal(db.read('conversation_memberships/alice/analysis_meta/index').generation, 1);
});

test('concurrent close commands still advance each participant generation only once', async () => {
  const db = createMemoryFirestore();
  const roomId = 'room-888888888888';
  const service = createConversationService({ db, now: () => 1000, newId: () => roomId });
  await service.match('alice', { requestId: 'request-000000000011', durationMinutes: 15 });
  await service.match('bob', { requestId: 'request-000000000012', durationMinutes: 15 });
  await Promise.all(['alice', 'bob'].map(uid => service.end(uid, { roomId })));
  for (const uid of ['alice', 'bob']) {
    assert.equal(db.read(`conversation_memberships/${uid}/analysis_meta/index`).generation, 1);
    assert.equal(db.list(`conversation_memberships/${uid}/analysis_sources`).length, 1);
  }
});

test('an owner-mismatched generation document fails closed', async () => {
  const db = createMemoryFirestore();
  db.seed('conversation_memberships/alice/analysis_meta/index',
    { schemaVersion: 1, uid: 'bob', generation: 5 });
  const service = createConversationService({ db });
  await assert.rejects(service.analysisPage('alice'),
    error => error.reason === 'invalid-analysis-generation');
});
