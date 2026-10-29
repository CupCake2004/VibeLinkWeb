import { E2EE_FACTS_VERSION } from './e2ee-ephemeral-facts.mjs';
import { E2EE_SEMANTIC_SUMMARY_VERSION } from './e2ee-semantic-candidates.mjs';

// This aggregate never joins the server's plaintext-V2 analytics. It is
// browser-local, factual coverage of finished encrypted rooms, not a score.
export function aggregateE2eeLocalFacts(facts) {
  if (!Array.isArray(facts)) throw new TypeError('invalid-e2ee-facts-list');
  const rooms = new Set();
  let sessions = 0, factualSessions = 0, messages = 0, unavailable = 0;
  let candidateSessions = 0, candidateOpportunities = 0;
  for (const item of facts) {
    if (item?.schemaVersion !== 1 || item.algorithmVersion !== E2EE_FACTS_VERSION ||
        typeof item.roomId !== 'string' || rooms.has(item.roomId) ||
        !['factual-only', 'unavailable'].includes(item.status))
      throw new TypeError('invalid-e2ee-facts-record');
    rooms.add(item.roomId);
    sessions += 1;
    if (item.status === 'unavailable') { unavailable += 1; continue; }
    if (!Number.isSafeInteger(item.coverage?.messages) || item.coverage.messages < 0)
      throw new TypeError('invalid-e2ee-facts-coverage');
    factualSessions += 1;
    messages += item.coverage.messages;
    const candidate = item.semanticCandidates;
    if (candidate?.status === 'candidate-only') {
      // Old local summaries remain factual coverage, but cannot feed the new
      // per-actor estimator (which requires the v2 role buckets).
      if (!['e2ee-semantic-candidates-1', E2EE_SEMANTIC_SUMMARY_VERSION]
        .includes(candidate.algorithmVersion) ||
          !Number.isSafeInteger(candidate.coverage?.evaluableOpportunities) ||
          candidate.coverage.evaluableOpportunities < 0 || candidate.dimensions !== null)
        throw new TypeError('invalid-e2ee-semantic-candidates');
      candidateSessions += 1;
      candidateOpportunities += candidate.coverage.evaluableOpportunities;
    }
  }
  return { completedSessions: sessions, factualSessions, confirmedMessages: messages,
    unavailableSessions: unavailable, candidateSessions, candidateOpportunities,
    window: 'local-e2ee' };
}
