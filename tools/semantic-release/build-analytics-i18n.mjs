// The product screen translates the static page itself (title, header links, side label, hint,
// map controls), which only the old screen used to do.
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');
const path='analytics/v1-release/release.mjs';
const r=await fetch('https://vibelink3-888ba.web.app/'+path,{cache:'no-store'});assert.equal(r.status,200);const before=Buffer.from(await r.arrayBuffer()).toString('utf8');
const a="  find('analytics-subtitle').textContent = copy.subtitle;";
assert.equal(before.split(a).length,2,'anchor');
const s=before.replace(a,`${a}
  const page = lang === 'en'
    ? { title: 'Your conversation universe', home: 'Conversations', discovery: 'Discover me', selected: 'Selected direction',
        messages: 'Confirmed messages', hint: 'Drag to explore · scroll to zoom', zoomIn: 'Zoom in', zoomOut: 'Zoom out',
        reset: 'Recenter', pause: 'Pause animation', refresh: 'Refresh' }
    : { title: 'Universul conversațiilor tale', home: 'Conversații', discovery: 'Descoperă-mă', selected: 'Direcția selectată',
        messages: 'Mesaje confirmate', hint: 'Trage pentru a explora · scroll pentru zoom', zoomIn: 'Mărește', zoomOut: 'Micșorează',
        reset: 'Recentrează', pause: 'Pauză animație', refresh: 'Reîncarcă' };
  find('analytics-title').textContent = page.title;
  root.querySelectorAll('[data-copy]').forEach(el => { if (page[el.dataset.copy]) el.textContent = page[el.dataset.copy]; });
  if (find('analytics-map-hint')) find('analytics-map-hint').textContent = page.hint;
  for (const [id, key] of Object.entries({ 'analytics-zoom-in': 'zoomIn', 'analytics-zoom-out': 'zoomOut',
    'analytics-reset': 'reset', 'analytics-motion': 'pause', 'analytics-refresh': 'refresh' })) {
    const el = find(id); if (el) { el.setAttribute('aria-label', page[key]); el.title = page[key]; }
  }`);
await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),s);
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files:[{path,sha256:sha(Buffer.from(s)),bytes:Buffer.byteLength(s),liveSha256:sha(Buffer.from(before))}]},null,2));
await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));console.log('ok');
