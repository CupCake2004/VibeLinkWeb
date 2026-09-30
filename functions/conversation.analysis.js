'use strict';
const IDS = Object.freeze(['clarity', 'continuity', 'listening', 'reciprocity', 'expression', 'rhythm', 'repair', 'reflection']);
// Metadata from server-owned sessions only. This is coverage, not a semantic evaluator.
function buildConversationOverview(uid, rooms, examinedRequests) {
  const valid = rooms.filter(room => room?.schemaVersion === 2 && room.status === 'ended' &&
    Array.isArray(room.participants) && room.participants.length === 2 && room.participants.includes(uid) &&
    Number.isSafeInteger(room.messageCount) && room.messageCount > 0);
  return { schemaVersion: 2, source: 'conversation-service-v2', reason: 'collecting',
    coverage: { completedSessions: valid.length, confirmedMessages: valid.reduce((sum, r) => sum + r.messageCount, 0),
      examinedRequests, window: 'recent-25-requests' },
    dimensions: IDS.map(id => ({ id, status: 'insufficient', value: null, evidenceCount: 0 })) };
}
module.exports = { buildConversationOverview, IDS };
