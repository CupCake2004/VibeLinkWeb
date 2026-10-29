import { detectMessageLanguage, medianAndIqr, surfaceDialogueActs } from './dialogue-observations.mjs';
import { deriveStructuralObservations, STRUCTURAL_ACTIVE_GAP_MS } from './structural-observations.mjs';
import {STRUCTURAL_RELEASE_BINDINGS} from './models/stable-qa-release.mjs';

export const E2EE_FACTS_VERSION = 'e2ee-local-facts-1';
const ACTIVE_GAP_MS = STRUCTURAL_ACTIVE_GAP_MS;
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{8,128}$/u.test(value);
const validUid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/u.test(value);

// This is coverage, not a judgment about the people or the conversation.
// Deliberately omit bodies, message IDs, peer UID, quotes, embeddings and
// text-derived hashes from the result that survives the room.
export function deriveE2eeLocalFacts({ roomId, ownerUid, messages } = {}) {
  if (!validId(roomId) || !validUid(ownerUid) || !Array.isArray(messages))
    throw new TypeError('invalid-e2ee-facts-input');
  const byId = new Map();
  for (const message of messages) {
    if (!validId(message?.id) || message.roomId !== roomId || !validUid(message.senderUid) ||
        typeof message.body !== 'string' || !message.body.trim() || message.body.length > 4000 ||
        !Number.isSafeInteger(message.sentAtMs) || message.sentAtMs < 1)
      throw new TypeError('invalid-e2ee-facts-message');
    const previous = byId.get(message.id);
    if (previous && (previous.senderUid !== message.senderUid || previous.body !== message.body ||
        previous.sentAtMs !== message.sentAtMs)) throw new Error('conflicting-e2ee-message');
    byId.set(message.id, message);
  }
  const ordered = [...byId.values()].sort((a, b) => a.sentAtMs - b.sentAtMs || a.id.localeCompare(b.id));
  const languageCounts = { ro: 0, en: 0, mixed: 0, unknown: 0 };
  const turns = [];
  let questionMarkers = 0, clarificationRequestCandidates = 0;
  for (const message of ordered) {
    languageCounts[detectMessageLanguage(message.body)] += 1;
    const acts = surfaceDialogueActs(message.body);
    if (acts.includes('question_marker')) questionMarkers += 1;
    if (acts.includes('clarification_request_candidate')) clarificationRequestCandidates += 1;
    const last = turns.at(-1);
    if (last && last.senderUid === message.senderUid &&
        message.sentAtMs - last.endedAtMs <= ACTIVE_GAP_MS) {
      last.endedAtMs = message.sentAtMs; last.messageCount++;
    }
    else turns.push({ senderUid: message.senderUid, startedAtMs: message.sentAtMs,
      endedAtMs: message.sentAtMs, messageCount: 1 });
  }
  const activeReplyDelays = [];
  for (let index = 1; index < turns.length; index += 1) {
    const delay = turns[index].startedAtMs - turns[index - 1].endedAtMs;
    if (turns[index].senderUid !== turns[index - 1].senderUid &&
        delay >= 0 && delay <= ACTIVE_GAP_MS) activeReplyDelays.push(delay);
  }
  return { schemaVersion: 1, algorithmVersion: E2EE_FACTS_VERSION,
    status: 'factual-only', roomId,
    coverage: { messages: ordered.length,
      ownMessages: ordered.filter(message => message.senderUid === ownerUid).length,
      otherMessages: ordered.filter(message => message.senderUid !== ownerUid).length,
      turns: turns.length, ownTurns: turns.filter(turn => turn.senderUid === ownerUid).length,
      otherTurns: turns.filter(turn => turn.senderUid !== ownerUid).length,
      languageCounts, questionMarkers, clarificationRequestCandidates,
      activeTurnTransitions: activeReplyDelays.length,
      activeReplyTiming: medianAndIqr(activeReplyDelays) },
    // Additive, explicitly versioned facts. Old facts-v1 records stay readable;
    // missing structuralObservations cannot be reconstructed after text erasure.
    structuralBindings:structuredClone(STRUCTURAL_RELEASE_BINDINGS),
    structuralObservations: deriveStructuralObservations({ ownerUid,
      turns: turns.map(t => ({ actorUid: t.senderUid, startedAtMs: t.startedAtMs,
        endedAtMs: t.endedAtMs, messageCount: t.messageCount })) }),
    dimensions: null };
}
