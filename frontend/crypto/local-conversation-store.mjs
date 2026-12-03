// Local/development composition. The structural release uses the same vault
// and retention implementation without importing or invoking these extensions.
import { openLocalConversationFactsStore } from './local-conversation-facts-store.mjs';
import { createPreparedPostanalysisVault } from './postanalysis-vault.prepared.mjs';
import { createDirectAppStore } from './postanalysis-direct-app-store.mjs';
import { structuralQaTimingAllowed } from '../app/structural-cloud-qa.mjs';
import { readDemonstratedSummary } from '../analysis/indicators/demonstrated-observations-v1.mjs';
import { deriveE2eeLocalFacts } from '../analysis/e2ee-ephemeral-facts.mjs';

export { loadOrCreateLocalContentKey, openLocalMessage, sealLocalMessage } from './local-conversation-facts-store.mjs';

export function openLocalConversationStore(uid, { includeWindowTiming = false } = {}) {
  return openLocalConversationFactsStore(uid, {
    deriveFacts: deriveE2eeLocalFacts,
    async enrichFacts({ roomId, facts, messages, semanticContext, demonstrated }) {
      if (demonstrated) {
        const minimal = readDemonstratedSummary(demonstrated, { roomId, owner: uid });
        if (minimal) facts.demonstrated = minimal;
      }
      if (includeWindowTiming || structuralQaTimingAllowed(uid, roomId)) {
        try {
          const { deriveAccountWindowTiming } = await import('../analysis/indicators/structural-window.mjs');
          const timing = deriveAccountWindowTiming(messages, uid, facts.structuralObservations);
          if (timing) facts.windowTiming = timing;
        } catch { /* A missing timing projection must not prevent transcript erasure. */ }
      }
      if (semanticContext) {
        try {
          const { deriveE2eeSemanticCandidates } = await import('../analysis/e2ee-semantic-candidates.mjs');
          facts.semanticCandidates = await deriveE2eeSemanticCandidates({ roomId, ownerUid: uid,
            participants: semanticContext.participants, consent: semanticContext.consent, messages,
            evaluator: semanticContext.evaluator });
        } catch {
          facts.semanticCandidates = { schemaVersion: 1, algorithmVersion: 'e2ee-semantic-candidates-1', status: 'unavailable', dimensions: null };
        }
      }
    },
    acceptedObservation: readDemonstratedSummary,
    async attach({ database, key, uid }) {
      const directApp = createDirectAppStore({ database, key, uid });
      await directApp.pilotCheckpoint.purge();
      return { directApp, ...createPreparedPostanalysisVault({ database, key, uid }) };
    },
  });
}
