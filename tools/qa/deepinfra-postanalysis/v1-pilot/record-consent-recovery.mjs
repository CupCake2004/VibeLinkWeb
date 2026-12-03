// Offline evidence only. Does not refresh an approval or authorize another room.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
const root=resolve('.'),old=resolve('output/private-evaluation/2026-11-16-direct-pilot-execution-ready-1');
const out=resolve('output/private-evaluation/2026-11-16-direct-pilot-consent-recovery-1');
const sha=b=>createHash('sha256').update(b).digest('hex');
const raw=await readFile(join(old,'manifest.json')),original=JSON.parse(raw),originalSha=sha(raw);
assert.equal(originalSha,(await readFile(join(old,'manifest.sha256'),'utf8')).trim());
const replacements=new Map([
 ['frontend/analysis/direct-base/pilot/client.mjs','client.mjs'],
 ['frontend/analysis/direct-base/pilot/runtime.mjs','runtime.mjs'],
]);
for(const p of [...original.configurationPins,...original.operationPins,...original.clientPins]){
 const archived=replacements.get(p.path);
 assert.equal(sha(await readFile(archived?join(out,'before',archived):resolve(p.path))),p.sha256,p.path+' historical provenance changed');
}
for(const p of original.deploymentFiles){
 assert.equal(sha(await readFile(join(old,'deploy',p.path))),p.sha256);
 if(p.sourcePath)assert.equal(sha(await readFile(resolve(p.sourcePath))),p.sha256);
}
const paths=[...replacements.keys(),'frontend/crypto/encrypted-conversation-session.mjs',
 'frontend/analysis/direct-base/pilot/consent-copy.ro.mjs','frontend/analysis/direct-base/pilot/consent-copy.en.mjs',
 'tools/qa/deepinfra-postanalysis/v1-pilot/test-consent-recovery.mjs',
 'tools/qa/deepinfra-postanalysis/v1-pilot/record-consent-recovery.mjs'];
const pins=await Promise.all(paths.map(async path=>({path,sha256:sha(await readFile(resolve(path)))})));
const run=spawnSync(process.execPath,['--test','tools/qa/deepinfra-postanalysis/v1-pilot/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/test-consent-recovery.mjs'],{cwd:root,encoding:'utf8',windowsHide:true});
await mkdir(out,{recursive:true});
await writeFile(join(out,'offline-tests.tap'),run.stdout+run.stderr,{flag:'wx'});
assert.equal(run.status,0,'offline tests failed; no paid start');
assert.match(run.stdout,/# tests 45\b/);assert.match(run.stdout,/# fail 0\b/);
const artifact={version:'direct-pilot-consent-recovery-1',createdAt:new Date().toISOString(),originalManifestSha256:originalSha,originalManifestUnchanged:true,
 scope:'Local recovery of account-bound consent metadata; one original SDK/envelope timestamp stored at both ends. No model/prompt/parser/schema or backend changes.',
 files:pins,beforeTimestampBridge:{path:join(out,'before/encrypted-conversation-session.mjs'),sha256:sha(await readFile(join(out,'before/encrypted-conversation-session.mjs')))},
 tests:{passed:45,total:45,new:12,existing:33,network:false,callableStub:true,sdkStub:true,realWebCrypto:true,browserUIVerified:false},
 observedCloudAt:'2026-11-16T21:06:55.882Z',roomId:'e1f09df6-d0c3-4f3e-b040-3325c7e66e34',
 consentDigests:{P1:'72b81774547fbb8c9f8e5c782b1d53d3de05d06f15a753add2a9a0d44f8009e7',P2:'60b1f375fdc9cf35f9b31427c8f6997e34c6eb4a09658263eba4d1f22ba3ec8d'},
 cloudResult:{bothAuthenticatedConsents:true,bothAppCheckVerified:true,sameDigest:false,jobExists:false,providerDispatches:0},
 cause:{codeDefect:'For string sends, bundled SDK returns relay/server time as result.timestamp and no result.clientTimestamp. The old bridge stores it on the sender, but envelope.timestamp on the receiver.',offlineReproduction:true,actualSnapshotsFieldByFieldCompared:false,notProvenOnlyCause:true},
 budget:{additionalReservationMicroUSD:0,noExistingReservationReleased:true,noProviderRequest:true},
 authorization:{newPaidRunAuthorized:false,oldApprovalStillBoundToOriginalRoom:true,newRoomNeedsExplicitRebindingApproval:true,legacyOwnerVerifierRejectsPatchedClientPins:true},
 limitations:['Restoration does not recover the deleted transcript or create a RAM snapshot.','No digest copied, consent forged, historical source rewritten or server restriction relaxed.','Do not repeat the 12 messages until a fresh technical manifest and room-bound approval are prepared.','The previous cloud activation does not automatically transfer to another room.']};
const bytes=JSON.stringify(artifact,null,2)+'\n';await writeFile(join(out,'addendum.json'),bytes,{flag:'wx'});await writeFile(join(out,'addendum.sha256'),sha(bytes)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'offline-passed-paid-trial-blocked',tests:45,originalManifestSha256:originalSha,addendumSha256:sha(bytes),sameDigest:false,providerCalls:0,out}));
