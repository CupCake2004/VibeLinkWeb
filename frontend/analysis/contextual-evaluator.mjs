import { CENTER_IDS, confirmedMessages, detectMessageLanguage, observeConfirmedDialogue } from './dialogue-observations.mjs';
import {semanticAccounting,TECHNICAL_REASONS,ABSTENTION_REASONS,EIGHT_CENTER_CONTRACT} from './eight-center-contract.mjs';
import {validateBindingSet} from './center-release-contract.mjs';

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

export function buildContextualOpportunities(messages) {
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
      replyEvidenceMessageIds: [...reply.messageIds],
      priorText: prior.text, replyText: reply.text });
  }
  return opportunities;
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
    const reason=['decision',...TECHNICAL_REASONS,...ABSTENTION_REASONS].includes(item.reason)?item.reason:undefined;
    return { dimensionId: item.dimensionId, opportunityId: item.opportunityId,
      actorUid: item.actorUid, language: opportunity.language, label: item.label,
      ...(reason===undefined?{}:{reason}),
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
  const centerBindings=evaluator?.centerBindings?structuredClone(evaluator.centerBindings):null;
  if(centerBindings)await validateBindingSet(centerBindings);
  const empty = { schemaVersion: 1, algorithmVersion: CONTEXTUAL_CANDIDATE_VERSION,
    roomId, ownerUid, sourceRevision: factual.sourceRevision,
    dimensions: CENTER_IDS.map(id => ({ id, status: 'insufficient', value: null, evidenceCount: 0 })) };
  const opportunities=Array.isArray(messages)?buildContextualOpportunities(confirmedMessages(messages,participants)):null;
  const actors=(annotations,reason=null)=>Object.fromEntries(['self','partner'].map(role=>[role,
    semanticAccounting(opportunities?.filter(o=>role==='self'?o.actorUid===ownerUid:o.actorUid!==ownerUid)??null,annotations,reason)]));
  const unavailable=reason=>({...empty,status:reason,annotations:[],coverage:{opportunities:opportunities?.length??null},
    contractVersion:EIGHT_CENTER_CONTRACT,centerBindings,centerAccounting:semanticAccounting(opportunities,[],reason),actorAccounting:actors([],reason)});
  if (!mutualServerConsent(consent, roomId, participants)){
    evaluator?.clear?.();return unavailable('no-consent');
  }
  if (!Array.isArray(messages))
    return unavailable('source-unavailable');
  if (!evaluator || typeof evaluator.evaluateBatch !== 'function' ||
      typeof evaluator.version !== 'string' || !evaluator.version.trim())
    return unavailable('model-unavailable');
  const candidates = opportunities.filter(item => item.language !== 'unvalidated');
  const predictions=[];
  const size=evaluator.supportsWholeConversation?Math.max(candidates.length,1):MAX_OPPORTUNITIES;
  try{
  for(let i=0;i<candidates.length;i+=size){
    const batch={roomId,ownerUid,consentRevision:consent.analysisConsent.revision,centerIds:CENTER_IDS,
      opportunities:candidates.slice(i,i+size).map(item=>structuredClone(item))};
    if(evaluator.evaluateDetailedBatch){const detailed=await evaluator.evaluateDetailedBatch(batch);
      const reasons=new Map(detailed.decisions.map(r=>[r.dimensionId+'|'+r.opportunityId,r.reason]));
      predictions.push(...detailed.predictions.map(r=>({...r,reason:reasons.get(r.dimensionId+'|'+r.opportunityId)??'unspecified'})));
    }else predictions.push(...await evaluator.evaluateBatch(batch));
  }
  }catch(error){
    if(error?.name==='AbortError'||error instanceof TypeError)throw error;
    return {...unavailable('evaluation-error'),modelVersion:evaluator.version};
  }
  const annotations = validatePredictions(predictions, opportunities, participants);
  return { ...empty, status: 'candidate-only', modelVersion: evaluator.version, annotations,
    headInventory:evaluator.headInventory?structuredClone(evaluator.headInventory):null,centerBindings,
    contractVersion:EIGHT_CENTER_CONTRACT,centerAccounting:semanticAccounting(opportunities,annotations),
    actorAccounting:actors(annotations),
    coverage: { opportunities: opportunities.length, evaluableOpportunities: candidates.length,
      unvalidatedLanguageOpportunities: opportunities.length - candidates.length } };
}
