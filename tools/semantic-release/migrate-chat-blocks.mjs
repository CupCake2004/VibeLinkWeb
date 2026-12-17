// Moves blocks made in an anonymous chat (user_blocks with source 'conversation-v2')
// to the server-only collection conversation_blocks, so the blocker can no longer
// read the partner's account id. One atomic commit per block (create + delete).
// Usage: node tools/semantic-release/migrate-chat-blocks.mjs          (count only, no writes)
//        node tools/semantic-release/migrate-chat-blocks.mjs --apply
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = 'vibelink3-888ba', root = fileURLToPath(new URL('../../', import.meta.url));
const apply = process.argv[2] === '--apply';
assert(process.argv.length <= 3 && (process.argv.length === 2 || apply), 'usage: [--apply]');
const cli = createRequire(join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({ project, projectRoot: root, ...cli('./auth.js').getProjectDefaultAccount(root) });
const headers = { Authorization: 'Bearer ' + await cli('./apiv2.js').getAccessToken(), 'Content-Type': 'application/json' };
const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
const name = path => `projects/${project}/databases/(default)/documents/${path}`;

const query = await fetch(`${base}:runQuery`, { method: 'POST', headers, body: JSON.stringify({ structuredQuery: {
  from: [{ collectionId: 'user_blocks' }],
  where: { fieldFilter: { field: { fieldPath: 'source' }, op: 'EQUAL', value: { stringValue: 'conversation-v2' } } },
  limit: 1000 } }) });
assert.equal(query.status, 200, 'query failed ' + query.status);
const rows = (await query.json()).filter(row => row.document).map(row => row.document);
let moved = 0;
for (const document of rows) {
  const id = document.name.split('/').at(-1), fields = document.fields;
  assert(fields?.blockerId?.stringValue && fields?.blockedId?.stringValue, 'unexpected block shape ' + id);
  if (!apply) continue;
  const commit = await fetch(`${base}:commit`, { method: 'POST', headers, body: JSON.stringify({ writes: [
    { update: { name: name(`conversation_blocks/${id}`), fields }, currentDocument: { exists: false } },
    { delete: document.name, currentDocument: { updateTime: document.updateTime } },
  ] }) });
  assert.equal(commit.status, 200, 'commit failed for ' + id + ': ' + commit.status);
  moved++;
}
// Ids are never printed: only counts.
console.log(JSON.stringify({ found: rows.length, moved, applied: apply }));
