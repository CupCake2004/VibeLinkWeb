'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createConversationService } = require('../conversation.service');

const REQUEST_A = 'request_0000000000000001';
const REQUEST_B = 'request_0000000000000002';
const REQUEST_C = 'request_0000000000000003';
const NOW = Date.now();

function setup() {
  const db = createMemoryFirestore();
  let now = NOW;
  const service = createConversationService({ db, now: () => now });
  function ready(uid) {
    const grant = { schemaVersion: 1, uid, enabled: true, expiresAtMs: NOW + 600000 };
    db.seed(`conversation_v2_pilots/${uid}`, grant);
    db.seed(`conversation_e2ee_pilots/${uid}`, grant);
    db.seed(`conversation_e2ee_accounts/${uid}`, {
      identity: { version: 1, x25519PublicKey: 'public', ed25519PublicKey: 'public' },
    });
    db.seed(`conversation_e2ee_accounts/${uid}/devices/1`, {
      registered: true, enabled: true, registrationId: 5,
      ecSignedPreKeyId: 11, kemLastResortPreKeyId: 12,
    });
    db.seed(`conversation_e2ee_accounts/${uid}/devices/1/prekeys/ecSignedPreKey_11`,
      { status: 'active' });
    db.seed(`conversation_e2ee_accounts/${uid}/devices/1/prekeys/kemLastResortPreKey_12`,
      { status: 'active' });
  }
  return { db, service, ready, advance: ms => { now += ms; } };
}

test('E2EE matchmaking is separate from plaintext and creates only an encrypted room', async () => {
  const { db, service, ready } = setup();
  ready('alice'); ready('bob');
  assert.equal((await service.matchE2ee('alice', {
    requestId: REQUEST_A, durationMinutes: 15,
  })).status, 'queued');
  assert.equal(db.list('conversation_match_pools/15/e2ee_members').length, 1);
  assert.equal((await service.match('charlie', {
    requestId: REQUEST_C, durationMinutes: 15,
  })).status, 'queued');
  assert.equal(db.list('conversation_match_pools/15/members').length, 1);
  const matched = await service.matchE2ee('bob', { requestId: REQUEST_B, durationMinutes: 15 });
  assert.equal(matched.status, 'active');
  assert.equal(matched.room.encryptionMode, 'e2ee-v1');
  assert.deepEqual(matched.room.participants, ['alice', 'bob']);
  assert.equal(db.list('conversation_match_pools/15/e2ee_members').length, 0);
  assert.equal(db.list('conversation_match_pools/15/members').length, 1);
  assert.equal(db.read(`conversation_sessions/${matched.roomId}`).encryptionMode, 'e2ee-v1');
  await assert.rejects(service.match('alice', { requestId: REQUEST_A, durationMinutes: 15 }),
    /session-mode-conflict/);
});

test('missing keys, revoked peer grant and client-supplied encryption mode fail closed', async () => {
  const { db, service, ready, advance } = setup();
  ready('alice'); ready('bob');
  await assert.rejects(service.matchE2ee('charlie', {
    requestId: REQUEST_C, durationMinutes: 15,
  }), /e2ee-device-not-ready/);
  await assert.rejects(service.match('alice', {
    requestId: REQUEST_A, durationMinutes: 15, encryptionMode: 'e2ee-v1',
  }), /encryption-mode-server-owned/);
  await service.matchE2ee('alice', { requestId: REQUEST_A, durationMinutes: 15 });
  advance(1000);
  // Revoke Alice while her queue lease is still live.
  db.seed('conversation_e2ee_pilots/alice', {
    schemaVersion: 1, uid: 'alice', enabled: false, expiresAtMs: NOW + 600000,
  });
  const state = await service.matchE2ee('bob', { requestId: REQUEST_B, durationMinutes: 15 });
  assert.equal(state.status, 'queued');
  assert.equal(db.read('conversation_memberships/alice').status, 'cancelled');
  assert.equal(db.list('conversation_match_pools/15/e2ee_members').length, 1);
});
