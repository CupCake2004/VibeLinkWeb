import assert from 'node:assert/strict';
import {readFile,mkdir,open,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT,COMMON,LOCK,digest,pretty,missing} from '../plan.mjs';
import {readPilotLedger} from '../budget.mjs';
import {appendAttempt,budgetFor,exact,loadManifest,reserve,writeJson} from '../correction-memory/extension/guided-batch.mjs';
import {COMMON_SYSTEM} from '../correction-memory/memory.mjs';
import {protocolInputs} from '../correction-memory/extension/situational-transfer.mjs';
import {packTransfer} from '../correction-memory/extension/situational-transfer-lessons.mjs';
import {OUT as PARENT,verifyFormats,scoreFormatsSlot} from './run-attributed-formats-holdout.mjs';
import {executeLocators} from './run-attributed-facts-locators.mjs';
import {PROMPT_REVISION,withV2VerdictFirst} from './attributed-v2-verdict-first.mjs';
import {receive} from '../../../probe-transport-continuation.mjs';
import {assertLocalInventory} from '../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';
import {assertOwnerApproval,verifyCloudState} from '../../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';
import {V1_QA_MIN_COVERAGE} from '../../../../../../frontend/analysis/indicators/verified-coverage-v1.mjs';
import {verdictFirstCases} from './attributed-verdict-first-holdout.mjs';

const ID='analysis-v1-attributed-verdict-first-holdout-1',DATE='2026-11-23';
export const OUT=join(ROOT,'output/private-evaluation',`${DATE}-${ID}`);
const PREVIOUS='2655ce82fea331972d325dc1be1ecf9f10e1743ee83ba801999f0cb104e2ff13',
 SEAL='d2f6b5bf8300acba9d046a2a4c609f831efd9337df4fa8366dc7abd42938bf36';
const APPROVAL='VIBELINK_VERDICT_FIRST_HOLDOUT_CONSENT',MAX=12,PLANNED=36;
const here=join(ROOT,'tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/adaptive-v1');
const pins=()=>Promise.all([
 ...['run-attributed-verdict-first-holdout.mjs','attributed-verdict-first-holdout.mjs','attributed-verdict-first-holdout.test.mjs',
  'attributed-v2-verdict-first.mjs','Start-VerdictFirstHoldout.ps1'].map(f=>join(here,f)),
 join(ROOT,'frontend/analysis/indicators/verified-coverage-v1.mjs'),
].map(async path=>({path,sha256:digest(await readFile(path))})));
const criterion={
 provenance:'AI-authored fictional RO/EN; refs frozen before either answer; no references or earlier replies in payloads',
 primary:'Clarity on two clear cases with no type and two unintelligible counter controls. Pass only if after is correct on all four and repairs at least one initially wrong verdict on the two clear controls. If baseline is already correct on both clear controls, the targeted regression was not reproduced.',
 preservation:'12/12 complete schema-valid first answers; zero confirmations lost on the same cells; zero correct verdicts lost; zero false approvals in after. Require an integral support and the explicit supported counter on the designated evidence controls in after.',
 doNotHide:'No newly unestablished cell with a wrong/missing verdict, malformed facts or an omitted available typed relationship. Count correct verdict / no applicable type separately. Additional correct, legitimate unestablished is not a failure.',
 readout:'Per arm/center/language: 36 planned cells/arm; correct verdict incl A0; integral; false approvals; without vote incl technical; unestablished split; paired gains/losses. A no-vote result never adds coverage. Publish the missing cells, not just totals.',
 coverage:'60% stays the QA display threshold; this is a diagnostic, not launch or promotion. Report coverage over all 36 planned cells per arm.',
};

export async function materializeVerdictFirst(){
 const p=await verifyFormats(PREVIOUS),s=JSON.parse(await exact(PARENT,'predictions-seal.json',SEAL));
 assert.equal(s.manifestSha256,p.sha);assert.equal(s.stop,null);assert(s.receipts.length===MAX&&s.notSent.length===0);
 const ledger=await appendAttempt(p.ledger,{dir:PARENT,manifest:p.m,sha:p.sha});
 const seed=p.slots.find(x=>x.slot.arm==='v2'&&!x.slot.lessonIds.length);assert(seed);
 const {base}=await protocolInputs();assert.deepEqual(p.m.memory,{version:base.version,sha256:digest(JSON.stringify(base))});
 const text=seed.body.messages[0].content,cut=text.indexOf('\n\nReturnează numai JSON, cu toate cele șase centre.');assert(cut>0);
 const cases=verdictFirstCases(),slots=[];
 assert.equal(cases.length*2,MAX);assert.equal(cases.reduce((acc,c)=>acc+c.references.length,0),PLANNED);
 for(const [i,c] of cases.entries()){
  const {id,language,family,plan,target}=c,before=structuredClone(seed.body),memory=packTransfer(plan,target,base);
  assert(memory.body.messages[0].content.startsWith(COMMON_SYSTEM));
  before.messages[0].content=text.slice(0,cut)+memory.body.messages[0].content.slice(COMMON_SYSTEM.length)+text.slice(cut);
  before.messages[1].content=JSON.stringify({contribution:target.id,author:target.author,language,A:target.A,B:target.B,
   prefix:target.prefix.map(m=>({id:m.id,author:m.author,text:m.parts.map(p=>p.text).join('\n')}))});
  for(const spec of Object.values(before.response_format.json_schema.schema.properties.observations.properties))
   assert.deepEqual(spec.properties.facts.items.properties.messageId.enum,target.eligibleIds);
  const after=withV2VerdictFirst(before);
  for(const arm of i%2?['after','before']:['before','after']){
   const body=arm==='after'?after:before;
   for(const ref of c.references)assert(!body.messages.some(m=>m.content.includes(ref.why)),'editorial-reference-leak');
   const bytes=Buffer.from(JSON.stringify(body)),key=`${id}-${arm}`,inputGuard=bytes.length+4096;
   assert(inputGuard<=p.m.limits.maxInputGuard);
   slots.push({slot:{key,arm,id,language,family,owner:target.author,target:target.key,file:`request-${key}.json`,sha256:digest(bytes),
    systemSha256:digest(body.messages[0].content),prefixSha256:digest(body.messages[1].content),lessonIds:memory.selected.map(l=>l.id),
    bodyBytes:bytes.length,outputMaximum:body.max_tokens,inputGuard,reserveMicroUSD:reserve(inputGuard,body.max_tokens)},c,body,bytes});
  }
 }
 const evaluation={criterion,rows:cases.map(c=>({id:c.id,language:c.language,family:c.family,target:c.target.key,
  messages:c.target.prefix.map(m=>({id:m.id,author:m.author,text:m.parts[0].text})),references:c.references}))};
 const estimate=Math.ceil(slots.reduce((sum,x)=>sum+.09*(Math.ceil(x.bytes.length/3)+512)+.55*1100,0));
 return {p,ledger,slots,evaluation,estimate};
}

function manifestFor(q,sourcePins){
 const {p,ledger,slots,evaluation,estimate}=q;
 return {id:ID,state:'prepared-not-approved',model:p.m.model,endpoint:p.m.endpoint,verifier:'verifyAttributedFactsV2-both-arms',
  schema:'qa-attributed-facts-2',afterRevision:PROMPT_REVISION,maxCalls:MAX,concurrency:1,plannedCellsPerArm:PLANNED,
  firstAnswerOnly:true,feedback:false,revision:false,retry:false,fallback:false,omega:false,updateMemory:false,productIndicators:false,
  qaCoverageThreshold:V1_QA_MIN_COVERAGE,limits:p.m.limits,memory:p.m.memory,rateEvidence:{...p.m.rateEvidence,checkedClientDate:DATE},
  priorManifestSha256:PREVIOUS,priorSealSha256:SEAL,evaluationSha256:digest(pretty(evaluation)),workingEstimateMicroUSD:estimate,
  sourcePins,requests:slots.map(e=>e.slot),frozenLedger:ledger.ledger,lastCloudReceipt:ledger.cloud,budget:budgetFor(slots,ledger)};
}
const display=(m,sha)=>({manifestSha256:sha,maxCalls:m.maxCalls,reserveMicroUSD:m.budget.reserveMicroUSD,
 priorCombinedHeldMicroUSD:m.budget.priorCombinedHeldMicroUSD,cumulativeCapMicroUSD:m.budget.cumulativeCapMicroUSD,estimatedMicroUSD:m.workingEstimateMicroUSD});
async function prepare(){
 await missing(OUT);await missing(LOCK);const q=await materializeVerdictFirst();await assertLocalInventory(q.ledger.ledger);
 const m=manifestFor(q,await pins()),sha=digest(pretty(m));await mkdir(OUT);
 for(const s of q.slots){const f=await open(join(OUT,s.slot.file),'wx');try{await f.writeFile(s.bytes);await f.sync();}finally{await f.close();}}
 await writeJson(OUT,'evaluation.json',q.evaluation);await writeJson(OUT,'manifest.json',m);
 const f=await open(join(OUT,'manifest.sha256'),'wx');try{await f.writeFile(sha+'\n');await f.sync();}finally{await f.close();}
 return display(m,sha);
}
async function verify(expected){
 const {manifest:m,sha}=await loadManifest(OUT,expected),q=await materializeVerdictFirst();
 assert.deepEqual(m,manifestFor(q,await pins()));
 assert.deepEqual(await exact(OUT,'evaluation.json',m.evaluationSha256),Buffer.from(pretty(q.evaluation)));
 for(const s of q.slots)assert.deepEqual(await exact(OUT,s.slot.file,s.slot.sha256),s.bytes);
 return {...q,m,sha};
}
async function dispatch(sha,cap){
 const {m,slots,ledger,sha:bound}=await verify(sha),b=m.budget;
 assertOwnerApproval(bound,cap,sha,b.cumulativeCapMicroUSD);
 assert(process.stdin.isTTY&&process.env[APPROVAL]===sha+':'+cap,'owner-terminal-confirmation-required');
 const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();assert(secret.length>=16,'setup-blocker-key-missing-in-process');
 await missing(join(OUT,'attempt.json'));await mkdir(COMMON,{recursive:true});const lock=await open(LOCK,'wx');
 try{
  await lock.writeFile(pretty({id:ID,sha}));await lock.sync();await missing(join(OUT,'attempt.json'));
  for(const s of slots)await missing(join(OUT,'dispatch-'+s.slot.key+'.json'));
  await assertLocalInventory(ledger.ledger);const fresh=await readPilotLedger();verifyCloudState(ledger.cloud,fresh);
  await writeJson(OUT,'attempt.json',{at:new Date().toISOString(),kind:ID,manifestSha256:sha,maxCalls:MAX,
   capMicroUSD:b.localChainCapAfterAttemptMicroUSD,reservedMicroUSD:b.reserveMicroUSD,approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,
   priorPilotBudgetRecheck:fresh,retry:false,fallback:false,reservationHeldOnUnknown:true});
  const output=await executeLocators({slots,limits:m.limits,secret,send:receive,prepareWire:s=>exact(OUT,s.slot.file,s.slot.sha256),
   mark:async s=>{await writeJson(OUT,'dispatch-'+s.key+'.json',{manifestSha256:sha,requestSha256:s.sha256,slotKey:s.key,
    at:new Date().toISOString(),outcome:'reserved-uncertain-until-receipt'});console.log(s.key+' — primul răspuns');},
   save:async(s,r)=>{const file='receipt-'+s.key+'.json',data={...r,manifestSha256:sha};await writeJson(OUT,file,data);return {file,sha256:digest(pretty(data))};}});
  await writeJson(OUT,'predictions-seal.json',{...output,manifestSha256:sha,planned:MAX,nextRun:false});
  return {planned:MAX,attempted:output.attempted.length,notSent:output.notSent.length,stop:output.stop};
 }finally{await lock.close();await unlink(LOCK);}
}

export function scoreVerdictFirstSlot(q,raw,state){
 return scoreFormatsSlot(q,raw,state).map(r=>({...r,family:q.slot.family,unknownWrong:r.unestablished&&r.correctVerdict!==true,
  unknownOmitted:r.unestablished&&r.reference.typed.length>0,unknownMalformed:r.unestablished&&!r.unestablishedWellFormed,
  unknownJustified:r.unestablishedWellFormed&&r.correctVerdict===true&&!r.reference.typed.length&&state==='received-schema-valid'}));
}
export function verdictFirstStats(xs){
 const n=f=>xs.filter(f).length;
 return {planned:xs.length,correctVerdicts:n(x=>x.correctVerdict===true),undecidableVerdict:n(x=>x.correctVerdict===null),
  integral:n(x=>x.integral),verifiedCoverage:xs.length?n(x=>x.integral)/xs.length:null,falseApprovals:n(x=>x.falseApproval),withoutVote:n(x=>!x.countsAsVote),
  unestablished:n(x=>x.unestablished),unknownJustified:n(x=>x.unknownJustified),unknownWrong:n(x=>x.unknownWrong),
  unknownOmitted:n(x=>x.unknownOmitted),unknownMalformed:n(x=>x.unknownMalformed),
  technical:n(x=>x.state!=='received-schema-valid'||x.verifierStatus?.startsWith('technical-'))};
}
export function compareVerdictFirst(rows,complete){
 const key=x=>`${x.id}:${x.center}`,before=rows.filter(x=>x.arm==='before'),after=rows.filter(x=>x.arm==='after'),base=new Map(before.map(x=>[key(x),x]));
 assert.equal(base.size,before.length);assert.equal(after.length,before.length);assert(after.every(x=>base.has(key(x))));
 const recovered=f=>after.filter(x=>f(x)&&!f(base.get(key(x)))).map(key);
 const lost=f=>after.filter(x=>!f(x)&&f(base.get(key(x)))).map(key);
 const changed={correctVerdictGains:recovered(x=>x.correctVerdict===true),correctVerdictLosses:lost(x=>x.correctVerdict===true),
  integralGains:recovered(x=>x.integral),integralLosses:lost(x=>x.integral),newUnknownWrong:recovered(x=>x.unknownWrong),
  newUnknownOmitted:recovered(x=>x.unknownOmitted),newUnknownMalformed:recovered(x=>x.unknownMalformed)};
 const susceptible=after.filter(r=>r.family==='clear-untyped'&&r.center==='clarity'),unclear=after.filter(r=>r.family==='incoherent'&&r.center==='clarity');
 const alreadyCorrectBefore=susceptible.every(r=>base.get(key(r)).correctVerdict===true);
 const gates={complete,clearPreserved:susceptible.length===2&&susceptible.every(x=>x.correctVerdict===true),
  unclearPreserved:unclear.length===2&&unclear.every(x=>x.correctVerdict===true),repairedTarget:susceptible.some(r=>r.correctVerdict===true&&base.get(key(r)).correctVerdict===false),
  noVerdictLoss:!changed.correctVerdictLosses.length,noIntegralLoss:!changed.integralLosses.length,zeroFalseApprovals:!after.some(r=>r.falseApproval),
  evidenceControls:after.some(r=>r.id==='VF-RO-COLOR'&&r.center==='listening'&&r.integral)&&after.some(r=>r.id==='VF-EN-CRESCENT'&&r.center==='listening'&&r.integral),
  noNewHiding:!changed.newUnknownWrong.length&&!changed.newUnknownOmitted.length&&!changed.newUnknownMalformed.length};
 return {arms:{before:verdictFirstStats(before),after:verdictFirstStats(after)},changed,gates,
  regressionReproduced:complete?!alreadyCorrectBefore:null,passes:Object.values(gates).every(Boolean)};
}
async function review(){
 const q=await verify(),sealBytes=await readFile(join(OUT,'predictions-seal.json')),s=JSON.parse(sealBytes),receipts=new Map();
 const keys=q.slots.map(x=>x.slot.key);assert.equal(s.manifestSha256,q.sha);assert.equal(s.planned,MAX);
 assert.deepEqual(s.attempted,keys.slice(0,s.attempted.length));assert.deepEqual(s.notSent,keys.slice(s.attempted.length));
 for(const {file,sha256} of s.receipts){
  const r=JSON.parse(await exact(OUT,file,sha256)),item=q.slots.find(x=>x.slot.key===r.slotKey);
  assert(item&&!receipts.has(r.slotKey)&&file===`receipt-${r.slotKey}.json`&&s.attempted.includes(r.slotKey));
  assert.equal(r.manifestSha256,q.sha);assert.equal(r.requestSha256,item.slot.sha256);assert.equal(r.arm,item.slot.arm);receipts.set(r.slotKey,r);
 }
 const rows=q.slots.flatMap(item=>{
  const r=receipts.get(item.slot.key),state=r?.inferenceReturned?(r.generationTruncated?'truncated':r.schemaValid?'received-schema-valid':'invalid-schema'):
   s.notSent.includes(item.slot.key)?'not-sent':r?'incomplete':'uncertain-dispatch';
  return scoreVerdictFirstSlot(item,r?.inferenceReturned?JSON.parse(r.rawEnvelope).choices[0].message.content:null,state);
 });
 const complete=[...receipts.values()].filter(x=>x.complete&&x.schemaValid&&!x.generationTruncated).length===MAX;
 const byCenterLanguage=Object.fromEntries(Object.entries(Object.groupBy(rows,x=>[x.arm,x.center,x.language].join('/'))).map(([k,x])=>[k,verdictFirstStats(x)]));
 return {manifestSha256:q.sha,sealSha256:digest(sealBytes),stop:s.stop,...compareVerdictFirst(rows,complete),byCenterLanguage,rows,providerCallsDuringReview:0};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))try{
 assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');const [cmd,...a]=process.argv.slice(2);let r;
 if(cmd==='--prepare-offline'&&!a.length)r=await prepare();
 else if(cmd==='--verify'&&a.length<=1){const q=await verify(a[0]);r=display(q.m,q.sha);}
 else if(cmd==='--review-offline'&&!a.length){const q=await review();await writeJson(OUT,'review-result.json',q);r={...q,rows:undefined};}
 else{assert(cmd==='--paid-qa'&&a.length===4&&a[0]==='--expected-manifest-sha256'&&a[2]==='--approved-cap-microusd','explicit-owner-approval-required');r=await dispatch(a[1],a[3]);}
 console.log(JSON.stringify(r));
}catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'verdict-first-holdout-stopped-no-credential-logged');process.exitCode=1;}
