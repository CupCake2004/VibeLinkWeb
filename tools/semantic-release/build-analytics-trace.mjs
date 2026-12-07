// Console-only trace of the Analytics decision flow ([VibeLink Analytics] ...). No UI change.
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');const files=[];
const live=async p=>{const r=await fetch('https://vibelink3-888ba.web.app/'+p,{cache:'no-store'});assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer()).toString('utf8');};
const rep=(t,x,y)=>{assert.equal(t.split(x).length,2,'anchor: '+x.slice(0,70));return t.replace(x,()=>y);};
async function put(path,before,after){await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),after);
 files.push({path,sha256:sha(Buffer.from(after)),bytes:Buffer.byteLength(after),liveSha256:sha(Buffer.from(before))});}
const T="const trace = (...a) => { try { console.info('[VibeLink Analytics]', ...a); } catch {} };\n";
const P='analytics/v1-release/';
let g0=await live(P+'gate.mjs'),g=T+g0;
g=rep(g,"  function init() {\n    dispose();","  function init() {\n    trace('init');\n    dispose();");
g=rep(g,"    const showRegular = () => {\n      if (regularShown || !active()) return;","    const showRegular = () => {\n      trace('showRegular(preview)', {regularShown, active: active(), decided});\n      if (regularShown || !active()) return;");
g=rep(g,"    const hideRegular = () => { if (regularShown) {","    const hideRegular = () => { trace('hideRegular', {regularShown, cachedShown}); if (regularShown) {");
g=rep(g,"    const showCached = uid => {","    const showCached = uid => {\n      trace('showCached');");
g=rep(g,"      mountPilot(release, access) {","      mountPilot(release, access) {\n        trace('mountPilot', {product: access?.product, leaseMs: access?.leaseMs});");
g=rep(g,"        const { data } = await call({ mode: 'access' });","        const { data } = await call({ mode: 'access' }).catch(e => { trace('access error', e?.code, e?.message); throw e; });\n        trace('access', {product: data?.product, leaseMs: data?.leaseMs});");
g=rep(g,"    const offAuth = onAuthStateChanged(auth, user => {","    const offAuth = onAuthStateChanged(auth, user => {\n      trace('auth', {uid: user ? 'yes' : 'none', anonymous: user?.isAnonymous, verified: user?.emailVerified});");
g=rep(g,"        decided = true;\n        if (cachedShown) hideRegular();","        decided = true; trace('decided', {rootConnected: root.isConnected, cachedShown});\n        if (cachedShown) hideRegular();");
await put(P+'gate.mjs',g0,g);
let r0=await live(P+'release.mjs'),r=T+r0;
r=rep(r,"  function render(phase, view) {","  function render(phase, view) {\n    trace('render', phase, {preview, hasView: !!view, unlocked: view?.unlocked, centers: view?.result ? Object.keys(view.result.centers).length : 0});");
r=rep(r,"      if (phase === 'denied' || phase === 'signed-out') queueMicrotask(release);","      if (phase === 'denied' || phase === 'signed-out') { trace('release requested', phase); queueMicrotask(release); }");
await put(P+'release.mjs',r0,r);
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files},null,2));await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));
console.log(JSON.stringify({files:files.map(f=>f.path)}));
