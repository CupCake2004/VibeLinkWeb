// Explicit composition avoids Transformers.js 4's optional-file discovery,
// which skips tokenizers for uncached same-origin HTTP models in local-only mode.
// Keep this adapter independent of the runtime so its loading contract is tested.
export const MAX_QWEN_INPUT_TOKENS = 512;

export function configureLocalQwenRuntime(env, workerUrl) {
  env.allowLocalModels = true;
  env.allowRemoteModels = false;
  // v4's discovery classifies absolute HTTP URLs as remote even on the same
  // origin; an origin-relative path is required for uncached local models.
  env.localModelPath = new URL('../../models/', workerUrl).pathname;
  env.useBrowserCache = true;
  env.backends.onnx.wasm.wasmPaths = new URL('./', workerUrl).href;
  env.backends.onnx.wasm.numThreads = 1;
}

export function qwenPairWithinTokenBudget(tokenizer, texts) {
  const inputs = tokenizer(texts, { padding: true, truncation: false });
  const dims = inputs?.input_ids?.dims;
  if (!Array.isArray(dims) || dims.length !== 2 || dims[0] !== 2 ||
      !Number.isSafeInteger(dims[1]) || dims[1] < 1)
    throw new Error('invalid-local-token-shape');
  return dims[1] <= MAX_QWEN_INPUT_TOKENS;
}

export async function loadLocalQwenExtractor({ AutoTokenizer, AutoModel, FeatureExtractionPipeline }, modelId) {
  const tokenizer = await AutoTokenizer.from_pretrained(modelId, { local_files_only: true });
  if (typeof tokenizer !== 'function') throw new Error('invalid-local-tokenizer');
  const model = await AutoModel.from_pretrained(modelId, {
    dtype: 'q8', device: 'wasm', local_files_only: true,
  });
  try {
    if (typeof model !== 'function') throw new Error('invalid-local-model');
    const extractor = new FeatureExtractionPipeline({ task: 'feature-extraction', tokenizer, model });
    if (typeof extractor !== 'function') throw new Error('invalid-local-extractor');
    return extractor;
  } catch (error) {
    await model?.dispose?.();
    throw error;
  }
}
