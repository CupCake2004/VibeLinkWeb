// Device-only encrypted chat history. Firebase never receives the AES key or
// the decrypted body. The key is non-extractable and persisted by IndexedDB.
import { deriveE2eeFactualSummary, E2EE_FACTS_VERSION } from '../analysis/e2ee-factual-summary.mjs';
import { resolveWithinLocalCodeBudget } from './confirmed-local-code-budget.mjs';
import { readProductSemanticSummary } from '../analysis/indicators/product-semantic-summary.mjs';
import { readSemanticV2Summary, SEMANTIC_V2_LIMITS } from '../analysis/indicators/semantic-v2-summary.mjs';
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
    ...(Number.isSafeInteger(message.semanticRelayAtMs)&&message.semanticRelayAtMs>0?
      {semanticRelayAtMs:message.semanticRelayAtMs}:{}),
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

// The default path stores only factual summaries. Laboratory extensions must
// be supplied by their separate composition module; this has no imports of them.
export async function openLocalConversationFactsStore(uid, { enrichFacts = null, acceptedObservation = null,
  attach = null, deriveFacts = deriveE2eeFactualSummary } = {}) {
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
  async function sealFacts(roomId, messages, unavailable = false, semanticContext = null, demonstrated = null, deriveIntervals = null, productSemantic = null, remoteSemantic = null) {
    const facts = unavailable
      ? { schemaVersion: 1, algorithmVersion: E2EE_FACTS_VERSION, roomId,
        status: 'unavailable', coverage: null, dimensions: null }
      : deriveFacts({ roomId, ownerUid: uid, messages });
    if (!unavailable && enrichFacts) await enrichFacts({ uid, roomId, facts, messages, semanticContext, demonstrated });
    if (!unavailable && typeof deriveIntervals === 'function') {
      try {
        const timing = deriveIntervals({ messages, owner:uid, structural:facts.structuralObservations });
        const samples = timing?.selfIntervalsMs;
        if (timing?.version===1&&Array.isArray(samples)&&samples.length<=messages.length&&
            samples.every((ms,i)=>Number.isSafeInteger(ms)&&ms>0&&ms<=1800000&&(!i||samples[i-1]<=ms)))
          facts.windowTiming = { version:1, selfIntervalsMs:[...samples] };
      } catch { /* Optional timing cannot hold up encryption and erasure. */ }
    }
    if (!unavailable && productSemantic) {
      const verified = readProductSemanticSummary(productSemantic, {roomId,owner:uid,maxContributions:facts.coverage?.ownTurns});
      if (verified) facts.productSemantic = verified;
    }
    if (!unavailable && remoteSemantic) {
      const verified = readSemanticV2Summary(remoteSemantic, {roomId,owner:uid,maxMessages:messages.length});
      if (verified) facts.productSemanticV2 = verified;
      else if(remoteSemantic.pending===true)facts.productSemanticPendingV1=true;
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
  // A concurrent finalizer (for example a new conversation started while the AI analysis was
  // running) may have sealed this room first. Attach the verified AI counts to that summary.
  async function attachSemanticV2(roomId, summary) {
    const record = await requestResult(database.transaction('facts').objectStore('facts').get(roomId));
    if (!record) return false;
    const facts = await openFacts(record);
    if (facts.status !== 'factual-only' || facts.productSemanticV2 || !Number.isSafeInteger(facts.coverage?.messages)) return false;
    const verified = readSemanticV2Summary(summary, {roomId,owner:uid,maxMessages:facts.coverage.messages});
    if (!verified) return false;
    facts.productSemanticV2 = verified;
    delete facts.productSemanticPendingV1;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv,
      additionalData: factsAssociatedData(uid, roomId) }, key, new TextEncoder().encode(JSON.stringify(facts))));
    const tx = database.transaction('facts', 'readwrite'), done = completed(tx);
    const store = tx.objectStore('facts'), current = store.get(roomId);
    let updated=false;
    current.onsuccess=()=>{
      const active=current.result;
      if(!active||active.iv.length!==record.iv.length||!active.iv.every((byte,i)=>byte===record.iv[i]))return;
      store.put({roomId,iv,ciphertext});updated=true;
    };
    await done;
    return updated;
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
  async function finishRooms(shouldFinish, semanticByRoom = new Map(), explicitRoomId = null, demonstrated = null,
    trace = null, traceGeneric = null, expectedMessageCount = null, discardUnconfirmed = false, confirmedOptions = null) {
    // Seal the input set before any asynchronous model call. A concurrent put
    // must either precede this snapshot or fail closed, never be deleted unseen.
    const snapshot = database.transaction(['meta', 'messages'], 'readwrite'), snapshotDone = completed(snapshot);
    let records, claimedDemonstrated = false, structurallyClosed = false;
    const resolver = enrichFacts && typeof demonstrated==='function' ? demonstrated : null;
    const snapshotRequest = snapshot.objectStore('messages').getAll();
    snapshotRequest.onsuccess = () => {
      records = snapshotRequest.result.filter(record => shouldFinish(record.roomId));
      const rooms = new Set(records.map(record => record.roomId));
      if (explicitRoomId) rooms.add(explicitRoomId);
      const meta = snapshot.objectStore('meta');
      for (const roomId of rooms) {
        if (expectedMessageCount !== null && roomId === explicitRoomId) {
          const prior = meta.get(roomStateKey(roomId));
          prior.onsuccess = () => {
            structurallyClosed = prior.result === 'closed';
            if (!structurallyClosed) meta.put('closing', roomStateKey(roomId));
          };
          continue;
        }
        if (!resolver || roomId !== explicitRoomId) { meta.put('closing', roomStateKey(roomId)); continue; }
        const prior=meta.get(roomStateKey(roomId));
        prior.onsuccess=()=>{
          // Durable single-flight claim for this room/account, including across tabs.
          claimedDemonstrated=!prior.result;
          if(claimedDemonstrated)meta.put('closing',roomStateKey(roomId));
        };
      }
    };
    try { await snapshotDone; }
    catch (error) { trace?.('claim','failed'); throw error; }
    if (structurallyClosed) return 0;
    // Never repeat a QA call or recreate a deleted card. Normal finalization
    // on resume still clears an interrupted room without calling the resolver.
    if (resolver && !claimedDemonstrated) { trace?.('claim','already-claimed'); return 0; }
    if (resolver) trace?.('claim','acquired');
    const grouped = new Map(), unreadable = new Set();
    if (explicitRoomId) grouped.set(explicitRoomId, []);
    for (const record of records) {
      if (!shouldFinish(record.roomId)) continue;
      if (!grouped.has(record.roomId)) grouped.set(record.roomId, []);
      if (discardUnconfirmed) {
        unreadable.add(record.roomId);
        continue;
      }
      try {
        grouped.get(record.roomId).push(await openLocalMessage({ uid, roomId: record.roomId,
          messageId: record.messageId, key, record }));
      } catch (_) {
        // A damaged record cannot justify partial counts. It must not keep
        // ended-room content forever or be interpreted as a zero score.
        unreadable.add(record.roomId);
      }
    }
    // The production path gets the count from the confirmed ended room. A
    // device missing envelopes must erase what it has, but cannot report a
    // percentage calculated from a partial transcript.
    if (expectedMessageCount !== null && grouped.get(explicitRoomId).length !== expectedMessageCount)
      unreadable.add(explicitRoomId);
    if (confirmedOptions?.resolveCodes && !unreadable.has(explicitRoomId)) {
      const proof = await resolveWithinLocalCodeBudget(confirmedOptions.resolveCodes, grouped.get(explicitRoomId));
      try { demonstrated = acceptedObservation?.(proof,{roomId:explicitRoomId,owner:uid})??null; }
      catch { demonstrated = null; }
    }
    const productSemantic = confirmedOptions?.resolveProductSemantic && !unreadable.has(explicitRoomId)
      ? await resolveWithinLocalCodeBudget(confirmedOptions.resolveProductSemantic, grouped.get(explicitRoomId)) : null;
    // Server AI analysis (both participants consented). Its own, longer budget; a failure or
    // timeout only leaves the semantic part empty and never blocks sealing and erasure.
    const remoteSemantic = confirmedOptions?.resolveRemoteSemantic && !unreadable.has(explicitRoomId)
      ? await resolveWithinLocalCodeBudget(confirmedOptions.resolveRemoteSemantic, grouped.get(explicitRoomId),
        {maxMessages:SEMANTIC_V2_LIMITS.maxMessages,maxCharacters:SEMANTIC_V2_LIMITS.maxTotalChars,timeoutMs:600000}) : null;
    if (resolver) {
      demonstrated=null;
      if(records.length>0&&!unreadable.has(explicitRoomId))try {
        demonstrated=await resolver(grouped.get(explicitRoomId)??[]);
      } catch { /* the resolver records safe codes; a QA failure does not block erasure */ }
      else trace?.('input',unreadable.has(explicitRoomId)?'unreadable-local-messages':'missing-local-messages');
    }
    if (!grouped.size) return 0;
    const traces=new Map([...grouped.keys()].map(id=>[id,id===explicitRoomId&&trace?trace:traceGeneric?.(id)]));
    if(!resolver)for(const report of traces.values())report?.('route','generic');
    let sealed;
    try {
      sealed = await Promise.all([...grouped].map(([roomId, messages]) =>
        sealFacts(roomId, messages, unreadable.has(roomId), semanticByRoom.get(roomId),roomId===explicitRoomId?demonstrated:null,
          roomId===explicitRoomId?confirmedOptions?.deriveIntervals:null,roomId===explicitRoomId?productSemantic:null,
          roomId===explicitRoomId?remoteSemantic:null)));
    } catch (error) {
      for(const report of traces.values())report?.('storage','write-failed');
      throw error;
    }
    // Keep facts and message erasure in the same transaction. A failed write
    // leaves raw records intact for a later, server-confirmed retry.
    const tx = database.transaction(['meta', 'facts', 'messages'], 'readwrite');
    const done = completed(tx);
    const written=new Set();
    function saveFact(fact) {
      // Concurrent finalizers must not replace a complete summary with a later
      // empty/no-consent retry. Facts + tombstone + erasure commit atomically.
      const existing = tx.objectStore('facts').get(fact.roomId);
      existing.onsuccess = () => {
        if (!existing.result) { tx.objectStore('facts').put(fact); written.add(fact.roomId); }
        tx.objectStore('meta').put('closed', roomStateKey(fact.roomId));
      };
    }
    for (const fact of sealed) {
      if (expectedMessageCount === null) saveFact(fact);
      else {
        const state = tx.objectStore('meta').get(roomStateKey(fact.roomId));
        state.onsuccess = () => { if (state.result !== 'closed') saveFact(fact); };
      }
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
    try { await Promise.all([cursorDone, done]); }
    catch (error) {
      for(const report of traces.values())report?.('storage','write-failed');
      throw error;
    }
    if (remoteSemantic && explicitRoomId && !written.has(explicitRoomId) && !unreadable.has(explicitRoomId))
      await attachSemanticV2(explicitRoomId, remoteSemantic).catch(() => false);
    for(const [id,report] of traces){
      if(!report)continue;
      const accepted=id===explicitRoomId&&!unreadable.has(id)?acceptedObservation?.(demonstrated,{roomId:id,owner:uid}):null;
      report('storage',!written.has(id)?'kept-existing':unreadable.has(id)?'stored-unavailable':!accepted?'stored-factual-only':
        accepted.codes.length?'stored-observations':'stored-empty');
      report('storage','erased');
    }
    if (typeof globalThis.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function')
      globalThis.dispatchEvent(new CustomEvent('vibelink:e2ee-facts-changed', { detail: { uid } }));
    return records.filter(record => shouldFinish(record.roomId)).length;
  }
  let extensions;
  try { extensions = await attach?.({ database, key, uid }); }
  catch (error) { database.close(); throw error; }
  return {
    ...extensions,
    attachSemanticV2,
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
    async countRoomMessageRecords(roomId) {
      assertId(roomId);
      return requestResult(database.transaction('messages').objectStore('messages')
        .index('byRoom').count(IDBKeyRange.only(roomId)));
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
    async deleteRoomFacts(roomId) {
      assertId(roomId);
      const tx=database.transaction('facts','readwrite'),done=completed(tx);
      tx.objectStore('facts').delete(roomId);await done;
    },
    async finishRoom(roomId, semanticContext = null, demonstrated = null, trace = null) {
      assertId(roomId);
      return finishRooms(storedRoomId => storedRoomId === roomId,
        new Map(semanticContext ? [[roomId, semanticContext]] : []), roomId, demonstrated,trace);
    },
    async finishConfirmedRoom(roomId, messageCount, options = null) {
      assertId(roomId);
      if (!Number.isSafeInteger(messageCount) || messageCount < 0) throw new TypeError('invalid-confirmed-message-count');
      return finishRooms(storedRoomId => storedRoomId === roomId, new Map(), roomId, null, null, null, messageCount, false, options);
    },
    async retainOnlyRoom(activeRoomId = null, semanticByRoom = new Map(), traceGeneric = null, { discardUnconfirmed = false } = {}) {
      if (activeRoomId !== null) assertId(activeRoomId);
      return finishRooms(storedRoomId => storedRoomId !== activeRoomId, semanticByRoom,null,null,null,traceGeneric,null,discardUnconfirmed);
    },
    close() { database.close(); },
  };
}
