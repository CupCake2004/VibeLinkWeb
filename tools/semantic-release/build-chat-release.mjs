// Chat + Home release (2026-12-16): games, guess game, identity Reveal, server riddle,
// Time Bank/streak/history from the server, daily limit, explicit filter, private
// blocked list, emotion matching. Builds offline overlays against the LIVE Hosting
// version and a curated functions package based on the deployed runtime archive.
// Usage:
//   node tools/semantic-release/build-chat-release.mjs --build <stage> <deployedArchiveDir>
//   node tools/semantic-release/build-chat-release.mjs --verify <stage>
// <deployedArchiveDir>: unzipped source of the live startConversationE2eePilot (Codex runtime package).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHomeAssets } from '../release/production-home-src/assemble.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const project = 'vibelink3-888ba', liveOrigin = `https://${project}.web.app/`;
const [action, stageArg, archiveArg] = process.argv.slice(2);
assert(['--build', '--verify'].includes(action) && stageArg && (action !== '--build' || archiveArg), 'usage: --build <stage> <archive> | --verify <stage>');
const stage = resolve(stageArg);
assert(/^vibelink-chat-release-[a-f0-9]{16,32}$/u.test(basename(stage)), 'unexpected stage name');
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

// Live Home (Codex) patches: server-owned riddle, wallet, streak and history.
function patchHomeScript(source) {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  let s = norm(source);
  if (s.includes('mountServerHome(this, { app: encryptedHomeApp, auth, db });')) return source; // already live
  s = one(s, "import { ChatController } from './chat.script.js';\n",
    "import { ChatController } from './chat.script.js';\nimport { mountServerHome } from './home-server.mjs?v=20261216-home-server';\n");
  s = one(s, '        this.initInlineQuest(); \n',
    '        // The daily riddle is graded on the server; the browser never adds minutes.\n' +
    '        this.serverHome = mountServerHome(this, { app: encryptedHomeApp, auth, db });\n');
  s = one(s, '    updatePersonalUI: function(data) {\n',
    '    updatePersonalUI: function(data) {\n        if (this.serverHome) data = this.serverHome.merge(data);\n');
  s = one(s, '        this.renderHistory(history);\n',
    '        if (!this.serverHome?.renderHistory()) this.renderHistory(history);\n');
  s = one(s, '        this.toggleQuestUI(isDone);\n    },\n',
    '        if (this.serverHome) this.serverHome.renderQuest(); else this.toggleQuestUI(isDone);\n    },\n');
  s = one(s, '    handleStreakLogic: async function(userRef, data) {\n        if (!data) return;\n',
    '    handleStreakLogic: async function(userRef, data) {\n        // The server wallet owns the streak.\n        if (this.serverHome || !data) return;\n');
  return s.replaceAll('\n', eol);
}
function patchHomeHtml(source) {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  let s = norm(source);
  if (s.includes('Ghicitoarea zilei') && !s.includes('data-mode="squad"')) return source; // already live
  const modes = s.match(/<div class="mode-mini-selector">\n\s*<span class="mode-mini active" data-mode="blind">Anonim<\/span> • \n\s*<span class="mode-mini" data-mode="open">Public<\/span> • \n\s*<span class="mode-mini" data-mode="squad">Grup<\/span>\n/u);
  assert(modes, 'mode selector anchor');
  // Public and Group modes are not available yet.
  s = s.replace(modes[0], '<div class="mode-mini-selector">\n                            <span class="mode-mini active" data-mode="blind">Anonim</span>\n');
  s = one(s, '<i class="fa-solid fa-heart-pulse"></i> Jurnal Zilnic', '<i class="fa-solid fa-brain"></i> Ghicitoarea zilei');
  s = one(s, '<p id="daily-topic-text">"Ce emoție a predominat în inima ta astăzi?"</p>', '<p id="daily-topic-text">Se încarcă ghicitoarea…</p>');
  s = one(s, 'id="quest-inline-input" placeholder="Introdu răspunsul" autocomplete="off" maxlength="25"',
    'id="quest-inline-input" placeholder="Răspunsul tău (număr)" autocomplete="off" inputmode="numeric" maxlength="6"');
  s = one(s, '<span class="reward-hint"><i class="fa-solid fa-gift"></i> +5 min</span>', '<span class="reward-hint"><i class="fa-solid fa-gift"></i> +5 min dacă e corect</span>');
  return s.replaceAll('\n', eol);
}
// Whole-file pages: the live copy must still be the known base (Git HEAD, or the
// version published on 2026-12-10), so no live change is overwritten.
const pageBases = {
  'blocked_users/blocked_users.script.js': 'git',
  'time_management/time_tracker.script.js': 'git',
  'discovery/discovery.html': 'git',
  'discovery/discovery.script.js': 'git',
  'profil/profil.script.js': 'git',
};
// 'git' = HEAD (must equal what is live before this release); 'git:<rev>' = an older base.
const gitHead = (path, rev = 'HEAD') => execFileSync('git', ['show', `${rev}:frontend/${path}`], { cwd: root, encoding: 'utf8' });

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
  const r = await fetch(liveOrigin + path, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30000) });
  assert.equal(r.status, 200, 'live fetch ' + path);
  return Buffer.from(await r.arrayBuffer());
};

const functionTargets = (process.env.CHAT_RELEASE_FUNCTIONS ?? 'conversationActivityV1,getConversationDailyQuestV2,completeConversationDailyQuestV2,getConversationHistoryV2,getConversationOverviewV2,startConversationE2eePilot,searchPublicProfiles').split(',');
const updatedModules = ['conversation.service.js', 'conversation.logic.js', 'conversation.product.js', 'daily-riddle.logic.js',
  'conversation.activities.functions.js', 'conversation.activities.js', 'conversation.activities.decks.js', 'conversation.discovery-reveal.js',
  'people_search.functions.js', 'connections.logic.js', 'connections.functions.js',
  // Local copy = newest deployed (device-switch, replaceConversationE2eeIdentityPilot 2026-12-07).
  'conversation.e2ee.recovery.js',
  // Room-scoped pseudonyms (design doc "Anonimat real în chat", stage 1).
  'conversation.privacy.js', 'conversation.blocks.js', 'conversation.blocks.functions.js',
  'conversation.e2ee.service.js', 'conversation.e2ee.keys.js',
  // Trending from finished chat games (2026-12-18).
  'trending.activity.js', 'trending.logic.js'];

async function build() {
  const archive = resolve(archiveArg);
  const base = await liveInventory();
  await save('hosting-base.json', base);
  const [liveHomeJs, liveHomeHtml] = await Promise.all([liveFile('home/home.script.js'), liveFile('home/home.html')]);
  const bundler = await import('../e2ee/node_modules/esbuild/lib/main.js');
  const swapped = liveHomeJs.toString().replace('./encrypted-v1/entry.mjs?v=20261204-product-v1', './encrypted-v1/entry.mjs?v=20261204-encrypted-home');
  assert.notEqual(swapped, liveHomeJs.toString(), 'unexpected live Home entry');
  const { assets, audit } = await buildHomeAssets(root, swapped, liveHomeHtml.toString(), { productRelease: true, bundler });
  assert(audit.callables.includes('conversationActivityV1'));
  assert(audit.controllerInputs.some(p => p.endsWith('/chat-preferences.mjs')));
  assert(assets.get('home/home.script.js').equals(liveHomeJs), 'Home bundle base differs from live');
  assets.set('home/home.script.js', Buffer.from(patchHomeScript(liveHomeJs.toString())));
  assets.set('home/home.html', Buffer.from(patchHomeHtml(liveHomeHtml.toString())));
  assets.set('home/home-server.mjs', await readFile(join(root, 'frontend/home/home-server.mjs')));
  assets.set('profil/profile-connections.mjs', await readFile(join(root, 'frontend/profil/profile-connections.mjs')));
  for (const [path, known] of Object.entries(pageBases)) {
    const live = norm(await liveFile(path));
    const rev = known.startsWith('git:') ? known.slice(4) : known === 'git' ? undefined : null;
    assert(rev !== null ? live === norm(gitHead(path, rev)) : sha(live) === known, 'live page changed since its known base: ' + path);
    assets.set(path, await readFile(join(root, 'frontend', path)));
  }
  const files = [];
  for (const [path, data] of [...assets].sort(([a], [b]) => a < b ? -1 : 1)) {
    const known = base.files[path];
    const live = known ? await liveFile(path) : null;
    // Git may check text files out with CRLF; compare and publish in the live file's line-ending style.
    const textual = /\.(?:m?js|css|html|json)$/u.test(path);
    if (live && (live.equals(data) || textual && norm(live) === norm(data))) continue;
    const out = textual ? Buffer.from(live?.includes('\r\n') ? norm(data).replaceAll('\n', '\r\n') : norm(data)) : data;
    files.push({ path, sha256: sha(out), bytes: out.length, ...(live ? { liveSha256: sha(live), baseHostingHash: known } : {}) });
    await put('overlay/' + path, out);
  }
  const allowed = new Set(['blocked_users/blocked_users.script.js', 'discovery/discovery.html', 'discovery/discovery.script.js',
    'home/encrypted-v1/chat.css', 'home/encrypted-v1/controller.mjs', 'home/home-server.mjs', 'home/home.html', 'home/home.script.js',
    'time_management/time_tracker.script.js', 'profil/profil.script.js', 'profil/profile-connections.mjs',
    'home/encrypted-v1/route.mjs', 'home/encrypted-v1/entry.mjs', 'home/encrypted-v1/e2ee/conversation-e2ee.mjs',
    'home/encrypted-v1/vault.mjs']);
  // A functions-only release (CHAT_RELEASE_FUNCTIONS_ONLY=1) may have no Hosting change.
  assert((files.length || process.env.CHAT_RELEASE_FUNCTIONS_ONLY === '1') && files.every(f => allowed.has(f.path)),
    'unexpected Hosting change set: ' + files.map(f => f.path));
  await save('home-overlay.json', { versionId: base.versionId, files });
  await save('analytics-overlay.json', { files: [] });

  // Functions: deployed runtime archive + this release's modules, same .env.
  const deployed = (await readdir(archive)).filter(n => !n.startsWith('.'));
  for (const name of deployed) {
    if (['index.js', 'production-main.js'].includes(name) || updatedModules.includes(name)) continue;
    const local = join(root, 'functions', name);
    // The deployed copy is kept. Only the E2EE recovery module was updated
    // separately on the server (device switch); none of our modules require it.
    if (name.endsWith('.js') && name !== 'conversation.e2ee.recovery.js') {
      const head = await readFile(local).catch(() => null);
      assert(head && norm(head) === norm(await readFile(join(archive, name))), 'deployed module differs from local: ' + name);
    }
    await put('functions/' + name, await readFile(join(archive, name)));
  }
  for (const name of updatedModules) await put('functions/' + name, await readFile(join(root, 'functions', name)));
  const main = norm(await readFile(join(root, 'functions/index.js')));
  await put('functions/production-main.js', one(main,
    "exports.postanalyseDirectQaPilot = require('./postanalysis-direct/pilot.functions').postanalyseDirectQaPilot;\n",
    '// External-inference QA is excluded from this runtime package.\n'));
  const wrapper = norm(await readFile(join(archive, 'index.js')));
  const targetsLine = wrapper.match(/^const targets=\[.*\];$/mu)?.[0];
  assert(targetsLine, 'deployed wrapper format');
  await put('functions/index.js', one(wrapper, targetsLine, `const targets=${JSON.stringify(functionTargets)};`));
  await copyFile(join(root, 'functions/.env.vibelink3-888ba'), join(stage, 'functions/.env.vibelink3-888ba'));
  await save('firebase.functions.json', { functions: [{ source: 'functions', codebase: 'default', runtime: 'nodejs22',
    ignore: ['node_modules', '.git', 'firebase-debug.log', 'firebase-debug.*.log', '*.local'] }] });
  await save('release-manifest.json', { id: `chat-release-${base.versionId}`, project, state: 'built-not-published',
    hosting: { base: base.version, versionId: base.versionId, files }, functions: { targets: functionTargets, updatedModules },
    payload: await Promise.all([...files.map(f => 'overlay/' + f.path), ...[...updatedModules, 'index.js', 'production-main.js'].map(n => 'functions/' + n)]
      .map(async path => ({ path, sha256: sha(await read(path)) }))) });
  console.log(JSON.stringify({ phase: 'built-not-published', base: base.versionId, hosting: files.map(f => f.path), functions: functionTargets }));
}

async function verify() {
  const manifest = await json('release-manifest.json');
  for (const entry of manifest.payload) assert.equal(sha(await read(entry.path)), entry.sha256, 'drift ' + entry.path);
  const overlay = await json('home-overlay.json');
  assert.deepEqual(overlay.files, manifest.hosting.files);
  console.log(JSON.stringify({ phase: 'verified-not-published', base: manifest.hosting.versionId, sha256: sha(await read('release-manifest.json')) }));
}
if (action === '--build') await build(); else await verify();
