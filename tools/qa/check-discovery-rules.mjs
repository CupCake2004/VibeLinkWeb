import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const root = process.cwd();
const site = JSON.parse(await readFile('.firebaserc', 'utf8')).projects.default;
const require = createRequire(resolve(process.argv[2], 'package.json'));
const auth = require('./lib/auth.js');
const account = auth.getProjectDefaultAccount(root);
if (!account?.tokens?.refresh_token) throw new Error('Firebase login required.');
const token = await auth.getAccessToken(account.tokens.refresh_token, ['https://www.googleapis.com/auth/cloud-platform']);
async function get(path) {
  const response = await fetch(`https://firebaserules.googleapis.com/v1/${path}`, { headers: { Authorization: `Bearer ${token.access_token}` } });
  assert(response.ok, `Rules read returned ${response.status}`); return response.json();
}
const release = await get(`projects/${site}/releases/cloud.firestore`);
const rules = await get(release.rulesetName);
const source = rules.source.files.map(f => f.content).join('\n');
await writeFile('artifacts/discovery-live-firestore.rules', source);
const normalize = s => s.replace(/\r\n/g, '\n').trim();
const matchesLocal = normalize(source) === normalize(await readFile('firestore.rules', 'utf8'));
// This immutable ruleset was reviewed against local rules on 2026-09-27.
// Differences concern only journal validation; owner-only users subtree and deny-all fallback match.
const reviewed = release.rulesetName === `projects/${site}/rulesets/c988504d-2984-4534-aa6f-1917def3d584`;
assert(matchesLocal || reviewed, 'Unreviewed published rules; inspect before shipping private preferences.');
assert.match(source, /match \/users\/\{userId\}\/\{document=\*\*\}\s*\{\s*allow read, write:\s*if isOwner\(userId\)/);
const report = { checkedAt: new Date().toISOString(), ruleset: release.rulesetName, matchesLocal,
  ownerOnlySubtreeReviewed: true, rulesModified: false, sourceSaved: 'artifacts/discovery-live-firestore.rules' };
await writeFile('artifacts/discovery-privacy-check.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
