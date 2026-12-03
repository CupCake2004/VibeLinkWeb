// Freeze the isolated Home + Functions change. Only Hosting/Cloud metadata
// GETs and local writes. No permission writes, inference or deployment.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root=fileURLToPath(new URL('../../../../',import.meta.url));
const output=join(root,'output/private-evaluation/2026-11-30-analytics-v1-production-pilot');
const project='vibelink3-888ba';
const baseVersion=process.argv[3];
assert.match(baseVersion??'',/^[a-f0-9]{16}$/,'pass the audited active Hosting version ID');
const base=`sites/${project}/versions/${baseVersion}`;
const region='us-central1', newFunction='conversationStructuralWebV1';
const names=[newFunction,'sendConversationE2eeEnvelopePilot','startConversationE2eePilot','startConversationV2',
  'resumeConversationV2','cancelConversationV2','endConversationV2'];
const hash=b=>createHash('sha256').update(b).digest('hex'), hostHash=b=>hash(gzipSync(b,{level:9}));
const json=x=>JSON.stringify(x,null,2)+'\n';
assert(process.argv.length===4,'pass the writer component and the audited active Hosting version ID');
const writer=resolve(process.argv[2]), writerManifest=await readFile(join(writer,'manifest.json'));
const overlay=new Map(), cloud=new Map();
for(const row of JSON.parse(writerManifest).files){const b=await readFile(join(writer,'overlay',row.path));assert.equal(hash(b),row.sha256);overlay.set(row.path,b);}

const cli=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({project,projectRoot:root,...cli('./auth.js').getProjectDefaultAccount(root)});
const headers={Authorization:'Bearer '+await cli('./apiv2.js').getAccessToken()};
const api='https://firebasehosting.googleapis.com/v1beta1';
const get=async(url,status=200)=>{
  const r=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(15000)});assert.equal(r.status,status,new URL(url).pathname);return r.json();
};
const active=async()=>(await get(`${api}/sites/${project}/releases?pageSize=1`)).releases?.[0]?.version?.name;
assert.equal(await active(),base);
const baseInfo=await get(`${api}/${base}?fields=name,status,fileCount,config`);
assert.equal(baseInfo.status,'FINALIZED');
const baseFiles={};let token='';
do{
  const page=await get(`${api}/${base}/files?pageSize=500${token?'&pageToken='+encodeURIComponent(token):''}`);
  for(const f of page.files)baseFiles[f.path.replace(/^\//,'')]=f.hash;token=page.nextPageToken;
}while(token);
assert.equal(Object.keys(baseFiles).length,Number(baseInfo.fileCount));
const origin=`https://${project}.web.app`;
const reference=new Map();
async function publicAsset(path){
  if(reference.has(path))return reference.get(path);
  const r=await fetch(`${origin}/${path}?structuralWebBase=${baseVersion}`,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  assert(r.ok,path);const bytes=Buffer.from(await r.arrayBuffer());assert.equal(hostHash(bytes),baseFiles[path],path);
  reference.set(path,bytes);return bytes;
}
const entry='home/home.script.js', live=(await publicAsset(entry)).toString('utf8');
const html=(await publicAsset('home/home.html')).toString('utf8');
const analyticsReader='analytics/v1-release/summary-reader.mjs';
await publicAsset(analyticsReader);
assert.match(html,/id="connect-now-btn"/);
assert.match(live,/ChatController.*from.*chat\.script\.js/);
const init='        UserHomeLogic.init();';assert.equal(live.split(init).length,2);
const eol=live.includes('\r\n')?'\r\n':'\n';
overlay.set(entry,Buffer.from(`import { wireStructuralHome } from './structural-web-gate.mjs';${eol}`+
  live.replace(init,`${init}${eol}        wireStructuralHome(document.getElementById('connect-now-btn'));`)));
for(const p of ['home/structural-web-chat.mjs','home/structural-web-gate.mjs','home/structural-web-optimistic.mjs','home/structural-web.css',
  'crypto/firebase-conversation-e2ee-relay.mjs','crypto/retrying-inbox.mjs']){
  const b=await readFile(join(root,'frontend',p),'utf8');
  if(p.endsWith('/structural-web-gate.mjs'))assert.equal(b.split('STRUCTURAL_WEB_ENABLED = false;').length,2);
  overlay.set(p,Buffer.from(p.endsWith('/structural-web-gate.mjs')?b.replace('STRUCTURAL_WEB_ENABLED = false;','STRUCTURAL_WEB_ENABLED = true;'):b));
}
for(const [p,bytes] of overlay){
  assert(p===entry||!Object.hasOwn(baseFiles,p),`unexpected replacement: ${p}`);
  assert(!/qa\.|-qa|replay|postanalysis|qwen|deepinfra|models\//i.test(p));
  if(p===entry||p.startsWith('vendor/')||!p.endsWith('.mjs'))continue;
  for(const [,literal,dynamic] of bytes.toString().matchAll(/\bfrom\s+['"]([^'"]+)['"]|\b(?:import\s*\(|new URL\(\s*)['"]([^'"]+)['"]/g)){
    const ref=literal??dynamic;
    if(/^https:\/\/www\.gstatic\.com\/firebasejs\/10\.11\.1\/firebase-[-a-z]+\.js$/.test(ref))continue;
    assert(ref.startsWith('.'),`${p}: ${ref}`);
    const path=posix.normalize(posix.join(posix.dirname(p),ref.split('?')[0]));
    if(path==='login/firebase-config.js'){await publicAsset(path);continue;}
    assert(overlay.has(path),`${p}: missing ${path}`);
  }
}
const gcf=`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/${region}/functions`;
const observed={};
for(const name of names){
  const meta=await get(`${gcf}/${name}?fields=name,state,labels,buildConfig(runtime,entryPoint)`,name===newFunction?404:200);
  observed[name]=name===newFunction?{state:'absent'}:{state:meta.state,runtime:meta.buildConfig?.runtime,codebase:meta.labels?.['firebase-functions-codebase']??'default'};
  if(name!==newFunction)assert.equal(observed[name].state,'ACTIVE');
}
// All functions targeted together must keep the existing codebase.
const groups=new Set(names.slice(1).map(n=>observed[n].codebase));
assert.equal(groups.size,1,'legacy functions have distinct codebases; do not move them');
const [codebase]=groups;
assert.match(codebase,/^[a-z0-9_-]+$/);
const wrappers=[['conversation.structural-web.functions.js',[newFunction]],['conversation.e2ee.functions.js',names.slice(1,3)],
  ['conversation.functions.js',names.slice(3)]];
const reqSeen=new Set();
async function collect(name){
  assert.match(name,/^(?:conversation[.a-z0-9-]+|daily-riddle\.logic)\.js$/);
  if(reqSeen.has(name))return;reqSeen.add(name);
  const bytes=await readFile(join(root,'functions',name));cloud.set('cloud/'+name,bytes);
  for(const [,path] of bytes.toString('utf8').matchAll(/(?:require|import)\(['"]([^'"]+)['"]\)/g)){
    if(path.startsWith('./'))await collect(path.slice(2)+(path.endsWith('.js')?'':'.js'));
    else assert.match(path,/^(?:node:crypto|firebase-(?:functions|admin)(?:\/[a-z0-9/]+)?|@open-e2ee\/signal-protocol-sdk\/keys)$/);
  }
}
for(const [file] of wrappers)await collect(file);
const prior=join(output,'function-only/cloud');
const pkg=JSON.parse(await readFile(join(prior,'package.json'))), lock=JSON.parse(await readFile(join(root,'functions/package-lock.json')));
pkg.name='vibelink-structural-web-1';
const e2ee='@open-e2ee/signal-protocol-sdk';
assert.equal(lock.packages[`node_modules/${e2ee}`].version,'10.1.0');
pkg.dependencies[e2ee]='10.1.0';
const stmt=wrappers.flatMap(([p,keys])=>keys.map(n=>`exports.${n}=require('./${p}').${n};`)).join('\n');
cloud.set('cloud/index.js',Buffer.from(`'use strict';\nconst assert=require('node:assert/strict');\nconst project=${JSON.stringify(project)};\n`+
  `if(process.env.GCLOUD_PROJECT) assert.equal(process.env.GCLOUD_PROJECT,project);\n`+
  `if(process.env.FIREBASE_CONFIG?.startsWith('{')) assert.equal(JSON.parse(process.env.FIREBASE_CONFIG).projectId,project);\n`+
  `require('firebase-admin/app').initializeApp();\n${stmt}\n`));
cloud.set('cloud/package.json',Buffer.from(json(pkg)));cloud.set('cloud/package-lock.json',Buffer.from(json(lock)));
cloud.set('firebase.json',Buffer.from(json({functions:[{source:'cloud',codebase,runtime:'nodejs22',ignore:['node_modules','firebase-debug.log','firebase-debug.*.log']}]})));
cloud.set('.firebaserc',Buffer.from(json({projects:{default:project}})));
assert.equal(await active(),base);
const control=await get(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/conversation_analytics_rollout/v1_reciprocity?mask.fieldPaths=enabled`);
assert.equal(control.fields.enabled.booleanValue,false,'Analytics must remain closed');

await mkdir(output,{recursive:true});const stage=await mkdtemp(join(output,'structural-web-release-'));
const put=async(name,bytes)=>{const file=join(stage,name);await mkdir(dirname(file),{recursive:true});await writeFile(file,bytes,{flag:'wx'});};
for(const [p,b] of cloud)await put('backend/'+p,b);
const cloudDir=join(stage,'backend/cloud');
const installed=spawnSync(process.platform==='win32'?'npm.cmd':'npm',
 ['install','--package-lock-only','--offline','--ignore-scripts','--omit=dev','--no-audit','--no-fund'],
 {cwd:cloudDir,stdio:'inherit',shell:process.platform==='win32'});
assert.equal(installed.status,0,'standalone dependency resolution failed');
const lockBytes=await readFile(join(cloudDir,'package-lock.json')), standalone=JSON.parse(lockBytes);
assert.deepEqual(standalone.packages[''].dependencies,pkg.dependencies);
for(const dep of Object.values(standalone.packages))assert(!dep.link&&!dep.resolved?.startsWith('file:'));
cloud.set('cloud/package-lock.json',lockBytes);
for(const [p,b] of overlay)await put('overlay/'+p,b);
for(const [p,b] of reference)await put('reference/'+p,b);
const baseline=json({project,version:base,config:baseInfo.config,files:baseFiles});await put('hosting-base.json',baseline);
const manifest=json({project,base,backend:{codebase,targets:names,observed,
  files:[...cloud].map(([p,b])=>({path:p,sha256:hash(b)}))},hosting:{baselineSha256:hash(baseline),
  analyticsReaderSha256:hash(reference.get(analyticsReader)),totalAfterOverlay:Object.keys(baseFiles).length+overlay.size-1,
  modified:[entry],added:overlay.size-1,removed:0,files:[...overlay].map(([p,b])=>({path:p,sha256:hash(b),hostingHash:hostHash(b),prior:baseFiles[p]??null}))},
  writerManifestSha256:hash(writerManifest),activation:{control:'conversation_structural_web/v1',requiresFreshApproval:true,
    participants:2,durationMinutes:15,maxRooms:1,maxWindowMinutes:60,analyticsPilot:false},rulesChanges:false,models:false});
await put('manifest.json',manifest);
console.log(JSON.stringify({stage,manifestSha256:hash(manifest),functionTargets:names,modifiedHosting:1,addedHosting:overlay.size-1,codebase}));
