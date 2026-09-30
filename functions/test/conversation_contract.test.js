'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const { ConversationError } = require('../conversation.logic');

function wrapper({ enabled = false, error = null } = {}) {
  const calls = [], options = [];
  let databaseCalls = 0;
  class HttpsError extends Error { constructor(code, message, details) { super(message); this.code = code; this.details = details; } }
  const module = { exports: {} };
  const service = Object.fromEntries(['overview', 'match', 'resume', 'cancel', 'send', 'end', 'moderate'].map(action => [action, async (...args) => {
    calls.push({ action, args }); if (error) throw error; return { action, uid: args[0] };
  }]));
  const modules = {
    'firebase-functions/v2/https': { HttpsError, onCall: (config, handler) => { options.push(config); return handler; } },
    'firebase-functions/params': { defineBoolean: (name, config) => {
      assert.equal(name, 'CONVERSATION_V2_ENABLED'); assert.equal(config.default, false); return { value: () => enabled };
    } },
    'firebase-admin/firestore': { getFirestore: () => { databaseCalls++; return {}; } },
    'firebase-functions': { logger: { error() {} } },
    './conversation.logic': require('../conversation.logic'),
    './conversation.service': { createConversationService: () => service },
  };
  vm.runInNewContext(read('functions/conversation.functions.js'), { module, require: name => {
    if (!modules[name]) throw new Error(`Unexpected dependency: ${name}`); return modules[name];
  } });
  return { api: module.exports, calls, options, get databaseCalls() { return databaseCalls; } };
}
test('all seven callable endpoints, including read-only coverage, are gated off and require App Check', async () => {
  const w = wrapper();
  assert.equal(Object.keys(w.api).length, 7);
  assert.ok(w.api.getConversationOverviewV2);
  assert.ok(w.options.every(option => option.enforceAppCheck === true));
  for (const handler of Object.values(w.api)) {
    await assert.rejects(handler({ auth: { uid: 'owner' }, data: {} }), error => error.details?.reason === 'conversation-v2-disabled');
    await assert.rejects(handler({ data: { uid: 'forged' } }), error => error.code === 'unauthenticated');
  }
  assert.equal(w.databaseCalls, 0);
  assert.equal(w.calls.length, 0);
});
test('callables derive every actor from authentication, not payload uid or senderId', async () => {
  const w = wrapper({ enabled: true });
  for (const handler of Object.values(w.api)) {
    assert.equal((await handler({ auth: { uid: 'alice' }, data: { uid: 'mallory', senderId: 'bob', serverNowMs: 1 } })).uid, 'alice');
  }
  assert.ok(w.calls.every(call => call.args[0] === 'alice'));
});
test('validation errors remain actionable but unexpected failures do not leak private details', async () => {
  const bad = wrapper({ enabled: true, error: new ConversationError('resource-exhausted', 'message-rate-limit') });
  await assert.rejects(bad.api.sendConversationMessageV2({ auth: { uid: 'alice' } }), error => error.code === 'resource-exhausted' && error.details.reason === 'message-rate-limit');
  const broken = wrapper({ enabled: true, error: new Error('private-message-content') });
  await assert.rejects(broken.api.sendConversationMessageV2({ auth: { uid: 'alice' } }), error => error.code === 'internal' && !error.message.includes('private-message-content'));
});
test('local rules define participant-only v2 reads and no client writes (source contract, not emulator proof)', () => {
  const rules = read('firestore.rules');
  const v2 = rules.slice(rules.indexOf('match /conversation_memberships/'), rules.indexOf('match /chat_rooms/'));
  assert.match(v2, /match \/conversation_sessions\/\{roomId\}/);
  assert.match(v2, /resource\.data\.participants\.hasAny\(\[request\.auth\.uid\]\)/);
  assert.match(v2, /match \/messages\/\{messageId\}[\s\S]*isConversationParticipant\(roomId\)/);
  assert.doesNotMatch(v2, /allow (?:create|update|delete).*if isAuthenticated/);
  assert.match(v2, /conversation_match_pools\/[\s\S]*allow read, write: if false/);
});
test('new attributed data is included in account export, deletion and lifecycle cleanup', () => {
  const index = read('functions/index.js'), deletion = read('functions/account_deletion.functions.js'), lifecycle = read('functions/account_lifecycle.functions.js');
  for (const collection of ['conversation_sessions', 'conversation_memberships', 'conversation_reports', 'conversation_match_pools']) {
    assert.ok(index.includes(collection), `missing export ${collection}`);
    assert.ok(deletion.includes(collection), `missing deletion ${collection}`);
  }
  assert.match(index, /\[\["events", events\], \["moderation", moderation\]\]/);
  assert.match(index, /query\.where\("actorUid", "==", uid\)/);
  for (const file of ['events-v2.json', 'my-moderation-v2.json', 'my-queue-v2.json']) assert.ok(index.includes(file));
  assert.match(lifecycle, /createConversationService\(\{ db: database \}\)\.restrictAccount\(uid\)/);
  assert.match(index, /Object\.assign\(exports, conversationFunctions\)/);
  // No premature UI cutover to unavailable functions, legacy routing stays operational.
  assert.ok(!read('frontend/home/chat.script.js').includes('sendConversationMessageV2'));
});
