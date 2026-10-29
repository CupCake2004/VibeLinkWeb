// A private, pre-erasure candidate summary. It is not an eight-center score.
// No message text, vector, message ID, source fingerprint, or peer UID survives.
import { CENTER_IDS } from './dialogue-observations.mjs';
import { evaluateContextualCandidates } from './contextual-evaluator.mjs';
import { localSemanticEvaluator } from './local-semantic-evaluator.mjs';
import { localQwenPilotRequested, qwenSemanticEvaluator } from './qwen-semantic-evaluator.mjs';
import { assistedContextualPilotRequested, assistedContextualPilotEvaluator } from './assisted-contextual-pilot.mjs';
import {stableContextualPilotRequested,createStableContextualPilot} from './stable-contextual-pilot.mjs';
import {TECHNICAL_REASONS} from './eight-center-contract.mjs';

export const E2EE_SEMANTIC_SUMMARY_VERSION = 'e2ee-semantic-candidates-3';
const LANGUAGES = ['ro', 'en'];
const LABELS = ['support', 'counter', 'abstain'];
const emptyDimensions = () => Object.fromEntries(CENTER_IDS.map(dimension => [dimension,
  Object.fromEntries(LABELS.map(label => [label, 0]))]));

export function e2eePilotSemanticEvaluator(locationLike = globalThis.location) {
  if (stableContextualPilotRequested(locationLike)) return createStableContextualPilot();
  if (assistedContextualPilotRequested(locationLike)) return assistedContextualPilotEvaluator;
  return localQwenPilotRequested(locationLike) ? qwenSemanticEvaluator : localSemanticEvaluator;
}

export async function deriveE2eeSemanticCandidates({ roomId, ownerUid, participants,
  messages, consent, evaluator = e2eePilotSemanticEvaluator() } = {}) {
  const confirmed = messages?.map(message => ({ schemaVersion: 2, kind: 'text',
    id: message.id, messageId: message.id, senderId: message.senderUid,
    text: message.body, createdAtMs: message.sentAtMs }));
  const result = await evaluateContextualCandidates({ roomId, ownerUid, participants,
    messages: confirmed, events: null, consent }, evaluator);
  const base = { schemaVersion: 1, algorithmVersion: E2EE_SEMANTIC_SUMMARY_VERSION,
    status: result.status, dimensions: null,contractVersion:result.contractVersion,
    centerAccounting:result.centerAccounting,actorAccounting:result.actorAccounting,headInventory:result.headInventory??null,centerBindings:result.centerBindings??null,
    accountingScope:'session totals + separate self/partner buckets',coverage:{...result.coverage} };
  if (result.status !== 'candidate-only') return base;
  const counts = Object.fromEntries(LANGUAGES.map(language => [language, emptyDimensions()]));
  // Role buckets preserve attribution without retaining either participant UID.
  // They remain private to the owner's encrypted local summary.
  const actorCounts = Object.fromEntries(LANGUAGES.map(language => [language,
    { self: emptyDimensions(), partner: emptyDimensions() }]));
  for (const item of result.annotations) {
    // A technical placeholder may carry label=abstain for the wire format, but
    // must not become a semantic abstention in either legacy or typed counters.
    if (TECHNICAL_REASONS.includes(item.reason)) continue;
    counts[item.language][item.dimensionId][item.label]++;
    const role = item.actorUid === ownerUid ? 'self' : 'partner';
    actorCounts[item.language][role][item.dimensionId][item.label]++;
  }
  return { ...base, modelVersion: result.modelVersion,
    contractVersion:result.contractVersion,centerAccounting:result.centerAccounting,
    coverage: { ...result.coverage }, counts, actorCounts };
}
