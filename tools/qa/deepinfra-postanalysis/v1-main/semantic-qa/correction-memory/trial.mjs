import assert from 'node:assert/strict';
import {mkdir,open,readFile,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {SEMANTIC,PROFILE} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {OBSERVATION_VERSION,inspectSemanticRoom} from '../../../../../../frontend/analysis/indicators/semantic-observations.mjs';
import {loadFactualOverview} from '../../../../../../frontend/analytics/analytics.factual.mjs';
import {ROOT,COMMON,LOCK,digest,pretty,missing,LIMITS as BASE_LIMITS} from '../plan.mjs';
import {semanticBatch} from '../adapter.mjs';
import {readPilotLedger,stageBudget} from '../budget.mjs';
import {assess} from '../eight-center-qa/run.mjs';
import {receive} from '../../../probe-transport-continuation.mjs';
import {assertLocalInventory} from '../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';
import {assertOwnerApproval,verifyCloudState} from '../../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';
import {HOLDOUT,materializeHoldout} from './fixtures.mjs';
import {BASE_SYSTEM,COMMON_SYSTEM,MEMORY,MODELS,buildMemoryRequest} from './memory.mjs';

export const VERSION='analysis-v1-correction-memory-pair-1';
export const OUT=join(ROOT,'output/private-evaluation/2026-11-20-'+VERSION);
const PAST=join(ROOT,'output/private-evaluation/2026-11-20-analysis-v1-revised-full-pair-1');
const PAST_MANIFEST='e4a19456ba72380c67e8fc073ddcdcab7d485dd686fea2c5e29643733300f89e';
const PAST_SEAL='d9becfbc53916129203e0aedbb4444d9cd7930dce1867fa7c5c85071e7ec3c0b';
export const LIMITS=Object.freeze({...BASE_LIMITS,runMs:6_600_000});
export const RATE=Object.freeze({inputUSDPerMillion:.09,outputUSDPerMillion:.55,reserveFactor:1.25,
 source:'https://deepinfra.com/pricing',tier:'standard/no assumed cache discount'});
export const ARMS=Object.freeze(['control','memory']);
export const CRITERIA=Object.freeze([
 'both-arms-mechanically-complete','fewer-false-counters-on-decisive-cells',
 'all-previously-supported-counter-cells-preserved-integrally','more-integral-cells',
 'no-center-language-bucket-loss-in-integral-count-or-increase-in-false-counters',
 'no-increase-in-omissions-or-missed-a0','no-loss-of-predeclared-important-decisions',
]);
const DIR='tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/';
const pins=[
 ...['lessons.mjs','fixtures.mjs','memory.mjs','correction.mjs','omega.mjs','omega-demo.mjs','trial.mjs','evaluate.mjs','test.mjs','Start-CorrectionMemory.ps1','PROTOCOL.md'].map(x=>DIR+'correction-memory/'+x),
 ...['adapter.mjs','review.mjs','plan.mjs','budget.mjs','evidence-questions/candidate.mjs','full-paired-qa/prompt.mjs','eight-center-qa/run.mjs','eight-center-qa/offline.mjs'].map(x=>DIR+x),
 ...['calculator.mjs','semantic-observations.mjs','structural-window.mjs','window.mjs','presentation.mjs','synapse.mjs'].map(x=>'frontend/analysis/indicators/'+x),
 'tools/qa/deepinfra-postanalysis/v1-main/semantic-holdout.mjs','tools/qa/deepinfra-postanalysis/probe-transport-continuation.mjs',
 'tools/qa/deepinfra-postanalysis/v1-pilot/indicator-bridge-1/probe-1/plan.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/indicator-bridge-1/probe-1/run.mjs',
 'functions/postanalysis-direct/plan.mjs','functions/postanalysis-direct/profile.mjs','frontend/analysis/direct-base/parser-v3.mjs',
 'frontend/analysis/e2ee-ephemeral-facts.mjs','frontend/analysis/structural-observations.mjs','frontend/analysis/dialogue-observations.mjs',
 'frontend/analytics/analytics.factual.mjs',
];
const sourcePins=()=>Promise.all(pins.map(async path=>({path,sha256:digest(await readFile(join(ROOT,path)))})));
const pinned=async(path,sha)=>{const b=await readFile(path);assert.equal(digest(b),sha,'historical-artifact-changed');return JSON.parse(b);};
const normalize=s=>s.normalize('NFC').toLowerCase().trim();

export async function conservativeLedger(){
 const old=await pinned(join(PAST,'manifest.json'),PAST_MANIFEST),seal=await pinned(join(PAST,'predictions-seal.json'),PAST_SEAL);
 const exactSystem=await readFile(join(PAST,'system.txt'),'utf8');
 assert.equal(digest(exactSystem),old.prompt.sha256);assert.equal(BASE_SYSTEM,exactSystem,'qa-anchor-prompt-changed');
 assert.equal(seal.manifestSha256,PAST_MANIFEST);assert.equal(seal.receipts.length,32);assert.equal(seal.stop,null);
 for(const row of seal.receipts)await pinned(join(PAST,row.file),row.sha256);
 const path=join(PAST,'attempt.json'),bytes=await readFile(path),attempt=JSON.parse(bytes),p=old.frozenLedger,b=old.budget;
 assert.equal(attempt.manifestSha256,PAST_MANIFEST);assert.equal(attempt.reservedMicroUSD,b.reserveMicroUSD);
 assert.equal(p.conservativeHeldMicroUSD+attempt.reservedMicroUSD,attempt.capMicroUSD);
 assert.equal(attempt.capMicroUSD,b.localChainCapAfterAttemptMicroUSD);
 assert.equal(attempt.approvedCumulativeCapMicroUSD,b.cumulativeCapMicroUSD);
 assert.equal(attempt.capMicroUSD+b.pilotDeltaHeldMicroUSD,b.cumulativeCapMicroUSD);
 verifyCloudState(old.cloudReadOnly,attempt.priorPilotBudgetRecheck);
 const ledger={...p,conservativeHeldMicroUSD:attempt.capMicroUSD,reservationsAfterBaseMicroUSD:attempt.capMicroUSD-p.baseMicroUSD,
  attempts:[...p.attempts,{path,sha256:digest(bytes),capMicroUSD:attempt.capMicroUSD,reservedMicroUSD:attempt.reservedMicroUSD}]};
 await assertLocalInventory(ledger);
 return {ledger,cloud:attempt.priorPilotBudgetRecheck,pilotDeltaHeldMicroUSD:b.pilotDeltaHeldMicroUSD,
  approvedCumulativeCapMicroUSD:attempt.approvedCumulativeCapMicroUSD};
}

// Two independent, fictional receipt snapshots. Only the ordering of room
// completion differs; per-room conversation times and evaluated texts stay
// untouched. Feed the actual V2 read adapter, not a duplicate selector.
export async function verifyWindows(evaluation){
 return Promise.all(evaluation.windows.map(async(rooms,i)=>{
  const all=[...rooms,...evaluation.rooms.map(x=>x.id).filter(id=>!rooms.includes(id))];
  const origins=all.map((roomId,n)=>({roomId,endedAtMs:200_000+n*50_000,messageCount:4,
   completedPulseRounds:0,sharedPulseChoices:0,completedDiscoveryRounds:0,firstTryDiscoveries:0,afterHintDiscoveries:0}));
  const empty={...origins[0],roomId:'CM-EMPTY-CONTROL',endedAtMs:10,messageCount:0};
  const inputs=[...origins].reverse().concat(empty,origins[0]);
  const confirmations=await Promise.all(['P1','P2'].map(async owner=>{
   const response=await loadFactualOverview(async()=>({schemaVersion:2,source:'conversation-service-v2',
    window:'page',generation:1,examinedSources:inputs.length,sources:inputs,hasMore:false}));
   assert.deepEqual(response.roomIds,rooms,'first-three-window-mismatch');
   return {owner,selected:response.roomIds};
  }));
  return {window:i+1,fictionalReceiptOrder:origins,confirmations};
 }));
}

export function buildTrial({model='qwen'}={}){
 assert(Object.hasOwn(MODELS,model),'unexpected-qa-model');
 const examples=new Set(MEMORY.lessons.flatMap(x=>[x.example.a,x.example.b,x.contrast.a,x.contrast.b]).map(normalize));
 const requests=[],prepared=[],cells=[],parts=[],rooms=[];
 for(const fixture of HOLDOUT.cases){
  assert(fixture.rows.every(([s])=>!examples.has(normalize(s))),'retrieval-memory-fixture-overlap');
  const {source,reference}=materializeHoldout(fixture),plan=prepareDirect(source);
  rooms.push({id:source.id,language:source.language});
  cells.push(...reference.map(r=>({...r,roomId:source.id,language:source.language,disputed:r.verdict==='inconclusive'})));
  for(const owner of source.participants){
   const entries=reference.filter(r=>r.owner===owner);
   const result=inspectSemanticRoom({roomId:source.id,owner,participant:owner,plan},semanticBatch(plan,owner,entries),{confirmMeaning:()=>true});
   assert.deepEqual(result.issues,[],'fixture-reference-mechanical-error');
  }
  for(const target of plan.targets){
   const id=target.key.replace(':','-'),order=prepared.length%2?[...ARMS].reverse():[...ARMS];
   const binding={roomId:source.id,language:source.language,owner:target.author,contribution:target.id,
    revision:source.revision,snapshotDigest:plan.source.snapshotDigest,A:target.A,B:target.B,eligibleIds:target.eligibleIds};
   const pair=order.map(arm=>{
    const {body,sha256,selected}=buildMemoryRequest(plan,target,{model,arm}),bytes=Buffer.from(JSON.stringify(body));
    assert.equal(digest(bytes),sha256);assert.equal(body.messages.length,2);
    assert.equal(body.messages[1].role,'user');assert.deepEqual(body.response_format,buildMemoryRequest(plan,target,{model,arm:'control'}).body.response_format);
    assert(reference.every(r=>r.justification.length<20||body.messages.every(m=>!m.content.includes(r.justification))),'reference-in-request');
    const inputGuard=bytes.length+4096,outputMaximum=body.max_tokens;
    assert(inputGuard<=LIMITS.maxInputGuard&&outputMaximum===LIMITS.maxOutputTokens,'request-outside-reserve');
    const [ri,ro]=model==='qwen'?[9,55]:[10,32],reserveMicroUSD=Math.ceil((inputGuard*ri+outputMaximum*ro)*125/10000);
    return {bytes,body,plan,target,slot:{id:model,arm,target:id,binding,model:body.model,file:`request-${arm}-${id}.json`,sha256,
      bodyBytes:bytes.length,inputGuard,outputMaximum,reserveMicroUSD,selected}};
   });
   assert.deepEqual({...pair[0].body,messages:pair[0].body.messages.slice(1)},{...pair[1].body,messages:pair[1].body.messages.slice(1)},
    'paired-nonmemory-field-different');
   assert.equal(pair.find(x=>x.slot.arm==='control').body.messages[0].content,COMMON_SYSTEM);
   parts.push(...pair);prepared.push({plan,target});requests.push({id,binding,file:pair[0].slot.file});
  }
 }
 assert.equal(prepared.length,16);assert.equal(cells.length,96);assert.equal(cells.filter(x=>x.disputed).length,1);
 assert.equal(new Set(HOLDOUT.important).size,HOLDOUT.important.length);
 for(const id of HOLDOUT.important)assert(cells.some(r=>!r.disputed&&r.roomId+':'+r.contributionId+':'+r.center===id),'important-cell-not-found');
 return {parts,requests,prepared,evaluation:{version:HOLDOUT.version,provenance:HOLDOUT.provenance,cells,rooms,windows:HOLDOUT.windows,important:HOLDOUT.important}};
}

export async function exclusive(path,value){
 const h=await open(path,'wx');
 try{await h.writeFile(value);await h.sync();}finally{await h.close();}
}
const artifact=(file,value)=>exclusive(join(OUT,file),pretty(value));
const budget=(p,h)=>({...stageBudget(p.parts.map(x=>x.slot),h),rates:RATE});
const state=(m,sha)=>({manifestSha256:sha,maxCalls:m.maxCalls,conversations:m.conversations,cellsPerArm:m.cellsPerArm,
 priorCombinedHeldMicroUSD:m.budget.priorCombinedHeldMicroUSD,reserveMicroUSD:m.budget.reserveMicroUSD,
 cumulativeCapMicroUSD:m.budget.cumulativeCapMicroUSD,providerCalls:0});

export async function prepare(){
 await missing(LOCK);await missing(OUT);
 const p=buildTrial(),h=await conservativeLedger(),b=budget(p,h),requests=p.parts.map(x=>x.slot);
 const m={version:VERSION,state:'prepared-not-approved',model:MODELS.qwen,endpoint:PROFILE.endpoint,
  archivedBaseManifestSha256:PAST_MANIFEST,archivedBaseSealSha256:PAST_SEAL,
  contract:OBSERVATION_VERSION,settings:PROFILE.settings,holdoutVersion:HOLDOUT.version,holdoutSha256:digest(pretty(HOLDOUT)),
  evaluationSha256:digest(pretty(p.evaluation)),libraryVersion:MEMORY.version,librarySha256:digest(pretty(MEMORY)),
  commonSystemSha256:digest(COMMON_SYSTEM),conversations:4,targets:16,cellsPerArm:96,decisivePerArm:95,disputesPerArm:1,
  importantCells:p.evaluation.important.length,verifiedWindows:await verifyWindows(p.evaluation),
  maxCalls:32,callsPerArm:16,concurrency:2,attemptsPerTargetPerArm:1,modelRetryCalls:0,fallback:false,omegaCalls:0,advancementCriteria:CRITERIA,
  schedule:'One pair per target concurrently, barrier before next target. Start order alternates.',limits:LIMITS,
  stopping:'No retry on provider/transport, budget, timing, persistence or integrity errors; preserve both outcomes when in flight.',
  requests,budget:b,reservationByArm:Object.fromEntries(ARMS.map(a=>[a,requests.filter(r=>r.arm===a).reduce((n,r)=>n+r.reserveMicroUSD,0)])),
  frozenLedger:h.ledger,lastCloudReceipt:h.cloud,cloudRecheckRequiredBeforeDispatch:true,
  sourcePins:await sourcePins(),referenceInPayload:false,realConversations:false,productScoresEnabled:false,noDeploy:true};
 const bytes=pretty(m),sha=digest(bytes);
 await mkdir(OUT);
 for(const r of p.parts)await exclusive(join(OUT,r.slot.file),r.bytes);
 await artifact('fixed-evaluation.json',p.evaluation);await artifact('frozen-library.json',MEMORY);
 await exclusive(join(OUT,'system-control.txt'),COMMON_SYSTEM);
 await exclusive(join(OUT,'manifest.json'),bytes);await exclusive(join(OUT,'manifest.sha256'),sha+'\n');
 return state(m,sha);
}

export async function verify(expected){
 const bytes=await readFile(join(OUT,'manifest.json')),sha=digest(bytes),m=JSON.parse(bytes);
 assert.equal((await readFile(join(OUT,'manifest.sha256'),'utf8')).trim(),sha,'manifest-digest-mismatch');
 if(expected!==undefined)assert.equal(sha,expected,'owner-approval-hash-mismatch');
 assert.equal(m.version,VERSION);assert.equal(m.model,MODELS.qwen);assert.equal(m.contract,OBSERVATION_VERSION);assert.equal(m.endpoint,PROFILE.endpoint);
 assert.deepEqual(m.settings,PROFILE.settings);assert.deepEqual(m.sourcePins,await sourcePins(),'qa-source-changed');
 assert.equal(m.maxCalls,32);assert.equal(m.callsPerArm,16);assert.equal(m.concurrency,2);assert.equal(m.modelRetryCalls,0);assert.equal(m.omegaCalls,0);
 assert.deepEqual(m.advancementCriteria,CRITERIA);
 assert.deepEqual(m.limits,LIMITS);
 const plan=buildTrial();assert.deepEqual(m.requests,plan.parts.map(r=>r.slot));
 assert.deepEqual(m.verifiedWindows,await verifyWindows(plan.evaluation));
 for(const x of plan.parts)assert.deepEqual(await readFile(join(OUT,x.slot.file)),x.bytes,'frozen-wire-changed');
 for(const [file,expectedContent,h] of [['fixed-evaluation.json',pretty(plan.evaluation),m.evaluationSha256],['frozen-library.json',pretty(MEMORY),m.librarySha256],
  ['system-control.txt',COMMON_SYSTEM,m.commonSystemSha256]]){
  const actual=await readFile(join(OUT,file),'utf8');
  assert.equal(actual,expectedContent);assert.equal(digest(actual),h,'fixed-artifact-changed');
 }
 assert.equal(m.budget.reserveMicroUSD,plan.parts.reduce((n,r)=>n+r.slot.reserveMicroUSD,0));return {...plan,manifest:m,manifestSha256:sha};
}

const key=s=>s.arm+'-'+s.target;
export async function execute(plan,{secret,send,dispatch,save,load=async r=>r.bytes,clock=()=>performance.now()}){
 assert.equal(plan.parts.length,32);
 const end=clock()+LIMITS.runMs,canStart=()=>end-clock()>=LIMITS.requestMs+LIMITS.saveReserveMs;
 const attempted=[],receipts=[];let stop=null;
 for(let i=0;i<plan.parts.length;i+=2){
  const pair=plan.parts.slice(i,i+2);
  assert.equal(pair[0].slot.target,pair[1].slot.target);assert.deepEqual(pair.map(p=>p.slot.arm).sort(),[...ARMS].sort());
  if(!canStart()){stop='batch-time-guard';break;}
  const wires=await Promise.all(pair.map(load));
  for(const [j,r] of pair.entries()){assert.deepEqual(wires[j],r.bytes);assert.equal(digest(wires[j]),r.slot.sha256);}
  if(!canStart()){stop='batch-time-guard';break;}
  for(const r of pair)await dispatch(r.slot);
  if(!canStart()){stop='not-sent-after-dispatch-markers';break;}
  attempted.push(...pair.map(p=>key(p.slot)));
  const results=await Promise.allSettled(pair.map(async(r,j)=>{
   let response;
   try{response=await send(wires[j],secret,{headerMs:LIMITS.headersMs,bodyMs:LIMITS.bodyMs,maxBytes:LIMITS.responseBytes,
    networkUntil:Math.min(clock()+LIMITS.requestMs,end-LIMITS.saveReserveMs)});}catch{response={raw:null,error:'transport-outcome-unknown'};}
   const pred=assess(response,r.slot,r,secret);
   return {receipt:await save(r.slot,pred),stop:pred.stop};
  }));
  for(const r of results)if(r.status==='fulfilled')receipts.push(r.value.receipt);
  stop=results.some(x=>x.status==='rejected')?'receipt-save-failed':results.map(x=>x.value?.stop).find(Boolean)??null;
  if(stop)break;
 }
 return {planned:32,attempted,receipts,stop,notSent:plan.parts.slice(attempted.length).map(p=>key(p.slot))};
}

async function paid(sha,cap){
 const p=await verify(sha),m=p.manifest,b=m.budget;
 assertOwnerApproval(p.manifestSha256,cap,sha,b.cumulativeCapMicroUSD);
 await missing(join(OUT,'attempt.json'));
 const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();
 assert(secret.length>=16,'setup-blocker-key-missing-in-process');
 await mkdir(COMMON,{recursive:true});const lock=await open(LOCK,'wx');
 try{
  await lock.writeFile(pretty({kind:VERSION,manifestSha256:sha,at:new Date().toISOString()}));await lock.sync();
  await missing(join(OUT,'attempt.json'));
  const h=await conservativeLedger(),fresh=await readPilotLedger();
  verifyCloudState(m.lastCloudReceipt,fresh);
  assert.deepEqual(m.lastCloudReceipt,h.cloud);assert.deepEqual(m.frozenLedger,h.ledger);assert.deepEqual(b,budget(p,h));
  await artifact('attempt.json',{at:new Date().toISOString(),kind:VERSION,manifestSha256:sha,approval:'manual-owner-cap',
   capMicroUSD:b.localChainCapAfterAttemptMicroUSD,capMicroUSDScope:'local-attempt-chain-not-aggregate',reservedMicroUSD:b.reserveMicroUSD,
   approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,priorPilotBudgetRecheck:fresh,maxCalls:32,retries:0,fallback:false,reservationHeldOnUnknown:true});
  const startedMono=performance.now();
  const summary=await execute(p,{secret,send:receive,load:r=>readFile(join(OUT,r.slot.file)),dispatch:async slot=>{
   await artifact('dispatch-'+key(slot)+'.json',{manifestSha256:sha,requestSha256:slot.sha256,arm:slot.arm,target:slot.target,
    at:new Date().toISOString(),reservedMicroUSD:slot.reserveMicroUSD,outcomeUntilReceipt:'uncertain'});
   console.log(key(slot)+' — o singură trimitere.');
  },save:async(slot,pred)=>{
   const file='prediction-'+key(slot)+'.json';
   const receipt=pretty({...pred,arm:slot.arm,target:slot.target,manifestSha256:sha});
   await exclusive(join(OUT,file),receipt);return {file,sha256:digest(receipt)};
  }});
  await artifact('predictions-seal.json',{...summary,elapsedMs:performance.now()-startedMono,manifestSha256:sha,reviewPending:true,nextRun:false,at:new Date().toISOString()});
  return {attempted:summary.attempted.length,notSent:summary.notSent.length,stop:summary.stop,reviewPending:true};
 }finally{await lock.close();await unlink(LOCK);}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
  const args=process.argv.slice(2);let result;
  if(args.length===1&&args[0]==='--prepare-offline')result=await prepare();
  else if(args[0]==='--verify'&&args.length<=2){const p=await verify(args[1]);result=state(p.manifest,p.manifestSha256);}
  else {assert(args.length===5&&args[0]==='--paid-qa'&&args[1]==='--expected-manifest-sha256'&&args[3]==='--approved-cap-microusd',
   'explicit-owner-approval-and-manifest-required');result=await paid(args[2],args[4]);}
  console.log(JSON.stringify(result));
 }catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'qa-stopped-no-credential-logged');process.exitCode=1;}
}
