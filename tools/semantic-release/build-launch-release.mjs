// Launch-preparation releases (2026-12-17/18): Feed, Premium, Saved and Payments set aside
// (restored except the Feed on 2026-12-18 evening, owner request)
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

// 2026-12-17/18 these anchored edits hid the Feed button, the Premium menu entry and "Saved"
// in More, and the Home Trending card/History arrow/Time Bank "+" (see git history).
// 2026-12-18 evening (owner): everything except the Feed comes back with real data.
// Each edit is applied when its source is present; when it is absent its result must be.
const SHELL_EDITS = [
  ['                <!-- Premium is set aside until payments are configured: hidden from the menu. -->\n                <button\n                    class="nav-item nav-action"\n                    data-page="premium"\n                    type="button"\n                    hidden\n                    style="display: none;"\n                    data-set-aside="premium"\n                >',
   '                <!-- Premium is back (owner, 2026-12-18): purchases stay "Coming soon" until Stripe Sandbox is on. -->\n                <button\n                    class="nav-item nav-action"\n                    data-page="premium"\n                    type="button"\n                >'],
  ['                    <!-- Saved content has no source yet (future direction): hidden. -->\n                    <div\n                        class=\"dropdown-item\"\n                        id=\"dropdown-saved-content\"\n                        hidden\n                        style=\"display: none;\"\n                        data-set-aside=\"saved_content\"\n',
   '                    <!-- Saved is fed by Journal artwork and saved profiles (2026-12-18). -->\n                    <div\n                        class=\"dropdown-item\"\n                        id=\"dropdown-saved-content\"\n'],
];
const HOME_EDITS = [
  // History arrow (removed 2026-12-18 for having no action): opens Activity log > Conversations.
  ['<h3>Istoric</h3>\n                        \n                    </div>',
   '<h3>Istoric</h3>\n                        <button class="icon-btn-small" type="button" aria-label="Tot istoricul" title="Tot istoricul" onclick="window.VibeLinkNavigation?.openSettings?.({ tab: \'activity_log\' })"><i class="fa-solid fa-arrow-right"></i></button>\n                    </div>'],
];
const HOME_SCRIPT_EDITS = [];
function applyEdits(source, edits, label) {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  let s = norm(source);
  for (const [from, to] of edits) {
    if (s.includes(from)) s = one(s, from, to);
    else assert(to && s.includes(to), label + ': neither source nor result of edit: ' + from.slice(0, 90));
  }
  return s.replaceAll('\n', eol);
}
const patchShell = source => applyEdits(source, SHELL_EDITS, 'app/app.html');
const patchHome = source => applyEdits(source, HOME_EDITS, 'home/home.html');
const patchHomeScript = source => applyEdits(source, HOME_SCRIPT_EDITS, 'home/home.script.js');

// Whole files: live must equal Git HEAD before this release (files already live are skipped).
const WHOLE_FILES = [
  'search/search.script.js', 'settings/settings.html', 'settings/settings.script.js',
  'advanced_settings/advanced_settings.html', 'currency/currency.script.js',
  // Saved (2026-12-18): real sources in Journal and visitor profiles, inline-image viewer.
  'saved_content/saved-items.mjs', 'saved_content/saved_content.script.js', 'saved_content/saved_content.style.css',
  'vibe_journal/vibe_journal.script.js', 'vibe_journal/vibe_journal.style.css', 'profil/profil.script.js',
  // Activity log > Conversations from getConversationHistoryV2 (2026-12-18).
  'activity_log/activity_log.html', 'activity_log/activity_log.script.js',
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
  assets.set('home/home.script.js', Buffer.from(patchHomeScript((await liveFile('home/home.script.js')).toString())));
  for (const path of WHOLE_FILES) {
    // A file new in this release must not exist live yet; an existing one must equal Git HEAD.
    if (base.files[path]) assert.equal(norm(await liveFile(path)), norm(gitHead(path)), 'live file changed since Git HEAD: ' + path);
    assets.set(path, await readFile(join(root, 'frontend', path)));
  }
  const files = [];
  for (const [path, data] of [...assets].sort(([a], [b]) => a < b ? -1 : 1)) {
    const live = base.files[path] ? await liveFile(path) : null;
    if (live && norm(live) === norm(data)) continue;
    const out = Buffer.from(live?.includes('\r\n') ? norm(data).replaceAll('\n', '\r\n') : norm(data));
    files.push({ path, sha256: sha(out), bytes: out.length, ...(live ? { liveSha256: sha(live), baseHostingHash: base.files[path] } : {}) });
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
