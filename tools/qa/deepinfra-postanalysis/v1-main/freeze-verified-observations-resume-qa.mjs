import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {demonstratedFixtures} from './demonstrated-fixtures.mjs';
import {PROJECT,PAIR,TRIAL,fixtureDigest} from './verified-observations-cloud-candidate.mjs';
import {deployedTarget} from './verified-observations-deployed-proof.mjs';

const root=fileURLToPath(new URL('../../../../',import.meta.url));
const qa='tools/qa/deepinfra-postanalysis/v1-main/';
const files=[
 'frontend/app/app.html','frontend/app/app.entry.mjs','frontend/app/app.script.js','frontend/app/structural-cloud-qa.mjs',
 'frontend/login/firebase-config.js','frontend/home/chat-v2.script.js','frontend/crypto/encrypted-conversation-session.mjs',
 'frontend/crypto/local-conversation-store.mjs','frontend/crypto/e2ee-protocol-retention.mjs',
 'frontend/analysis/indicators/verified-observations-cloud-qa.mjs','frontend/analysis/indicators/verified-observations-trace.mjs',
 'frontend/analysis/indicators/demonstrated-observations-v1.mjs','frontend/analysis/direct-base/main-app/analytics.mjs',
 'frontend/analytics/analytics.account-window.mjs','frontend/analytics/analytics.factual.mjs','frontend/analytics/analytics.script.js',
 ...['verified-observations-run-qa.mjs','verified-observations-attended.mjs','verified-observations-attended-client.mjs',
 'verified-observations-resume-evidence.mjs','structural-cloud-serve.mjs','structural-cloud-ops.mjs',
 'structural-cloud-config.example.json','verified-observations-cloud-candidate.mjs','verified-observations-recovery-401-probe.mjs',
 'demonstrated-fixtures.mjs'].map(x=>qa+x),
];
const sha=b=>createHash('sha256').update(b).digest('hex');
const path=resolve(root,'output/private-evaluation/verified-observations-firebase-qa-standalone-01/resume-proof-manifest.json');
const reopening=process.argv[2]==='--write-reopen';
const invoker=process.argv[2]==='--write-invoker-proof';
const invokerFinish=['--write-invoker-finish','--check-invoker-finish'].includes(process.argv[2]);
const invokerRerun=invokerFinish||['--write-invoker-rerun','--check-invoker-rerun'].includes(process.argv[2]);
if(invokerRerun){
 const previousBytes=await readFile(resolve(path,invokerFinish?'../invoker-rerun-manifest.json':'../invoker-resume-proof-manifest.json'));
 const previous=JSON.parse(previousBytes);
 const changed=new Set(['verified-observations-run-qa.mjs','verified-observations-attended.mjs','verified-observations-attended-client.mjs']);
 const pinnedFiles=await Promise.all(previous.pinnedFiles.map(async entry=>{
  const sha256=sha(await readFile(resolve(root,entry.path)));
  if(!changed.has(entry.path.split('/').at(-1))&&sha256!==entry.sha256)throw Error('frozen-product-client-changed: '+entry.path);
  return {...entry,sha256};
 }));
 const helper=qa+(invokerFinish?'verified-observations-scripted-turns.mjs':'verified-observations-rerun-history.mjs');
 pinnedFiles.push({path:helper,sha256:sha(await readFile(resolve(root,helper)))});
 const prior=name=>readFile(resolve(path,invokerFinish?'../qa-run-7-invoker-rerun':'../qa-run-6-invoker-proof',name)).then(sha);
 const body=JSON.stringify({...previous,
  approvalId:'verified-observations-single-service-invoker-'+(invokerFinish?3:2),pinnedFiles,
  preservePrior:'Do not edit A/B or prior reports. If the prior C is still active after expiry, one authenticated P1 resume closes it using the existing expiry flow. Verify the terminal event and two receipts before admitting new rooms; the old expiry time excludes C from the new window.',
  historicalRooms:{preserveEndedBeforeRerun:invokerFinish?10:7,priorC:'expired C only; never bound to the new trial window'},
  rerunFrom:{manifestSha256:sha(previousBytes),activationSha256:await prior('activation.json'),
   resultSha256:await prior('result.json'),maxPriorExpiryResumeCalls:1,
   ...(invokerFinish?{run6ActivationSha256:previous.rerunFrom.activationSha256}:{})},
  ...(invokerFinish?{scriptedTurns:{manualSend:true,exactTextAndRole:true,guide:'Fill exact fixture into the QA composer without sending. The capture guard rejects wrong profile, altered text, incorrect prefix, and a second dispatch of the same turn.'}}:{}),
 },null,2)+'\n';
 const filename=resolve(path,invokerFinish?'../invoker-finish-manifest.json':'../invoker-rerun-manifest.json');
 if(process.argv[2].startsWith('--write-'))await writeFile(filename,body,{flag:'wx'});
 else if(!Buffer.from(body).equals(await readFile(filename)))throw Error('rerun-manifest-does-not-match-workspace');
 console.log(JSON.stringify({sha256:sha(body),pinnedFiles:pinnedFiles.length,modelCalls:0}));
 process.exit(0);
}
if(invoker)files.push(qa+'verified-observations-deployed-proof.mjs',qa+'verified-observations-invoker-lease.mjs',
 qa+'verified-observations-invoker-lease.test.mjs',qa+'verified-observations-storage-check.mjs',qa+'verified-observations-fetch-hook.js');
const plan={
 version:'verified-observations-client-resume-proof-1', project:PROJECT,
 observationEndpoint:'getVerifiedConversationObservationsQaV1', origin:'http://127.0.0.1:5542', trial:TRIAL, pair:PAIR,
 priorStandaloneManifestSha256:'b093859624962bf801eb035ff5c88286888ebc84cc424dd19f2f3791d855e657',
 approvedRulesSha256:'78cc2d9684852bfd6e7b6bdc6fd99df14e8657eb97baa638b1b94fc0224aece5',
 firebaseDeploy:false,hostingDeploy:false,modelCalls:0,modelReserveUSD:0,maxAccessMinutes:60,browserPreflightMinutes:5,
 rooms:demonstratedFixtures().map(({source},i)=>({slot:'ABC'[i],fixture:source.id,
  messages:source.messages.length,sha256:fixtureDigest(source)})),
 observationCalls:{maximumFinalization:6,additionalWrongOwnerControl:1,noRetry:true},
 accountWindow:'Only authenticated receipts with endedAtMs in the approved window; normal account selection unchanged.',
 returnProbe:{role:'P2',slot:'B',departure:'same tab navigates to local waiting page; room active with all three messages',
  returnsAfter:'P1 ends B and confirms 2/3 from authenticated receipts',
  acceptedOnlyWith:'observation-resume before generic; confirmed input, traced HTTP 200, ownership-checked persistence and render'},
 preservePrior:'Read-only metadata fingerprint for the three closed rooms, their end events and both receipts; restore previous disabled control and grant contents.',
 pinnedFiles:await Promise.all(files.map(async path=>({path,sha256:sha(await readFile(resolve(root,path)))}))),
 ...(reopening?{previousAttemptManifestSha256:sha(await readFile(path))}:{}),
 ...(invoker?{
  approvalId:'verified-observations-single-service-invoker-1',
  comparedWithManifestSha256:'f432897b9c1826028d413792ff8c207883d305dd728dcbd3cf9b1bab07bd1814',
  deployed:{revision:'getverifiedconversationobservationsqav1-00001-gek',sourceGeneration:'1795545287409646',
   sourceSha256:'d2bc130feb7bf14ba052ade10b7b51dacbc41d068aca6d64c6ce42d29c400730',filesMatched:12,
   authRequired:true,appCheckEnforced:true,roomEntitlementRequired:true},
  invoker:{service:deployedTarget.service,role:'roles/run.invoker',member:'allUsers',maxMinutes:60,
   baselinePolicySha256:'be773cd0b602239274822eecdf30a5955c13d89510ff813898d4933224cdb25d',
   expiresAutomaticallyInIam:false,cleanup:'finally + independent local watchdog + emergency command; ETag and remove only the approved member'},
  negatives:{fromOrigin:deployedTarget.origin,browserRole:'P1',attempts:2,
   assert:'both HTTP 401 UNAUTHENTICATED without result, first real App Check only and second real Firebase Auth only',
   requireOptions204BeforeAccountActivation:true,propagationOptionsPerDirectionMax:12},
  historicalRooms:{preserve:5,expectedReceiptsPerAccount:5},
  onOrgPolicyRefusal:'stop without alternative execution; propose same-origin authenticated proxy with no public Invoker',
 }:{}),
};
const body=JSON.stringify(plan,null,2)+'\n';
if(invoker)await writeFile(resolve(path,'../invoker-resume-proof-manifest.json'),body,{flag:'wx'});
else if(reopening)await writeFile(resolve(path,'../resume-proof-reopen-manifest.json'),body,{flag:'wx'});
else if(process.argv[2]==='--write-once')await writeFile(path,body,{flag:'wx'});
else if(process.argv[2]==='--check'){
 if(!Buffer.from(body).equals(await readFile(path)))throw Error('resume-manifest-does-not-match-workspace');
}else throw Error('expected --write-once or --check');
console.log(JSON.stringify({sha256:sha(body),pinnedFiles:files.length,modelCalls:0}));
