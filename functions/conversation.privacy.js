'use strict';

// Room-scoped pseudonyms (design doc "Anonimat real în chat", stage 1).
// The server keeps the real accounts in `participants` and a random alias per
// participant in `aliases`. Everything a browser receives about a room shows the
// viewer's own uid and the partner's alias — never the partner's account id.
const crypto = require('node:crypto');
const { fail } = require('./conversation.logic');

const PRIVACY = 'alias-v1';
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
// Same shape as a Firebase uid (28 alphanumerics), so every existing id check accepts it.
function newAlias() {
  const bytes = crypto.randomBytes(28);
  return Array.from(bytes, byte => ALPHABET[byte % ALPHABET.length]).join('');
}
function newAliases(participants) {
  const aliases = {};
  for (const uid of participants) {
    let alias;
    do alias = newAlias(); while (Object.values(aliases).includes(alias) || participants.includes(alias));
    aliases[uid] = alias;
  }
  return aliases;
}
const isPrivate = room => room?.privacy === PRIVACY && room.aliases && typeof room.aliases === 'object';

// The viewer's own uid stays; the partner becomes their alias.
function viewerMapper(room, viewerUid) {
  if (!isPrivate(room)) return value => value;
  if (!room.participants?.includes(viewerUid)) fail('permission-denied', 'not-participant');
  return value => typeof value === 'string' && room.participants.includes(value) && value !== viewerUid
    ? room.aliases[value] : value;
}

// Alias (or, in a legacy room, the uid) sent by a participant → the partner's account.
function resolvePartner(room, requesterUid, value) {
  // Same refusal as the existing E2EE room checks, so clients see one error contract.
  if (!Array.isArray(room?.participants) || !room.participants.includes(requesterUid)) fail('permission-denied', 'not-e2ee-participants');
  if (value === requesterUid) return requesterUid;
  if (!isPrivate(room)) return value;
  // The browser's room-scoped SDK client uses the person's own alias as its address.
  if (room.aliases[requesterUid] === value) return requesterUid;
  const partner = room.participants.find(uid => uid !== requesterUid);
  if (partner && room.aliases[partner] === value) return partner;
  fail('permission-denied', 'not-e2ee-participants');
}
const selfAlias = (room, viewerUid) => isPrivate(room) ? room.aliases[viewerUid] ?? null : null;

function mapOffer(offer, map) {
  if (!offer || typeof offer !== 'object') return offer ?? null;
  const out = { ...offer };
  for (const key of ['initiatorUid', 'acceptedBy', 'resolvedBy']) if (key in out) out[key] = map(out[key]);
  return out;
}
function mapGrants(grants, map) {
  return Object.fromEntries(Object.entries(grants ?? {}).map(([uid, value]) => [map(uid), value]));
}

// Fields a browser may see, copied as they are; anything else is left out.
const SAFE = ['schemaVersion', 'mode', 'encryptionMode', 'status', 'billingMode', 'durationMinutes', 'startedAtMs',
  'endsAtMs', 'createdAtMs', 'messageCount', 'encryptedMessageCount', 'contentRevision', 'lastMessageAtMs',
  'productEncrypted', 'structuralScope', 'extensionsUsedMinutes', 'endedAtMs', 'endReason', 'privacy'];

// The per-participant view stored at conversation_sessions/{roomId}/views/{uid}.
function roomView(room, roomId, viewerUid) {
  const map = viewerMapper(room, viewerUid), view = { roomId, selfAlias: selfAlias(room, viewerUid) };
  for (const key of SAFE) if (room[key] !== undefined) view[key] = room[key];
  view.participants = room.participants.map(map);
  if (Array.isArray(room.textMessageSenders)) view.textMessageSenders = room.textMessageSenders.map(map);
  if (room.extensionOffer !== undefined) view.extensionOffer = mapOffer(room.extensionOffer, map);
  if (Array.isArray(room.extensionCharges)) view.extensionCharges = room.extensionCharges.map(charge => mapOffer(charge, map));
  if (room.endedBy !== undefined) view.endedBy = map(room.endedBy);
  if (room.analysisConsent?.schemaVersion === 1)
    view.analysisConsent = { ...room.analysisConsent, grants: mapGrants(room.analysisConsent.grants, map) };
  return view;
}
const viewRef = (db, roomId, uid) => db.doc(`conversation_sessions/${roomId}/views/${uid}`);
// Writes both views next to every write of a private room (same transaction).
function putRoomViews(put, db, roomId, room) {
  if (!isPrivate(room)) return;
  for (const uid of room.participants) put(viewRef(db, roomId, uid), roomView(room, roomId, uid));
}

module.exports = { PRIVACY, newAliases, isPrivate, viewerMapper, resolvePartner, selfAlias, mapOffer, mapGrants,
  roomView, putRoomViews, viewRef };
