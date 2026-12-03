import { openLocalConversationFactsStore } from './local-conversation-facts-store.mjs';

// The release SDK has no way to invoke the QA resolver or a generic summary
// finalizer. Only the server-confirmed close adapter supplies the count.
export async function openLocalConversationStore(uid) {
  const store = await openLocalConversationFactsStore(uid);
  return Object.freeze({
    put: store.put, get: store.get, list: store.list, getFacts: store.getFacts,
    countRoomMessageRecords: store.countRoomMessageRecords, close: store.close,
    finishConfirmedRoom: store.finishConfirmedRoom,
  });
}
