// Immutable local preparation. No network, credentials, deploy or inference action.
import assert from 'node:assert/strict';import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';import {spawnSync} from 'node:child_process';
import {PROFILE} from '../../../../../functions/postanalysis-direct/profile.mjs';
import {reconcileLocal} from '../prepare-real.mjs';import {TIMING} from '../timing-20m-1/limits.mjs';
export const ROOT=fileURLToPath(new URL('../../../../../',import.meta.url));
export const OUT=join(ROOT,'output/private-evaluation/2026-11-17-direct-pilot-checkpoint-1');
export const PREVIOUS=join(ROOT,'output/private-evaluation/2026-11-17-direct-pilot-restart-3');
export const TIMING_OUT=join(ROOT,'output/private-evaluation/2026-11-17-direct-pilot-timing-20m-1');
export const ORIGINAL=join(ROOT,'output/private-evaluation/2026-11-16-direct-pilot-execution-ready-1');
export const DATA=join(ROOT,'output/private-evaluation/2026-11-16-direct-pilot-datamessage-3');
export const PRIOR_ROOM='e5650b5d-be30-446d-bf7d-cdac1373239f';
export const RUN_CAP=35640;
export const hash=b=>createHash('sha256').update(typeof b==='string'||Buffer.isBuffer(b)?b:JSON.stringify(b)).digest('hex');
const changes=new Map([['frontend/crypto/postanalysis-direct-app-store.mjs','app-store.mjs'],['frontend/analysis/direct-base/pilot/client.mjs','client.mjs'],['frontend/analysis/direct-base/pilot/runtime.mjs','runtime.mjs'],['frontend/home/chat-v2.script.js','chat-v2.script.js'],['frontend/crypto/local-conversation-store.mjs','local-store.mjs']]);
export async function pinned(dir){const bytes=await readFile(join(dir,'manifest.json'));assert.equal(hash(bytes),(await readFile(join(dir,'manifest.sha256'),'utf8')).trim());return{value:JSON.parse(bytes),sha256:hash(bytes)};}
export async function history(){
 assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
 const original=await pinned(ORIGINAL),data=await pinned(DATA),previous=await pinned(PREVIOUS),timing=await pinned(TIMING_OUT);
 assert.equal(timing.sha256,'01b8330ac0ba0fb05cc46d738f5a708d90bef66519286a2c176d32aab2f8c864');assert.equal(previous.sha256,timing.value.priorManifestSha256);assert.equal(data.sha256,timing.value.dataMessageManifestSha256);assert.equal(original.sha256,timing.value.originalManifestSha256);
 for(const p of timing.value.files)assert.equal(hash(await readFile(changes.has(p.path)?join(OUT,'before',changes.get(p.path)):join(ROOT,p.path))),p.sha256,'timing-source-provenance:'+p.path);
 for(const p of timing.value.evidence)assert.equal(hash(await readFile(p.path)),p.sha256,'timing-evidence-changed');
 for(const p of data.value.files){const path=p.path==='frontend/analysis/direct-base/pilot/runtime.mjs'?join(TIMING_OUT,'before/runtime.mjs'):changes.has(p.path)?join(OUT,'before',changes.get(p.path)):join(ROOT,p.path);assert.equal(hash(await readFile(path)),p.sha256,'datamessage-provenance:'+p.path);}
 for(const p of data.value.evidence)assert.equal(hash(await readFile(join(ROOT,p.path))),p.sha256);
 for(const p of original.value.configurationPins)assert.equal(hash(await readFile(join(ROOT,p.path))),p.sha256,'semantic-profile-or-parser-changed');
 for(const p of timing.value.deploymentFiles)assert.equal(hash(await readFile(join(TIMING_OUT,'deploy',p.path))),p.sha256,'staged-timing-deployment-changed');
 assert.deepEqual(await reconcileLocal(),original.value.ledger);assert.deepEqual(PROFILE.settings,original.value.settings);assert.deepEqual(PROFILE.response_format,original.value.response_format);
 return{original,data,previous,timing};
}
export function assertCloud(c,{at=Date.now(),fresh=true}={}){
 assert.equal(c.project,'vibelink3-888ba');if(fresh)assert(at-Date.parse(c.at)>=0&&at-Date.parse(c.at)<3600000,'readonly-preflight-stale');
 assert.equal(c.control?.roomId,PRIOR_ROOM);assert.equal(c.control.replacementManifestSha256,'6adeed49f82ce0c9c5c7b8647f5bcecb6473637686204863f19a2a11c78a4ee9');
 assert.equal(c.job?.state,'partial');assert.equal(c.job.dispatched,5);assert.equal(c.job.costUnknown,false);assert.equal(c.job.knownCostMicroUSD,1521);
 assert.equal(c.job.requestProgress?.length,12);assert.equal(c.job.requestProgress.filter(r=>r.state==='complete').length,5);assert.equal(c.job.requestProgress.filter(r=>r.state==='not-sent'&&r.costStatus==='not-incurred').length,7);
 assert.equal(c.budget?.reservedMicroUSD,3360930);assert.equal(c.budget.capMicroUSD,3368401);
 assert.equal(c.callable?.state,'ACTIVE');assert.equal(c.callable.timeoutSeconds,540);assert.equal(c.callable.maxInstances,1);
 assert.equal(c.grants?.length,4);assert(c.grants.every(g=>g.valid&&g.expiresAtMs>at+TIMING.jobMs),'qa-grants-not-valid-for-new-job');
 assert.equal(c.mutations,0);assert.equal(c.providerCalls,0);return true;
}
export async function build(){
 const h=await history(),cloudBytes=await readFile(join(OUT,'cloud-before.json')),cloud=JSON.parse(cloudBytes);assertCloud(cloud);
 const tests=['tools/qa/deepinfra-postanalysis/v1-main/test.mjs','tools/qa/deepinfra-postanalysis/v1-browser/test.mjs','tools/qa/deepinfra-postanalysis/v1-local/test.mjs','tools/qa/deepinfra-postanalysis/test-runtime-contract.mjs','functions/test/deepinfra_postanalysis.test.mjs','tools/qa/deepinfra-postanalysis/test.mjs','tools/qa/deepinfra-postanalysis/test-full-eight-parser-v3.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/test-consent-recovery.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/restart-2/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/datamessage-3/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/restart-3/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/timing-20m-1/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/checkpoint-1/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/checkpoint-1/ops.test.mjs'];
 const run=spawnSync(process.execPath,['--test',...tests],{encoding:'utf8',windowsHide:true}),log=join(OUT,'offline-tests-'+Date.now()+'.tap');await writeFile(log,run.stdout+run.stderr,{flag:'wx'});assert.equal(run.status,0,'offline-checks-failed');
 const extra=['frontend/crypto/direct-pilot-checkpoint.mjs','frontend/analysis/direct-base/pilot/checkpoint-copy.ro.mjs','frontend/analysis/direct-base/pilot/checkpoint-copy.en.mjs',...['prepare.mjs','ops.mjs','ops.test.mjs','Start-Pilot.ps1','test.mjs','browser.mjs','browser.html'].map(f=>'tools/qa/deepinfra-postanalysis/v1-pilot/checkpoint-1/'+f)];
 const paths=[...new Set([...h.data.value.files.map(p=>p.path),...h.timing.value.files.map(p=>p.path),...h.original.value.deploymentFiles.map(p=>p.sourcePath).filter(Boolean),...extra])];
 const files=await Promise.all(paths.sort().map(async path=>({path,sha256:hash(await readFile(join(ROOT,path)))})));
 const deploy=[];for(const p of h.timing.value.deploymentFiles){const bytes=await readFile(join(TIMING_OUT,'deploy',p.path)),dest=join(OUT,'deploy',p.path);await mkdir(dirname(dest),{recursive:true});try{assert.equal(hash(await readFile(dest)),p.sha256,'existing-stage-changed-no-overwrite');}catch(e){if(e.code!=='ENOENT')throw e;await writeFile(dest,bytes,{flag:'wx'});}deploy.push({...p});}
 const proofs=['browser-proof.json'];let finalProof;try{finalProof=JSON.parse(await readFile(join(OUT,'browser-proof-final.json')));proofs.push('browser-proof-final.json');}catch(e){if(e.code!=='ENOENT')throw e;}
 assert(finalProof?.phase2?.passed===true,'final-browser-proof-required');
 const evidence=await Promise.all([log,join(OUT,'cloud-before.json'),...proofs.map(n=>join(OUT,n))].map(async path=>({path,sha256:hash(await readFile(path))})));
 const cap=cloud.budget.reservedMicroUSD+RUN_CAP;
 const at=Date.now(),m={version:'direct-pilot-checkpoint-1',at:new Date(at).toISOString(),preparedUntilMs:at+86400000,project:cloud.project,targetFunction:'postanalyseDirectQaPilot',region:'us-central1',timingManifestSha256:h.timing.sha256,previousManifestSha256:h.previous.sha256,previousRoomId:PRIOR_ROOM,model:PROFILE.model,endpoint:PROFILE.endpoint,profile:PROFILE.version,settings:PROFILE.settings,response_format:PROFILE.response_format,files,deploy,evidence,cloudBefore:{path:join(OUT,'cloud-before.json'),sha256:hash(cloudBytes)},priorCallable:cloud.callable,
  timing:TIMING,checkpoint:{version:'direct-pilot-checkpoint-1',ttlMs:3600000,maxActivePerAccount:1,location:'Existing account-scoped IndexedDB meta store, AES-GCM-256 non-extractable content key.',retention:'Fixed capture expiry, no refresh renewal. Logical expiry checked at access; active 30s timer and next storage open purge ciphertext. Closed browser cannot physically purge on schedule.',scoresEnabled:false,scope:'Loopback direct QA selector and exactly two QA UIDs only. Not a product retention policy.'},
  budget:{heldMicroUSD:cloud.budget.reservedMicroUSD,currentCapMicroUSD:cloud.budget.capMicroUSD,availableHeadroomMicroUSD:cloud.budget.capMicroUSD-cloud.budget.reservedMicroUSD,newMaxReserveMicroUSD:RUN_CAP,proposedCapMicroUSD:cap,additionalCapMicroUSD:cap-cloud.budget.capMicroUSD,maxRequests:12,maxRequestReserveMicroUSD:2970,maxInputGuard:16384,maxOutputTokens:2304,inputUSDPerMillion:.10,outputUSDPerMillion:.32,reserveFactor:1.25,unknownHistoricalReservationsReleased:false,priceSource:'https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo',verifiedDate:'2026-11-17'},
  previousTrial:{complete:5,neverSent:7,oldJobUnchanged:true,encryptedArchive:'cloud-before.json contains the existing encrypted relay, not plaintext replies; private keys remain in their browsers.',notAContinuation:true},
  protocol:{newRoomCreatedNotBeforeMs:at,maxMessages:12,maxContributions:12,concurrency:1,retry:0,fallback:false,manualStart:true,freshBilateralConsent:true,matchingIndependentDigests:true,oldRoomCannotBeReused:true,noAutomaticNextTrial:true,actualBodies:'Derived only from new immutable snapshot and original IDs; unchanged backend verifies all prefix/request hashes before dispatch.'},
  scenario:h.original.value.scenario,checks:{offlineTests:Number(run.stdout.match(/# tests (\d+)/)?.[1]),failed:0,browserReloadVerified:true,browserIsolatedDatabase:true,realCloudNewTimingTested:false,semanticAcceptance:false},authorization:{deploys:0,cloudMutations:0,paidCalls:0,newCapApproved:false,newRoomApproved:false},
  remaining:['One targeted deploy and one new room-specific budget/activation require explicit owner APROB.','This is a new 12-contribution fictional integration trial, not a continuation of the seven old requests.','The old snapshot cannot be recovered retroactively by installing this checkpoint.','No code for automatic partial-job continuation or provider retry has been added.','All original semantic limitations remain; no global or semantic numerical scores.']};
 const raw=JSON.stringify(m,null,2)+'\n';await writeFile(join(OUT,'manifest.json'),raw,{flag:'wx'});await writeFile(join(OUT,'manifest.sha256'),hash(raw)+'\n',{flag:'wx'});return{manifestSha256:hash(raw),tests:m.checks.offlineTests,budget:m.budget,paidCalls:0,deploys:0};
}
export async function verify({allowExpired=false}={}){
 await history();const m=await pinned(OUT);for(const p of m.value.files)assert.equal(hash(await readFile(join(ROOT,p.path))),p.sha256,'checkpoint-source-changed:'+p.path);for(const p of m.value.evidence)assert.equal(hash(await readFile(p.path)),p.sha256);for(const p of m.value.deploy)assert.equal(hash(await readFile(join(OUT,'deploy',p.path))),p.sha256);
 if(!allowExpired)assert(Date.now()<m.value.preparedUntilMs,'checkpoint-manifest-expired');return{manifest:m.value,manifestSha256:m.sha256};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{console.log(JSON.stringify(process.argv.includes('--prepare')?await build():await verify()));}catch(e){console.error(e.message);process.exitCode=1;}}
