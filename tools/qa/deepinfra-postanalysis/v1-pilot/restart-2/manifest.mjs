// A new technical manifest, never an overwrite or an automatic paid start.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {reconcileLocal,PRIOR,CAP,NEW_RESERVE} from '../prepare-real.mjs';
import {prepareDirect} from '../../../../../functions/postanalysis-direct/plan.mjs';
export {PRIOR,CAP,NEW_RESERVE};
export const ROOT=fileURLToPath(new URL('../../../../../',import.meta.url));
export const OLD=join(ROOT,'output/private-evaluation/2026-11-16-direct-pilot-execution-ready-1');
export const PATCH=join(ROOT,'output/private-evaluation/2026-11-16-direct-pilot-consent-recovery-1');
export const OUT=join(ROOT,'output/private-evaluation/2026-11-16-direct-pilot-restart-2');
export const OLD_ROOM='e1f09df6-d0c3-4f3e-b040-3325c7e66e34';
export const hash=x=>createHash('sha256').update(typeof x==='string'?x:Buffer.isBuffer(x)?x:JSON.stringify(x)).digest('hex');
const json=async p=>JSON.parse(await readFile(p));
export async function verifyOriginals(){
 assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
 const raw=await readFile(join(OLD,'manifest.json')),m=JSON.parse(raw);
 assert.equal(hash(raw),(await readFile(join(OLD,'manifest.sha256'),'utf8')).trim());
 const pRaw=await readFile(join(PATCH,'addendum.json')),p=JSON.parse(pRaw);
 assert.equal(hash(pRaw),(await readFile(join(PATCH,'addendum.sha256'),'utf8')).trim());assert.equal(p.originalManifestSha256,hash(raw));
 const replaced=new Map([['frontend/analysis/direct-base/pilot/client.mjs','client.mjs'],['frontend/analysis/direct-base/pilot/runtime.mjs','runtime.mjs']]);
 for(const pin of [...m.configurationPins,...m.operationPins,...m.clientPins])assert.equal(hash(await readFile(replaced.has(pin.path)?join(PATCH,'before',replaced.get(pin.path)):join(ROOT,pin.path))),pin.sha256,'historical-pin-changed:'+pin.path);
 for(const pin of m.deploymentFiles){assert.equal(hash(await readFile(join(OLD,'deploy',pin.path))),pin.sha256);if(pin.sourcePath)assert.equal(hash(await readFile(join(ROOT,pin.sourcePath))),pin.sha256);}
 for(const pin of p.files)assert.equal(hash(await readFile(join(ROOT,pin.path))),pin.sha256,'patch-pin-changed:'+pin.path);
 assert.equal(hash(await readFile(p.beforeTimestampBridge.path)),p.beforeTimestampBridge.sha256);
 const activation=await json(join(OLD,'activation-approved.json'));assert.equal(activation.roomId,OLD_ROOM);assert.equal(activation.manifestSha256,hash(raw));
 assert.equal(hash(await readFile(m.scenario.path)),m.scenario.sha256,'fictional-scenario-changed');
 assert.deepEqual(await reconcileLocal(),m.ledger,'historical-ledger-changed');
 return{m,p,activation,originalSha:hash(raw),patchSha:hash(pRaw)};
}
async function currentPins(){
 const roots=['frontend/analysis/direct-base','frontend/crypto'];const paths=new Set();
 async function walk(dir){for(const d of await readdir(join(ROOT,dir),{withFileTypes:true})){const p=dir+'/'+d.name;if(d.isDirectory())await walk(p);else if(/\.(mjs|js)$/.test(d.name))paths.add(p);}}
 for(const dir of roots)await walk(dir);
 for(const p of ['frontend/home/chat-v2.script.js','frontend/analytics/analytics.script.js','frontend/vendor/open-e2ee-10.1.0/conversation-e2ee.mjs'])paths.add(p);
 for(const f of ['manifest.mjs','ops.mjs','test.mjs','Start-Pilot.ps1','verify.mjs'])paths.add('tools/qa/deepinfra-postanalysis/v1-pilot/restart-2/'+f);
 return Promise.all([...paths].sort().map(async path=>({path,sha256:hash(await readFile(join(ROOT,path)))})));
}
export async function build(){
 const old=await verifyOriginals(),cloudRaw=await readFile(join(OUT,'cloud-before.json')),cloud=JSON.parse(cloudRaw);
 assert(Date.now()-Date.parse(cloud.at)<3600000,'refresh-readonly-preflight-before-preparation');
 assert.equal(cloud.oldRoom.status,'ended');assert.equal(cloud.oldRoom.messageCount,12);assert.equal(cloud.oldJob.exists,false);
 assert.deepEqual(cloud.control,old.activation.control);assert.equal(cloud.budget.capMicroUSD,CAP);assert.equal(cloud.budget.reservedMicroUSD,PRIOR);
 assert.equal(cloud.callable.state,'ACTIVE');assert.equal(cloud.callable.timeoutSeconds,540);assert.equal(cloud.callable.maxInstances,1);
 assert(cloud.grants.every(g=>g.validNow),'qa-grants-not-current');
 const scenario=await json(old.m.scenario.path),source={mode:'fictional-replay',status:'ended',id:'00000000-0000-4000-8000-000000000001',revision:1,language:'unknown',participants:['P1','P2'],messages:scenario.messages.map((m,i)=>({id:hash('sizing-only-message-'+i),author:m.scenarioSpeaker,parts:[{id:'part_'+i,text:m.text}],confirmed:true,kind:'text',position:i,revision:1,sentAtMs:1800000000000+i*10000}))};
 const sizing=prepareDirect(source),guards=sizing.requests.map(q=>q.inputGuard);assert.equal(sizing.requests.length,12);assert(Math.max(...guards)<=16384,'realistic-id-sizing-exceeds-frozen-input-guard');
 const m={version:'direct-pilot-restart-2',createdAt:new Date().toISOString(),preparedUntilMs:Date.now()+86400000,
  originalManifestSha256:old.originalSha,patchAddendumSha256:old.patchSha,oldRoomId:OLD_ROOM,oldControl:old.activation.control,
  model:old.m.model,endpoint:old.m.endpoint,profile:old.m.profile,settings:old.m.settings,response_format:old.m.response_format,
  configuration:old.m.configuration,currentPins:await currentPins(),configurationPins:old.m.configurationPins,
  requestSizing:{method:'Existing 12-message fiction with 36-character room ID and 64-character message IDs, matching relay ID lengths. Sizing only, NOT the real request bodies or a substitute for the captured snapshot.',requests:12,plannedSections:72,inputGuardMin:Math.min(...guards),inputGuardMax:Math.max(...guards),maxOutputTokens:2304,actualBodyHashes:'Generated from the new immutable captured input and verified by the unchanged backend before each dispatch.'},
  cloudPreflight:{path:join(OUT,'cloud-before.json'),sha256:hash(cloudRaw)},callable:cloud.callable,
  budget:{priorConservativeMicroUSD:PRIOR,availableUnconsumedHeadroomMicroUSD:NEW_RESERVE,newCapIncreaseMicroUSD:0,cumulativeCapMicroUSD:CAP,runCapMicroUSD:NEW_RESERVE,inputUSDPerMillion:.10,outputUSDPerMillion:.32,reserveFactor:1.25,maxInputGuard:16384,maxOutputTokens:2304,maxRequests:12,maxRequestReserveMicroUSD:2970,reservedOnlyByBackendJob:true,unknownHistoricalCostsReleased:false,priceSource:'https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo',priceRecheckedDate:'2026-11-16'},
  controls:{retirement:'Owner approval; atomic transaction only if old job is absent. Cancel tombstone, empty old grants, disable old control; retain budget unchanged.',activation:'Separate owner approval, exactly one new ended E2EE QA room created after retirement; no prior job/grants. Same budget. No API key changes or deploy.',consent:'Fresh authenticated, App Check-protected consent on both accounts for identical independently captured digest.',start:'One manual UI start only after readiness says both digests match. No helper can dispatch DeepInfra.',retry:0,fallback:false,automaticNextTrial:false},
  authorization:{cloudMutationsExecuted:false,paidRequestsExecuted:0,newRoomApproved:false},
  knownLimits:old.m.limits,scenario:old.m.scenario,remaining:'Browser control unavailable. Source fix and operations verified offline, not a completed cloud trial or semantic acceptance.'};
 const raw=JSON.stringify(m,null,2)+'\n';await mkdir(OUT,{recursive:true});await writeFile(join(OUT,'manifest.json'),raw,{flag:'wx'});await writeFile(join(OUT,'manifest.sha256'),hash(raw)+'\n',{flag:'wx'});
 return{version:m.version,manifestSha256:hash(raw),newCapIncreaseMicroUSD:0,runCapMicroUSD:NEW_RESERVE,cumulativeCapMicroUSD:CAP,paidCalls:0};
}
export async function verify({allowExpired=false}={}){
 const old=await verifyOriginals(),raw=await readFile(join(OUT,'manifest.json')),m=JSON.parse(raw),sha=hash(raw);
 assert.equal(sha,(await readFile(join(OUT,'manifest.sha256'),'utf8')).trim());
 assert.equal(m.originalManifestSha256,old.originalSha);assert.equal(m.patchAddendumSha256,old.patchSha);
 assert.equal(hash(await readFile(m.cloudPreflight.path)),m.cloudPreflight.sha256);
 if(!allowExpired)assert(Date.now()<m.preparedUntilMs,'restart-preparation-expired');
 for(const p of m.currentPins)assert.equal(hash(await readFile(join(ROOT,p.path))),p.sha256,'restart-source-changed:'+p.path);
 assert.equal(m.budget.cumulativeCapMicroUSD,CAP);assert.equal(m.budget.runCapMicroUSD,NEW_RESERVE);assert.equal(m.budget.newCapIncreaseMicroUSD,0);
 assert.deepEqual(m.settings,old.m.settings);assert.deepEqual(m.response_format,old.m.response_format);assert.equal(m.profile,old.m.profile);
 return{manifest:m,manifestSha256:sha};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(process.argv.includes('--build')?await build():{verified:true,...await verify()}));}catch(e){console.error(e.message);process.exitCode=1;}
}
