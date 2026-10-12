import { app, db } from '../login/firebase-config.js';
import { collection, onSnapshot, query, where } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';
import { createConversationE2eeRelay } from './conversation-e2ee-relay.mjs';

const functions = getFunctions(app, 'us-central1');
const call = async (name, data = {}) => (await httpsCallable(functions, name)(data)).data;

function watchInbox(roomId, uid, onEnvelope, ready, failed) {
  let pending = Promise.resolve(), stopped = false;
  const mailbox = query(collection(db, 'conversation_sessions', roomId, 'e2ee_envelopes'),
    where('targetUserId', '==', uid));
  const unsubscribe = onSnapshot(mailbox, snapshot => {
    if (!snapshot.metadata.fromCache) ready();
    const incoming = snapshot.docChanges().filter(change => change.type === 'added')
      .sort((a, b) => a.doc.data().createdAtMs - b.doc.data().createdAtMs);
    for (const change of incoming) {
      const envelope = { ...change.doc.data(), id: change.doc.id,
        serverTimestamp: change.doc.data().createdAtMs };
      pending = pending.then(() => stopped ? undefined : onEnvelope(envelope)).catch(() => {
        // Leave the unacknowledged envelope in the recipient's mailbox.
        failed();
      });
    }
  }, failed);
  return () => { stopped = true; unsubscribe(); };
}

export function createFirebaseConversationE2eeRelay(uid) {
  const relay = createConversationE2eeRelay({ uid, watchInbox,
    async call(name, data) {
      try { return await call(name, data); }
      catch (error) {
        // Only a Firebase error code is retained; never log credentials or key material.
        relay.lastFailureCode = /^functions\/[a-z-]+$/u.test(error?.code || '')
          ? error.code : 'unknown';
        throw error;
      }
    },
  });
  relay.lastFailureCode = null;
  return relay;
}
