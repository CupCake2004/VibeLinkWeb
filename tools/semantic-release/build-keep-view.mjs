// Keep the last good result on screen while reloading or after a transient recheck error;
// clear only when access is really denied or the account signs out. Patches LIVE release.mjs.
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');
const path='analytics/v1-release/release.mjs';
const r=await fetch('https://vibelink3-888ba.web.app/'+path,{cache:'no-store'});assert.equal(r.status,200);const before=Buffer.from(await r.arrayBuffer()).toString('utf8');
const a="  function render(phase, view) {\n    if (phase === 'ready' && view?.result && uid && !preview) writeAnalyticsCache(uid, view);";
assert.equal(before.split(a).length,2,'anchor');
const s=before.replace(a,`  let lastView = null;
  function render(phase, view) {
    // Never blank a result already on screen because of a reload or a transient error.
    if ((phase === 'loading' || phase === 'error') && !view && lastView) view = lastView;
    if (phase === 'ready' && view?.result) lastView = view;
    if (phase === 'denied' || phase === 'signed-out') lastView = null;
    if (phase === 'ready' && view?.result && uid && !preview) writeAnalyticsCache(uid, view);`);
await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),s);
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files:[{path,sha256:sha(Buffer.from(s)),bytes:Buffer.byteLength(s),liveSha256:sha(Buffer.from(before))}]},null,2));
await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));console.log('ok');
