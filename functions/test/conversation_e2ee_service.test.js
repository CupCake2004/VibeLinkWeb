'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createE2eeMailboxService, ENVELOPE_TTL_MS } = require('../conversation.e2ee.service');
const { createConversationService } = require('../conversation.service');
const { SPARKS } = require('../conversation.pulse');

const ROOM = 'room_0123456789abcdef';
const NOW = 1790000000000;
function setup() {
  const db = createMemoryFirestore();
  db.seed(`conversation_sessions/${ROOM}`, { schemaVersion: 2, encryptionMode: 'e2ee-v1',
    participants: ['alice', 'bob'], status: 'active', endsAtMs: NOW + 900000,
    messageCount: 0, textMessageSenders: [] });
  db.seed('conversation_memberships/alice', { uid: 'alice', roomId: ROOM, status: 'active' });
  db.seed('conversation_memberships/bob', { uid: 'bob', roomId: ROOM, status: 'active' });
  db.seed('conversation_e2ee_accounts/alice/devices/1', { registered: true, enabled: true, registrationId: 10 });
  db.seed('conversation_e2ee_accounts/bob/devices/1', { registered: true, enabled: true, registrationId: 20 });
  return { db, service: createE2eeMailboxService({ db, now: () => NOW }) };
}
function request(overrides = {}) {
  return { roomId: ROOM, envelope: {
    senderUserId: 'alice', senderDeviceId: 1, targetUserId: 'bob', targetDeviceId: 1,
    ciphertext: Buffer.from('encrypted payload').toString('base64'),
    messageType: 'prekey_bundle', recipientRegistrationId: 20,
    deliveryClass: 'user-visible', contentKind: 'message',
    timestamp: NOW, clientMessageId: 'e5cd7d6c-4430-48c9-af5e-9098441d48df',
    ...overrides,
  } };
}

test('relay stores opaque ciphertext once, never plaintext, and recipient acknowledges', async () => {
  const { db, service } = setup();
  const first = await service.send('alice', request());
  assert.equal(first.accepted, true);
  assert.equal(first.duplicate, false);
  assert.equal(first.expiresAt, NOW + ENVELOPE_TTL_MS);
  const path = `conversation_sessions/${ROOM}/e2ee_envelopes/${first.messageId}`;
  const stored = db.read(path);
  assert.equal(stored.targetUserId, 'bob');
  assert.equal(stored.ciphertext, request().envelope.ciphertext);
  assert.equal(Object.hasOwn(stored, 'text'), false);
  assert.equal(JSON.stringify(stored).includes('encrypted payload'), false);
  assert.equal(db.read(`conversation_sessions/${ROOM}`).encryptedMessageCount, 1);
  assert.equal((await service.send('alice', request())).duplicate, true);
  assert.equal(db.read(`conversation_sessions/${ROOM}`).messageCount, 1);
  await assert.rejects(service.acknowledge('alice', { roomId: ROOM, messageId: first.messageId, deviceId: 1 }),
    /not-envelope-recipient/);
  assert.deepEqual(await service.acknowledge('bob', { roomId: ROOM, messageId: first.messageId, deviceId: 1 }),
    { acknowledged: true, duplicate: false });
  assert.equal(db.read(path), undefined);
  assert.equal((await service.send('alice', request())).duplicate, true);
  assert.equal(db.read(path), undefined);
});

test('relay rejects plaintext, impersonation, stale devices and reuse of operation IDs', async () => {
  const { db, service } = setup();
  await assert.rejects(service.send('alice', { ...request(), text: 'secret' }), /invalid-e2ee-command/);
  await assert.rejects(service.send('alice', request({ text: 'secret' })), /unexpected-e2ee-field/);
  await assert.rejects(service.send('alice', request({ senderUserId: 'bob' })), /invalid-e2ee-direction/);
  await assert.rejects(service.send('alice', request({ recipientRegistrationId: 21 })), /stale-e2ee-device/);
  await service.send('alice', request());
  await assert.rejects(service.send('alice', request({ ciphertext: Buffer.from('changed').toString('base64') })),
    /e2ee-message-id-reused/);
  assert.equal(db.list(`conversation_sessions/${ROOM}/e2ee_envelopes`).length, 1);
});

test('relay denies plaintext rooms, blocked peers, unavailable devices and expired rooms', async () => {
  const { db, service } = setup();
  db.seed(`conversation_sessions/${ROOM}`, { ...db.read(`conversation_sessions/${ROOM}`), encryptionMode: 'plaintext' });
  await assert.rejects(service.send('alice', request()), /room-not-e2ee/);
  db.seed(`conversation_sessions/${ROOM}`, { ...db.read(`conversation_sessions/${ROOM}`), encryptionMode: 'e2ee-v1' });
  db.seed('user_blocks/block_alice_bob', { blockerId: 'alice', blockedId: 'bob' });
  await assert.rejects(service.send('alice', request()), /participant-blocked/);
  db.seed('user_blocks/block_alice_bob', { blockerId: 'charlie', blockedId: 'dana' });
  db.seed('conversation_e2ee_accounts/bob/devices/1', { registered: true, enabled: false, registrationId: 20 });
  await assert.rejects(service.send('alice', request()), /e2ee-device-unavailable/);
  db.seed('conversation_e2ee_accounts/bob/devices/1', { registered: true, enabled: true, registrationId: 20 });
  db.seed(`conversation_sessions/${ROOM}`, { ...db.read(`conversation_sessions/${ROOM}`), endsAtMs: NOW });
  assert.equal((await service.send('alice', request())).accepted, false);
  assert.equal(db.list(`conversation_sessions/${ROOM}/e2ee_envelopes`).length, 0);
});

test('parallel duplicate requests have one durable envelope', async () => {
  const { db, service } = setup();
  const results = await Promise.all([service.send('alice', request()), service.send('alice', request())]);
  assert.equal(results.filter(result => !result.duplicate).length, 1);
  assert.equal(db.list(`conversation_sessions/${ROOM}/e2ee_envelopes`).length, 1);
  assert.equal(db.retryCount >= 1, true);
});

test('an E2EE room cannot use the old plaintext send or edit routes', async () => {
  const { db } = setup();
  const plaintext = createConversationService({ db, now: () => NOW });
  await assert.rejects(plaintext.send('alice', {
    roomId: ROOM, messageId: 'message_0123456789abcdef', text: 'not encrypted',
  }), /plaintext-disabled-in-e2ee-room/);
  await assert.rejects(plaintext.editMessage('alice', {
    roomId: ROOM, clientMessageId: 'message_0123456789abcdef',
    operationId: 'operation_0123456789abcdef', expectedRevision: 1, text: 'not encrypted',
  }), /plaintext-disabled-in-e2ee-room/);
  await assert.rejects(plaintext.pulseState('alice', { roomId: ROOM }),
    /plaintext-games-disabled-in-e2ee-room/);
  await assert.rejects(plaintext.pulse('alice', {
    roomId: ROOM, roundId: 'round_0123456789abcdef', action: 'skip',
  }), /plaintext-games-disabled-in-e2ee-room/);
  await assert.rejects(plaintext.guessState('alice', { roomId: ROOM }),
    /plaintext-games-disabled-in-e2ee-room/);
  await assert.rejects(plaintext.guess('alice', {
    roomId: ROOM, gameId: 'game_0123456789abcdef', action: 'skip',
  }), /plaintext-games-disabled-in-e2ee-room/);
  await assert.rejects(plaintext.sendPrompt('alice', {
    roomId: ROOM, promptId: SPARKS[0].id, language: 'ro',
  }), /plaintext-games-disabled-in-e2ee-room/);
  assert.equal(db.list(`conversation_sessions/${ROOM}/messages`).length, 0);
});
