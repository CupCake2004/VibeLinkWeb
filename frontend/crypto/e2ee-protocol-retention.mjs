// The SDK keeps sent bodies for retry requests and failed deliveries for replay.
// This single-room pilot disables retry-request control messages. Its durable
// transcript lives in the separate encrypted content store, not the retry cache.
export function createProtocolRetention(storage, contentStore) {
  if (typeof storage?.clearAllMessageRecords !== 'function' ||
      typeof storage?.deleteExpiredReceivedContent !== 'function')
    throw new Error('e2ee-protocol-retention-unavailable');

  async function pruneSentContent() {
    await storage.clearAllMessageRecords();
  }
  async function purgeRetryContent() {
    await pruneSentContent();
    await storage.deleteExpiredReceivedContent(Number.MAX_SAFE_INTEGER);
  }
  return {
    pruneSentContent,
    // Caller MUST stop and drain the room first. Derive minimized local analysis
    // before erasing text. A failed finalization remains retryable, never a fake
    // success. Key material, trust pins and ratchet replay protection are kept.
    async finishRoom(roomId, semanticContext, trace) {
      const result = await contentStore.finishRoom(roomId, semanticContext, null, trace);
      await purgeRetryContent();
      return result;
    },
    async finishConfirmedRoom(roomId, messageCount, options) {
      const result = await contentStore.finishConfirmedRoom(roomId, messageCount, options);
      await purgeRetryContent();
      return result;
    },
    async retainOnlyRoom(activeRoomId, semanticByRoom, traceGeneric, options) {
      const result = await contentStore.retainOnlyRoom(activeRoomId, semanticByRoom, traceGeneric, options);
      await pruneSentContent();
      // Failed inbox delivery may need its plaintext cache to resume the same
      // active room. Only a server-confirmed idle/ended state authorizes purge.
      if (activeRoomId === null) await purgeRetryContent();
      return result;
    },
  };
}
