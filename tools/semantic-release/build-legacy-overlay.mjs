// Regular (guest / not eligible) Analytics screen: same six centers and copy as the product screen.
// Patches LIVE analytics.model.mjs, analytics.script.js and analytics.html. Usage: node ... <stageDir>
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {mkdir,readFile,writeFile} from 'node:fs/promises';import {dirname,join,resolve} from 'node:path';
const stage=resolve(process.argv[2]??'');const sha=b=>createHash('sha256').update(b).digest('hex');
const live=async p=>{const r=await fetch('https://vibelink3-888ba.web.app/'+p,{cache:'no-store'});assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer()).toString('utf8');};
const one=(t,a,b)=>{assert.equal(t.split(a).length,2,'anchor: '+a.slice(0,80));return t.replace(a,()=>b);};
let manifest={files:[]};try{manifest=JSON.parse(await readFile(join(stage,'analytics-overlay.json'),'utf8'));}catch{}
async function patch(path,fn){const before=await live(path),after=fn(before);if(after===before)return;
 await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),after);
 manifest.files=manifest.files.filter(f=>f.path!==path);manifest.files.push({path,sha256:sha(Buffer.from(after)),bytes:Buffer.byteLength(after),liveSha256:sha(Buffer.from(before))});}
// Six centers from the live product model (single source of positions and descriptions).
const product=await live('analytics/v1-release/analytics/analytics.model.mjs');
const block=t=>{const a=t.indexOf('export const CENTERS = Object.freeze([');const b=t.indexOf(']);',a);assert(a>=0&&b>a);return [a,b+3];};
const [pa,pb]=block(product),six=product.slice(pa,pb);assert(six.includes("id: 'curiosity'")&&six.includes("id: 'flexibility'"));
await patch('analytics/analytics.model.mjs',s=>{if(s.includes("id: 'curiosity'"))return s;const [a,b]=block(s);s=s.slice(0,a)+six+s.slice(b);
 return one(s,`      !Array.isArray(input.dimensions) || input.dimensions.length !== 8) throw new Error('unsupported-analysis');`,
  `      !Array.isArray(input.dimensions)) throw new Error('unsupported-analysis');`)
  .replace(/  if \(ids\.size !== 8 \|\| CENTERS\.some\(c => !ids\.has\(c\.id\)\) \|\|\n/u,'  if (');});
await patch('analytics/analytics.script.js',s=>s.includes('Șase direcții')?s:s
 .replace("subtitle: 'Opt direcții, construite din felul în care conversați.'","subtitle: 'Șase direcții, construite din felul în care conversați.'")
 .replace("subtitle: 'Eight directions, shaped by how you communicate.'","subtitle: 'Six directions, shaped by how you communicate.'")
 .replace('Interpretarea celor opt direcții urmează separat.','Interpretarea celor șase direcții urmează separat.')
 .replace('Interpretation of the eight directions is a separate next step.','Interpretation of the six directions is a separate next step.'));
await patch('analytics/analytics.html',s=>s.replace('Opt direcții, construite din felul în care conversați.','Șase direcții, construite din felul în care conversați.').replace('<h2 id="analytics-center-title">Claritate</h2>','<h2 id="analytics-center-title">Ascultare</h2>'));
await writeFile(join(stage,'analytics-overlay.json'),JSON.stringify({files:manifest.files},null,2));
try{await readFile(join(stage,'home-overlay.json'));}catch{await writeFile(join(stage,'home-overlay.json'),JSON.stringify({files:[]}));}
console.log(JSON.stringify({files:manifest.files.map(f=>f.path)}));
