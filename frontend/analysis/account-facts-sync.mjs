// Account copy of the per-conversation analysis summaries, so Analytics is the same on every
// device. Only the factual summary already kept on the device (counts, medians, AI counts,
// observation codes) is stored, never a transcript or message text. Owner-only by the
// `users/{uid}/**` rule; removed with the account by the recursive account deletion.
import { db } from '../login/firebase-config.js';
import { doc, getDocFromServer, setDoc } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

export const ACCOUNT_FACTS_VERSION = 1;
const uidPattern = /^[A-Za-z0-9_-]{1,128}$/u, idPattern = /^[A-Za-z0-9_-]{8,128}$/u;
const MAX_BYTES = 200_000;
const ref = (uid, roomId) => doc(db, 'users', uid, 'analysisFacts', roomId);

// Summaries hold numbers and short identifiers only. Any long string is treated as text and refused.
function hasText(value, depth = 0) {
  if (depth > 12) return true;
  if (typeof value === 'string') return value.length > 120;
  if (Array.isArray(value)) return value.some(v => hasText(v, depth + 1));
  if (value && typeof value === 'object') return Object.values(value).some(v => hasText(v, depth + 1));
  return false;
}
export function validFacts(facts, roomId) {
  return facts?.schemaVersion === 1 && facts.roomId === roomId && ['factual-only', 'unavailable'].includes(facts.status) &&
    !hasText(facts);
}
// Merge rule: a summary with AI counts is never replaced by one without them.
export function preferFacts(a, b) {
  if (!a) return b ?? null;
  if (!b) return a;
  if (b.productSemanticV2 && !a.productSemanticV2) return b;
  return a;
}

export async function uploadAccountFacts(uid, facts) {
  if (!uidPattern.test(uid ?? '') || !idPattern.test(facts?.roomId ?? '') || !validFacts(facts, facts.roomId)) return false;
  const json = JSON.stringify(facts);
  if (json.length > MAX_BYTES) return false;
  const current = await readAccountFacts(uid, facts.roomId).catch(() => null);
  if (current && preferFacts(current, facts) === current && JSON.stringify(current) === json) return true;
  if (current && preferFacts(current, facts) === current && current.productSemanticV2 && !facts.productSemanticV2) return true;
  await setDoc(ref(uid, facts.roomId), { schemaVersion: ACCOUNT_FACTS_VERSION, roomId: facts.roomId, facts: json, updatedAtMs: Date.now() });
  return true;
}

export async function readAccountFacts(uid, roomId) {
  if (!uidPattern.test(uid ?? '') || !idPattern.test(roomId ?? '')) return null;
  const snap = await getDocFromServer(ref(uid, roomId));
  const data = snap.exists() ? snap.data() : null;
  if (data?.schemaVersion !== ACCOUNT_FACTS_VERSION || data.roomId !== roomId || typeof data.facts !== 'string') return null;
  try { const facts = JSON.parse(data.facts); return validFacts(facts, roomId) ? facts : null; } catch { return null; }
}
