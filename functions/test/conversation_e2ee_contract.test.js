'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ConversationError } = require('../conversation.logic');
const { requireE2eePilotAccess } = require('../conversation.e2ee.pilot');

const source = fs.readFileSync(path.join(__dirname, '../conversation.e2ee.functions.js'), 'utf8');

function wrapper({ v2 = true, e2ee = ['alice', 'bob'], failAction = null } = {}) {
  const calls = [], options = [], access = [];
  class HttpsError extends Error {
    constructor(code, message, details) { super(message); this.code = code; this.details = details; }
  }
  const db = {};
  const keyActions = ['registerPrimary', 'uploadPreKeys', 'getInventory', 'getDevices',
    'getIdentity', 'fetchBundle'];
  const mailboxActions = ['send', 'acknowledge'];
  const service = actions => Object.fromEntries(actions.map(action => [action, async (uid, input) => {
    calls.push({ action, uid, input });
    if (failAction) throw failAction;
    return { action, uid };
  }]));
  const module = { exports: {} };
  const modules = {
    'firebase-functions/v2/https': { HttpsError, onCall: (config, handler) => {
      options.push(config); return handler;
    } },
    'firebase-admin/firestore': { getFirestore: () => db },
    'firebase-functions': { logger: { error() {} } },
    './conversation.logic': require('../conversation.logic'),
    './conversation.pilot': { requireConversationAccess: async (_db, uid, globallyEnabled) => {
      access.push({ uid, globallyEnabled });
      if (!v2) throw new ConversationError('failed-precondition', 'conversation-v2-disabled');
    } },
    './conversation.e2ee.pilot': { requireE2eePilotAccess: async (_db, uid) => {
      access.push({ uid, e2ee: true });
      if (!e2ee.includes(uid))
        throw new ConversationError('failed-precondition', 'conversation-e2ee-pilot-disabled');
    } },
    './conversation.e2ee.keys': { createE2eeKeyService: () => service(keyActions) },
    './conversation.e2ee.service': { createE2eeMailboxService: () => service(mailboxActions) },
    './conversation.service': { createConversationService: () => service(['matchE2ee']) },
  };
  vm.runInNewContext(source, { module, require: name => {
    if (!(name in modules)) throw new Error(`Unexpected dependency: ${name}`);
    return modules[name];
  } });
  return { api: module.exports, calls, options, access };
}

test('all nine E2EE callables are App Check enforced and require both pilot grants', async () => {
  const w = wrapper({ v2: false });
  assert.equal(Object.keys(w.api).length, 9);
  assert.ok(w.options.every(option => option.enforceAppCheck === true));
  for (const handler of Object.values(w.api)) {
    await assert.rejects(handler({ auth: { uid: 'alice' }, data: {} }),
      error => error.details?.reason === 'conversation-v2-disabled');
    await assert.rejects(handler({ data: { uid: 'alice' } }),
      error => error.code === 'unauthenticated');
  }
  assert.equal(w.calls.length, 0);
  assert.ok(w.access.every(item => item.globallyEnabled === false));
  const withoutE2ee = wrapper({ e2ee: [] });
  await assert.rejects(withoutE2ee.api.registerConversationE2eeDevicePilot({ auth: { uid: 'alice' } }),
    error => error.details?.reason === 'conversation-e2ee-pilot-disabled');
  assert.equal(withoutE2ee.calls.length, 0);
});

test('peer-facing operations require the peer grant; identity is always the authenticated UID', async () => {
  const w = wrapper({ e2ee: ['alice'] });
  await assert.rejects(w.api.fetchConversationE2eePreKeyBundlePilot({
    auth: { uid: 'alice' }, data: { targetUid: 'bob', roomId: 'room-1234567890123456' },
  }), error => error.details?.reason === 'conversation-e2ee-pilot-disabled');
  await assert.rejects(w.api.sendConversationE2eeEnvelopePilot({
    auth: { uid: 'alice' }, data: { envelope: { targetUserId: 'bob' } },
  }), error => error.details?.reason === 'conversation-e2ee-pilot-disabled');
  assert.equal(w.calls.length, 0);
  const allowed = wrapper();
  const result = await allowed.api.getConversationE2eeDevicesPilot({
    auth: { uid: 'alice' }, data: { uid: 'mallory', targetUid: 'bob' },
  });
  assert.equal(result.uid, 'alice');
  assert.deepEqual(allowed.access.map(item => item.uid), ['alice', 'alice', 'bob']);
  assert.equal(allowed.calls[0].uid, 'alice');
});

test('unexpected errors do not leak key material through callable responses', async () => {
  const w = wrapper({ failAction: new Error('private key material') });
  await assert.rejects(w.api.uploadConversationE2eePreKeysPilot({
    auth: { uid: 'alice' }, data: { keys: [] },
  }), error => error.code === 'internal' && !error.message.includes('private key material'));
});

test('server-owned E2EE grant expires and is UID-bound', async () => {
  const now = Date.now();
  let record = { schemaVersion: 1, uid: 'alice', enabled: true, expiresAtMs: now + 60000 };
  const db = { doc: () => ({ get: async () => ({ data: () => record }) }) };
  await assert.doesNotReject(requireE2eePilotAccess(db, 'alice', now));
  await assert.rejects(requireE2eePilotAccess(db, 'bob', now),
    error => error.reason === 'conversation-e2ee-pilot-disabled');
  record = { ...record, expiresAtMs: now - 1 };
  await assert.rejects(requireE2eePilotAccess(db, 'alice', now),
    error => error.reason === 'conversation-e2ee-pilot-disabled');
});
