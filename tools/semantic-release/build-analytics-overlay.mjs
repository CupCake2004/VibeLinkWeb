// Builds the Analytics overlay for the six-center AI analysis from the LIVE Hosting files
// (downloaded from the CDN at build time), applying exact, anchored patches. Writes only to
// the stage directory. No Firebase write, no deploy.
// Usage: node tools/semantic-release/build-analytics-overlay.mjs <stageDir>
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const stage=resolve(process.argv[2]??'');
assert(process.argv.length===3,'stage directory required');
const P='analytics/v1-release/',V='20261206-semantic-v1';
const sha=b=>createHash('sha256').update(b).digest('hex');
function one(text,from,to){assert.equal(text.split(from).length,2,'anchor: '+from.slice(0,90));return text.replace(from,()=>to);}

const live={},out=new Map();
async function fetchLive(path){
 const r=await fetch('https://vibelink3-888ba.web.app/'+path,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 assert.equal(r.status,200,path);const b=Buffer.from(await r.arrayBuffer());live[path]={sha256:sha(b),bytes:b.length};return b.toString('utf8');
}
const put=(path,text)=>out.set(path,Buffer.from(text));

// 1. Model: six centers and positions for the existing neural graphic (hubs adapt automatically).
{
 let s=await fetchLive(P+'analytics/analytics.model.mjs');
 const a=s.indexOf('export const CENTERS = Object.freeze(['),b=s.indexOf(']);',a);
 assert(a>0&&b>a);
 s=s.slice(0,a)+`export const CENTERS = Object.freeze([
  { id: 'listening', ro: 'Ascultare', en: 'Listening', x: .20, y: .26, roDetail: 'Cum răspunzi la ceea ce a spus efectiv celălalt.', enDetail: 'How you respond to what the other person actually said.' },
  { id: 'expression', ro: 'Exprimare', en: 'Expression', x: .50, y: .15, roDetail: 'Cât de des îți spui propria idee, opinie, preferință sau emoție.', enDetail: 'How often you state your own idea, opinion, preference or feeling.' },
  { id: 'curiosity', ro: 'Curiozitate', en: 'Curiosity', x: .80, y: .26, roDetail: 'Interesul real pentru celălalt: întrebări și cereri de detalii despre ce spune.', enDetail: 'Genuine interest in the other person: questions and requests for detail.' },
  { id: 'flexibility', ro: 'Flexibilitate', en: 'Flexibility', x: .80, y: .72, roDetail: 'Momentele în care îți ajustezi poziția după ce afli ceva nou de la celălalt.', enDetail: 'Moments when you adjust your position after learning something new from the other person.' },
  { id: 'reciprocity', ro: 'Reciprocitate', en: 'Reciprocity', x: .50, y: .84, roDetail: 'Spațiul oferit fiecăruia pentru a participa, fără a impune un raport 50/50.', enDetail: 'Room for both people to participate, without imposing a 50/50 split.' },
  { id: 'rhythm', ro: 'Ritm', en: 'Rhythm', x: .20, y: .72, roDetail: 'Coordonarea intervențiilor; viteza singură nu dovedește interes.', enDetail: 'Coordination of turns; speed alone does not prove interest.' },
`+s.slice(b);
 put(P+'analytics/analytics.model.mjs',s);
}
// 2. Presentation: names, AI statuses, ratio centers, Flexibility as a count.
{
 let s=await fetchLive(P+'analysis/indicators/presentation.mjs');
 s=one(s,"ro:{names:{clarity:'Claritate',","ro:{names:{curiosity:'Curiozitate',flexibility:'Flexibilitate',clarity:'Claritate',");
 s=one(s,"en:{names:{clarity:'Clarity',","en:{names:{curiosity:'Curiosity',flexibility:'Flexibility',clarity:'Clarity',");
 s=one(s,"    limited:'Prea puține situații eligibile au putut fi verificate pentru a afișa un procent.'},",
  `    limited:'Prea puține situații eligibile au putut fi verificate pentru a afișa un procent.',
    notEnabled:'Analiza AI nu este activată. O poți activa mai sus; rulează doar în conversațiile în care și partenerul a activat-o.',
    aiUnavailable:'Încă nu există conversații analizate de AI în această fereastră.',
    moments:n=>n===1?'1 moment':n+' momente',
    flexibility:'Momente în care ți-ai ajustat poziția după ce ai aflat ceva nou. Se numără doar cazurile clare, de aceea nu afișăm procent.',
    curiosityCounts:(s,n)=>\`Interes real pentru celălalt în \${s} din \${n} răspunsuri evaluabile.\`,
    aiNote:(r,n,e)=>\`Analiză AI pe \${r} din \${n} conversații (\${e} răspunsuri ale tale).\`},`);
 s=one(s,"    limited:'Too few eligible situations could be verified to show a percentage.'},",
  `    limited:'Too few eligible situations could be verified to show a percentage.',
    notEnabled:'The AI analysis is off. You can turn it on above; it runs only in conversations where your partner turned it on too.',
    aiUnavailable:'No AI-analyzed conversations in this window yet.',
    moments:n=>n===1?'1 moment':n+' moments',
    flexibility:'Moments when you adjusted your position after learning something new. Only clear cases count, so no percentage is shown.',
    curiosityCounts:(s,n)=>\`Genuine interest in the other person in \${s} of \${n} evaluable replies.\`,
    aiNote:(r,n,e)=>\`AI analysis of \${r} of \${n} conversations (\${e} of your replies).\`},`);
 s=one(s,"  if(status==='incomplete')result.description=copy.incomplete(row.available,row.planned);",
  `  if(status==='not-enabled')result.description=copy.notEnabled;
  else if(status==='ai-unavailable')result.description=copy.aiUnavailable;
  else if(status==='counted'){result.label=copy.moments(row.moments);result.description=copy.flexibility;}
  else if(status==='incomplete')result.description=copy.incomplete(row.available,row.planned);`);
 s=one(s,"    const expression=center==='expression',adjusted=!expression&&formula!=='raw';",
  "    const expression=center==='expression'||row.ratio===true,adjusted=!expression&&formula!=='raw';");
 s=one(s,"    result.description=copy.counts(row.counts.support,row.denominator,expression);",
  "    result.description=center==='curiosity'?copy.curiosityCounts(row.counts.support,row.denominator):copy.counts(row.counts.support,row.denominator,expression);");
 s=one(s,"  if(row.productCoverage?.eligible){",
  "  if(row.ai)result.note=[result.note,copy.aiNote(f.format(row.ai.rooms),f.format(row.ai.of),f.format(row.ai.eligible))].filter(Boolean).join(' ');\n  if(row.productCoverage?.eligible){");
 put(P+'analysis/indicators/presentation.mjs',s);
}
// 3. Synapse: a counted center is labelled like Rhythm (no light value), cache keys bumped.
{
 let s=await fetchLive(P+'analysis/indicators/synapse.mjs');
 s=one(s,"  if(row.center==='rhythm'&&row.status==='visible')","  if((row.center==='rhythm'&&row.status==='visible')||row.status==='counted')");
 s=one(s,"./presentation.mjs?v=20261204-product-v1","./presentation.mjs?v="+V);
 put(P+'analysis/indicators/synapse.mjs',s);
}
// 4. Final reflection: six centers in order.
{
 let s=await fetchLive(P+'analysis/indicators/final-reflection.mjs');
 s=one(s,"import {CENTERS} from './calculator.mjs';","import {SIX_CENTERS as CENTERS} from './six-centers.mjs?v="+V+"';");
 s=one(s,"./presentation.mjs?v=20261204-product-v1","./presentation.mjs?v="+V);
 put(P+'analysis/indicators/final-reflection.mjs',s);
}
// 5. New modules (from the application sources).
for(const name of ['semantic-v2-summary.mjs','six-centers.mjs']){
 let s=await readFile(join(root,'frontend/analysis/indicators',name),'utf8');
 if(name==='six-centers.mjs')s=one(s,"from './semantic-v2-summary.mjs';","from './semantic-v2-summary.mjs?v="+V+"';");
 put(P+'analysis/indicators/'+name,s);
}
// 6. Release: consent panel, six-center projection, product copy.
{
 let s=await fetchLive(P+'release.mjs');
 s=one(s,"import { openReleaseSummaryReader } from './summary-reader.mjs';",
  `import { openReleaseSummaryReader } from './summary-reader.mjs';
import { projectSixCenters } from './analysis/indicators/six-centers.mjs?v=${V}';
import { getApp } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-app.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';`);
 for(const m of ['presentation','synapse','final-reflection'])
  s=one(s,`./analysis/indicators/${m}.mjs?v=20261204-product-v1`,`./analysis/indicators/${m}.mjs?v=${V}`);
 s=one(s,"    productScope: 'Procentele semantice descriu numai situațiile pe care regulile le-au putut verifica, nu întreaga conversație.',",
  `    productScope: 'Ascultarea, Exprimarea, Curiozitatea și Flexibilitatea vin din analiza AI a conversațiilor în care ambii participanți au activat-o. Descriu doar răspunsurile tale evaluabile, nu persoana ta.',
    aiTitle: 'Analiza AI a conversațiilor', aiOn: 'Activată', aiOff: 'Dezactivată', aiEnable: 'Activează analiza AI', aiDisable: 'Dezactivează analiza AI',
    aiText: 'Opțional. Când este activată la tine și la partener, la finalul conversației textul ei este trimis securizat serverului VibeLink și modelului AI (Qwen, prin furnizorul DeepInfra) pentru a calcula Ascultarea, Exprimarea, Curiozitatea și Flexibilitatea. VibeLink nu salvează textul; rămân doar numerele, criptate pe acest dispozitiv. Alegerea partenerului nu îți este afișată.',
    aiError: 'Setarea nu poate fi încărcată acum.', aiClosed: 'Analiza AI nu este disponibilă momentan.',`);
 s=one(s,"    productScope: 'Semantic percentages describe only the situations the rules could verify, not the whole conversation.',",
  `    productScope: 'Listening, Expression, Curiosity and Flexibility come from the AI analysis of conversations where both participants turned it on. They describe only your evaluable replies, not you as a person.',
    aiTitle: 'AI conversation analysis', aiOn: 'On', aiOff: 'Off', aiEnable: 'Turn on AI analysis', aiDisable: 'Turn off AI analysis',
    aiText: 'Optional. When it is on for you and your partner, at the end of the conversation its text is sent securely to the VibeLink server and the AI model (Qwen, via the provider DeepInfra) to calculate Listening, Expression, Curiosity and Flexibility. VibeLink does not store the text; only the numbers remain, encrypted on this device. Your partner’s choice is not shown to you.',
    aiError: 'The setting cannot be loaded right now.', aiClosed: 'The AI analysis is not available right now.',`);
 s=one(s,"async function readWindow({ owner, isCurrent, fetchPage, product }) {","async function readWindow({ owner, isCurrent, fetchPage, product, consent = null }) {");
 s=one(s,"  return { view };\n}","  return { view: product ? projectSixCenters(view, { roomIds: progress.roomIds, owner, localFacts: facts, consent }) : view };\n}");
 s=one(s,"  const isSemantic = id => id !== 'reciprocity' && id !== 'rhythm';",
  "  const isSemantic = id => !product && id !== 'reciprocity' && id !== 'rhythm';");
 s=one(s,"  const refresh = add(root, 'button', copy.refresh, 'account-analysis-refresh'); refresh.type = 'button';",
  `  const refresh = add(root, 'button', copy.refresh, 'account-analysis-refresh'); refresh.type = 'button';
  let consentState = null;
  const consentPanel = product ? add(root, 'section', null, 'ai-semantic-consent') : null;
  if (consentPanel) {
    progress.before(consentPanel);
    consentPanel.setAttribute('aria-labelledby', 'ai-semantic-consent-title');
    const head = add(consentPanel, 'h2', copy.aiTitle, 'ai-semantic-consent-title');
    const state = add(head, 'span', '', 'ai-semantic-consent-state');
    add(consentPanel, 'p', copy.aiText);
    const toggle = add(consentPanel, 'button', copy.aiEnable, 'ai-semantic-consent-toggle'); toggle.type = 'button'; toggle.disabled = true;
    const status = add(consentPanel, 'p', '', 'ai-semantic-consent-status'); status.setAttribute('role', 'status');
    const consentCall = httpsCallable(getFunctions(getApp(), 'us-central1'), 'semanticAnalysisConsentV1', { timeout: 15000 });
    const show = data => {
      if (signal.aborted || uid !== currentUid()) return;
      consentState = data?.available === true ? data.enabled === true : null;
      consentPanel.dataset.enabled = String(consentState === true);
      state.textContent = consentState === null ? '' : ' · ' + (consentState ? copy.aiOn : copy.aiOff);
      toggle.textContent = consentState ? copy.aiDisable : copy.aiEnable;
      toggle.setAttribute('aria-pressed', String(consentState === true));
      toggle.disabled = consentState === null;
      status.textContent = data?.available === false ? copy.aiClosed : '';
    };
    const failed = () => { if (!signal.aborted) { toggle.disabled = false; status.textContent = copy.aiError; } };
    consentCall({ mode: 'get' }).then(r => show(r.data), failed);
    toggle.addEventListener('click', () => {
      toggle.disabled = true;
      consentCall({ mode: 'set', enabled: consentState !== true })
        .then(r => { show(r.data); void session.refresh(); }, failed);
    }, { signal });
  }`);
 s=one(s,"    readWindow: options => readWindow({ ...options, product }),","    readWindow: options => readWindow({ ...options, product, consent: consentState }),");
 put(P+'release.mjs',s);
}
// 7. Styles for the consent panel.
{
 let s=await fetchLive(P+'release.css');
 s+=`#analytics-view [data-analytics-v1-release] #ai-semantic-consent { margin: 1rem 0 .4rem; padding: 1rem; border: 1px solid var(--border-color, #8398ba75); border-radius: .85rem; background: var(--card-bg); }
#analytics-view [data-analytics-v1-release] #ai-semantic-consent h2 { margin: 0 0 .4rem; font-size: 1.1rem; }
#analytics-view [data-analytics-v1-release] #ai-semantic-consent p { margin: .3rem 0; line-height: 1.45; }
#analytics-view [data-analytics-v1-release] #ai-semantic-consent-toggle { margin-top: .5rem; padding: .5rem .85rem; border: 1px solid var(--border-color, #8398ba75); border-radius: .6rem; background: var(--card-bg); color: var(--text-main); font: inherit; cursor: pointer; }
#analytics-view [data-analytics-v1-release] #ai-semantic-consent[data-enabled="true"] #ai-semantic-consent-toggle { border-color: #91dafb; }
#analytics-view [data-analytics-v1-release] .indicator-synapse .indicator-synapse-node[data-state="counted"] { border-style:solid; background:#102e49; }
`;
 put(P+'release.css',s);
}
// 8. gate.mjs loads release.mjs; bump its cache key so the new module graph is fetched together.
{
 let s=await fetchLive(P+'gate.mjs');
 s=one(s,"import('./release.mjs?v=20261204-product-v1')","import('./release.mjs?v="+V+"')");
 put(P+'gate.mjs',s);
}

await mkdir(join(stage,'overlay'),{recursive:true});
const files=[];
for(const [path,data] of [...out].sort(([a],[b])=>a.localeCompare(b))){
 await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});
 await writeFile(join(stage,'overlay',path),data);
 files.push({path,sha256:sha(data),bytes:data.length,liveSha256:live[path]?.sha256??null});
}
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({builtAt:new Date().toISOString(),version:V,files},null,2)+'\n');
console.log(JSON.stringify({files:files.length,stage}));
