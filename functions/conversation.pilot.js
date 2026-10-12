'use strict';

const { ConversationError } = require('./conversation.logic');

function pilotAllowed(record, uid, nowMs) {
  return typeof uid === 'string' && uid.length > 0 &&
    record?.schemaVersion === 1 && record.uid === uid && record.enabled === true &&
    Number.isSafeInteger(record.expiresAtMs) && record.expiresAtMs > nowMs &&
    record.expiresAtMs <= nowMs + 30 * 24 * 60 * 60 * 1000;
}

async function requireConversationAccess(db, uid, globallyEnabled, nowMs = Date.now()) {
  if (globallyEnabled) return;
  const record = (await db.doc(`conversation_v2_pilots/${uid}`).get()).data();
  if (!pilotAllowed(record, uid, nowMs))
    throw new ConversationError('failed-precondition', 'conversation-v2-disabled');
}

module.exports = { pilotAllowed, requireConversationAccess };
