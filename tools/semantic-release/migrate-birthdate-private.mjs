// Moves users_profile.dateOfBirth (readable by any signed-in account) to the owner-only
// users/{uid}/private/identity document. One atomic commit per account: copy, then delete
// the public field (precondition: the profile still exists). Idempotent.
// Usage: node tools/semantic-release/migrate-birthdate-private.mjs [--apply]
// Without --apply it only counts (read-only).
import { createRequire } from 'node:module';
import { join } from 'node:path';

const project = 'vibelink3-888ba', root = 'C:/Users/MIHAI/Documents/Proiect/VibeLinkWeb';
const apply = process.argv.includes('--apply');
const cli = createRequire(join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({ project, projectRoot: root, ...cli('./auth.js').getProjectDefaultAccount(root) });
const headers = { Authorization: 'Bearer ' + await cli('./apiv2.js').getAccessToken(), 'Content-Type': 'application/json' };
const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
const name = path => `projects/${project}/databases/(default)/documents/${path}`;

const found = [];
let pageToken = '';
do {
  const url = `${base}/users_profile?pageSize=300&mask.fieldPaths=dateOfBirth${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`;
  const page = await (await fetch(url, { headers })).json();
  if (page.error) throw new Error(page.error.message);
  for (const d of page.documents ?? []) {
    const value = d.fields?.dateOfBirth;
    if (value) found.push({ uid: d.name.split('/').pop(), value });
  }
  pageToken = page.nextPageToken ?? '';
} while (pageToken);

let moved = 0, failed = 0;
if (apply) {
  for (const { uid, value } of found) {
    const body = { writes: [
      { update: { name: name(`users/${uid}/private/identity`), fields: { dateOfBirth: value } },
        updateMask: { fieldPaths: ['dateOfBirth'] },
        updateTransforms: [{ fieldPath: 'migratedAt', setToServerValue: 'REQUEST_TIME' }] },
      { update: { name: name(`users_profile/${uid}`), fields: {} },
        updateMask: { fieldPaths: ['dateOfBirth'] }, currentDocument: { exists: true } },
    ] };
    const r = await fetch(`${base}:commit`, { method: 'POST', headers, body: JSON.stringify(body) });
    if (r.ok) moved++; else { failed++; console.error(uid.slice(0, 6) + '…', r.status, (await r.json()).error?.message); }
  }
}
console.log(JSON.stringify({ mode: apply ? 'applied' : 'dry-run', profilesWithBirthDate: found.length, moved, failed }));
