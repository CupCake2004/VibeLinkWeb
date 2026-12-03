// Verify only the packaged overlay. No real app, cloud SDK or emulator calls.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join,posix,resolve} from 'node:path';
import {gzipSync} from 'node:zlib';

const [stagePath,browserPath,approvedHash]=process.argv.slice(2);
assert(stagePath&&browserPath&&/^[a-f0-9]{64}$/u.test(approvedHash??''));
const stage=resolve(stagePath),prefix='analytics/v1-release/',entry='analytics/analytics.script.js';
const file=(path)=>readFile(join(stage,path));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const hostingHash=bytes=>sha(gzipSync(bytes,{level:9}));
const bytes=await file('manifest.json'),manifest=JSON.parse(bytes);
assert.equal(sha(bytes),approvedHash);
const baselineBytes=await file('hosting-base.json'),baseline=JSON.parse(baselineBytes);
assert.equal(sha(baselineBytes),manifest.hostingBaseSha256);
assert.equal(baseline.version,manifest.base);
assert.equal(manifest.project,'vibelink3-888ba');
assert.equal(manifest.hostingConfigChanged,false);
assert.equal(manifest.serverAccessBefore,false);
assert.equal(manifest.clientFlag.overlay,false);
assert.deepEqual([manifest.functions,manifest.rules,manifest.accessWrites],[[],[],[]]);

const assets=new Map();
for(const row of manifest.files){
 assert(!assets.has(row.path)&&(row.path===entry||row.path.startsWith(prefix)));
 const data=await file('overlay/'+row.path);
 assert.equal(sha(data),row.sha256);
 assert.equal(data.length,row.bytes);
 assert.equal(hostingHash(data),row.hostingHash);
 assert.equal(baseline.files[row.path]??null,row.oldHostingHash);
 assets.set(row.path,data);
 if(/\.m?js$/u.test(row.path))execFileSync(process.execPath,['--check',join(stage,'overlay',row.path)],{windowsHide:true});
}
async function paths(relative=''){
 const contents=await readdir(join(stage,'overlay',relative),{withFileTypes:true});
 return (await Promise.all(contents.map(d=>{
  assert(d.isDirectory()||d.isFile());const name=posix.join(relative,d.name);
  return d.isDirectory()?paths(name):name;
 }))).flat();
}
assert.deepEqual((await paths()).sort(),[...assets.keys()].sort());
const before=(await file('reference/'+entry)).toString(),after=assets.get(entry).toString();
const hook=after.match(/['"](\.\/v1-release\/gate\.mjs\?v=[^'"]+)['"]/u)?.[1];
assert(hook);
assert.equal(after.replace(hook,'./v1-release/gate.mjs'),before,'Existing Analytics logic changed');
assert.match(assets.get(prefix+'analytics/analytics.v1.mjs').toString(),/ANALYTICS_V1_RELEASE_ENABLED = false;/u);

const {chromium}=createRequire(import.meta.url)(resolve(browserPath));
const origin='https://analytics-packet-local.invalid';
const browser=await chromium.launch({channel:'chrome',headless:true});
const requested=[],pageErrors=[];
try{
 const context=await browser.newContext({serviceWorkers:'block'});
 await context.route('**/*',async request=>{
  const u=new URL(request.request().url()),path=u.pathname.slice(1);
  if(u.origin!==origin||request.request().method()!=='GET')return request.abort();
  requested.push(path);
  if(path==='analytics/local-assembly-check'){
   return request.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8">
    <main id="analytics-view" class="view-section"><div id="conversation-analytics"></div></main>
    <script type="module">
    import {createAnalyticsReleaseHook} from ${JSON.stringify(hook)};
    import {composeFinalReflection} from "/${prefix}analysis/indicators/final-reflection.mjs";
    const calls = {legacy:0,backend:0,auth:0,indexedDb:0};
    IDBFactory.prototype.open = () => {calls.indexedDb++;throw Error('indexeddb not expected');};
    const mark = k => () => {calls[k]++;throw Error(k+' not expected');};
    const h = createAnalyticsReleaseHook({
     auth:{currentUser:{uid:'future-approved-account',isAnonymous:false,emailVerified:true}},
     beforeAuthStateChanged:mark('auth'),onAuthStateChanged:mark('auth'),makeCallable:mark('backend'),
     initLegacy:()=>{calls.legacy++;document.querySelector('#conversation-analytics').textContent='Analytics obișnuit';},
     disposeLegacy:()=>{},
    });
    h.init();
    const view={unlocked:true,result:{centers:{
     reciprocity:{center:'reciprocity',status:'visible',value:60,ownTurns:6,totalTurns:10,messages:8},
     clarity:{center:'clarity',status:'not-validated',value:null},
    }},demonstrated:[{number:1,status:'none',codes:[]}]};
    window.check = {calls, legacy:document.querySelector('#conversation-analytics').textContent,
      mountedV1:!!document.querySelector('[data-analytics-v1-release]'),
      ro:composeFinalReflection(view,'ro'),en:composeFinalReflection(view,'en')};
    </script>`});
  }
  if(!/^[a-zA-Z0-9_./-]+$/u.test(path)||path.includes('..'))return request.abort();
  try{
   const data=assets.get(path)??await file('reference/'+path);
   if(!assets.has(path))assert.equal(hostingHash(data),baseline.files[path]);
   return request.fulfill({contentType:'text/javascript',body:data});
  }catch{return request.abort();}
 });
 const page=await context.newPage();page.on('pageerror',error=>pageErrors.push(error.name));
 await page.goto(origin+'/analytics/local-assembly-check');
 await page.waitForFunction(()=>window.check);
 const observed=await page.evaluate(()=>window.check);
 assert.deepEqual(observed.calls,{legacy:1,backend:0,auth:0,indexedDb:0});
 assert.equal(observed.legacy,'Analytics obișnuit');
 assert.equal(observed.mountedV1,false);
 assert(!requested.includes(prefix+'release.mjs'));
 assert.deepEqual(pageErrors,[]);
 assert.equal(observed.ro.entries[0].label,'60% · 6 din 10 ture');
 assert.equal(observed.en.entries[0].label,'60% · 6 of 10 turns');
 assert.match(observed.ro.notValidated,/Claritate/u);
 assert.equal(observed.ro.rooms[0].observations[0],'Analizat, fără observații.');
 const result={base:manifest.base,manifestSha256:approvedHash,verifiedFiles:assets.size,
  isolatedBrowser:true,closedGateCalls:observed.calls,reflectionLabels:[observed.ro.entries[0].label,observed.en.entries[0].label],
  productionCalls:0,published:false};
 await writeFile(join(stage,'assembly-check.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(result));
}finally{await browser.close();}
