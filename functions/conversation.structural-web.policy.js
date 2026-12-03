'use strict';

const { fail, accountAllowed } = require('./conversation.logic');
const { pilotAllowed } = require('./conversation.pilot');
const CONTROL = 'conversation_structural_web/v1';
const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{8,128}$/.test(value);
const uidPattern = /^[A-Za-z0-9_-]{1,128}$/;
const reject = () => fail('permission-denied', 'structural-web-unavailable');

async function readStructuralWebScope(db, tx, uid, time) {
  const ref = db.doc(CONTROL);
  const [control, v2, e2ee, lifecycle] = (await Promise.all([
    tx.get(ref), tx.get(db.doc(`conversation_v2_pilots/${uid}`)),
    tx.get(db.doc(`conversation_e2ee_pilots/${uid}`)), tx.get(db.doc(`user_account_lifecycle/${uid}`)),
  ])).map(doc => doc.data());
  if (control?.schemaVersion !== 1 || control.enabled !== true || !id(control.scopeId) ||
      !Array.isArray(control.participants) || control.participants.length !== 2 ||
      new Set(control.participants).size !== 2 || !control.participants.every(x => typeof x === 'string' && uidPattern.test(x)) ||
      !control.participants.includes(uid) || !Number.isSafeInteger(control.expiresAtMs) ||
      control.expiresAtMs <= time || control.expiresAtMs > time + 60 * 60 * 1000 ||
      (control.roomId != null && !id(control.roomId)) || !accountAllowed(lifecycle) ||
      !pilotAllowed(v2, uid, time) || !pilotAllowed(e2ee, uid, time)) reject();
  return { ref, record: control, scopeId: control.scopeId, peerUid: control.participants.find(x => x !== uid),
    leaseMs: Math.min(60_000, control.expiresAtMs - time, v2.expiresAtMs - time, e2ee.expiresAtMs - time) };
}

function sameStructuralScope(value, scope) {
  if ((value?.structuralScope ?? null) !== (scope?.scopeId ?? null))
    fail('failed-precondition', 'conversation-scope-conflict');
}

// Reuse existing participant/grant checks in the relay; the additional
// server-owned scope must still identify this exact room and pair.
async function requireStructuralRelayOpen(db, tx, room, roomId, time) {
  if (!room.structuralScope) return;
  const control = (await tx.get(db.doc(CONTROL))).data();
  if (control?.schemaVersion !== 1 || control.enabled !== true || control.scopeId !== room.structuralScope ||
      control.roomId !== roomId || !Number.isSafeInteger(control.expiresAtMs) || control.expiresAtMs <= time ||
      !Array.isArray(control.participants) || control.participants.length !== 2 || new Set(control.participants).size !== 2 ||
      !control.participants.every(uid => room.participants.includes(uid))) reject();
}

module.exports = { CONTROL, readStructuralWebScope, sameStructuralScope, requireStructuralRelayOpen };
