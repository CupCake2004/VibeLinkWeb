// Explicit opt-in: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 GCLOUD_PROJECT=demo-vibelink.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test, after } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';

assert.equal(process.env.GCLOUD_PROJECT, 'demo-vibelink');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
const rules = await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8');
const environment = await initializeTestEnvironment({
  projectId: 'demo-vibelink', firestore: { host: '127.0.0.1', port: 8080, rules },
});
after(() => environment.cleanup());

test('only the intended recipient can read an E2EE envelope; all clients are read-only', async () => {
  await environment.clearFirestore();
  await environment.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await db.doc('conversation_sessions/room-e2ee').set({
      schemaVersion: 2, participants: ['alice', 'bob'], encryptionMode: 'e2ee-v1', status: 'active',
    });
    await db.doc('conversation_sessions/room-e2ee/e2ee_envelopes/envelope-1').set({
      targetUserId: 'bob', targetDeviceId: 1, senderUserId: 'alice', ciphertext: 'b3BhcXVl',
    });
    await db.doc('conversation_sessions/room-e2ee/messages/accidental-plaintext').set({
      senderId: 'alice', text: 'must remain inaccessible',
    });
    await db.doc('conversation_sessions/room-legacy').set({
      schemaVersion: 2, participants: ['alice', 'bob'], status: 'active',
    });
    await db.doc('conversation_sessions/room-legacy/messages/legacy-plaintext').set({
      senderId: 'alice', text: 'legacy room is still readable',
    });
    await db.doc('conversation_sessions/room-e2ee/e2ee_send_operations/op-1').set({
      contentDigest: 'secret',
    });
    await db.doc('conversation_e2ee_accounts/bob/devices/1').set({
      registered: true, enabled: true, identity: 'public',
    });
  });
  const alice = environment.authenticatedContext('alice').firestore();
  const bob = environment.authenticatedContext('bob').firestore();
  const stranger = environment.authenticatedContext('stranger').firestore();
  const path = 'conversation_sessions/room-e2ee/e2ee_envelopes/envelope-1';
  await assertSucceeds(bob.doc(path).get());
  await assertFails(bob.doc('conversation_sessions/room-e2ee/messages/accidental-plaintext').get());
  await assertSucceeds(bob.doc('conversation_sessions/room-legacy/messages/legacy-plaintext').get());
  await assertFails(alice.doc(path).get());
  await assertFails(stranger.doc(path).get());
  await assertFails(bob.doc(path).set({ text: 'forged' }));
  await assertFails(alice.doc('conversation_sessions/room-e2ee/e2ee_send_operations/op-1').get());
  await assertFails(bob.doc('conversation_e2ee_accounts/bob/devices/1').set({ registered: false }));
  await assertFails(bob.doc('conversation_e2ee_accounts/bob/devices/1').get());
  await assertSucceeds(bob.collection('conversation_sessions/room-e2ee/e2ee_envelopes')
    .where('targetUserId', '==', 'bob').get());
  await assertFails(alice.collection('conversation_sessions/room-e2ee/e2ee_envelopes').get());
});
