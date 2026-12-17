"use strict";

const DURATIONS = Object.freeze([15, 30, 45]);
const QUEUE_LEASE_MS = 120000;
const MAX_TEXT_LENGTH = 2000;
const MAX_MESSAGES_PER_MINUTE = 120;
const RESTRICTED_STATUSES = new Set(['deactivated', 'pending_deletion', 'processing_deletion']);

class ConversationError extends Error {
  constructor(code, reason) { super(reason); this.code = code; this.reason = reason; }
}
const fail = (code, reason) => { throw new ConversationError(code, reason); };
function requireUid(uid) {
  if (typeof uid !== 'string' || !uid || uid.length > 128 || uid.includes('/')) fail('unauthenticated', 'authentication-required');
  return uid;
}
function requireId(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{16,80}$/.test(value)) fail('invalid-argument', 'invalid-operation-id');
  return value;
}
function matchCommand(input = {}) {
  if (!input || typeof input !== 'object') fail('invalid-argument', 'invalid-command');
  if (!DURATIONS.includes(input.durationMinutes)) fail('invalid-argument', 'invalid-duration');
  if (input.mode && input.mode !== 'anonymous') fail('invalid-argument', 'mode-not-available');
  return { requestId: requireId(input.requestId), durationMinutes: input.durationMinutes, mode: 'anonymous' };
}
function textCommand(input = {}) {
  if (!input || typeof input !== 'object') fail('invalid-argument', 'invalid-command');
  const messageId = requireId(input.messageId), roomId = requireId(input.roomId);
  if (input.kind && input.kind !== 'text') fail('invalid-argument', 'message-kind-not-available');
  if (typeof input.text !== 'string' || !input.text.trim() || input.text.length > MAX_TEXT_LENGTH || input.text.includes('\u0000')) fail('invalid-argument', 'invalid-text');
  return { messageId, roomId, text: input.text.trim(), kind: 'text' };
}
function messageMutationCommand(input = {}, action) {
  if (!input || typeof input !== 'object') fail('invalid-argument', 'invalid-command');
  const roomId = requireId(input.roomId), clientMessageId = requireId(input.clientMessageId);
  const operationId = requireId(input.operationId);
  if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 1)
    fail('invalid-argument', 'invalid-message-revision');
  if (action === 'edit') {
    const parsed = textCommand({ roomId, messageId: clientMessageId, text: input.text, kind: input.kind });
    return { roomId, clientMessageId, operationId, expectedRevision: input.expectedRevision, text: parsed.text };
  }
  if (action !== 'delete' || Object.hasOwn(input, 'text')) fail('invalid-argument', 'invalid-message-mutation');
  return { roomId, clientMessageId, operationId, expectedRevision: input.expectedRevision };
}
function accountAllowed(lifecycle) { return !RESTRICTED_STATUSES.has(lifecycle?.status); }
function requireParticipant(room, uid) {
  if (!room || room.schemaVersion !== 2 || !Array.isArray(room.participants) || !room.participants.includes(uid)) fail('permission-denied', 'not-participant');
}
function conversationDiscoveryRoomBlock(room) {
  return room.encryptionMode === 'e2ee-v1' ? 'plaintext-games-disabled-in-e2ee-room' : null;
}
// viewerUid: who receives the projection. In a private room the partner appears
// only as their room alias (conversation.privacy.js); without a viewer it fails closed.
function projectRoom(room, roomId, viewerUid = null) {
  if (!room) return null;
  const privacy = require('./conversation.privacy');
  const hidden = privacy.isPrivate(room);
  if (hidden && !viewerUid) fail('internal', 'room-viewer-required');
  const map = privacy.viewerMapper(room, viewerUid);
  return { roomId, schemaVersion: 2, participants: room.participants.map(map), status: room.status,
    ...(hidden ? { privacy: room.privacy, selfAlias: privacy.selfAlias(room, viewerUid) } : {}),
    mode: room.mode, encryptionMode: room.encryptionMode || 'plaintext',
    durationMinutes: room.durationMinutes, startedAtMs: room.startedAtMs,
    endsAtMs: room.endsAtMs, endedAtMs: room.endedAtMs ?? null, endReason: room.endReason ?? null,
    messageCount: room.messageCount || 0,
    ...(room.productEncrypted===true ? {productEncrypted:true} : {}),
    ...(room.structuralScope ? { structuralScope: room.structuralScope } : {}),
    ...(room.encryptionMode === 'e2ee-v1' && room.analysisConsent?.schemaVersion === 1
      ? { analysisConsent: { schemaVersion: 1, revision: room.analysisConsent.revision,
        grants: privacy.mapGrants(room.analysisConsent.grants, map) } } : {}) };
}

module.exports = { DURATIONS, QUEUE_LEASE_MS, MAX_TEXT_LENGTH, MAX_MESSAGES_PER_MINUTE,
  ConversationError, fail, requireUid, requireId, matchCommand, textCommand, messageMutationCommand,
  accountAllowed, requireParticipant, projectRoom, conversationDiscoveryRoomBlock };
