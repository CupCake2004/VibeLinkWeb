// Runs on-device only, takes the three receipt IDs already selected by V1,
// and returns labels/ordinals only. No network, writes or message-store reads.
export async function diagnoseLocalFacts({ uid, roomIds, origin, aggregateE2eeStructuralFacts }) {
  if (location.origin !== origin || !globalThis.isSecureContext) return { status: 'wrong-origin' };
  if (typeof uid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/u.test(uid) || !Array.isArray(roomIds) ||
      roomIds.length !== 3 || new Set(roomIds).size !== 3 ||
      roomIds.some(id => typeof id !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/u.test(id))) {
    return { status: 'invalid-targets' };
  }
  if (!globalThis.indexedDB?.databases || !globalThis.crypto?.subtle) return { status: 'browser-unavailable' };
  const request = req => new Promise((ok, no) => {
    req.onsuccess = () => ok(req.result);
    req.onerror = () => no(req.error);
    req.onblocked = () => no(new Error('idb-blocked'));
  });
  const bytes = value => new TextEncoder().encode(value);
  async function checkRow(database, key, roomId, i) {
    const answer = state => ({ conversation: i + 1, state });
    let row;
    try { row = await request(database.transaction('facts', 'readonly').objectStore('facts').get(roomId)); }
    catch { return answer('read-error'); }
    if (!row) return answer('summary-missing');
    if (row.roomId !== roomId) return answer('invalid-room-binding');
    let plaintext;
    try { plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv,
      additionalData: bytes(`vibelink-facts-v1\0${uid}\0${roomId}`) }, key, row.ciphertext); }
    catch { return answer('decrypt-error'); }
    let facts;
    try { facts = JSON.parse(new TextDecoder().decode(plaintext)); }
    catch { return answer('invalid-summary'); }
    if (facts?.schemaVersion !== 1 || facts.roomId !== roomId || !['factual-only', 'unavailable'].includes(facts.status))
      return answer('invalid-summary');
    if (facts.status === 'unavailable') return answer('recorded-unavailable');
    if (!facts.structuralObservations) return answer('no-structural-data');
    try {
      if (aggregateE2eeStructuralFacts([facts]).observedSessions !== 1) return answer('unsupported-structural-data');
    } catch { return answer('invalid-structural-data'); }
    return answer('structural-data-valid');
  }

  let database;
  try {
    const suffix = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(uid))).subarray(0,16),
      x => x.toString(16).padStart(2,'0')).join('');
    const name = `vibelink-e2ee-content-${suffix}`;
    const listed = (await indexedDB.databases()).find(item => item.name === name);
    if (!listed) return { status: 'vault-missing' };
    if (listed.version !== 2) return { status: 'vault-incompatible' };
    const open = indexedDB.open(name);
    // If the vault disappeared since we listed it, abort the attempted creation.
    open.onupgradeneeded = () => open.transaction.abort();
    database = await request(open);
    database.onversionchange = () => database.close();
    if (database.version !== 2 || !database.objectStoreNames.contains('meta') || !database.objectStoreNames.contains('facts'))
      return { status: 'vault-incompatible' };
    const key = await request(database.transaction('meta', 'readonly').objectStore('meta').get('content-key'));
    if (!key) return { status: 'vault-key-missing' };
    if (key.type !== 'secret' || key.extractable || key.algorithm?.name !== 'AES-GCM' ||
        key.algorithm.length !== 256 || !key.usages.includes('decrypt')) return { status: 'vault-key-incompatible' };
    const results = await Promise.all(roomIds.map((id,i) => checkRow(database, key, id, i)));
    return { status: 'checked', valid: results.filter(x => x.state === 'structural-data-valid').length, total: 3, results };
  } catch { return { status: 'vault-read-error' }; }
  finally { database?.close(); }
}
