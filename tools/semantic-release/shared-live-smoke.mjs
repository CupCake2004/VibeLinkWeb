// Freeze and execute a single owner-approved, production E2EE smoke. No
// direct calls to DeepInfra: only the new callable handles the three fixtures.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {createInterface} from 'node:readline/promises';
import {copyFile,mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildSource,ENGINE_VERSION,planProductCalls} from '../../functions-semantic/analysis.mjs';
import {RATES,reserveForCall} from '../../functions-semantic/deepinfra.mjs';
import {smokeFixtureDigest,smokePlanDigest} from '../../functions-semantic/smoke.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const project='vibelink3-888ba',baseHosting='491519fa2be20806',control='semantic_analysis_rollout/v1';
const codebase='analytics-v1-semantic',ttlGroups=['semanticJobs','semantic_analysis_usage'];
const appUrl='https://vibelink3-888ba.web.app/app/app.html';
const archiveDir=join(root,'..','Documentatii si teste','VibeLinkWeb','output','private-evaluation');
const ids=['qa-structural-web-p1-20261202','qa-structural-web-p2-20261202'];
const accounts=ids.map((uid,i)=>({uid,email:`qa.structural.web.p${i+1}@vibelink-release.example`}));
const ttlCommands=ttlGroups.map(c=>`gcloud firestore fields ttls update expiresAt --collection-group=${c} --enable-ttl --project=${project}`);
const names=['analyzeProductConversationSemanticsV1','semanticAnalysisConsentV1'];
const projectPath=`projects/${project}/databases/(default)`,firestore='https://firestore.googleapis.com/v1/'+projectPath;
const sha=x=>createHash('sha256').update(x).digest('hex');
const day=now=>new Date(now).toISOString().slice(0,10);
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const info=row=>console.log(JSON.stringify(row));
const action=process.argv[2];
const format=(data)=>JSON.stringify(data,null,2)+'\n';
const expectedPrices={input:RATES.inputMicroUSDPerToken,output:RATES.outputMicroUSDPerToken};
const fixtures=[
 ['A','ro',[
  'Pentru afișul fictiv, eu aleg verde, nu albastru.',
  'Cutia deschisă e albastră. Cea verde are un lacăt.',
  'M-am înșelat. Atunci aleg albastru, ca să putem folosi cutia deschisă.',
  'Am pus cutia pe masa de lângă raft.',
  'Ce dimensiune are capacul?',
  'Capacul are douăzeci de centimetri.',
 ]],
 ['B','en',[
  'For the fictional display, I want the paper lantern by the map.',
  'The map is near the draft. The shelf by the window is sheltered.',
  'I misunderstood the layout. Put the lantern on the sheltered shelf.',
  'The shelf is wide enough. We can leave the map where it is.',
  'Please add a label at the bottom, and leave the top blank.',
  'I will place the label at the bottom and leave the top blank.',
 ]],
 ['C','ro',[
  'Desenăm o copertă fictivă. Ce formă preferi?',
  'Prefer cercuri mici. În colț rămâne loc pentru titlu.',
  'Eu prefer pătrate. Unde punem numărul paginii?',
  'Mă refeream la simbolul din colț. Numărul poate sta jos.',
  'Am înțeles. Numărul rămâne jos.',
  'Titlul va fi scris cu litere mari.',
 ]],
];

function plans(){
 return fixtures.map(([id,language,lines])=>{
  const messages=lines.map((text,i)=>({slot:i%2,text}));
  const build=(t0,delta)=>planProductCalls(buildSource(messages.map((m,i)=>({
   author:m.slot?'other':'self',text:m.text.trim(),sentAtMs:t0+delta*i,
  }))).source);
  const plan=build(1_800_000_000_000,9000),planDigest=smokePlanDigest(plan.calls);
  assert.equal(smokePlanDigest(build(1_900_000_000_000,0).calls),planDigest,'unexpected dependence on relay clock');
  assert.equal(plan.targets.length,6);
  const requests=plan.calls.map(({target,arm,sample,body})=>{
   const wire=JSON.stringify(body),serializedBytes=Buffer.byteLength(wire);
   assert.equal(body.model,'Qwen/Qwen3-235B-A22B-Instruct-2507');
   return {target,arm,sample,bodySha256:sha(wire),serializedBytes,inputTokenReserve:serializedBytes+4096,
    maxOutputTokens:body.max_tokens,reserveMicroUSD:reserveForCall(body)};
  });
  return {id,language,messages:messages.map(m=>({from:m.slot?'P2':'P1',...m})),
   fixtureDigest:smokeFixtureDigest(messages),planDigest,preFilterCalls:72,calls:requests.length,
   reserveMicroUSD:requests.reduce((n,r)=>n+r.reserveMicroUSD,0),requests};
 });
}
async function sourcePaths(){
 const dir=join(root,'functions-semantic');
 const engine=(await readdir(join(dir,'engine'),{withFileTypes:true})).map(e=>{
  assert(e.isFile()&&(/^[\w.-]+\.mjs$/u.test(e.name)||e.name==='SOURCES.json'),'unexpected engine file');return 'engine/'+e.name;
 });
 return ['analysis.mjs','deepinfra.mjs','index.js','service.mjs','smoke.mjs','package.json','package-lock.json',...engine].sort();
}
async function freeze(stageArg){
 const stage=resolve(stageArg??'');
 const specs=(await Promise.all(['analytics-overlay.json','home-overlay.json'].map(n=>read(join(stage,n))))).flatMap(x=>x.files);
 assert.equal(specs.length,7);
 for(const f of specs)assert.equal(sha(await readFile(join(stage,'overlay',f.path))),f.sha256);
 const stagedCloud=join(stage,'cloud-release'),config={functions:[{source:'functions-semantic',codebase,ignore:['node_modules']}]};
 const hashes={};
 for(const path of await sourcePaths()){
  const from=join(root,'functions-semantic',path),to=join(stagedCloud,'functions-semantic',path);
  await mkdir(dirname(to),{recursive:true});await copyFile(from,to);hashes[path]=sha(await readFile(to));
 }
 await writeFile(join(stagedCloud,'firebase.json'),format(config));
 const dialogues=plans(),calls=dialogues.reduce((n,r)=>n+r.calls,0),reserveMicroUSD=dialogues.reduce((n,r)=>n+r.reserveMicroUSD,0);
 const cap=5_000_000;
 assert(reserveMicroUSD<cap&&dialogues.length===3&&accounts.length===2);
 const manifest={schemaVersion:1,project,baseHosting,appUrl,accounts,createdAt:new Date().toISOString(),
  model:'Qwen/Qwen3-235B-A22B-Instruct-2507',ratesUSDPerMillionTokens:expectedPrices,maxAttemptsPerRequest:1,retry:false,
  preFilterCalls:216,calls,reserveMicroUSD,reserveUSD:reserveMicroUSD/1e6,
  cumulativeSmokeCapMicroUSD:reserveMicroUSD,perDay:{ledgerTimezone:'UTC',capMicroUSD:cap,maxRoomsPerAccount:10,
   neededRoomsPerAccount:3,maxPriorRoomsPerAccount:7,maxPriorSpentPlusReservedMicroUSD:cap-reserveMicroUSD},
  guard:{qaAccountsTemporarilyEmailVerified:true,singleUse:true,maxMinutes:45,responseWaitWithoutRetry:true,onlyManifestFixtures:true,
   stopAfterConsecutiveFailures:3,smokeConcurrency:4,perCallReceipts:['outcome','httpStatus','finishReason','costMicroUSD'],
   qaAccounts:'enabled only while the QA window is open, disabled again in every outcome',archiveCopy:archiveDir},
  ttl:ttlGroups.map(collectionGroup=>({collectionGroup,field:'expiresAt',type:'timestamp',
   retentionHours:collectionGroup==='semanticJobs'?24:72,requiredState:'ACTIVE'})),ttlCommands,dialogues,
  rollout:{disableBeforeDeploy:true,deploy:[...names,'hosting-overlay'],exposeOnlyTestAccountsAfterDeploy:true,
   restorePublicAutomatically:false,policy:'ai-semantic-v2',notices:['reconfirm-consent','analysis-saved-on-both-devices']},
  files:{runnerSha256:sha(await readFile(fileURLToPath(import.meta.url))),cloudConfigSha256:sha(format(config)),
   hostingManifests:Object.fromEntries(await Promise.all(['analytics-overlay.json','home-overlay.json'].map(async n=>[n,sha(await readFile(join(stage,n)))]))),
   functions:hashes,hosting:specs},
 };
 const txt=format(manifest),path=join(stage,'shared-live-smoke-manifest.json');
 await writeFile(path,txt,{flag:'wx'});
 info({phase:'manifest-frozen',path,sha256:sha(txt),calls,reserveMicroUSD,dialogues:dialogues.map(({id,calls,reserveMicroUSD})=>({id,calls,reserveMicroUSD})),cloudCalls:0});
}

async function cloud(){
 assert(!process.env.FIRESTORE_EMULATOR_HOST&&!process.env.FIREBASE_AUTH_EMULATOR_HOST,'unexpected-emulator');
 const cli=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js'));
 await cli('./requireAuth.js').requireAuth({project,projectRoot:root,...cli('./auth.js').getProjectDefaultAccount(root)});
 const token=cli('./apiv2.js').getAccessToken;
 const sdk=createRequire(join(root,'functions-semantic/package.json'));
 const {initializeApp,deleteApp}=sdk('firebase-admin/app'),{getAuth}=sdk('firebase-admin/auth');
 const app=initializeApp({projectId:project,credential:{getAccessToken:async()=>({access_token:await token(),expires_in:300})}},'semantic-live-smoke');
 async function api(url,{method='GET',body,missing=false,label='cloud-read'}={}){
  const r=await fetch(url,{headers:{Authorization:'Bearer '+await token(),...(body?{'Content-Type':'application/json'}:{})},
   method,...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(20000)});
  if(missing&&r.status===404)return null;
  assert(r.ok,`${label}:http-${r.status}`);
  return r.json();
 }
 const value=x=>'mapValue' in x?fieldsOf(x.mapValue):'arrayValue' in x?(x.arrayValue.values??[]).map(value):
  'integerValue' in x?Number(x.integerValue):x.booleanValue??x.stringValue??x.timestampValue??null;
 const fieldsOf=x=>Object.fromEntries(Object.entries(x?.fields??{}).map(([k,v])=>[k,value(v)]));
 const encode=x=>Array.isArray(x)?{arrayValue:{values:x.map(encode)}}:typeof x==='number'?{integerValue:String(x)}:
  typeof x==='boolean'?{booleanValue:x}:typeof x==='string'?{stringValue:x}:{mapValue:{fields:encodeFields(x)}};
 const encodeFields=x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,encode(v)]));
 async function readDoc(path){
  const doc=await api(firestore+'/documents/'+path,{missing:true,label:'firestore-read'});
  return doc?{value:fieldsOf(doc),updateTime:doc.updateTime}:null;
 }
 const write=(path,data,precondition,mask)=>({update:{name:projectPath+'/documents/'+path,fields:encodeFields(data)},
  currentDocument:precondition,...(mask?{updateMask:{fieldPaths:mask}}:{})});
 const commit=writes=>api(firestore+'/documents:commit',{method:'POST',body:{writes},label:'firestore-commit'});
 const auth=getAuth(app);
 const inspectAuth=async a=>{
  try{
   const u=await auth.getUser(a.uid);
   // Fictional example.com QA addresses cannot receive mail: verification is set only for the QA window.
   const eligible=u.email===a.email&&u.providerData.some(p=>p.providerId==='password');
   return {uid:a.uid,found:true,disabled:u.disabled,emailVerified:u.emailVerified,eligible,ready:eligible&&!u.disabled&&u.emailVerified};
  }catch(error){if(error.code==='auth/user-not-found')return {uid:a.uid,found:false,eligible:false,ready:false};throw error;}
 };
 // Only the two manifest QA accounts, only the disabled flag.
 const setAccess=async(uid,{disabled,emailVerified})=>{assert(ids.includes(uid));await auth.updateUser(uid,{disabled,emailVerified});};
 async function listDocs(path){
  const out=[];let token='';
  do{const page=await api(firestore+'/documents/'+path+'?pageSize=300'+(token?'&pageToken='+encodeURIComponent(token):''),{missing:true,label:'firestore-list'});
   for(const d of page?.documents??[])out.push({id:d.name.split('/').at(-1),...fieldsOf(d)});token=page?.nextPageToken??'';}while(token);
  return out;
 }
 const inspectTtl=async group=>{
  try{
   const v=await api(firestore+`/collectionGroups/${group}/fields/expiresAt`,{missing:true,label:'ttl-'+group});
   return {group,state:v?.ttlConfig?.state??'NOT_CONFIGURED',offset:v?.ttlConfig?.expirationOffset??'0s'};
  }catch(e){return {group,state:'NOT_VERIFIED',reason:e.message};}
 };
 const revision=n=>api(`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/us-central1/functions/${n}?fields=state,serviceConfig(revision),buildConfig(entryPoint)`);
 const hosting=async()=>((await api(`https://firebasehosting.googleapis.com/v1beta1/sites/${project}/releases?pageSize=1`)).releases?.[0]?.version?.name??'').split('/').at(-1);
 return {readDoc,write,commit,inspectAuth,inspectTtl,hosting,revision,cli,setAccess,listDocs,close:()=>deleteApp(app)};
}

async function status(c,manifest){
 const utc=day(Date.now()),read=c.readDoc;
 const [gate,budget,users,ttl,hosting]=await Promise.all([read(control),read('semantic_analysis_budget/'+utc),
  Promise.all(accounts.map(c.inspectAuth)),Promise.all(ttlGroups.map(c.inspectTtl)),c.hosting()]);
 const usage=await Promise.all(ids.map(async uid=>(await read('semantic_analysis_usage/'+sha(uid).slice(0,40)+'_'+utc))?.value.rooms??0));
 const spent=budget?.value.spentMicroUSD??0,reserved=budget?.value.reservedMicroUSD??0;
 info({phase:'read-only-preflight',project,utcDay:utc,hosting,rollout:{enabled:gate?.value.enabled,
  capMicroUSD:gate?.value.dailyBudgetMicroUSD,perAccount:gate?.value.perUserDailyRooms,qaWindowPresent:!!gate?.value.qaSmoke},
  users,usage,ttl,spentMicroUSD:spent,reservedMicroUSD:reserved,projectedCumulativeMicroUSD:spent+reserved+manifest.reserveMicroUSD});
 return {gate,spent,reserved,users,ttl,hosting,utc,usage};
}

async function verifiedManifest(filename,expected){
 const path=resolve(filename??''),bytes=await readFile(path),hash=sha(bytes),stage=dirname(path);
 assert(/^[a-f0-9]{64}$/u.test(expected??'')&&hash===expected,'manifest-hash-mismatch');
 const manifest=JSON.parse(bytes);
 assert(manifest.project===project&&manifest.baseHosting===baseHosting&&manifest.maxAttemptsPerRequest===1&&manifest.retry===false);
 assert.deepEqual(manifest.accounts,accounts);
 assert.deepEqual(manifest.dialogues,plans(),'request-plan-drift');
 assert.equal(manifest.reserveMicroUSD,manifest.dialogues.reduce((n,r)=>n+r.reserveMicroUSD,0));
 assert.equal(manifest.calls,manifest.dialogues.reduce((n,r)=>n+r.calls,0));
 assert.equal(manifest.files.runnerSha256,sha(await readFile(fileURLToPath(import.meta.url))));
 for(const [name,hash] of Object.entries(manifest.files.hostingManifests))
  assert.equal(sha(await readFile(join(stage,name))),hash,name);
 for(const f of manifest.files.hosting)assert.equal(sha(await readFile(join(stage,'overlay',f.path))),f.sha256);
 assert.equal(sha(await readFile(join(stage,'cloud-release/firebase.json'))),manifest.files.cloudConfigSha256);
 assert.deepEqual(Object.keys(manifest.files.functions),await sourcePaths());
 const cloudDir=join(stage,'cloud-release/functions-semantic');
 const entries=await readdir(cloudDir,{withFileTypes:true});
 const allowedDirs=new Set(['engine','node_modules']);
 assert(entries.every(e=>e.isFile()?Object.hasOwn(manifest.files.functions,e.name):e.isDirectory()&&allowedDirs.has(e.name)),
  'unexpected-function-stage-file');
 assert.deepEqual((await readdir(join(cloudDir,'engine'))).map(f=>'engine/'+f).sort(),
  (await sourcePaths()).filter(f=>f.startsWith('engine/')));
 for(const [name,hash] of Object.entries(manifest.files.functions)){
  assert.equal(sha(await readFile(join(stage,'cloud-release/functions-semantic',name))),hash,name);
  assert.equal(sha(await readFile(join(root,'functions-semantic',name))),hash,name);
 }
 return {manifest,stage,hash};
}

function node(args,cwd=root){
 return new Promise((ok,no)=>{
  const p=spawn(process.execPath,args,{cwd,stdio:'inherit',windowsHide:true});
  p.once('error',no);p.once('exit',code=>code===0?ok():no(Error('command-exit-'+code)));
 });
}
function assertCapacity(s,manifest){
 assert(s.gate?.value.schemaVersion===1&&s.gate.value.dailyBudgetMicroUSD===5_000_000&&s.gate.value.perUserDailyRooms===10,
  'production-budget-config-drift');
 assert(s.usage.every(n=>Number.isSafeInteger(n)&&n>=0&&n+3<=10),'per-account-room-limit');
 assert(Number.isSafeInteger(s.spent)&&s.spent>=0&&s.reserved===0&&s.spent+manifest.reserveMicroUSD<=5_000_000,
  'budget-or-existing-jobs-block-smoke');
}
async function release(c,{manifest,stage,hash}){
 const first=await status(c,manifest);
 assertCapacity(first,manifest);
 assert(first.users.every(x=>x.eligible),'qa-accounts-not-eligible');
 assert(first.ttl.every(x=>x.state==='ACTIVE'&&x.offset==='0s'),'required-ttl-not-active');
 assert.equal(first.hosting,baseHosting,'hosting-base-drift');
 assert.equal(first.gate.value.enabled,true,'rollout-not-in-expected-live-state');
 assert(!Object.hasOwn(first.gate.value,'qaSmoke'),'another-smoke-window');
 const availableMs=Date.parse(first.utc+'T00:00:00Z')+86400000-Date.now();
 assert(availableMs>60*60_000,'not-enough-time-before-utc-rollover');
 const run='semantic_analysis_smoke_runs/'+hash;
 assert.equal(await c.readDoc(run),null,'manifest-already-used');
 const revisions=await Promise.all(names.map(c.revision));
 assert(revisions.every(v=>v.state==='ACTIVE'&&v.serviceConfig?.revision),'live-baseline-function-unverified');
 await node(['--input-type=module','-e',"const m=await import('./index.js'); if(Object.keys(m).length!==2)process.exit(1);"],
  join(stage,'cloud-release/functions-semantic'));
 await node(['tools/semantic-release/publish-hosting-overlay.mjs',stage,baseHosting]);
 const confirmedGate=await c.readDoc(control);
 assert.equal(first.gate.updateTime,confirmedGate?.updateTime,'rollout-changed-before-lock');
 await c.commit([
  c.write(control,{enabled:false},{updateTime:confirmedGate.updateTime},['enabled']),
  c.write(run,{startedAtMs:Date.now(),state:'deploying'},{exists:false}),
 ]);
 info({phase:'rollout-closed',project});
 let opened=false,verified=false,enabledAccounts=false,original=null;
 const terminal=createInterface({input:process.stdin,output:process.stdout});
 const stop=new AbortController();
 process.once('SIGINT',()=>stop.abort());
 try{
  await node([c.cli.resolve('./bin/firebase.js'),'deploy','--non-interactive','--project',project,
   '--config',join(stage,'cloud-release/firebase.json'),'--only','functions:'+codebase],join(stage,'cloud-release'));
  await node(['tools/semantic-release/publish-hosting-overlay.mjs',stage,baseHosting,'--publish']);
  const next=await Promise.all(names.map(c.revision));
  assert(next.every((v,i)=>v.state==='ACTIVE'&&v.serviceConfig?.revision&&v.serviceConfig.revision!==revisions[i].serviceConfig.revision),
   'fresh-function-revisions-not-confirmed');
  const latest=await status(c,manifest);
  assertCapacity(latest,manifest);
  assert(latest.users.every(x=>x.eligible)&&latest.ttl.every(x=>x.state==='ACTIVE'&&x.offset==='0s'));
  assert(latest.utc===first.utc&&latest.hosting!==baseHosting&&latest.gate.value.enabled===false&&!latest.gate.value.qaSmoke,
   'post-deploy-preflight-failed');
  const expiresAtMs=Math.min(Date.now()+45*60_000,Date.parse(latest.utc+'T00:00:00Z')+86400000);
  const qaSmoke={schemaVersion:1,runId:hash,day:latest.utc,expiresAtMs,uids:ids,
   fixtures:Object.fromEntries(manifest.dialogues.map(r=>[r.fixtureDigest,{planDigest:r.planDigest,calls:r.calls,reserveMicroUSD:r.reserveMicroUSD}]))};
  assert(!stop.signal.aborted,'cancelled-before-access');
  original=latest.users.map(u=>({uid:u.uid,disabled:u.disabled,emailVerified:u.emailVerified}));
  enabledAccounts=true;
  for(const uid of ids)await c.setAccess(uid,{disabled:false,emailVerified:true});
  assert((await Promise.all(accounts.map(c.inspectAuth))).every(x=>x.ready),'qa-accounts-not-ready-after-enable');
  info({phase:'qa-accounts-enabled',accounts:ids});
  await c.commit([c.write(control,{enabled:true,qaSmoke},{updateTime:latest.gate.updateTime},['enabled','qaSmoke'])]);
  opened=true;
  info({phase:'attended-live-smoke',appUrl,accounts,expiresAtMs,instructions:[
   'Folosește profiluri de browser separate cu cele două conturi QA. Reconfirmă acordul în Analiză pe fiecare.',
   'În Home deschide trei camere E2EE distincte. Trimite doar cele șase replici exacte din fiecare dialog din manifest.',
   'După 3/3, încarcă Analiză pe ambele profiluri și verifică mesajul de salvare și rezultatele după reîncărcare.',
   'Scrie VERIFICAT P1 P2 doar dacă ai văzut salvarea și rezultatele la ambele. Nu relua nicio cameră.',
  ]});
  const signal=AbortSignal.any([stop.signal,AbortSignal.timeout(Math.max(1,expiresAtMs-Date.now()))]);
  assert.equal(await terminal.question('Confirmare browser: ',{signal}),'VERIFICAT P1 P2');
  const receipts=await Promise.all(manifest.dialogues.map(r=>c.readDoc(run+'/fixtures/'+r.fixtureDigest)));
  assert(receipts.every((r,i)=>r?.value.calls===manifest.dialogues[i].calls&&r.value.reserveMicroUSD===manifest.dialogues[i].reserveMicroUSD&&
   /^[A-Za-z0-9_-]{8,128}$/u.test(r.value.roomId??'')),'missing-or-unexpected-room-proof');
  assert.equal(new Set(receipts.map(r=>r.value.roomId)).size,3);
  const reads=await Promise.all(receipts.flatMap(r=>ids.map(uid=>
   c.readDoc('users/'+uid+'/semanticJobs/'+sha(r.value.roomId+'\0'+ENGINE_VERSION)))));
  assert(reads.every(r=>r?.value.status==='delivered'&&!r.value.result),'not-all-results-acked-after-local-save');
  verified=true;
  info({phase:'browser-verified',fixtures:3,acknowledgedResults:6,maximumCalls:manifest.calls});
 }finally{
  terminal.close();
  // First, in every outcome: the QA accounts go back to disabled.
  if(enabledAccounts){
   for(const o of original)await c.setAccess(o.uid,{disabled:true,emailVerified:o.emailVerified}).catch(e=>info({phase:'qa-account-disable-failed',uid:o.uid,error:e.message}));
   const state=await Promise.all(accounts.map(c.inspectAuth));
   info({phase:state.every(x=>x.disabled===true)?'qa-accounts-disabled':'qa-accounts-STILL-ENABLED-disable-manually',accounts:ids});
  }
  try{
  const current=await c.readDoc(control);
  if(current?.value.qaSmoke?.runId===hash)
   await c.commit([c.write(control,{enabled:false},{updateTime:current.updateTime},['enabled','qaSmoke'])]);
  else assert(!opened&&current?.value.enabled===false,'rollout-edited-by-another-operator-check-now');
  const after=await c.readDoc(control);
  assert(after?.value.enabled===false&&!after.value.qaSmoke,'smoke-revocation-unconfirmed');
  info({phase:'semantic-closed',verified,reopenPublicAutomatically:false});
  }finally{await report(c,{manifest,stage,hash,verified}).catch(e=>info({phase:'smoke-report-failed',error:e.message}));}
 }
}
// Per-call receipts (no text) -> report, then a copy of manifest + receipts in the test archive.
async function report(c,{manifest,stage,hash,verified}){
 const run='semantic_analysis_smoke_runs/'+hash,fixtures=[];
 for(const d of manifest.dialogues){
  const summary=(await c.readDoc(run+'/fixtures/'+d.fixtureDigest))?.value??null;
  const calls=summary?(await c.listDocs(run+'/fixtures/'+d.fixtureDigest+'/calls')).sort((a,b)=>a.index-b.index):[];
  fixtures.push({id:d.id,plannedCalls:d.calls,reserveMicroUSD:d.reserveMicroUSD,summary,calls});
 }
 const sum=k=>fixtures.reduce((n,f)=>n+(f.summary?.[k]??0),0);
 const out={manifestSha256:hash,verifiedInBrowsers:verified,capMicroUSD:manifest.cumulativeSmokeCapMicroUSD,
  plannedCalls:manifest.calls,ok:sum('ok'),failed:sum('failed'),notSent:sum('notSent'),
  realCostMicroUSD:sum('costMicroUSD'),chargedToBudgetMicroUSD:sum('chargedToBudgetMicroUSD'),
  stoppedEarly:fixtures.some(f=>f.summary?.stoppedEarly),fixtures,writtenAt:new Date().toISOString()};
 await writeFile(join(stage,'shared-live-smoke-report.json'),format(out));
 const dest=join(archiveDir,new Date().toISOString().slice(0,10)+'-shared-live-smoke-'+hash.slice(0,8));
 await mkdir(dest,{recursive:true});
 for(const name of await readdir(stage))if(/^shared-live-smoke-.*\.json$/u.test(name))await copyFile(join(stage,name),join(dest,name));
 info({phase:'smoke-report',archive:dest,plannedCalls:out.plannedCalls,ok:out.ok,failed:out.failed,notSent:out.notSent,
  realCostUSD:out.realCostMicroUSD/1e6,capUSD:out.capMicroUSD/1e6,stoppedEarly:out.stoppedEarly});
}

const [,, ,file,expected,approval]=process.argv;
if(action==='--freeze'){
 await freeze(file);
}else{
 assert(['--status','--run'].includes(action),'usage: --freeze <stage> | --status <manifest> <sha256> | --run <manifest> <sha256> APROB');
 const context=await verifiedManifest(file,expected);
 if(action==='--run')assert(approval==='APROB'&&process.stdin.isTTY,'approval-and-attended-terminal-required');
 const c=await cloud();
 try{if(action==='--status')await status(c,context.manifest);else await release(c,context);}
 finally{await c.close();}
}
