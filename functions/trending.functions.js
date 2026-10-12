'use strict';

const crypto = require('node:crypto');
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const { logger } = require('firebase-functions');
const { getFirestore } = require('firebase-admin/firestore');
const { detectTopics, projectTrending } = require('./trending.logic');

const DAY_MS = 24 * 60 * 60 * 1000;
const hash = value => crypto.createHash('sha256').update(value).digest('hex');

function timestampMs(message) {
  if (Number.isSafeInteger(message?.createdAtMs)) return message.createdAtMs;
  return message?.createdAt?.toMillis?.() ?? NaN;
}

function snapshotData(snapshot) {
  return snapshot?.exists === false ? null : snapshot?.data?.() || null;
}

function createTrendingHandler({ db, now = Date.now }) {
  return async ({ data, params }, source) => {
    if (!data || !params?.roomId || !params?.messageId) return;
    const message = snapshotData(data.after);
    if (!message || message.kind !== 'text' || message.isSystem ||
        typeof message.senderId !== 'string') return;
    const createdAtMs = timestampMs(message), currentMs = now();
    if (!Number.isFinite(createdAtMs) || createdAtMs > currentMs + 60000 ||
        createdAtMs < currentMs - DAY_MS) return;
    const day = new Date(createdAtMs).toISOString().slice(0, 10);
    // A message can be edited or deleted while the room is active. The state
    // keeps only topic IDs, never message text, and makes retries/order harmless.
    const revision = source === 'conversation_sessions' ? message.revision : 1;
    if (!Number.isSafeInteger(revision) || revision < 1) return;
    const topics = message.deletedAtMs != null ? [] : detectTopics(message.text);
    const roomDigest = hash(params.roomId);
    const stateId = hash(`${source}:${params.roomId}:${params.messageId}`);
    const stateRef = db.doc(`trending_message_states/${stateId}`);
    const roomRef = db.doc(`${source}/${params.roomId}`);
    const dayRef = db.doc(`trending_daily/${day}`);
    const publishedRef = db.doc('app_data/trending');

    await db.runTransaction(async tx => {
      const [roomSnap, stateSnap, daySnap] = await Promise.all([
        tx.get(roomRef), tx.get(stateRef), tx.get(dayRef),
      ]);
      const room = roomSnap.data(), previous = stateSnap.data();
      const members = source === 'chat_rooms' ? [room?.user1, room?.user2] : room?.participants;
      if (!room || !['active', 'ended'].includes(room.status) ||
          !Array.isArray(members) || members.length !== 2 ||
          !members.every(uid => typeof uid === 'string' && uid.length > 0) ||
          !members.includes(message.senderId) || revision <= (previous?.revision || 0)) return;
      if (previous && (previous.day !== day || previous.roomDigest !== roomDigest ||
          !Array.isArray(previous.topics))) return;

      const oldTopics = new Set(previous?.topics || []), newTopics = new Set(topics);
      const changes = [...new Set([...oldTopics, ...newTopics])]
        .filter(topic => oldTopics.has(topic) !== newTopics.has(topic));
      const roomTopicRefs = changes.map(topic => ({ topic,
        ref: db.doc(`trending_room_topics/${hash(`${day}:${params.roomId}:${topic}`)}`) }));
      const roomTopicSnapshots = await Promise.all(roomTopicRefs.map(({ ref }) => tx.get(ref)));
      const counts = { ...(daySnap.data()?.counts || {}) };
      for (const [index, { topic, ref }] of roomTopicRefs.entries()) {
        const old = roomTopicSnapshots[index].data()?.messages || 0;
        if (!Number.isSafeInteger(old) || old < 0) throw new Error('invalid-trending-room-count');
        const next = old + (newTopics.has(topic) ? 1 : -1);
        if (next < 0) throw new Error('invalid-trending-message-transition');
        tx.set(ref, { schemaVersion: 1, day, roomDigest, topicId: topic,
          messages: next, updatedAtMs: currentMs });
        if (old === 0 && next > 0) counts[topic] = (counts[topic] || 0) + 1;
        if (old > 0 && next === 0) counts[topic] = Math.max(0, (counts[topic] || 0) - 1);
      }
      tx.set(stateRef, { schemaVersion: 1, roomDigest, day, revision, topics, updatedAtMs: currentMs });
      if (changes.length) {
        tx.set(dayRef, { schemaVersion: 1, day, counts, updatedAtMs: currentMs });
        if (day === new Date(currentMs).toISOString().slice(0, 10))
          tx.set(publishedRef, { schemaVersion: 2, day, topics: projectTrending(counts), updatedAtMs: currentMs });
      }
    });
  };
}

function exportedHandler(source) {
  return async event => {
    try { await createTrendingHandler({ db: getFirestore() })(event, source); }
    catch (error) { logger.error('Trending aggregation failed', { source, code: error?.code || 'unknown' }); throw error; }
  };
}

const updateTrendingOnLegacyMessage = onDocumentWritten('chat_rooms/{roomId}/messages/{messageId}',
  exportedHandler('chat_rooms'));
const updateTrendingOnV2Message = onDocumentWritten('conversation_sessions/{roomId}/messages/{messageId}',
  exportedHandler('conversation_sessions'));

module.exports = { createTrendingHandler, updateTrendingOnLegacyMessage, updateTrendingOnV2Message };
