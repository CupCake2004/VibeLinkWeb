// Never point this probe at production. Run only with demo-vibelink emulator.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { createE2eeKeyService } = require('../conversation.e2ee.keys.js');
const { createConversationService } = require('../conversation.service.js');
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' ||
    process.env.GCLOUD_PROJECT !== 'demo-vibelink')
  throw new Error('This probe requires the local demo Firestore emulator');

test('real Firestore keeps plaintext and E2EE queues separate, then creates an E2EE room', async () => {
  const app = initializeApp({ projectId: 'demo-vibelink' }, `match-${randomUUID()}`);
  try {
    const db = getFirestore(app);
    const sdk = await import('@open-e2ee/signal-protocol-sdk/keys');
    const keys = createE2eeKeyService({ db });
    const chat = createConversationService({ db });
    const uid = prefix => `${prefix}_${randomUUID().replaceAll('-', '')}`;
    const [alice, bob, charlie] = [uid('alice'), uid('bob'), uid('charlie')];
    const time = Date.now();
    for (const user of [alice, bob]) {
      const grant = { schemaVersion: 1, uid: user, enabled: true, expiresAtMs: time + 600000 };
      await Promise.all([
        db.doc(`conversation_v2_pilots/${user}`).set(grant),
        db.doc(`conversation_e2ee_pilots/${user}`).set(grant),
      ]);
      const pair = await sdk.generateIdentityKeyPair();
      await keys.registerPrimary(user, { identity: { version: 1,
        x25519PublicKey: pair.dhKey.publicKey,
        ed25519PublicKey: pair.signingKey.publicKey }, registrationId: pair.registrationId });
      const ec = await sdk.generateEcSignedPreKey(pair, 100);
      const kem = await sdk.generateKyberLastResortPreKey(pair, 101);
      await keys.uploadPreKeys(user, { deviceId: 1, keys: [
        { type: 'ecSignedPreKey', keyId: ec.keyId, publicKey: ec.publicKey, signature: ec.signature },
        { type: 'kemLastResortPreKey', keyId: kem.keyId,
          publicKey: kem.publicKey, signature: kem.signature },
      ] });
    }
    const aliceState = await chat.matchE2ee(alice, { requestId: randomUUID(), durationMinutes: 15 });
    assert.equal(aliceState.status, 'queued');
    assert.equal((await chat.match(charlie, { requestId: randomUUID(), durationMinutes: 15 })).status, 'queued');
    const bobState = await chat.matchE2ee(bob, { requestId: randomUUID(), durationMinutes: 15 });
    assert.equal(bobState.status, 'active');
    assert.equal(bobState.room.encryptionMode, 'e2ee-v1');
    assert.deepEqual(bobState.room.participants, [alice, bob]);
    assert.equal((await db.doc(`conversation_sessions/${bobState.roomId}`).get()).data().encryptionMode, 'e2ee-v1');
    assert.equal((await db.doc(`conversation_match_pools/15/e2ee_members/${alice}`).get()).exists, false);
    assert.equal((await db.doc(`conversation_match_pools/15/members/${charlie}`).get()).exists, true);
    await assert.rejects(chat.send(alice, { roomId: bobState.roomId,
      messageId: randomUUID(), text: 'must not be stored' }),
    error => error.reason === 'plaintext-disabled-in-e2ee-room');
  } finally { await deleteApp(app); }
});
