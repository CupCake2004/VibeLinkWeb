// The local URL only opts into a development preflight. It never grants
// server access or changes the encryption mode of a conversation by itself.
export function localE2eePilotRequested(locationLike = globalThis.location) {
  if (!locationLike || !['localhost', '127.0.0.1'].includes(locationLike.hostname)) return false;
  const query = new URLSearchParams(locationLike.search || '');
  return query.get('conversationV2Pilot') === '1' && query.get('e2eePilot') === '1';
}

// Select the main chat/Analytics composition without changing any server grant.
// Historical experiment routes keep their own writers and presentations.
export function mainEncryptedAnalysisRequested(locationLike = globalThis.location) {
  if (!localE2eePilotRequested(locationLike)) return false;
  const query = new URLSearchParams(locationLike.search || '');
  return !['semanticHead','directPilot','directEmulator','directReplayDetails','onlineAnalysisQa','structuralQa',
    'structuralOnlineQa','reciprocityOnlineQa','verifiedObservationsOnlineQa','deviceObservationsOnlineQa','structuralChat']
    .some(key => query.has(key));
}
