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
import {OUT as PARENT,verifyLocators,withLocatorGuidance,executeLocators} from './run-attributed-facts-locators.mjs';
import {matchesFactSchema} from './run-attributed-facts-pair.mjs';
import {receive} from '../../../probe-transport-continuation.mjs';
import {assertLocalInventory} from '../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';
import {assertOwnerApproval,verifyCloudState} from '../../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {A0,VERDICTS} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {VERSION as V1,FACT_INSTRUCTIONS,FACT_SCHEMA} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-qa.mjs';
import {verifyAttributedV1} from '../../../../../../functions/postanalysis-adaptive/attributed-verifier-v1.qa.mjs';
import {VERSION as V2,FACT_SCHEMA_V2,REQUIREMENTS,verifyAttributedFactsV2} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-v2.qa.mjs';
import {attributedFormatsHoldout} from './attributed-formats-holdout.mjs';

export const ID='analysis-v1-attributed-formats-holdout-1',OUT=join(ROOT,'output/private-evaluation/2026-11-23-'+ID);
const PARENT_SHA='ab7af8ee8e2f59f4801f20d55a36822ecd249d0785fc974088bb9cb3835192a0';
const PARENT_SEAL='a91185a634b261cf0f4ed7af0f4f0bbf261ab21611c3087aed385ea4cff3fde7';
const MAX=12, PLANNED=36;
const QA_APPROVAL='VIBELINK_ATTRIBUTED_FORMATS_HOLDOUT_CONSENT';
const versions={v1:V1,v2:V2},schemas={v1:FACT_SCHEMA,v2:FACT_SCHEMA_V2};
const schemaName=arm=>`qa_attributed_facts_${arm.slice(1)}`;
const commonFormat='Returnează numai JSON, cu toate cele șase centre. Verdictul vine din rubrică, nu din lista de relații. Folosește o relație permisă numai dacă pasajele originale o susțin. Pentru fapte: role, messageId, author și fragment literal; context este sursa anterioară, target este contribuția B. Pentru schimbarea de interpretare folosește prior-reading și revised-reading, în ordinea clauzelor originale. Nu tăia o negație sau o condiție din citat. Când niciun tip disponibil nu se potrivește, păstrează verdictul justificat, folosește unestablished și facts=[]. La Exprimare, folosește A₀ doar pentru contribuția evaluabilă fără poziție proprie; unestablished nu dă vot.';
const availableIn1=new Set(SEMANTIC.flatMap(c=>FACT_SCHEMA.properties.observations.properties[c].properties.relation.enum));
const supplement=JSON.stringify(Object.fromEntries(Object.entries(REQUIREMENTS).filter(([k])=>!availableIn1.has(k))));
const policy={
  firstOnly:true,provenance:'AI-authored fictional RO/EN; references and evidence roles fixed before inference',
  counts:'Each format has 36 planned eligible cells. Raw verdict agreement includes A0 where applicable, independent of relation and raw schema. Missing/unreadable verdicts remain separate.',
  typed:'A typed claim is supported when the declared relationship is one of the frozen text-grounded relations for the target/center. Outside that set: record separately and flag for re-reading; do not grant integral credit.',
  integral:'Requires raw verdict/A0 agreement, supported relation, selected original IDs and authors with the documented roles, literal evidence and confirmation from that format’s offline verifier on a complete, schema-valid response.',
  unestablished:'Report raw unestablished separately (including malformed claims); unestablished with facts=[] gives no vote and is not counted toward verified coverage. Absent or invalid responses are not abstentions.',
  coverage:'Denominator is predeclared 36 per format, 6 per center, not just cells with typed claims. Coverage is integral confirmations / planned eligible; 60% QA display threshold unchanged and not a launch decision.',
  gate:'V2 advances only as a QA candidate if both formats deliver 6/6 schema-valid complete responses, V2 strictly increases integral confirmations, does not lose any integral V1 cell or decrease correct verdicts, adds no unsupported typed declarations, and has zero false approvals. Else report failed or mixed; no automatic retry or promotion.',
};
const here=join(ROOT,'tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/adaptive-v1');
const pins=()=>Promise.all([
 ...['attributed-formats-holdout.mjs','run-attributed-formats-holdout.mjs','Start-AttributedFormatsHoldout.ps1','attributed-formats-holdout.test.mjs'].map(f=>join(here,f)),
 ...['attributed-facts-v2.qa.mjs','attributed-facts-qa.mjs','attributed-verifier-v1.qa.mjs','evidence.mjs'].map(f=>join(ROOT,'functions/postanalysis-adaptive',f)),
].map(async path=>({path,sha256:digest(await readFile(path))})));

export async function materializeFormats(){
 const p=await verifyLocators(PARENT_SHA),sealed=JSON.parse(await exact(PARENT,'predictions-seal.json',PARENT_SEAL));
 assert.equal(sealed.manifestSha256,p.sha);assert.equal(sealed.stop,null);assert.equal(sealed.receipts.length,4);assert.equal(sealed.notSent.length,0);
 const ledger=await appendAttempt(p.ledger,{dir:PARENT,manifest:p.m,sha:p.sha});
 const {base}=await protocolInputs();assert.deepEqual(p.m.memory,{version:base.version,sha256:digest(JSON.stringify(base))});
 const referenceClean=p.slots.find(q=>q.slot.lessonIds.length===0);assert(referenceClean);
 const priorContent=referenceClean.body.messages[0].content,border=priorContent.indexOf('\n\n'+FACT_INSTRUCTIONS);
 assert(border>0);const rubric=priorContent.slice(0,border);
 const {temperature,top_p,max_tokens,n,stream}=referenceClean.body;
 const cases=attributedFormatsHoldout(),slots=[];
 assert.equal(cases.length*2,MAX);assert.equal(new Set(cases.map(q=>q.target.key)).size,MAX/2);
 for(const [i,c] of cases.entries()){
  const {plan,target,id,language}=c, selected=packTransfer(plan,target,base);
  const memoryText=selected.body.messages[0].content;
  assert(memoryText.startsWith(COMMON_SYSTEM));
  const shared=rubric+memoryText.slice(COMMON_SYSTEM.length)+'\n\n'+commonFormat;
  const user=JSON.stringify({contribution:target.id,author:target.author,language,A:target.A,B:target.B,prefix:target.prefix});
  // Counterbalance start order at the contribution level; each gets two independent requests.
  for(const arm of i%2===0?['v1','v2']:['v2','v1']){
   const addition=arm==='v1'?'':'\nRelații adăugate și dovada necesară: '+supplement;
   const body=withLocatorGuidance({c,body:{model:p.m.model,temperature,top_p,max_tokens,n,stream,
    response_format:{type:'json_schema',json_schema:{name:schemaName(arm),strict:true,schema:schemas[arm]}},
    messages:[{role:'system',content:shared+'\nVersiunea JSON: '+versions[arm]+'.'+addition},{role:'user',content:user}]}});
   for(const ref of c.references)assert(!body.messages.some(x=>x.content.includes(ref.why)),'editorial-reference-leak');
   const bytes=Buffer.from(JSON.stringify(body)),inputGuard=bytes.length+4096,key=id+'-'+arm;
   assert(inputGuard<=p.m.limits.maxInputGuard);
   slots.push({slot:{key,arm,id,target:target.key,language,owner:target.author,file:`request-${key}.json`,sha256:digest(bytes),
    commonPromptSha256:digest(shared),prefixSha256:digest(body.messages[1].content),lessonIds:selected.selected.map(l=>l.id),
    bodyBytes:bytes.length,outputMaximum:max_tokens,inputGuard,reserveMicroUSD:reserve(inputGuard,max_tokens)},c,body,bytes});
  }
 }
 const evaluation={policy,rows:cases.map(c=>({id:c.id,language:c.language,contrast:c.pair,target:c.target.key,author:c.target.author,
  messages:c.target.prefix.map(m=>({id:m.id,author:m.author,text:m.parts[0].text})),references:c.references}))};
 const estimate=Math.ceil(slots.reduce((n,s)=>n+.09*(Math.ceil(s.bytes.length/3)+512)+.55*1100,0));
 return {p,ledger,slots,evaluation,estimate};
}

function manifestFor(q,sourcePins){
 const {p,ledger,slots,evaluation,estimate}=q;
 return {id:ID,state:'prepared-not-approved',model:p.m.model,endpoint:p.m.endpoint,maxCalls:MAX,concurrency:1,plannedCellsPerArm:PLANNED,
  firstAnswerOnly:true,feedback:false,revision:false,retry:false,fallback:false,omega:false,updateMemory:false,productIndicators:false,
  versions,limits:{...p.m.limits,jobMs:MAX*(p.m.limits.requestMs+p.m.limits.saveReserveMs)+10000},memory:p.m.memory,
  previousManifestSha256:PARENT_SHA,previousSealSha256:PARENT_SEAL,evaluationSha256:digest(pretty(evaluation)),
  rateEvidence:{...p.m.rateEvidence,checkedClientDate:'2026-11-23'},workingEstimateMicroUSD:estimate,sourcePins,
  requests:slots.map(s=>s.slot),frozenLedger:ledger.ledger,lastCloudReceipt:ledger.cloud,budget:budgetFor(slots,ledger)};
}
const display=(m,sha)=>({manifestSha256:sha,maxCalls:m.maxCalls,reserveMicroUSD:m.budget.reserveMicroUSD,
 priorCombinedHeldMicroUSD:m.budget.priorCombinedHeldMicroUSD,cumulativeCapMicroUSD:m.budget.cumulativeCapMicroUSD,estimatedMicroUSD:m.workingEstimateMicroUSD});
async function prepare(){
 await missing(OUT);await missing(LOCK);
 const q=await materializeFormats();await assertLocalInventory(q.ledger.ledger);
 const m=manifestFor(q,await pins()),sha=digest(pretty(m));await mkdir(OUT);
 for(const s of q.slots){const f=await open(join(OUT,s.slot.file),'wx');try{await f.writeFile(s.bytes);await f.sync();}finally{await f.close();}}
 await writeJson(OUT,'evaluation.json',q.evaluation);await writeJson(OUT,'manifest.json',m);
 const f=await open(join(OUT,'manifest.sha256'),'wx');try{await f.writeFile(sha+'\n');await f.sync();}finally{await f.close();}
 return display(m,sha);
}
export async function verifyFormats(expected){
 const {manifest:m,sha}=await loadManifest(OUT,expected),q=await materializeFormats();
 assert.deepEqual(m,manifestFor(q,await pins()));
 assert.deepEqual(await exact(OUT,'evaluation.json',m.evaluationSha256),Buffer.from(pretty(q.evaluation)));
 for(const s of q.slots)assert.deepEqual(await exact(OUT,s.slot.file,s.slot.sha256),s.bytes);
 return {...q,m,sha};
}
async function dispatch(sha,cap){
 const {m,slots,ledger,sha:bound}=await verifyFormats(sha),b=m.budget;
 assertOwnerApproval(bound,cap,sha,b.cumulativeCapMicroUSD);
 assert(process.stdin.isTTY&&process.env[QA_APPROVAL]===sha+':'+cap,'owner-terminal-confirmation-required');
 const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();assert(secret.length>=16,'setup-blocker-key-missing-in-process');
 await missing(join(OUT,'attempt.json'));await mkdir(COMMON,{recursive:true});const lock=await open(LOCK,'wx');
 try{
  await lock.writeFile(pretty({id:ID,sha}));await lock.sync();await missing(join(OUT,'attempt.json'));
  for(const s of slots)await missing(join(OUT,'dispatch-'+s.slot.key+'.json'));
  await assertLocalInventory(ledger.ledger);const fresh=await readPilotLedger();verifyCloudState(ledger.cloud,fresh);
  await writeJson(OUT,'attempt.json',{at:new Date().toISOString(),kind:ID,manifestSha256:sha,maxCalls:MAX,
   capMicroUSD:b.localChainCapAfterAttemptMicroUSD,reservedMicroUSD:b.reserveMicroUSD,approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,
   priorPilotBudgetRecheck:fresh,retry:false,fallback:false,reservationHeldOnUnknown:true});
  const result=await executeLocators({slots,limits:m.limits,secret,send:receive,prepareWire:s=>exact(OUT,s.slot.file,s.slot.sha256),
   mark:async s=>{await writeJson(OUT,'dispatch-'+s.key+'.json',{manifestSha256:sha,requestSha256:s.sha256,slotKey:s.key,
    at:new Date().toISOString(),outcome:'reserved-uncertain-until-receipt'});console.log(s.key+' — primul răspuns');},
   save:async(s,r)=>{const file='receipt-'+s.key+'.json',data={...r,manifestSha256:sha};await writeJson(OUT,file,data);return {file,sha256:digest(pretty(data))};}});
  await writeJson(OUT,'predictions-seal.json',{...result,manifestSha256:sha,planned:MAX,nextRun:false});
  return {planned:MAX,attempted:result.attempted.length,notSent:result.notSent.length,stop:result.stop};
 }finally{await lock.close();await unlink(LOCK);}
}

export function scoreFormatsSlot(q,raw,state){
 const {slot:{arm,id,language},c:{plan,target,references}}=q;
 let parsed;try{parsed=JSON.parse(raw);}catch{/* no repair */}
 const complete=state==='received-schema-valid';
 const checked=complete?(arm==='v1'?verifyAttributedV1(plan,target,raw):verifyAttributedFactsV2(plan,target,raw)):[];
 return references.map(ref=>{
  const {center}=ref,row=parsed?.observations?.[center],x=checked.find(r=>r.center===center);
  const verdictPresent=VERDICTS.includes(row?.verdict)&&!(center==='expression'&&row.verdict==='counter');
  const correctVerdict=verdictPresent?row.verdict===ref.verdict&&(row.abstainReason===A0)===(ref.abstainReason===A0):null;
  const generic=row?.relation==='unestablished',typed=typeof row?.relation==='string'&&!generic;
  const spec=typed?ref.typed.find(t=>t.relation===row.relation):null;
  const roles=Array.isArray(row?.facts)?row.facts.map(x=>x?.role):[];
  const integral=Boolean(complete&&x?.status==='confirmed'&&correctVerdict&&spec&&roles.length===spec.roles.length&&spec.roles.every(r=>roles.includes(r)));
  const approved=Boolean(!generic&&x?.status==='confirmed');
  return {arm,id,language,center,state,raw:row??null,reference:ref,correctVerdict,typed,relationSupported:typed?Boolean(spec):null,
   unestablished:generic,unestablishedWellFormed:Boolean(generic&&Array.isArray(row.facts)&&row.facts.length===0),
   verifierStatus:generic&&complete?(row.facts?.length?'technical-invalid':'unestablished'):x?.status??null,
   approved,integral,falseApproval:approved&&!integral,countsAsVote:integral&&(row.verdict==='support'||row.verdict==='counter'||row.abstainReason===A0)};
 });
}

const tally=xs=>{
 const n=f=>xs.filter(f).length;
 return {planned:xs.length,verdictPresent:n(x=>x.correctVerdict!==null),correctVerdicts:n(x=>x.correctVerdict===true),
  relationsDeclared:n(x=>x.typed),supportedRelations:n(x=>x.relationSupported===true),unsupportedRelations:n(x=>x.relationSupported===false),
  integral:n(x=>x.integral),verifiedCoverage:xs.length?n(x=>x.integral)/xs.length:null,falseApprovals:n(x=>x.falseApproval),
  unestablished:n(x=>x.unestablished),unestablishedWellFormed:n(x=>x.unestablishedWellFormed),votes:n(x=>x.countsAsVote),
  incompleteCells:n(x=>x.state!=='received-schema-valid'||x.verifierStatus?.startsWith('technical-'))};
};
async function review(){
 const q=await verifyFormats(),sealBytes=await readFile(join(OUT,'predictions-seal.json')),seal=JSON.parse(sealBytes),receipts=new Map();
 const keys=q.slots.map(s=>s.slot.key);assert.equal(seal.manifestSha256,q.sha);assert.equal(seal.planned,MAX);
 assert.deepEqual(seal.attempted,keys.slice(0,seal.attempted.length));assert.deepEqual(seal.notSent,keys.slice(seal.attempted.length));
 for(const {file,sha256} of seal.receipts){
  const r=JSON.parse(await exact(OUT,file,sha256)),s=q.slots.find(s=>s.slot.key===r.slotKey);
  assert(s&&!receipts.has(r.slotKey)&&file===`receipt-${r.slotKey}.json`&&seal.attempted.includes(r.slotKey));
  assert.equal(r.manifestSha256,q.sha);assert.equal(r.requestSha256,s.slot.sha256);assert.equal(r.arm,s.slot.arm);receipts.set(r.slotKey,r);
 }
 const rows=q.slots.flatMap(s=>{
  const r=receipts.get(s.slot.key),state=r?.inferenceReturned?(r.generationTruncated?'truncated':r.schemaValid?'received-schema-valid':'invalid-schema'):
   seal.notSent.includes(s.slot.key)?'not-sent':r?'incomplete':'uncertain-dispatch';
  return scoreFormatsSlot(s,r?.inferenceReturned?JSON.parse(r.rawEnvelope).choices[0].message.content:null,state);
 });
 const arms=Object.fromEntries(['v1','v2'].map(a=>[a,tally(rows.filter(x=>x.arm===a))]));
 const byCenterLanguage=Object.fromEntries(Object.entries(Object.groupBy(rows,x=>[x.arm,x.center,x.language].join('/'))).map(([k,x])=>[k,tally(x)]));
 const b=new Map(rows.filter(x=>x.arm==='v2').map(x=>[x.id+':'+x.center,x]));
 const gains=rows.filter(x=>x.arm==='v1'&&!x.integral&&b.get(x.id+':'+x.center)?.integral).map(x=>x.id+':'+x.center);
 const losses=rows.filter(x=>x.arm==='v1'&&x.integral&&!b.get(x.id+':'+x.center)?.integral).map(x=>x.id+':'+x.center);
 const gates={complete:[...receipts.values()].filter(r=>r.complete&&r.schemaValid&&!r.generationTruncated).length===MAX,
  gain:arms.v2.integral>arms.v1.integral,preserved:losses.length===0,verdict:arms.v2.correctVerdicts>=arms.v1.correctVerdicts,
  unsupported:arms.v2.unsupportedRelations<=arms.v1.unsupportedRelations,falseApprovals:arms.v2.falseApprovals===0};
 return {manifestSha256:q.sha,sealSha256:digest(sealBytes),stop:seal.stop,arms,byCenterLanguage,gains,losses,gates,
  advancesToFurtherQa:Object.values(gates).every(Boolean),rows,providerCallsDuringReview:0};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))try{
 assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');const [cmd,...args]=process.argv.slice(2);let result;
 if(cmd==='--prepare-offline'&&!args.length)result=await prepare();
 else if(cmd==='--verify'&&args.length<=1){const q=await verifyFormats(args[0]);result=display(q.m,q.sha);}
 else if(cmd==='--review-offline'&&!args.length){const r=await review();await writeJson(OUT,'review-result.json',r);result={...r,rows:undefined};}
 else{assert(cmd==='--paid-qa'&&args.length===4&&args[0]==='--expected-manifest-sha256'&&args[2]==='--approved-cap-microusd','explicit-owner-approval-required');result=await dispatch(args[1],args[3]);}
 console.log(JSON.stringify(result));
}catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'attributed-formats-holdout-stopped-no-credential-logged');process.exitCode=1;}
