const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseEncryptedEnvelope } = require('../conversation.e2ee-envelope');

const peers = { authenticatedUid: 'alice', participantIds: ['alice', 'bob'] };
const envelope = () => ({
  senderUserId: 'alice', senderDeviceId: 1, targetUserId: 'bob', targetDeviceId: 1,
  ciphertext: Buffer.from('opaque encrypted bytes').toString('base64'),
  messageType: 'ciphertext', deliveryClass: 'user-visible', contentKind: 'message',
  timestamp: 1790000000000, clientMessageId: 'e5cd7d6c-4430-48c9-af5e-9098441d48df',
});

test('accepts only an opaque, room-directed 1:1 envelope', () => {
  assert.deepEqual(parseEncryptedEnvelope(envelope(), peers), envelope());
  assert.throws(() => parseEncryptedEnvelope({ ...envelope(), text: 'secret' }, peers),
    /unexpected-e2ee-field/);
  assert.throws(() => parseEncryptedEnvelope({ ...envelope(), plaintext: 'secret' }, peers),
    /unexpected-e2ee-field/);
  assert.throws(() => parseEncryptedEnvelope({ ...envelope(), targetUserId: 'mallory' }, peers),
    /invalid-e2ee-direction/);
  assert.throws(() => parseEncryptedEnvelope(envelope(), { authenticatedUid: 'mallory', participantIds: ['alice', 'bob'] }),
    /invalid-e2ee-participants/);
});

test('rejects malformed payloads and unsupported relay modes', () => {
  assert.throws(() => parseEncryptedEnvelope({ ...envelope(), ciphertext: 'not base64!' }, peers),
    /invalid-e2ee-ciphertext/);
  assert.throws(() => parseEncryptedEnvelope({ ...envelope(), ciphertext: Buffer.alloc(65537).toString('base64') }, peers),
    /invalid-e2ee-ciphertext/);
  for (const messageType of ['retry_request', 'sender_key', 'unidentified_sender'])
    assert.throws(() => parseEncryptedEnvelope({ ...envelope(), messageType }, peers),
      /unsupported-e2ee-envelope/);
  assert.throws(() => parseEncryptedEnvelope({ ...envelope(), id: 'server-owned' }, peers),
    /unexpected-e2ee-field/);
});
