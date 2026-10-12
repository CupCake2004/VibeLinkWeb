'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createE2eeKeyService } = require('../conversation.e2ee.keys');

const ROOM = 'room_0123456789abcdef';
const NOW = 1790000000000;

test('new account exposes empty inventory so the SDK can provision its first device', async () => {
  const service = createE2eeKeyService({ db: createMemoryFirestore(), now: () => NOW });
  assert.deepEqual(await service.getInventory('alice'), {
    ecSignedPreKey: null, kemLastResortPreKey: null,
    ecOneTimePreKeyCount: 0, kemOneTimePreKeyCount: 0,
  });
});

async function materials() {
  const sdk = await import('@open-e2ee/signal-protocol-sdk/keys');
  const pair = await sdk.generateIdentityKeyPair();
  const ecSigned = await sdk.generateEcSignedPreKey(pair, 12);
  const ecOne = (await sdk.generateEcOneTimePreKeys(1, 21))[0];
  const kemLast = await sdk.generateKyberLastResortPreKey(pair, 31);
  const kemOne = (await sdk.generateKemOneTimePreKeys(pair, 1, 41))[0];
  return {
    identity: { version: 1, x25519PublicKey: pair.dhKey.publicKey,
      ed25519PublicKey: pair.signingKey.publicKey },
    registrationId: pair.registrationId,
    keys: [
      { type: 'ecSignedPreKey', keyId: ecSigned.keyId,
        publicKey: ecSigned.publicKey, signature: ecSigned.signature },
      { type: 'ecPreKey', keyId: ecOne.keyId, publicKey: ecOne.publicKey },
      { type: 'kemLastResortPreKey', keyId: kemLast.keyId,
        publicKey: kemLast.publicKey, signature: kemLast.signature },
      { type: 'kemOneTimePreKey', keyId: kemOne.keyId,
        publicKey: kemOne.publicKey, signature: kemOne.signature },
    ],
  };
}

test('real SDK prekeys upload and are consumed once in a room-authorized PQ bundle', async () => {
  const db = createMemoryFirestore(), service = createE2eeKeyService({ db, now: () => NOW });
  const generated = await materials();
  const registration = { identity: generated.identity, registrationId: generated.registrationId };
  assert.deepEqual(await service.registerPrimary('bob', registration), { deviceId: 1, duplicate: false });
  assert.deepEqual(await service.registerPrimary('bob', registration), { deviceId: 1, duplicate: true });
  const uploaded = await service.uploadPreKeys('bob', { deviceId: 1, keys: generated.keys });
  assert.equal(uploaded.uploaded, 4);
  assert.equal((await service.uploadPreKeys('bob', { deviceId: 1, keys: generated.keys })).duplicate, 4);
  const inventory = await service.getInventory('bob');
  assert.equal(inventory.ecOneTimePreKeyCount, 1);
  assert.equal(inventory.kemOneTimePreKeyCount, 1);
  await assert.rejects(service.getDevices('alice', { targetUid: 'bob', roomId: ROOM }),
    /not-e2ee-participants/);
  db.seed(`conversation_sessions/${ROOM}`, { schemaVersion: 2, encryptionMode: 'e2ee-v1',
    participants: ['alice', 'bob'], status: 'active', endsAtMs: NOW + 900000 });
  assert.equal((await service.getDevices('alice', { targetUid: 'bob', roomId: ROOM }))[0].deviceId, 1);
  assert.deepEqual(await service.getIdentity('alice', { targetUid: 'bob', roomId: ROOM }), generated.identity);
  const input = { targetUid: 'bob', roomId: ROOM, deviceId: 1 };
  await assert.rejects(service.fetchBundle('mallory', input), /not-e2ee-participants/);
  const first = await service.fetchBundle('alice', input);
  assert.deepEqual(first.identity, generated.identity);
  assert.equal(first.registrationId, generated.registrationId);
  assert.equal(first.ecOneTimePreKey.keyId, 21);
  assert.equal(first.kemOneTimePreKey.keyId, 41);
  assert.equal(first.kemLastResortPreKey, null);
  const second = await service.fetchBundle('alice', input);
  assert.equal(second.ecOneTimePreKey, null);
  assert.equal(second.kemOneTimePreKey, null);
  assert.equal(second.kemLastResortPreKey.keyId, 31);
  assert.equal(db.read('conversation_e2ee_accounts/bob/devices/1/prekeys/ecPreKey_21').status, 'consumed');
  await assert.rejects(service.uploadPreKeys('bob', { deviceId: 1, keys: [generated.keys[1]] }),
    /e2ee-prekey-id-reused/);
  assert.doesNotMatch(JSON.stringify(db.read('conversation_e2ee_accounts/bob')),
    /privateKey|signingKey|dhKey/);
});

test('invalid signatures, replacement identities, and private-key fields fail closed', async () => {
  const db = createMemoryFirestore(), service = createE2eeKeyService({ db, now: () => NOW });
  const generated = await materials();
  await service.registerPrimary('bob', { identity: generated.identity, registrationId: generated.registrationId });
  await assert.rejects(service.registerPrimary('bob', { registrationId: generated.registrationId,
    identity: { ...generated.identity, x25519PublicKey: Buffer.alloc(32, 3).toString('base64') } }),
  /e2ee-identity-change-requires-recovery/);
  await assert.rejects(service.uploadPreKeys('bob', { deviceId: 1,
    keys: [{ ...generated.keys[0], signature: Buffer.alloc(64, 1).toString('base64') }] }),
  /invalid-e2ee-signature/);
  await assert.rejects(service.uploadPreKeys('bob', { deviceId: 1,
    keys: [{ ...generated.keys[1], privateKey: 'never' }] }), /invalid-e2ee-prekey/);
  assert.equal(db.list('conversation_e2ee_accounts/bob/devices/1/prekeys').length, 0);
});
