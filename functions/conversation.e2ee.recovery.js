'use strict';

const { accountAllowed, fail, requireUid } = require('./conversation.logic');
const { parseIdentity } = require('./conversation.e2ee.keys');
const { verifyGenerationProof } = require('./conversation.e2ee.generation-proof');
const { requireCurrentE2eeAuth } = require('./conversation.e2ee.authorization');
const { requireProductOpen } = require('./conversation.product');

const MAX_RECENT_AUTH_SECONDS = 5 * 60;

function createE2eeRecoveryService({ db, now = Date.now, product = false } = {}) {
  if (!db?.runTransaction) throw new TypeError('Firestore required');

  async function getState(uid, authTimeSec) {
    requireUid(uid);
    const [account, device, membership] = await db.runTransaction(async tx => {
      if(product)await requireProductOpen(db,tx);
      return Promise.all([
        tx.get(db.doc(`conversation_e2ee_accounts/${uid}`)),
        tx.get(db.doc(`conversation_e2ee_accounts/${uid}/devices/1`)),
        tx.get(db.doc(`conversation_memberships/${uid}`)),
      ]);
    });
    const current = account.data(), installation = device.data();
    if (!current && !installation)
      return { registered: false, generation: 1, identity: null,
        reauthenticationRequired: false, recoveryAllowed: false };
    if (!current?.identity || !installation?.registered ||
        (current.generation || 1) !== (installation.generation || 1))
      fail('failed-precondition', 'invalid-e2ee-recovery-state');
    return { registered: true, generation: current.generation || 1,
      identity: current.identity,
      reauthenticationRequired: Number.isSafeInteger(installation.minimumAuthTimeSec) &&
        (!Number.isSafeInteger(authTimeSec) || authTimeSec < installation.minimumAuthTimeSec),
      recoveryAllowed: !['active', 'queued'].includes(membership.data()?.status) };
  }

  async function replaceLostDevice(uid, input, authTimeSec) {
    requireUid(uid);
    if (!input || Object.keys(input).some(key => !['expectedGeneration', 'nextIdentity',
      'registrationId', 'proof', 'mode'].includes(key)) ||
        (input.mode !== undefined && input.mode !== 'device-switch') ||
        !Number.isSafeInteger(input.expectedGeneration) || input.expectedGeneration < 1 ||
        !Number.isInteger(input.registrationId) || input.registrationId < 1 ||
        input.registrationId > 16383)
      fail('invalid-argument', 'invalid-e2ee-recovery');
    const nextIdentity = parseIdentity(input.nextIdentity);
    const nowSec = Math.floor(now() / 1000);
    if (!Number.isSafeInteger(authTimeSec) || authTimeSec > nowSec ||
        authTimeSec < nowSec - MAX_RECENT_AUTH_SECONDS)
      fail('failed-precondition', 'recent-auth-required');
    const accountRef = db.doc(`conversation_e2ee_accounts/${uid}`);
    const deviceRef = db.doc(`conversation_e2ee_accounts/${uid}/devices/1`);
    return db.runTransaction(async tx => {
      if(product)await requireProductOpen(db,tx);
      const [account, device, member, lifecycle] = await Promise.all([
        tx.get(accountRef), tx.get(deviceRef),
        tx.get(db.doc(`conversation_memberships/${uid}`)),
        tx.get(db.doc(`user_account_lifecycle/${uid}`)),
      ]);
      if (!accountAllowed(lifecycle.data())) fail('failed-precondition', 'account-inactive');
      if (['active', 'queued'].includes(member.data()?.status))
        fail('failed-precondition', 'e2ee-recovery-requires-idle-account');
      const previous = account.data(), currentDevice = device.data();
      const generation = previous?.generation || 1;
      if (!previous?.identity || !currentDevice?.registered ||
          (currentDevice.generation || 1) !== generation ||
          generation !== input.expectedGeneration || generation >= 1_000_000)
        fail('failed-precondition', 'stale-e2ee-generation');
      // Reading recovery status is intentionally possible with an old token;
      // replacing again is not. A still-recent stolen session must not undo a
      // successful lost-device replacement during the five-minute auth window.
      requireCurrentE2eeAuth(currentDevice, authTimeSec);
      const verified = verifyGenerationProof({ uid, previousGeneration: generation,
        previousIdentity: previous.identity, nextIdentity, proof: input.proof });
      const time = now();
      const nextGeneration = generation + 1;
      tx.set(accountRef, { ...previous, identity: nextIdentity,
        generation: nextGeneration, identityChangedAtMs: time,
        lastRecoveryProofFingerprint: verified.fingerprint });
      // device-switch: the session that just signed in (auth within 5 minutes) keeps
      // working on the new device; every OLDER session, e.g. on the previous device,
      // is blocked until it signs in again. Lost-device mode keeps the stricter cutoff.
      const switching = input.mode === 'device-switch';
      const minimumAuthTimeSec = switching ? authTimeSec : nowSec + 1;
      tx.set(deviceRef, { schemaVersion: 1, uid, deviceId: 1,
        generation: nextGeneration, registrationId: input.registrationId,
        registered: true, enabled: true, recoveryPublicKey: verified.publicKey,
        minimumAuthTimeSec,
        ecSignedPreKeyId: null, kemLastResortPreKeyId: null,
        ecOneTimeIds: [], kemOneTimeIds: [], createdAtMs: time });
      return { deviceId: 1, generation: nextGeneration,
        reauthenticationRequired: !switching,
        minimumAuthTimeSec };
    });
  }

  return { getState, replaceLostDevice };
}

module.exports = { createE2eeRecoveryService };
