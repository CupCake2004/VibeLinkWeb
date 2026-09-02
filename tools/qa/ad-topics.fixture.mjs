// Synthetic accounts for the local UI harness only; never served by Firebase Hosting.
export const auth = { currentUser: { uid: "ui-account-a", isAnonymous: false } };
export const db = {};
const accounts = new Map([
  ["ui-account-a", { personalizationEnabled: true }],
  ["ui-account-b", { personalizationEnabled: false }],
]);
const authListeners = new Set(), listeners = new Set();
let writes = 0, reads = 0;
const status = () => {
  const output = document.getElementById("qa-calls");
  if (output) output.textContent = `Reads: ${reads}; writes: ${writes}; active listeners: ${listeners.size}`;
};
const snapshot = uid => ({ data: () => accounts.get(uid), exists: () => accounts.has(uid), metadata: { fromCache: false } });
export const doc = (db, collection, uid) => ({ collection, uid });
export const serverTimestamp = () => "ui-server-time";
export function onAuthStateChanged(auth, next) {
  authListeners.add(next); queueMicrotask(() => { if (authListeners.has(next)) next(auth.currentUser); });
  return () => authListeners.delete(next);
}
export function onSnapshot(ref, options, next, error) {
  const entry = { ref, next, error }; listeners.add(entry); reads++; status();
  queueMicrotask(() => { if (listeners.has(entry)) next(snapshot(ref.uid)); });
  return () => { listeners.delete(entry); status(); };
}
export async function runTransaction(db, callback) {
  const result = await callback({ get: async ref => snapshot(ref.uid),
    set(ref, value) { accounts.set(ref.uid, value); writes++; },
    update(ref, value) { accounts.set(ref.uid, { ...accounts.get(ref.uid), ...value }); writes++; },
  });
  queueMicrotask(() => { listeners.forEach(({ ref, next }) => next(snapshot(ref.uid))); status(); });
  return result;
}
export function switchAccount(kind) {
  auth.currentUser = kind === "none" ? null : { uid: kind === "guest" ? "ui-guest" : `ui-account-${kind}`, isAnonymous: kind === "guest" };
  authListeners.forEach(next => next(auth.currentUser)); status();
}
export function toggleRemoteChoice() {
  if (!auth.currentUser || auth.currentUser.isAnonymous) return;
  const uid = auth.currentUser.uid;
  accounts.set(uid, { personalizationEnabled: !accounts.get(uid)?.personalizationEnabled });
  listeners.forEach(({ ref, next }) => next(snapshot(ref.uid)));
}
export function failRead() {
  for (const entry of [...listeners]) {
    listeners.delete(entry); entry.error({ code: "unavailable" });
  }
  status();
}
