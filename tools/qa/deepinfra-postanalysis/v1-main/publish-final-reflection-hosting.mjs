// Owner-approved, single-use Hosting overlay. No function, rule or grant writes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join,posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {setTimeout as wait} from 'node:timers/promises';

const project='vibelink3-888ba',projectNumber='349281218255';
const digest='6c8e52d3b90680ea5c6ddd15a038797eb032e31d4b3fe00830fa7cd17b05d97e';
const root=fileURLToPath(new URL('../../../../',import.meta.url));
const stage=join(root,'output/private-evaluation/2026-12-03-analytics-v1-final-reflection/hosting-off-ImGNNf');
const [action,approved]=process.argv.slice(2);
assert(process.argv.length===4&&['publish','verify'].includes(action)&&approved===digest,'Exact approved manifest required');
const base='sites/'+project+'/versions/6a80d2a8275f4186';
const previousRelease='sites/'+project+'/releases/1796230990780000';
const prefix='analytics/v1-release/';
const paths=['analytics/analytics.script.js',...['gate.mjs','analytics/analytics.v1.mjs',
 'release.mjs','release.css','analysis/indicators/structural-window.mjs',
 'analysis/indicators/final-reflection.mjs'].map(path=>prefix+path)].sort();
const read=path=>readFile(join(stage,path));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const save=(name,data)=>writeFile(join(stage,name),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
const state=(phase,props={})=>console.log(JSON.stringify({phase,...props}));
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?
 Object.fromEntries(Object.keys(x).sort().map(key=>[key,stable(x[key])])):x;
const equal=(a,b,message)=>assert(JSON.stringify(stable(a))===JSON.stringify(stable(b)),message);
const mb=await read('manifest.json'),manifest=JSON.parse(mb),bb=await read('hosting-base.json'),baseline=JSON.parse(bb);
assert.equal(sha(mb),digest);assert.equal(sha(bb),manifest.hostingBaseSha256);
assert.equal(manifest.project,project);assert.equal(baseline.project,project);
assert.equal(manifest.base,base);assert.equal(baseline.version,base);
assert.equal(manifest.release,previousRelease);assert.equal(baseline.release,previousRelease);
assert.equal(manifest.clientFlag.overlay,false);
assert.equal(manifest.hostingConfigChanged,false);
assert.equal(manifest.deletions,0);
assert.equal(manifest.normalHomeChanged,false);
equal([manifest.functions,manifest.rules,manifest.accessWrites],[[],[],[]],'Non-Hosting change in manifest');
equal(manifest.files.map(row=>row.path).sort(),paths,'Unexpected overlay path');
async function localPaths(relative=''){
 const entries=await readdir(join(stage,'overlay',relative),{withFileTypes:true});
 return (await Promise.all(entries.map(entry=>{
  assert(entry.isFile()||entry.isDirectory(),'Non-file overlay entry');
  const path=posix.join(relative,entry.name);
  return entry.isDirectory()?localPaths(path):path;
 }))).flat();
}
equal((await localPaths()).sort(),paths,'Overlay inventory changed');
const payload={},uploads=new Map();
for(const row of manifest.files){
 const {path}=row,b=await read('overlay/'+path),prior=baseline.files[path]??null;
 assert.equal(row.operation,prior?'modify':'add');assert.equal(row.oldHostingHash,prior);
 assert.equal(b.length,row.bytes);assert.equal(sha(b),row.sha256);
 const zipped=gzipSync(b,{level:9});assert.equal(sha(zipped),row.hostingHash);
 payload[path]=row.hostingHash;uploads.set(row.hostingHash,zipped);
 if(path===prefix+'analytics/analytics.v1.mjs')
  assert.match(b.toString(),/^export const ANALYTICS_V1_RELEASE_ENABLED = false;$/mu);
}
const smoke=JSON.parse(await read('assembly-check.json'));
assert.equal(smoke.manifestSha256,digest);assert.equal(smoke.verifiedFiles,paths.length);
equal(smoke.closedGateCalls,{legacy:1,backend:0,auth:0,indexedDb:0},'Local verification did not pass');
const complete={...baseline.files,...payload};
assert.equal(Object.keys(complete).length,447);
assert.equal(Object.keys(complete).length,manifest.finalFileCount);

const hosting='https://firebasehosting.googleapis.com/v1beta1',site=hosting+'/sites/'+project;
const cli=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({project,projectRoot:root,...cli('./auth.js').getProjectDefaultAccount(root)});
const headers={Authorization:'Bearer '+await cli('./apiv2.js').getAccessToken()};
async function api(url,method='GET',body){
 const r=await fetch(url,{method,headers:{...headers,...(body?{'Content-Type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(25000)});
 const value=await r.json();
 assert.equal(r.status,200,method+' '+new URL(url).pathname+': '+r.status+' '+(value.error?.status??''));
 return value;
}
const active=async()=>(await api(site+'/releases?pageSize=1')).releases?.[0];
async function checkOriginalRelease(){
 const release=await active();
 assert.equal(release?.version?.name,base,'Hosting base changed');
 assert.equal(release?.name,previousRelease,'Hosting release changed');
}
async function accessClosed(){
 const url='https://firestore.googleapis.com/v1/projects/'+project+
  '/databases/(default)/documents/conversation_analytics_rollout/v1_reciprocity?mask.fieldPaths=enabled';
 const row=await api(url);
 assert.equal(row.fields?.enabled?.booleanValue,false,'V1 access is not closed');
}
async function inventory(name,status,expected){
 const v=await api(hosting+'/'+name+'?fields=name,status,config,fileCount');
 assert.equal(v.status,status);equal(v.config,baseline.config,'Hosting configuration changed');
 const seen={};let cursor;
 do{
  const page=await api(hosting+'/'+name+'/files?pageSize=500'+(cursor?'&pageToken='+encodeURIComponent(cursor):''));
  for(const f of page.files){
   const path=f.path.replace(/^\//u,'');assert(!Object.hasOwn(seen,path));seen[path]=f.hash;
   assert.equal(f.status,'ACTIVE','Hosting file not active');
  }
  cursor=page.nextPageToken;
 }while(cursor);
 equal(seen,expected,'Unexpected Hosting file inventory');
}
async function liveVerification(receipt){
 assert.equal(receipt.manifestSha256,digest);assert.equal(receipt.project,project);
 assert.match(receipt.version,/^sites\/vibelink3-888ba\/versions\/[a-f0-9]{16}$/u);
 const current=await active();
 assert.equal(current?.version?.name,receipt.version);assert.equal(current?.name,receipt.release);
 await Promise.all([inventory(receipt.version,'FINALIZED',complete),accessClosed()]);
 const legacy=['home/home.html','home/home.script.js','home/chat.script.js','home/chat.css','app/app.html','app/app.script.js','analytics/analytics.html'];
 const cdn=async(path,expected,raw)=>{
  assert(expected);
  for(let i=0;i<4;i++){
   const check=new URL('https://'+project+'.web.app/'+path);
   check.searchParams.set('v1HostingVerification',receipt.version.split('/').at(-1)+'-'+i);
   const r=await fetch(check,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
   const bytes=Buffer.from(await r.arrayBuffer());
   if(r.ok&&(raw?sha(bytes):sha(gzipSync(bytes,{level:9})))===expected){
    if(path.endsWith('.mjs'))assert.match(r.headers.get('content-type')??'',/javascript/u);
    return;
   }
   if(i<3)await wait(1500);
  }
  throw Error('Live CDN verification failed: '+path);
 };
 await Promise.all([...manifest.files.map(row=>cdn(row.path,row.sha256,true)),
  ...legacy.map(path=>cdn(path,baseline.files[path],false))]);
 await accessClosed();
 const info={...receipt,verifiedCdnOverlayFiles:paths.length,unchangedLegacyAssets:legacy,serverAccess:'closed',
  clientAnalyticsV1Enabled:false,authenticatedChatTested:false,functionsChanged:0,rulesChanged:0,accessWrites:0};
 try{await save('hosting-live-verification.json',info);}
 catch(e){if(e.code!=='EEXIST')throw e;equal(JSON.parse(await read('hosting-live-verification.json')),info,'Existing verification differs');}
 state('live-verified',info);
}

if(action==='verify'){
 await liveVerification(JSON.parse(await read('hosting-deploy-receipt.json')));
}else{
 await Promise.all([checkOriginalRelease(),accessClosed(),inventory(base,'FINALIZED',baseline.files)]);
 const cf=await api('https://cloudfunctions.googleapis.com/v2/projects/'+project+
  '/locations/us-central1/functions/getConversationReciprocityPageV1?fields=state,buildConfig(entryPoint)');
 assert.equal(cf.state,'ACTIVE');assert.equal(cf.buildConfig.entryPoint,'getConversationReciprocityPageV1');
 await save('hosting-publish-intent.json',{project,base,release:previousRelease,manifestSha256:digest,
  at:new Date().toISOString(),clientAnalyticsV1Enabled:false});
 await Promise.all([checkOriginalRelease(),accessClosed()]);
 state('preflight-passed',{project,base,files:paths.length,access:'closed'});

 let op=await api(site+'/versions:clone','POST',{sourceVersion:base,finalize:false});
 const operation=op.name;
 assert.match(operation,new RegExp('^projects/'+projectNumber+'/operations/[A-Za-z0-9_.-]+$','u'));
 await save('hosting-clone-receipt.json',{project,base,operation,manifestSha256:digest});
 for(let i=0;!op.done&&i<60;i++){await wait(1500);op=await api(hosting+'/'+operation);}
 assert(op.done&&!op.error,'Hosting clone failed or is still pending');
 const version=op.response?.name;
 assert.match(version,/^sites\/vibelink3-888ba\/versions\/[a-f0-9]{16}$/u);assert.notEqual(version,base);
 await save('hosting-draft-receipt.json',{project,base,version,manifestSha256:digest});
 state('draft-created',{version});
 await inventory(version,'CREATED',baseline.files);
 const populated=await api(hosting+'/'+version+':populateFiles','POST',
  {files:Object.fromEntries(Object.entries(payload).map(([k,v])=>['/'+k,v]))});
 const required=populated.uploadRequiredHashes??[];
 assert(Array.isArray(required)&&new Set(required).size===required.length&&required.every(hash=>uploads.has(hash)),
  'Hosting requested unapproved files');
 if(required.length){
  const dest=new URL(populated.uploadUrl);
  assert.equal(dest.origin,'https://upload-firebasehosting.googleapis.com');
  assert.equal(dest.pathname,'/upload/'+version+'/files');
  assert(!dest.search&&!dest.hash&&!dest.username&&!dest.password);
  for(const hash of required){
   const r=await fetch(dest.href+'/'+hash,{method:'POST',headers:{...headers,'Content-Type':'application/octet-stream'},
    body:uploads.get(hash),redirect:'error',signal:AbortSignal.timeout(35000)});
   assert.equal(r.status,200,'Hosting file upload failed');
   await r.arrayBuffer();
  }
 }
 await Promise.all([inventory(version,'CREATED',complete),checkOriginalRelease(),accessClosed()]);
 const finalized=await api(hosting+'/'+version+'?updateMask=status','PATCH',{status:'FINALIZED'});
 assert.equal(finalized.status,'FINALIZED');
 await Promise.all([inventory(version,'FINALIZED',complete),accessClosed()]);
 await checkOriginalRelease();
 state('release-requested',{version,access:'closed'});
 const released=await api(site+'/releases?versionName='+encodeURIComponent(version),'POST');
 assert.equal(released.version?.name,version);
 assert.match(released.name,/^sites\/vibelink3-888ba\/releases\/[0-9]+$/u);
 const receipt={project,base,previousRelease,version,release:released.name,releaseTime:released.releaseTime,
  manifestSha256:digest,files:447,overlayFiles:paths.length,accessChanged:false};
 await save('hosting-deploy-receipt.json',receipt);
 state('released',{version,release:released.name});
 await liveVerification(receipt);
}
