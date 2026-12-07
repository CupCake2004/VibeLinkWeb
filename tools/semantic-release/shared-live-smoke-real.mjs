// Owner-approved production smoke with two REAL accounts, without any deploy.
// The new server and Hosting are already live; this runner only proves that what is live is the
// tested code, opens the QA window for the two accounts and the three fixtures, waits for the
// owner's browser confirmation, closes the window, and archives text-free per-call receipts.
// It never changes the accounts (no enable/disable, no email verification) and never reopens public access.
// Usage:
//   --freeze <stage> <email1> <email2> <probeManifest.json>   (read-only cloud lookups; writes the manifest)
//   --status <manifest> <sha256>
//   --run    <manifest> <sha256> APROB                       (attended terminal)
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {createInterface} from 'node:readline/promises';
import {copyFile,mkdir,mkdtemp,readFile,readdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildSource,planProductCalls} from '../../functions-semantic/analysis.mjs';
import {RATES,reserveForCall} from '../../functions-semantic/deepinfra.mjs';
import {smokeFixtureDigest,smokePlanDigest} from '../../functions-semantic/smoke.mjs';
import {ENGINE_VERSION} from '../../functions-semantic/analysis.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const project='vibelink3-888ba',control='semantic_analysis_rollout/v1',appUrl='https://vibelink3-888ba.web.app/app/app.html';
const ttlGroups=['semanticJobs','semantic_analysis_usage'],names=['analyzeProductConversationSemanticsV1','semanticAnalysisConsentV1'];
const archiveDir=join(root,'..','Documentatii si teste','VibeLinkWeb','output','private-evaluation');
const projectPath=`projects/${project}/databases/(default)`,firestore='https://firestore.googleapis.com/v1/'+projectPath;
const overlayPaths=['analytics/v1-release/account-facts-sync.mjs','analytics/v1-release/analysis/indicators/semantic-v2-summary.mjs','analytics/v1-release/analysis/indicators/six-centers.mjs',
 'analytics/v1-release/gate.mjs','analytics/v1-release/release.mjs','analytics/v1-release/summary-reader.mjs',
 'home/encrypted-v1/controller.mjs','home/encrypted-v1/vault.mjs'];
const sha=x=>createHash('sha256').update(x).digest('hex');
const day=now=>new Date(now).toISOString().slice(0,10);
const format=x=>JSON.stringify(x,null,2)+'\n';
const info=row=>console.log(JSON.stringify(row));
const fixtures=[
 ['A','ro',['Pentru afișul fictiv, eu aleg verde, nu albastru.','Cutia deschisă e albastră. Cea verde are un lacăt.',
  'M-am înșelat. Atunci aleg albastru, ca să putem folosi cutia deschisă.','Am pus cutia pe masa de lângă raft.',
  'Ce dimensiune are capacul?','Capacul are douăzeci de centimetri.']],
 ['B','en',['For the fictional display, I want the paper lantern by the map.','The map is near the draft. The shelf by the window is sheltered.',
  'I misunderstood the layout. Put the lantern on the sheltered shelf.','The shelf is wide enough. We can leave the map where it is.',
  'Please add a label at the bottom, and leave the top blank.','I will place the label at the bottom and leave the top blank.']],
 ['C','ro',['Desenăm o copertă fictivă. Ce formă preferi?','Prefer cercuri mici. În colț rămâne loc pentru titlu.',
  'Eu prefer pătrate. Unde punem numărul paginii?','Mă refeream la simbolul din colț. Numărul poate sta jos.',
  'Am înțeles. Numărul rămâne jos.','Titlul va fi scris cu litere mari.']],
];
function plans(){
 return fixtures.map(([id,language,lines])=>{
  const messages=lines.map((text,i)=>({slot:i%2,text}));
  const plan=planProductCalls(buildSource(messages.map((m,i)=>({author:m.slot?'other':'self',text:m.text,sentAtMs:1_800_000_000_000+9000*i}))).source);
  const requests=plan.calls.map(({target,arm,sample,body})=>{
   assert.equal(body.model,'Qwen/Qwen3-235B-A22B-Instruct-2507');
   return {target,arm,sample,bodySha256:sha(JSON.stringify(body)),reserveMicroUSD:reserveForCall(body)};
  });
  return {id,language,messages:messages.map(m=>({from:m.slot?'P2':'P1',...m})),fixtureDigest:smokeFixtureDigest(messages),
   planDigest:smokePlanDigest(plan.calls),calls:requests.length,reserveMicroUSD:requests.reduce((n,r)=>n+r.reserveMicroUSD,0),requests};
 });
}
async function functionHashes(){
 const dir=join(root,'functions-semantic'),out={};
 const files=['analysis.mjs','deepinfra.mjs','index.js','service.mjs','smoke.mjs','package.json','package-lock.json',
  ...(await readdir(join(dir,'engine'))).map(f=>'engine/'+f)].sort();
 for(const f of files)out[f]=sha(await readFile(join(dir,f)));
 return out;
}

async function cloud(){
 const cli=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js'));
 await cli('./requireAuth.js').requireAuth({project,projectRoot:root,...cli('./auth.js').getProjectDefaultAccount(root)});
 const token=cli('./apiv2.js').getAccessToken;
 const sdk=createRequire(join(root,'functions-semantic/package.json'));
 const {initializeApp,deleteApp}=sdk('firebase-admin/app'),{getAuth}=sdk('firebase-admin/auth');
 const app=initializeApp({projectId:project,credential:{getAccessToken:async()=>({access_token:await token(),expires_in:300})}},'semantic-real-smoke');
 async function api(url,{method='GET',body,missing=false,label='cloud-read'}={}){
  const r=await fetch(url,{headers:{Authorization:'Bearer '+await token(),...(body?{'Content-Type':'application/json'}:{})},
   method,...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(20000)});
  if(missing&&r.status===404)return null;
  assert(r.ok,`${label}:http-${r.status}`);return r.json();
 }
 const value=x=>'mapValue' in x?fieldsOf(x.mapValue):'arrayValue' in x?(x.arrayValue.values??[]).map(value):
  'integerValue' in x?Number(x.integerValue):x.booleanValue??x.stringValue??x.timestampValue??x.doubleValue??null;
 const fieldsOf=x=>Object.fromEntries(Object.entries(x?.fields??{}).map(([k,v])=>[k,value(v)]));
 const encode=x=>Array.isArray(x)?{arrayValue:{values:x.map(encode)}}:typeof x==='number'?{integerValue:String(x)}:
  typeof x==='boolean'?{booleanValue:x}:typeof x==='string'?{stringValue:x}:{mapValue:{fields:encodeFields(x)}};
 const encodeFields=x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,encode(v)]));
 const readDoc=async path=>{const d=await api(firestore+'/documents/'+path,{missing:true,label:'firestore-read'});return d?{value:fieldsOf(d),updateTime:d.updateTime}:null;};
 async function listDocs(path){
  const out=[];let next='';
  do{const page=await api(firestore+'/documents/'+path+'?pageSize=300'+(next?'&pageToken='+encodeURIComponent(next):''),{missing:true,label:'firestore-list'});
   for(const d of page?.documents??[])out.push({id:d.name.split('/').at(-1),...fieldsOf(d)});next=page?.nextPageToken??'';}while(next);
  return out;
 }
 const write=(path,data,precondition,mask)=>({update:{name:projectPath+'/documents/'+path,fields:encodeFields(data)},
  currentDocument:precondition,...(mask?{updateMask:{fieldPaths:mask}}:{})});
 const commit=writes=>api(firestore+'/documents:commit',{method:'POST',body:{writes},label:'firestore-commit'});
 const auth=getAuth(app);
 const byEmail=async email=>{const u=await auth.getUserByEmail(email);return {uid:u.uid,email:u.email};};
 // Read-only for real accounts.
 const inspect=async a=>{const u=await auth.getUser(a.uid);
  return {uid:a.uid,email:u.email,disabled:u.disabled,emailVerified:u.emailVerified,ready:u.email===a.email&&!u.disabled&&u.emailVerified};};
 const inspectTtl=async g=>{const v=await api(firestore+`/collectionGroups/${g}/fields/expiresAt`,{missing:true,label:'ttl-'+g});
  return {group:g,state:v?.ttlConfig?.state??'NOT_CONFIGURED'};};
 const revision=async n=>{const v=await api(`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/us-central1/functions/${n}?fields=state,updateTime,serviceConfig(revision)`);
  return {name:n,state:v.state,revision:v.serviceConfig?.revision??null,updateTime:v.updateTime};};
 const hosting=async()=>((await api(`https://firebasehosting.googleapis.com/v1beta1/sites/${project}/releases?pageSize=1`)).releases?.[0]?.version?.name??'').split('/').at(-1);
 return {readDoc,listDocs,write,commit,byEmail,inspect,inspectTtl,revision,hosting,close:()=>deleteApp(app)};
}
async function cdn(path){
 const r=await fetch('https://'+project+'.web.app/'+path+'?semanticSmoke='+Date.now(),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 assert.equal(r.status,200,path);return sha(Buffer.from(await r.arrayBuffer()));
}
function node(args){
 return new Promise((ok,no)=>{const p=spawn(process.execPath,args,{cwd:root,stdio:['ignore','pipe','inherit'],windowsHide:true});
  let out='';p.stdout.on('data',d=>out+=d);p.once('error',no);p.once('exit',code=>code===0?ok(out):no(Error('command-exit-'+code)));});
}
async function liveState(c){
 const [hostingVersion,revisions,files]=await Promise.all([c.hosting(),Promise.all(names.map(c.revision)),
  Promise.all(overlayPaths.map(async p=>[p,await cdn(p)]))]);
 return {hostingVersion,revisions,files:Object.fromEntries(files)};
}
async function status(c,manifest){
 const utc=day(Date.now());
 const [gate,budget,users,ttl]=await Promise.all([c.readDoc(control),c.readDoc('semantic_analysis_budget/'+utc),
  Promise.all(manifest.accounts.map(c.inspect)),Promise.all(ttlGroups.map(c.inspectTtl))]);
 const usage=await Promise.all(manifest.accounts.map(async a=>(await c.readDoc('semantic_analysis_usage/'+sha(a.uid).slice(0,40)+'_'+utc))?.value.rooms??0));
 const s={utc,gate,spent:budget?.value.spentMicroUSD??0,reserved:budget?.value.reservedMicroUSD??0,users,ttl,usage};
 info({phase:'read-only-preflight',utcDay:utc,rollout:{enabled:gate?.value.enabled,capMicroUSD:gate?.value.dailyBudgetMicroUSD,
  perAccount:gate?.value.perUserDailyRooms,qaWindowPresent:!!gate?.value.qaSmoke},users,usage,ttl,spentMicroUSD:s.spent,reservedMicroUSD:s.reserved,
  projectedCumulativeMicroUSD:s.spent+s.reserved+manifest.reserveMicroUSD});
 return s;
}
function assertReady(s,manifest){
 assert(s.gate?.value.schemaVersion===1&&s.gate.value.dailyBudgetMicroUSD===5_000_000&&s.gate.value.perUserDailyRooms===10,'production-budget-config-drift');
 assert(s.users.every(u=>u.ready),'accounts-not-active-or-email-not-verified');
 assert(s.ttl.every(t=>t.state==='ACTIVE'),'required-ttl-not-active');
 assert(s.usage.every(n=>Number.isSafeInteger(n)&&n+3<=10),'per-account-room-limit');
 assert(s.reserved===0&&s.spent+manifest.reserveMicroUSD<=5_000_000,'budget-or-running-jobs-block-smoke');
}

async function freeze([stageArg,email1,email2,probeManifest]){
 const stage=resolve(stageArg??'');await mkdir(stage,{recursive:true});
 assert(email1&&email2&&email1!==email2&&probeManifest,'usage: --freeze <stage> <email1> <email2> <probeManifest.json>');
 // The functions in this repo must be byte-identical to those deployed by the approved probe.
 const probe=JSON.parse(await readFile(probeManifest,'utf8'));
 const fn=await functionHashes();
 assert.deepEqual(fn,probe.files.functions,'repo functions differ from the code deployed by the probe');
 // Home sources rebuild to exactly what is live (no Hosting change needed).
 const tmp=await mkdtemp(join(tmpdir(),'vibelink-home-check-'));
 const built=JSON.parse((await node(['tools/semantic-release/build-home-overlay.mjs',tmp])).trim().split('\n').at(-1));
 assert.deepEqual(built.changed,[],'Home sources differ from live');
 const c=await cloud();
 try{
  const accounts=(await Promise.all([email1,email2].map(c.byEmail))).sort((a,b)=>a.uid<b.uid?-1:1);
  const live=await liveState(c),dialogues=plans();
  // Analytics overlay files must be those the probe published (sources unchanged since).
  // The account-sync step changed summary-reader.mjs after the probe; it must equal a fresh build.
  const syncTmp=await mkdtemp(join(tmpdir(),'vibelink-sync-check-'));
  const sync=JSON.parse((await node(['tools/semantic-release/build-sync-overlay.mjs',syncTmp])).trim().split(String.fromCharCode(10)).at(-1));
  assert.deepEqual(sync.files,[],'Analytics account-sync sources differ from live');
  for(const f of probe.files.hosting.filter(f=>f.path.startsWith('analytics/')&&!f.path.endsWith('summary-reader.mjs')))
   assert.equal(live.files[f.path],f.sha256,'live analytics file differs from the probe build: '+f.path);
  assert(live.revisions.every(r=>r.state==='ACTIVE'&&r.revision),'functions not active');
  const reserveMicroUSD=dialogues.reduce((n,d)=>n+d.reserveMicroUSD,0),calls=dialogues.reduce((n,d)=>n+d.calls,0);
  const manifest={schemaVersion:2,kind:'real-accounts-no-deploy',project,appUrl,createdAt:new Date().toISOString(),
   accounts:accounts.map((a,i)=>({...a,role:'P'+(i+1)})),accountChanges:'none (read-only)',
   model:'Qwen/Qwen3-235B-A22B-Instruct-2507',ratesUSDPerMillionTokens:{input:RATES.inputMicroUSDPerToken,output:RATES.outputMicroUSDPerToken},
   maxAttemptsPerRequest:1,retry:false,stopAfterConsecutiveFailures:3,smokeConcurrency:4,
   perCallReceipts:['outcome','httpStatus','finishReason','costMicroUSD'],calls,reserveMicroUSD,reserveUSD:reserveMicroUSD/1e6,
   cumulativeSmokeCapMicroUSD:reserveMicroUSD,deploy:false,live,functions:fn,probeManifestSha256:sha(await readFile(probeManifest)),
   guard:{singleUse:true,maxMinutes:45,onlyManifestFixtures:true,restorePublicAutomatically:false},dialogues,
   runnerSha256:sha(await readFile(fileURLToPath(import.meta.url)))};
  const txt=format(manifest),path=join(stage,'real-smoke-manifest.json');
  await writeFile(path,txt,{flag:'wx'});
  info({phase:'manifest-frozen',path,sha256:sha(txt),calls,reserveMicroUSD,accounts:manifest.accounts.map(a=>a.role+'='+a.email)});
 }finally{await c.close();}
}
async function verified(file,expected){
 const bytes=await readFile(resolve(file??'')),hash=sha(bytes);
 assert(/^[a-f0-9]{64}$/u.test(expected??'')&&hash===expected,'manifest-hash-mismatch');
 const m=JSON.parse(bytes);
 assert(m.schemaVersion===2&&m.kind==='real-accounts-no-deploy'&&m.project===project&&m.retry===false&&m.maxAttemptsPerRequest===1&&m.deploy===false);
 assert(m.accounts.length===2&&m.accounts[0].uid<m.accounts[1].uid);
 assert.deepEqual(m.dialogues,plans(),'request-plan-drift');
 assert.equal(m.runnerSha256,sha(await readFile(fileURLToPath(import.meta.url))),'runner changed');
 assert.deepEqual(await functionHashes(),m.functions,'repo functions changed');
 return {manifest:m,hash,stage:dirname(resolve(file))};
}
async function report(c,{manifest,stage,hash,verifiedInBrowsers}){
 const run='semantic_analysis_smoke_runs/'+hash,rows=[];
 for(const d of manifest.dialogues){
  const summary=(await c.readDoc(run+'/fixtures/'+d.fixtureDigest))?.value??null;
  const calls=summary?(await c.listDocs(run+'/fixtures/'+d.fixtureDigest+'/calls')).sort((a,b)=>a.index-b.index):[];
  rows.push({id:d.id,plannedCalls:d.calls,reserveMicroUSD:d.reserveMicroUSD,summary,calls});
 }
 const sum=k=>rows.reduce((n,f)=>n+(f.summary?.[k]??0),0);
 const out={manifestSha256:hash,verifiedInBrowsers,capMicroUSD:manifest.cumulativeSmokeCapMicroUSD,plannedCalls:manifest.calls,
  ok:sum('ok'),failed:sum('failed'),notSent:sum('notSent'),realCostMicroUSD:sum('costMicroUSD'),chargedToBudgetMicroUSD:sum('chargedToBudgetMicroUSD'),
  stoppedEarly:rows.some(f=>f.summary?.stoppedEarly),fixtures:rows,writtenAt:new Date().toISOString()};
 await writeFile(join(stage,'real-smoke-report.json'),format(out));
 const dest=join(archiveDir,day(Date.now())+'-real-smoke-'+hash.slice(0,8));await mkdir(dest,{recursive:true});
 for(const n of await readdir(stage))if(/^real-smoke-.*\.json$/u.test(n))await copyFile(join(stage,n),join(dest,n));
 info({phase:'smoke-report',archive:dest,plannedCalls:out.plannedCalls,ok:out.ok,failed:out.failed,notSent:out.notSent,
  realCostUSD:out.realCostMicroUSD/1e6,capUSD:out.capMicroUSD/1e6,stoppedEarly:out.stoppedEarly});
}
async function run(c,{manifest,hash,stage}){
 const first=await status(c,manifest);assertReady(first,manifest);
 assert(first.gate.value.enabled===false&&!first.gate.value.qaSmoke,'rollout-not-closed-as-expected');
 const live=await liveState(c);
 assert.deepEqual(live,manifest.live,'live code changed since the manifest');
 assert(Date.parse(first.utc+'T00:00:00Z')+86400000-Date.now()>60*60_000,'not-enough-time-before-utc-rollover');
 const runPath='semantic_analysis_smoke_runs/'+hash;
 assert.equal(await c.readDoc(runPath),null,'manifest-already-used');
 const expiresAtMs=Math.min(Date.now()+45*60_000,Date.parse(first.utc+'T00:00:00Z')+86400000);
 const qaSmoke={schemaVersion:1,runId:hash,day:first.utc,expiresAtMs,uids:manifest.accounts.map(a=>a.uid),
  fixtures:Object.fromEntries(manifest.dialogues.map(d=>[d.fixtureDigest,{planDigest:d.planDigest,calls:d.calls,reserveMicroUSD:d.reserveMicroUSD}]))};
 await c.commit([c.write(runPath,{startedAtMs:Date.now(),state:'open',kind:manifest.kind},{exists:false}),
  c.write(control,{enabled:true,qaSmoke},{updateTime:first.gate.updateTime},['enabled','qaSmoke'])]);
 let verifiedInBrowsers=false;
 const terminal=createInterface({input:process.stdin,output:process.stdout});
 try{
  info({phase:'window-open',appUrl,expiresAtLocal:new Date(expiresAtMs).toLocaleTimeString('ro-RO'),
   P1:manifest.accounts[0].email,P2:manifest.accounts[1].email,
   steps:['Pe fiecare cont: Analiză -> Activează analiza AI.','Trei conversații P1<->P2 cu frazele exacte (A, B, C), în ordinea P1,P2,P1,P2,P1,P2.',
    'După fiecare conversație: închide-o și așteaptă mesajul cu analiza AI pe ambele conturi.',
    'La final reîncarcă Analiza pe ambele conturi. Scrie VERIFICAT P1 P2 numai dacă ai văzut rezultatele la ambele; altfel scrie STOP.']});
  const answer=await terminal.question('Confirmare browser: ',{signal:AbortSignal.timeout(Math.max(1,expiresAtMs-Date.now()))});
  assert.equal(answer.trim(),'VERIFICAT P1 P2','owner-did-not-confirm');
  verifiedInBrowsers=true;
 }finally{
  terminal.close();
  try{
   const current=await c.readDoc(control);
   if(current?.value.qaSmoke?.runId===hash)
    await c.commit([c.write(control,{enabled:false},{updateTime:current.updateTime},['enabled','qaSmoke'])]);
   const after=await c.readDoc(control);
   info({phase:after?.value.enabled===false&&!after.value.qaSmoke?'window-closed':'WINDOW-NOT-CLOSED-check-control-document',
    publicAccess:'closed',reopenPublicAutomatically:false});
  }finally{await report(c,{manifest,stage,hash,verifiedInBrowsers}).catch(e=>info({phase:'smoke-report-failed',error:e.message}));}
 }
}

const [action,...rest]=process.argv.slice(2);
if(action==='--freeze')await freeze(rest);
else{
 assert(['--status','--run'].includes(action),'usage: --freeze <stage> <email1> <email2> <probeManifest> | --status <manifest> <sha256> | --run <manifest> <sha256> APROB');
 const ctx=await verified(rest[0],rest[1]);
 if(action==='--run')assert(rest[2]==='APROB'&&process.stdin.isTTY,'approval-and-attended-terminal-required');
 const c=await cloud();
 try{
  if(action==='--status'){await status(c,ctx.manifest);const live=await liveState(c);info({phase:'live-matches-manifest',ok:JSON.stringify(live)===JSON.stringify(ctx.manifest.live)});}
  else await run(c,ctx);
 }finally{await c.close();}
}
