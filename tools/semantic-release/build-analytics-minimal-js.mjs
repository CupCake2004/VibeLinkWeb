// Minimal layout enforced in code, not only by CSS (the stylesheet loads a moment later).
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');
const path='analytics/v1-release/release.mjs';
const r=await fetch('https://vibelink3-888ba.web.app/'+path,{cache:'no-store'});assert.equal(r.status,200);const before=Buffer.from(await r.arrayBuffer()).toString('utf8');
const a="    summary.replaceChildren(); summary.hidden = !rooms;";
assert.equal(before.split(a).length,2,'anchor');
let s=before.replace(a,a+"\n    if ('analyticsMinimal' in root.dataset) { summary.hidden = true; details.hidden = true; refresh.hidden = true; }");
const b="  root.dataset.analyticsMinimal = '';";
assert.equal(s.split(b).length,2,'anchor2');
s=s.replace(b,b+"\n  summary.hidden = true; details.hidden = true; refresh.hidden = true;");
await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),s);
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files:[{path,sha256:sha(Buffer.from(s)),bytes:Buffer.byteLength(s),liveSha256:sha(Buffer.from(before))}]},null,2));
await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));console.log('ok');
