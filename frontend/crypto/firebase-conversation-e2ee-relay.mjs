import { app, db } from '../login/firebase-config.js';
import { collection, limit, onSnapshot, query, where } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';
import { createConversationE2eeRelay } from './conversation-e2ee-relay.mjs?v=20261013-omit-undefined';
import { watchRetryingInbox } from './retrying-inbox.mjs';

const functions = getFunctions(app, 'us-central1');
const call = async (name, data = {}) => (await httpsCallable(functions, name)(data)).data;

function watchInbox(roomId, uid, onEnvelope, ready, failed) {
  const mailbox = query(collection(db, 'conversation_sessions', roomId, 'e2ee_envelopes'),
    where('targetUserId', '==', uid), limit(100));
  return watchRetryingInbox({ onEnvelope, ready, failed,
    isRetryable: error => !['permission-denied', 'unauthenticated',
      'failed-precondition', 'invalid-argument'].includes(error?.code),
    listen(onBatch, onReady, onFailure) {
      return onSnapshot(mailbox, snapshot => {
        if (!snapshot.metadata.fromCache) onReady();
        const incoming = snapshot.docChanges().filter(change => change.type === 'added')
          .sort((a, b) => a.doc.data().createdAtMs - b.doc.data().createdAtMs)
          .map(change => ({ ...change.doc.data(), id: change.doc.id,
            serverTimestamp: change.doc.data().createdAtMs }));
        if (incoming.length) onBatch(incoming);
      }, onFailure);
    },
  });
}

// address: the SDK address served by this relay (the room alias in a private room).
export function createFirebaseConversationE2eeRelay(uid, address = uid) {
  const relay = createConversationE2eeRelay({ uid: address, ...(address === uid ? {} : { account: uid }), watchInbox,
    async call(name, data) {
      try { return await call(name, data); }
      catch (error) {
        // Only a Firebase error code is retained; never log credentials or key material.
        relay.lastFailureCode = /^functions\/[a-z-]+$/u.test(error?.code || '')
          ? error.code : 'unknown';
        relay.lastFailureReason = error?.details?.reason === 'e2ee-identity-change-requires-recovery'
          ? 'e2ee-identity-change-requires-recovery' : null;
        throw error;
      }
    },
  });
  relay.lastFailureCode = null;
  relay.lastFailureReason = null;
  return relay;
}
