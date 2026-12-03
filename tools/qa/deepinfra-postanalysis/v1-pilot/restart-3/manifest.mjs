// New owner-operation freeze. Historical manifests are never rewritten.
import assert from 'node:assert/strict';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {reconcileLocal,PRIOR,CAP,NEW_RESERVE} from '../prepare-real.mjs';
import {PROFILE} from '../../../../../functions/postanalysis-direct/profile.mjs';
import {prepareDirect} from '../../../../../functions/postanalysis-direct/plan.mjs';
export {PRIOR,CAP,NEW_RESERVE};
export const ROOT=fileURLToPath(new URL('../../../../../',import.meta.url));
export const OUT=join(ROOT,'output/private-evaluation/2026-11-17-direct-pilot-restart-3');
export const DATA=join(ROOT,'output/private-evaluation/2026-11-16-direct-pilot-datamessage-3');
export const RESTART2=join(ROOT,'output/private-evaluation/2026-11-16-direct-pilot-restart-2');
export const ORIGINAL=join(ROOT,'output/private-evaluation/2026-11-16-direct-pilot-execution-ready-1');
export const ANCESTOR='e1f09df6-d0c3-4f3e-b040-3325c7e66e34';
export const BLOCKED='0a398151-f0e7-4442-85e9-6955a1892370';
export const REVISION='direct-pilot-datamessage-1';
export const RETIREMENT_SHA='a942ef364806fd9c6329d8be7d44592e869817936732c298fb0096b7ede67119';
export const hash=x=>createHash('sha256').update(typeof x==='string'||Buffer.isBuffer(x)?x:JSON.stringify(x)).digest('hex');
async function pinned(dir,name='manifest'){
 const raw=await readFile(join(dir,name+'.json'));
 assert.equal(hash(raw),(await readFile(join(dir,name+'.sha256'),'utf8')).trim(),'manifest-integrity:'+dir);
 return{value:JSON.parse(raw),sha256:hash(raw)};
}
export async function provenance(){
 assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
 const d=await pinned(DATA),r=await pinned(RESTART2),o=await pinned(ORIGINAL);
 assert.equal(d.sha256,'0d010d30e3986a851fd633184a77fff672ab255c411c3034c749d6664dfc32c6');
 assert.equal(r.sha256,RETIREMENT_SHA);assert.equal(d.value.restart2ManifestSha256,r.sha256);
 assert.equal(d.value.originalManifestSha256,o.sha256);
 for(const p of [...d.value.files,...d.value.evidence])assert.equal(hash(await readFile(join(ROOT,p.path))),p.sha256,'datamessage-source-or-evidence-changed:'+p.path);
 for(const p of o.value.deploymentFiles){assert.equal(hash(await readFile(join(ORIGINAL,'deploy',p.path))),p.sha256);if(p.sourcePath)assert.equal(hash(await readFile(join(ROOT,p.sourcePath))),p.sha256,'backend-changed:'+p.sourcePath);}
 assert.deepEqual(await reconcileLocal(),o.value.ledger,'historical-budget-ledger-changed');
 assert.equal(PROFILE.model,o.value.model);assert.deepEqual(PROFILE.settings,o.value.settings);assert.deepEqual(PROFILE.response_format,o.value.response_format);
 const receipts=[];
 for(const n of await readdir(RESTART2))if(/^retire-\d+\.json$/.test(n)){
  const bytes=await readFile(join(RESTART2,n)),x=JSON.parse(bytes);
  if(x.action==='retire'&&x.roomId===ANCESTOR&&x.manifestSha256===RETIREMENT_SHA&&x.noProviderCall===true)receipts.push({path:join(RESTART2,n),sha256:hash(bytes),at:x.at});
 }
 assert.equal(receipts.length,1,'one-known-retirement-receipt-required');
 return{d,r,o,retirement:receipts[0]};
}
export function assertPreflight(c,{at=Date.now(),fresh=true}={}){
 assert(c&&c.project==='vibelink3-888ba'&&c.mutations===0&&c.providerCalls===0,'readonly-preflight-required');
 if(fresh)assert(at-Date.parse(c.at)>=0&&at-Date.parse(c.at)<3600000,'refresh-readonly-preflight');
 assert.equal(c.budget?.capMicroUSD,CAP);assert.equal(c.budget?.reservedMicroUSD,PRIOR);
 assert.equal(c.control?.roomId,ANCESTOR);assert.equal(c.control.enabled,false);
 assert.equal(c.control.retiredByManifestSha256,RETIREMENT_SHA);
 assert.equal(c.ancestorJob?.retiredWithoutDispatch,true);assert.equal(c.ancestorJob?.cancelled,true);
 assert.equal(c.ancestorJob?.state,'cancelled');assert.equal(c.ancestorJob?.dispatched,0);
 assert.equal(c.ancestorJob?.replacementManifestSha256,RETIREMENT_SHA);
 assert.equal(c.ancestorConsents?.revoked,true);assert.deepEqual(c.ancestorConsents.grants,{});
 assert.equal(c.blockedRoom?.status,'ended');assert.equal(c.blockedRoom.messageCount,12);
 assert.equal(c.blockedJob,null,'blocked-room-has-job-stop');assert.equal(c.blockedConsents,null,'blocked-room-has-consent-stop');
 assert.equal(c.callable?.state,'ACTIVE');assert.equal(c.callable.timeoutSeconds,540);assert.equal(c.callable.maxInstances,1);
 assert.equal(c.grants?.length,4);assert(c.grants.every(g=>g.validNow&&g.expiresAtMs>at+510000),'qa-grants-expired-or-insufficient');
 return true;
}
export async function build(){
 const p=await provenance(),bytes=await readFile(join(OUT,'cloud-before.json')),cloud=JSON.parse(bytes);assertPreflight(cloud);
 const scenarioRaw=await readFile(p.o.value.scenario.path);assert.equal(hash(scenarioRaw),p.o.value.scenario.sha256);
 const scenario=JSON.parse(scenarioRaw),source={mode:'fictional-replay',status:'ended',id:'00000000-0000-4000-8000-000000000001',revision:1,language:'unknown',participants:['P1','P2'],messages:scenario.messages.map((m,i)=>({id:hash('sizing-only-'+i),author:m.scenarioSpeaker,parts:[{id:'part_'+i,text:m.text}],confirmed:true,kind:'text',position:i,revision:1,sentAtMs:1800000000000+i*10000}))};
 const plan=prepareDirect(source),guards=plan.requests.map(r=>r.inputGuard);assert.equal(plan.requests.length,12);assert(Math.max(...guards)<=16384);
 const pins=await Promise.all(['manifest.mjs','ops.mjs','test.mjs','Start-Pilot.ps1','verify.mjs'].map(async name=>{const path='tools/qa/deepinfra-postanalysis/v1-pilot/restart-3/'+name;return{path,sha256:hash(await readFile(join(ROOT,path)))};}));
 const at=Date.now(),m={version:'direct-pilot-restart-3',at:new Date(at).toISOString(),preparedUntilMs:at+86400000,project:cloud.project,
  dataMessageManifestSha256:p.d.sha256,retirementManifestSha256:RETIREMENT_SHA,retirementReceipt:p.retirement,
  originalManifestSha256:p.o.sha256,ancestorRoomId:ANCESTOR,blockedRoomId:BLOCKED,transportRevision:REVISION,
  model:PROFILE.model,endpoint:PROFILE.endpoint,profile:PROFILE.version,settings:PROFILE.settings,response_format:PROFILE.response_format,
  configuration:p.o.value.configuration,cloud:{path:join(OUT,'cloud-before.json'),sha256:hash(bytes)},callable:cloud.callable,retiredControl:cloud.control,pins,
  requestSizing:{requests:12,plannedSemanticSections:72,inputGuardMin:Math.min(...guards),inputGuardMax:Math.max(...guards),maxInputGuard:16384,maxOutputTokens:2304,method:'Sizing only: original 12 fictional messages with 36-char room and 64-char message IDs. Actual bodies depend on immutable new snapshot. They are not replaced by fixture bodies.',actualBodies:'Unchanged backend derives and verifies each actual prefix and hash before dispatch.'},
  budget:{priorConservativeMicroUSD:PRIOR,remainingHeadroomMicroUSD:NEW_RESERVE,runCapMicroUSD:NEW_RESERVE,cumulativeCapMicroUSD:CAP,increaseMicroUSD:0,inputUSDPerMillion:.10,outputUSDPerMillion:.32,reserveFactor:1.25,maxRequestReserveMicroUSD:2970,maxRequests:12,priceSource:'https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo',priceVerifiedDate:'2026-11-17',unknownHistoricalReservationsReleased:false},
  scenario:p.o.value.scenario,controls:{newRoomCreatedNotBeforeMs:at,newRoom:'One new ended E2EE room, exactly both QA UIDs and 12 encrypted text messages, no job/consent. Never reuse either blocked room.',activation:'Owner APROB in terminal after both independent UI digests are supplied and match. Changes exactly policy and empty new consent document. Ancestor tombstone retained under restart-2 provenance.',approvalLifetimeMs:3600000,consent:'Two fresh manual Auth/App Check consents for the same snapshot/profile; helpers cannot consent on behalf of a participant.',manualStart:true,providerRequestsMaximum:12,concurrency:1,retry:0,fallback:false,automaticNextTrial:false,cleanup:'Separate APROB. Remove relay/consent metadata, retain budget and safe tombstone; local deletion independently in both browsers.'},
  authorization:{cloudMutations:0,paidCalls:0,newRoomApproved:false},
  remaining:['Real browser bilateral digest, Auth/App Check and capture still need verification.','510 s job only dispatches when its full 390 s request and 10 s finalization fit; 12 responses are not guaranteed.','All six semantic indicators remain neutral; no global score.','Known semantic limitations and prior evaluations remain unchanged.']};
 const raw=JSON.stringify(m,null,2)+'\n';await mkdir(OUT,{recursive:true});await writeFile(join(OUT,'manifest.json'),raw,{flag:'wx'});await writeFile(join(OUT,'manifest.sha256'),hash(raw)+'\n',{flag:'wx'});
 return{version:m.version,manifestSha256:hash(raw),paidCalls:0,cloudMutations:0,runCapMicroUSD:NEW_RESERVE,cumulativeCapMicroUSD:CAP,increaseMicroUSD:0};
}
export async function verify({allowExpired=false}={}){
 const p=await provenance(),m=await pinned(OUT);assert.equal(m.value.dataMessageManifestSha256,p.d.sha256);assert.equal(m.value.originalManifestSha256,p.o.sha256);
 assert.equal(hash(await readFile(m.value.cloud.path)),m.value.cloud.sha256);
 assert.equal(hash(await readFile(m.value.retirementReceipt.path)),m.value.retirementReceipt.sha256);
 assertPreflight(JSON.parse(await readFile(m.value.cloud.path)),{fresh:false,at:Date.parse(m.value.at)});
 if(!allowExpired)assert(Date.now()<m.value.preparedUntilMs,'restart-3-manifest-expired');
 for(const pin of m.value.pins)assert.equal(hash(await readFile(join(ROOT,pin.path))),pin.sha256,'restart-3-source-changed:'+pin.path);
 assert.deepEqual(m.value.settings,PROFILE.settings);assert.deepEqual(m.value.response_format,PROFILE.response_format);
 assert.equal(m.value.budget.cumulativeCapMicroUSD,CAP);assert.equal(m.value.budget.runCapMicroUSD,NEW_RESERVE);assert.equal(m.value.budget.increaseMicroUSD,0);
 return{manifest:m.value,manifestSha256:m.sha256};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(process.argv.includes('--build')?await build():{verified:true,...await verify()}));}catch(e){console.error(e.message);process.exitCode=1;}
}
