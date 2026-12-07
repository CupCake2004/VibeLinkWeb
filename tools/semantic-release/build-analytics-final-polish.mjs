// 1) Translate the static Analytics page at the earliest point (gate init), so no Romanian text
//    flashes for English users. 2) Remove the temporary console trace from gate.mjs and release.mjs.
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');const files=[];
const live=async p=>{const r=await fetch('https://vibelink3-888ba.web.app/'+p,{cache:'no-store'});assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer()).toString('utf8');};
async function put(path,before,after){await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),after);
 files.push({path,sha256:sha(Buffer.from(after)),bytes:Buffer.byteLength(after),liveSha256:sha(Buffer.from(before))});}
const untrace=t=>{
 t=t.replace("const trace = (...a) => { try { console.info('[VibeLink Analytics]', ...a); } catch {} };\n","");
 t=t.replace(/\s*trace\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\);/gu,'');
 t=t.replace(/ *\{ trace\('release requested', phase\); queueMicrotask\(release\); \}/u,' queueMicrotask(release);');
 assert(!/\btrace\b/u.test(t),'trace left');return t;};
const P='analytics/v1-release/';
const g0=await live(P+'gate.mjs');let g=untrace(g0);
const anchor="    const root = document.querySelector('#analytics-view #conversation-analytics');\n    const section = root?.closest('.view-section');";
assert.equal(g.split(anchor).length,2,'gate anchor');
g=g.replace(anchor,anchor+`
    // Translate the static page before anything is visible (it is written in Romanian).
    if (root && window.LanguageProvider?.currentLang === 'en') {
      const text = (sel, value) => { const el = root.querySelector(sel); if (el) el.textContent = value; };
      text('#analytics-title', 'Your conversation universe'); text('#analytics-subtitle', 'Your conversation analysis');
      text('[data-copy="home"]', 'Conversations'); text('[data-copy="discovery"]', 'Discover me');
      text('[data-copy="selected"]', 'Selected direction'); text('#analytics-map-hint', 'Drag to explore · scroll to zoom');
      text('#analytics-center-title', 'Listening');
    }`);
await put(P+'gate.mjs',g0,g);
const r0=await live(P+'release.mjs');const r=untrace(r0);
await put(P+'release.mjs',r0,r);
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files},null,2));await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));
console.log(JSON.stringify({files:files.map(f=>f.path)}));
