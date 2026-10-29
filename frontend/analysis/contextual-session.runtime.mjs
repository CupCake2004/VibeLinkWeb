import { evaluateContextualCandidates } from './contextual-evaluator.mjs';
import { localSemanticEvaluator } from './local-semantic-evaluator.mjs';
import { localQwenPilotRequested, qwenSemanticEvaluator } from './qwen-semantic-evaluator.mjs';

// Candidate annotations never leave this browser session. In particular, they
// are not written to Firestore and cannot feed the public eight-center scores.
let ownerUid = null;
let generation = 0;
const results = new Map();
const pending = new Map();

export function clearContextualOwner() {
  ownerUid = null;
  generation += 1;
  results.clear();
  pending.clear();
}

export function clearContextualRoom(uid, roomId) {
  if (uid !== ownerUid || !roomId) return;
  generation += 1;
  results.delete(roomId);
  pending.delete(roomId);
}

export async function publishContextualCandidates(input, evaluator =
  localQwenPilotRequested() ? qwenSemanticEvaluator : localSemanticEvaluator) {
  if (typeof input?.ownerUid !== 'string' || !input.ownerUid ||
      typeof input.roomId !== 'string' || !input.roomId)
    throw new TypeError('owned room required');
  if (ownerUid !== input.ownerUid) {
    clearContextualOwner();
    ownerUid = input.ownerUid;
  }
  const { roomId } = input;
  const requestGeneration = ++generation;
  pending.set(roomId, requestGeneration);
  results.delete(roomId);
  let result;
  try { result = await evaluateContextualCandidates(input, evaluator); }
  catch (error) {
    // A superseded/invalidated request must not clear a newer room result.
    if (ownerUid !== input.ownerUid || pending.get(roomId) !== requestGeneration) return null;
    pending.delete(roomId); throw error;
  }
  if (ownerUid !== input.ownerUid || pending.get(roomId) !== requestGeneration) return null;
  pending.delete(roomId);
  if (result.status !== 'candidate-only') return null;
  // The adapter has stripped raw text and provider explanations already.
  results.set(roomId, structuredClone(result));
  return structuredClone(result);
}

export function getOwnContextualCandidates(uid, roomId) {
  if (!uid || uid !== ownerUid || !roomId) return null;
  return results.has(roomId) ? structuredClone(results.get(roomId)) : null;
}
