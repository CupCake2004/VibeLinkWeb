// Analytics starts hidden behind "Se încarcă analiza…" from the very first paint (static HTML),
// so the old eight-center markup is never visible. CSS reveals it after 10 s as a safety net.
// Patches LIVE analytics.html and v1-release/gate.mjs. Usage: node ... <stageDir>
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');assert(process.argv.length===3,'stage directory required');
const sha=b=>createHash('sha256').update(b).digest('hex');
const live=async p=>{const r=await fetch('https://vibelink3-888ba.web.app/'+p,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer()).toString('utf8');};
const one=(t,a,b)=>{assert.equal(t.split(a).length,2,'anchor: '+a.slice(0,80));return t.replace(a,()=>b);};
let manifest={files:[]};try{manifest=JSON.parse(await readFile(join(stage,'analytics-overlay.json'),'utf8'));}catch{}
async function patch(path,fn){
 const before=await live(path),after=fn(before);if(after===before)return;
 await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),after);
 manifest.files=manifest.files.filter(f=>f.path!==path);
 manifest.files.push({path,sha256:sha(Buffer.from(after)),bytes:Buffer.byteLength(after),liveSha256:sha(Buffer.from(before))});
}
await patch('analytics/analytics.html',s=>s.includes('analytics-loading-static')?s:one(s,
 '<section class="analytics-page" id="conversation-analytics" aria-labelledby="analytics-title">',
 `<style id="analytics-loading-static">
#conversation-analytics[data-analytics-loading] > :not(.analytics-header){visibility:hidden;animation:analytics-reveal 0s 10s forwards}
#conversation-analytics[data-analytics-loading] .analytics-header p{visibility:hidden}
#conversation-analytics[data-analytics-loading]::after{content:attr(data-analytics-loading);display:block;text-align:center;margin:3rem 0;opacity:.75}
@keyframes analytics-reveal{to{visibility:visible}}
</style>
<section class="analytics-page" id="conversation-analytics" aria-labelledby="analytics-title" data-analytics-loading="Se încarcă analiza…">`));
await patch('analytics/v1-release/gate.mjs',s=>s.includes('delete shell.dataset.analyticsLoading')?s:one(one(s,
 "    const loaded = () => { delete root.dataset.analyticsLoading; };",
 "    const loaded = () => { delete root.dataset.analyticsLoading; };\n    delete shell.dataset.analyticsLoading; // the new screen never inherits the loading state"),
 "      return initLegacy();\n    }",
 "      // Visible legacy screen (no product release): show it; a hidden view stays covered until shown.\n      if (root && (!section || !section.classList.contains('hidden') || !ANALYTICS_V1_RELEASE_ENABLED)) delete root.dataset.analyticsLoading;\n      return initLegacy();\n    }"));
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({builtAt:new Date().toISOString(),files:manifest.files},null,2)+'\n');
console.log(JSON.stringify({files:manifest.files.map(f=>f.path)}));
