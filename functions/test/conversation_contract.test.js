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
  const service = Object.fromEntries(['overview', 'analysisPage', 'setAnalysisConsent', 'getDailyQuest', 'completeDailyQuest', 'match', 'resume', 'cancel', 'send', 'editMessage', 'deleteMessage', 'end', 'extend', 'moderate', 'pulseState', 'pulse', 'sendPrompt', 'guessState', 'guess'].map(action => [action, async (...args) => {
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
    './conversation.pilot': { requireConversationAccess: async (_db, _uid, globalEnabled) => {
      if (!globalEnabled) throw new ConversationError('failed-precondition', 'conversation-v2-disabled');
    } },
    './conversation.service': { createConversationService: () => service },
  };
  vm.runInNewContext(read('functions/conversation.functions.js'), { module, require: name => {
    if (!modules[name]) throw new Error(`Unexpected dependency: ${name}`); return modules[name];
  } });
  return { api: module.exports, calls, options, get databaseCalls() { return databaseCalls; } };
}
test('all nineteen callables require App Check and deny users without a V2 grant', async () => {
  const w = wrapper();
  assert.equal(Object.keys(w.api).length, 19);
  assert.ok(w.api.getConversationOverviewV2);
  assert.ok(w.api.getConversationAnalysisPageV2);
  assert.ok(w.api.editConversationMessageV2);
  assert.ok(w.api.deleteConversationMessageV2);
  assert.ok(w.api.completeConversationDailyQuestV2);
  assert.ok(w.api.getConversationDailyQuestV2);
  assert.ok(w.options.every(option => option.enforceAppCheck === true));
  for (const handler of Object.values(w.api)) {
    await assert.rejects(handler({ auth: { uid: 'owner' }, data: {} }), error => error.details?.reason === 'conversation-v2-disabled');
    await assert.rejects(handler({ data: { uid: 'forged' } }), error => error.code === 'unauthenticated');
  }
  assert.equal(w.databaseCalls, 19);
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
  assert.match(v2, /match \/message_operations\/\{operationId\}[\s\S]*allow read, write: if false/);
  assert.match(v2, /match \/analysis_meta\/\{metaId\}[\s\S]*allow read, write: if false/);
  assert.match(v2, /match \/pulses\/\{roundId\}[\s\S]*isConversationParticipant\(roomId\)/);
  assert.match(v2, /match \/pulse_answers\/\{answerId\}[\s\S]*allow read, write: if false/);
  assert.doesNotMatch(v2, /allow (?:create|update|delete).*if isAuthenticated/);
  assert.match(v2, /conversation_match_pools\/[\s\S]*allow read, write: if false/);
});
test('new attributed data is included in account export, deletion and lifecycle cleanup', () => {
  const index = read('functions/index.js'), deletion = read('functions/account_deletion.functions.js'), lifecycle = read('functions/account_lifecycle.functions.js');
  for (const collection of ['conversation_sessions', 'conversation_memberships', 'conversation_wallets', 'conversation_reports', 'conversation_match_pools', 'conversation_v2_pilots', 'conversation_e2ee_pilots', 'conversation_e2ee_accounts']) {
    assert.ok(index.includes(collection), `missing export ${collection}`);
    assert.ok(deletion.includes(collection), `missing deletion ${collection}`);
  }
  assert.match(index, /\["pulse_answers", pulseAnswers\]/);
  assert.match(index, /query\.where\("actorUid", "==", uid\)/);
  assert.match(index, /query\.where\("uid", "==", uid\)/);
  for (const file of ['events-v2.json', 'my-moderation-v2.json', 'my-queue-v2.json', 'pulses-v2.json', 'my-pulse-answers-v2.json']) assert.ok(index.includes(file));
  assert.match(index, /conversation_memberships\/\$\{uid\}\/analysis_sources/);
  assert.match(index, /conversations\/my-analysis-sources-v2\.json/);
  assert.match(index, /conversation_memberships\/\$\{uid\}\/analysis_meta\/index/);
  assert.match(index, /conversations\/my-analysis-meta-v2\.json/);
  assert.match(index, /conversations\/my-time-reservations-v2\.json/);
  assert.match(index, /\["extensions", extensions\]/);
  assert.match(index, /conversations\/extensions-v2\.json/);
  assert.match(index, /conversations\/my-time-quest-rewards-v2\.json/);
  assert.match(index, /\["message_operations", messageOperations\]/);
  assert.match(index, /conversations\/my-message-operations-v2\.json/);
  assert.match(index, /conversations\/my-public-e2ee-keys\.json/);
  assert.match(index, /conversations\/my-e2ee-envelopes-v1\.json/);
  assert.match(index, /conversations\/my-e2ee-send-operations-v1\.json/);
  assert.match(index, /conversation_match_pools\/\$\{duration\}\/e2ee_members\/\$\{uid\}/);
  assert.match(deletion, /conversation_match_pools\/\$\{duration\}\/e2ee_members\/\$\{uid\}/);
  assert.match(deletion, /DIRECT_USER_DOCUMENT_COLLECTIONS[\s\S]*?"conversation_memberships"/);
  assert.match(deletion, /recursiveDeleteReferences\(references\)/);
  assert.match(lifecycle, /createConversationService\(\{ db: database \}\)\.restrictAccount\(uid\)/);
  assert.match(index, /Object\.assign\(exports, conversationFunctions\)/);
  // No premature UI cutover to unavailable functions, legacy routing stays operational.
  assert.ok(!read('frontend/home/chat.script.js').includes('sendConversationMessageV2'));
});

test('Home loads V2 only for an explicit local pilot and does not preload its callable module', () => {
  const home = read('frontend/home/home.script.js');
  const pilot = read('frontend/app/conversation-pilot.mjs');
  const html = read('frontend/home/home.html');
  const v2 = read('frontend/home/chat-v2.script.js');
  assert.match(home, /CHAT_V2_UI_ENABLED\s*=\s*localConversationPilotRequested\(\)/);
  assert.match(pilot, /\['localhost', '127\.0\.0\.1'\]/);
  assert.match(home, /CHAT_V2_UI_ENABLED[\s\S]*await import\('\.\/chat-v2\.script\.js(?:\?v=[^']+)?'\)/);
  assert.match(html, /id="conversation-pulse-panel"[^>]*hidden/);
  assert.match(html, /id="menu-analysis-consent"[^>]*hidden disabled/);
  assert.match(html, /id="cancel-matchmaking-v2"[^>]*hidden/);
  assert.doesNotMatch(html, /fa-shield-halved/);
  assert.match(v2, /getConversationPulseV2/);
  assert.match(v2, /getConversationGuessV2/);
  assert.match(v2, /sendConversationPromptV2/);
  assert.match(v2, /setConversationAnalysisConsentV2/);
  assert.doesNotMatch(v2, /\b(?:addDoc|updateDoc|setDoc)\s*\(/);
});

test('legacy chat no longer pretends menu actions or silently submits a report', () => {
  const legacy = read('frontend/home/chat.script.js');
  const support = read('frontend/report_issue/report_issue.script.js');
  const html = read('frontend/home/home.html');
  assert.doesNotMatch(legacy, /mockAction|Utilizator blocat\.|Link-ul de invite copiat/);
  assert.match(legacy, /openSupport\(\{ tab: 'report_issue' \}\)/);
  assert.match(support, /vibelink:pending-chat-support/);
  assert.match(html, /id="menu-block"[^>]*hidden/);
  assert.doesNotMatch(html, /id="menu-ai"|id="menu-gif"|id="menu-invite"/);
});
