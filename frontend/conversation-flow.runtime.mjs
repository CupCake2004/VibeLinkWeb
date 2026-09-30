// Internal readiness only. Never publish answers, messages or inferred traits.
let discovery = null;
export function publishDiscoveryReadiness(uid, enabledCount) {
  discovery = uid && Number.isInteger(enabledCount) && enabledCount >= 0 && enabledCount <= 6
    ? { uid, enabledCount } : null;
  globalThis.document?.dispatchEvent(new CustomEvent('vibelink:discovery-ready'));
}
export function getDiscoveryReadiness(uid) {
  if (!uid || !discovery || discovery.uid !== uid) return null;
  return { enabledCount: discovery.enabledCount };
}
export function notifyConversationChanged(uid) {
  if (uid) globalThis.document?.dispatchEvent(new CustomEvent('vibelink:conversation-changed', { detail: { uid } }));
}
