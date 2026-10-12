// Bundled into a same-origin worker. Raw conversation text is processed only
// here and never sent to an inference API or returned to the main thread.
import { env, pipeline } from '@huggingface/transformers';

const MODEL_ID = 'qwen3-embedding-0.6b-c25a394d';
const MAX_PAIRS = 16;
const MAX_TEXT_LENGTH = 4000;

env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = new URL('../../models/', import.meta.url).href;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = new URL('./', import.meta.url).href;
env.backends.onnx.wasm.numThreads = 1;

let extractorPromise = null;
let queue = Promise.resolve();

function extractor() {
  extractorPromise ||= pipeline('feature-extraction', MODEL_ID, {
    dtype: 'q8',
    device: 'wasm',
    local_files_only: true,
  });
  return extractorPromise;
}

function validPairs(pairs) {
  return Array.isArray(pairs) && pairs.length > 0 && pairs.length <= MAX_PAIRS &&
    pairs.every(pair => Array.isArray(pair) && pair.length === 2 &&
      pair.every(text => typeof text === 'string' && text.length > 0 && text.length <= MAX_TEXT_LENGTH));
}

async function processRequest({ id, pairs }) {
  if (!Number.isSafeInteger(id) || !validPairs(pairs)) {
    self.postMessage({ id, type: 'error', code: 'invalid-input' });
    return;
  }
  try {
    const embed = await extractor();
    const similarities = [];
    for (const [prior, reply] of pairs) {
      const vectors = await embed([prior, reply], { pooling: 'last_token', normalize: true });
      const dimensions = vectors.dims;
      if (dimensions?.length !== 2 || dimensions[0] !== 2 ||
          !Number.isSafeInteger(dimensions[1]) || dimensions[1] < 1)
        throw new Error('invalid-embedding-shape');
      const values = vectors.data;
      let similarity = 0;
      for (let index = 0; index < dimensions[1]; index++)
        similarity += values[index] * values[dimensions[1] + index];
      similarities.push(Math.max(-1, Math.min(1, similarity)));
    }
    self.postMessage({ id, type: 'result', similarities });
  } catch (_) {
    // Do not leak text, model exceptions or stack traces into app logs.
    self.postMessage({ id, type: 'error', code: 'model-unavailable' });
  }
}

self.addEventListener('message', ({ data }) => {
  queue = queue.then(() => processRequest(data || {})).catch(() => {});
});
