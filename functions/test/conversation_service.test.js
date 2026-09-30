'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createConversationService } = require('../conversation.service');
const { MAX_MESSAGES_PER_MINUTE, QUEUE_LEASE_MS } = require('../conversation.logic');
const id = value => `operation_${String(value).padStart(16, '0')}`;
function setup(start = 1000000) {
  const db = createMemoryFirestore();
  let time = start, counter = 0;
  const service = createConversationService({ db, now: () => time, newId: () => id(`room${++counter}`) });
  const request = (value, durationMinutes = 15) => ({ requestId: id(value), durationMinutes });
  const match = (uid, value = uid, duration = 15) => service.match(uid, request(value, duration));
  const send = (uid, roomId, value = 'message', text = 'Salut!') => service.send(uid, { roomId, messageId: id(value), text });
  const pair = async () => { await match('alice'); return match('bob'); };
  return { db, service, request, match, send, pair, advance: ms => { time += ms; }, get time() { return time; } };
}
const rejects = (promise, code, reason) => assert.rejects(promise, error => error.code === code && (!reason || error.reason === reason));

test('simultaneous arrivals create one shared room, no duplicate reservation', async () => {
  const s = setup();
  await Promise.all([s.match('alice'), s.match('bob'), s.match('carol')]);
  const rooms = s.db.list('conversation_sessions');
  assert.equal(rooms.length, 1);
  assert.equal(new Set(rooms[0].data.participants).size, 2);
  assert.equal(s.db.list('conversation_memberships').filter(row => row.data.status === 'active').length, 2);
  assert.equal(s.db.list('conversation_match_pools/15/members').length, 1);
  assert.ok(s.db.retryCount > 0, 'conflicts exercise retries');
});
test('two tabs for one user cannot join two pools or two rooms', async () => {
  const s = setup();
  const results = await Promise.allSettled([s.match('alice', 'tab1', 15), s.match('alice', 'tab2', 30)]);
  assert.equal(results.filter(row => row.status === 'fulfilled').length, 1);
  assert.equal(s.db.list('conversation_match_pools/15/members').length + s.db.list('conversation_match_pools/30/members').length, 1);
  const joined = await s.match('bob', 'bob', s.db.read('conversation_memberships/alice').durationMinutes);
  const resumed = await s.match('alice', 'third-tab', 45);
  assert.equal(resumed.roomId, joined.roomId);
  assert.equal(s.db.list('conversation_sessions').length, 1);
});
test('different durations stay separate; both participants resume the same server timer', async () => {
  const s = setup();
  await s.match('carol', 'carol', 30);
  const room = await s.pair();
  const a = await s.service.resume('alice'), b = await s.service.resume('bob');
  assert.equal(a.roomId, b.roomId);
  assert.equal(a.room.startedAtMs, s.time);
  assert.equal(a.room.endsAtMs, s.time + 15 * 60000);
  assert.deepEqual(a.room, room.room);
  assert.equal((await s.service.resume('carol')).status, 'queued');
});
test('cancel-before-start tombstone prevents a delayed request from resurrecting search', async () => {
  const s = setup();
  await s.service.cancel('alice', { requestId: id('alice') });
  assert.equal((await s.match('alice')).status, 'cancelled');
  assert.equal(s.db.list('conversation_match_pools/15/members').length, 0);
  assert.equal((await s.match('alice', 'new-search')).status, 'queued');
  assert.equal((await s.service.cancel('alice', { requestId: id('alice') })).status, 'queued');
});
test('concurrent cancel and match leave no active reservation for a cancelled request', async () => {
  const s = setup();
  await s.match('alice');
  await Promise.all([s.match('bob'), s.service.cancel('alice', { requestId: id('alice') })]);
  assert.ok(['cancelled', 'ended'].includes((await s.service.resume('alice')).status));
  assert.equal(s.db.list('conversation_sessions').filter(row => row.data.status === 'active').length, 0);
});
test('an old cancel cannot end a newly matched session', async () => {
  const s = setup();
  await s.service.cancel('alice', { requestId: id('old-search') });
  const room = await s.pair();
  const result = await s.service.cancel('alice', { requestId: id('old-search') });
  assert.equal(result.status, 'active');
  assert.equal(result.room.roomId, room.roomId);
  assert.equal(s.db.read(`conversation_sessions/${room.roomId}`).status, 'active');
});
test('queue lease expires and the same request cannot restart it', async () => {
  const s = setup();
  await s.match('alice');
  s.advance(QUEUE_LEASE_MS + 1);
  assert.equal((await s.match('alice')).status, 'expired');
  assert.equal((await s.service.resume('alice')).status, 'expired');
  assert.equal((await s.match('bob')).status, 'queued');
  assert.equal(s.db.list('conversation_sessions').length, 0);
});
test('matching cleans expired candidates without matching an absent user', async () => {
  const s = setup();
  await s.match('alice'); s.advance(QUEUE_LEASE_MS + 1);
  await s.match('bob');
  assert.equal(s.db.read('conversation_memberships/alice').status, 'expired');
  assert.deepEqual(s.db.list('conversation_match_pools/15/members').map(row => row.data.uid), ['bob']);
});
test('persistent blocks in either direction and inactive accounts are excluded', async () => {
  for (const [blockerId, blockedId] of [['alice', 'bob'], ['bob', 'alice']]) {
    const s = setup(); s.db.seed('user_blocks/test', { blockerId, blockedId });
    await s.match('alice'); await s.match('bob');
    assert.equal(s.db.list('conversation_sessions').length, 0);
    assert.equal((await s.match('carol')).status, 'active');
  }
  const s = setup(); await s.match('alice');
  s.db.seed('user_account_lifecycle/alice', { status: 'deactivated' });
  assert.equal((await s.match('bob')).status, 'queued');
  await rejects(s.match('alice'), 'failed-precondition', 'account-inactive');
});
test('nonparticipants cannot send, end or moderate; unsupported messages cannot masquerade as events', async () => {
  const s = setup(), room = await s.pair();
  await rejects(s.send('mallory', room.roomId), 'permission-denied');
  await rejects(s.service.end('mallory', { roomId: room.roomId }), 'permission-denied');
  await rejects(s.service.moderate('mallory', { roomId: room.roomId, operationId: id('block'), action: 'block' }), 'permission-denied');
  await rejects(s.service.send('alice', { roomId: room.roomId, messageId: id('forged'), kind: 'game-result', text: 'Won!' }), 'invalid-argument');
  await rejects(s.match('alice', 'bad', 99), 'invalid-argument');
  await rejects(s.service.match('alice', null), 'invalid-argument');
});
test('concurrent sends with one stable id produce exactly one message, event and counter increment', async () => {
  const s = setup(100), room = await s.pair();
  const results = await Promise.all([s.send('alice', room.roomId), s.send('alice', room.roomId)]);
  assert.equal(results.filter(row => row.duplicate).length, 1);
  assert.equal(s.db.list(`conversation_sessions/${room.roomId}/messages`).length, 1);
  assert.equal(s.db.list(`conversation_sessions/${room.roomId}/events`).filter(row => row.data.type === 'message_confirmed').length, 1);
  assert.equal(s.db.read(`conversation_sessions/${room.roomId}`).messageCount, 1);
  assert.equal(s.db.read('conversation_memberships/alice').messageWindowStartedAtMs, 100);
  await rejects(s.send('alice', room.roomId, 'message', 'different'), 'already-exists');
  s.advance(15 * 60000 + 1);
  assert.equal((await s.send('alice', room.roomId)).duplicate, true);
});
test('new messages after expiry close both memberships and create one terminal event', async () => {
  const s = setup(), room = await s.pair(); s.advance(15 * 60000 + 1);
  const result = await s.send('alice', room.roomId);
  assert.equal(result.accepted, false);
  assert.equal(result.room.endReason, 'expired');
  assert.equal(result.room.endedAtMs, room.room.endsAtMs);
  assert.equal((await s.service.resume('bob')).status, 'ended');
  assert.equal(s.db.list(`conversation_sessions/${room.roomId}/messages`).length, 0);
  assert.equal(s.db.list(`conversation_sessions/${room.roomId}/events`).filter(row => row.data.type === 'session_ended').length, 1);
});
test('message rate limits do not reject an already confirmed retry and reset next minute', async () => {
  const s = setup(), room = await s.pair();
  await s.send('alice', room.roomId, 'first');
  s.db.seed('conversation_memberships/alice', { ...s.db.read('conversation_memberships/alice'), messageWindowCount: MAX_MESSAGES_PER_MINUTE });
  assert.equal((await s.send('alice', room.roomId, 'first')).duplicate, true);
  await rejects(s.send('alice', room.roomId, 'next'), 'resource-exhausted');
  s.advance(60000);
  assert.equal((await s.send('alice', room.roomId, 'next')).accepted, true);
});
test('concurrent endings are idempotent and a late ending cannot overwrite a newer session', async () => {
  const s = setup(), old = await s.pair();
  await Promise.all(['alice', 'bob'].map(uid => s.service.end(uid, { roomId: old.roomId })));
  assert.equal(s.db.list(`conversation_sessions/${old.roomId}/events`).filter(row => row.data.type === 'session_ended').length, 1);
  await s.match('alice', 'new-alice'); const current = await s.match('carol');
  await s.service.end('alice', { roomId: old.roomId });
  assert.equal(s.db.read('conversation_memberships/alice').roomId, current.roomId);
  assert.equal(s.db.read('conversation_memberships/alice').status, 'active');
});
test('blocks and reports are persistent, attributed to the authenticated actor and idempotent', async () => {
  for (const action of ['block', 'report']) {
    const s = setup(), room = await s.pair();
    const input = { roomId: room.roomId, operationId: id('moderation'), action, ...(action === 'report' ? { reason: 'spam' } : {}) };
    assert.equal((await s.service.moderate('alice', input)).duplicate, false);
    assert.equal((await s.service.moderate('alice', input)).duplicate, true);
    assert.equal((await s.service.resume('bob')).status, 'ended');
    const docs = s.db.list(action === 'block' ? 'user_blocks' : 'conversation_reports');
    assert.equal(docs.length, 1);
    assert.equal(docs[0].data[action === 'block' ? 'blockerId' : 'uid'], 'alice');
    if (action === 'block') {
      await s.match('alice', 'new-alice'); await s.match('bob', 'new-bob');
      assert.equal(s.db.list('conversation_sessions').filter(row => row.data.status === 'active').length, 0);
    }
  }
});
test('a restriction closes active or queued v2 state and is safe to repeat', async () => {
  const s = setup(), room = await s.pair();
  s.db.seed('user_account_lifecycle/alice', { status: 'pending_deletion' });
  assert.equal(await s.service.restrictAccount('alice'), 1);
  assert.equal(await s.service.restrictAccount('alice'), 0);
  assert.equal(s.db.read(`conversation_sessions/${room.roomId}`).endReason, 'account-inactive');
  await s.match('carol');
  await s.service.restrictAccount('carol');
  assert.equal(s.db.list('conversation_match_pools/15/members').length, 0);
  assert.equal((await s.service.resume('carol')).status, 'cancelled');
});
test('a partner restriction or a later block prevents messages even before administrative cleanup', async () => {
  for (const blocked of [false, true]) {
    const s = setup(), room = await s.pair();
    if (blocked) s.db.seed('user_blocks/late', { blockerId: 'bob', blockedId: 'alice' });
    else s.db.seed('user_account_lifecycle/bob', { status: 'processing_deletion' });
    assert.equal((await s.send('alice', room.roomId)).accepted, false);
    assert.equal((await s.service.resume('bob').catch(error => ({ status: error.reason }))).status, blocked ? 'ended' : 'account-inactive');
  }
});
test('deletion of an ended shared archive does not trap the remaining participant', async () => {
  const s = setup(), room = await s.pair();
  await s.service.restrictAccount('alice');
  await s.db.runTransaction(async tx => tx.delete(s.db.doc(`conversation_sessions/${room.roomId}`)));
  const resumed = await s.service.resume('bob');
  assert.equal(resumed.status, 'ended');
  assert.equal(resumed.roomId, null);
  assert.equal((await s.match('bob', 'next-search')).status, 'queued');
});
test('recovery repairs a stale membership without changing an already-ended room', async () => {
  const s = setup(), room = await s.pair();
  const member = s.db.read('conversation_memberships/alice');
  await s.service.end('bob', { roomId: room.roomId });
  s.db.seed('conversation_memberships/alice', member);
  assert.equal((await s.service.resume('alice')).status, 'ended');
  assert.equal(s.db.read('conversation_memberships/alice').status, 'ended');
  assert.equal(s.db.read(`conversation_sessions/${room.roomId}`).endReason, 'left');
});
test('an untrusted senderId payload never changes the stored message author', async () => {
  const s = setup(), room = await s.pair();
  const result = await s.service.send('alice', { roomId: room.roomId, messageId: id('forged-author'), senderId: 'bob', text: 'Salut!', createdAtMs: 0 });
  assert.equal(result.message.senderId, 'alice');
  assert.equal(result.message.createdAtMs, s.time);
});
test('cancelled and expired request ids stay terminal after several newer searches', async () => {
  const s = setup();
  await s.service.cancel('alice', { requestId: id('cancelled-A') });
  await s.match('alice', 'expired-B'); s.advance(QUEUE_LEASE_MS + 1);
  await s.service.resume('alice');
  await s.match('alice', 'cancelled-C');
  await s.service.cancel('alice', { requestId: id('cancelled-C') });
  assert.equal((await s.match('alice', 'cancelled-A')).status, 'cancelled');
  assert.equal((await s.match('alice', 'expired-B')).status, 'expired');
  assert.equal(s.db.list('conversation_match_pools/15/members').length, 0);
});
test('ended request ids cannot resurrect after a later ended session', async () => {
  const s = setup(), first = await s.pair();
  await s.service.end('alice', { roomId: first.roomId });
  await s.match('alice', 'second-alice'); const second = await s.match('carol');
  await s.service.end('carol', { roomId: second.roomId });
  assert.equal((await s.match('alice')).status, 'ended');
  assert.equal(s.db.list('conversation_match_pools/15/members').length, 0);
  assert.equal(s.db.list('conversation_sessions').length, 2);
});
test('one request id cannot change duration and a second tab cannot replace a live search', async () => {
  const s = setup(); await s.match('alice');
  await rejects(s.match('alice', 'alice', 30), 'already-exists', 'request-id-reused');
  await rejects(s.match('alice', 'second-tab', 15), 'failed-precondition', 'already-queued');
  assert.equal(s.db.read('conversation_memberships/alice').requestId, id('alice'));
});
