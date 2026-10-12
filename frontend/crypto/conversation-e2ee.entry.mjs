// Browser-only OpenE2EE bootstrap for VibeLink's local V2 pilot. This creates
// device-local protocol state; it does not turn plaintext V2 messages into E2EE.
import { createSignalProtocolClient } from '@open-e2ee/signal-protocol-sdk/client/compose';
import { webSqliteStore } from '@open-e2ee/signal-protocol-sdk/local/store/web-sqlite';
import { openLocalConversationStore } from './local-conversation-store.mjs';

const MAX_UID_LENGTH = 128;
const sdkWorkerUrl = new URL('./sqlite-worker.mjs', import.meta.url);
const sdkWasmUrl = new URL('./sqlite3.wasm', import.meta.url);

function requireUid(uid) {
  if (typeof uid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/u.test(uid) || uid.length > MAX_UID_LENGTH)
    throw new TypeError('invalid-e2ee-account');
  return uid;
}

async function accountDatabaseName(uid) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(uid));
  return `vibelink-e2ee-${Array.from(new Uint8Array(hash)).slice(0, 16)
    .map(byte => byte.toString(16).padStart(2, '0')).join('')}.db`;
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
export async function openLocalE2eeClient({ uid, relay = null } = {}) {
  requireUid(uid);
  const unlock = await exclusiveAccountLock(uid);
  let storage, contentStore, client;
  try {
    let syncErrorCode = null, syncErrorName = null;
    storage = await webSqliteStore({ name: await accountDatabaseName(uid),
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
    if (relay && client.syncStatus !== 'synced')
      throw new Error('e2ee-key-sync-failed',
        { cause: relay.lastFailureCode || syncErrorCode || syncErrorName || 'unknown' });
    contentStore = await openLocalConversationStore(uid);
    let closed = false;
    return {
      client, relay, contentStore,
      transportReady: Boolean(relay) && client.syncStatus === 'synced',
      async close() {
        if (closed) return;
        closed = true;
        try { await client.stop?.(); }
        finally { try { contentStore.close(); await storage.close(); } finally { await unlock(); } }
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
