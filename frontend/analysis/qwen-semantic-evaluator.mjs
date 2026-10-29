import { localSemanticEvaluator } from './local-semantic-evaluator.mjs';
import { CENTER_IDS } from './dialogue-observations.mjs';
import { validQwenPairFeatures, QWEN_PAIR_FEATURE_VERSION, QWEN_DIALOGUE_FEATURE_VERSION,
  QWEN_FEATURE_VERSIONS } from './qwen-contextual-features.mjs';
import { createContextualLinearDecisionPredictor, contextualHeadVersion } from './contextual-linear-head.mjs';

export const QWEN_CANDIDATE_VERSION = 'qwen3-embedding-0.6b-c25a394d-tf4.3.1-continuity-candidate-5';
// Real browser RO/EN inference passed with explicit local tokenizer/model
// composition. This is a runtime acceptance, not score-quality validation.
const WORKER_URL = new URL('../vendor/transformers-4.3.1/qwen-worker.mjs', import.meta.url);
const MAX_PAIRS = 16;
const CONTINUITY_CANDIDATE_THRESHOLD = 0.78; // Must be calibrated on blind RO/EN data.
let worker = null;
let nextId = 0;
const pending = new Map();
let warmPromise = null;

export function localQwenPilotRequested(locationLike = globalThis.location) {
  if (!locationLike || !['localhost', '127.0.0.1'].includes(locationLike.hostname)) return false;
  const flags = new URLSearchParams(locationLike.search || '');
  return flags.get('conversationV2Pilot') === '1' &&
    (flags.get('semanticModel') === 'qwen' || flags.get('e2eePilot') === '1');
}

function failPending() {
  for (const { reject, timeout } of pending.values()) {
    clearTimeout(timeout);
    reject(new Error('qwen-worker-unavailable'));
  }
  pending.clear();
  worker?.terminate();
  worker = null;
  warmPromise = null;
}

function getWorker() {
  if (worker) return worker;
  const activeWorker = new Worker(WORKER_URL, { type: 'module', name: 'vibelink-local-qwen' });
  worker = activeWorker;
  activeWorker.addEventListener('message', ({ data }) => {
    if (worker !== activeWorker) return;
    const request = pending.get(data?.id);
    if (!request) return;
    pending.delete(data.id);
    clearTimeout(request.timeout);
    if (data.type === request.expected &&
        (data.type === 'ready' || data.type === 'result' && Array.isArray(data.similarities) ||
          data.type === 'features' && Array.isArray(data.features)))
      request.resolve(data.features ?? data.similarities ?? true);
    else {
      request.reject(new Error('qwen-worker-unavailable'));
      // A failed model load is cached by the runtime. Release that worker so a
      // deliberate retry starts clean, rather than reusing its rejected load.
      failPending();
    }
  });
  const failActive = () => { if (worker === activeWorker) failPending(); };
  activeWorker.addEventListener('error', failActive);
  activeWorker.addEventListener('messageerror', failActive);
  return worker;
}

function requestWorker(payload, expected) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      // Do not leave timed-out plaintext queued in a worker which may reply
      // much later. Reject all requests and release the worker/model together.
      failPending();
    }, 5 * 60 * 1000);
    pending.set(id, { resolve, reject, timeout, expected });
    try { getWorker().postMessage({ id, ...payload }); }
    catch (_) {
      failPending();
    }
  });
}

export function warmLocalQwenModel() {
  if (warmPromise) return warmPromise;
  const warming = requestWorker({ type: 'warm' }, 'ready').catch(error => {
    if (warmPromise === warming) warmPromise = null;
    throw error;
  });
  warmPromise = warming;
  return warming;
}

function similarityBatch(opportunities) {
  return requestWorker({ type: 'similarity',
    pairs: opportunities.map(item => [item.priorText, item.replyText]) }, 'result');
}

export function continuityCandidates(predictions, opportunities, similarities) {
  if (!Array.isArray(similarities) || similarities.length !== opportunities.length ||
      similarities.some(value => value !== null && (!Number.isFinite(value) || value < -1 || value > 1)))
    throw new TypeError('invalid-qwen-similarities');
  const byId = new Map(opportunities.map((item, index) => [item.id, {
    item, similarity: similarities[index],
  }]));
  return predictions.map(prediction => {
    const observation = byId.get(prediction.opportunityId);
    if (prediction.dimensionId !== 'continuity' || prediction.label !== 'abstain' || !observation ||
        observation.similarity === null ||
        observation.similarity < CONTINUITY_CANDIDATE_THRESHOLD ||
        observation.item.priorText.trim().split(/\s+/u).length < 4 ||
        observation.item.replyText.trim().split(/\s+/u).length < 4) return prediction;
    return { ...prediction, label: 'support',
      evidenceMessageIds: [...observation.item.evidenceMessageIds] };
  });
}

// These are private candidate annotations, never validated public scores.
export const qwenSemanticEvaluator = Object.freeze({
  version: QWEN_CANDIDATE_VERSION,
  async evaluateBatch(input) {
    const predictions = await localSemanticEvaluator.evaluateBatch(input);
    if (!input.centerIds.includes('continuity') || !input.opportunities.length) return predictions;
    // A merged turn may exceed a single message's length limit. Skip that
    // opportunity rather than invalidating every other pair in the request.
    const eligible = input.opportunities.filter(item =>
      ['priorText', 'replyText'].every(key => typeof item[key] === 'string' &&
        item[key].length > 0 && item[key].length <= 4000));
    let result = predictions;
    for (let offset = 0; offset < eligible.length; offset += MAX_PAIRS) {
      const batch = eligible.slice(offset, offset + MAX_PAIRS);
      result = continuityCandidates(result, batch, await similarityBatch(batch));
    }
    return result;
  },
});

export function stopLocalQwenModel() { failPending(); }

export async function qwenContextualFeatures(opportunities, { featureVersion = QWEN_PAIR_FEATURE_VERSION } = {}) {
  if (!QWEN_FEATURE_VERSIONS.includes(featureVersion)) throw new TypeError('invalid-qwen-feature-profile');
  if (!Array.isArray(opportunities) || opportunities.length > 64)
    throw new TypeError('invalid-qwen-contextual-input');
  const result = opportunities.map(() => null), eligible = [];
  for (const [index, item] of opportunities.entries()) {
    if (!item || !['priorText', 'replyText'].every(key => typeof item[key] === 'string'))
      throw new TypeError('invalid-qwen-contextual-input');
    if (['priorText', 'replyText'].every(key => item[key].trim() && item[key].length <= 4000))
      eligible.push({ index, item });
  }
  for (let offset = 0; offset < eligible.length; offset += MAX_PAIRS) {
    const batch = eligible.slice(offset, offset + MAX_PAIRS);
    const features = await requestWorker({ type: featureVersion === QWEN_DIALOGUE_FEATURE_VERSION ? 'dialogue-features' : 'contextual-features',
      pairs: batch.map(({ item }) => [item.priorText, item.replyText]) }, 'features');
    if (features.length !== batch.length || features.some(value => value !== null && !validQwenPairFeatures(value))) {
      failPending(); throw new TypeError('invalid-qwen-contextual-features');
    }
    batch.forEach(({ index }, position) => { result[index] = features[position]; });
  }
  return result;
}

// Explicit injection only: the live app still selects the existing candidate.
// No trained weights/report are bundled here, and no score gate is opened.
export async function createQwenContextualHeadEvaluator(model) {
  const snapshot = structuredClone(model), predict = createContextualLinearDecisionPredictor(snapshot);
  const version = await contextualHeadVersion(snapshot), trained = new Set(Object.keys(snapshot.heads));
  async function evaluate({ centerIds, opportunities }) {
    if (!Array.isArray(centerIds) || centerIds.length > 8 || new Set(centerIds).size !== centerIds.length ||
        centerIds.some(id => !CENTER_IDS.includes(id)) || !Array.isArray(opportunities) || opportunities.length > 64 ||
        new Set(opportunities.map(item => item?.id)).size !== opportunities.length ||
        opportunities.some(item => !item || typeof item.id !== 'string' || !item.id ||
          typeof item.actorUid !== 'string' || !item.actorUid || typeof item.priorText !== 'string' ||
          typeof item.replyText !== 'string' || !Array.isArray(item.evidenceMessageIds) ||
          item.evidenceMessageIds.length < 2 || item.evidenceMessageIds.length > 128 ||
          item.evidenceMessageIds.some(id => typeof id !== 'string' || !id) ||
          new Set(item.evidenceMessageIds).size !== item.evidenceMessageIds.length))
      throw new TypeError('invalid-qwen-contextual-input');
    const features = centerIds.some(center => trained.has(center)) ? await qwenContextualFeatures(opportunities,
      { featureVersion: snapshot.featureVersion }) :
      opportunities.map(() => null);
    const decisions = [];
    const predictions = opportunities.flatMap((item, index) => centerIds.map(dimensionId => {
      let { label, reason } = predict(features[index], dimensionId, item.language), evidenceMessageIds = [];
      if (label !== 'abstain') {
        if (['expression', 'reflection'].includes(dimensionId)) {
          // A merged reply can contain several messages. Never pretend the last
          // message alone supports a judgment made about the entire reply turn.
          const replyIds = item.replyEvidenceMessageIds ??
            (item.evidenceMessageIds.length === 2 ? item.evidenceMessageIds.slice(-1) : null);
          if (!Array.isArray(replyIds) || !replyIds.length || replyIds.length >= item.evidenceMessageIds.length ||
              JSON.stringify(replyIds) !== JSON.stringify(item.evidenceMessageIds.slice(-replyIds.length)))
            { label = 'abstain'; reason = 'missing-evidence'; }
          else evidenceMessageIds = [...replyIds];
        } else evidenceMessageIds = [...item.evidenceMessageIds];
      }
      decisions.push({ dimensionId, opportunityId: item.id, actorUid: item.actorUid, reason });
      return { dimensionId, opportunityId: item.id, actorUid: item.actorUid, label, evidenceMessageIds };
    }));
    return { predictions, decisions };
  }
  return Object.freeze({ version, async evaluateBatch(input) { return (await evaluate(input)).predictions; },
    // Internal composition only: no probabilities, text or vectors in metadata.
    evaluateDetailedBatch: evaluate });
}
