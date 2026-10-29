// Device-only encrypted chat history. Firebase never receives the AES key or
// the decrypted body. The key is non-extractable and persisted by IndexedDB.
import { deriveE2eeLocalFacts, E2EE_FACTS_VERSION } from '../analysis/e2ee-ephemeral-facts.mjs';
const uidPattern = /^[A-Za-z0-9_-]{1,128}$/u;
const idPattern = /^[A-Za-z0-9_-]{8,128}$/u;
const MAX_BODY = 4000;
const assertUid = value => {
  if (typeof value !== 'string' || !uidPattern.test(value)) throw new TypeError('invalid-local-owner');
};
const assertId = value => {
  if (typeof value !== 'string' || !idPattern.test(value)) throw new TypeError('invalid-local-message-id');
};
const associatedData = (uid, roomId, messageId) =>
  new TextEncoder().encode(`vibelink-content-v1\0${uid}\0${roomId}\0${messageId}`);
const factsAssociatedData = (uid, roomId) =>
  new TextEncoder().encode(`vibelink-facts-v1\0${uid}\0${roomId}`);
const requestResult = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('indexeddb-request-failed'));
});
const completed = transaction => new Promise((resolve, reject) => {
  transaction.oncomplete = resolve;
  transaction.onabort = () => reject(transaction.error || new Error('indexeddb-transaction-aborted'));
  transaction.onerror = () => reject(transaction.error || new Error('indexeddb-transaction-failed'));
});

// Generate outside IDB's short transaction lifetime, then choose the winner in
// one serialized read/write transaction. Two tabs must not install different
// vault keys and leave one tab's ciphertext permanently unreadable.
export async function loadOrCreateLocalContentKey(database, webCrypto = crypto) {
  let key = await requestResult(database.transaction('meta').objectStore('meta').get('content-key'));
  if (!key) {
    const candidate = await webCrypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const tx = database.transaction('meta', 'readwrite'), done = completed(tx);
    const request = tx.objectStore('meta').get('content-key');
    request.onsuccess = () => {
      key = request.result || candidate;
      if (!request.result) tx.objectStore('meta').add(candidate, 'content-key');
    };
    await done;
  }
  if (key?.type !== 'secret' || key.extractable || key.algorithm?.name !== 'AES-GCM' ||
      key.algorithm.length !== 256 || !key.usages.includes('encrypt') || !key.usages.includes('decrypt'))
    throw new Error('invalid-local-content-key');
  return key;
}

export async function sealLocalMessage({ uid, roomId, messageId, key, message, webCrypto = crypto }) {
  assertUid(uid); assertId(roomId); assertId(messageId);
  if (!message || typeof message.body !== 'string' || !message.body.trim() ||
      message.body.length > MAX_BODY || typeof message.senderUid !== 'string' ||
      !uidPattern.test(message.senderUid) || !Number.isSafeInteger(message.sentAtMs) ||
      message.sentAtMs < 1) throw new TypeError('invalid-local-message');
  const iv = webCrypto.getRandomValues(new Uint8Array(12));
  const payload = new TextEncoder().encode(JSON.stringify({
    body: message.body, senderUid: message.senderUid, sentAtMs: message.sentAtMs,
  }));
  const ciphertext = new Uint8Array(await webCrypto.subtle.encrypt({ name: 'AES-GCM', iv,
    additionalData: associatedData(uid, roomId, messageId) }, key, payload));
  return { key: `${roomId}/${messageId}`, roomId, messageId, iv, ciphertext };
}

export async function openLocalMessage({ uid, roomId, messageId, key, record, webCrypto = crypto }) {
  assertUid(uid); assertId(roomId); assertId(messageId);
  if (record?.roomId !== roomId || record.messageId !== messageId ||
      record.key !== `${roomId}/${messageId}`) throw new Error('local-message-binding-mismatch');
  const plaintext = await webCrypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv,
    additionalData: associatedData(uid, roomId, messageId) }, key, record.ciphertext);
  const message = JSON.parse(new TextDecoder().decode(plaintext));
  if (typeof message.body !== 'string' || typeof message.senderUid !== 'string' ||
      !Number.isSafeInteger(message.sentAtMs)) throw new Error('local-message-corrupt');
  return { ...message, id: messageId, roomId };
}

export async function openLocalConversationStore(uid) {
  assertUid(uid);
  if (!globalThis.indexedDB || !crypto?.subtle) throw new Error('encrypted-local-storage-unavailable');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(uid));
  const suffix = Array.from(new Uint8Array(hash)).slice(0, 16)
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
  const request = indexedDB.open(`vibelink-e2ee-content-${suffix}`, 2);
  request.onupgradeneeded = () => {
    const database = request.result;
    if (!database.objectStoreNames.contains('meta')) database.createObjectStore('meta');
    if (!database.objectStoreNames.contains('messages'))
      database.createObjectStore('messages', { keyPath: 'key' }).createIndex('byRoom', 'roomId');
    if (!database.objectStoreNames.contains('facts')) database.createObjectStore('facts', { keyPath: 'roomId' });
  };
  const database = await requestResult(request);
  database.onversionchange = () => database.close();
  let key;
  try {
    key = await loadOrCreateLocalContentKey(database);
  } catch (error) { database.close(); throw error; }
  const roomStateKey = roomId => `finished-room:${roomId}`;
  async function roomFinished(roomId) {
    return Boolean(await requestResult(database.transaction('meta').objectStore('meta').get(roomStateKey(roomId))));
  }
  async function readRoom(roomId) {
    const tx = database.transaction('messages');
    const records = await requestResult(tx.objectStore('messages')
      .index('byRoom').getAll(IDBKeyRange.only(roomId)));
    const messages = await Promise.all(records.map(record => openLocalMessage({ uid, roomId,
      messageId: record.messageId, key, record })));
    return messages.sort((a, b) => a.sentAtMs - b.sentAtMs || a.id.localeCompare(b.id));
  }
  async function sealFacts(roomId, messages, unavailable = false, semanticContext = null) {
    const facts = unavailable
      ? { schemaVersion: 1, algorithmVersion: 'e2ee-local-facts-1', roomId,
        status: 'unavailable', coverage: null, dimensions: null }
      : deriveE2eeLocalFacts({ roomId, ownerUid: uid, messages });
    if (semanticContext && !unavailable) {
      try {
        const { deriveE2eeSemanticCandidates } = await import('../analysis/e2ee-semantic-candidates.mjs');
        facts.semanticCandidates = await deriveE2eeSemanticCandidates({ roomId, ownerUid: uid,
          participants: semanticContext.participants, consent: semanticContext.consent, messages,
          evaluator: semanticContext.evaluator });
      } catch (_) {
        // Evaluation is never a reason to keep ended-room plaintext. The
        // unavailable marker is encrypted with the factual record instead.
        facts.semanticCandidates = { schemaVersion: 1,
          algorithmVersion: 'e2ee-semantic-candidates-1', status: 'unavailable', dimensions: null };
      }
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv,
      additionalData: factsAssociatedData(uid, roomId) }, key,
    new TextEncoder().encode(JSON.stringify(facts))));
    return { roomId, iv, ciphertext };
  }
  async function openFacts(record) {
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv,
      additionalData: factsAssociatedData(uid, record.roomId) }, key, record.ciphertext);
    const facts = JSON.parse(new TextDecoder().decode(bytes));
    if (facts.roomId !== record.roomId || !['factual-only', 'unavailable'].includes(facts.status) ||
        facts.schemaVersion !== 1) throw new Error('invalid-local-facts');
    return facts;
  }
  async function removeMessages(shouldRemove) {
    const tx = database.transaction('messages', 'readwrite');
    const done = completed(tx);
    let removed = 0;
    const cursorDone = new Promise((resolve, reject) => {
      const request = tx.objectStore('messages').openCursor();
      request.onerror = () => reject(request.error || new Error('indexeddb-cursor-failed'));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { resolve(); return; }
        if (shouldRemove(cursor.value.roomId)) { cursor.delete(); removed += 1; }
        cursor.continue();
      };
    });
    await Promise.all([cursorDone, done]);
    return removed;
  }
  async function finishRooms(shouldFinish, semanticByRoom = new Map(), explicitRoomId = null) {
    // Seal the input set before any asynchronous model call. A concurrent put
    // must either precede this snapshot or fail closed, never be deleted unseen.
    const snapshot = database.transaction(['meta', 'messages'], 'readwrite'), snapshotDone = completed(snapshot);
    let records;
    const snapshotRequest = snapshot.objectStore('messages').getAll();
    snapshotRequest.onsuccess = () => {
      records = snapshotRequest.result.filter(record => shouldFinish(record.roomId));
      const rooms = new Set(records.map(record => record.roomId));
      if (explicitRoomId) rooms.add(explicitRoomId);
      for (const roomId of rooms)
        snapshot.objectStore('meta').put('closing', roomStateKey(roomId));
    };
    await snapshotDone;
    const grouped = new Map(), unreadable = new Set();
    if (explicitRoomId) grouped.set(explicitRoomId, []);
    for (const record of records) {
      if (!shouldFinish(record.roomId)) continue;
      if (!grouped.has(record.roomId)) grouped.set(record.roomId, []);
      try {
        grouped.get(record.roomId).push(await openLocalMessage({ uid, roomId: record.roomId,
          messageId: record.messageId, key, record }));
      } catch (_) {
        // A damaged record cannot justify partial counts. It must not keep
        // ended-room content forever or be interpreted as a zero score.
        unreadable.add(record.roomId);
      }
    }
    if (!grouped.size) return 0;
    const sealed = await Promise.all([...grouped].map(([roomId, messages]) =>
      sealFacts(roomId, messages, unreadable.has(roomId), semanticByRoom.get(roomId))));
    // Keep facts and message erasure in the same transaction. A failed write
    // leaves raw records intact for a later, server-confirmed retry.
    const tx = database.transaction(['meta', 'facts', 'messages'], 'readwrite');
    const done = completed(tx);
    for (const fact of sealed) {
      // Concurrent finalizers must not replace a complete summary with a later
      // empty/no-consent retry. Facts + tombstone + erasure commit atomically.
      const existing = tx.objectStore('facts').get(fact.roomId);
      existing.onsuccess = () => {
        if (!existing.result) tx.objectStore('facts').put(fact);
        tx.objectStore('meta').put('closed', roomStateKey(fact.roomId));
      };
    }
    const cursorDone = new Promise((resolve, reject) => {
      const cursor = tx.objectStore('messages').openCursor();
      cursor.onerror = () => reject(cursor.error || new Error('indexeddb-cursor-failed'));
      cursor.onsuccess = () => {
        const item = cursor.result;
        if (!item) { resolve(); return; }
        if (shouldFinish(item.value.roomId)) item.delete();
        item.continue();
      };
    });
    await Promise.all([cursorDone, done]);
    if (typeof globalThis.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function')
      globalThis.dispatchEvent(new CustomEvent('vibelink:e2ee-facts-changed', { detail: { uid } }));
    return records.filter(record => shouldFinish(record.roomId)).length;
  }
  return {
    async get(roomId, messageId) {
      assertId(roomId); assertId(messageId);
      if (await roomFinished(roomId)) return null;
      const record = await requestResult(database.transaction('messages')
        .objectStore('messages').get(`${roomId}/${messageId}`));
      return record ? openLocalMessage({ uid, roomId, messageId, key, record }) : null;
    },
    async put(roomId, messageId, message) {
      assertId(roomId); assertId(messageId);
      const record = await sealLocalMessage({ uid, roomId, messageId, key, message });
      const tx = database.transaction(['meta', 'messages'], 'readwrite'), done = completed(tx);
      let existing, ended = false;
      const state = tx.objectStore('meta').get(roomStateKey(roomId));
      state.onsuccess = () => {
        if (state.result) { ended = true; return; }
        const prior = tx.objectStore('messages').get(record.key);
        prior.onsuccess = () => {
          existing = prior.result;
          if (!existing) tx.objectStore('messages').add(record);
        };
      };
      await done;
      if (ended) throw new Error('local-room-already-finished');
      if (existing) {
        const prior = await openLocalMessage({ uid, roomId, messageId, key, record: existing });
        if (prior.body !== message.body || prior.senderUid !== message.senderUid ||
            prior.sentAtMs !== message.sentAtMs) throw new Error('local-message-id-reused');
        return prior;
      }
      return { ...message, id: messageId, roomId };
    },
    async list(roomId) { assertId(roomId); return await roomFinished(roomId) ? [] : readRoom(roomId); },
    async getFacts(roomId) {
      assertId(roomId);
      const record = await requestResult(database.transaction('facts')
        .objectStore('facts').get(roomId));
      return record ? openFacts(record) : null;
    },
    async listFacts() {
      const records = await requestResult(database.transaction('facts')
        .objectStore('facts').getAll());
      return Promise.all(records.map(async record => {
        assertId(record.roomId);
        try { return await openFacts(record); }
        catch (_) {
          // One damaged/old-key record must not hide every healthy room. Keep
          // the record intact and expose explicit unknown coverage, not zeros.
          return { schemaVersion: 1, algorithmVersion: E2EE_FACTS_VERSION,
            roomId: record.roomId, status: 'unavailable', coverage: null, dimensions: null };
        }
      }));
    },
    // Keep messages only while their server-confirmed room remains active.
    // This never touches the separate Signal identity/session store.
    async clearRoom(roomId) {
      assertId(roomId);
      return removeMessages(storedRoomId => storedRoomId === roomId);
    },
    async finishRoom(roomId, semanticContext = null) {
      assertId(roomId);
      return finishRooms(storedRoomId => storedRoomId === roomId,
        new Map(semanticContext ? [[roomId, semanticContext]] : []), roomId);
    },
    async retainOnlyRoom(activeRoomId = null, semanticByRoom = new Map()) {
      if (activeRoomId !== null) assertId(activeRoomId);
      return finishRooms(storedRoomId => storedRoomId !== activeRoomId, semanticByRoom);
    },
    close() { database.close(); },
  };
}
