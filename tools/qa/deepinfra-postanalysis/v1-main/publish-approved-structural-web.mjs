// Operational helper for the already approved immutable release. Does not
// open access, update rules/configuration, or rerun offline test fixtures.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { gzipSync, inflateRawSync } from 'node:zlib';

const project='vibelink3-888ba', region='us-central1', newFn='conversationStructuralWebV1';
const approved='17743154c90536436426775564059042bee04e9d043de838bb283832d07d58ea';
const superseded='4338f5216fa37858dbced4e606220e4b14516e676fdaf85291ba5647f19a5f0b';
const [phase, approval]=process.argv.slice(2);
assert(['preflight','update-functions','preflight-create','hosting','verify'].includes(phase) && approval===approved);
const root=fileURLToPath(new URL('../../../../',import.meta.url));
const parent=join(root,'output/private-evaluation/2026-11-30-analytics-v1-production-pilot');
const dir=join(parent,'structural-web-home-fix-AzU8Ys');
const sha=b=>createHash('sha256').update(b).digest('hex');
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const equal=(a,b,message)=>assert(JSON.stringify(stable(a))===JSON.stringify(stable(b)),message);
const report=(tag,x={})=>console.log(JSON.stringify({phase:tag,...x}));
const save=(name,data)=>writeFile(join(dir,name),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
const manifestBytes=await readFile(join(dir,'manifest.json'));
assert.equal(sha(manifestBytes),approved);
const manifest=JSON.parse(manifestBytes), baseBytes=await readFile(join(dir,'hosting-base.json'));
assert.equal(sha(baseBytes),manifest.hosting.baselineSha256);
const baseline=JSON.parse(baseBytes), base=`sites/${project}/versions/737e9c1edbc44d56`;
assert.equal(manifest.project,project);assert.equal(manifest.base,base);assert.equal(baseline.version,base);
assert.equal(manifest.supersedesManifestSha256,superseded);
const originalBytes=await readFile(join(parent,'structural-web-release-WznL2Z/manifest.json'));
assert.equal(sha(originalBytes),superseded);
const original=JSON.parse(originalBytes);
equal(manifest.backend,original.backend,'backend must match previous package byte for byte');
equal(manifest.hosting.files.filter(x=>x.path!=='home/home.script.js'),original.hosting.files.filter(x=>x.path!=='home/home.script.js'),
  'only the approved Home entry can differ');
const targets=[newFn,'sendConversationE2eeEnvelopePilot','startConversationE2eePilot','startConversationV2',
  'resumeConversationV2','cancelConversationV2','endConversationV2'];
assert.deepEqual(manifest.backend.targets,targets);
assert.equal(manifest.backend.codebase,'default');
const completedPreviously={
  sendConversationE2eeEnvelopePilot:{previousRevision:'sendconversatione2eeenvelopepilot-00003-jex',revision:'sendconversatione2eeenvelopepilot-00004-sal',settingsUnchanged:true},
  startConversationE2eePilot:{previousRevision:'startconversatione2eepilot-00004-leb',revision:'startconversatione2eepilot-00005-sir',settingsUnchanged:true},
  startConversationV2:{previousRevision:'startconversationv2-00003-ciw',revision:'startconversationv2-00004-joj',settingsUnchanged:true},
  resumeConversationV2:{previousRevision:'resumeconversationv2-00004-leh',revision:'resumeconversationv2-00005-yac',settingsUnchanged:true},
};
const previousRevisions={cancelConversationV2:'cancelconversationv2-00003-web',endConversationV2:'endconversationv2-00003-juk'};
const files=manifest.backend.files.filter(x=>x.path.startsWith('cloud/'));
const stageSource=join(dir,'backend/cloud');
equal((await readdir(stageSource)).filter(x=>x!=='node_modules').sort(),files.map(f=>f.path.slice(6)).sort(),'extra backend files');
const source=new Map();
for(const row of manifest.backend.files){
  const b=await readFile(join(dir,'backend',row.path));assert.equal(sha(b),row.sha256,row.path);
  if(row.path.startsWith('cloud/'))source.set(row.path.slice(6),b);
}
const overlay={}, zipped=new Map();
for(const row of manifest.hosting.files){
  assert(row.path==='home/home.script.js'||!Object.hasOwn(baseline.files,row.path));
  assert.equal(baseline.files[row.path]??null,row.prior);
  const b=await readFile(join(dir,'overlay',row.path));assert.equal(sha(b),row.sha256,row.path);
  const z=gzipSync(b,{level:9});assert.equal(sha(z),row.hostingHash,row.path);
  overlay[row.path]=row.hostingHash;zipped.set(row.hostingHash,z);
}
const complete={...baseline.files,...overlay};
assert.equal(Object.keys(overlay).length,26);assert.equal(Object.keys(complete).length,446);
const cli=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({project,projectRoot:root,...cli('./auth.js').getProjectDefaultAccount(root)});
const token=await cli('./apiv2.js').getAccessToken();
const cf='https://cloudfunctions.googleapis.com/v2', regionPath=`projects/${project}/locations/${region}`;
const hosting='https://firebasehosting.googleapis.com/v1beta1', site=`${hosting}/sites/${project}`;
const web=`https://${project}.web.app`;
const database=`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
const req=async(url,{method='GET',body,want=200}={})=>{
  const r=await fetch(url,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(25000)});
  const x=await r.json();
  // Avoid printing raw API responses, which may contain deploy environment data.
  assert.equal(r.status,want,`${method} ${new URL(url).pathname}: ${r.status} ${x.error?.status??''}`);
  return x;
};
const active=async()=>(await req(`${site}/releases?pageSize=1`)).releases?.[0]?.version?.name;
const callable=async(name,want=200)=>req(`${cf}/${regionPath}/functions/${name}`,{want});
function checkSourceZip(zip){
  const end=zip.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));
  assert(end>=0&&end+22<=zip.length,'missing ZIP directory');
  const count=zip.readUInt16LE(end+10);let offset=zip.readUInt32LE(end+16);
  const seen=new Set();
  for(let i=0;i<count;i++){
    assert.equal(zip.readUInt32LE(offset),0x02014b50);
    const length=zip.readUInt16LE(offset+28), part=zip.readUInt16LE(offset+30), comment=zip.readUInt16LE(offset+32);
    const method=zip.readUInt16LE(offset+10), size=zip.readUInt32LE(offset+20), originalSize=zip.readUInt32LE(offset+24), file=zip.readUInt32LE(offset+42);
    const name=zip.subarray(offset+46,offset+46+length).toString();offset+=46+length+part+comment;
    if(name.endsWith('/'))continue;
    assert(source.has(name)&&!seen.has(name),'unexpected ZIP member');seen.add(name);
    const expected=source.get(name);assert.equal(originalSize,expected.length);
    assert.equal(zip.readUInt32LE(file),0x04034b50);
    const start=file+30+zip.readUInt16LE(file+26)+zip.readUInt16LE(file+28), data=zip.subarray(start,start+size);
    assert(method===0||method===8,'unsupported ZIP member');
    assert((method===8?inflateRawSync(data,{maxOutputLength:Math.max(1,expected.length)}):data).equals(expected),`source mismatch: ${name}`);
  }
  assert.equal(seen.size,source.size,'missing approved ZIP members');
}
async function checkPublishedSource(fn){
  // Google Cloud copies the upload to a distinct, function-specific source object.
  const stored=fn.buildConfig.sourceProvenance?.resolvedStorageSource;
  assert(stored?.bucket&&stored.object&&stored.generation,'missing resolved deployed source');
  const url=`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(stored.bucket)}/o/${encodeURIComponent(stored.object)}?alt=media&generation=${encodeURIComponent(stored.generation)}`;
  const r=await fetch(url,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(25000)});
  assert.equal(r.status,200,'deployed source read failed');
  checkSourceZip(Buffer.from(await r.arrayBuffer()));
}
const controls=async()=>{
  const roll=await req(`${database}/conversation_analytics_rollout/v1_reciprocity?mask.fieldPaths=enabled`);
  assert.equal(roll.fields.enabled.booleanValue,false,'analytics-must-stay-closed');
  await req(`${database}/conversation_structural_web/v1?mask.fieldPaths=enabled`,{want:404});
};
const checkHosting=async(version,status,inventory,allUploaded=true)=>{
  const v=await req(`${hosting}/${version}?fields=name,status,config,fileCount`);
  assert.equal(v.status,status);equal(v.config,baseline.config,'unexpected change in Hosting config');
  const got={},pending=[];let next='';
  do{
    const page=await req(`${hosting}/${version}/files?pageSize=500${next?'&pageToken='+encodeURIComponent(next):''}`);
    for(const f of page.files){got[f.path.replace(/^\//,'')]=f.hash;if(f.status!=='ACTIVE')pending.push(f.status);}
    next=page.nextPageToken;
  }while(next);
  equal(got,inventory,'unexpected Hosting file inventory');
  if(allUploaded)assert.equal(pending.length,0,'Hosting has pending uploads');
};
async function operation(api,current,match,steps=80){
  assert.match(current.name,match);
  for(let i=0;!current.done&&i<steps;i++){
    await wait(2500);current=await req(`${api}/${current.name}`);
  }
  assert(current.done&&!current.error,`operation ${current.name}: ${current.error?.code??'pending'}`);
  return current.response;
}
function configDigest(fn){
  const service=fn.serviceConfig??{},build=fn.buildConfig??{};
  const {revision,uri,...serviceSettings}=service;
  const {build:buildId,source,sourceProvenance,...buildSettings}=build;
  return sha(JSON.stringify(stable({labels:fn.labels,environment:fn.environment,serviceSettings,buildSettings,
    eventTrigger:fn.eventTrigger,kmsKeyName:fn.kmsKeyName,description:fn.description})));
}
async function checkNewEndpoint(){
  const status=await callable(newFn);
  assert.equal(status.state,'ACTIVE');assert.equal(status.buildConfig.entryPoint,newFn);
  assert.equal(status.serviceConfig.environmentVariables.CONVERSATION_V2_ENABLED,'false');
  await checkPublishedSource(status);
  const send=async(method,extra,body)=>fetch(`https://${region}-${project}.cloudfunctions.net/${newFn}`,{
    method,headers:{Origin:web,...extra},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(15000),
  });
  const cors=await send('OPTIONS',{'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type,authorization,x-firebase-appcheck'});
  assert(cors.ok&&[web,'*'].includes(cors.headers.get('access-control-allow-origin')),`callable CORS ${cors.status}`);
  const denied=await send('POST',{'Content-Type':'application/json'},{data:{mode:'access'}});
  assert.equal(denied.status,401);const body=await denied.json();assert.equal(body.error?.status,'UNAUTHENTICATED');
  assert(!Object.hasOwn(body,'result'));
  return {cors:cors.status,noAuthOrAppCheck:denied.status};
}

await controls();
if(phase==='update-functions'||phase==='preflight'){
  assert.equal(await active(),base);
  await checkHosting(base,'FINALIZED',baseline.files);
  await callable(newFn,404);
  // Patch only buildConfig.source. The standard Firebase deploy can regenerate
  // the env block of existing functions when it resolves a declared parameter.
  // Avoid exporting those existing settings or putting them into the archive.
  const backendBefore=new Map();
  for(const name of targets.slice(1)){
    const x=await callable(name);assert.equal(x.state,'ACTIVE');assert.equal(x.buildConfig.runtime,'nodejs22');
    assert.equal(x.buildConfig.entryPoint,name);assert.equal(x.labels?.['firebase-functions-codebase']??'default','default');
    assert.equal(x.serviceConfig.environmentVariables.CONVERSATION_V2_ENABLED,'false');
    assert.equal(x.serviceConfig.revision,completedPreviously[name]?.revision??previousRevisions[name],`unexpected revision ${name}`);
    assert.equal(x.environment,'GEN_2');backendBefore.set(name,{revision:x.serviceConfig.revision,config:configDigest(x)});
    if(completedPreviously[name])await checkPublishedSource(x);
  }
  report('preflight-passed',{project,base,backendFiles:manifest.backend.files.length,hostingFiles:26,remainingUpdates:Object.keys(previousRevisions),
    reuse:Object.keys(completedPreviously),newFunction:'absent',pilot:'closed',analyticsV1:'closed'});
  if(phase==='preflight')process.exit(0);
  const makeZip=cli('../lib/deploy/functions/prepareFunctionsUpload.js').prepareFunctionsUpload;
  const {pathToSource}=await makeZip(join(dir,'backend'),stageSource,{ignore:['node_modules','.git','.env*']},[]);
  const archive=await readFile(pathToSource);
  checkSourceZip(archive);
  const grant=await req(`${cf}/${regionPath}/functions:generateUploadUrl`,{method:'POST',body:{environment:'GEN_2'}});
  const upload=new URL(grant.uploadUrl);assert.equal(upload.protocol,'https:');
  assert(['storage.googleapis.com','storage-upload.googleapis.com'].includes(upload.hostname),'unexpected upload destination');
  const stored=grant.storageSource;
  assert(/^[a-z0-9._-]+$/.test(stored?.bucket??'')&&stored.object&&typeof stored.object==='string');
  const put=await fetch(upload,{method:'PUT',headers:{'Content-Type':'application/zip'},body:archive,
    redirect:'error',signal:AbortSignal.timeout(45000)});
  assert(put.ok,`source archive upload: ${put.status}`);await put.arrayBuffer();
  report('source-uploaded',{bytes:archive.length,approvedFunctions:Object.keys(previousRevisions).length});
  let firstError;
  const pending=Object.keys(previousRevisions), done={...completedPreviously};
  await Promise.all(Array.from({length:2},async()=>{
    while(!firstError&&pending.length){
      const name=pending.shift(),before=backendBefore.get(name);
      try{
        assert.equal(await active(),base,'Hosting moved before backend update');await controls();
        const fresh=await callable(name);
        assert.equal(fresh.serviceConfig.revision,before.revision);assert.equal(configDigest(fresh),before.config);
        const resource=`${regionPath}/functions/${name}`;
        const op=await req(`${cf}/${resource}?updateMask=buildConfig.source`,{method:'PATCH',body:{name:resource,buildConfig:{source:{storageSource:stored}}}});
        report('source-update-submitted',{function:name,operation:op.name});
        await operation(cf,op,/^projects\/(?:vibelink3-888ba|349281218255)\/locations\/us-central1\/operations\/[A-Za-z0-9_.-]+$/);
        const next=await callable(name);
        assert.equal(next.state,'ACTIVE');assert.notEqual(next.serviceConfig.revision,before.revision,'function did not get new revision');
        assert.equal(configDigest(next),before.config,'deployed settings changed');
        await checkPublishedSource(next);
        done[name]={previousRevision:before.revision,revision:next.serviceConfig.revision,settingsUnchanged:true};
        report('source-active',{function:name,...done[name]});
      }catch(error){firstError??=error;report('source-update-stopped',{function:name,reason:error.message});}
    }
  }));
  if(firstError)throw firstError;
  assert.equal(Object.keys(done).length,6);await controls();
  await save('functions-source-deploy-receipt.json',{project,base,manifestSha256:approved,verified:done});
}else{
  const updated=JSON.parse(await readFile(join(dir,'functions-source-deploy-receipt.json')));
  assert.equal(updated.manifestSha256,approved);
  const entries=await Promise.all(targets.slice(1).map(async name=>[name,await callable(name)]));
  for(const [name,x] of entries){assert.equal(x.state,'ACTIVE');assert.equal(x.serviceConfig.revision,updated.verified[name].revision);}
  if(phase==='preflight-create'){
    assert.equal(await active(),base);await checkHosting(base,'FINALIZED',baseline.files);await callable(newFn,404);
    const config=JSON.parse(await readFile(join(dir,'backend/firebase.json')));
    const deployConfig=JSON.parse(await readFile(join(dir,'backend/firebase-closed-pilot.deploy.json')));
    assert.equal(config.functions.length,1);
    equal(deployConfig,{...config,functions:[{...config.functions[0],configDir:'deploy-closed-env'}]},'unexpected deploy wrapper config');
    const envDir=join(dir,'backend/deploy-closed-env');
    equal(await readdir(envDir),[`.env.${project}`],'unexpected runtime parameter files');
    assert.equal((await readFile(join(envDir,`.env.${project}`),'utf8')).trim(),'CONVERSATION_V2_ENABLED=false');
    report('create-preflight-passed',{newFunction:newFn,updatesVerified:6,pilot:'closed'});process.exit(0);
  }
  const probe=await checkNewEndpoint();
  if(phase==='hosting'){
    assert.equal(await active(),base);await checkHosting(base,'FINALIZED',baseline.files);
    const cloned=await req(`${site}/versions:clone`,{method:'POST',body:{sourceVersion:base,finalize:false}});
    await save('structural-hosting-clone-receipt.json',{project,base,operation:cloned.name,manifestSha256:approved});
    const draft=await operation(hosting,cloned,/^projects\/349281218255\/operations\/[A-Za-z0-9_.-]+$/);
    const version=draft.name;assert.match(version,/^sites\/vibelink3-888ba\/versions\/[a-f0-9]{16}$/);assert.notEqual(version,base);
    await save('structural-hosting-draft-receipt.json',{project,base,version,manifestSha256:approved});
    report('hosting-draft',{version});
    await checkHosting(version,'CREATED',baseline.files);
    const populated=await req(`${hosting}/${version}:populateFiles`,{method:'POST',body:{files:Object.fromEntries(Object.entries(overlay).map(([k,v])=>['/'+k,v]))}});
    const hashes=[...(populated.uploadRequiredHashes??[])];
    assert(hashes.every(h=>zipped.has(h)),'Hosting requested unapproved files');
    if(hashes.length){
      const url=new URL(populated.uploadUrl);
      assert.equal(url.origin,'https://upload-firebasehosting.googleapis.com');assert.equal(url.pathname,`/upload/${version}/files`);
      assert(!url.search&&!url.hash);
      let firstError;
      await Promise.all(Array.from({length:3},async()=>{
        while(hashes.length&&!firstError){
          const hash=hashes.shift();
          try{
            const r=await fetch(`${url.href}/${hash}`,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream'},
              body:zipped.get(hash),redirect:'error',signal:AbortSignal.timeout(50000)});
            assert.equal(r.status,200,'Hosting file upload failed');await r.arrayBuffer();
          }catch(error){firstError??=error;}
        }
      }));
      if(firstError)throw firstError;
    }
    await checkHosting(version,'CREATED',complete);
    assert.equal(await active(),base,'Hosting moved during upload');await controls();
    const v=await req(`${hosting}/${version}?updateMask=status`,{method:'PATCH',body:{status:'FINALIZED'}});
    assert.equal(v.status,'FINALIZED');await checkHosting(version,'FINALIZED',complete);
    await controls();assert.equal(await active(),base,'Hosting moved before release');
    const rel=await req(`${site}/releases?versionName=${encodeURIComponent(version)}`,{method:'POST'});
    assert.equal(rel.version.name,version);assert.equal(await active(),version);
    await save('structural-hosting-deploy-receipt.json',{project,base,version,release:rel.name,manifestSha256:approved,files:446,pilotClosed:true,newFunction:probe});
    report('hosting-active',{version,files:446,added:25,replaced:1,deleted:0});
  }else{
    const receipt=JSON.parse(await readFile(join(dir,'structural-hosting-deploy-receipt.json')));
    assert.equal(receipt.manifestSha256,approved);assert.equal(await active(),receipt.version);
    await checkHosting(receipt.version,'FINALIZED',complete);
    const checkCdn=async(path,expected,raw=false)=>{
      const r=await fetch(`${web}/${path}?structuralWebVerification=${receipt.version.split('/').at(-1)}`,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
      assert(r.ok,`CDN ${path}: ${r.status}`);
      const bytes=Buffer.from(await r.arrayBuffer());
      assert.equal(raw?sha(bytes):sha(gzipSync(bytes,{level:9})),expected,path);
      if(path.endsWith('.mjs'))assert.match(r.headers.get('content-type')??'',/javascript/);
      return bytes;
    };
    const toCheck=[...manifest.hosting.files];
    await Promise.all(Array.from({length:4},async()=>{while(toCheck.length){const f=toCheck.shift();await checkCdn(f.path,f.sha256,true);}}));
    const legacy=['home/home.html','home/home.css','home/chat.css','home/chat.script.js','app/app.html','app/app.script.js'];
    for(const path of legacy){assert(Object.hasOwn(baseline.files,path));await checkCdn(path,baseline.files[path]);}
    await controls();
    await save('structural-live-verification.json',{project,manifestSha256:approved,version:receipt.version,verifiedFunctions:targets,
      endpointProbe:probe,verifiedCdnOverlayFiles:26,unchangedLegacyAssets:legacy,structuralAccess:'closed',analyticsV1:'closed',
      authenticatedChat:'not-verified',testConversation:'not-run'});
    report('live-static-verified',{version:receipt.version,overlay:26,legacy:legacy.length,endpointProbe:probe,access:'closed'});
  }
}
