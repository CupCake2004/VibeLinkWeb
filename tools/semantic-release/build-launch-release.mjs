// Launch-preparation releases (2026-12-17/18): Feed, Premium, Saved and Payments set aside
// (hidden, code and data kept), real Account status page, About without empty social
// buttons, real legal texts (privacy, terms, cookies), VibeLink index and 404 pages.
// Hosting only. Builds an offline overlay against the LIVE Hosting version:
//   - app/app.html is Codex's live shell: anchored edits on the live file;
//   - every other file must still equal Git HEAD when live (no live change is overwritten),
//     then the local version is staged in the live file's line-ending style.
// Usage:
//   node tools/semantic-release/build-launch-release.mjs --build <Temp>/vibelink-launch-release-<hex>
//   node tools/semantic-release/build-launch-release.mjs --verify <stage>
// Publish with publish-hosting-overlay.mjs <stage> <liveVersionId> [--publish].
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const project = 'vibelink3-888ba', liveOrigin = `https://${project}.web.app/`;
const [action, stageArg] = process.argv.slice(2);
assert(['--build', '--verify'].includes(action) && stageArg, 'usage: --build <stage> | --verify <stage>');
const stage = resolve(stageArg);
assert(/^vibelink-launch-release-[a-f0-9]{16,32}$/u.test(basename(stage)), 'unexpected stage name');
const sha = data => createHash('sha256').update(data).digest('hex');
const norm = data => data.toString().replace(/\r\n/gu, '\n');
const put = async (path, data) => { const file = join(stage, path); await mkdir(dirname(file), { recursive: true }); await writeFile(file, data, { flag: 'wx' }); };
const save = (path, value) => put(path, JSON.stringify(value, null, 2) + '\n');
const read = path => readFile(join(stage, path));
const json = async path => JSON.parse(await read(path));
function one(text, from, to) {
  assert.equal(text.split(from).length, 2, 'anchor not unique: ' + from.slice(0, 90));
  return text.replace(from, () => to);
}

// Live shell (Codex): hide the Feed button, the Premium menu entry and "Saved" in More.
const SHELL_EDITS = [
  ['                <div\n                    class="header-action-wrapper header-tooltip-wrapper"\n                    style="position: relative;"\n                >\n                    <button\n                        class="icon-btn"\n                        id="btn-live-feed"',
   '                <!-- Feed is set aside (owner decision 2026-12-17): button hidden; code and data kept. -->\n                <div\n                    class="header-action-wrapper header-tooltip-wrapper"\n                    style="position: relative; display: none;"\n                    hidden\n                    data-set-aside="feed"\n                >\n                    <button\n                        class="icon-btn"\n                        id="btn-live-feed"'],
  ['                <button\n                    class="nav-item nav-action"\n                    data-page="premium"\n                    type="button"\n                >',
   '                <!-- Premium is set aside until payments are configured: hidden from the menu. -->\n                <button\n                    class="nav-item nav-action"\n                    data-page="premium"\n                    type="button"\n                    hidden\n                    style="display: none;"\n                    data-set-aside="premium"\n                >'],
  ['                    <div\n                        class="dropdown-item"\n                        id="dropdown-saved-content"',
   '                    <!-- Saved content has no source yet (future direction): hidden. -->\n                    <div\n                        class="dropdown-item"\n                        id="dropdown-saved-content"\n                        hidden\n                        style="display: none;"\n                        data-set-aside="saved_content"'],
];
// Live Home (Codex): the Trending card showed a seeded value ("Chill Vibe 1.2k") and is no
// longer fed by the encrypted chat; the History arrow had no action.
const HOME_EDITS = [
  ['<div class="dash-card trend-card">', '<div class="dash-card trend-card" hidden style="display: none;" data-set-aside="trending">'],
  ['<button class="icon-btn-small"><i class="fa-solid fa-arrow-right"></i></button>', ''],
  // The Time Bank "+" looked like a button but had no action.
  ['<div class="mini-action"><i class="fa-solid fa-plus"></i></div>', ''],
];
function patchHome(source) {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  let s = norm(source);
  for (const [from, to] of HOME_EDITS) if (!s.includes(to) || !to) { if (s.includes(from)) s = one(s, from, to); }
  return s.replaceAll('\n', eol);
}
function patchShell(source) {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  let s = norm(source);
  if (s.includes('data-set-aside="feed"')) return source; // already live
  for (const [from, to] of SHELL_EDITS) s = one(s, from, to);
  return s.replaceAll('\n', eol);
}

// Whole files: live must equal Git HEAD before this release.
const WHOLE_FILES = [
  'login/script.js', 'activity_log/activity_log.html', 'language/language.script.js', 'profil/profil.script.js', 'explicit_content/explicit_content.script.js', 'qr/qr.script.js', 'profile_content/profile_content.script.js', 'account_security/account_security.script.js', 'vibe_journal/vibe_journal.script.js', 'vibe_journal/vibe_journal.style.css',
  '404.html', 'index.html', 'community/community.html',
  'about_app/about_app.script.js', 'search/search.script.js', 'notifications/notifications.html',
  'settings/settings.html', 'settings/settings.script.js', 'advanced_settings/advanced_settings.html',
  'advanced_settings/account_ownership/account_ownership.html',
  'advanced_settings/account_ownership/account_ownership.script.js',
  'advanced_settings/account_ownership/account_ownership.style.css',
  'advanced_settings/account_ownership/account_status/account_status.html',
  'advanced_settings/account_ownership/account_status/account_status.script.js',
  'advanced_settings/account_ownership/account_status/account_status.style.css',
  'privacy_policy/privacy_policy.html', 'privacy_policy/privacy_policy.script.js',
  'terms_and_conditions/terms_and_conditions.html', 'terms_and_conditions/terms_and_conditions.script.js',
  'cookies_policy/cookies_policy.html', 'cookies_policy/cookies_policy.script.js',
];
const gitHead = path => execFileSync('git', ['show', `HEAD:frontend/${path}`], { cwd: root, encoding: 'utf8' });

async function liveInventory() {
  const cli = createRequire(join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth.js'));
  await cli('./requireAuth.js').requireAuth({ project, projectRoot: root, ...cli('./auth.js').getProjectDefaultAccount(root) });
  const headers = { Authorization: 'Bearer ' + await cli('./apiv2.js').getAccessToken() };
  const api = async url => { const r = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(25000) }); const v = await r.json(); assert.equal(r.status, 200, url); return v; };
  const hosting = 'https://firebasehosting.googleapis.com/v1beta1', site = `${hosting}/sites/${project}`;
  const release = (await api(`${site}/releases?pageSize=1`)).releases[0], name = release.version.name;
  const files = {}; let cursor;
  do {
    const p = await api(`${hosting}/${name}/files?pageSize=1000${cursor ? '&pageToken=' + encodeURIComponent(cursor) : ''}`);
    for (const f of p.files) files[f.path.replace(/^\//u, '')] = f.hash; cursor = p.nextPageToken;
  } while (cursor);
  return { project, release: release.name, version: name, versionId: name.split('/').at(-1), fileCount: Object.keys(files).length, files };
}
const liveFile = async path => {
  const r = await fetch(liveOrigin + path, { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(30000) });
  assert.equal(r.status, 200, 'live fetch ' + path);
  return Buffer.from(await r.arrayBuffer());
};

async function build() {
  const base = await liveInventory();
  await save('hosting-base.json', base);
  const assets = new Map();
  assets.set('app/app.html', Buffer.from(patchShell((await liveFile('app/app.html')).toString())));
  assets.set('home/home.html', Buffer.from(patchHome((await liveFile('home/home.html')).toString())));
  for (const path of WHOLE_FILES) {
    assert(base.files[path], 'not live: ' + path);
    assert.equal(norm(await liveFile(path)), norm(gitHead(path)), 'live file changed since Git HEAD: ' + path);
    assets.set(path, await readFile(join(root, 'frontend', path)));
  }
  const files = [];
  for (const [path, data] of [...assets].sort(([a], [b]) => a < b ? -1 : 1)) {
    const live = await liveFile(path);
    if (norm(live) === norm(data)) continue;
    const out = Buffer.from(live.includes('\r\n') ? norm(data).replaceAll('\n', '\r\n') : norm(data));
    files.push({ path, sha256: sha(out), bytes: out.length, liveSha256: sha(live), baseHostingHash: base.files[path] });
    await put('overlay/' + path, out);
  }
  // Files already live from an earlier launch release are skipped (unchanged).
  assert(files.length > 0, 'nothing to release');
  await save('home-overlay.json', { versionId: base.versionId, files });
  await save('analytics-overlay.json', { files: [] });
  await save('release-manifest.json', { id: `launch-release-${base.versionId}`, project, state: 'built-not-published',
    hosting: { base: base.version, versionId: base.versionId, files },
    payload: await Promise.all(files.map(async f => ({ path: 'overlay/' + f.path, sha256: sha(await read('overlay/' + f.path)) }))) });
  console.log(JSON.stringify({ phase: 'built-not-published', base: base.versionId, hosting: files.map(f => f.path) }));
}

async function verify() {
  const manifest = await json('release-manifest.json');
  for (const entry of manifest.payload) assert.equal(sha(await read(entry.path)), entry.sha256, 'drift ' + entry.path);
  assert.deepEqual((await json('home-overlay.json')).files, manifest.hosting.files);
  console.log(JSON.stringify({ phase: 'verified-not-published', base: manifest.hosting.versionId, files: manifest.hosting.files.length,
    sha256: sha(await read('release-manifest.json')) }));
}
if (action === '--build') await build(); else await verify();
