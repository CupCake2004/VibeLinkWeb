'use strict';

const { ConversationError } = require('./conversation.logic');
const { pilotAllowed } = require('./conversation.pilot');

// Separate from the conversation V2 grant. An operator must issue both
// expiring, server-owned records for each test participant.
async function requireE2eePilotAccess(db, uid, nowMs = Date.now()) {
  const record = (await db.doc(`conversation_e2ee_pilots/${uid}`).get()).data();
  if (!pilotAllowed(record, uid, nowMs))
    throw new ConversationError('failed-precondition', 'conversation-e2ee-pilot-disabled');
}

module.exports = { requireE2eePilotAccess };
