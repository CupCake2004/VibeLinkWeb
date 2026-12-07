// Last analysis result kept on the device (numbers only, per account): Analytics draws it at once,
// then the live result replaces it. Patches LIVE release.mjs and gate.mjs. Usage: node ... <stageDir>
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');const files=[];
const live=async p=>{const r=await fetch('https://vibelink3-888ba.web.app/'+p,{cache:'no-store'});assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer()).toString('utf8');};
const rep=(t,x,y)=>{assert.equal(t.split(x).length,2,'anchor: '+x.slice(0,70));return t.replace(x,()=>y);};
async function put(path,before,after){await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),after);
 files.push({path,sha256:sha(Buffer.from(after)),bytes:Buffer.byteLength(after),liveSha256:sha(Buffer.from(before))});}
const P='analytics/v1-release/';
const r0=await live(P+'release.mjs');let r=r0;
r=rep(r,"export function mountRelease(",`// Device cache of the last result for one account (numbers and codes only, never text).
const CACHE_PREFIX = 'vibelink-analytics-v1:';
export function readAnalyticsCache(uid) {
  try {
    const data = uid ? JSON.parse(localStorage.getItem(CACHE_PREFIX + uid) ?? 'null') : null;
    return data?.uid === uid && data.view?.result?.centers ? data.view : null;
  } catch { return null; }
}
function writeAnalyticsCache(uid, view) {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith(CACHE_PREFIX) && key !== CACHE_PREFIX + uid) localStorage.removeItem(key);
    }
    localStorage.setItem(CACHE_PREFIX + uid, JSON.stringify({ uid, at: Date.now(), view }));
  } catch { /* storage full or disabled: no cache */ }
}
export function mountRelease(`);
r=rep(r,"  function render(phase, view) {","  function render(phase, view) {\n    if (phase === 'ready' && view?.result && uid && !preview) writeAnalyticsCache(uid, view);");
r=rep(r,"    progress.dataset.phase = 'preview'; progress.textContent = copy.preview; refresh.hidden = true;\n    synapse.setResult(null, lang);",
 "    const cached = readAnalyticsCache(uid);\n    if (cached) { render('ready', cached); refresh.hidden = true; }\n    else { progress.dataset.phase = 'preview'; progress.textContent = copy.preview; refresh.hidden = true; synapse.setResult(null, lang); }");
r=rep(r,"  render('loading'); void session.setOwner(uid);","  const cachedView = readAnalyticsCache(uid);\n  if (cachedView) render('ready', cachedView); else render('loading');\n  void session.setOwner(uid);");
await put(P+'release.mjs',r0,r);
const g0=await live(P+'gate.mjs');let g=g0;
// Signed-in account with a cached result: draw it immediately while access is checked.
g=rep(g,"    const hideRegular = () => { if (regularShown) { regularShown = false; previewClose?.(); previewClose = null; } };",
`    const hideRegular = () => { if (regularShown) { regularShown = false; previewClose?.(); previewClose = null; } };
    let cachedShown = false;
    const showCached = uid => {
      if (regularShown || !active()) return;
      regularShown = true; cachedShown = true;
      void releaseModule().then(module => {
        if (!regularShown || !active() || !module.readAnalyticsCache?.(uid)) { if (regularShown && cachedShown) { regularShown = false; cachedShown = false; } return; }
        const view = shell.cloneNode(true);
        root.replaceWith(view);
        const close = module.mountRelease({ root: view, uid, currentUid: () => auth.currentUser?.uid,
          call: null, release: () => {}, product: false, preview: true });
        previewClose = () => { try { close(); } finally { cachedShown = false; if (view.isConnected) view.replaceWith(root); } };
      }).catch(() => { regularShown = false; cachedShown = false; });
    };`);
g=rep(g,"        decided = true;\n        if (root.isConnected) showRegular(); // otherwise the product screen already replaced it",
 "        decided = true;\n        if (cachedShown) hideRegular(); // not eligible now: never keep a cached result on screen\n        if (root.isConnected) showRegular(); // otherwise the product screen already replaced it");
g=rep(g,"    const offBefore = beforeAuthStateChanged(auth, next => {",
 `    // Cached result first (signed-in account), then the access decision replaces it.
    { const me = auth.currentUser; try { if (me && !me.isAnonymous && localStorage.getItem('vibelink-analytics-v1:' + me.uid)) showCached(me.uid); } catch { /* no storage */ } }
    const offBefore = beforeAuthStateChanged(auth, next => {`);
await put(P+'gate.mjs',g0,g);
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files},null,2));await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));
console.log(JSON.stringify({files:files.map(f=>f.path)}));
