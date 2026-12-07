// 1) The access check asks "is the Analytics view visible", not "is the original root attached"
//    (the cached screen replaces the root while access is checked). 2) The graph fades in once it
//    has its first state (data, cached data or the no-data preview), never showing neutral first.
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');const files=[];
const live=async p=>{const r=await fetch('https://vibelink3-888ba.web.app/'+p,{cache:'no-store'});assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer()).toString('utf8');};
const rep=(t,x,y,n=1)=>{assert.equal(t.split(x).length,n+1,'anchor: '+x.slice(0,70));return t.split(x).join(y);};
async function put(path,before,after){await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),after);
 files.push({path,sha256:sha(Buffer.from(after)),bytes:Buffer.byteLength(after),liveSha256:sha(Buffer.from(before))});}
const P='analytics/v1-release/';
const g0=await live(P+'gate.mjs');let g=g0;
g=rep(g,"    const active = () => root.isConnected && !section.classList.contains('hidden');",
 "    const active = () => root.isConnected && !section.classList.contains('hidden');\n    const viewVisible = () => section.isConnected && !section.classList.contains('hidden');");
g=rep(g,"        if (!active() || uid !== auth.currentUser?.uid || (productOnly&&data?.product!==true)","        if (!viewVisible() || uid !== auth.currentUser?.uid || (productOnly&&data?.product!==true)");
g=rep(g,"        pilotModule = await loading;\n        if (!active()) throw new Error('analytics-inactive');","        pilotModule = await loading;\n        if (!viewVisible()) throw new Error('analytics-inactive');");
await put(P+'gate.mjs',g0,g);
const r0=await live(P+'release.mjs');let r=r0;
r=rep(r,"  let lastView = null;\n  function render(phase, view) {",
 `  let lastView = null, shown = false;
  const sceneHost = find('analytics-neural-scene');
  if (sceneHost) { sceneHost.style.transition = 'opacity .35s ease'; sceneHost.style.opacity = '0'; }
  const reveal = () => { if (!shown && sceneHost) { shown = true; sceneHost.style.opacity = '1'; } };
  function render(phase, view) {`);
r=rep(r,"    synapse.setResult(view?.result ?? null, lang);\n  }","    synapse.setResult(view?.result ?? null, lang);\n    if (phase !== 'loading') reveal(); // first real state: data, no data, or an error\n  }");
r=rep(r,"else { progress.dataset.phase = 'preview'; progress.textContent = copy.preview; refresh.hidden = true; synapse.setResult(null, lang); }",
 "else { progress.dataset.phase = 'preview'; progress.textContent = copy.preview; refresh.hidden = true; synapse.setResult(null, lang); reveal(); }");
await put(P+'release.mjs',r0,r);
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files},null,2));await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));
console.log(JSON.stringify({files:files.map(f=>f.path)}));
