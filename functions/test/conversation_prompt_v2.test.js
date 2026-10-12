'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createConversationService } = require('../conversation.service');
const { SPARKS } = require('../conversation.pulse');
const id = value => `spark_${String(value).padStart(16, '0')}`;
async function setup() {
  const db = createMemoryFirestore();
  const service = createConversationService({ db, now: () => 1000000, newId: () => id('room') });
  await service.match('alice', { requestId: id('alice'), durationMinutes: 15 });
  const { roomId } = await service.match('bob', { requestId: id('bob'), durationMinutes: 15 });
  const send = (uid, promptId = SPARKS[0].id, language = 'ro') =>
    service.sendPrompt(uid, { roomId, promptId, language });
  return { db, service, roomId, send };
}
const rejects = (promise, code) => assert.rejects(promise, error => error.code === code);

test('the v2 starter prompts keep the existing Home catalog IDs and copy', async () => {
  const { PROMPT_BY_ID } = await import('../../frontend/home/conversation-catalog.mjs');
  for (const prompt of SPARKS) assert.deepEqual(prompt.text, PROMPT_BY_ID.get(prompt.id)?.text);
});

test('a Spark is an attributed catalog prompt, not a spontaneous message or analysis score', async () => {
  const s = await setup();
  const result = await s.send('alice');
  assert.equal(result.accepted, true);
  assert.equal(result.message.kind, 'conversation_prompt');
  assert.equal(result.message.text, SPARKS[0].text.ro);
  assert.equal(result.message.senderId, 'alice');
  const room = s.db.read(`conversation_sessions/${s.roomId}`);
  assert.equal(room.promptCount, 1);
  assert.equal(room.messageCount, 0);
  assert.equal(s.db.list(`conversation_sessions/${s.roomId}/events`).filter(row => row.data.type === 'prompt_sent').length, 1);
});

test('same prompt cannot be forged, sent twice by another user, or counted twice on retry', async () => {
  const s = await setup();
  await Promise.all([s.send('alice'), s.send('alice')]);
  assert.equal((await s.send('alice')).duplicate, true);
  await rejects(s.send('bob'), 'already-exists');
  assert.equal(s.db.read(`conversation_sessions/${s.roomId}`).promptCount, 1);
  assert.equal(s.db.list(`conversation_sessions/${s.roomId}/messages`).length, 1);
});

test('only active participants can send a prompt from the fixed deck', async () => {
  const s = await setup();
  await rejects(s.send('mallory'), 'permission-denied');
  await rejects(s.send('alice', 'fake-id'), 'invalid-argument');
  await rejects(s.send('alice', SPARKS[0].id, 'xx'), 'invalid-argument');
  await s.service.end('alice', { roomId: s.roomId });
  assert.equal((await s.send('bob')).accepted, false);
});
