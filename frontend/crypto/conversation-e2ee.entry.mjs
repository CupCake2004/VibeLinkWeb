// Browser-only OpenE2EE bootstrap for VibeLink's local V2 pilot. This creates
// device-local protocol state; it does not turn plaintext V2 messages into E2EE.
import { createSignalProtocolClient } from '@open-e2ee/signal-protocol-sdk/client/compose';
import { webSqliteStore } from '@open-e2ee/signal-protocol-sdk/local/store/web-sqlite';
import { compositeIdentitiesEqual, createCompositeIdentityV1,
  evaluateContactIdentityCandidate } from '@open-e2ee/signal-protocol-sdk/keys';
import { generateCompositeSafetyNumber } from '@open-e2ee/signal-protocol-sdk/safety';
import { openLocalConversationStore } from './local-conversation-store.mjs';
import { createPeerIdentityVerifier } from './e2ee-peer-identity.mjs';
import { createProtocolRetention } from './e2ee-protocol-retention.mjs';

const MAX_UID_LENGTH = 128;
const sdkWorkerUrl = new URL('./sqlite-worker.mjs', import.meta.url);
const sdkWasmUrl = new URL('./sqlite3.wasm', import.meta.url);

function requireUid(uid) {
  if (typeof uid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/u.test(uid) || uid.length > MAX_UID_LENGTH)
    throw new TypeError('invalid-e2ee-account');
  return uid;
}

async function accountDatabaseName(uid, generation = 1) {
  if (!Number.isSafeInteger(generation) || generation < 1 || generation > 1_000_001)
    throw new TypeError('invalid-e2ee-generation');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(uid));
  const suffix = Array.from(new Uint8Array(hash)).slice(0, 16)
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
  // Generation one must retain its existing OPFS filename. New generations
  // cannot import a lost device's private key or accidentally reuse its state.
  return `vibelink-e2ee-${suffix}${generation === 1 ? '' : `-g${generation}`}.db`;
}

async function exclusiveAccountLock(uid) {
  if (!navigator.locks?.request) throw new Error('e2ee-web-locks-unavailable');
  let signalAcquired, signalFailure, release;
  const acquired = new Promise((resolve, reject) => { signalAcquired = resolve; signalFailure = reject; });
  const held = new Promise(resolve => { release = resolve; });
  const completed = navigator.locks.request(`vibelink-e2ee:${uid}`,
    { mode: 'exclusive', ifAvailable: true }, lock => {
      if (!lock) { signalAcquired(false); return; }
      signalAcquired(true);
      return held;
    }).catch(error => { signalFailure(error); throw error; });
  if (!await acquired) {
    await completed;
    throw new Error('e2ee-account-already-open');
  }
  return async () => { release(); await completed; };
}

// `relay` must be an authenticated, room-authorized transport implementing the
// SDK contract. Until it exists, only local key/store readiness can be tested;
// callers MUST NOT fall back to plaintext sending in an E2EE-requested room.
export async function openLocalE2eeClient({ uid, relay = null, generation = 1,
  identityCandidate = false } = {}) {
  requireUid(uid);
  if (identityCandidate && relay) throw new TypeError('candidate-must-be-offline');
  // esbuild's minified SDK graph can otherwise leave this lazy enum uninitialized
  // until the first outbound handshake, where the SDK fails with an opaque
  // INVALID_PREKEY_BUNDLE error before any encrypted envelope reaches the relay.
  const { TrustDirection } = await import('@open-e2ee/signal-protocol-sdk/types');
  if (TrustDirection?.SENDING !== 'sending' || TrustDirection.RECEIVING !== 'receiving')
    throw new Error('e2ee-trust-direction-unavailable');
  const unlock = await exclusiveAccountLock(uid);
  let storage, contentStore, client;
  try {
    let syncErrorCode = null, syncErrorName = null;
    storage = await webSqliteStore({ name: await accountDatabaseName(uid, generation),
      workerUrl: sdkWorkerUrl, wasmUrl: sdkWasmUrl });
    client = await createSignalProtocolClient({
      identity: { userId: uid, deviceId: 1 }, adapters: { storage, ...(relay ? { relay } : {}) },
      protocol: { postQuantum: 'required', braid: 'required' },
      // The pilot relay does not accept encrypted delivery receipts yet.
      deliveryReceipts: 'off',
      logger: { warn(message, details) {
        if (message !== 'Initial sync failed, client created in offline mode') return;
        const failure = details?.data?.error;
        syncErrorCode = typeof failure?.code === 'string' ? failure.code : null;
        syncErrorName = typeof failure?.name === 'string' ? failure.name : null;
      } },
    });
    const localIdentity = await storage.getIdentityKey('aci');
    if (!localIdentity) throw new Error('e2ee-local-identity-unavailable');
    const publicIdentity = createCompositeIdentityV1(localIdentity);
    if (relay && client.syncStatus !== 'synced')
      throw new Error('e2ee-key-sync-failed',
        { cause: relay.lastFailureReason || relay.lastFailureCode ||
          syncErrorCode || syncErrorName || 'unknown' });
    if (relay) {
      // The SDK rotates due EC/KEM signed prekeys and replenishes one-time
      // prekeys using the server inventory. Never advertise readiness if a
      // scheduled rotation failed; identity-key replacement is a separate flow.
      const rotation = await client.rotatePreKeys();
      if (rotation.errors?.length) throw new Error('e2ee-prekey-rotation-failed');
    }
    if (!identityCandidate) contentStore = await openLocalConversationStore(uid);
    let closed = false;
    return {
      client, relay, contentStore, publicIdentity,
      ...(contentStore ? createProtocolRetention(storage, contentStore) : {}),
      preparePeerIdentity: relay ? createPeerIdentityVerifier({ uid, publicIdentity,
        storage, client, relay, sameIdentity: compositeIdentitiesEqual,
        classifyIdentity: evaluateContactIdentityCandidate,
        makeSafetyNumber: generateCompositeSafetyNumber }) : null,
      registrationId: localIdentity.registrationId, generation,
      transportReady: Boolean(relay) && client.syncStatus === 'synced',
      // Room with pseudonyms: a second SDK client on the same keys and storage whose
      // own address is the room alias. The SDK binds both addresses into every
      // message, so each side must use its alias as its own address.
      async openRoomClient({ address, relay: roomRelay }) {
        if (closed) throw new Error('e2ee-client-closed');
        requireUid(address);
        if (!roomRelay) throw new TypeError('e2ee-room-relay-required');
        const roomClient = await createSignalProtocolClient({
          identity: { userId: address, deviceId: 1 }, adapters: { storage, relay: roomRelay },
          protocol: { postQuantum: 'required', braid: 'required' }, deliveryReceipts: 'off',
        });
        if (roomClient.syncStatus !== 'synced') { await roomClient.stop?.(); throw new Error('e2ee-key-sync-failed'); }
        let stopped = false;
        return {
          client: roomClient, relay: roomRelay,
          preparePeerIdentity: createPeerIdentityVerifier({ uid: address, publicIdentity,
            storage, client: roomClient, relay: roomRelay, sameIdentity: compositeIdentitiesEqual,
            classifyIdentity: evaluateContactIdentityCandidate, makeSafetyNumber: generateCompositeSafetyNumber }),
          async close() { if (stopped) return; stopped = true; await roomClient.stop?.(); },
        };
      },
      async close() {
        if (closed) return;
        closed = true;
        try { await client.stop?.(); }
        finally { try { contentStore?.close(); await storage.close(); } finally { await unlock(); } }
      },
    };
  } catch (error) {
    // Cleanup failures must not erase the reason the secure preflight failed.
    try { await client?.stop?.(); } catch (_) { /* preserve original failure */ }
    try { contentStore?.close(); } catch (_) { /* preserve original failure */ }
    try { await storage?.close(); } catch (_) { /* preserve original failure */ }
    try { await unlock(); } catch (_) { /* preserve original failure */ }
    throw error;
  }
}
