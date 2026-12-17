// A deliberately small 1:1 text-only bridge. The server stores opaque
// envelopes; decrypted bodies are committed to device storage before ACK.
import {timedTextDataMessage,readTimedTextDataMessage} from './e2ee-timed-text.mjs';
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{8,128}$/u.test(value);

// sdkAddress: the SDK client's own address. In a room with pseudonyms it is the
// person's room alias (the SDK binds both addresses into every message); the
// account uid stays local (own messages, inbox).
export async function openEncryptedConversation({ uid, room, localCrypto, onMessages, sdkAddress = uid,
  onError, onReceiveError, onSecurity, onSendTiming, onSendReceipt, directPilotText = false }) {
  if (typeof directPilotText !== 'boolean') throw new TypeError('invalid-direct-pilot-text-mode');
  const roomId = room?.roomId;
  const peerUid = room?.participants?.find(participant => participant !== uid);
  if (!validId(roomId) || room.encryptionMode !== 'e2ee-v1' ||
      room.participants?.length !== 2 || !peerUid ||
      !localCrypto?.transportReady || typeof onMessages !== 'function')
    throw new Error('encrypted-conversation-not-ready');
  let { client, relay } = localCrypto;
  const { contentStore } = localCrypto;
  if (!client || !relay || !contentStore || typeof localCrypto.preparePeerIdentity !== 'function' ||
      typeof localCrypto.pruneSentContent !== 'function' ||
      typeof client.receiveIncomingEnvelopes !== 'function')
    throw new Error('encrypted-conversation-not-ready');
  let closed = false;
  let drain = null;
  let unsubscribe = null;
  const inFlight = new Set();
  const track = operation => {
    inFlight.add(operation);
    void operation.then(() => inFlight.delete(operation), () => inFlight.delete(operation));
    return operation;
  };
  const publish = async () => {
    const messages = await contentStore.list(roomId);
    if (!closed) onMessages(messages);
  };
  // Private room: talk through a room-scoped SDK client whose address is our alias.
  let roomClient = null, preparePeerIdentity = localCrypto.preparePeerIdentity;
  if (room.privacy === 'alias-v1') {
    if (!validId(room.selfAlias) || typeof localCrypto.openRoomClient !== 'function' || typeof localCrypto.roomRelay !== 'function')
      throw new Error('encrypted-conversation-not-ready');
    roomClient = await localCrypto.openRoomClient({ address: room.selfAlias, relay: localCrypto.roomRelay(room.selfAlias) });
    ({ client, relay } = roomClient); preparePeerIdentity = roomClient.preparePeerIdentity; sdkAddress = room.selfAlias;
  }
  relay.bindRoom(roomId);
  try {
    // Private rooms: the partner is an alias and the safety number uses both aliases.
    const selfId = room.privacy === 'alias-v1' ? room.selfAlias : uid;
    if (room.privacy === 'alias-v1' && !validId(selfId)) throw new Error('encrypted-conversation-not-ready');
    const security = await preparePeerIdentity(peerUid, () => !closed, selfId);
    const startInbox = () => {
      if (closed || unsubscribe || security.state.needsConfirmation) return;
      unsubscribe = relay.subscribe(sdkAddress, 1, envelope => track((async () => {
        if (closed) throw new Error('encrypted-conversation-closed');
        // Unlike startRelaySubscription(), this public SDK API reports failed
        // decrypts and disables failure ACKs. The retrying mailbox can replay
        // them; only saved/processed content is acknowledged here.
        const result = await client.receiveIncomingEnvelopes([envelope]);
        if (closed) throw new Error('encrypted-conversation-closed');
        if (!result.processedMessageIds.includes(envelope.id) || result.failedMessageIds.length) {
          const error = new Error('e2ee-decryption-failed');
          onReceiveError?.(error);
          throw error;
        }
        await relay.markDelivered(envelope.id);
      })()));
    };
    client.registerHook('onMessageDecrypted', envelope => track((async () => {
      if (closed) throw new Error('encrypted-conversation-closed');
      if (!validId(envelope.messageId) || envelope.senderId !== peerUid ||
          typeof envelope.content !== 'string' || !Number.isSafeInteger(envelope.timestamp) ||
          envelope.timestamp < 1) throw new Error('invalid-decrypted-message');
      const message = directPilotText
        ? readTimedTextDataMessage(envelope.content, envelope.timestamp)
        : { body: envelope.content, sentAtMs: envelope.timestamp };
      if (!message.body.trim() || message.body.length > 4000) throw new Error('invalid-decrypted-message');
      await contentStore.put(roomId, envelope.messageId, {
        senderUid: peerUid, ...message,
        ...(Number.isSafeInteger(envelope.serverTimestamp)&&envelope.serverTimestamp>0?{semanticRelayAtMs:envelope.serverTimestamp}:{}),
      });
      try { await publish(); } catch (error) { onError?.(error); }
    })()));
    await publish();
    onSecurity?.(security.state);
    startInbox();
    return {
      get security() { return security.state; },
      async confirmPeer(comparedCode) {
        return track((async () => {
          await security.confirm(comparedCode);
          if (closed) throw new Error('encrypted-conversation-closed');
          onSecurity?.(security.state);
          startInbox();
        })());
      },
      async send(text) {
        return track((async () => {
          const started = performance.now();
          if (closed || typeof text !== 'string' || !text.trim() || text.length > 4000)
            throw new Error('invalid-encrypted-message');
          await security.assertReady();
          const peerChecked = performance.now();
          if (closed) throw new Error('encrypted-conversation-closed');
          // A timestamp option alone does not timestamp decrypted string content:
          // SDK 10.1.0 otherwise reports receive time. The timed path places
          // body/time inside its authenticated DataMessage instead.
          const clientTimestamp = Date.now();
          let result, acceptedAt;
          try {
            result = directPilotText
              ? await client.send(peerUid, timedTextDataMessage(text, clientTimestamp))
              : await client.send(peerUid, text, { timestamp: clientTimestamp });
            acceptedAt = performance.now();
          }
          finally {
            // Do not retain a second plaintext copy for unsupported retry
            // requests, including when the network receipt was uncertain.
            await localCrypto.pruneSentContent();
          }
          if (closed) throw new Error('encrypted-conversation-closed');
          if (!validId(result?.messageId)) throw new Error('encrypted-send-receipt-missing');
          if (directPilotText && result.clientTimestamp !== clientTimestamp)
            throw new Error('direct-pilot-send-time-mismatch');
          try { onSendReceipt?.(result.messageId); } catch { /* view callback */ }
          const relayAtMs=relay.takeSemanticReceipt?.(result.messageId);
          const cleanupAt = performance.now();
          await contentStore.put(roomId, result.messageId, {
            senderUid: uid, body: text, sentAtMs: clientTimestamp,
            ...(Number.isSafeInteger(relayAtMs)&&relayAtMs>0?{semanticRelayAtMs:relayAtMs}:{}),
          });
          await publish();
          try { onSendTiming?.({ peerCheckMs: Math.round(peerChecked-started),
            sdkAndServerMs: Math.round(acceptedAt-peerChecked), cleanupMs: Math.round(cleanupAt-acceptedAt),
            localPublishMs: Math.round(performance.now()-cleanupAt) }); } catch { /* diagnostic not used as a receipt */ }
          return result;
        })());
      },
      close() {
        if (closed) return drain || Promise.resolve();
        closed = true;
        unsubscribe?.(); unsubscribe = null;
        client.stopRelaySubscription();
        relay.clearRoom();
        // The room client stops after in-flight work; the shared storage stays open.
        drain = Promise.allSettled([...inFlight]).then(() => roomClient?.close()).then(() => undefined, () => undefined);
        return drain;
      },
    };
  } catch (error) {
    closed = true;
    unsubscribe?.();
    client.stopRelaySubscription();
    relay.clearRoom();
    try { await roomClient?.close(); } catch { /* keep the original failure */ }
    throw error;
  }
}
