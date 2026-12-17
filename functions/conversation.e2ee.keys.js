'use strict';
const { requireCurrentE2eeAuth } = require('./conversation.e2ee.authorization');
const { resolvePartner } = require('./conversation.privacy');
const { blockedPeers } = require('./conversation.blocks');
const { requireProductOpen, sameProductLane } = require('./conversation.product');

const { accountAllowed, fail, requireId, requireUid } = require('./conversation.logic');

const ACCOUNTS = 'conversation_e2ee_accounts';
const MAX_UPLOAD = 220;
const MAX_ACTIVE_ONE_TIME = 250;
const TYPES = new Set(['ecPreKey', 'ecSignedPreKey', 'kemOneTimePreKey', 'kemLastResortPreKey']);
const keyVerifier = import('@open-e2ee/signal-protocol-sdk/keys');
const oneTime = type => type === 'ecPreKey' || type === 'kemOneTimePreKey';
const signed = type => type !== 'ecPreKey';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const only = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).every(key => keys.includes(key));

function canonicalBytes(value, size, reason) {
  if (typeof value !== 'string' || value.length % 4 !== 0 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))
    fail('invalid-argument', reason);
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length !== size || bytes.toString('base64') !== value)
    fail('invalid-argument', reason);
  return bytes;
}

function parseIdentity(identity) {
  if (!only(identity, ['version', 'x25519PublicKey', 'ed25519PublicKey']) ||
      identity.version !== 1) fail('invalid-argument', 'invalid-e2ee-identity');
  canonicalBytes(identity.x25519PublicKey, 32, 'invalid-e2ee-identity');
  canonicalBytes(identity.ed25519PublicKey, 32, 'invalid-e2ee-identity');
  return { version: 1, x25519PublicKey: identity.x25519PublicKey,
    ed25519PublicKey: identity.ed25519PublicKey };
}

function parsePreKey(key) {
  if (!only(key, ['type', 'keyId', 'publicKey', 'signature']) || !TYPES.has(key.type) ||
      !Number.isSafeInteger(key.keyId) || key.keyId < 0 || key.keyId > 0xffffffff)
    fail('invalid-argument', 'invalid-e2ee-prekey');
  const kem = key.type.startsWith('kem');
  const bytes = canonicalBytes(key.publicKey, kem ? 1569 : 32, 'invalid-e2ee-prekey');
  if (kem && bytes[0] !== 0x0a) fail('invalid-argument', 'invalid-e2ee-kem-tag');
  if (signed(key.type)) canonicalBytes(key.signature, 64, 'invalid-e2ee-signature');
  else if (key.signature !== undefined) fail('invalid-argument', 'unexpected-e2ee-signature');
  return { type: key.type, keyId: key.keyId, publicKey: key.publicKey,
    ...(signed(key.type) ? { signature: key.signature } : {}) };
}

function createE2eeKeyService({ db, now = Date.now, authTimeSec = null, product = false } = {}) {
  if (!db?.runTransaction) throw new TypeError('Firestore required');
  const command = action => db.runTransaction(async tx => {
    if(product)await requireProductOpen(db,tx);
    return action(tx);
  });
  const accountRef = uid => db.doc(`${ACCOUNTS}/${uid}`);
  const deviceRef = uid => db.doc(`${ACCOUNTS}/${uid}/devices/1`);
  // Generation 1 keeps the deployed document layout. After a verified device
  // replacement, fresh keys use a separate namespace so stale/consumed key
  // IDs from the old installation cannot be reused or returned in a bundle.
  const keyRef = (uid, type, keyId, generation = 1) => db.doc(generation === 1
    ? `${ACCOUNTS}/${uid}/devices/1/prekeys/${type}_${keyId}`
    : `${ACCOUNTS}/${uid}/devices/1/generations/${generation}/prekeys/${type}_${keyId}`);

  // A private room's partner is addressed by alias; resolve it to the account
  // inside the transaction. Legacy rooms and the requester's own keys keep the uid.
  async function partnerFor(tx, requesterUid, requestedUid, roomId) {
    if (requestedUid === requesterUid || roomId === undefined) return requestedUid;
    const room = (await tx.get(db.doc(`conversation_sessions/${requireId(roomId)}`))).data();
    return resolvePartner(room, requesterUid, requestedUid);
  }

  async function authorizeTarget(tx, requesterUid, targetUid, roomId) {
    const requesterDevice = await tx.get(deviceRef(requesterUid));
    requireCurrentE2eeAuth(requesterDevice.data(), authTimeSec);
    if (requesterUid === targetUid) return;
    const room = (await tx.get(db.doc(`conversation_sessions/${requireId(roomId)}`))).data();
    if (room?.schemaVersion !== 2 || room.encryptionMode !== 'e2ee-v1' ||
        room.status !== 'active' || room.endsAtMs <= now() ||
        !Array.isArray(room.participants) || room.participants.length !== 2 ||
        !room.participants.includes(requesterUid) || !room.participants.includes(targetUid))
      fail('permission-denied', 'not-e2ee-participants');
    sameProductLane(room,product);
    if ((await blockedPeers(tx, db, requesterUid)).has(targetUid)) fail('permission-denied', 'participant-blocked');
  }

  async function registerPrimary(uid, input) {
    requireUid(uid);
    if (!only(input, ['identity', 'registrationId']) ||
        !Number.isInteger(input.registrationId) || input.registrationId < 1 ||
        input.registrationId > 16383) fail('invalid-argument', 'invalid-e2ee-registration');
    const identity = parseIdentity(input.identity);
    return command(async tx => {
      const [account, device, lifecycle] = await Promise.all([
        tx.get(accountRef(uid)), tx.get(deviceRef(uid)),
        tx.get(db.doc(`user_account_lifecycle/${uid}`)),
      ]);
      requireCurrentE2eeAuth(device.data(), authTimeSec);
      if (!accountAllowed(lifecycle.data())) fail('failed-precondition', 'account-inactive');
      if (account.exists || device.exists) {
        if (!account.exists || !device.exists || !same(account.data().identity, identity) ||
            device.data().registrationId !== input.registrationId ||
            device.data().registered !== true || device.data().enabled !== true)
          fail('failed-precondition', 'e2ee-identity-change-requires-recovery');
        return { deviceId: 1, duplicate: true };
      }
      const time = now();
      tx.set(accountRef(uid), { schemaVersion: 1, uid, identity, createdAtMs: time });
      tx.set(deviceRef(uid), { schemaVersion: 1, uid, deviceId: 1,
        registrationId: input.registrationId, registered: true, enabled: true,
        ecSignedPreKeyId: null, kemLastResortPreKeyId: null,
        ecOneTimeIds: [], kemOneTimeIds: [], createdAtMs: time });
      return { deviceId: 1, duplicate: false };
    });
  }

  async function uploadPreKeys(uid, input) {
    requireUid(uid);
    if (!only(input, ['deviceId', 'keys']) || input.deviceId !== 1 ||
        !Array.isArray(input.keys) || input.keys.length < 1 || input.keys.length > MAX_UPLOAD)
      fail('invalid-argument', 'invalid-e2ee-key-upload');
    const keys = input.keys.map(parsePreKey);
    const ids = keys.map(key => `${key.type}_${key.keyId}`);
    if (new Set(ids).size !== ids.length) fail('invalid-argument', 'duplicate-e2ee-prekey');
    return command(async tx => {
      const [account, device, lifecycle] = await Promise.all([
        tx.get(accountRef(uid)), tx.get(deviceRef(uid)),
        tx.get(db.doc(`user_account_lifecycle/${uid}`)),
      ]);
      requireCurrentE2eeAuth(device.data(), authTimeSec);
      if (!accountAllowed(lifecycle.data())) fail('failed-precondition', 'account-inactive');
      if (!account.exists || !device.data()?.registered || !device.data()?.enabled)
        fail('failed-precondition', 'e2ee-device-unavailable');
      const generation = device.data().generation || 1;
      if (!Number.isSafeInteger(generation) || generation < 1 || generation > 1_000_001)
        fail('failed-precondition', 'invalid-e2ee-generation');
      const existing = await Promise.all(keys.map(key =>
        tx.get(keyRef(uid, key.type, key.keyId, generation))));
      const { verifyPreKeySignature, PREKEY_ALGORITHM_X25519,
        PREKEY_ALGORITHM_ML_KEM_1024 } = await keyVerifier;
      for (const key of keys.filter(item => signed(item.type))) {
        let valid = false;
        try {
          valid = await verifyPreKeySignature(account.data().identity,
            key.type.startsWith('kem') ? PREKEY_ALGORITHM_ML_KEM_1024 : PREKEY_ALGORITHM_X25519,
            key.keyId, key.publicKey, key.signature);
        } catch (_) { /* Malformed signatures fail closed. */ }
        if (!valid) fail('invalid-argument', 'invalid-e2ee-signature');
      }
      const next = { ...device.data(), ecOneTimeIds: [...device.data().ecOneTimeIds],
        kemOneTimeIds: [...device.data().kemOneTimeIds] };
      const writes = [];
      for (const [index, key] of keys.entries()) {
        const prior = existing[index].data();
        if (prior) {
          if (prior.status !== 'active' || !same({ type: prior.type, keyId: prior.keyId,
            publicKey: prior.publicKey, ...(prior.signature ? { signature: prior.signature } : {}) }, key))
            fail('already-exists', 'e2ee-prekey-id-reused');
          continue;
        }
        if (key.type === 'ecPreKey') next.ecOneTimeIds.push(key.keyId);
        if (key.type === 'kemOneTimePreKey') next.kemOneTimeIds.push(key.keyId);
        if (key.type === 'ecSignedPreKey') next.ecSignedPreKeyId = key.keyId;
        if (key.type === 'kemLastResortPreKey') next.kemLastResortPreKeyId = key.keyId;
        writes.push([keyRef(uid, key.type, key.keyId, generation), { schemaVersion: 1, uid,
          deviceId: 1, generation, ...key, status: 'active', createdAtMs: now() }]);
      }
      if (next.ecOneTimeIds.length > MAX_ACTIVE_ONE_TIME ||
          next.kemOneTimeIds.length > MAX_ACTIVE_ONE_TIME)
        fail('resource-exhausted', 'e2ee-prekey-inventory-full');
      for (const [ref, value] of writes) tx.set(ref, value);
      if (writes.length) tx.set(deviceRef(uid), next);
      return { uploaded: writes.length, duplicate: keys.length - writes.length,
        ecOneTimeRemaining: next.ecOneTimeIds.length,
        kemOneTimeRemaining: next.kemOneTimeIds.length };
    });
  }

  async function fetchBundle(requesterUid, input) {
    requireUid(requesterUid);
    if (!only(input, ['targetUid', 'roomId', 'deviceId']) || input.deviceId !== 1)
      fail('invalid-argument', 'invalid-e2ee-bundle-request');
    const requestedUid = requireUid(input.targetUid), roomId = requireId(input.roomId);
    if (requestedUid === requesterUid) fail('invalid-argument', 'self-e2ee-bundle');
    return command(async tx => {
      requireCurrentE2eeAuth((await tx.get(deviceRef(requesterUid))).data(), authTimeSec);
      const targetUid = await partnerFor(tx, requesterUid, requestedUid, roomId);
      const [room, account, device, requesterLifecycle, targetLifecycle, blocked] = await Promise.all([
        tx.get(db.doc(`conversation_sessions/${roomId}`)), tx.get(accountRef(targetUid)),
        tx.get(deviceRef(targetUid)),
        tx.get(db.doc(`user_account_lifecycle/${requesterUid}`)),
        tx.get(db.doc(`user_account_lifecycle/${targetUid}`)),
        blockedPeers(tx, db, requesterUid),
      ]);
      const session = room.data();
      if (session?.schemaVersion !== 2 || session.encryptionMode !== 'e2ee-v1' ||
          session.status !== 'active' || session.endsAtMs <= now() ||
          !Array.isArray(session.participants) || session.participants.length !== 2 ||
          !session.participants.includes(requesterUid) || !session.participants.includes(targetUid))
        fail('permission-denied', 'not-e2ee-participants');
      sameProductLane(session,product);
      if (!accountAllowed(requesterLifecycle.data()) || !accountAllowed(targetLifecycle.data()))
        fail('failed-precondition', 'account-inactive');
      if (blocked.has(targetUid)) fail('permission-denied', 'participant-blocked');
      const details = device.data();
      if (!account.exists || !details?.registered || !details.enabled ||
          !Number.isInteger(details.registrationId) ||
          !Number.isInteger(details.ecSignedPreKeyId) ||
          !Number.isInteger(details.kemLastResortPreKeyId) ||
          !Array.isArray(details.ecOneTimeIds) || !Array.isArray(details.kemOneTimeIds))
        fail('failed-precondition', 'e2ee-prekeys-unavailable');
      const ecId = details.ecOneTimeIds[0], kemId = details.kemOneTimeIds[0];
      const generation = details.generation || 1;
      if (!Number.isSafeInteger(generation) || generation < 1 || generation > 1_000_001)
        fail('failed-precondition', 'invalid-e2ee-generation');
      const [ecSigned, kemLast, ecOne, kemOne] = await Promise.all([
        tx.get(keyRef(targetUid, 'ecSignedPreKey', details.ecSignedPreKeyId, generation)),
        tx.get(keyRef(targetUid, 'kemLastResortPreKey', details.kemLastResortPreKeyId, generation)),
        ecId === undefined ? null : tx.get(keyRef(targetUid, 'ecPreKey', ecId, generation)),
        kemId === undefined ? null : tx.get(keyRef(targetUid, 'kemOneTimePreKey', kemId, generation)),
      ]);
      for (const snap of [ecSigned, kemLast, ecOne, kemOne])
        if (snap && snap.data()?.status !== 'active') fail('failed-precondition', 'e2ee-prekeys-unavailable');
      const project = snap => snap ? { keyId: snap.data().keyId,
        publicKey: snap.data().publicKey,
        ...(snap.data().signature ? { signature: snap.data().signature } : {}) } : null;
      if (ecOne) tx.set(ecOne.ref, { ...ecOne.data(), status: 'consumed', consumedAtMs: now() });
      if (kemOne) tx.set(kemOne.ref, { ...kemOne.data(), status: 'consumed', consumedAtMs: now() });
      if (ecOne || kemOne) tx.set(deviceRef(targetUid), { ...details,
        ecOneTimeIds: ecOne ? details.ecOneTimeIds.slice(1) : details.ecOneTimeIds,
        kemOneTimeIds: kemOne ? details.kemOneTimeIds.slice(1) : details.kemOneTimeIds });
      return { registrationId: details.registrationId, deviceId: 1,
        identity: account.data().identity,
        ecSignedPreKey: project(ecSigned), ecOneTimePreKey: project(ecOne),
        kemLastResortPreKey: kemOne ? null : project(kemLast),
        kemOneTimePreKey: project(kemOne) };
    });
  }

  async function getDevices(requesterUid, input) {
    requireUid(requesterUid);
    if (!only(input, ['targetUid', 'roomId'])) fail('invalid-argument', 'invalid-e2ee-device-request');
    const requestedUid = requireUid(input.targetUid);
    return command(async tx => {
      const targetUid = await partnerFor(tx, requesterUid, requestedUid, input.roomId);
      await authorizeTarget(tx, requesterUid, targetUid, input.roomId);
      const [device, lifecycle] = await Promise.all([
        tx.get(deviceRef(targetUid)), tx.get(db.doc(`user_account_lifecycle/${targetUid}`)),
      ]);
      if (!accountAllowed(lifecycle.data())) return [];
      const value = device.data();
      if (!value?.registered || !value.enabled) return [];
      return [{ deviceId: 1, registered: true, linked: false, enabled: true,
        deviceType: 'web', createdAt: value.createdAtMs }];
    });
  }

  async function getIdentity(requesterUid, input) {
    requireUid(requesterUid);
    if (!only(input, ['targetUid', 'roomId'])) fail('invalid-argument', 'invalid-e2ee-identity-request');
    const requestedUid = requireUid(input.targetUid);
    return command(async tx => {
      const targetUid = await partnerFor(tx, requesterUid, requestedUid, input.roomId);
      await authorizeTarget(tx, requesterUid, targetUid, input.roomId);
      const [account, lifecycle] = await Promise.all([
        tx.get(accountRef(targetUid)), tx.get(db.doc(`user_account_lifecycle/${targetUid}`)),
      ]);
      if (!accountAllowed(lifecycle.data())) return null;
      return account.data()?.identity || null;
    });
  }

  async function getIdentityStatus(requesterUid, input) {
    requireUid(requesterUid);
    if (!only(input, ['targetUid', 'roomId']))
      fail('invalid-argument', 'invalid-e2ee-identity-request');
    const requestedUid = requireUid(input.targetUid);
    return command(async tx => {
      const targetUid = await partnerFor(tx, requesterUid, requestedUid, input.roomId);
      await authorizeTarget(tx, requesterUid, targetUid, input.roomId);
      const [account, lifecycle] = await Promise.all([
        tx.get(accountRef(targetUid)),
        tx.get(db.doc(`user_account_lifecycle/${targetUid}`)),
      ]);
      if (!accountAllowed(lifecycle.data()) || !account.data()?.identity) return null;
      const value = account.data();
      return { generation: value.generation || 1,
        identityChangedAtMs: Number.isSafeInteger(value.identityChangedAtMs)
          ? value.identityChangedAtMs : null };
    });
  }

  async function getInventory(uid) {
    requireUid(uid);
    return command(async tx => {
      const device = (await tx.get(deviceRef(uid))).data();
      requireCurrentE2eeAuth(device, authTimeSec);
      // The SDK reads inventory before provisioning its first device. An empty
      // inventory is not an error; it tells the client to publish fresh keys.
      if (!device) return { ecSignedPreKey: null, kemLastResortPreKey: null,
        ecOneTimePreKeyCount: 0, kemOneTimePreKeyCount: 0 };
      if (!device.registered || !device.enabled)
        fail('failed-precondition', 'e2ee-device-unavailable');
      const [ecSigned, kemLast] = await Promise.all([
        Number.isInteger(device.ecSignedPreKeyId)
          ? tx.get(keyRef(uid, 'ecSignedPreKey', device.ecSignedPreKeyId,
            device.generation || 1)) : null,
        Number.isInteger(device.kemLastResortPreKeyId)
          ? tx.get(keyRef(uid, 'kemLastResortPreKey', device.kemLastResortPreKeyId,
            device.generation || 1)) : null,
      ]);
      const metadata = snapshot => snapshot?.data()?.status === 'active' ? {
        keyId: snapshot.data().keyId, publicKey: snapshot.data().publicKey,
        createdAt: snapshot.data().createdAtMs,
        expiresAt: snapshot.data().createdAtMs + 14 * 24 * 60 * 60 * 1000,
      } : null;
      return { ecSignedPreKey: metadata(ecSigned), kemLastResortPreKey: metadata(kemLast),
        ecOneTimePreKeyCount: device.ecOneTimeIds.length,
        kemOneTimePreKeyCount: device.kemOneTimeIds.length };
    });
  }

  return { registerPrimary, uploadPreKeys, fetchBundle, getDevices,
    getIdentity, getIdentityStatus, getInventory };
}

module.exports = { createE2eeKeyService, parseIdentity, parsePreKey };
