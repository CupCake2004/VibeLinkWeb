import { CENTER_IDS } from '../analysis/dialogue-observations.mjs';
import { REQUIRED_CONVERSATIONS } from '../analysis/indicators/window.mjs';

const integer = value => Number.isSafeInteger(value) && value >= 0;
const FIELDS = Object.freeze(['messageCount', 'completedPulseRounds', 'sharedPulseChoices',
  'completedDiscoveryRounds', 'firstTryDiscoveries', 'afterHintDiscoveries']);
const IDENTITY_FIELDS = Object.freeze(['endedAtMs', ...FIELDS]);

// Assemble only server-confirmed facts. This never computes the eight semantic
// centers or treats game outcomes as interpersonal compatibility.
async function scanFactualOverview(fetchPage, maxPages, receiptScope) {
  const rooms = new Map(), cursors = new Set();
  let cursor = null, generation = null, examinedSources = 0, complete = false;
  for (let pageNumber = 0; pageNumber < maxPages; pageNumber++) {
    const page = await fetchPage(cursor, generation);
    if (page?.schemaVersion !== 2 || page.source !== 'conversation-service-v2' ||
        page.window !== 'page' || !Array.isArray(page.sources) ||
        !integer(page.generation) ||
        !integer(page.examinedSources) || page.examinedSources > 20 ||
        page.sources.length !== page.examinedSources || typeof page.hasMore !== 'boolean')
      throw new Error('invalid-factual-page');
    if (generation !== null && page.generation !== generation)
      throw new Error('factual-history-changed');
    generation = page.generation;
    examinedSources += page.examinedSources;
    for (const source of page.sources) {
      if (!source || typeof source.roomId !== 'string' || !source.roomId ||
          !integer(source.endedAtMs) ||
          FIELDS.some(field => !integer(source[field])) ||
          source.sharedPulseChoices > source.completedPulseRounds ||
          source.firstTryDiscoveries + source.afterHintDiscoveries > source.completedDiscoveryRounds)
        throw new Error('invalid-factual-source');
      const previous = rooms.get(source.roomId);
      if (previous && IDENTITY_FIELDS.some(field => previous[field] !== source[field]))
        throw new Error('conflicting-factual-room');
      if (!previous) rooms.set(source.roomId, source);
    }
    if (!page.hasMore) { complete = true; break; }
    if (typeof page.nextCursor !== 'string' || !page.nextCursor || cursors.has(page.nextCursor))
      throw new Error('invalid-factual-cursor');
    cursors.add(page.nextCursor); cursor = page.nextCursor;
  }
  if (!complete) throw new Error('incomplete-factual-history');
  const values = [...rooms.values()].filter(room=>!receiptScope||receiptScope(room));
  const sources = values.map(({ roomId, endedAtMs, messageCount }) => ({ roomId, endedAtMs, messageCount }))
    .sort((a, b) => a.endedAtMs - b.endedAtMs || (a.roomId < b.roomId ? -1 : a.roomId > b.roomId ? 1 : 0));
  // Ended/owner-scoped is attested by the server's receipt page. The current
  // window only requires confirmed text; absence of E2EE fields says nothing.
  const roomIds = sources.filter(source => source.messageCount > 0)
    .slice(0, REQUIRED_CONVERSATIONS).map(source => source.roomId);
  const sum = field => values.reduce((total, room) => total + room[field], 0);
  return { schemaVersion: 2, source: 'conversation-service-v2', reason: 'collecting',
    sources, roomIds,
    coverage: { completedSessions: values.length, confirmedMessages: sum('messageCount'),
      completedPulseRounds: sum('completedPulseRounds'), sharedPulseChoices: sum('sharedPulseChoices'),
      completedDiscoveryRounds: sum('completedDiscoveryRounds'),
      firstTryDiscoveries: sum('firstTryDiscoveries'), afterHintDiscoveries: sum('afterHintDiscoveries'),
      examinedSources, window: 'confirmed-sessions' },
    dimensions: CENTER_IDS.map(id => ({ id, status: 'insufficient', value: null, evidenceCount: 0 })) };
}

// A concurrent room close may invalidate the first scan. Discard it entirely
// and retry once; repeated churn remains an explicit error, not partial data.
export async function loadFactualOverview(fetchPage, { maxPages = 100, receiptScope } = {}) {
  if (typeof fetchPage !== 'function') throw new TypeError('fetchPage is required');
  for (let attempt = 0; attempt < 2; attempt++) {
    try { return await scanFactualOverview(fetchPage, maxPages, receiptScope); }
    catch (error) {
      const changed = error?.message === 'factual-history-changed' ||
        error?.details?.reason === 'analysis-history-changed';
      if (!changed || attempt) throw error;
    }
  }
  throw new Error('factual-history-changed');
}
