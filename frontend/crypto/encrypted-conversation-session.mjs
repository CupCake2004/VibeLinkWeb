// A deliberately small 1:1 text-only bridge. The server stores opaque
// envelopes; decrypted bodies are committed to device storage before ACK.
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{8,128}$/u.test(value);

export async function openEncryptedConversation({ uid, room, localCrypto, onMessages, onError }) {
  const roomId = room?.roomId;
  const peerUid = room?.participants?.find(participant => participant !== uid);
  if (!validId(roomId) || room.encryptionMode !== 'e2ee-v1' ||
      room.participants?.length !== 2 || !peerUid ||
      !localCrypto?.transportReady || typeof onMessages !== 'function')
    throw new Error('encrypted-conversation-not-ready');
  const { client, relay, contentStore } = localCrypto;
  if (!client || !relay || !contentStore) throw new Error('encrypted-conversation-not-ready');
  let closed = false;
  const publish = async () => {
    const messages = await contentStore.list(roomId);
    if (!closed) onMessages(messages);
  };
  relay.bindRoom(roomId);
  try {
    client.registerHook('onMessageDecrypted', async envelope => {
      if (closed) throw new Error('encrypted-conversation-closed');
      if (!validId(envelope.messageId) || envelope.senderId !== peerUid ||
          typeof envelope.content !== 'string' || !envelope.content.trim() ||
          envelope.content.length > 4000 || !Number.isSafeInteger(envelope.timestamp) ||
          envelope.timestamp < 1) throw new Error('invalid-decrypted-message');
      await contentStore.put(roomId, envelope.messageId, {
        senderUid: peerUid, body: envelope.content, sentAtMs: envelope.timestamp,
      });
      try { await publish(); } catch (error) { onError?.(error); }
    });
    await publish();
    client.startRelaySubscription();
    return {
      async send(text) {
        if (closed || typeof text !== 'string' || !text.trim() || text.length > 4000)
          throw new Error('invalid-encrypted-message');
        const result = await client.send(peerUid, text);
        if (!validId(result?.messageId)) throw new Error('encrypted-send-receipt-missing');
        await contentStore.put(roomId, result.messageId, {
          senderUid: uid, body: text, sentAtMs: result.clientTimestamp || result.timestamp,
        });
        await publish();
        return result;
      },
      close() {
        if (closed) return;
        closed = true;
        client.stopRelaySubscription();
        relay.clearRoom();
      },
    };
  } catch (error) {
    closed = true;
    client.stopRelaySubscription();
    relay.clearRoom();
    throw error;
  }
}
