// Reader for the existing encrypted facts format, with no chat/message stores,
// key creation, upgrades, or writes. Opening an unknown DB aborts the upgrade.
const uidPattern = /^[A-Za-z0-9_-]{1,128}$/u;
const idPattern = /^[A-Za-z0-9_-]{8,128}$/u;
const encode = value => new TextEncoder().encode(value);
const result = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('local-summary-read-failed'));
});

export async function openReleaseSummaryReader(uid, current = () => false) {
  if (!uidPattern.test(uid) || !current()) throw new Error('invalid-local-summary-owner');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', encode(uid)));
  const suffix = Array.from(hash.subarray(0, 16), byte => byte.toString(16).padStart(2, '0')).join('');
  if (!current()) throw new Error('invalid-local-summary-owner');
  const request = indexedDB.open(`vibelink-e2ee-content-${suffix}`);
  request.onupgradeneeded = () => request.transaction.abort();
  const database = await result(request);
  database.onversionchange = () => database.close();
  try {
    if (database.version !== 2 || !current()) throw new Error('unsupported-local-summary');
    const key = await result(database.transaction('meta', 'readonly').objectStore('meta').get('content-key'));
    if (key?.type !== 'secret' || key.extractable || key.algorithm?.name !== 'AES-GCM' ||
        key.algorithm.length !== 256 || !key.usages.includes('decrypt')) throw new Error('invalid-local-summary-key');
    return {
      async getFacts(roomId) {
        if (!idPattern.test(roomId) || !current()) throw new Error('invalid-local-summary-room');
        const row = await result(database.transaction('facts', 'readonly').objectStore('facts').get(roomId));
        if (!row || row.roomId !== roomId || !current()) return null;
        const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv,
          additionalData: encode(`vibelink-facts-v1\0${uid}\0${roomId}`) }, key, row.ciphertext);
        if (!current()) return null;
        const data = JSON.parse(new TextDecoder().decode(bytes));
        if (data?.schemaVersion !== 1 || data.roomId !== roomId || !['factual-only', 'unavailable'].includes(data.status))
          throw new Error('invalid-local-summary');
        return data;
      },
      close() { database.close(); },
    };
  } catch (error) { database.close(); throw error; }
}
