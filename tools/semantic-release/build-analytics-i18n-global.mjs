// Analytics texts move to the global LanguageProvider dictionaries (ro/en; other languages fall
// back to English like the rest of the app). The static page is marked with data-i18n, so the app
// translates it right after inserting it. Local dictionaries in gate.mjs/release.mjs are removed.
// Patches LIVE files; also adds the same keys to the project's language_manager.script.js.
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');const files=[];
const live=async p=>{const r=await fetch('https://vibelink3-888ba.web.app/'+p,{cache:'no-store'});assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer()).toString('utf8');};
const rep=(t,x,y)=>{assert.equal(t.split(x).length,2,'anchor: '+x.slice(0,70));return t.replace(x,()=>y);};
async function put(path,before,after){assert.notEqual(after,before,path);await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),after);
 files.push({path,sha256:sha(Buffer.from(after)),bytes:Buffer.byteLength(after),liveSha256:sha(Buffer.from(before))});}
const KEYS={
 en:{analytics_title:'Your conversation universe',analytics_subtitle:'Six directions, shaped by how you communicate.',
  analytics_link_conversations:'Conversations',analytics_link_discovery:'Discover me',analytics_selected_direction:'Selected direction',
  analytics_map_hint:'Drag to explore · scroll to zoom',analytics_center_listening:'Listening',
  analytics_preview_signin:'Sign in with a verified account for your conversation analysis.',
  analytics_zoom_in:'Zoom in',analytics_zoom_out:'Zoom out',analytics_recenter:'Recenter',analytics_pause:'Pause animation',analytics_refresh:'Refresh'},
 ro:{analytics_title:'Universul conversațiilor tale',analytics_subtitle:'Șase direcții, construite din felul în care conversați.',
  analytics_link_conversations:'Conversații',analytics_link_discovery:'Descoperă-mă',analytics_selected_direction:'Direcția selectată',
  analytics_map_hint:'Trage pentru a explora · scroll pentru zoom',analytics_center_listening:'Ascultare',
  analytics_preview_signin:'Conectează-te cu un cont verificat pentru analiza conversațiilor tale.',
  analytics_zoom_in:'Mărește',analytics_zoom_out:'Micșorează',analytics_recenter:'Recentrează',analytics_pause:'Pauză animație',analytics_refresh:'Reîncarcă'}};
function addKeys(text){
 if(text.includes('"analytics_title"'))return text;
 const nl=text.includes('\r\n')?'\r\n':'\n';
 for(const lang of ['en','ro']){
  const m=text.match(lang==='en'?/^ {8}en: \{(\r?\n)/mu:/^ {8}ro: \{(\r?\n)/mu);assert(m,'dictionary '+lang);
  const head=m[0];assert.equal(text.split(head).length,2,'dictionary unique '+lang);const eol=m[1];
  const lines=Object.entries(KEYS[lang]).map(([k,v])=>`            ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join(eol)+eol;
  text=text.replace(head,head+lines);
 }
 return text;}
const lm0=await live('themes/language_manager.script.js');await put('themes/language_manager.script.js',lm0,addKeys(lm0));
const local=join(root,'frontend/themes/language_manager.script.js');await writeFile(local,addKeys(await readFile(local,'utf8')));
const h0=await live('analytics/analytics.html');let h=h0;
h=rep(h,'<h1 id="analytics-title">','<h1 id="analytics-title" data-i18n="analytics_title">');
h=rep(h,'<p id="analytics-subtitle">','<p id="analytics-subtitle" data-i18n="analytics_subtitle">');
h=rep(h,'<span data-copy="home">','<span data-copy="home" data-i18n="analytics_link_conversations">');
h=rep(h,'<span data-copy="discovery">','<span data-copy="discovery" data-i18n="analytics_link_discovery">');
h=rep(h,'<span class="analytics-section-label" data-copy="selected">','<span class="analytics-section-label" data-copy="selected" data-i18n="analytics_selected_direction">');
h=rep(h,'<p id="analytics-map-hint">','<p id="analytics-map-hint" data-i18n="analytics_map_hint">');
h=rep(h,'<h2 id="analytics-center-title">','<h2 id="analytics-center-title" data-i18n="analytics_center_listening">');
await put('analytics/analytics.html',h0,h);
const P='analytics/v1-release/';
const g0=await live(P+'gate.mjs');let g=g0;
const a=g.indexOf('    // Translate the static page before anything is visible'),b=g.indexOf('\n    }',a)+6;assert(a>0&&b>a);
g=g.slice(0,a)+g.slice(b).replace(/^\n/,'');
assert(!g.includes('Your conversation universe'),'gate dictionary left');
await put(P+'gate.mjs',g0,g);
const r0=await live(P+'release.mjs');let r=r0;
const pa=r.indexOf('  const page = lang ==='),pb=r.indexOf("  find('analytics-title').textContent = page.title;");assert(pa>0&&pb>pa);
r=r.slice(0,pa)+`  // Static texts come from the global LanguageProvider (data-i18n in analytics.html).
  const page = { zoomIn: t('analytics_zoom_in'), zoomOut: t('analytics_zoom_out'), reset: t('analytics_recenter'),
    pause: t('analytics_pause'), refresh: t('analytics_refresh') };
`+r.slice(pb);
r=rep(r,"  find('analytics-title').textContent = page.title;\n","");
r=rep(r,"  root.querySelectorAll('[data-copy]').forEach(el => { if (page[el.dataset.copy]) el.textContent = page[el.dataset.copy]; });\n","");
r=rep(r,"  if (find('analytics-map-hint')) find('analytics-map-hint').textContent = page.hint;\n","");
r=rep(r,"  find('analytics-subtitle').textContent = copy.subtitle;","  find('analytics-subtitle').textContent = t('analytics_subtitle');");
r=r.split('copy.preview').join("t('analytics_preview_signin')");
r=r.replace(/^(\s*)preview: 'Conectează-te cu un cont verificat pentru analiza conversațiilor tale\.',\r?\n/mu,'').replace(/^(\s*)preview: 'Sign in with a verified account for your conversation analysis\.',\r?\n/mu,'');
r="const t = key => window.LanguageProvider?.getText?.(key) ?? key;\n"+r;
assert(!/Your conversation universe|Drag to explore/u.test(r),'release dictionary left');
await put(P+'release.mjs',r0,r);
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files},null,2));await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));
console.log(JSON.stringify({files:files.map(f=>f.path)}));
