// Publishes the staged overlay as a new Hosting version cloned from the LIVE version, changing only
// the staged paths (no deletions, no config change), then verifies the CDN.
// Usage: node tools/semantic-release/publish-hosting-overlay.mjs <stageDir> <expectedLiveVersionId> [--publish]
// Without --publish it only runs the read-only preflight.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {setTimeout as wait} from 'node:timers/promises';

const project='vibelink3-888ba',root=fileURLToPath(new URL('../../',import.meta.url));
const [stageArg,expected,flag]=process.argv.slice(2),stage=resolve(stageArg??'');
assert(/^[a-f0-9]{16}$/u.test(expected??''),'expected live version id required');
const publish=flag==='--publish';
const sha=b=>createHash('sha256').update(b).digest('hex');
const log=(phase,x={})=>console.log(JSON.stringify({phase,...x}));
const save=(name,data)=>writeFile(join(stage,name),JSON.stringify(data,null,2)+'\n');

const manifests=[];
for(const name of ['analytics-overlay.json','home-overlay.json'])manifests.push(...JSON.parse(await readFile(join(stage,name),'utf8')).files);
assert(new Set(manifests.map(f=>f.path)).size===manifests.length,'duplicate path');
const payload={},uploads=new Map();
for(const f of manifests){
 const b=await readFile(join(stage,'overlay',f.path));assert.equal(sha(b),f.sha256,'staged drift '+f.path);
 const z=gzipSync(b,{level:9}),h=sha(z);payload['/'+f.path]=h;uploads.set(h,z);
}

const hosting='https://firebasehosting.googleapis.com/v1beta1',site=hosting+'/sites/'+project;
const cli=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({project,projectRoot:root,...cli('./auth.js').getProjectDefaultAccount(root)});
const headers={Authorization:'Bearer '+await cli('./apiv2.js').getAccessToken()};
async function api(url,method='GET',body){
 const r=await fetch(url,{method,headers:{...headers,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),
  redirect:'error',signal:AbortSignal.timeout(30000)});
 const v=await r.json();assert.equal(r.status,200,method+' '+new URL(url).pathname+': '+r.status+' '+(v.error?.message??''));return v;
}
async function inventory(name){
 const files={};let cursor;
 do{const p=await api(hosting+'/'+name+'/files?pageSize=1000'+(cursor?'&pageToken='+encodeURIComponent(cursor):''));
  for(const f of p.files??[])files[f.path]=f.hash;cursor=p.nextPageToken;}while(cursor);
 return files;
}
const active=async()=>(await api(site+'/releases?pageSize=1')).releases[0];
const base='sites/'+project+'/versions/'+expected;

// Preflight: live version unchanged since the build, and the files we replace are still the ones we built from.
const release=await active();
assert.equal(release.version.name,base,'live Hosting version changed since the build: '+release.version.name);
const baseFiles=await inventory(base);
for(const f of manifests){
 const live=Buffer.from(await (await fetch('https://'+project+'.web.app/'+f.path,{cache:'no-store',signal:AbortSignal.timeout(30000)})).arrayBuffer());
 if(f.liveSha256)assert.equal(sha(live),f.liveSha256,'live file changed since build: '+f.path);
 else assert(!baseFiles['/'+f.path],'expected a new path: '+f.path);
}
const expectedFinal={...baseFiles,...payload};
log('preflight-passed',{base,release:release.name,baseFiles:Object.keys(baseFiles).length,changed:manifests.length,
 added:manifests.filter(f=>!baseFiles['/'+f.path]).map(f=>f.path),finalFiles:Object.keys(expectedFinal).length});
if(!publish)process.exit(0);

let op=await api(site+'/versions:clone','POST',{sourceVersion:base,finalize:false});
for(let i=0;!op.done&&i<80;i++){await wait(1500);op=await api(hosting+'/'+op.name);}
assert(op.done&&!op.error,'clone failed');
const version=op.response.name;assert.notEqual(version,base);
log('draft-created',{version});
const populated=await api(hosting+'/'+version+':populateFiles','POST',{files:payload});
for(const h of populated.uploadRequiredHashes??[]){
 assert(uploads.has(h),'unexpected upload request');
 const r=await fetch(populated.uploadUrl+'/'+h,{method:'POST',headers:{...headers,'Content-Type':'application/octet-stream'},body:uploads.get(h),signal:AbortSignal.timeout(60000)});
 assert.equal(r.status,200,'upload failed');await r.arrayBuffer();
}
const draft=await inventory(version);
assert.deepEqual(Object.keys(draft).sort(),Object.keys(expectedFinal).sort(),'draft inventory differs');
for(const [p,h] of Object.entries(expectedFinal))assert.equal(draft[p],h,'draft hash differs '+p);
const finalized=await api(hosting+'/'+version+'?updateMask=status','PATCH',{status:'FINALIZED'});
assert.equal(finalized.status,'FINALIZED');
assert.equal((await active()).version.name,base,'live release changed during publication');
const released=await api(site+'/releases?versionName='+encodeURIComponent(version),'POST');
const receipt={project,base,previousRelease:release.name,version,release:released.name,releaseTime:released.releaseTime,files:manifests.map(f=>({path:f.path,sha256:f.sha256}))};
await save('hosting-deploy-receipt.json',receipt);
log('released',{version,release:released.name});

// CDN verification.
for(const f of manifests){
 let ok=false;
 for(let i=0;i<6&&!ok;i++){
  const r=await fetch('https://'+project+'.web.app/'+f.path+'?semanticRelease='+version.split('/').at(-1)+'-'+i,{cache:'no-store',signal:AbortSignal.timeout(30000)});
  ok=r.ok&&sha(Buffer.from(await r.arrayBuffer()))===f.sha256;if(!ok)await wait(2000);
 }
 assert(ok,'CDN not serving '+f.path);
}
await save('hosting-live-verification.json',{...receipt,verifiedAt:new Date().toISOString(),cdnVerified:manifests.length});
log('live-verified',{files:manifests.length});
