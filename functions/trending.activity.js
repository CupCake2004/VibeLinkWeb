'use strict';

// Trending from what the server already knows (owner request 2026-12-18). Chat messages
// are end-to-end encrypted, so topics come from finished chat games instead: the server
// picks every A/B question, truth/dare challenge, shared mystery/story prompt and guess
// question from fixed decks (conversation.activities.decks.js). A room counts once per
// topic per day; Home shows topics seen in at least MIN_ROOMS rooms over the last
// WINDOW_DAYS days. Only topic ids and counts are stored and published: no message,
// person or room identifier.
const crypto = require('node:crypto');
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const { logger } = require('firebase-functions');
const { getFirestore } = require('firebase-admin/firestore');
const { decks, challenges, GUESS_FACTS } = require('./conversation.activities.decks');
const { detectTopics, projectTrending } = require('./trending.logic');

const DAY_MS = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 7, MIN_ROOMS = 3, LIMIT = 5;
const PUBLISHED = 'app_data/conversation_topics';
// Phase in which a round counts as played to the end.
const COMPLETE = Object.freeze({ ab: 'revealed', guess: 'revealed', 'truth-dare': 'done', mystery: 'done', story: 'done' });
// Guess questions are about the player; only the subject is counted.
const GUESS_TOPICS = Object.freeze({ music: ['music'], drink: ['coffee'], weekend: ['weekend'], place: ['travel'] });

const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const dayOf = ms => new Date(ms).toISOString().slice(0, 10);
const both = value => value && typeof value.ro === 'string' && typeof value.en === 'string' ? `${value.ro} . ${value.en}` : '';
const at = (list, index) => Array.isArray(list) && Number.isSafeInteger(index) && index >= 0 ? list[index % list.length] : null;

function roundText(round) {
  if (round.kind === 'ab') {
    const question = at(decks[round.mode], round.questionIndex);
    return question ? [both(question.prompt), ...question.options.map(both)].join(' . ') : '';
  }
  if (round.kind === 'mystery' || round.kind === 'story') return both(at(challenges[round.kind], round.questionIndex));
  if (round.kind === 'truth-dare') return both(at(challenges[round.challenge], round.questionIndex));
  return '';
}

function roundTopics(round) {
  if (round.kind === 'guess') return Object.hasOwn(GUESS_FACTS, round.factId) ? [...(GUESS_TOPICS[round.factId] || [])] : [];
  return detectTopics(roundText(round));
}

// The round that this write finished, if any (a replayed or unchanged write counts nothing).
function finishedRound(before, after) {
  const round = after?.round;
  if (!round || typeof round.id !== 'string' || COMPLETE[round.kind] !== round.phase) return null;
  const previous = before?.round;
  if (previous && previous.id === round.id && previous.phase === round.phase) return null;
  return round;
}

const snapshotData = snapshot => (snapshot?.exists === false ? null : snapshot?.data?.() || null);
const validCounts = value => Object.fromEntries(Object.entries(value || {})
  .filter(([key, count]) => typeof key === 'string' && Number.isSafeInteger(count) && count > 0));

function createActivityTrendingHandler({ db, now = Date.now }) {
  return async ({ data, params }) => {
    if (!params?.roomId) return;
    const round = finishedRound(snapshotData(data?.before), snapshotData(data?.after));
    if (!round) return;
    const topics = roundTopics(round);
    if (!topics.length) return;
    const currentMs = now(), day = dayOf(currentMs);
    const receiptRefs = topics.map(topic =>
      db.doc(`trending_room_topics/${hash(`activity:${day}:${params.roomId}:${topic}`)}`));
    const dayRefs = Array.from({ length: WINDOW_DAYS }, (_, index) =>
      db.doc(`trending_daily/${dayOf(currentMs - index * DAY_MS)}`));

    await db.runTransaction(async tx => {
      const [receipts, days] = await Promise.all([
        Promise.all(receiptRefs.map(ref => tx.get(ref))),
        Promise.all(dayRefs.map(ref => tx.get(ref))),
      ]);
      const fresh = topics.filter((_, index) => !receipts[index].exists);
      if (!fresh.length) return;
      const today = validCounts(days[0].data()?.counts);
      for (const topic of fresh) today[topic] = (today[topic] || 0) + 1;
      fresh.forEach(topic => tx.set(receiptRefs[topics.indexOf(topic)], {
        schemaVersion: 1, source: 'activity', day, topicId: topic, createdAtMs: currentMs,
        expiresAt: new Date(currentMs + (WINDOW_DAYS + 1) * DAY_MS),
      }));
      tx.set(dayRefs[0], { schemaVersion: 1, day, counts: today, updatedAtMs: currentMs });
      const total = { ...today };
      for (const snapshot of days.slice(1)) {
        for (const [topic, count] of Object.entries(validCounts(snapshot.data()?.counts))) total[topic] = (total[topic] || 0) + count;
      }
      tx.set(db.doc(PUBLISHED), { schemaVersion: 1, source: 'chat-games', windowDays: WINDOW_DAYS, minRooms: MIN_ROOMS,
        topics: projectTrending(total, { minRooms: MIN_ROOMS, limit: LIMIT }), updatedAtMs: currentMs });
    });
  };
}

const updateTrendingOnActivity = onDocumentWritten({ region: 'us-central1',
  document: 'conversation_sessions/{roomId}/product_activity/state',
  timeoutSeconds: 30, memory: '256MiB', maxInstances: 5 }, async event => {
  try { await createActivityTrendingHandler({ db: getFirestore() })(event); }
  catch (error) { logger.error('Activity trending aggregation failed', { code: error?.code || 'unknown' }); throw error; }
});

module.exports = { createActivityTrendingHandler, finishedRound, roundTopics, updateTrendingOnActivity,
  PUBLISHED, WINDOW_DAYS, MIN_ROOMS };
