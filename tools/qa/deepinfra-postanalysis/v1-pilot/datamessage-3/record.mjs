// Offline freeze/verification only. No secret access, network or paid authority.
import assert from 'node:assert/strict';import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';import {spawnSync} from 'node:child_process';import {join,resolve} from 'node:path';import {fileURLToPath} from 'node:url';
import {PROFILE} from '../../../../../functions/postanalysis-direct/profile.mjs';
const root=fileURLToPath(new URL('../../../../../',import.meta.url)),out=join(root,'output/private-evaluation/2026-11-16-direct-pilot-datamessage-3');
const original=join(root,'output/private-evaluation/2026-11-16-direct-pilot-execution-ready-1'),patch=join(root,'output/private-evaluation/2026-11-16-direct-pilot-consent-recovery-1'),restart=join(root,'output/private-evaluation/2026-11-16-direct-pilot-restart-2');
const hash=b=>createHash('sha256').update(b).digest('hex');
async function pinnedJson(dir,file='manifest'){const raw=await readFile(join(dir,file+'.json'));assert.equal(hash(raw),(await readFile(join(dir,file+'.sha256'),'utf8')).trim());return{value:JSON.parse(raw),sha256:hash(raw)};}
const changed=new Map([
 ['frontend/crypto/encrypted-conversation-session.mjs','encrypted-conversation-session.mjs'],
 ['frontend/home/chat-v2.script.js','chat-v2.script.js'],
 ['frontend/analysis/direct-base/pilot/runtime.mjs','runtime.mjs'],
]);
async function provenance(){
 assert.equal(resolve('.'),resolve(root),'run-from-project-root');
 const a=await pinnedJson(original),b=await pinnedJson(patch,'addendum'),r=await pinnedJson(restart);
 for(const p of r.value.currentPins)assert.equal(hash(await readFile(changed.has(p.path)?join(out,'before',changed.get(p.path)):join(root,p.path))),p.sha256,'restart-2-source-provenance:'+p.path);
 for(const p of a.value.deploymentFiles){assert.equal(hash(await readFile(join(original,'deploy',p.path))),p.sha256);if(p.sourcePath)assert.equal(hash(await readFile(join(root,p.sourcePath))),p.sha256);}
 for(const p of a.value.configurationPins)assert.equal(hash(await readFile(join(root,p.path))),p.sha256);
 assert.equal(PROFILE.model,r.value.model);assert.equal(PROFILE.endpoint,r.value.endpoint);assert.deepEqual(PROFILE.settings,r.value.settings);assert.deepEqual(PROFILE.response_format,r.value.response_format);
 return{a,b,r};
}
async function verify(){
 await provenance();const m=await pinnedJson(out);
 for(const p of m.value.files)assert.equal(hash(await readFile(join(root,p.path))),p.sha256,'datamessage-3-source-changed:'+p.path);
 for(const p of m.value.evidence)assert.equal(hash(await readFile(join(root,p.path))),p.sha256,'datamessage-3-evidence-changed:'+p.path);
 return{verified:true,manifestSha256:m.sha256,offlineOnly:true,paidAuthorization:false};
}
async function prepare(){
 const prior=await provenance();await mkdir(out,{recursive:true});
 const tests=['tools/qa/deepinfra-postanalysis/v1-main/test.mjs','tools/qa/deepinfra-postanalysis/v1-browser/test.mjs','tools/qa/deepinfra-postanalysis/v1-local/test.mjs','tools/qa/deepinfra-postanalysis/test-runtime-contract.mjs','functions/test/deepinfra_postanalysis.test.mjs','tools/qa/deepinfra-postanalysis/test.mjs','tools/qa/deepinfra-postanalysis/test-full-eight-parser-v3.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/test-consent-recovery.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/restart-2/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/datamessage-3/test.mjs'];
 const run=spawnSync(process.execPath,['--test',...tests],{cwd:root,encoding:'utf8',windowsHide:true});
 const log='offline-tests-'+Date.now()+'.tap';await writeFile(join(out,log),run.stdout+run.stderr,{flag:'wx'});
 assert.equal(run.status,0,'offline-regression-failed-no-paid-authority');assert.match(run.stdout,/# tests 202\b/);assert.match(run.stdout,/# fail 0\b/);
 const artifacts=(await readdir(out)).filter(n=>/^real-sdk-path-\d+\.json$/.test(n)).sort(),proofFile=artifacts.at(-1),proof=JSON.parse(await readFile(join(out,proofFile)));
 const full=proof.results.find(r=>r.case==='full-12-message-path');assert(full&&full.messages===12&&full.sameBrowserDigests&&full.backendDigestMatches&&full.same12RequestHashes&&full.sourceDeepEqual);
 const additions=['frontend/crypto/direct-pilot-text.mjs','frontend/analysis/direct-base/pilot/data-copy.ro.mjs','frontend/analysis/direct-base/pilot/data-copy.en.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/datamessage-3/sdk-fixture.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/datamessage-3/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/datamessage-3/record.mjs',
 'tools/e2ee/node_modules/@open-e2ee/signal-protocol-sdk/package.json','tools/e2ee/node_modules/@open-e2ee/signal-protocol-sdk/dist/client/compose.js','tools/e2ee/node_modules/@open-e2ee/signal-protocol-sdk/dist/client/client.js','tools/e2ee/node_modules/@open-e2ee/signal-protocol-sdk/dist/client/signal-service-cipher.js','tools/e2ee/node_modules/@open-e2ee/signal-protocol-sdk/dist/client/content-adapter.js','tools/e2ee/package-lock.json'];
 const paths=[...new Set([...prior.r.value.currentPins.map(p=>p.path),...additions])].sort();
 const files=await Promise.all(paths.map(async path=>({path,sha256:hash(await readFile(join(root,path)))})));
 const evidence=await Promise.all([log,proofFile].map(async file=>{const path='output/private-evaluation/2026-11-16-direct-pilot-datamessage-3/'+file;return{path,sha256:hash(await readFile(join(root,path)))};}));
 const m={version:'direct-pilot-datamessage-3',at:new Date().toISOString(),originalManifestSha256:prior.a.sha256,consentRecoveryAddendumSha256:prior.b.sha256,restart2ManifestSha256:prior.r.sha256,
  scope:'Direct QA UID + loopback pilot only. SDK DataMessage body/timestamp framing and strict receive decoder; no LLM input/schema/prompt or key/algorithm changes.',
  model:PROFILE.model,endpoint:PROFILE.endpoint,profile:PROFILE.version,settings:PROFILE.settings,response_format:PROFILE.response_format,files,evidence,
  checks:{total:202,passed:202,newDataMessage:14,realSDKVersion:'10.1.0',realSDK:true,realCrypto:true,realIndexedDBBrowser:false,realCloud:false,realBrowserUI:false},
  proof:full,
  priorBlockedRoom:{id:'0a398151-f0e7-4442-85e9-6955a1892370',chromeDigest:'f237d314c85b969135d3a67708f62e4bbfea85ac7c15d1ce11e1746f92fdd3b2',codexDigest:'3047520fabe3d85fa5feae0712ef1e15837c190e47b12b3778fafac4355e7428',source:'owner-provided metadata, not complete snapshot exports',notRewritten:true},
  authorization:{paidCalls:0,cloudMutations:0,deploys:0,newPaidAuthorization:false,oldApprovalNotTransferred:true,newRoomNotCreated:true},
  budget:{capUnchangedMicroUSD:3368401,newReservationMicroUSD:0,historicalReservationsReleased:false},
  remaining:['Live desktop/browser and actual cloud round-trip remain unverified.','The current blocked room was captured with the old framing; its digest is not rewritten or relaxed.','restart-2 owner helper must not be used after these source changes; its strict verifier intentionally rejects the drift.','Before any further paid start, a new concrete owner-operation manifest and explicit room-bound approval are needed.','No new conversation requested automatically. No semantic quality improvement or product acceptance inferred.']};
 const raw=JSON.stringify(m,null,2)+'\n';await writeFile(join(out,'manifest.json'),raw,{flag:'wx'});await writeFile(join(out,'manifest.sha256'),hash(raw)+'\n',{flag:'wx'});
 return{status:'offline-passed-no-paid-authority',tests:202,sdkMessages:12,sameDigest:true,same12RequestHashes:true,manifestSha256:hash(raw),providerCalls:0};
}
try{if(process.argv.includes('--prepare'))console.log(JSON.stringify(await prepare()));else if(process.argv.includes('--verify'))console.log(JSON.stringify(await verify()));else throw Error('use--prepare-or--verify-offline-only');}catch(e){console.error(e.message);process.exitCode=1;}
