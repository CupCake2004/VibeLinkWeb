// Offline preparation only. No Firebase credentials, deploy, consent or inference action.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile,access} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';import {spawnSync} from 'node:child_process';
import {reconcileLocal} from '../prepare-real.mjs';
import {PROFILE} from '../../../../../functions/postanalysis-direct/profile.mjs';
import {TIMING,continuationInventory} from './limits.mjs';
const ROOT=fileURLToPath(new URL('../../../../../',import.meta.url));
const OUT=join(ROOT,'output/private-evaluation/2026-11-17-direct-pilot-timing-20m-1');
const ORIGINAL=join(ROOT,'output/private-evaluation/2026-11-16-direct-pilot-execution-ready-1');
const DATA=join(ROOT,'output/private-evaluation/2026-11-16-direct-pilot-datamessage-3');
const RESTART=join(ROOT,'output/private-evaluation/2026-11-17-direct-pilot-restart-3');
const STATUS=join(RESTART,'status-1794943270806.json');
const changed=new Map([['functions/postanalysis-direct/pilot.functions.js','pilot.functions.js'],['functions/postanalysis-direct/pilot-policy.mjs','pilot-policy.mjs'],['frontend/analysis/direct-base/pilot/runtime.mjs','runtime.mjs']]);
const hash=b=>createHash('sha256').update(b).digest('hex');
async function pinned(dir){const raw=await readFile(join(dir,'manifest.json'));assert.equal(hash(raw),(await readFile(join(dir,'manifest.sha256'),'utf8')).trim());return{value:JSON.parse(raw),sha256:hash(raw)};}
const normalized=b=>b.toString().replaceAll('\r\n','\n');
async function provenance(){
 assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
 const old=await pinned(ORIGINAL),data=await pinned(DATA),restart=await pinned(RESTART);
 assert.equal(restart.sha256,'6adeed49f82ce0c9c5c7b8647f5bcecb6473637686204863f19a2a11c78a4ee9');
 assert.equal(data.sha256,restart.value.dataMessageManifestSha256);
 assert.equal(old.sha256,restart.value.originalManifestSha256);
 const before=path=>changed.has(path)?join(OUT,'before',changed.get(path)):join(ROOT,path);
 for(const p of [...data.value.files,...data.value.evidence,...restart.value.pins])assert.equal(hash(await readFile(before(p.path))),p.sha256,'historical-source-or-evidence-changed:'+p.path);
 for(const p of old.value.configurationPins)assert.equal(hash(await readFile(join(ROOT,p.path))),p.sha256,'semantic-configuration-changed:'+p.path);
 for(const p of old.value.deploymentFiles){assert.equal(hash(await readFile(join(ORIGINAL,'deploy',p.path))),p.sha256);if(p.sourcePath)assert.equal(hash(await readFile(before(p.sourcePath))),p.sha256,'historical-backend-changed:'+p.sourcePath);}
 assert.deepEqual(await reconcileLocal(),old.value.ledger);
 for(const [path,file]of changed){const oldText=normalized(await readFile(join(OUT,'before',file))),newText=normalized(await readFile(join(ROOT,path)));let expected;
  if(file==='pilot.functions.js')expected=oldText.replace('timeoutSeconds:540,','timeoutSeconds:1230,');
  else if(file==='runtime.mjs')expected=oldText.replace('timeout:550000','timeout:1240000');
  else expected=oldText.replace(' // Callable platform ceiling, not an adopted operational/product timeout.\n',' // Local QA ceiling: 20-minute job inside a 1,230 s callable and 1,240 s client.\n // This is NOT Firebase\'s maximum and is not permission to extend grants/consent.\n').replace('c?.totalTimeoutMs>520000','c?.totalTimeoutMs>1200000');
  assert.notEqual(expected,oldText,'expected-old-value-missing:'+path);assert.equal(newText,expected,'change-outside-three-timeout-edits:'+path);
 }
 return{old,data,restart};
}
async function verify(){
 await provenance();const m=await pinned(OUT);
 for(const p of m.value.files)assert.equal(hash(await readFile(join(ROOT,p.path))),p.sha256,'prepared-source-changed:'+p.path);
 for(const p of m.value.evidence)assert.equal(hash(await readFile(p.path)),p.sha256,'evidence-changed');
 for(const p of m.value.deploymentFiles)assert.equal(hash(await readFile(join(OUT,'deploy',p.path))),p.sha256,'staged-file-changed');
 return{verified:true,manifestSha256:m.sha256,offlineOnly:true,paidCalls:0,deploys:0,continuationExecutable:false};
}
async function prepare(){
 try{await access(join(OUT,'manifest.json'));throw Error('manifest-exists-no-overwrite');}catch(e){if(e.code!=='ENOENT')throw e;}
 const p=await provenance();
 const tests=['tools/qa/deepinfra-postanalysis/v1-main/test.mjs','tools/qa/deepinfra-postanalysis/v1-browser/test.mjs','tools/qa/deepinfra-postanalysis/v1-local/test.mjs','tools/qa/deepinfra-postanalysis/test-runtime-contract.mjs','functions/test/deepinfra_postanalysis.test.mjs','tools/qa/deepinfra-postanalysis/test.mjs','tools/qa/deepinfra-postanalysis/test-full-eight-parser-v3.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/test-consent-recovery.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/restart-2/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/datamessage-3/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/restart-3/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/timing-20m-1/test.mjs'];
 const run=spawnSync(process.execPath,['--test',...tests],{cwd:ROOT,encoding:'utf8',windowsHide:true});
 await mkdir(OUT,{recursive:true});const log=join(OUT,'offline-tests-'+Date.now()+'.tap');await writeFile(log,run.stdout+run.stderr,{flag:'wx'});
 assert.equal(run.status,0,'offline-tests-failed');assert.match(run.stdout,/# tests 259\b/);assert.match(run.stdout,/# fail 0\b/);
 const statusBytes=await readFile(STATUS),status=JSON.parse(statusBytes),inventory=continuationInventory(status);
 assert.equal(status.roomId,'e5650b5d-be30-446d-bf7d-cdac1373239f');assert.equal(status.manifestSha256,p.restart.sha256);
 const stagePins=[];
 for(const pin of p.old.value.deploymentFiles){
  const bytes=pin.sourcePath&&changed.has(pin.sourcePath)?await readFile(join(ROOT,pin.sourcePath)):await readFile(join(ORIGINAL,'deploy',pin.path));
  const dest=join(OUT,'deploy',pin.path);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,bytes,{flag:'wx'});
  stagePins.push({path:pin.path,sha256:hash(bytes),bytes:bytes.length,differsFromOriginal:hash(bytes)!==pin.sha256});
 }
 assert.deepEqual(stagePins.filter(p=>p.differsFromOriginal).map(p=>p.path).sort(),['functions/postanalysis-direct/pilot-policy.mjs','functions/postanalysis-direct/pilot.functions.js']);
 const filePaths=[...changed.keys(),...['limits.mjs','test.mjs','prepare.mjs'].map(n=>'tools/qa/deepinfra-postanalysis/v1-pilot/timing-20m-1/'+n)];
 const files=await Promise.all(filePaths.map(async path=>({path,sha256:hash(await readFile(join(ROOT,path)))})));
 const evidence=await Promise.all([log,STATUS].map(async path=>({path,sha256:hash(await readFile(path))})));
 const m={version:TIMING.version,at:new Date().toISOString(),scope:'Offline timing correction and deploy package only. NOT a seven-call execution manifest.',priorManifestSha256:p.restart.sha256,dataMessageManifestSha256:p.data.sha256,originalManifestSha256:p.old.sha256,
  model:PROFILE.model,profile:PROFILE.version,settings:PROFILE.settings,response_format:PROFILE.response_format,semanticConfigurationChanged:false,
  previousTiming:{jobMs:510000,providerMs:390000,callableSeconds:540,clientMs:550000},preparedTiming:TIMING,
  requiredPolicyDelta:{totalTimeoutMs:1200000},cloudPolicyDeltaApplied:false,
  authorization:{paidCalls:0,deploys:0,cloudMutations:0,additionalBudgetApproved:false,automaticContinuation:false},
  checks:{offlineTests:259,passed:259,newTimingTests:20,simulatedClock:true,realEncryption:true,cloudNewTimingTested:false,browserNewTimingTested:false},
  files,evidence,deploymentFiles:stagePins,targetFunction:'postanalyseDirectQaPilot',targetedDeployOnly:true,
  existingJob:{roomId:status.roomId,state:status.state,received:5,neverSent:7,knownProviderEstimatedCostMicroUSD:status.knownCostMicroUSD,invoiceCostVerified:false,untouched:true},
  continuationDraft:{...inventory,originalSnapshotDigest:'3315aba5f491e2165f1be032628cc310454004ec00b637b5855100e5e572b495',existingControlLifetimeNotRenewed:true},
  blockers:['Exact original immutable source is not exported or recovered by the current client. A non-initiator tab may still hold its pending snapshot, but this has not been exported or proved usable for continuation. Do not reload or replace it.','The existing partial job intentionally refuses another analyse; no automatic continuation path was introduced.','A new seven-call manifest cannot be executable until actual bodies reproduce the original hashes and a one-shot, never-sent-only continuation is implemented/tested.','The deployment and policy remain unchanged in cloud. A targeted deploy and room-specific control update require separate owner approval.','Additional cap 0.009378 USD is a conservative draft, not authorization. Historical reservations remain held.'],
  preserved:['Original responses and evaluations','Five completed responses','No references or semantic rereader labels used as runtime input','390 s provider bound and full-window check','Auth, App Check, bilateral consent, access revocation, budgeting and duplicate protection','No global or semantic numeric scores'],
  testDevelopmentNote:'The first new replay assertion incorrectly expected 12 contributions in one personal envelope. It was corrected to verify 6 per participant (12 total), without changing model responses or evaluation criteria.'};
 const raw=JSON.stringify(m,null,2)+'\n';await writeFile(join(OUT,'manifest.json'),raw,{flag:'wx'});await writeFile(join(OUT,'manifest.sha256'),hash(raw)+'\n',{flag:'wx'});
 return{manifestSha256:hash(raw),tests:259,paidCalls:0,deploys:0,continuationExecutable:false,draftAdditionalCapMicroUSD:inventory.additionalCapMicroUSD};
}
try{if(process.argv.includes('--prepare'))console.log(JSON.stringify(await prepare()));else if(process.argv.includes('--verify'))console.log(JSON.stringify(await verify()));else throw Error('use--prepare-or--verify-offline-only');}catch(e){console.error(e.message);process.exitCode=1;}
