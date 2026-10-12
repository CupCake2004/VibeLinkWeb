// Device-only encrypted chat history. Firebase never receives the AES key or
// the decrypted body. The key is non-extractable and persisted by IndexedDB.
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
const requestResult = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('indexeddb-request-failed'));
});
const completed = transaction => new Promise((resolve, reject) => {
  transaction.oncomplete = resolve;
  transaction.onabort = () => reject(transaction.error || new Error('indexeddb-transaction-aborted'));
  transaction.onerror = () => reject(transaction.error || new Error('indexeddb-transaction-failed'));
});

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
  const request = indexedDB.open(`vibelink-e2ee-content-${suffix}`, 1);
  request.onupgradeneeded = () => {
    const database = request.result;
    database.createObjectStore('meta');
    database.createObjectStore('messages', { keyPath: 'key' }).createIndex('byRoom', 'roomId');
  };
  const database = await requestResult(request);
  let key;
  try {
    key = await requestResult(database.transaction('meta').objectStore('meta').get('content-key'));
    if (!key) {
      key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      const tx = database.transaction('meta', 'readwrite');
      tx.objectStore('meta').put(key, 'content-key');
      await completed(tx);
    }
    if (key.type !== 'secret' || key.extractable || key.algorithm?.name !== 'AES-GCM')
      throw new Error('invalid-local-content-key');
  } catch (error) { database.close(); throw error; }
  return {
    async get(roomId, messageId) {
      assertId(roomId); assertId(messageId);
      const record = await requestResult(database.transaction('messages')
        .objectStore('messages').get(`${roomId}/${messageId}`));
      return record ? openLocalMessage({ uid, roomId, messageId, key, record }) : null;
    },
    async put(roomId, messageId, message) {
      assertId(roomId); assertId(messageId);
      const recordKey = `${roomId}/${messageId}`;
      const existing = await requestResult(database.transaction('messages')
        .objectStore('messages').get(recordKey));
      if (existing) {
        const prior = await openLocalMessage({ uid, roomId, messageId, key, record: existing });
        if (prior.body !== message.body || prior.senderUid !== message.senderUid ||
            prior.sentAtMs !== message.sentAtMs) throw new Error('local-message-id-reused');
        return prior;
      }
      const record = await sealLocalMessage({ uid, roomId, messageId, key, message });
      const tx = database.transaction('messages', 'readwrite');
      tx.objectStore('messages').add(record);
      await completed(tx);
      return { ...message, id: messageId, roomId };
    },
    async list(roomId) {
      assertId(roomId);
      const tx = database.transaction('messages');
      const records = await requestResult(tx.objectStore('messages')
        .index('byRoom').getAll(IDBKeyRange.only(roomId)));
      const messages = await Promise.all(records.map(record => openLocalMessage({ uid, roomId,
        messageId: record.messageId, key, record })));
      return messages.sort((a, b) => a.sentAtMs - b.sentAtMs || a.id.localeCompare(b.id));
    },
    close() { database.close(); },
  };
}
