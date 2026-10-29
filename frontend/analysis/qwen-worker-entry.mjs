// Bundled into a same-origin worker. Raw conversation text is processed only
// here and never sent to an inference API or returned to the main thread.
import { env, AutoTokenizer, AutoModel, FeatureExtractionPipeline } from '@huggingface/transformers';
import { configureLocalQwenRuntime, loadLocalQwenExtractor, qwenPairWithinTokenBudget } from './qwen-extractor.mjs';
import { qwenDirectedPairFeatures, qwenDialogueFeatures, formatQwenDialogue } from './qwen-contextual-features.mjs';

const MODEL_ID = 'qwen3-embedding-0.6b-c25a394d';
const MAX_PAIRS = 16;
const MAX_TEXT_LENGTH = 4000;

configureLocalQwenRuntime(env, import.meta.url);

let extractorPromise = null;
let queue = Promise.resolve();

function extractor() {
  extractorPromise ||= loadLocalQwenExtractor({ AutoTokenizer, AutoModel, FeatureExtractionPipeline }, MODEL_ID);
  return extractorPromise;
}

function validPairs(pairs) {
  return Array.isArray(pairs) && pairs.length > 0 && pairs.length <= MAX_PAIRS &&
    pairs.every(pair => Array.isArray(pair) && pair.length === 2 &&
      pair.every(text => typeof text === 'string' && text.length > 0 && text.length <= MAX_TEXT_LENGTH));
}

async function processRequest({ id, type, pairs }) {
  const smoke = type === 'diagnostic-smoke' &&
    ['localhost', '127.0.0.1'].includes(self.location.hostname);
  // This branch never uses caller text. Detailed engine diagnostics are safe
  // only for these fixed public examples on loopback, never private inference.
  if (smoke) pairs = [
    ['Îmi place să citesc romane istorice.', 'Și eu citesc cărți despre istorie.'],
    ['I enjoy hiking in the mountains.', 'I like walking on mountain trails too.'],
    ['a '.repeat(600), 'b '.repeat(600)], // Must skip, not truncate or infer.
  ];
  if (!Number.isSafeInteger(id) ||
      (!smoke && type !== 'warm' && (!['similarity', 'contextual-features', 'dialogue-features'].includes(type) || !validPairs(pairs)))) {
    self.postMessage({ id, type: 'error', code: 'invalid-input' });
    return;
  }
  try {
    const embed = await extractor();
    if (type === 'warm') {
      self.postMessage({ id, type: 'ready' });
      return;
    }
    const similarities = [], features = [];
    for (const [prior, reply] of pairs) {
      if (type === 'dialogue-features') {
        const joint = formatQwenDialogue(prior, reply);
        if (!qwenPairWithinTokenBudget(embed.tokenizer, [prior, reply]) ||
            !qwenPairWithinTokenBudget(embed.tokenizer, [joint, reply])) { features.push(null); continue; }
        features.push(qwenDialogueFeatures(await embed([prior, reply, joint], { pooling: 'last_token', normalize: true })));
        continue;
      }
      // Do not silently truncate evidence or run an unbounded quadratic
      // attention workload on a user's laptop. Null means no Qwen judgment;
      // other eligible pairs and deterministic observations remain usable.
      if (!qwenPairWithinTokenBudget(embed.tokenizer, [prior, reply])) {
        similarities.push(null); features.push(null); continue;
      }
      const vectors = await embed([prior, reply], { pooling: 'last_token', normalize: true });
      if (type === 'contextual-features') {
        features.push(qwenDirectedPairFeatures(vectors)); continue;
      }
      const dimensions = vectors.dims;
      if (dimensions?.length !== 2 || dimensions[0] !== 2 ||
          !Number.isSafeInteger(dimensions[1]) || dimensions[1] < 1)
        throw new Error('invalid-embedding-shape');
      const values = vectors.data;
      let similarity = 0;
      for (let index = 0; index < dimensions[1]; index++)
        similarity += values[index] * values[dimensions[1] + index];
      if (!Number.isFinite(similarity)) throw new Error('invalid-local-similarity');
      similarities.push(Math.max(-1, Math.min(1, similarity)));
    }
    self.postMessage(['contextual-features', 'dialogue-features'].includes(type) ? { id, type: 'features', features } :
      { id, type: 'result', similarities });
  } catch (error) {
    // Do not leak text, model exceptions or stack traces into app logs.
    self.postMessage({ id, type: 'error', code: 'model-unavailable',
      ...(smoke ? { diagnostic: String(error?.message || 'unknown').slice(0, 500) } : {}) });
  }
}

self.addEventListener('message', ({ data }) => {
  queue = queue.then(() => processRequest(data || {})).catch(() => {});
});
