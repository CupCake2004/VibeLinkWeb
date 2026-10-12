import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadFactualOverview } from '../../frontend/analytics/analytics.factual.mjs';
import { parseOverview } from '../../frontend/analytics/analytics.model.mjs';
const require = createRequire(import.meta.url);
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createConversationService } = require('../conversation.service.js');

test('paged server facts feed Analytics without turning coverage into semantic scores', async () => {
  const db = createMemoryFirestore();
  for (let i = 0; i < 43; i++) {
    const roomId = `room-${String(i).padStart(12, '0')}`;
    db.seed(`conversation_memberships/alice/analysis_sources/${roomId}`,
      { schemaVersion: 1, source: 'conversation-service-v2', uid: 'alice', roomId,
        status: 'ended', endedAtMs: i, messageCount: 1, completedPulseCount: 1 });
  }
  const service = createConversationService({ db });
  const overview = await loadFactualOverview((cursor, generation) => service.analysisPage('alice', { cursor, generation }));
  const parsed = parseOverview(overview);
  assert.equal(parsed.coverage.completedSessions, 43);
  assert.equal(parsed.coverage.examinedSources, 43);
  assert.equal(parsed.coverage.window, 'confirmed-sessions');
  assert(parsed.dimensions.every(dimension => dimension.value === null));
});

test('a malformed server receipt fails Analytics instead of silently reducing lifetime totals', async () => {
  const db = createMemoryFirestore();
  const source = { schemaVersion: 1, source: 'conversation-service-v2', uid: 'alice',
    status: 'ended', messageCount: 1 };
  db.seed('conversation_memberships/alice/analysis_sources/room-000000000001',
    { ...source, roomId: 'room-000000000001', endedAtMs: 1 });
  db.seed('conversation_memberships/alice/analysis_sources/room-000000000002',
    { ...source, roomId: 'room-000000000002' });
  const service = createConversationService({ db });
  await assert.rejects(loadFactualOverview((cursor, generation) =>
    service.analysisPage('alice', { cursor, generation })), /invalid-factual-page/);
});

test('repeated cursors and partial history fail instead of showing misleading totals', async () => {
  const source = { roomId: 'room-123456789012', endedAtMs: 1000,
    messageCount: 0, completedPulseRounds: 0, sharedPulseChoices: 0,
    completedDiscoveryRounds: 0, firstTryDiscoveries: 0, afterHintDiscoveries: 0 };
  const page = { schemaVersion: 2, source: 'conversation-service-v2', window: 'page',
    generation: 0, examinedSources: 1, sources: [source], hasMore: true, nextCursor: 'cursor-1234567890' };
  await assert.rejects(loadFactualOverview(async () => page), /invalid-factual-cursor/);
  await assert.rejects(loadFactualOverview(async () => ({ ...page, nextCursor: crypto.randomUUID() }),
    { maxPages: 2 }), /incomplete-factual-history/);
  await assert.rejects(loadFactualOverview(async () => ({ ...page, hasMore: false, sources: [] })),
    /invalid-factual-page/);
  await assert.rejects(loadFactualOverview(async () => ({ ...page, schemaVersion: 1, hasMore: false })),
    /invalid-factual-page/);
});

test('a duplicated room across pages cannot silently hide conflicting server receipts', async () => {
  const source = { roomId: 'room-123456789012', endedAtMs: 1000,
    messageCount: 2, completedPulseRounds: 1, sharedPulseChoices: 0,
    completedDiscoveryRounds: 0, firstTryDiscoveries: 0, afterHintDiscoveries: 0 };
  const page = (sources, hasMore) => ({ schemaVersion: 2, source: 'conversation-service-v2',
    window: 'page', generation: 0, examinedSources: sources.length, sources, hasMore,
    nextCursor: hasMore ? 'cursor-1234567890' : null });
  const repeated = await loadFactualOverview(cursor => cursor
    ? page([{ ...source }], false) : page([source], true));
  assert.equal(repeated.coverage.completedSessions, 1);
  await assert.rejects(loadFactualOverview(cursor => cursor
    ? page([{ ...source, messageCount: 3 }], false) : page([source], true)),
    /conflicting-factual-room/);
  await assert.rejects(loadFactualOverview(async () => page([{ ...source, endedAtMs: -1 }], false)),
    /invalid-factual-source/);
});

test('a new generation during pagination cannot be combined into the previous overview', async () => {
  const source = { roomId: 'room-123456789012', endedAtMs: 1000,
    messageCount: 1, completedPulseRounds: 0, sharedPulseChoices: 0,
    completedDiscoveryRounds: 0, firstTryDiscoveries: 0, afterHintDiscoveries: 0 };
  const expected = [];
  await assert.rejects(loadFactualOverview(async (cursor, generation) => {
    expected.push(generation);
    return { schemaVersion: 2, source: 'conversation-service-v2', window: 'page',
      generation: cursor ? 2 : 1, examinedSources: 1, sources: [source],
      hasMore: !cursor, nextCursor: cursor ? null : 'cursor-1234567890' };
  }), /factual-history-changed/);
  assert.deepEqual(expected, [null, 1, null, 1]);
});

test('a one-time generation change restarts the entire scan without mixing totals', async () => {
  const source = { roomId: 'room-123456789012', endedAtMs: 1000,
    messageCount: 2, completedPulseRounds: 0, sharedPulseChoices: 0,
    completedDiscoveryRounds: 0, firstTryDiscoveries: 0, afterHintDiscoveries: 0 };
  let firstScan = true;
  const requests = [];
  const result = await loadFactualOverview(async (cursor, generation) => {
    requests.push({ cursor, generation });
    if (cursor && firstScan) {
      firstScan = false;
      const error = new Error('server rejected stale generation');
      error.details = { reason: 'analysis-history-changed' };
      throw error;
    }
    return { schemaVersion: 2, source: 'conversation-service-v2', window: 'page',
      generation: firstScan ? 1 : 2, examinedSources: 1, sources: [source],
      hasMore: !cursor, nextCursor: cursor ? null : 'cursor-1234567890' };
  });
  assert.equal(result.coverage.completedSessions, 1);
  assert.equal(result.coverage.confirmedMessages, 2);
  assert.deepEqual(requests.map(item => item.generation), [null, 1, null, 2]);
});
