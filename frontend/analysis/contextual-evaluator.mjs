import { CENTER_IDS, confirmedMessages, detectMessageLanguage, observeConfirmedDialogue } from './dialogue-observations.mjs';

export const CONTEXTUAL_CANDIDATE_VERSION = 'contextual-candidate-1';
const MAX_OPPORTUNITIES = 64;
const ACTIVE_GAP_MS = 30 * 60 * 1000;
const LABELS = new Set(['support', 'counter', 'abstain']);

function mutualServerConsent(consent, roomId, participants) {
  return consent?.serverConfirmed === true && consent.roomId === roomId &&
    consent.analysisConsent?.schemaVersion === 1 &&
    Number.isSafeInteger(consent.analysisConsent.revision) &&
    consent.analysisConsent.revision > 0 &&
    Array.isArray(consent.participants) && consent.participants.length === 2 &&
    participants.every(uid => consent.participants.includes(uid) &&
      consent.analysisConsent.grants?.[uid] === true);
}

function buildOpportunities(messages) {
  const turns = [];
  for (const message of messages) {
    const last = turns.at(-1);
    if (last && last.actorUid === message.senderId &&
        message.createdAtMs - last.endedAtMs <= ACTIVE_GAP_MS) {
      last.messageIds.push(message.id);
      last.text += ` ${message.text}`;
      last.endedAtMs = message.createdAtMs;
    } else turns.push({ actorUid: message.senderId, messageIds: [message.id],
      text: message.text, endedAtMs: message.createdAtMs, startedAtMs: message.createdAtMs });
  }
  const opportunities = [];
  for (let index = 1; index < turns.length; index++) {
    const prior = turns[index - 1], reply = turns[index];
    if (prior.actorUid === reply.actorUid || reply.startedAtMs - prior.endedAtMs > ACTIVE_GAP_MS) continue;
    const priorLanguage = detectMessageLanguage(prior.text);
    const replyLanguage = detectMessageLanguage(reply.text);
    const language = priorLanguage === replyLanguage && ['ro', 'en'].includes(priorLanguage)
      ? priorLanguage : 'unvalidated';
    opportunities.push({ id: `reply:${prior.messageIds[0]}:${reply.messageIds[0]}`,
      actorUid: reply.actorUid, language,
      evidenceMessageIds: [...prior.messageIds, ...reply.messageIds],
      priorText: prior.text, replyText: reply.text });
  }
  return opportunities.slice(-MAX_OPPORTUNITIES);
}

function validatePredictions(predictions, opportunities, participants) {
  if (!Array.isArray(predictions)) throw new TypeError('invalid-contextual-predictions');
  const byId = new Map(opportunities.map(item => [item.id, item]));
  const seen = new Set();
  return predictions.map(item => {
    const opportunity = byId.get(item?.opportunityId);
    const key = `${item?.dimensionId}:${item?.opportunityId}`;
    if (!opportunity || opportunity.language === 'unvalidated' ||
        !CENTER_IDS.includes(item.dimensionId) || !LABELS.has(item.label) ||
        item.actorUid !== opportunity.actorUid || !participants.includes(item.actorUid) ||
        !Array.isArray(item.evidenceMessageIds) || seen.has(key) ||
        (item.label !== 'abstain' && !item.evidenceMessageIds.length) ||
        (item.label === 'abstain' && item.evidenceMessageIds.length) ||
        new Set(item.evidenceMessageIds).size !== item.evidenceMessageIds.length ||
        item.evidenceMessageIds.some(id => !opportunity.evidenceMessageIds.includes(id)))
      throw new TypeError('invalid-contextual-prediction');
    seen.add(key);
    // Raw text, free-form explanations and model confidence are never retained.
    return { dimensionId: item.dimensionId, opportunityId: item.opportunityId,
      actorUid: item.actorUid, language: opportunity.language, label: item.label,
      evidenceMessageIds: [...item.evidenceMessageIds] };
  });
}

// The injected evaluator must run on-device. This adapter validates attribution
// and prepares private, versioned candidate observations; it cannot unlock a
// score. The consent snapshot must come from a non-cached, server-confirmed
// room read, not local checkboxes. This shape check is not cryptographic proof:
// callers must preserve that provenance. A licensed model and blind RO/EN
// evaluation are still required.
export async function evaluateContextualCandidates(input, evaluator = null) {
  const { roomId, ownerUid, participants, messages, events, consent } = input || {};
  const factual = observeConfirmedDialogue({ roomId, ownerUid, participants, messages, events });
  const empty = { schemaVersion: 1, algorithmVersion: CONTEXTUAL_CANDIDATE_VERSION,
    roomId, ownerUid, sourceRevision: factual.sourceRevision,
    dimensions: CENTER_IDS.map(id => ({ id, status: 'insufficient', value: null, evidenceCount: 0 })) };
  if (!mutualServerConsent(consent, roomId, participants))
    return { ...empty, status: 'no-consent', annotations: [], coverage: { opportunities: 0 } };
  if (!Array.isArray(messages))
    return { ...empty, status: 'source-unavailable', annotations: [], coverage: { opportunities: 0 } };
  if (!evaluator || typeof evaluator.evaluateBatch !== 'function' ||
      typeof evaluator.version !== 'string' || !evaluator.version.trim())
    return { ...empty, status: 'model-unavailable', annotations: [], coverage: { opportunities: 0 } };
  const eligible = confirmedMessages(messages, participants);
  const opportunities = buildOpportunities(eligible);
  const candidates = opportunities.filter(item => item.language !== 'unvalidated');
  const predictions = candidates.length ? await evaluator.evaluateBatch({ roomId, ownerUid,
    centerIds: CENTER_IDS, opportunities: candidates.map(item => structuredClone(item)) }) : [];
  const annotations = validatePredictions(predictions, opportunities, participants);
  return { ...empty, status: 'candidate-only', modelVersion: evaluator.version, annotations,
    coverage: { opportunities: opportunities.length, evaluableOpportunities: candidates.length,
      unvalidatedLanguageOpportunities: opportunities.length - candidates.length } };
}
