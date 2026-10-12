'use strict';
const IDS = Object.freeze(['clarity', 'continuity', 'listening', 'reciprocity', 'expression', 'rhythm', 'repair', 'reflection']);
const count = value => Number.isSafeInteger(value) && value > 0 ? value : 0;
const eligibleRoom = (uid, room) => room?.schemaVersion === 2 && room.status === 'ended' &&
  Array.isArray(room.participants) && room.participants.length === 2 &&
  new Set(room.participants).size === 2 && room.participants.includes(uid) &&
  Number.isSafeInteger(room.messageCount) && room.messageCount >= 0 &&
  (room.messageCount > 0 || count(room.contentRevision) > 0 ||
    count(room.completedPulseCount) > 0 || count(room.guessCompletedCount) > 0);
// One factual projection for the chat card and the detailed Analytics screen.
// It intentionally makes no claim about interpersonal compatibility or message meaning.
function buildInteractionSummary(rooms) {
  const coverage = rooms.reduce((total, room) => ({
    messages: total.messages + count(room.messageCount),
    prompts: total.prompts + count(room.promptCount),
    answeredTogether: total.answeredTogether + count(room.completedPulseCount),
    sharedChoices: total.sharedChoices + count(room.sharedPulseChoiceCount),
    discoveryRounds: total.discoveryRounds + count(room.guessCompletedCount),
    firstTryDiscoveries: total.firstTryDiscoveries + count(room.guessFirstTryCount),
    afterHintDiscoveries: total.afterHintDiscoveries + count(room.guessAfterHintCount),
  }), { messages: 0, prompts: 0, answeredTogether: 0, sharedChoices: 0,
    discoveryRounds: 0, firstTryDiscoveries: 0, afterHintDiscoveries: 0 });
  return { schemaVersion: 1, algorithmVersion: 'interaction-events-1',
    status: coverage.messages || coverage.answeredTogether || coverage.discoveryRounds ? 'forming' : 'not-enough-data',
    coverage, similarity: null, compatibility: null };
}
// Metadata from server-owned sessions only. This is coverage, not a semantic evaluator.
function buildConversationOverview(uid, rooms, examinedRequests) {
  const valid = rooms.filter(room => eligibleRoom(uid, room));
  const interaction = buildInteractionSummary(valid);
  return { schemaVersion: 2, source: 'conversation-service-v2', reason: 'collecting', interaction,
    coverage: { completedSessions: valid.length, confirmedMessages: valid.reduce((sum, r) => sum + r.messageCount, 0),
      completedPulseRounds: valid.reduce((sum, r) => sum + (r.completedPulseCount || 0), 0),
      sharedPulseChoices: valid.reduce((sum, r) => sum + (r.sharedPulseChoiceCount || 0), 0),
      completedDiscoveryRounds: interaction.coverage.discoveryRounds,
      firstTryDiscoveries: interaction.coverage.firstTryDiscoveries,
      afterHintDiscoveries: interaction.coverage.afterHintDiscoveries,
      examinedRequests, window: 'recent-25-requests' },
    dimensions: IDS.map(id => ({ id, status: 'insufficient', value: null, evidenceCount: 0 })) };
}
// A page of immutable, owner-scoped receipts. No semantic value or hidden game
// answer is projected here, even if a malformed receipt contains extra fields.
function buildConversationFactsPage(uid, entries, { examinedSources, nextCursor = null, hasMore = false, generation } = {}) {
  const seen = new Set();
  const sources = [];
  for (const { roomId, source } of entries) {
    if (seen.has(roomId) || source?.schemaVersion !== 1 || source.source !== 'conversation-service-v2' ||
        source.uid !== uid || source.roomId !== roomId || source.status !== 'ended' ||
        !Number.isSafeInteger(source.endedAtMs) || source.endedAtMs < 0 ||
        !Number.isSafeInteger(source.messageCount) || source.messageCount < 0) continue;
    seen.add(roomId);
    sources.push({ roomId, endedAtMs: source.endedAtMs,
      messageCount: source.messageCount, completedPulseRounds: count(source.completedPulseCount),
      sharedPulseChoices: count(source.sharedPulseChoiceCount),
      completedDiscoveryRounds: count(source.guessCompletedCount),
      firstTryDiscoveries: count(source.guessFirstTryCount),
      afterHintDiscoveries: count(source.guessAfterHintCount) });
  }
  const sum = field => sources.reduce((total, item) => total + item[field], 0);
  return { schemaVersion: 2, source: 'conversation-service-v2', window: 'page',
    examinedSources, nextCursor, hasMore, generation, sources,
    coverage: { completedSessions: sources.length, confirmedMessages: sum('messageCount'),
      completedPulseRounds: sum('completedPulseRounds'), sharedPulseChoices: sum('sharedPulseChoices'),
      completedDiscoveryRounds: sum('completedDiscoveryRounds'), firstTryDiscoveries: sum('firstTryDiscoveries'),
      afterHintDiscoveries: sum('afterHintDiscoveries') } };
}
module.exports = { buildConversationOverview, buildInteractionSummary, buildConversationFactsPage, IDS };
