// Produces a private DevTools snippet for the account/three receipts of the
// closed pilot. Only read-only masked Firebase metadata is fetched here.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildConversationFactsPage } from '../../../../functions/conversation.analysis.js';
import { loadFactualOverview } from '../../../../frontend/analytics/analytics.factual.mjs';

const project = 'vibelink3-888ba';
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const artifacts = join(root, 'output/private-evaluation/2026-11-30-analytics-v1-production-pilot');
const stage = join(artifacts, 'frontend-uIuprA');
const activation = JSON.parse(await readFile(join(artifacts, 'pilot-activation-receipt.json')));
const live = JSON.parse(await readFile(join(artifacts, 'hosting-live-receipt.json')));
assert.equal(activation.project, project);
assert.equal(live.version, activation.version);
const uid = activation.uid;
assert.match(uid, /^[A-Za-z0-9_-]{1,128}$/u);
const baseline = JSON.parse(await readFile(join(stage, 'manifest.json')));
const structure = 'analytics/v1-release/analysis/structural-observations.mjs';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const published = await readFile(join(stage, 'overlay', structure), 'utf8');
assert.equal(sha(published), baseline.files.find(x => x.path === structure)?.sha256);
const prefixStart = published.indexOf('export const STRUCTURAL_OBSERVATION_VERSION');
const prefixEnd = published.indexOf('// Callers supply');
const aggregateStart = published.indexOf('export function aggregateE2eeStructuralFacts');
assert(prefixStart >= 0 && prefixEnd > prefixStart && aggregateStart > prefixEnd);
const aggregate = (published.slice(prefixStart, prefixEnd) + published.slice(aggregateStart)).replace(/^export /gm, '');
const reader = (await readFile(new URL('analytics-local-facts-diagnostic.mjs', import.meta.url), 'utf8')).replace(/^export /gm, '');

assert.equal(process.argv[2], '--prepare-only');
const cli = createRequire(join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({ project, projectRoot: root, ...cli('./auth.js').getProjectDefaultAccount(root) });
const headers = { Authorization: 'Bearer ' + await cli('./apiv2.js').getAccessToken() };
const endpoint = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
const get = async url => {
  const r = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(15000) });
  assert(r.ok, `read-only metadata: HTTP ${r.status}`);
  return r.json();
};
const control = await get(`${endpoint}/conversation_analytics_rollout/v1_reciprocity?mask.fieldPaths=rolloutId&mask.fieldPaths=enabled`);
assert.equal(control.fields?.rolloutId?.stringValue, activation.rolloutId);
assert.equal(control.fields?.enabled?.booleanValue, false, 'pilot-must-stay-closed');

const url = new URL(`${endpoint}/conversation_memberships/${uid}/analysis_sources`);
url.searchParams.set('pageSize', '20');
url.searchParams.set('orderBy', '__name__');
// Match the receipt inventory at activation if the exact Firestore snapshot is
// still within its exact-read window. Otherwise label the result as a new read.
const activationMs = Date.parse(activation.commitTime);
assert(Number.isFinite(activationMs));
const literal = Date.now() - activationMs < 55 * 60 * 1000;
const selectedAt = new Date(literal ? activationMs : Date.now() - 2000).toISOString();
url.searchParams.set('readTime', selectedAt);
for (const field of ['uid','roomId','schemaVersion','source','status','endedAtMs','messageCount','completedPulseCount',
  'sharedPulseChoiceCount','guessCompletedCount','guessFirstTryCount','guessAfterHintCount']) url.searchParams.append('mask.fieldPaths', field);
const fields = v => Object.fromEntries(Object.entries(v || {}).map(([key,value]) =>
  [key, value.integerValue === undefined ? value.stringValue : Number(value.integerValue)]));
let pageToken = '';
// Each page is normalized by the same backend projection, then the exact
// frontend selector handles validation, deduplication, ordering and 3/3.
const progress = await loadFactualOverview(async () => {
  if (pageToken) url.searchParams.set('pageToken', pageToken);
  const data = await get(url);
  const entries = (data.documents ?? []).map(doc => ({ roomId: doc.name.split('/').at(-1), source: fields(doc.fields) }));
  pageToken = data.nextPageToken || '';
  const page = buildConversationFactsPage(uid, entries, { examinedSources: entries.length, nextCursor: entries.at(-1)?.roomId ?? null,
    hasMore: Boolean(pageToken), generation: 0 });
  // The UI's API scans raw cursors but returns only projected receipts.
  // The frontend rejects a malformed page rather than computing a result.
  return page;
});
assert.equal(progress.roomIds.length, 3, 'expected-3/3');
const targets = JSON.stringify({ uid, roomIds: progress.roomIds, origin: `https://${project}.web.app` });
const body = `// VibeLink local facts check. Private snippet; share only its console result.\n(async () => {\n` +
  `${aggregate}\n${reader}\n` +
  `const result = await diagnoseLocalFacts({ ...${targets}, aggregateE2eeStructuralFacts });\n` +
  `console.log('VibeLink diagnostic:', JSON.stringify(result));\n})();\n`;
const path = join(artifacts, 'diagnostic-rezumate-analytics-v1.js');
await writeFile(path, body, { flag: 'wx' });
await writeFile(join(artifacts, 'diagnostic-local-preparation.json'), JSON.stringify({ project,
  hostingVersion: live.version, rolloutEnabled: false, progress: '3/3', receiptReadTime: selectedAt,
  receiptSnapshot: literal ? 'at-activation' : 'current-diagnostic', selectedCount: 3, snippetSha256: sha(body),
  browserResult: 'pending', cloudWrites: 0 }, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ progress: '3/3', snapshot: literal ? 'at-activation' : 'current-diagnostic',
  pilotOpen: false, snippetSha256: sha(body), localBrowserNotRead: true }));
