// Content-derived vectors are sensitive, like the source text. Keep them on
// device/in memory; never put them in Analytics, Firebase, logs or telemetry.
export const QWEN_ENCODER_VERSION = 'qwen3-embedding-0.6b-c25a394d-tf4.3.1-q8-512-v1';
export const QWEN_PAIR_FEATURE_VERSION = 'qwen-directed-pair-4096-1';
export const QWEN_DIALOGUE_FEATURE_VERSION = 'qwen-directed-dialogue-4096-1';
export const QWEN_FEATURE_VERSIONS = Object.freeze([QWEN_PAIR_FEATURE_VERSION, QWEN_DIALOGUE_FEATURE_VERSION]);
export const QWEN_EMBEDDING_SIZE = 1024;
export const QWEN_PAIR_FEATURE_SIZE = 4 * QWEN_EMBEDDING_SIZE;

export function qwenDirectedPairFeatures(tensor) {
  const width = QWEN_EMBEDDING_SIZE, values = tensor?.data;
  if (tensor?.dims?.length !== 2 || tensor.dims[0] !== 2 || tensor.dims[1] !== width ||
      (!Array.isArray(values) && !ArrayBuffer.isView(values)) || values.length !== 2 * width)
    throw new TypeError('invalid-qwen-pair-tensor');
  let leftNorm = 0, rightNorm = 0;
  for (let i = 0; i < width; i++) {
    if (!Number.isFinite(values[i]) || !Number.isFinite(values[width + i]))
      throw new TypeError('invalid-qwen-pair-tensor');
    leftNorm += values[i] ** 2; rightNorm += values[width + i] ** 2;
  }
  if (!(leftNorm > 0) || !(rightNorm > 0) || !Number.isFinite(leftNorm + rightNorm))
    throw new TypeError('invalid-qwen-pair-tensor');
  leftNorm = Math.sqrt(leftNorm); rightNorm = Math.sqrt(rightNorm);
  const result = new Float32Array(QWEN_PAIR_FEATURE_SIZE);
  let norm = 0;
  for (let i = 0; i < width; i++) {
    const a = values[i] / leftNorm, b = values[width + i] / rightNorm;
    // Preserve direction. A scalar cosine or [abs(a-b), a*b] alone cannot
    // distinguish A->B from B->A for listening/clarification opportunities.
    const components = [a, b, Math.abs(a - b), a * b];
    for (let block = 0; block < 4; block++) {
      result[block * width + i] = components[block]; norm += components[block] ** 2;
    }
  }
  norm = Math.sqrt(norm);
  for (let i = 0; i < result.length; i++) result[i] /= norm;
  return result;
}

export function validQwenPairFeatures(value) {
  if ((!Array.isArray(value) && !(value instanceof Float32Array)) || value.length !== QWEN_PAIR_FEATURE_SIZE)
    return false;
  let norm = 0;
  for (const number of value) {
    if (!Number.isFinite(number) || Math.abs(number) > 1.001) return false;
    norm += number * number;
  }
  return Math.abs(norm - 1) < 0.001;
}

export function formatQwenDialogue(prior, reply) {
  return 'Instruct: Represent how a conversational reply relates to its preceding context, preserving attribution, negation, clarification and reconsideration.\nQuery: Context A:\n' +
    prior + '\nReply B:\n' + reply;
}

// New profile only; legacy pair vectors/weights keep their exact old contract.
// [joint(A,B), B, abs(A-B), A*B] exposes cross-message interactions and keeps
// personal reply content, topical distance and overlap in separate blocks.
export function qwenDialogueFeatures(tensor) {
  const width = QWEN_EMBEDDING_SIZE, values = tensor?.data;
  if (tensor?.dims?.length !== 2 || tensor.dims[0] !== 3 || tensor.dims[1] !== width ||
    (!Array.isArray(values) && !ArrayBuffer.isView(values)) || values.length !== 3 * width)
    throw new TypeError('invalid-qwen-dialogue-tensor');
  const vectors = [0, 1, 2].map(row => {
    const vector = Float64Array.from(values.slice(row * width, (row + 1) * width));
    if (vector.some(value => !Number.isFinite(value))) throw new TypeError('invalid-qwen-dialogue-tensor');
    const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    if (!(norm > 0) || !Number.isFinite(norm)) throw new TypeError('invalid-qwen-dialogue-tensor');
    return vector.map(value => value / norm);
  });
  const result = new Float32Array(QWEN_PAIR_FEATURE_SIZE);
  for (let i = 0; i < width; i++) {
    result[i] = vectors[2][i]; result[width + i] = vectors[1][i];
    result[2 * width + i] = Math.abs(vectors[0][i] - vectors[1][i]);
    result[3 * width + i] = vectors[0][i] * vectors[1][i];
  }
  const norm = Math.sqrt(result.reduce((sum, value) => sum + value * value, 0));
  for (let i = 0; i < result.length; i++) result[i] /= norm;
  return result;
}
