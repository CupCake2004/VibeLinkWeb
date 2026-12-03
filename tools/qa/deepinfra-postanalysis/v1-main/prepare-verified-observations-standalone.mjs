import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,lstat,readFile,readdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,isAbsolute,join,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../../../',import.meta.url));
const qa='output/private-evaluation/';
const old=join(root,qa,'verified-observations-firebase-qa-Kr6Vvf');
const out=join(root,qa,'verified-observations-firebase-qa-standalone-01');
const project='vibelink-structural-qa-7c92';
const callable='getVerifiedConversationObservationsQaV1';
const codebase='verified-observations-qa';
const previousSha='eddca929fb8c43cbc830b34d8dcf3a9e79f18c9e3fbf18f72d4e09e910f8a4e0';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=o=>JSON.stringify(o,null,2)+'\n';
const nodeHome=dirname(process.execPath);
const npmHome=join(nodeHome,'node_modules','npm');
const npmCli=join(npmHome,'bin','npm-cli.js');
const badSpec=/^(?:file:|link:|workspace:|https?:|git(?:[+:]|@)|[a-z]:[\\/]|[./\\]|~[\\/]|#)/i;
const nodePosition=/^node_modules\/(?:@[^/]+\/)?[^/]+(?:\/node_modules\/(?:@[^/]+\/)?[^/]+)*$/u;
const localDependency=(value)=>typeof value==='string'&&badSpec.test(value.trim());

export function verifyStandaloneLock(pkg,lock){
 assert.equal(lock.lockfileVersion,3);
 assert.equal(lock.name,pkg.name);assert.equal(lock.version,pkg.version);
 assert.deepEqual(Object.keys(pkg.dependencies).sort(),['firebase-admin','firebase-functions']);
 assert(!pkg.workspaces&&!pkg.devDependencies&&!pkg.optionalDependencies&&!pkg.bundleDependencies&&!pkg.scripts);
 assert.deepEqual(lock.packages[''].dependencies,pkg.dependencies);
 assert(!lock.packages[''].workspaces&&!lock.packages[''].devDependencies);
 for(const spec of Object.values({...pkg.dependencies,...pkg.overrides}))assert(/^\d+\.\d+\.\d+$/u.test(spec),'non-registry or non-pinned root spec');
 for(const [key,value] of Object.entries(lock.packages)){
  if(key){
   assert(nodePosition.test(key)&&!key.split('/').some(x=>x==='.'||x==='..')&&!key.includes('\\'),'path outside node_modules: '+key);
   assert(!value.link&&!value.extraneous&&!value.inBundle,'linked, extraneous or bundled package: '+key);
   const resolved=new URL(value.resolved);
   assert(resolved.origin==='https://registry.npmjs.org'&&!resolved.username&&!resolved.password&&!resolved.search&&
    !resolved.hash&&resolved.pathname.endsWith('.tgz'),'non-registry tarball: '+key);
   assert(/^sha(?:1|256|384|512)-[A-Za-z0-9+/=]+(?: sha(?:1|256|384|512)-[A-Za-z0-9+/=]+)*$/u.test(value.integrity),'missing integrity: '+key);
  }
  for(const dep of ['dependencies','optionalDependencies','peerDependencies','devDependencies'])
   for(const spec of Object.values(value[dep]??{}))assert(!localDependency(spec),'non-registry dependency: '+key);
 }
}

const inside=(parent,path)=>{const r=relative(parent,path);return r===''||(!r.startsWith('..'+sep)&&r!=='..'&&!isAbsolute(r));};
function run(executable,args,cwd,env){
 const r=spawnSync(executable,args,{cwd,env,encoding:'utf8',windowsHide:true,timeout:150000,maxBuffer:1024*1024});
 if(r.error||r.status!==0){process.stderr.write([r.stdout,r.stderr].filter(Boolean).join('\n'));throw r.error??Error('subprocess-exit-'+r.status);}
 return {stdout:r.stdout.trim(),stderr:r.stderr.trim()};
}

async function extractFiles(dir){
 const files=[];
 async function walk(sub){
  for(const item of await readdir(join(dir,sub))){
   const path=(sub?sub+'/':'')+item;
   const st=await lstat(join(dir,path));assert(!st.isSymbolicLink(),'unexpected link: '+path);
   if(st.isDirectory())await walk(path);else {assert(st.isFile());files.push(path);}
  }
 }
 await walk('');return files.sort();
}

const stopOutsideRead=`const fs=require('node:fs');try{fs.readFileSync(process.env.VIBELINK_QA_OUTSIDE_PROBE);throw Error('repo unexpectedly readable')}catch(e){if(e.code!=='ERR_ACCESS_DENIED')throw e;console.log(e.code)}`;
const load=`const assert=require('node:assert/strict');const path=require('node:path');const fs=require('node:fs');
try{fs.readFileSync(process.env.VIBELINK_QA_OUTSIDE_PROBE);throw Error('repo unexpectedly readable')}catch(e){if(e.code!=='ERR_ACCESS_DENIED')throw e;}
const mod=require(path.join(process.cwd(),'index.cjs'));assert.deepEqual(Object.keys(mod),['${callable}']);
const ep=mod.${callable}.__endpoint;assert(ep.callableTrigger);assert.deepEqual(ep.region,['us-central1']);
assert.equal(ep.timeoutSeconds,15);assert.equal(ep.maxInstances,1);assert.equal(ep.minInstances,0);
console.log(JSON.stringify({exports:Object.keys(mod),callable:true,repoRead:'ERR_ACCESS_DENIED',runtime:process.version,platform:process.platform}));`;

async function main(){
 assert(process.versions.node.startsWith('22.')&&process.arch==='x64','Node.js 22 x64 required');
 assert(process.platform==='win32','this preparation uses Windows tar.exe; report local platform explicitly');
 const bytes=await readFile(join(old,'manifest.json'));assert.equal(hash(bytes),previousSha);
 const approved=JSON.parse(bytes);assert.equal(approved.project,project);assert.deepEqual(approved.exports,[callable]);
 for(const d of approved.files)assert.equal(hash(await readFile(join(old,d.path))),d.sha256,'approved package changed: '+d.path);
 const art=await mkdtemp(join(tmpdir(),'vibelink-qa-standalone-'));
 assert(!inside(root,art),'preparation must be outside the repo');
 const packageRoot=join(art,'source'),extract=join(art,'verify'),cache=join(art,'npm-cache');
 await Promise.all([mkdir(packageRoot),mkdir(extract),mkdir(cache)]);
 const userConfig=join(art,'empty-user.npmrc'),globalConfig=join(art,'empty-global.npmrc');
 await Promise.all([userConfig,globalConfig].map(path=>writeFile(path,'',{flag:'wx'})));
 const cfg={functions:[{source:'cloud',codebase,runtime:'nodejs22',ignore:['node_modules']}]};
 const oldPkg=JSON.parse(await readFile(join(old,'cloud/package.json'),'utf8'));
 const pkg={name:oldPkg.name,version:oldPkg.version,private:true,main:oldPkg.main,engines:{node:'22'},
  dependencies:{'firebase-admin':oldPkg.dependencies['firebase-admin'],'firebase-functions':oldPkg.dependencies['firebase-functions']},
  overrides:{'@grpc/grpc-js':oldPkg.overrides['@grpc/grpc-js']}};
 const oldLock=JSON.parse(await readFile(join(old,'cloud/package-lock.json'),'utf8'));
 const seed={name:pkg.name,version:pkg.version,lockfileVersion:3,requires:true,packages:{'':{
  name:pkg.name,version:pkg.version,engines:pkg.engines,dependencies:pkg.dependencies},
  ...Object.fromEntries(Object.entries(oldLock.packages).filter(([key,p])=>nodePosition.test(key)&&!p.link&&!p.extraneous))}};
 verifyStandaloneLock(pkg,seed);
 const sourceCloud=join(packageRoot,'cloud');await mkdir(sourceCloud);
 const inputs=approved.files.filter(f=>f.path.startsWith('cloud/')&&!['cloud/package.json','cloud/package-lock.json'].includes(f.path));
 for(const {path} of inputs){
  const destination=join(packageRoot,path);await mkdir(dirname(destination),{recursive:true});
  await writeFile(destination,await readFile(join(old,path)),{flag:'wx'});
 }
 await writeFile(join(packageRoot,'firebase.json'),json(cfg),{flag:'wx'});
 await writeFile(join(sourceCloud,'package.json'),json(pkg),{flag:'wx'});
 await writeFile(join(sourceCloud,'package-lock.json'),json(seed),{flag:'wx'});
 // Do not inherit Node injections, npm prefix/user .npmrc, or cloud credentials.
 const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>/^(PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|OS|PROCESSOR_ARCHITECTURE|SYSTEMDRIVE)$/i.test(key)));
 const windowsSystem=join(process.env.SystemRoot,'System32');
 Object.assign(env,{TEMP:art,TMP:art,USERPROFILE:art,HOME:art,APPDATA:art,LOCALAPPDATA:art,CI:'true',NODE_ENV:'production',
  PATH:[nodeHome,windowsSystem].join(';'),
  NPM_CONFIG_CACHE:cache,NPM_CONFIG_USERCONFIG:userConfig,NPM_CONFIG_GLOBALCONFIG:globalConfig,
  NPM_CONFIG_REGISTRY:'https://registry.npmjs.org/',NPM_CONFIG_UPDATE_NOTIFIER:'false',
  NPM_CONFIG_FETCH_RETRIES:'0',VIBELINK_QA_OUTSIDE_PROBE:join(root,'package.json')});
 const permission=['--permission',`--allow-fs-read=${art}`,`--allow-fs-read=${nodeHome}`,`--allow-fs-read=${windowsSystem}`,`--allow-fs-write=${art}`];
 const denial=run(process.execPath,[...permission,'-e',stopOutsideRead],sourceCloud,env);
 assert.equal(denial.stdout,'ERR_ACCESS_DENIED');
 const npm=(args,cwd,scripts=false)=>run(process.execPath,[...permission,...(scripts?['--allow-child-process']:[]),npmCli,
  '--workspaces=false',...args],cwd,
  {...env,...(scripts?{NODE_OPTIONS:permission.map(flag=>/\s/.test(flag)?'"'+flag+'"':flag).join(' ')}:{})});
 const target=['--omit=dev','--os=linux','--cpu=x64','--libc=glibc','--no-audit','--no-fund'];
 const npmVersion=npm(['--version'],sourceCloud).stdout;
 npm(['install','--package-lock-only','--ignore-scripts',...target],sourceCloud);
 verifyStandaloneLock(pkg,JSON.parse(await readFile(join(sourceCloud,'package-lock.json'),'utf8')));
 const sourcePaths=(await extractFiles(packageRoot));
 assert.deepEqual(sourcePaths,['firebase.json','cloud/package.json','cloud/package-lock.json',...inputs.map(f=>f.path)].sort());
 const archive=join(art,'functions-only.tar.gz');
 run('tar.exe',['-czf',archive,'-C',packageRoot,'firebase.json','cloud'],art,env);
 run('tar.exe',['-xzf',archive,'-C',extract],art,env);
 assert.deepEqual(await extractFiles(extract),sourcePaths);
 const inventory=await Promise.all(sourcePaths.map(async path=>{
  const bytes=await readFile(join(extract,path));assert.equal(hash(bytes),hash(await readFile(join(packageRoot,path))));return {path,sha256:hash(bytes)};
 }));
 const started=Date.now(),cloud=join(extract,'cloud');
 const install=npm(['ci',...target],cloud,true);
 const durationMs=Date.now()-started;
 const loadEnv={...env,GCLOUD_PROJECT:project,FIREBASE_CONFIG:JSON.stringify({projectId:project})};
 const definition=JSON.parse(run(process.execPath,[...permission,'-e',load],cloud,loadEnv).stdout);
 const wrong=spawnSync(process.execPath,[...permission,'-e',`require('./index.cjs')`],{cwd:cloud,encoding:'utf8',windowsHide:true,
  env:{...env,GCLOUD_PROJECT:'vibelink3-888ba'},timeout:20000});
 assert.equal(wrong.status,1);assert.match(wrong.stderr,/wrong-or-missing-qa-project/);
 for(const f of inventory)assert.equal(hash(await readFile(join(extract,f.path))),f.sha256,'install modified sealed inputs');
 const archiveBytes=await readFile(archive);
 const recorded={project,exports:[callable],codebase,node:22,options:approved.options,
  selector:`functions:${codebase}:${callable}`,deployAuthorized:false,cloudWrites:0,modelCalls:0,
  approvedExistingRulesSha256:approved.files.find(f=>f.path==='firestore.qa.rules').sha256,
  replacesFailedManifestSha256:previousSha,archive:{name:'functions-only.tar.gz',bytes:archiveBytes.length,sha256:hash(archiveBytes)},
  verification:{archiveExtractedOutsideRepository:true,repoRead:denial.stdout,npmCacheStartedEmpty:true,
   npm:NPMVersion(npmVersion),node:process.version,platform:process.platform,arch:process.arch,
   command:['npm','ci','--workspaces=false',...target].join(' '),lifecycleScriptsEnabled:true,npmCiExit:0,durationMs,output:install.stdout,
   loaded:definition,productionProjectRejected:true,executedInCloudBuild:false,
   previousCloudBuilder:'google-22-full/builder/nodejs:nodejs_20261104_RC00'},files:inventory};
 await mkdir(out); // new append-only artifact; never overwrite the sealed failed build
 await writeFile(join(out,'functions-only.tar.gz'),archiveBytes,{flag:'wx'});
 const manifest=json(recorded);await writeFile(join(out,'manifest.json'),manifest,{flag:'wx'});
 console.log(JSON.stringify({packageDir:out,archiveSha256:recorded.archive.sha256,manifestSha256:hash(manifest),verification:recorded.verification}));
}

const NPMVersion=s=>{assert(/^\d+\.\d+\.\d+$/.test(s));return s;};
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
