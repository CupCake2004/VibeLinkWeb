import { localSemanticEvaluator } from './local-semantic-evaluator.mjs';

export const QWEN_CANDIDATE_VERSION = 'qwen3-embedding-0.6b-c25a394d-continuity-candidate-1';
const WORKER_URL = new URL('../vendor/transformers-3.8.1/qwen-worker.mjs', import.meta.url);
const MAX_PAIRS = 16;
const CONTINUITY_CANDIDATE_THRESHOLD = 0.78; // Must be calibrated on blind RO/EN data.
let worker = null;
let nextId = 0;
const pending = new Map();

export function localQwenPilotRequested(locationLike = globalThis.location) {
  return !!locationLike && ['localhost', '127.0.0.1'].includes(locationLike.hostname) &&
    new URLSearchParams(locationLike.search || '').get('conversationV2Pilot') === '1' &&
    new URLSearchParams(locationLike.search || '').get('semanticModel') === 'qwen';
}

function failPending() {
  for (const { reject, timeout } of pending.values()) {
    clearTimeout(timeout);
    reject(new Error('qwen-worker-unavailable'));
  }
  pending.clear();
  worker?.terminate();
  worker = null;
}

function getWorker() {
  if (worker) return worker;
  worker = new Worker(WORKER_URL, { type: 'module', name: 'vibelink-local-qwen' });
  worker.addEventListener('message', ({ data }) => {
    const request = pending.get(data?.id);
    if (!request) return;
    pending.delete(data.id);
    clearTimeout(request.timeout);
    if (data.type === 'result' && Array.isArray(data.similarities)) request.resolve(data.similarities);
    else request.reject(new Error(data?.code || 'qwen-worker-unavailable'));
  });
  worker.addEventListener('error', failPending);
  worker.addEventListener('messageerror', failPending);
  return worker;
}

function similarityBatch(opportunities) {
  const id = ++nextId;
  const pairs = opportunities.map(item => [item.priorText, item.replyText]);
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error('qwen-worker-timeout'));
    }, 5 * 60 * 1000);
    pending.set(id, { resolve, reject, timeout });
    try { getWorker().postMessage({ id, pairs }); }
    catch (_) {
      clearTimeout(timeout);
      pending.delete(id);
      reject(new Error('qwen-worker-unavailable'));
    }
  });
}

export function continuityCandidates(predictions, opportunities, similarities) {
  if (!Array.isArray(similarities) || similarities.length !== opportunities.length ||
      similarities.some(value => !Number.isFinite(value) || value < -1 || value > 1))
    throw new TypeError('invalid-qwen-similarities');
  const byId = new Map(opportunities.map((item, index) => [item.id, {
    item, similarity: similarities[index],
  }]));
  return predictions.map(prediction => {
    const observation = byId.get(prediction.opportunityId);
    if (prediction.dimensionId !== 'continuity' || prediction.label !== 'abstain' || !observation ||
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
    const recent = input.opportunities.slice(-MAX_PAIRS);
    const similarities = await similarityBatch(recent);
    return continuityCandidates(predictions, recent, similarities);
  },
});
