// Never point this probe at production. Run only with demo-vibelink emulator.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { createE2eeKeyService } = require('../conversation.e2ee.keys.js');
const { createE2eeMailboxService } = require('../conversation.e2ee.service.js');
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' ||
    process.env.GCLOUD_PROJECT !== 'demo-vibelink')
  throw new Error('This probe requires the local demo Firestore emulator');

test('real Firestore atomically consumes PQ prekeys and delivers one opaque envelope', async () => {
  const app = initializeApp({ projectId: 'demo-vibelink' }, `e2ee-${randomUUID()}`);
  try {
    const sdk = await import('@open-e2ee/signal-protocol-sdk/keys');
    const db = getFirestore(app);
    const uid = prefix => `${prefix}_${randomUUID().replaceAll('-', '')}`;
    const alice = uid('alice'), bob = uid('bob'), roomId = randomUUID();
    const keys = createE2eeKeyService({ db }), mailbox = createE2eeMailboxService({ db });
    const now = Date.now();
    await db.doc(`conversation_sessions/${roomId}`).set({ schemaVersion: 2,
      participants: [alice, bob], encryptionMode: 'e2ee-v1', status: 'active',
      startedAtMs: now, endsAtMs: now + 15 * 60000, messageCount: 0,
      textMessageSenders: [] });
    await Promise.all([alice, bob].map(user => db.doc(`conversation_memberships/${user}`)
      .set({ uid: user, roomId, status: 'active' })));
    const pair = await sdk.generateIdentityKeyPair();
    const identity = { version: 1, x25519PublicKey: pair.dhKey.publicKey,
      ed25519PublicKey: pair.signingKey.publicKey };
    await keys.registerPrimary(bob, { identity, registrationId: pair.registrationId });
    const ec = await sdk.generateEcSignedPreKey(pair, 15);
    const kem = await sdk.generateKyberLastResortPreKey(pair, 16);
    const ecOnce = (await sdk.generateEcOneTimePreKeys(1, 17))[0];
    const kemOnce = (await sdk.generateKemOneTimePreKeys(pair, 1, 18))[0];
    await keys.uploadPreKeys(bob, { deviceId: 1, keys: [
      { type: 'ecSignedPreKey', keyId: ec.keyId, publicKey: ec.publicKey, signature: ec.signature },
      { type: 'kemLastResortPreKey', keyId: kem.keyId, publicKey: kem.publicKey, signature: kem.signature },
      { type: 'ecPreKey', keyId: ecOnce.keyId, publicKey: ecOnce.publicKey },
      { type: 'kemOneTimePreKey', keyId: kemOnce.keyId,
        publicKey: kemOnce.publicKey, signature: kemOnce.signature },
    ] });
    await db.doc(`conversation_e2ee_accounts/${alice}/devices/1`).set({
      registered: true, enabled: true, registrationId: 19,
    });
    const bundle = await keys.fetchBundle(alice, { targetUid: bob, roomId, deviceId: 1 });
    assert.equal(bundle.ecOneTimePreKey.keyId, 17);
    assert.equal(bundle.kemOneTimePreKey.keyId, 18);
    const subsequent = await keys.fetchBundle(alice, { targetUid: bob, roomId, deviceId: 1 });
    assert.equal(subsequent.ecOneTimePreKey, null);
    assert.equal(subsequent.kemLastResortPreKey.keyId, 16);
    const envelope = { senderUserId: alice, senderDeviceId: 1,
      targetUserId: bob, targetDeviceId: 1,
      ciphertext: Buffer.from('opaque bytes only').toString('base64'),
      messageType: 'prekey_bundle', recipientRegistrationId: pair.registrationId,
      deliveryClass: 'user-visible', contentKind: 'message', timestamp: now,
      clientMessageId: randomUUID() };
    const input = { roomId, envelope };
    const results = await Promise.all([mailbox.send(alice, input), mailbox.send(alice, input)]);
    assert.equal(results.filter(result => !result.duplicate).length, 1);
    const id = results[0].messageId;
    const stored = (await db.doc(`conversation_sessions/${roomId}/e2ee_envelopes/${id}`).get()).data();
    assert.equal(stored.targetUserId, bob);
    assert.equal(stored.text, undefined);
    await assert.rejects(mailbox.acknowledge(alice, { roomId, messageId: id, deviceId: 1 }),
      error => error.reason === 'not-envelope-recipient');
    assert.equal((await mailbox.acknowledge(bob, { roomId, messageId: id, deviceId: 1 })).acknowledged, true);
    assert.equal((await db.doc(`conversation_sessions/${roomId}/e2ee_envelopes/${id}`).get()).exists, false);
  } finally { await deleteApp(app); }
});
