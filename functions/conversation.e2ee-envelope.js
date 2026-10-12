'use strict';

// Admission contract for a future authenticated 1:1 E2EE relay. This module
// stores nothing and never interprets ciphertext; a callable must still verify
// App Check, the room from Firestore, pilot grants, and device registration.
const { ConversationError } = require('./conversation.logic');
const ENVELOPE_KEYS = new Set([
  'targetUserId', 'targetDeviceId', 'senderUserId', 'senderDeviceId',
  'ciphertext', 'messageType', 'deliveryClass', 'contentKind', 'timestamp',
  'clientMessageId', 'operationEpochMilliseconds', 'recipientRegistrationId',
  'contentHint',
]);
const MAX_CIPHERTEXT_BYTES = 64 * 1024;
const fail = reason => { throw new ConversationError('invalid-argument', reason); };
const validDevice = value => Number.isInteger(value) && value >= 1 && value <= 5;
const validTime = value => Number.isSafeInteger(value) && value > 0;
const validUid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);

function parseEncryptedEnvelope(input, { authenticatedUid, participantIds } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('invalid-e2ee-envelope');
  if (Object.keys(input).some(key => !ENVELOPE_KEYS.has(key))) fail('unexpected-e2ee-field');
  if (!validUid(authenticatedUid) || !Array.isArray(participantIds) ||
    participantIds.length !== 2 || !participantIds.every(validUid) ||
    new Set(participantIds).size !== 2 || !participantIds.includes(authenticatedUid))
    fail('invalid-e2ee-participants');
  const peerUid = participantIds.find(uid => uid !== authenticatedUid);
  if (input.senderUserId !== authenticatedUid || input.targetUserId !== peerUid)
    fail('invalid-e2ee-direction');
  if (!validDevice(input.senderDeviceId) || !validDevice(input.targetDeviceId))
    fail('invalid-e2ee-device');
  // First pilot deliberately excludes sealed sender, groups, unencrypted retry
  // requests, receipts, and ephemeral delivery. They need separate policies.
  if (!['ciphertext', 'prekey_bundle'].includes(input.messageType) ||
    input.deliveryClass !== 'user-visible' || input.contentKind !== 'message')
    fail('unsupported-e2ee-envelope');
  if (typeof input.ciphertext !== 'string' || !input.ciphertext ||
    input.ciphertext.length > Math.ceil(MAX_CIPHERTEXT_BYTES / 3) * 4 ||
    input.ciphertext.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(input.ciphertext) ||
    Buffer.from(input.ciphertext, 'base64').length > MAX_CIPHERTEXT_BYTES)
    fail('invalid-e2ee-ciphertext');
  if (!validTime(input.timestamp) ||
    (input.operationEpochMilliseconds !== undefined && !validTime(input.operationEpochMilliseconds)))
    fail('invalid-e2ee-time');
  if (typeof input.clientMessageId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.clientMessageId))
    fail('invalid-e2ee-message-id');
  if (input.recipientRegistrationId !== undefined &&
    (!Number.isSafeInteger(input.recipientRegistrationId) || input.recipientRegistrationId < 1))
    fail('invalid-e2ee-registration');
  if (input.contentHint !== undefined && ![0, 1].includes(input.contentHint))
    fail('invalid-e2ee-content-hint');
  return Object.fromEntries([...ENVELOPE_KEYS]
    .filter(key => input[key] !== undefined).map(key => [key, input[key]]));
}

module.exports = { parseEncryptedEnvelope, MAX_CIPHERTEXT_BYTES };
