import { createAssistedContextualHybrid } from './assisted-contextual-hybrid.mjs';
import { contextualHeadVersion } from './contextual-linear-head.mjs';

export const ASSISTED_HEAD_VERSION = 'qwen-contextual-8fc56bec7fc8828d590a89c3d67501573f3d777230d72cbb2e4badb98220e016';
export const ASSISTED_HYBRID_VERSION = 'qwen-assisted-hybrid-e7cd105e0bb4ada79ee07c1498df629b3c913c63b01aad0ff1df3f0291d7979e';
export function assistedContextualPilotRequested(locationLike = globalThis.location) {
  if (!locationLike || !['localhost', '127.0.0.1'].includes(locationLike.hostname)) return false;
  const flags = new URLSearchParams(locationLike.search || '');
  return flags.get('conversationV2Pilot') === '1' && flags.get('e2eePilot') === '1' &&
    flags.get('semanticHead') === 'assisted-v1';
}
let loading = null;
async function load() {
  if (!assistedContextualPilotRequested()) throw new Error('assisted-pilot-not-requested');
  if (!loading) loading = (async () => {
    // Loopback root used by the local pilot. No arbitrary URL or remote model.
    const response = await fetch('/frontend/analysis/models/assisted-contextual-v1.json', { credentials: 'omit' });
    if (!response.ok) throw new Error('assisted-candidate-unavailable');
    const text = await response.text();
    if (text.length > 2 * 1024 * 1024) throw new Error('assisted-candidate-too-large');
    const artifact = JSON.parse(text);
    if (artifact.kind !== 'contextual-candidate-training-run' || artifact.validatesProductScores !== false ||
      artifact.modelVersion !== ASSISTED_HEAD_VERSION ||
      artifact.model?.training.labelProvenance !== 'ai-authored-weak-supervision' ||
      await contextualHeadVersion(artifact.model) !== ASSISTED_HEAD_VERSION) throw new Error('assisted-candidate-mismatch');
    const evaluator = await createAssistedContextualHybrid(artifact.model);
    if (evaluator.version !== ASSISTED_HYBRID_VERSION) throw new Error('assisted-hybrid-mismatch');
    return evaluator;
  })().catch(error => { loading = null; throw error; });
  return loading;
}
// Explicit experimental opt-in only. Failure is unavailable, never a silent
// fallback to another version. It grants no backend access or score approval.
export const assistedContextualPilotEvaluator = Object.freeze({ version: ASSISTED_HYBRID_VERSION,
  async evaluateBatch(input) { return (await load()).evaluateBatch(input); } });
