// Frozen Qwen + supervised selective linear heads; rubric 3 masks the unsupported
// negative class for expression. Inference is not validation of a user score.
import { QWEN_ENCODER_VERSION, QWEN_FEATURE_VERSIONS, QWEN_PAIR_FEATURE_SIZE,
  validQwenPairFeatures } from './qwen-contextual-features.mjs';

export const CONTEXTUAL_HEAD_ALGORITHM = 'qwen-directed-linear-softmax-1';
export const TEXTUAL_CENTERS = Object.freeze(['clarity', 'continuity', 'listening', 'expression', 'repair', 'reflection']);
export const HEAD_LABELS = Object.freeze(['support', 'counter', 'abstain']);
export const CONTEXTUAL_RUBRICS = Object.freeze(['contextual-development-rubric-2', 'contextual-development-rubric-3']);
export function contextualLabels(center, rubricVersion) {
  return center === 'expression' && rubricVersion === 'contextual-development-rubric-3'
    ? ['support', 'abstain'] : [...HEAD_LABELS];
}
const only = (object, keys) => object && typeof object === 'object' && !Array.isArray(object) &&
  Object.keys(object).every(key => keys.includes(key));
const finiteWeight = number => Number.isFinite(number) && Math.abs(number) <= 100;

export function validateContextualLinearHead(model) {
  if (!only(model, ['schemaVersion', 'algorithmVersion', 'encoderVersion', 'featureVersion', 'featureSize',
    'rubricVersion', 'evidencePolicy', 'labels', 'heads', 'thresholds', 'training', 'validated', 'calibration']) ||
      model.schemaVersion !== 1 || model.algorithmVersion !== CONTEXTUAL_HEAD_ALGORITHM ||
      model.encoderVersion !== QWEN_ENCODER_VERSION || !QWEN_FEATURE_VERSIONS.includes(model.featureVersion) ||
      model.featureSize !== QWEN_PAIR_FEATURE_SIZE || !CONTEXTUAL_RUBRICS.includes(model.rubricVersion) ||
      model.evidencePolicy !== 'relational-pair-personal-reply-1' ||
      JSON.stringify(model.labels) !== JSON.stringify(HEAD_LABELS) || model.validated !== false ||
      !only(model.heads, TEXTUAL_CENTERS) || !Object.keys(model.heads).length ||
      !only(model.thresholds, ['minimumProbability', 'minimumMargin', 'temperature', 'calibrated', 'byCenter']) ||
      !Number.isFinite(model.thresholds.minimumProbability) || !Number.isFinite(model.thresholds.minimumMargin) ||
      !(model.thresholds.minimumProbability >= 0.5 && model.thresholds.minimumProbability < 1) ||
      !(model.thresholds.minimumMargin > 0 && model.thresholds.minimumMargin < 1) ||
      ![false, true].includes(model.thresholds.calibrated) ||
      (model.thresholds.temperature !== undefined && (!Number.isFinite(model.thresholds.temperature) ||
        model.thresholds.temperature < 0.05 || model.thresholds.temperature > 10)) ||
      !only(model.training, ['split', 'datasetDigest', 'examples', 'hyperparameters', 'labelProvenance']) || model.training.split !== 'development' ||
      (model.training.labelProvenance !== undefined &&
        !['owner-approved-ai-assisted', 'ai-authored-weak-supervision'].includes(model.training.labelProvenance)) ||
      !/^[a-f0-9]{64}$/u.test(model.training.datasetDigest || '') ||
      !Number.isSafeInteger(model.training.examples) || model.training.examples < 1)
    throw new TypeError('invalid-contextual-head');
  const calibration = model.calibration;
  if (model.thresholds.calibrated) {
    if (!only(calibration, ['schemaVersion', 'algorithmVersion', 'split', 'sourceModelVersion',
      'datasetDigest', 'casesDigest', 'examples', 'independentValidation', 'validatesProductScores']) ||
        calibration.schemaVersion !== 1 || !['temperature-selective-development-1',
          'temperature-selective-per-center-development-2'].includes(calibration.algorithmVersion) ||
        calibration.split !== 'development-calibration' ||
        !/^qwen-contextual-[a-f0-9]{64}$/u.test(calibration.sourceModelVersion || '') ||
        !/^[a-f0-9]{64}$/u.test(calibration.datasetDigest || '') ||
        !/^[a-f0-9]{64}$/u.test(calibration.casesDigest || '') ||
        calibration.datasetDigest === model.training.datasetDigest ||
        !Number.isSafeInteger(calibration.examples) || calibration.examples < 1 ||
        calibration.independentValidation !== false || calibration.validatesProductScores !== false ||
        model.thresholds.temperature === undefined) throw new TypeError('invalid-contextual-calibration');
    if (calibration.algorithmVersion === 'temperature-selective-per-center-development-2') {
      if (!only(model.thresholds.byCenter,Object.keys(model.heads)) ||
          JSON.stringify(Object.keys(model.thresholds.byCenter).sort()) !== JSON.stringify(Object.keys(model.heads).sort()) ||
          Object.values(model.thresholds.byCenter).some(value => !only(value,['minimumProbability','minimumMargin','temperature']) ||
            !Number.isFinite(value.minimumProbability) || value.minimumProbability < .5 || value.minimumProbability >= 1 ||
            !Number.isFinite(value.minimumMargin) || value.minimumMargin <= 0 || value.minimumMargin >= 1 ||
            !Number.isFinite(value.temperature) || value.temperature < .05 || value.temperature > 10))
        throw new TypeError('invalid-center-calibration');
    } else if (model.thresholds.byCenter !== undefined) throw new TypeError('unmarked-center-calibration');
  } else if (calibration !== undefined || (model.thresholds.temperature !== undefined && model.thresholds.temperature !== 1))
    throw new TypeError('unmarked-contextual-calibration');
  if (!model.thresholds.calibrated && model.thresholds.byCenter !== undefined) throw new TypeError('unmarked-center-calibration');
  const hyper = model.training.hyperparameters;
  if (hyper !== undefined && (!only(hyper, ['epochs', 'learningRate', 'regularization', 'featureTransform']) ||
      !Number.isInteger(hyper.epochs) || hyper.epochs < 1 || hyper.epochs > 500 ||
      !Number.isFinite(hyper.learningRate) || !(hyper.learningRate > 0 && hyper.learningRate <= 10) ||
      !Number.isFinite(hyper.regularization) || !(hyper.regularization > 0 && hyper.regularization <= 1) ||
      (hyper.featureTransform !== undefined && !['none', 'center-unit-1'].includes(hyper.featureTransform))))
    throw new TypeError('invalid-contextual-head-training-settings');
  for (const [center, head] of Object.entries(model.heads)) {
    const expected = contextualLabels(center, model.rubricVersion);
    if (!only(head, ['weights', 'bias', 'featureMean', 'activeLabels']) || !Array.isArray(head.weights) || head.weights.length !== 3 ||
        !Array.isArray(head.bias) || head.bias.length !== 3 || !head.bias.every(finiteWeight) ||
        head.weights.some(row => !Array.isArray(row) || row.length !== QWEN_PAIR_FEATURE_SIZE || !row.every(finiteWeight)) ||
        (hyper?.featureTransform === 'center-unit-1' ? !Array.isArray(head.featureMean) ||
          head.featureMean.length !== QWEN_PAIR_FEATURE_SIZE ||
          head.featureMean.some(value => !Number.isFinite(value) || Math.abs(value) > 1) : head.featureMean !== undefined) ||
        (model.rubricVersion === 'contextual-development-rubric-3' ? JSON.stringify(head.activeLabels) !== JSON.stringify(expected) :
          head.activeLabels !== undefined))
      throw new TypeError('invalid-contextual-head-weights');
  }
}

export function headLogits(head, features) {
  const input = transformContextualFeatures(features, head.featureMean);
  return head.weights.map((weights, label) => {
    if (head.activeLabels && !head.activeLabels.includes(HEAD_LABELS[label])) return -Infinity;
    let value = head.bias[label];
    for (let i = 0; i < input.length; i++) value += weights[i] * input[i];
    return value;
  });
}

// The mean is learned from this head's fitting rows only, never a probe/holdout.
// Frozen embeddings share a large common component; center before L2 training
// so small directional differences are not suppressed by that common component.
export function transformContextualFeatures(features, mean) {
  if (mean === undefined) return features;
  const output = Float64Array.from(features, (value, index) => value - mean[index]);
  let squared = 0;
  for (const value of output) squared += value * value;
  const norm = Math.sqrt(squared);
  if (norm > 1e-12) for (let index = 0; index < output.length; index++) output[index] /= norm;
  else output.fill(0);
  return output;
}

export function headProbabilities(head, features, temperature = 1) {
  if (!Number.isFinite(temperature) || temperature <= 0) throw new TypeError('invalid-contextual-temperature');
  const logits = headLogits(head, features).map(value => value / temperature);
  const maximum = Math.max(...logits), exp = logits.map(value => Math.exp(value - maximum));
  const total = exp.reduce((sum, value) => sum + value, 0);
  return exp.map(value => value / total);
}

export function createContextualLinearDecisionPredictor(model) {
  // A caller cannot mutate weights/thresholds after validation and retain the
  // same version. Keep the snapshot private; return only discrete candidates.
  const snapshot = structuredClone(model); validateContextualLinearHead(snapshot);
  return (features, center, language) => {
    if (!['ro', 'en'].includes(language) || !TEXTUAL_CENTERS.includes(center) || !snapshot.heads[center])
      return { label: 'abstain', reason: 'untrained' };
    if (features === null) return { label: 'abstain', reason: 'token-budget' };
    if (!validQwenPairFeatures(features)) throw new TypeError('invalid-contextual-head-features');
    const limits = snapshot.thresholds.byCenter?.[center] ?? snapshot.thresholds;
    const probabilities = headProbabilities(snapshot.heads[center], features, limits.temperature ?? 1);
    const order = [0, 1, 2].sort((a, b) => probabilities[b] - probabilities[a]);
    const top = order[0], margin = probabilities[top] - probabilities[order[1]];
    if (probabilities[top] < limits.minimumProbability ||
        margin < limits.minimumMargin) return { label: 'abstain', reason: 'uncertain' };
    return { label: HEAD_LABELS[top], reason: top === 2 ? 'modeled-abstention' : 'decision' };
  };
}

export function createContextualLinearPredictor(model) {
  const decide = createContextualLinearDecisionPredictor(model);
  return (features, center, language) => decide(features, center, language).label;
}

export async function contextualHeadVersion(model) {
  validateContextualLinearHead(model);
  const canonical = value => Array.isArray(value) ? `[${value.map(canonical).join(',')}]` :
    value && typeof value === 'object' ? `{${Object.keys(value).sort().map(key =>
      `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}` : JSON.stringify(value);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(model)));
  return 'qwen-contextual-' + Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
}
