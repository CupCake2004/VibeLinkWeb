// Analytics product UI: graph driven by the data (brightness, pulse speed, filament density per
// center), only the graph + the side card on screen, and a loading state instead of the old
// eight-center screen. Patches the LIVE files with exact anchors. No deploy.
// Usage: node tools/semantic-release/build-ui-overlay.mjs <stageDir>
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');assert(process.argv.length===3,'stage directory required');
const P='analytics/v1-release/',sha=b=>createHash('sha256').update(b).digest('hex');
const live=async p=>{const r=await fetch('https://vibelink3-888ba.web.app/'+p,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer()).toString('utf8');};
const one=(t,a,b)=>{assert.equal(t.split(a).length,2,'anchor: '+a.slice(0,80));return t.replace(a,()=>b);};
let manifest={files:[]};try{manifest=JSON.parse(await readFile(join(stage,'analytics-overlay.json'),'utf8'));}catch{}
async function patch(path,fn){
 const before=await live(path),after=fn(before);
 if(after===before)return;
 await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),after);
 manifest.files=manifest.files.filter(f=>f.path!==path);
 manifest.files.push({path,sha256:sha(Buffer.from(after)),bytes:Buffer.byteLength(after),liveSha256:sha(Buffer.from(before))});
}
// 1. Hubs keep per-center speed and glow (defaults 1).
await patch(P+'analytics/neural/config.js',s=>s.includes('speed: clamp(h.speed')?s:one(s,
 "weight: clamp(h.weight, 1, .01, 10), radius: clamp(h.radius, 38, 18, 100) }));",
 "weight: clamp(h.weight, 1, .01, 10), radius: clamp(h.radius, 38, 18, 100),\n    speed: clamp(h.speed, 1, .2, 3), glow: clamp(h.glow, 1, .1, 3) }));"));
// 2. Filaments rooted in a center take its pulse speed and brightness. Random sequence unchanged.
await patch(P+'analytics/neural/generate.js',s=>s.includes('hubSpeed')?s:one(one(s,
 "    phaseSpeed[line * 2 + 1] = 35 + random() * 65;",
 "    const rooted = filamentHubs[line] >= 0 ? anchors[filamentHubs[line]] : null;\n    const hubSpeed = rooted?.speed ?? 1, hubGlow = rooted?.glow ?? 1;\n    phaseSpeed[line * 2 + 1] = (35 + random() * 65) * hubSpeed;"),
 "      brightness[index] = energy * endFade;","      brightness[index] = Math.min(1, energy * hubGlow) * endFade;"));
// 3. The synapse maps each center's result to density, speed and brightness.
await patch(P+'analysis/indicators/synapse.mjs',s=>s.includes('dataHubs')?s:one(s,
 "  return {setResult(result,language='ro'){rows=result?.centers??null;lang=language==='en'?'en':'ro';render();},",
 `  // Data -> picture. Strength 0..1 per center: measured value, Flexibility moments (5 = full),
  // Reciprocity closeness to an even share, Rhythm neutral when measured. No data = dim and slow.
  function dataHubs(){
   return CENTERS.map((c,i)=>{
    const row=rows?.[c.id];let v=null;
    if(row?.status==='visible'&&Number.isFinite(row.value))v=c.id==='reciprocity'?1-Math.abs(row.value-50)/50:c.id==='rhythm'?.6:row.value/100;
    else if(row?.status==='counted'&&Number.isSafeInteger(row.moments))v=Math.min(1,row.moments/5);
    const base=centerHubs()[i];
    if(v===null)return {...base,weight:.55,speed:.45,glow:.35};
    v=Math.max(0,Math.min(1,v));
    return {...base,weight:.6+1.4*v,speed:.55+1.25*v,glow:.5+1.1*v};
   });
  }
  return {setResult(result,language='ro'){rows=result?.centers??null;lang=language==='en'?'en':'ro';svg.update({hubs:dataHubs()});render();},`));
// 4. Product layout: graph + side card. Consent and progress live in the card; the rest is hidden.
await patch(P+'release.mjs',s=>s.includes('analyticsMinimal')?s:one(s,
 "  const details = add(root, 'section', null, 'direct-analysis-window'); details.hidden = true;",
 `  const details = add(root, 'section', null, 'direct-analysis-window'); details.hidden = true;
  root.dataset.analyticsMinimal = '';
  const sideCard = root.querySelector('.analytics-detail');
  if (sideCard) { sideCard.append(progress); if (consentPanel) sideCard.append(consentPanel); }`));
await patch(P+'release.css',s=>s.includes('data-analytics-minimal')?s:s+`
/* Product layout: only the neural graph and the side card. */
#analytics-view [data-analytics-minimal] #direct-demonstrated-summary,
#analytics-view [data-analytics-minimal] #direct-analysis-window,
#analytics-view [data-analytics-minimal] #account-analysis-refresh,
#analytics-view [data-analytics-minimal] #ai-semantic-saved,
#analytics-view [data-analytics-minimal] .analytics-coverage { display: none !important; }
#analytics-view [data-analytics-minimal] .analytics-detail #direct-analysis-progress { margin: .9rem 0 0; font-size: .85rem; font-weight: 600; opacity: .8; }
#analytics-view [data-analytics-minimal] .analytics-detail #ai-semantic-consent { margin: 1rem 0 0; padding: .8rem; font-size: .82rem; }
#analytics-view [data-analytics-minimal] .analytics-detail #ai-semantic-consent h2 { font-size: .95rem; }
#analytics-view [data-analytics-minimal] .analytics-detail #ai-semantic-consent p { line-height: 1.35; }
`);
// 5. Loading state: nothing from the old screen until the access check decides.
await patch(P+'gate.mjs',s=>s.includes('analyticsLoading')?s:one(one(one(s,
 "    const shell = root.cloneNode(true);",
 `    const shell = root.cloneNode(true);
    if (!document.getElementById('analytics-loading-style')) {
      const style = document.createElement('style'); style.id = 'analytics-loading-style';
      style.textContent = '#conversation-analytics[data-analytics-loading] > :not(.analytics-header){visibility:hidden}' +
        '#conversation-analytics[data-analytics-loading]::after{content:attr(data-analytics-loading);display:block;text-align:center;margin:3rem 0;opacity:.75}';
      document.head.append(style);
    }
    root.dataset.analyticsLoading = window.LanguageProvider?.currentLang === 'en' ? 'Loading your analysis…' : 'Se încarcă analiza…';
    const loaded = () => { delete root.dataset.analyticsLoading; };
    setTimeout(loaded, 8000); // never keep the screen hidden if access cannot be decided`),
 "      mountRegular() { if (active()) initLegacy(); return disposeLegacy; },",
 "      mountRegular() { loaded(); if (active()) initLegacy(); return disposeLegacy; },"),
 "        const restore = () => { if (pilot.isConnected) pilot.replaceWith(root); };",
 "        const restore = () => { loaded(); if (pilot.isConnected) pilot.replaceWith(root); };"));
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({builtAt:new Date().toISOString(),files:manifest.files},null,2)+'\n');
console.log(JSON.stringify({files:manifest.files.map(f=>f.path)}));
