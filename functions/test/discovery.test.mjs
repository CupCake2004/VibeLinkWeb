import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ageAt, normalizeDiscovery, planDiscoverySave } from '../../frontend/discovery/discovery.model.mjs';
const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
test('age uses calendar birthdays and rejects impossible and future dates', () => {
  const today = new Date('2026-09-27T12:00:00Z');
  assert.equal(ageAt('2000-09-28', today), 25); assert.equal(ageAt('2000-09-27', today), 26);
  for (const date of ['2001-02-29', '2026-09-28', '2027-01-01', '1900-01-01', 'x']) assert.equal(ageAt(date, today), null);
  assert.equal(ageAt('2000-02-29', today), 26);
});
test('only completed, explicitly opted-in facts can be selected; unknown data is discarded', () => {
  assert.deepEqual(normalizeDiscovery({ answers: { hobby: 'reading', nickname: 'private' }, enabledFacts: ['hobby', 'birthDate', 'hobby', 'nickname'] }),
    { schemaVersion: 1, answers: { hobby: 'reading' }, enabledFacts: ['hobby'] });
  assert.deepEqual(normalizeDiscovery().enabledFacts, []);
  assert.throws(() => normalizeDiscovery({ answers: { hobby: '<script>' } }), /invalid:hobby/);
});
test('save protects revisions and supports withdrawing all permissions and answers', () => {
  const first = planDiscoverySave(undefined, { answers: { hobby: 'art' }, enabledFacts: ['hobby'] }, 0);
  assert.equal(first.revision, 1);
  assert.throws(() => planDiscoverySave(first, {}, 0), /conflict/);
  const cleared = planDiscoverySave(first, {}, 1);
  assert.deepEqual(cleared.answers, {}); assert.deepEqual(cleared.enabledFacts, []);
  assert.equal(cleared.revision, 2);
  assert.throws(() => planDiscoverySave({ schemaVersion: 2, revision: 1 }, {}, 1), /unsupported-version/);
});
test('private discovery uses owner subtree and remains covered by export and recursive deletion', () => {
  const script = read('frontend/discovery/discovery.script.js');
  assert.match(script, /doc\(db, 'users', owner, 'private', 'discovery'\)/);
  assert.doesNotMatch(script, /users_profile|localStorage\.setItem/);
  const rules = read('firestore.rules');
  assert.match(rules, /match \/users\/\{userId\}\/\{document=\*\*\}\s*\{\s*allow read, write:\s*if isOwner\(userId\)/);
  assert.match(read('functions/index.js'), /userSubcollections/);
  assert.match(read('functions/account_deletion.functions.js'), /recursiveDeleteReferences\(references\)/);
});
test('new navigation follows Journal; existing destinations and module files still exist', () => {
  const app = read('frontend/app/app.html');
  assert(app.indexOf('data-page="discovery"') > app.indexOf('data-page="vibe_journal"'));
  for (const name of ['home', 'analytics', 'premium', 'profil', 'achievements', 'vibe_journal', 'discovery']) {
    assert(app.includes(`id="${name}-view"`));
    assert(read(`frontend/${name}/${name}.html`).length);
    assert(read(`frontend/${name}/${name}.script.js`).length);
  }
});
test('asset bases work at root, workspace prefix and nested hosting path', () => {
  for (const [url, base] of [['http://localhost:4175/app/app.html', ''], ['http://localhost:5500/frontend/app/app.html', '/frontend'], ['https://example.com/vibe/app/app.html', '/vibe']]) {
    assert.equal(new URL('../', url).pathname.replace(/\/$/, ''), base);
  }
  assert.doesNotMatch(read('frontend/app/app.script.js'), /isLocalhost \? '\/frontend'/);
  for (const file of ['home.css', 'chat.css']) assert(read(`frontend/home/${file}`).startsWith('@scope (#home-view)'));
});
