import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createConversationE2eeRelay } from '../../frontend/crypto/conversation-e2ee-relay.mjs';

function fixture() {
  const calls = [], watchers = [];
  const relay = createConversationE2eeRelay({ uid: 'alice',
    async call(name, data) {
      calls.push({ name, data });
      if (name === 'getConversationE2eePreKeyInventoryPilot')
        return { ecSignedPreKey: null, kemLastResortPreKey: null,
          ecOneTimePreKeyCount: 4, kemOneTimePreKeyCount: 3 };
      if (name === 'sendConversationE2eeEnvelopePilot') return {
        accepted: true, messageId: 'a'.repeat(64), serverTimestamp: 123,
      };
      return null;
    },
    watchInbox(roomId, uid, onEnvelope, ready, failed) {
      const watcher = { roomId, uid, onEnvelope, ready, failed, stopped: false };
      watchers.push(watcher);
      return () => { watcher.stopped = true; };
    },
  });
  return { relay, calls, watchers };
}

test('browser relay maps SDK registration, inventory and room-bound bundle calls', async () => {
  const { relay, calls } = fixture();
  assert.equal((await relay.getPreKeyInventory('alice', 1)).ecOneTimePreKeyCount, 4);
  await relay.provisionIdentityKey({ userId: 'alice', deviceId: 1,
    identity: { version: 1 }, registrationId: 14 });
  assert.deepEqual(calls[1], { name: 'registerConversationE2eeDevicePilot',
    data: { identity: { version: 1 }, registrationId: 14 } });
  await assert.rejects(relay.fetchPreKeyBundle('bob', 1), /e2ee-room-not-bound/);
  relay.bindRoom('room_0123456789abcdef');
  await relay.fetchPreKeyBundle('bob', 1);
  assert.deepEqual(calls.at(-1), { name: 'fetchConversationE2eePreKeyBundlePilot',
    data: { targetUid: 'bob', deviceId: 1, roomId: 'room_0123456789abcdef' } });
  await assert.rejects(relay.getDevices('not a uid'), /invalid-e2ee-uid/);
});

test('browser relay never sends unsupported controls or another account plaintext', async () => {
  const { relay, calls } = fixture();
  relay.bindRoom('room_0123456789abcdef');
  const envelope = { targetUserId: 'bob', targetDeviceId: 1,
    senderUserId: 'alice', senderDeviceId: 1, ciphertext: new Uint8Array([1, 2, 3]),
    messageType: 'ciphertext', deliveryClass: 'user-visible', timestamp: 123,
    clientMessageId: 'f0000000-0000-4000-8000-000000000000' };
  await assert.rejects(relay.send({ ...envelope, senderUserId: 'mallory' }), /unavailable/);
  await assert.rejects(relay.send({ ...envelope, deliveryClass: 'ephemeral' }), /unavailable/);
  await assert.rejects(relay.send({ ...envelope, contentKind: 'receipt' }), /unavailable/);
  assert.equal(calls.length, 0);
  await relay.send(envelope);
  assert.equal(calls[0].data.envelope.ciphertext, 'AQID');
  assert.equal(calls[0].data.envelope.contentKind, 'message');
  await relay.markDelivered('a'.repeat(64));
  assert.deepEqual(calls[1], { name: 'acknowledgeConversationE2eeEnvelopePilot',
    data: { roomId: 'room_0123456789abcdef', messageId: 'a'.repeat(64), deviceId: 1 } });
});

test('browser relay subscription is bound to recipient mailbox and stops cleanly', () => {
  const { relay, watchers } = fixture();
  const transitions = [];
  relay.subscribeRelayConnectionState(state => transitions.push(state));
  relay.bindRoom('room_0123456789abcdef');
  let count = 0;
  const stop = relay.subscribe('alice', 1, () => { count += 1; });
  assert.equal(watchers[0].uid, 'alice');
  watchers[0].ready(); watchers[0].onEnvelope({ id: 'a' });
  assert.equal(count, 1);
  stop();
  assert.equal(watchers[0].stopped, true);
  assert.deepEqual(transitions, ['connecting', 'connected', 'stopped']);
});
