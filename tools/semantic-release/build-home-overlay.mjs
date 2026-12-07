// Rebuilds the live encrypted Home bundle from the application sources with Codex's assembler
// and writes only the files that differ from live into <stage>/overlay. No deploy.
// Usage: node tools/semantic-release/build-home-overlay.mjs <stageDir>
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url)),stage=resolve(process.argv[2]??'');
assert(process.argv.length===3,'stage directory required');
// Codex's Home assembler (byte-identical copy kept as a build tool); esbuild from tools/e2ee.
const {buildHomeAssets}=await import(new URL('../release/production-home-src/assemble.mjs',import.meta.url));
const bundler=await import(new URL('../e2ee/node_modules/esbuild/lib/main.js',import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const get=async p=>{const r=await fetch('https://vibelink3-888ba.web.app/'+p,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000)});assert.equal(r.status,200,p);return Buffer.from(await r.arrayBuffer());};
const homeJs=(await get('home/home.script.js')).toString().replace('./encrypted-v1/entry.mjs?v=20261204-product-v1','./encrypted-v1/entry.mjs?v=20261204-encrypted-home');
const homeHtml=(await get('home/home.html')).toString();
const {assets}=await buildHomeAssets(root,homeJs,homeHtml,{productRelease:true,bundler});
const files=[];
for(const [path,data] of assets){
 const live=await get(path);
 if(sha(live)===sha(data))continue;
 assert(['home/encrypted-v1/controller.mjs','home/encrypted-v1/vault.mjs','home/encrypted-v1/entry.mjs','home/encrypted-v1/chat.css'].includes(path),'unexpected Home change: '+path);
 await mkdir(dirname(join(stage,'overlay',path)),{recursive:true});await writeFile(join(stage,'overlay',path),data);
 files.push({path,sha256:sha(data),bytes:data.length,liveSha256:sha(live)});
}
await writeFile(join(stage,'home-overlay.json'),JSON.stringify({builtAt:new Date().toISOString(),files},null,2)+'\n');
console.log(JSON.stringify({changed:files.map(f=>f.path)}));
