// Analytics draws exactly one screen: nothing until the access decision, then either the product
// screen or (guests / not eligible) the regular one. No loading overlay. Patches LIVE gate.mjs and
// removes the loading attribute and style from analytics.html. Usage: node ... <stageDir>
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');const files=[];
const live=async p=>{const r=await fetch('https://vibelink3-888ba.web.app/'+p,{cache:'no-store'});assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer()).toString('utf8');};
async function put(path,before,after){assert.notEqual(after,before,path);await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),after);
 files.push({path,sha256:sha(Buffer.from(after)),bytes:Buffer.byteLength(after),liveSha256:sha(Buffer.from(before))});}
// gate.mjs
const g=await live('analytics/v1-release/gate.mjs');
const a=g.indexOf('    const shell = root.cloneNode(true);'),b=g.indexOf('    const route = new MutationObserver(');
assert(a>0&&b>a,'gate anchors');
let middle=g.slice(a,b);
const cut=(t,from,to,insert='')=>{const i=t.indexOf(from),j=t.indexOf(to,i);assert(i>=0&&j>i,'region '+from.slice(0,40));return t.slice(0,i)+insert+t.slice(j);};
middle=cut(middle,"    if (!document.getElementById('analytics-loading-style')) {","    const active = () =>",
 "    delete root.dataset.analyticsLoading; delete shell.dataset.analyticsLoading;\n    // Nothing is drawn until the access decision; then exactly one screen is drawn.\n    let decided = false, regularShown = false;\n    const showRegular = () => { if (regularShown || !active()) return; regularShown = true; initLegacy(); };\n    const hideRegular = () => { if (regularShown) { regularShown = false; disposeLegacy(); } };\n");
const rep=(t,x,y)=>{assert.equal(t.split(x).length,2,'anchor: '+x.slice(0,70));return t.replace(x,()=>y);};
middle=rep(middle,"      mountRegular() { if (active()) initLegacy(); return disposeLegacy; },","      mountRegular() { if (decided) showRegular(); return hideRegular; },");
middle=rep(middle,"        const restore = () => { loaded(); if (pilot.isConnected) pilot.replaceWith(root); };","        const restore = () => { if (pilot.isConnected) pilot.replaceWith(root); };");
middle=rep(middle,"          restore();\n          if (active()) initLegacy();\n          return disposeLegacy;","          restore();\n          decided = true; showRegular();\n          return hideRegular;");
middle=rep(middle,"        if ((user?.uid ?? null) === (auth.currentUser?.uid ?? null)) loaded();",
 "        if ((user?.uid ?? null) !== (auth.currentUser?.uid ?? null)) return;\n        decided = true;\n        if (root.isConnected) showRegular(); // otherwise the product screen already replaced it");
middle=middle.replace("    // Reveal only after the decision: the new screen replaces this root, otherwise the regular one shows.\n","    // The decision is final once Auth has settled on this user and its access check is done.\n");
assert(!middle.includes('loaded'),'no loading helpers left');
let gate=g.slice(0,a)+middle+g.slice(b);
gate=rep(gate,"      // Visible legacy screen (no product release): show it; a hidden view stays covered until shown.\n      if (root && (!section || !section.classList.contains('hidden') || !ANALYTICS_V1_RELEASE_ENABLED)) delete root.dataset.analyticsLoading;\n","");
await put('analytics/v1-release/gate.mjs',g,gate);
// analytics.html: no loading attribute or style.
const h=await live('analytics/analytics.html');
let html=h.slice(0,h.indexOf('<style id="analytics-loading-static">'))+h.slice(h.indexOf('</style>',h.indexOf('<style id="analytics-loading-static">'))+'</style>\n'.length);
html=rep(html,' data-analytics-loading="Se încarcă analiza…"','');
await put('analytics/analytics.html',h,html);
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files},null,2));await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));
console.log(JSON.stringify({files:files.map(f=>f.path)}));
