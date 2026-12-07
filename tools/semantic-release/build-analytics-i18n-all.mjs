// Moves every Analytics text to the global LanguageProvider (ro/en dictionaries; other languages
// fall back to English): release.mjs COPY, presentation.mjs COPY (templates with {placeholders} and
// separate singular/plural keys) and the center descriptions. The local dictionaries are replaced by
// lookups. Patches LIVE files and adds the keys to the project's language_manager.script.js too.
// Usage: node tools/semantic-release/build-analytics-i18n-all.mjs <stageDir>
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');const files=[];
const live=async p=>{const r=await fetch('https://vibelink3-888ba.web.app/'+p,{cache:'no-store'});assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer()).toString('utf8');};
async function put(path,before,after){assert.notEqual(after,before,path);await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),after);
 files.push({path,sha256:sha(Buffer.from(after)),bytes:Buffer.byteLength(after),liveSha256:sha(Buffer.from(before))});}
const P='analytics/v1-release/';
const KEYS={en:{},ro:{}};
const add=(key,en,ro)=>{assert(typeof en==='string'&&typeof ro==='string',key);KEYS.en[key]=en;KEYS.ro[key]=ro;};
const LOOKUP="const t = key => window.LanguageProvider?.getText?.(key) ?? key;\nconst tf = (key, values) => t(key).replace(/\\{(\\w+)\\}/gu, (all, name) => Object.hasOwn(values, name) ? String(values[name]) : all);\n";

// 1. release.mjs COPY (plain strings) -> analytics_ui_<key>, read through a proxy (code unchanged).
const r0=await live(P+'release.mjs');let r=r0;
const ra=r.indexOf('const COPY = {'),rb=r.indexOf('\n};\n',ra)+4;assert(ra>0&&rb>ra,'release COPY');
const releaseCopy=new Function('return '+r.slice(ra+'const COPY = '.length,rb-2))();
for(const k of Object.keys(releaseCopy.ro)){assert(typeof releaseCopy.ro[k]==='string','release copy must be plain: '+k);add('analytics_ui_'+k,releaseCopy.en[k],releaseCopy.ro[k]);}
r=r.slice(0,ra)+`// All texts come from the global LanguageProvider (keys analytics_ui_*).
const COPY_TEXT = new Proxy({}, { get: (_, key) => typeof key === 'string' ? t('analytics_ui_' + key) : undefined });
const COPY = { ro: COPY_TEXT, en: COPY_TEXT };
`+r.slice(rb);
r=r.replace("find('analytics-center-description').textContent = CENTERS.find(c => c.id === node.id)?.[lang + 'Detail'] ?? '';",
 "find('analytics-center-description').textContent = CENTERS.some(c => c.id === node.id) ? t('analytics_center_' + node.id + '_detail') : '';");
assert(r.includes("t('analytics_center_' + node.id + '_detail')"),'center detail');
if(!r.startsWith('const t = key =>'))r=LOOKUP+r;else r=r.replace('const t = key => window.LanguageProvider?.getText?.(key) ?? key;\n',LOOKUP);
await put(P+'release.mjs',r0,r);

// 2. Center names and descriptions.
const m=await live(P+'analytics/analytics.model.mjs');
const ma=m.indexOf('export const CENTERS = Object.freeze(['),mb=m.indexOf(']);',ma)+2;
for(const c of new Function('return '+m.slice(ma+'export const CENTERS = Object.freeze('.length,mb-1))())add('analytics_center_'+c.id+'_detail',c.enDetail,c.roDetail);
const p0=await live(P+'analysis/indicators/presentation.mjs');
const pa=p0.indexOf('export const COPY=Object.freeze({'),pb=p0.indexOf('\n});\n',pa)+5;assert(pa>0&&pb>pa,'presentation COPY');
const presentation=new Function('return '+p0.slice(pa+'export const COPY=Object.freeze('.length,pb-3))();
for(const [id,ro] of Object.entries(presentation.ro.names))add('analytics_center_'+id,presentation.en.names[id],ro);

// 3. presentation.mjs: static strings and templates.
const plain=Object.keys(presentation.ro).filter(k=>typeof presentation.ro[k]==='string');
for(const k of plain)add('analytics_p_'+k,presentation.en[k],presentation.ro[k]);
add('analytics_p_notEnabled','The AI analysis is off. You can turn it on on this page; it runs only in conversations where your partner turned it on too.',
 'Analiza AI nu este activată. O poți activa din această pagină; rulează doar în conversațiile în care și partenerul a activat-o.');
const T=(k,en,ro)=>add('analytics_p_'+k,en,ro);
T('incomplete','Analysis incomplete: {a} of {n} results available.','Analiză incompletă: {a} din {n} rezultate disponibile.');
T('counts_expression','A personal position was identified in {s} of {n} evaluable contributions.','Poziție proprie identificată în {s} din {n} contribuții evaluabile.');
T('counts','{s} of {n} evaluated situations','{s} din {n} situații evaluate');
T('turns','{own} of {total} turns','{own} din {total} ture');
T('sent_one','{label} message sent.','{label} mesaj trimis.');T('sent_many','{label} messages sent.','{label} mesaje trimise.');
T('intervals_one','{n} comparable interval.','{n} interval comparabil.');T('intervals_many','{n} comparable intervals.','{n} intervale comparabile.');
T('coverage','{v} of {n} eligible situations verified by rules.','{v} din {n} situații eligibile verificate prin reguli.');
T('moments_one','1 moment','1 moment');T('moments_many','{n} moments','{n} momente');
T('curiosity_counts','Genuine interest in the other person in {s} of {n} evaluable replies.','Interes real pentru celălalt în {s} din {n} răspunsuri evaluabile.');
T('ai_note','AI analysis of {r} of {n} conversations ({e} of your replies).','Analiză AI pe {r} din {n} conversații ({e} răspunsuri ale tale).');
const getters=plain.map(k=>`  get ${k}() { return t('analytics_p_${k}'); },`).join('\n');
const presentationCopy=`// All texts come from the global LanguageProvider (keys analytics_p_*, analytics_center_*).
const TEXT = Object.freeze({
  names: new Proxy({}, { get: (_, id) => typeof id === 'string' ? t('analytics_center_' + id) : undefined }),
${getters}
  incomplete: (a, n) => tf('analytics_p_incomplete', { a, n }),
  counts: (s, n, expr) => tf(expr ? 'analytics_p_counts_expression' : 'analytics_p_counts', { s, n }),
  turns: (own, total) => tf('analytics_p_turns', { own, total }),
  sent: (count, label) => tf(count === 1 ? 'analytics_p_sent_one' : 'analytics_p_sent_many', { label }),
  intervals: n => tf(n === 1 ? 'analytics_p_intervals_one' : 'analytics_p_intervals_many', { n }),
  coverage: (v, n) => tf('analytics_p_coverage', { v, n }),
  moments: n => tf(n === 1 ? 'analytics_p_moments_one' : 'analytics_p_moments_many', { n }),
  curiosityCounts: (s, n) => tf('analytics_p_curiosity_counts', { s, n }),
  aiNote: (r, n, e) => tf('analytics_p_ai_note', { r, n, e }),
});
export const COPY = Object.freeze({ ro: TEXT, en: TEXT });
`;
const fnKeys=Object.keys(presentation.ro).filter(k=>typeof presentation.ro[k]==='function');
for(const k of fnKeys)assert(presentationCopy.includes(`  ${k}: `),'missing template for '+k);
let pres=p0.slice(0,pa)+presentationCopy+p0.slice(pb);
pres=LOOKUP+pres;
await put(P+'analysis/indicators/presentation.mjs',p0,pres);

// 4. Dictionaries (live file + project copy).
function addKeys(text){
 for(const lang of ['en','ro']){
  const mm=text.match(lang==='en'?/^ {8}en: \{(\r?\n)/mu:/^ {8}ro: \{(\r?\n)/mu);assert(mm,'dictionary '+lang);
  const start=text.indexOf(mm[0]),next=text.slice(start+mm[0].length).search(/^ {8}[a-z]{2}: \{\r?$/mu);
  const section=next<0?text.slice(start):text.slice(start,start+mm[0].length+next);
  const missing=Object.entries(KEYS[lang]).filter(([k])=>!section.includes(JSON.stringify(k)+':'));
  if(!missing.length)continue;
  text=text.replace(mm[0],mm[0]+missing.map(([k,v])=>`            ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join(mm[1])+mm[1]);
 }
 return text;}
const lm0=await live('themes/language_manager.script.js');await put('themes/language_manager.script.js',lm0,addKeys(lm0));
const local=join(root,'frontend/themes/language_manager.script.js');await writeFile(local,addKeys(await readFile(local,'utf8')));
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files},null,2));await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));
await writeFile(join(stage,'keys.json'),JSON.stringify(KEYS,null,1));
console.log(JSON.stringify({files:files.map(f=>f.path),keys:Object.keys(KEYS.en).length}));
