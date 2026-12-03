// Read-only Firebase preflight and local Hosting overlay. No deploy path.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';

const project='vibelink3-888ba',prefix='analytics/v1-release/',entry='analytics/analytics.script.js';
const [expectedId]=process.argv.slice(2);
assert(process.argv.length===3&&/^[a-f0-9]{16}$/u.test(expectedId??''),'Pass the audited live Hosting version ID');
const root=fileURLToPath(new URL('../../../../',import.meta.url));
const parent=join(root,'output/private-evaluation/2026-12-03-analytics-v1-final-reflection');
const base='sites/'+project+'/versions/'+expectedId;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const hostingHash=bytes=>sha(gzipSync(bytes,{level:9}));
const json=x=>JSON.stringify(x,null,2)+'\n';
const attempt='20261203-final-reflection-v1';
const cli=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({project,projectRoot:root,...cli('./auth.js').getProjectDefaultAccount(root)});
const headers={Authorization:'Bearer '+await cli('./apiv2.js').getAccessToken()};
const hosted='https://firebasehosting.googleapis.com/v1beta1';
const site='https://'+project+'.web.app';
async function get(url){
 const result=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(20000)});
 assert.equal(result.status,200,'Read failed: '+new URL(url).pathname);
 return result.json();
}
const live=async()=>(await get(hosted+'/sites/'+project+'/releases?pageSize=1')).releases?.[0];
const rollout=async()=>(await get('https://firestore.googleapis.com/v1/projects/'+project+
 '/databases/(default)/documents/conversation_analytics_rollout/v1_reciprocity?mask.fieldPaths=enabled')).fields?.enabled?.booleanValue;
const [release,enabled,fn]=await Promise.all([live(),rollout(),
 get('https://cloudfunctions.googleapis.com/v2/projects/'+project+
 '/locations/us-central1/functions/getConversationReciprocityPageV1?fields=state,buildConfig(entryPoint)')]);
assert.equal(release?.version?.name,base,'Hosting base changed');
assert.equal(enabled,false,'Server Analytics access must remain closed');
assert.equal(fn.state,'ACTIVE');assert.equal(fn.buildConfig.entryPoint,'getConversationReciprocityPageV1');
const version=await get(hosted+'/'+base+'?fields=name,status,config,fileCount');
assert.equal(version.status,'FINALIZED');
const inventory=new Map();
let cursor;
do{
 const batch=await get(hosted+'/'+base+'/files?pageSize=500'+(cursor?'&pageToken='+encodeURIComponent(cursor):''));
 for(const {path,hash,status}of batch.files){
  const key=path.replace(/^\//u,'');assert(!inventory.has(key));assert.equal(status,'ACTIVE');
  inventory.set(key,hash);
 }
 cursor=batch.nextPageToken;
}while(cursor);
assert.equal(inventory.size,Number(version.fileCount));
const readLiveFiles=new Map(),overlay=new Map();
async function publicAsset(path){
 assert(!path.includes('..')&&/^[A-Za-z0-9_./-]+$/u.test(path));
 if(!readLiveFiles.has(path)){
  assert(inventory.has(path),'Missing active asset '+path);
  const fetchBytes=fetch(site+'/'+path+'?analytics-v1-reflection-base='+expectedId,
    {redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)}).then(async response=>{
     assert.equal(response.status,200,'CDN read '+path);
     const bytes=Buffer.from(await response.arrayBuffer());
     assert.equal(hostingHash(bytes),inventory.get(path),'Active CDN hash differs: '+path);
     return bytes;
    });
  readLiveFiles.set(path,fetchBytes);
 }
 return readLiveFiles.get(path);
}
const readText=async path=>(await publicAsset(path)).toString('utf8');
const local=path=>readFile(join(root,'frontend',path),'utf8');
const put=(path,text)=>{assert(!overlay.has(path));overlay.set(path,Buffer.from(text));};
const one=(body,from,to)=>{
 assert.equal(body.split(from).length,2,'Unexpected release anchor: '+from);
 return body.replace(from,()=>to);
};
const [legacy,gate,flags,css,oldRelease,home,shell,auth]=await Promise.all([
 readText(entry),readText(prefix+'gate.mjs'),readText(prefix+'analytics/analytics.v1.mjs'),readText(prefix+'release.css'),
 publicAsset(prefix+'release.mjs'),readText('home/home.script.js'),readText('analytics/analytics.html'),readText('login/firebase-config.js'),
]);
assert.equal(sha(oldRelease),'6ab4a9d4cc719081f1b9366e27c8aac73867f83ff1581a1b8e1df5a2f4a26740','Reconcile published release UI before overlay');
assert(shell.includes('id="conversation-analytics"')&&shell.includes('id="analytics-neural-scene"')&&shell.includes('id="analytics-center-note"'));
assert(auth.includes(project)&&auth.includes('initializeAppCheck('));
assert(home.includes('ChatController')&&home.includes('wireStructuralHome'),'Reconcile Home topology before preparation');
const entryImport='./v1-release/gate.mjs';
put(entry,one(legacy,entryImport,entryImport+'?v='+attempt));
const stagedGate=one(one(gate,'./analytics/analytics.v1.mjs','./analytics/analytics.v1.mjs?v='+attempt),
 './release.mjs','./release.mjs?v='+attempt);
put(prefix+'gate.mjs',stagedGate);
put(prefix+'analytics/analytics.v1.mjs',one(flags,'ANALYTICS_V1_RELEASE_ENABLED = true;',
 'ANALYTICS_V1_RELEASE_ENABLED = false;'));
const releaseCode=await readFile(new URL('production-analytics-src/final-reflection-release.mjs',import.meta.url),'utf8');
const releaseWithFreshDependencies=one(one(one(releaseCode,'./analysis/indicators/structural-window.mjs',
 './analysis/indicators/structural-window.mjs?v='+attempt),'./analysis/indicators/final-reflection.mjs',
 './analysis/indicators/final-reflection.mjs?v='+attempt),'./release.css','./release.css?v='+attempt);
put(prefix+'release.mjs',releaseWithFreshDependencies);
for(const name of ['structural-window','final-reflection']){
 const path='analysis/indicators/'+name+'.mjs';
 put(prefix+path,await local(path));
}
const style=await local('analytics/analytics.style.css');
const reflectionStyle=style.split(/\r?\n/u).filter(line=>line.startsWith('#analytics-view #analysis-final-reflection'));
assert.equal(reflectionStyle.length,3);
put(prefix+'release.css',css.trimEnd()+'\n'+reflectionStyle.map(line=>
 line.replace('#analytics-view ','#analytics-view [data-analytics-v1-release] ')).join('\n')+'\n');

const bundledVendor='analytics/neural/vendor/dependencies.js',external=new Set();
const codeDeps=/(?:^|[;\n])\s*(?:import|export)(?:\s+[^;'"]*?\bfrom)?\s*['"]([^'"]+)['"]|\b(?:import\s*\(|new URL\(\s*)['"]([^'"]+)['"]/gm;
const seen=new Set();
async function trace(path,staged){
 const key=(staged?'staged:':'base:')+path;if(seen.has(key))return;seen.add(key);
 const bytes=(staged&&overlay.get(path))||await publicAsset(path);
 if(path===bundledVendor||!/\.m?js$/u.test(path))return;
 const specs=[...bytes.toString('utf8').matchAll(codeDeps)].map(m=>m[1]??m[2]);
 await Promise.all(specs.map(ref=>{
  if(/^https:\/\/www\.gstatic\.com\/firebasejs\/10\.11\.1\/firebase-[-a-z]+\.js$/u.test(ref)){external.add(ref);return;}
  assert(ref.startsWith('./')||ref.startsWith('../')||ref.startsWith('/'),'Unexpected module dependency');
  const plain=ref.split('?')[0],asset=plain.startsWith('/')?plain.slice(1):posix.normalize(posix.join(posix.dirname(path),plain));
  assert(!asset.startsWith('../')&&!asset.startsWith('/'));
  return trace(asset,staged);
 }));
}
await Promise.all([trace(entry,false),trace(entry,true),publicAsset('analytics/analytics.style.css')]);
for(const [path,bytes] of overlay){
 assert(path===entry||path.startsWith(prefix));
 assert(seen.has('staged:'+path),'Orphan staged module: '+path);
 assert(!/(?:qa|model-worker|qwen|postanalysis|direct-base|structural-cloud)/iu.test(path));
 assert(!/DIRECT_QA_UIDS|LOCAL_QWEN|deviceObservationsOnlineQa|qwen-worker|DeepInfra|structuralQaOrigin/iu.test(bytes.toString()));
}
assert.equal(overlay.size,7);
assert.equal((await live())?.version?.name,base,'Hosting changed during preparation');
assert.equal(await rollout(),false,'Access changed during preparation');

await mkdir(parent,{recursive:true});
const stage=await mkdtemp(join(parent,'hosting-off-'));
async function save(path,data){
 const target=join(stage,path);await mkdir(dirname(target),{recursive:true});await writeFile(target,data,{flag:'wx'});
}
const baseline=json({project,version:base,release:release.name,releaseTime:release.releaseTime,
 config:version.config,files:Object.fromEntries([...inventory].sort())});
await save('hosting-base.json',baseline);
for(const [path,bytes]of readLiveFiles)await save('reference/'+path,await bytes);
for(const [path,bytes]of overlay)await save('overlay/'+path,bytes);
const files=[...overlay].sort(([a],[b])=>a.localeCompare(b)).map(([path,bytes])=>({
 path,operation:inventory.has(path)?'modify':'add',oldHostingHash:inventory.get(path)??null,
 sha256:sha(bytes),hostingHash:hostingHash(bytes),bytes:bytes.length,
}));
const manifest=json({project,base,release:release.name,approved:false,scope:'Hosting Analytics V1 only, disabled',
 hostingBaseSha256:sha(baseline),hostingConfigChanged:false,functions:[],rules:[],accessWrites:[],
 existingCallable:{name:fn.buildConfig.entryPoint,state:fn.state},serverAccessBefore:false,
 clientFlag:{live:true,overlay:false},normalHomeChanged:false,localeTimingWriterChanged:false,
 finalFileCount:inventory.size+files.filter(f=>f.operation==='add').length,deletions:0,
 externalSdkImports:[...external].sort(),files});
await save('manifest.json',manifest);
console.log(JSON.stringify({stage,base,manifestSha256:sha(manifest),files:files.length,
 modified:files.filter(f=>f.operation==='modify').length,added:files.filter(f=>f.operation==='add').length,
 finalFileCount:inventory.size+files.filter(f=>f.operation==='add').length,changedOnline:false}));
