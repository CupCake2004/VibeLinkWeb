'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { TOPICS, detectTopics, projectTrending } = require('../trending.logic');
const { createTrendingHandler, updateTrendingOnLegacyMessage, updateTrendingOnV2Message } = require('../trending.functions');

function fixture() {
  const values = new Map();
  return {
    values,
    db: {
      doc(path) { return { path }; },
      async runTransaction(work) {
        const writes = [];
        const tx = {
          async get(ref) { const value = values.get(ref.path);
            return { exists: value !== undefined, data: () => value }; },
          create(ref, value) { writes.push([ref.path, value]); },
          set(ref, value) { writes.push([ref.path, value]); },
        };
        await work(tx);
        for (const [path, value] of writes) values.set(path, value);
      },
    },
  };
}

test('catalog has 30 stable subjects and token-boundary matching in RO/EN', () => {
  assert.equal(TOPICS.length, 30);
  assert.equal(new Set(TOPICS.map(topic => topic.id)).size, 30);
  assert.equal(TOPICS.every(topic => typeof topic.labelEn === 'string' && topic.labelEn.length > 0), true);
  assert.deepEqual(detectTopics('Mergem la un concert și bem o cafea?'), ['music', 'coffee']);
  assert.deepEqual(detectTopics('I like a concert and a coffee.'), ['music', 'coffee']);
  assert.deepEqual(detectTopics('Am programare la dentist.'), []);
  assert.deepEqual(detectTopics('O plimbare prin pădure.'), ['nature', 'walks']);
  assert.deepEqual(projectTrending({ music: 2 }), []);
  assert.equal(projectTrending({ music: 3 })[0].rooms, 3);
  assert.equal(projectTrending({ music: 3 })[0].labelEn, 'Music');
});

test('Firestore triggers follow the real legacy and V2 message collections', () => {
  assert.equal(updateTrendingOnLegacyMessage.__endpoint.eventTrigger.eventFilterPathPatterns.document,
    'chat_rooms/{roomId}/messages/{messageId}');
  assert.equal(updateTrendingOnV2Message.__endpoint.eventTrigger.eventFilterPathPatterns.document,
    'conversation_sessions/{roomId}/messages/{messageId}');
});

test('one active legacy room contributes only once per topic/day', async () => {
  const { db, values } = fixture();
  values.set('chat_rooms/r1', { status: 'active', user1: 'a', user2: 'b' });
  const now = Date.parse('2026-10-08T14:00:00Z');
  const handler = createTrendingHandler({ db, now: () => now });
  const event = (text, messageId = 'm1', senderId = 'a') => ({ params: { roomId: 'r1', messageId },
    data: { after: { data: () => ({ kind: 'text', senderId, text,
      createdAt: { toMillis: () => now } }) } } });
  await handler(event('Concertul a fost minunat.'), 'chat_rooms');
  await handler(event('Un alt concert.', 'm2'), 'chat_rooms');
  await handler(event('Concert', 'm3', 'outsider'), 'chat_rooms');
  assert.equal(values.get('trending_daily/2026-10-08').counts.music, 1);
  assert.deepEqual(values.get('app_data/trending').topics, []);
  for (const id of ['r2', 'r3']) {
    values.set(`chat_rooms/${id}`, { status: 'active', user1: 'a', user2: 'b' });
    await handler({ ...event('Concert'), params: { roomId: id, messageId: 'm1' } }, 'chat_rooms');
  }
  assert.equal(values.get('app_data/trending').topics[0].rooms, 3);
});

test('system prompts and unconfirmed rooms do not shape Trending', async () => {
  const { db, values } = fixture();
  values.set('chat_rooms/r1', { status: 'waiting', user1: 'a', user2: null });
  const now = Date.parse('2026-10-08T14:00:00Z');
  const handler = createTrendingHandler({ db, now: () => now });
  for (const kind of ['conversation_prompt', 'text']) {
    await handler({ params: { roomId: 'r1', messageId: kind }, data: { after: { data: () => ({ kind,
      senderId: 'a', text: 'music', createdAt: { toMillis: () => now } }) } } }, 'chat_rooms');
  }
  assert.equal(values.has('app_data/trending'), false);
});

test('V2 edits and deletes retract topics, even with duplicate or out-of-order events', async () => {
  const { db, values } = fixture();
  const now = Date.parse('2026-10-08T14:00:00Z');
  const handler = createTrendingHandler({ db, now: () => now });
  const event = (roomId, messageId, revision, text, deletedAtMs = null) => ({
    params: { roomId, messageId }, data: { after: { data: () => ({
      kind: 'text', senderId: 'a', revision, text, deletedAtMs, createdAtMs: now,
    }) } },
  });
  for (const roomId of ['r1', 'r2', 'r3']) {
    values.set(`conversation_sessions/${roomId}`, { status: 'active', participants: ['a', 'b'] });
    await handler(event(roomId, 'm1', 1, 'concert'), 'conversation_sessions');
  }
  assert.equal(values.get('app_data/trending').topics[0].rooms, 3);
  await handler(event('r1', 'm1', 2, 'coffee'), 'conversation_sessions');
  assert.deepEqual(values.get('app_data/trending').topics, []);
  assert.equal(values.get('trending_daily/2026-10-08').counts.music, 2);
  assert.equal(values.get('trending_daily/2026-10-08').counts.coffee, 1);
  await handler(event('r1', 'm1', 2, 'coffee'), 'conversation_sessions');
  await handler(event('r1', 'm1', 1, 'concert'), 'conversation_sessions');
  assert.equal(values.get('trending_daily/2026-10-08').counts.coffee, 1);
  await handler(event('r1', 'm1', 3, '', now), 'conversation_sessions');
  assert.equal(values.get('trending_daily/2026-10-08').counts.coffee, 0);
});

test('a room counted across legacy and V2 sources is still one room', async () => {
  const { db, values } = fixture();
  const now = Date.parse('2026-10-08T14:00:00Z');
  values.set('chat_rooms/r1', { status: 'active', user1: 'a', user2: 'b' });
  values.set('conversation_sessions/r1', { status: 'active', participants: ['a', 'b'] });
  const handler = createTrendingHandler({ db, now: () => now });
  const data = (message, revision = 1) => ({ params: { roomId: 'r1', messageId: message },
    data: { after: { data: () => ({ kind: 'text', senderId: 'a', text: 'music',
      createdAtMs: now, revision }) } } });
  await handler(data('legacy'), 'chat_rooms');
  await handler(data('v2'), 'conversation_sessions');
  assert.equal(values.get('trending_daily/2026-10-08').counts.music, 1);
});
