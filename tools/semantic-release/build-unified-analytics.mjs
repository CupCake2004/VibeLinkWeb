// One Analytics screen for everyone: the product screen. Guests / not eligible get it in preview
// mode (six centers, no data, no data calls). The old screen is no longer drawn. The product screen
// module is loaded in parallel with the access check. Patches LIVE release.mjs and gate.mjs.
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');const files=[];
const live=async p=>{const r=await fetch('https://vibelink3-888ba.web.app/'+p,{cache:'no-store'});assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer()).toString('utf8');};
const rep=(t,x,y)=>{assert.equal(t.split(x).length,2,'anchor: '+x.slice(0,70));return t.replace(x,()=>y);};
async function put(path,before,after){await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),after);
 files.push({path,sha256:sha(Buffer.from(after)),bytes:Buffer.byteLength(after),liveSha256:sha(Buffer.from(before))});}
const P='analytics/v1-release/';
// release.mjs: preview mode
const r0=await live(P+'release.mjs');let r=r0;
r=rep(r,"export function mountRelease({ root, uid, currentUid, call, release, product = false }) {",
 "export function mountRelease({ root, uid, currentUid, call, release, product = false, preview = false }) {");
r=rep(r,"    productScope: 'Centrele AI","    preview: 'Conectează-te cu un cont verificat pentru analiza conversațiilor tale.',\n    productScope: 'Centrele AI");
r=rep(r,"    productScope: 'AI centers","    preview: 'Sign in with a verified account for your conversation analysis.',\n    productScope: 'AI centers");
r=rep(r,"(node.status === 'locked' ? copy.waiting : node.description ?? '')","(node.status === 'locked' ? (preview ? copy.preview : copy.waiting) : node.description ?? '')");
r=rep(r,"  doc.head.append(styles);\n  const session = createAccountAnalysisSession(",
 `  doc.head.append(styles);
  if (preview) {
    // Same screen without data: six centers at rest, no data calls.
    progress.dataset.phase = 'preview'; progress.textContent = copy.preview; refresh.hidden = true;
    synapse.setResult(null, lang);
    return () => { stop.abort(); synapse.destroy(); styles.remove(); };
  }
  const session = createAccountAnalysisSession(`);
await put(P+'release.mjs',r0,r);
// gate.mjs: preview instead of the old screen; module loaded in parallel with the access check.
const g0=await live(P+'gate.mjs');let g=g0;
g=rep(g,"    if (!ANALYTICS_V1_RELEASE_ENABLED || location.protocol !== 'https:' || !section || section.classList.contains('hidden')) {\n      return initLegacy();\n    }",
 "    if (!section || section.classList.contains('hidden')) return; // drawn when the view is shown\n    if (!ANALYTICS_V1_RELEASE_ENABLED || location.protocol !== 'https:') return initLegacy(); // local development only");
g=rep(g,"    const showRegular = () => { if (regularShown || !active()) return; regularShown = true; initLegacy(); };\n    const hideRegular = () => { if (regularShown) { regularShown = false; disposeLegacy(); } };",
 `    const releaseModule = () => import('./release.mjs?v=20261207-semantic-room-v1');
    let previewClose = null;
    // Not eligible (guest, unverified, no access): the same screen in preview mode, never the old one.
    const showRegular = () => {
      if (regularShown || !active()) return;
      regularShown = true;
      void releaseModule().then(module => {
        if (!regularShown || !active()) return;
        const view = shell.cloneNode(true);
        root.replaceWith(view);
        const close = module.mountRelease({ root: view, uid: null, currentUid: () => auth.currentUser?.uid,
          call: null, release: () => {}, product: false, preview: true });
        previewClose = () => { try { close(); } finally { if (view.isConnected) view.replaceWith(root); } };
      }).catch(() => { regularShown = false; });
    };
    const hideRegular = () => { if (regularShown) { regularShown = false; previewClose?.(); previewClose = null; } };`);
g=rep(g,"        const uid = auth.currentUser?.uid;\n        const { data } = await call({ mode: 'access' });",
 "        const uid = auth.currentUser?.uid;\n        const loading = releaseModule(); loading.catch(() => {}); // in parallel with the access check\n        const { data } = await call({ mode: 'access' });");
g=rep(g,"        pilotModule = await import('./release.mjs?v=20261207-semantic-room-v1');","        pilotModule = await loading;");
g=rep(g,"        if (root.isConnected) showRegular(); // otherwise the product screen already replaced it",
 "        if (root.isConnected) showRegular(); // otherwise the product screen already replaced it");
await put(P+'gate.mjs',g0,g);
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files},null,2));await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));
console.log(JSON.stringify({files:files.map(f=>f.path)}));
