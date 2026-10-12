import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { createSignalProtocolClient } from '@open-e2ee/signal-protocol-sdk/client/compose';
import { inMemoryStore } from '@open-e2ee/signal-protocol-sdk/local/store/memory';
import { createConversationE2eeRelay } from '../../frontend/crypto/conversation-e2ee-relay.mjs';
import { openEncryptedConversation } from '../../frontend/crypto/encrypted-conversation-session.mjs';

const require = createRequire(import.meta.url);
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createE2eeKeyService } = require('../conversation.e2ee.keys');
const { createE2eeMailboxService } = require('../conversation.e2ee.service');

test('the real SDK publishes its first device through the Firebase relay contract',
  { timeout: 60000 }, async () => {
    const keys = createE2eeKeyService({ db: createMemoryFirestore() });
    const relay = createConversationE2eeRelay({ uid: 'alice',
      watchInbox: () => () => {},
      call(name, data = {}) {
        switch (name) {
          case 'getConversationE2eePreKeyInventoryPilot': return keys.getInventory('alice');
          case 'registerConversationE2eeDevicePilot': return keys.registerPrimary('alice', data);
          case 'uploadConversationE2eePreKeysPilot': return keys.uploadPreKeys('alice', data);
          default: throw new Error(`unexpected-call:${name}`);
        }
      },
    });
    const client = await createSignalProtocolClient({
      identity: { userId: 'alice', deviceId: 1 },
      adapters: { storage: inMemoryStore(), relay },
      protocol: { postQuantum: 'required', braid: 'required' },
      logger: { error() {} },
    });
    assert.equal(client.syncStatus, 'synced');
    const inventory = await keys.getInventory('alice');
    assert.ok(inventory.ecSignedPreKey);
    assert.ok(inventory.kemLastResortPreKey);
    assert.ok(inventory.ecOneTimePreKeyCount >= 10);
    assert.ok(inventory.kemOneTimePreKeyCount >= 10);
  });

test('two SDK clients encrypt and decrypt through the room-authorized opaque mailbox',
  { timeout: 60000 }, async () => {
    const db = createMemoryFirestore(), keys = createE2eeKeyService({ db });
    const mailbox = createE2eeMailboxService({ db });
    const roomId = 'room_0123456789abcdef';
    const users = ['alice', 'bob'];
    const relays = new Map();
    const clients = new Map();
    const deliveries = new Map();
    const acknowledgements = [];
    const saved = new Map(users.map(uid => [uid, new Map()]));
    let failBobStorageOnce = false;
    for (const uid of users) {
      const relay = createConversationE2eeRelay({ uid,
        watchInbox(_roomId, _recipientUid, onEnvelope) {
          deliveries.set(uid, onEnvelope);
          return () => deliveries.delete(uid);
        },
        call(name, data = {}) {
          switch (name) {
            case 'getConversationE2eePreKeyInventoryPilot': return keys.getInventory(uid);
            case 'registerConversationE2eeDevicePilot': return keys.registerPrimary(uid, data);
            case 'uploadConversationE2eePreKeysPilot': return keys.uploadPreKeys(uid, data);
            case 'getConversationE2eeDevicesPilot': return keys.getDevices(uid, data);
            case 'getConversationE2eeIdentityPilot': return keys.getIdentity(uid, data);
            case 'fetchConversationE2eePreKeyBundlePilot': return keys.fetchBundle(uid, data);
            case 'sendConversationE2eeEnvelopePilot': return mailbox.send(uid, data);
            case 'acknowledgeConversationE2eeEnvelopePilot':
              assert.ok(saved.get(uid).has(data.messageId), 'local content must be saved before ACK');
              acknowledgements.push({ uid, data }); return mailbox.acknowledge(uid, data);
            default: throw new Error(`unexpected-call:${name}`);
          }
        },
      });
      relays.set(uid, relay);
      const client = await createSignalProtocolClient({
        identity: { userId: uid, deviceId: 1 }, adapters: { storage: inMemoryStore(), relay },
        protocol: { postQuantum: 'required', braid: 'required' },
        deliveryReceipts: 'off',
        logger: { error() {} },
      });
      assert.equal(client.syncStatus, 'synced');
      clients.set(uid, client);
    }
    db.seed(`conversation_sessions/${roomId}`, { schemaVersion: 2,
      encryptionMode: 'e2ee-v1', status: 'active', participants: users,
      endsAtMs: Date.now() + 900000, messageCount: 0, textMessageSenders: [] });
    for (const uid of users)
      db.seed(`conversation_memberships/${uid}`, { uid, roomId, status: 'active' });
    const room = { roomId, participants: users, encryptionMode: 'e2ee-v1' };
    const sessions = new Map();
    const rendered = new Map();
    for (const uid of users) {
      sessions.set(uid, await openEncryptedConversation({ uid, room,
        localCrypto: { client: clients.get(uid), relay: relays.get(uid), transportReady: true,
          contentStore: {
            async put(_roomId, id, message) {
              if (uid === 'bob' && failBobStorageOnce) {
                failBobStorageOnce = false; throw new Error('simulated-local-storage-failure');
              }
              saved.get(uid).set(id, { ...message, id });
            },
            async list() { return [...saved.get(uid).values()]; },
          } },
        onMessages: messages => rendered.set(uid, messages),
      }));
    }
    const sent = await sessions.get('alice').send('Salut criptat');
    const stored = db.list(`conversation_sessions/${roomId}/e2ee_envelopes`);
    assert.equal(stored.length, 1);
    assert.equal(sent.messageId, stored[0].data.id);
    assert.ok(!JSON.stringify(stored).includes('Salut criptat'));
    const envelope = { ...stored[0].data,
      serverTimestamp: stored[0].data.createdAtMs };
    failBobStorageOnce = true;
    await assert.rejects(deliveries.get('bob')(envelope), /simulated-local-storage-failure/);
    assert.equal(acknowledgements.length, 0);
    assert.equal(db.list(`conversation_sessions/${roomId}/e2ee_envelopes`).length, 1);
    await deliveries.get('bob')(envelope);
    assert.deepEqual(rendered.get('bob').map(message => message.body), ['Salut criptat']);
    assert.deepEqual(rendered.get('alice').map(message => message.body), ['Salut criptat']);
    assert.equal(acknowledgements.length, 1);
    assert.equal(db.list(`conversation_sessions/${roomId}/e2ee_envelopes`).length, 0);
    for (const session of sessions.values()) session.close();
  });
