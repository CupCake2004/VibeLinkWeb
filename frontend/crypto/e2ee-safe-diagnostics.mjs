// Pilot diagnostics must never copy arbitrary SDK/Firebase exception text into
// the page: exception messages may contain user content or key-related data.
const FIREBASE_CODES = new Set([
  'functions/aborted', 'functions/already-exists', 'functions/deadline-exceeded',
  'functions/failed-precondition', 'functions/internal', 'functions/invalid-argument',
  'functions/not-found', 'functions/permission-denied', 'functions/resource-exhausted',
  'functions/unauthenticated', 'functions/unavailable', 'functions/unknown',
]);
const LOCAL_ERRORS = new Set([
  'INVALID_PREKEY_BUNDLE', 'e2ee-account-already-open',
  'e2ee-envelope-not-accepted', 'e2ee-key-sync-failed',
  'e2ee-prekey-rotation-failed',
  'e2ee-peer-identity-changed', 'e2ee-peer-identity-rollback',
  'e2ee-peer-verification-required', 'e2ee-safety-number-mismatch',
  'e2ee-decryption-failed',
  'e2ee-room-not-bound', 'e2ee-trust-direction-unavailable',
  'e2ee-web-locks-unavailable', 'encrypted-local-storage-unavailable',
  'invalid-e2ee-account', 'invalid-e2ee-room', 'local-message-id-reused',
]);
const SERVER_REASONS = new Set([
  'invalid-e2ee-content-hint', 'invalid-e2ee-envelope',
  'invalid-e2ee-ciphertext', 'invalid-e2ee-direction',
  'invalid-e2ee-device', 'invalid-e2ee-message-id',
  'e2ee-device-unavailable', 'e2ee-message-id-reused',
  'message-rate-limit', 'room-not-e2ee', 'session-ended',
  'session-not-current', 'stale-e2ee-device',
  'unsupported-e2ee-envelope',
]);
const SEND_FIELDS = [
  'e2eePilotSendFailure', 'e2eePilotSendFailureCode',
  'e2eePilotRelayFailureCode', 'e2eePilotSendReason',
  // Remove the previous pilot build's free-form diagnostics after a refresh.
  'e2eePilotSendOrigin', 'e2eePilotSendOriginCode', 'e2eePilotSendChain',
];

export const safePilotCode = value => FIREBASE_CODES.has(value) ||
  value === 'e2ee-identity-change-requires-recovery' ? value : 'unknown';
export const safePilotMessage = value => LOCAL_ERRORS.has(value) ? value : 'unknown';
export const safePilotReason = value => SERVER_REASONS.has(value) ? value : 'unknown';

export function clearPilotSendDiagnostics(dataset) {
  for (const field of SEND_FIELDS) delete dataset[field];
}

export function recordPilotSendFailure(dataset, error, relayCode) {
  clearPilotSendDiagnostics(dataset);
  dataset.e2eePilotSendFailure = safePilotMessage(error?.message);
  dataset.e2eePilotSendFailureCode = safePilotCode(error?.code);
  dataset.e2eePilotRelayFailureCode = safePilotCode(relayCode);
  dataset.e2eePilotSendReason = safePilotReason(error?.details?.reason);
}
