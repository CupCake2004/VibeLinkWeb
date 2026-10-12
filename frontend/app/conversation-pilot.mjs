// A local URL opt-in selects the pilot UI only. It grants no backend access:
// every V2 callable still requires an expiring server-owned UID grant and App Check.
export function localConversationPilotRequested(locationLike = globalThis.location) {
  if (!locationLike || !['localhost', '127.0.0.1'].includes(locationLike.hostname)) return false;
  return new URLSearchParams(locationLike.search || '').get('conversationV2Pilot') === '1';
}
