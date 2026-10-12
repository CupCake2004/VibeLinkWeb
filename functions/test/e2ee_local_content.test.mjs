import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { test } from 'node:test';
import { sealLocalMessage, openLocalMessage } from '../../frontend/crypto/local-conversation-store.mjs';

test('local content ciphertext binds account, room and message ID', async () => {
  const key = await webcrypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false,
    ['encrypt', 'decrypt']);
  const input = { uid: 'alice', roomId: 'room_0123456789abcdef',
    messageId: 'message_0123456789abcdef', key, webCrypto: webcrypto };
  const message = { senderUid: 'bob', body: 'Salut, doar pe dispozitiv', sentAtMs: 1790000000000 };
  const record = await sealLocalMessage({ ...input, message });
  assert.ok(!JSON.stringify(record).includes(message.body));
  assert.deepEqual(await openLocalMessage({ ...input, record }), {
    ...message, id: input.messageId, roomId: input.roomId,
  });
  await assert.rejects(openLocalMessage({ ...input, uid: 'mallory', record }),
    error => error?.name === 'OperationError');
  await assert.rejects(openLocalMessage({ ...input, roomId: 'room_ffffffffffffffff', record }),
    /binding-mismatch/);
  await assert.rejects(openLocalMessage({ ...input, messageId: 'message_ffffffffffffffff', record }),
    /binding-mismatch/);
});
