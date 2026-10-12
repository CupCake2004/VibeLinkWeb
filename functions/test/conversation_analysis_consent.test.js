'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createConversationService } = require('../conversation.service.js');

const roomId = 'room-analysis-0001';
const roomPath = `conversation_sessions/${roomId}`;

async function activeRoom() {
  const db = createMemoryFirestore();
  let time = 1000;
  const service = createConversationService({ db, now: () => time, newId: () => roomId });
  await service.match('alice', { requestId: 'request-analysis-a', durationMinutes: 15 });
  await service.match('bob', { requestId: 'request-analysis-b', durationMinutes: 15 });
  return { db, service, advance: () => { time += 1000; } };
}

test('contextual consent needs two separate server-confirmed grants and is idempotent', async () => {
  const { db, service, advance } = await activeRoom();
  const first = await service.setAnalysisConsent('alice', { roomId, enabled: true, uid: 'bob' });
  assert.equal(first.bothConsented, false);
  assert.equal(first.revision, 1);
  assert.deepEqual(db.read(roomPath).analysisConsent.grants, { alice: true, bob: false });
  assert.equal((await service.setAnalysisConsent('alice', { roomId, enabled: true })).duplicate, true);
  assert.equal(db.list(`${roomPath}/events`).filter(item => item.data.type === 'analysis_consent_changed').length, 1);
  advance();
  const second = await service.setAnalysisConsent('bob', { roomId, enabled: true });
  assert.equal(second.bothConsented, true);
  assert.equal(second.revision, 2);
  assert.deepEqual(db.read(roomPath).analysisConsent.grants, { alice: true, bob: true });
  const events = db.list(`${roomPath}/events`).filter(item => item.data.type === 'analysis_consent_changed');
  assert.deepEqual(events.map(item => [item.data.actorUid, item.data.enabled]), [['alice', true], ['bob', true]]);
  assert.ok(events.every(item => !('text' in item.data) && !('modelOutput' in item.data)));
});

test('revocation is immediate, durable and permitted after the room closes', async () => {
  const { db, service } = await activeRoom();
  await service.setAnalysisConsent('alice', { roomId, enabled: true });
  await service.setAnalysisConsent('bob', { roomId, enabled: true });
  await service.end('alice', { roomId });
  await assert.rejects(service.setAnalysisConsent('alice', { roomId, enabled: true }),
    error => error.reason === 'session-ended');
  const revoked = await service.setAnalysisConsent('alice', { roomId, enabled: false });
  assert.equal(revoked.bothConsented, false);
  assert.equal(db.read(roomPath).analysisConsent.grants.alice, false);
  assert.equal((await service.setAnalysisConsent('alice', { roomId, enabled: false })).duplicate, true);
});

test('a nonparticipant and malformed consent cannot change the room', async () => {
  const { db, service } = await activeRoom();
  await assert.rejects(service.setAnalysisConsent('mallory', { roomId, enabled: true }),
    error => error.reason === 'not-participant');
  await assert.rejects(service.setAnalysisConsent('alice', { roomId, enabled: 'true' }),
    error => error.reason === 'invalid-analysis-consent');
  assert.equal(db.read(roomPath).analysisConsent, undefined);
});
