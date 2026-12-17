'use strict';

const crypto = require('node:crypto');
const { accountAllowed, fail, requireId, requireParticipant, requireUid,
  MAX_MESSAGES_PER_MINUTE } = require('./conversation.logic');
const { parseEncryptedEnvelope } = require('./conversation.e2ee-envelope');
const { requireCurrentE2eeAuth } = require('./conversation.e2ee.authorization');
const { requireStructuralRelayOpen } = require('./conversation.structural-web.policy');
const { requireProductOpen, sameProductLane } = require('./conversation.product');
const { isPrivate, resolvePartner, putRoomViews } = require('./conversation.privacy');
const { blockedPeers } = require('./conversation.blocks');

const ROOMS = 'conversation_sessions';
const MEMBERS = 'conversation_memberships';
const ACCOUNTS = 'conversation_e2ee_accounts';
const ENVELOPE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const digest = value => crypto.createHash('sha256').update(value).digest('hex');

// The encrypted relay is independent of the plaintext conversation service.
// Product and pilot admission are checked in their callables. Admin bypasses rules,
// so every authorization below must be enforced here as well.
function createE2eeMailboxService({ db, now = Date.now, authTimeSec = null, product = false } = {}) {
  if (!db?.runTransaction) throw new TypeError('Firestore required');
  const roomRef = roomId => db.doc(`${ROOMS}/${roomId}`);
  const memberRef = uid => db.doc(`${MEMBERS}/${uid}`);
  const deviceRef = (uid, deviceId) => db.doc(`${ACCOUNTS}/${uid}/devices/${deviceId}`);
  const envelopeRef = (roomId, id) => db.doc(`${ROOMS}/${roomId}/e2ee_envelopes/${id}`);
  const receiptRef = (roomId, id) => db.doc(`${ROOMS}/${roomId}/e2ee_send_operations/${id}`);

  async function send(uid, input) {
    requireUid(uid);
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).some(key => !['roomId', 'envelope'].includes(key)))
      fail('invalid-argument', 'invalid-e2ee-command');
    const roomId = requireId(input?.roomId);
    return db.runTransaction(async tx => {
      const time = now();
      const [roomSnapshot, senderDevice] = await Promise.all([
        tx.get(roomRef(roomId)), tx.get(deviceRef(uid, 1)),
      ]);
      const room = roomSnapshot.data();
      requireCurrentE2eeAuth(senderDevice.data(), authTimeSec);
      requireParticipant(room, uid);
      sameProductLane(room,product);
      if(product)await requireProductOpen(db,tx);
      if (room.participants.length !== 2 || room.encryptionMode !== 'e2ee-v1')
        fail('failed-precondition', 'room-not-e2ee');
      // In a private room the browser addresses the partner by alias; the server
      // checks the real accounts and stores the sender as their alias.
      const raw = isPrivate(room) && input.envelope && typeof input.envelope === 'object'
        ? { ...input.envelope, senderUserId: resolvePartner(room, uid, input.envelope.senderUserId),
          targetUserId: resolvePartner(room, uid, input.envelope.targetUserId) } : input.envelope;
      const envelope = parseEncryptedEnvelope(raw, {
        authenticatedUid: uid, participantIds: room.participants,
      });
      const operationId = digest(`${uid}:${envelope.clientMessageId}`);
      const target = envelopeRef(roomId, operationId);
      const receipt = receiptRef(roomId, operationId);
      const contentDigest = digest(JSON.stringify(envelope));
      const [receiptSnapshot] = await Promise.all([
        tx.get(receipt), requireStructuralRelayOpen(db, tx, room, roomId, time),
      ]);
      const existing = receiptSnapshot.data();
      if (existing) {
        if (existing.senderUserId !== uid || existing.contentDigest !== contentDigest)
          fail('already-exists', 'e2ee-message-id-reused');
        return { accepted: true, duplicate: true, messageId: operationId,
          serverTimestamp: existing.createdAtMs, expiresAt: existing.expiresAtMs };
      }
      if (room.status !== 'active' || room.endsAtMs <= time)
        return { accepted: false, reason: 'session-ended', serverTimestamp: time };
      const peerUid = envelope.targetUserId;
      const [targetDevice, senderLifecycle, peerLifecycle, member, blocked] = await Promise.all([
        tx.get(deviceRef(peerUid, envelope.targetDeviceId)),
        tx.get(db.doc(`user_account_lifecycle/${uid}`)),
        tx.get(db.doc(`user_account_lifecycle/${peerUid}`)),
        tx.get(memberRef(uid)),
        blockedPeers(tx, db, uid),
      ]);
      if (!accountAllowed(senderLifecycle.data()) || !accountAllowed(peerLifecycle.data()))
        fail('failed-precondition', 'account-inactive');
      if (blocked.has(peerUid)) fail('permission-denied', 'participant-blocked');
      if (!senderDevice.data()?.registered || !senderDevice.data()?.enabled ||
          !targetDevice.data()?.registered || !targetDevice.data()?.enabled)
        fail('failed-precondition', 'e2ee-device-unavailable');
      if (envelope.messageType === 'prekey_bundle' &&
          envelope.recipientRegistrationId !== targetDevice.data().registrationId)
        fail('failed-precondition', 'stale-e2ee-device');
      const ownMember = member.data();
      if (ownMember?.roomId !== roomId || ownMember.status !== 'active')
        fail('failed-precondition', 'session-not-current');
      const inWindow = Number.isSafeInteger(ownMember.messageWindowStartedAtMs) &&
        time >= ownMember.messageWindowStartedAtMs && time - ownMember.messageWindowStartedAtMs < 60000;
      const count = inWindow ? ownMember.messageWindowCount || 0 : 0;
      if (count >= MAX_MESSAGES_PER_MINUTE) fail('resource-exhausted', 'message-rate-limit');
      const expiresAtMs = time + ENVELOPE_TTL_MS;
      const stored = { schemaVersion: 1, roomId, id: operationId, ...envelope,
        ...(isPrivate(room) ? { senderUserId: room.aliases[uid] } : {}),
        createdAtMs: time, expiresAtMs };
      tx.set(target, stored);
      tx.set(receipt, { schemaVersion: 1, roomId, senderUserId: uid,
        targetUserId: peerUid, contentDigest, createdAtMs: time, expiresAtMs });
      tx.set(memberRef(uid), { ...ownMember,
        messageWindowStartedAtMs: inWindow ? ownMember.messageWindowStartedAtMs : time,
        messageWindowCount: count + 1 });
      const nextRoom = { ...room,
        messageCount: (room.messageCount || 0) + 1,
        encryptedMessageCount: (room.encryptedMessageCount || 0) + 1,
        textMessageSenders: [...new Set([...(room.textMessageSenders || []), uid])],
        contentRevision: (room.contentRevision || 0) + 1, lastMessageAtMs: time };
      tx.set(roomRef(roomId), nextRoom);
      putRoomViews((ref, value) => tx.set(ref, value), db, roomId, nextRoom);
      return { accepted: true, duplicate: false, messageId: operationId,
        serverTimestamp: time, expiresAt: expiresAtMs };
    });
  }

  async function acknowledge(uid, input) {
    requireUid(uid);
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).some(key => !['roomId', 'messageId', 'deviceId'].includes(key)))
      fail('invalid-argument', 'invalid-e2ee-command');
    const roomId = requireId(input?.roomId);
    const id = typeof input?.messageId === 'string' && /^[0-9a-f]{64}$/.test(input.messageId)
      ? input.messageId : fail('invalid-argument', 'invalid-e2ee-message-id');
    return db.runTransaction(async tx => {
      const room = (await tx.get(roomRef(roomId))).data();
      requireCurrentE2eeAuth((await tx.get(deviceRef(uid, 1))).data(), authTimeSec);
      requireParticipant(room, uid);
      sameProductLane(room,product);
      if(product)await requireProductOpen(db,tx);
      if (room.encryptionMode !== 'e2ee-v1') fail('failed-precondition', 'room-not-e2ee');
      const ref = envelopeRef(roomId, id), stored = (await tx.get(ref)).data();
      if (!stored) return { acknowledged: true, duplicate: true };
      if (stored.targetUserId !== uid) fail('permission-denied', 'not-envelope-recipient');
      if (input.deviceId !== stored.targetDeviceId)
        fail('permission-denied', 'not-envelope-device');
      const device = (await tx.get(deviceRef(uid, input.deviceId))).data();
      if (!device?.registered || !device.enabled)
        fail('failed-precondition', 'e2ee-device-unavailable');
      tx.delete(ref);
      return { acknowledged: true, duplicate: false };
    });
  }

  return { send, acknowledge };
}

module.exports = { createE2eeMailboxService, ENVELOPE_TTL_MS };
