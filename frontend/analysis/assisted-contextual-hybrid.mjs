import { qwenSemanticEvaluator, createQwenContextualHeadEvaluator } from './qwen-semantic-evaluator.mjs';

// A selective trained head adds decisions; abstention does not erase existing
// deterministic observations. This is still one versioned candidate, not scores.
export async function createAssistedContextualHybrid(model, { preserveModeledAbstention = false } = {}) {
  if (typeof preserveModeledAbstention !== 'boolean') throw new TypeError('invalid-hybrid-policy');
  const trained = await createQwenContextualHeadEvaluator(model);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(
    JSON.stringify([preserveModeledAbstention ? 'assisted-selective-hybrid-2' : 'assisted-selective-hybrid-1',
      trained.version, qwenSemanticEvaluator.version])));
  const version = 'qwen-assisted-hybrid-' + Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
  return Object.freeze({ version, async evaluateBatch(input) {
    if (preserveModeledAbstention) {
      const { predictions, decisions } = await trained.evaluateDetailedBatch(input);
      const byKey = new Map(decisions.map(item => [candidateKey(item),item.reason]));
      const fallback = predictions.filter(item => item.label === 'abstain' &&
        !['modeled-abstention','missing-evidence'].includes(byKey.get(candidateKey(item))));
      if (!fallback.length) return predictions;
      const opportunities = new Set(fallback.map(item => item.opportunityId)), centers = new Set(fallback.map(item => item.dimensionId));
      const base = await qwenSemanticEvaluator.evaluateBatch({ ...input,
        opportunities: input.opportunities.filter(item => opportunities.has(item.id)),
        centerIds: input.centerIds.filter(id => centers.has(id)) });
      const baseByKey = new Map(base.map(item=>[candidateKey(item),item]));
      const needed = new Set(fallback.map(candidateKey));
      return predictions.map(item=>{
        if (!needed.has(candidateKey(item))) return item;
        const replacement=baseByKey.get(candidateKey(item));
        if (!replacement) throw new TypeError('hybrid-fallback-mismatch');
        return structuredClone(replacement);
      });
    }
    const learned = await trained.evaluateBatch(input);
    const baseline = await qwenSemanticEvaluator.evaluateBatch(input);
    return combineSelectiveCandidates(baseline, learned);
  } });
}

const candidateKey = item => JSON.stringify([item.opportunityId,item.dimensionId,item.actorUid]);

export function combineSelectiveCandidates(baseline, learned) {
  const key = item => JSON.stringify([item.opportunityId, item.dimensionId, item.actorUid]);
  if (!Array.isArray(baseline) || !Array.isArray(learned) || baseline.length !== learned.length)
    throw new TypeError('hybrid-candidate-shape');
  const byKey = new Map(learned.map(item => [key(item), item]));
  if (byKey.size !== learned.length || new Set(baseline.map(key)).size !== baseline.length)
    throw new TypeError('hybrid-candidate-duplicates');
  return baseline.map(item => {
    const next = byKey.get(key(item));
    if (!next || !['support', 'counter', 'abstain'].includes(next.label) ||
        !['support', 'counter', 'abstain'].includes(item.label)) throw new TypeError('hybrid-candidate-mismatch');
    return structuredClone(next.label === 'abstain' ? item : next);
  });
}
