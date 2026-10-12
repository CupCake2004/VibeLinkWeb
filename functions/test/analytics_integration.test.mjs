import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CENTERS, emptyOverview, parseOverview, centerHubs, nextCenter } from '../../frontend/analytics/analytics.model.mjs';
import { createAnalyticsSession } from '../../frontend/analytics/analytics.session.mjs';
import { getDiscoveryReadiness, publishDiscoveryReadiness } from '../../frontend/conversation-flow.runtime.mjs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { buildConversationOverview } = require('../conversation.analysis.js');
const { createMemoryFirestore } = require('./fixtures/conversation-firestore.cjs');
const { createConversationService } = require('../conversation.service.js');
const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const later = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };

test('Home readiness is owned by the current account and contains no answers', () => {
  assert.equal(getDiscoveryReadiness(undefined), null);
  assert.equal(getDiscoveryReadiness(null), null);
  publishDiscoveryReadiness('alice', 3);
  assert.deepEqual(getDiscoveryReadiness('alice'), { enabledCount: 3 });
  assert.equal(getDiscoveryReadiness('bob'), null);
  assert.equal(getDiscoveryReadiness(undefined), null);
  const copy = getDiscoveryReadiness('alice'); copy.enabledCount = 99;
  assert.equal(getDiscoveryReadiness('alice').enabledCount, 3);
  publishDiscoveryReadiness('bob', 0);
  assert.equal(getDiscoveryReadiness('alice'), null);
  publishDiscoveryReadiness('bob', 7);
  assert.equal(getDiscoveryReadiness('bob'), null);
  publishDiscoveryReadiness(null);
});

test('eight stable semantic anchors do not turn missing data into a score', () => {
  assert.equal(new Set(CENTERS.map(c => c.id)).size, 8);
  assert.equal(centerHubs().length, 8);
  assert(parseOverview(emptyOverview()).dimensions.every(d => d.value === null));
  const demo = emptyOverview(); demo.dimensions[0].value = 87;
  assert.throws(() => parseOverview(demo), /unverified/);
  for (const input of [{}, { ...emptyOverview(), source: 'legacy-client' }, { ...emptyOverview(), dimensions: [] },
    { ...emptyOverview(), coverage: { completedSessions: 5, confirmedMessages: 9, examinedRequests: 2 } }]) assert.throws(() => parseOverview(input));
});

test('Analytics advances through each map direction without the bottom navigation', () => {
  for (let index = 0; index < CENTERS.length; index++) {
    assert.equal(nextCenter(CENTERS[index].id).id, CENTERS[(index + 1) % CENTERS.length].id);
  }
  const html = read('frontend/analytics/analytics.html');
  assert.match(html, /id="analytics-next"/);
  assert.doesNotMatch(html, /analytics-center-list|analytics-start|Înapoi la conversații/);
  assert.doesNotMatch(html, /Conversații confirmate|Confirmed conversations/);
  assert.match(html, /class="analytics-coverage" hidden/);
  const css = read('frontend/analytics/analytics.style.css');
  assert.match(css, /\.analytics-workspace \{[^}]*align-items: stretch/);
  assert.match(css, /#analytics-next \{[^}]*margin-top: auto/);
});

test('coverage comes only from ended server-owned participant sessions, without private content or traits', () => {
  const room = { schemaVersion: 2, participants: ['alice', 'bob'], status: 'ended', messageCount: 5,
    completedPulseCount: 3, sharedPulseChoiceCount: 2 };
  const result = buildConversationOverview('alice', [room, { ...room, status: 'active' },
    { ...room, participants: ['carol', 'bob'] }, { ...room, schemaVersion: 1 },
    { ...room, messageCount: 0, completedPulseCount: 0, sharedPulseChoiceCount: 0 }], 5);
  assert.equal(result.coverage.completedSessions, 1); assert.equal(result.coverage.confirmedMessages, 5);
  assert.equal(result.coverage.completedPulseRounds, 3);
  assert.equal(parseOverview(result).coverage.sharedPulseChoices, 2);
  assert(result.dimensions.every(d => d.value === null));
  assert.doesNotMatch(JSON.stringify(result), /alice|bob|answers|senderId|messageIds/);
  assert.equal(parseOverview(result).coverage.window, 'recent-25-requests');
});

test('completed games contribute to coverage even when a room has no text messages', () => {
  const room = { schemaVersion: 2, participants: ['alice', 'bob'], status: 'ended',
    messageCount: 0, guessCompletedCount: 1, guessFirstTryCount: 1 };
  const overview = buildConversationOverview('alice', [room], 1);
  assert.equal(overview.coverage.completedSessions, 1);
  assert.equal(overview.coverage.confirmedMessages, 0);
  assert.equal(parseOverview(overview).coverage.completedDiscoveryRounds, 1);
});

test('overview is bounded, deduplicates receipt references and excludes another participant room', async () => {
  const db = createMemoryFirestore();
  for (let i = 0; i < 30; i++) db.seed(`conversation_memberships/alice/requests/${i}`, { updatedAtMs: i, roomId: 'own-room' });
  db.seed('conversation_sessions/own-room', { schemaVersion: 2, participants: ['alice', 'bob'], status: 'ended', messageCount: 3 });
  const service = createConversationService({ db });
  const result = await service.overview('alice');
  assert.equal(result.coverage.examinedRequests, 25); assert.equal(result.coverage.completedSessions, 1);
  assert.equal(result.coverage.confirmedMessages, 3);
  assert.equal((await service.overview('carol')).coverage.completedSessions, 0);
  assert.equal(db.list('conversation_sessions').length, 1, 'overview does not mutate sessions');
});

test('route/account changes reject old success and failure results', async () => {
  const a = later(), b = later(), states = [];
  const session = createAnalyticsSession({ load: uid => uid === 'a' ? a.promise : b.promise, onChange: s => states.push(s) });
  const pa = session.setOwner('a'), pb = session.setOwner('b');
  b.resolve(emptyOverview()); await pb; const length = states.length;
  a.reject(new Error('late')); await pa;
  assert.equal(states.length, length); assert.equal(states.at(-1).uid, 'b');
  session.destroy();
});

test('timeouts can be retried, and unmount leaves no late callback', async () => {
  const pending = later(), states = []; let calls = 0;
  const session = createAnalyticsSession({ timeoutMs: 8, load: () => ++calls === 1 ? pending.promise : Promise.resolve(emptyOverview()), onChange: s => states.push(s) });
  void session.setOwner('a'); await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(states.at(-1).phase, 'error');
  await session.refresh(); assert.equal(states.at(-1).phase, 'pending');
  session.destroy(); const length = states.length; pending.resolve(emptyOverview()); await Promise.resolve();
  assert.equal(states.length, length);
});

test('actual Analytics route mounts the shared neural scene and removes synthetic fallback', () => {
  const script = read('frontend/analytics/analytics.script.js'), app = read('frontend/app/app.script.js');
  assert.match(script, /\.\/neural\/index\.js/);
  assert.doesNotMatch(script, /ANALYTICS_TEST_MODE|createDemoConversations|analytics\.engine|esm\.sh|chat_rooms|getDocs/);
  assert.doesNotMatch(read('frontend/app/app.html'), /analytics\.engine\.js/);
  assert.match(app, /pageId !== 'analytics'\) window\.disposeConversationAnalytics/);
  assert.match(app, /name === 'analytics'\) reInitializeModule/);
  assert.match(script, /renderer\?\.destroy\(\)/);
  assert.match(read('frontend/analytics/analytics.source.mjs'), /ANALYSIS_SOURCE_ENABLED = localConversationPilotRequested\(\)/);
});

test('Discovery trims duplicate copy and UI theme applies without changing map dimensions', () => {
  const script = read('frontend/discovery/discovery.script.js'), html = read('frontend/discovery/discovery.html');
  assert.doesNotMatch(script + html, /Only for you|A few things about you|Your choices were saved privately|Doar pentru tine/);
  assert.match(script, /setTimeout\([\s\S]*?2200\)/);
  assert.match(html, /<details class="discovery-help"/);
  const css = read('frontend/achievements/achievements.style.css');
  assert.match(css, /--filter-surface:\s*var\(--card-bg\)/);
  assert.match(css, /--details-surface-start:\s*var\(--card-bg\)/);
  assert.match(css, /height:\s*650px/);
  assert.match(read('frontend/analytics/analytics.style.css'), /@media \(max-width: 540px\)[^\n]*#analytics-view #analytics-map-hint \{ display: none; \}/);
});
