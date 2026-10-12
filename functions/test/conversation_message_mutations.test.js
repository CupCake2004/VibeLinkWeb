'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createConversationService } = require('../conversation.service.js');

const roomId = 'room-000000000001';
const messageId = 'message-000000000001';
const editId = 'edit-000000000001';
const deleteId = 'delete-000000000001';

async function started() {
  const db = createMemoryFirestore();
  let time = 1000;
  const service = createConversationService({ db, now: () => time, newId: () => roomId });
  await service.match('alice', { requestId: 'request-000000000001', durationMinutes: 15 });
  await service.match('bob', { requestId: 'request-000000000002', durationMinutes: 15 });
  const input = { roomId, messageId, text: 'Salut!' };
  await service.send('alice', input);
  return { db, service, input, advance: () => { time += 1000; return time; } };
}

test('message edits are owner-bound, revisioned, idempotent and do not expose old text in events', async () => {
  const { db, service, input, advance } = await started();
  advance();
  const edit = { roomId, clientMessageId: messageId, operationId: editId, expectedRevision: 1, text: 'Bună!' };
  const first = await service.editMessage('alice', edit);
  assert.equal(first.revision, 2);
  assert.equal(first.duplicate, false);
  assert.equal((await service.editMessage('alice', edit)).duplicate, true);
  await assert.rejects(service.editMessage('alice', { ...edit, text: 'Alt text' }),
    error => error.reason === 'operation-id-reused');
  await assert.rejects(service.editMessage('bob', { ...edit, operationId: 'edit-000000000002' }),
    error => error.reason === 'message-not-found');
  await assert.rejects(service.editMessage('alice', { ...edit, operationId: 'edit-000000000003' }),
    error => error.reason === 'stale-message-revision');
  assert.equal((await service.send('alice', input)).duplicate, true);
  await assert.rejects(service.send('alice', { ...input, text: 'Diferit' }),
    error => error.reason === 'message-id-reused');

  const message = db.list(`conversation_sessions/${roomId}/messages`).find(item => item.data.kind === 'text').data;
  assert.equal(message.text, 'Bună!');
  assert.equal(message.revision, 2);
  assert.equal(message.originalTextDigest, undefined);
  assert.equal(db.read(`conversation_sessions/${roomId}`).messageCount, 1);
  assert.equal(db.read(`conversation_sessions/${roomId}`).contentRevision, 2);
  const event = db.list(`conversation_sessions/${roomId}/events`).find(item => item.data.type === 'message_edited').data;
  assert.equal(event.revision, 2);
  assert.doesNotMatch(JSON.stringify(event), /Salut|Bună|payloadDigest/);
});

test('deletion leaves a tombstone, invalidates content and is not counted twice on retry', async () => {
  const { db, service, advance } = await started();
  advance();
  await service.editMessage('alice', { roomId, clientMessageId: messageId, operationId: editId,
    expectedRevision: 1, text: 'Bună!' });
  advance();
  const deletion = { roomId, clientMessageId: messageId, operationId: deleteId, expectedRevision: 2 };
  assert.deepEqual({ revision: (await service.deleteMessage('alice', deletion)).revision,
    duplicate: (await service.deleteMessage('alice', deletion)).duplicate },
  { revision: 3, duplicate: true });
  const message = db.list(`conversation_sessions/${roomId}/messages`).find(item => item.data.kind === 'text').data;
  assert.equal(message.text, '');
  assert.equal(message.revision, 3);
  assert.equal(message.deletedAtMs, 3000);
  assert.equal(db.read(`conversation_sessions/${roomId}`).messageCount, 0);
  assert.equal(db.read(`conversation_sessions/${roomId}`).contentRevision, 3);
  await assert.rejects(service.editMessage('alice', { roomId, clientMessageId: messageId,
    operationId: 'edit-000000000004', expectedRevision: 3, text: 'Restored' }),
  error => error.reason === 'message-deleted');
  await service.end('alice', { roomId });
  const overview = await service.overview('alice');
  assert.equal(overview.coverage.completedSessions, 1);
  assert.equal(overview.coverage.confirmedMessages, 0);
  for (const uid of ['alice', 'bob']) {
    const source = db.read(`conversation_memberships/${uid}/analysis_sources/${roomId}`);
    assert.equal(source.messageCount, 0);
    assert.equal(source.contentRevision, 3);
  }
  assert.equal(db.list(`conversation_sessions/${roomId}/events`).filter(item => item.data.type === 'message_deleted').length, 1);
  assert.equal(db.list(`conversation_sessions/${roomId}/message_operations`).length, 3);
  assert.doesNotMatch(JSON.stringify(db.list(`conversation_sessions/${roomId}/message_operations`)), /Salut|Bună/);
});

test('a message cannot be changed after the room ends, and a concurrent stale edit loses', async () => {
  const { db, service } = await started();
  const operations = [
    { roomId, clientMessageId: messageId, operationId: 'edit-000000000005', expectedRevision: 1, text: 'A' },
    { roomId, clientMessageId: messageId, operationId: 'edit-000000000006', expectedRevision: 1, text: 'B' },
  ];
  const results = await Promise.allSettled(operations.map(input => service.editMessage('alice', input)));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter(result => result.status === 'rejected' &&
    result.reason.reason === 'stale-message-revision').length, 1);
  assert.ok(db.retryCount >= 1);
  await service.end('alice', { roomId });
  const afterEnd = await service.deleteMessage('alice', { roomId, clientMessageId: messageId,
    operationId: 'delete-000000000002', expectedRevision: 2 });
  assert.equal(afterEnd.accepted, false);
  assert.equal(afterEnd.reason, 'session-ended');
});

test('message mutations validate input and share a bounded per-minute mutation window', async () => {
  const { service } = await started();
  await assert.rejects(service.editMessage('alice', { roomId, messageId,
    operationId: editId, expectedRevision: 1, text: 'Wrong ID field' }),
  error => error.reason === 'invalid-operation-id');
  await assert.rejects(service.deleteMessage('alice', { roomId, clientMessageId: messageId,
    operationId: deleteId, expectedRevision: 1, text: 'unexpected' }),
  error => error.reason === 'invalid-message-mutation');
  await assert.rejects(service.editMessage('alice', { roomId, clientMessageId: messageId,
    operationId: editId, expectedRevision: 0, text: 'No' }),
  error => error.reason === 'invalid-message-revision');
  for (let index = 0; index < 120; index++) await service.editMessage('alice', {
    roomId, clientMessageId: messageId, operationId: `edit-${String(index).padStart(12, '0')}`,
    expectedRevision: index + 1, text: index % 2 ? 'Alternating B' : 'Alternating A',
  });
  await assert.rejects(service.editMessage('alice', { roomId, clientMessageId: messageId,
    operationId: 'edit-999999999999', expectedRevision: 121, text: 'Over limit' }),
  error => error.reason === 'message-rate-limit');
});

test('an unavailable partner ends the room before an edit can be accepted', async () => {
  const { db, service } = await started();
  db.seed('user_account_lifecycle/bob', { status: 'deactivated' });
  const result = await service.editMessage('alice', { roomId, clientMessageId: messageId,
    operationId: editId, expectedRevision: 1, text: 'Should not appear' });
  assert.equal(result.accepted, false);
  assert.equal(result.reason, 'session-ended');
  assert.equal(db.read(`conversation_sessions/${roomId}`).status, 'ended');
  assert.equal(db.list(`conversation_sessions/${roomId}/events`).filter(item => item.data.type === 'message_edited').length, 0);
});
