// Explicitly started fictional QA. No production exports, retry or model fallback.
import {readFile,writeFile,mkdir,readdir,unlink,rename} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {VERSION,MODEL,CENTERS,PROMPT,digest,buildConversation,schemaFor,validateV3,presentation} from './contract-v3.mjs';
import {DECISIONS} from './contract-v2.mjs';
import {verify as verifyV2,budgetFrom,V1,RUN as V2,errorPolicy} from './batch-v2.mjs';
import {referenceMetrics} from './report-v2.mjs';
import {deriveStructuralObservations} from '../../../frontend/analysis/structural-observations.mjs';
export const RUN=resolve('output/private-evaluation/2026-10-30-deepinfra-postanalysis-3');
const COMMON=resolve('output/private-evaluation/deepinfra-qa-budget-1');
const ROOT='tools/qa/deepinfra-postanalysis/';
const CODE=['contract-v3.mjs','batch-v3.mjs','test-v3.mjs'].map(p=>ROOT+p);
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const text=x=>JSON.stringify(x,null,2)+'\n';
const exclusive=(p,x)=>writeFile(p,text(x),{flag:'wx'});
const names=async p=>readdir(p).catch(e=>{if(e.code==='ENOENT')return[];throw e;});
const records=async(p,prefix)=>Promise.all((await names(p)).filter(n=>n.startsWith(prefix)&&n.endsWith('.json')).sort().map(n=>json(join(p,n))));
const bytes=x=>Buffer.byteLength(typeof x==='string'?x:JSON.stringify(x),'utf8');
export function reserveUSD(inputUpper,outputMaximum){
 assert(Number.isSafeInteger(inputUpper)&&inputUpper>0&&Number.isSafeInteger(outputMaximum)&&outputMaximum>0);
 return Math.ceil(1.25*(inputUpper*.10+outputMaximum*.32))/1e6;
}
export function bodyFor(job){return{model:MODEL,messages:[{role:'system',content:PROMPT},{role:'user',content:JSON.stringify(job.payload)}],
 temperature:0,top_p:1,max_tokens:job.outputMaximum,n:1,stream:false,
 response_format:{type:'json_schema',json_schema:{name:'vibelink_evidence_3',strict:true,schema:job.schema}}};}
export async function budget(){
 const old=budgetFrom(await Promise.all([V1,V2].map(async p=>({attempts:await records(p,'attempt-'),results:await records(p,'result-')}))));
 const attempts=await records(RUN,'attempt-'),results=await records(RUN,'result-');let extra=0,known=0,unknown=0;
 for(const a of attempts){const cost=results.find(r=>r.id===a.id)?.provider?.costUSD;
  extra+=Math.max(Math.round(a.reservedUSD*1e6),Math.ceil((cost??0)*1e6));
  if(Number.isFinite(cost))known+=cost;else unknown++;}
 return{capUSD:1,priorReservedUSD:old.reservedUSD,reservedUSD:(old.reservedMicroUSD+extra)/1e6,
  knownCostUSD:old.knownCostUSD+known,unknownCostAttempts:old.unknownCostAttempts+unknown,
  remainingUSD:(1000000-old.reservedMicroUSD-extra)/1e6};
}
export async function prepare(){
 await verifyV2();assert.equal((await names(RUN)).length,0,'v3-no-overwrite');
 const corpus=await json(ROOT+'corpus-v3.json');assert.equal(corpus.conversations.length,12);
 const conversations=[],references=[],jobs=[];
 for(const item of corpus.conversations){
  const source={schemaVersion:1,id:item.id,language:item.language,owner:'P1',messages:item.rows.map((r,i)=>({id:'m'+i,author:i%2?'P2':'P1',text:r[0],sentAtMs:1800000000000+i*17000+(i%3)*1000}))};
  const built=buildConversation(source);conversations.push({id:item.id,language:item.language,cohort:item.cohort,context:item.context,source,built,
   independentFamily:item.id,timestampProvenance:'synthetic-send-times-not-real-session',checkpoints:['t1','t3','t6','t9']});
  for(const [i,row]of item.rows.entries())for(const [k,center]of CENTERS.entries()){
   assert(/^[SCNUGI]{6}$/.test(row[1])&&row[2].length===6&&row[2].every(s=>typeof s==='string'&&s.trim()),'annotation-shape');
   const decision=corpus.codebook[row[1][k]],[label,reason]=DECISIONS[decision];assert(center!=='expression'||label!=='counter');
   const t=built.targets[i],ids=label==='abstain'?[]:[...t.B,...(['continuity','listening','repair'].includes(center)?t.A:[]),...(row[3]?.[center]??[]).map(j=>source.messages[j].id)];
   references.push({id:item.id+':'+t.id+':'+center,conversationId:item.id,targetId:t.id,author:t.author,language:item.language,
    cohort:item.cohort,dimension:center,label,reason,rationale:row[2][k],evidenceIds:[...new Set(ids)],
    contextRequired:!!row[3]?.[center],provenance:'AI-authored-reference-fixed-before-predictions-not-independent-human',developmentOnly:true});
  }
  const plan=(targets,index)=>{
   const end=Math.max(...targets.map(t=>Number(t.id.slice(1)))),visible=new Set(built.targets.slice(0,end+1).flatMap(t=>t.B));
   const payload={version:VERSION,conversation_id:item.id,language:item.language,snapshot:built.snapshot,
    targets,messages:built.messages.filter(m=>visible.has(m.id)),history_omitted:[],scope:'All assigned turns, both authors; later turns in the request are ineligible for earlier targets.'};
   const schema=schemaFor(payload);
   // Neutral, deliberately verbose six-center output prototype, NOT reference labels/text.
   const prototype={targets:targets.map(t=>({id:t.id,centers:Object.fromEntries(CENTERS.map(c=>[c,{decision:'support_observed',
    reflection:item.language==='ro'?'Observație contextuală justificată prin contribuția autorului și informația relevantă disponibilă.':'A contextual observation justified by the author contribution and the relevant available information.',
    evidence:[...t.A,...t.B].flatMap(id=>built.segments.filter(s=>s.messageId===id).map(s=>s.id)).slice(0,6),missing:''}]))}))};
   const prototypeBytes=bytes(prototype),estimatedOutputTokens=Math.ceil(prototypeBytes/2*1.5+256);
   const outputMaximum=[4096,8192,16384].find(n=>n>=estimatedOutputTokens);
   if(!outputMaximum){assert(targets.length>1,'single-turn-output-too-large');const cut=Math.ceil(targets.length/2);plan(targets.slice(0,cut),index+'a');plan(targets.slice(cut),index+'b');return;}
   const job={id:item.id+'-'+index,conversationId:item.id,payload,schema,prototypeBytes,estimatedOutputTokens,
    estimateMethod:'Neutral JSON UTF8 bytes / 2, times 1.5, plus 256; heuristic, NOT a tokenizer count or completion guarantee.',outputMaximum,timeoutMs:300000};
   job.inputUpper=bytes({messages:bodyFor(job).messages,schema})+4096;
   assert(job.inputUpper+outputMaximum<=131072,'input-context-envelope-incompatible');
   job.reservedUSD=reserveUSD(job.inputUpper,outputMaximum);job.requestDigest=digest(JSON.stringify(bodyFor(job)));jobs.push(job);
  };
  plan(built.targets,'whole');
 }
 assert.equal(references.length,720);assert(jobs.length<=24,'split-exceeds-planned-envelope');
 for(const c of conversations){const owned=jobs.filter(j=>j.conversationId===c.id).flatMap(j=>j.payload.targets.map(t=>t.id));assert.deepEqual(owned,c.built.targets.map(t=>t.id));}
 const b=await budget(),additional=jobs.reduce((n,j)=>n+Math.round(j.reservedUSD*1e6),0)/1e6;
 assert(b.reservedUSD+additional<=1,'manifest-over-common-cap');
 const protocol={version:VERSION,model:MODEL,serial:true,retries:0,repair:false,paidSummaryCalls:0,
  productScoresEnabled:false,trainingCalls:0,deploy:false,realConversations:false,
  references:'AI authorship, owner-authorized QA, no independent human validation or automatic gold revisions',
  incomplete:'Keep raw; all cells in that response unavailable for presentation; retain readable labels diagnostically; continue next planned job without continuation.',
  errors:'Complete invalid or semantically wrong continues; auth/billing/schema/rate-limit/integrity/usage stops; two consecutive transient failures stop.',
  pricing:{inputPerMillionUSD:.10,outputPerMillionUSD:.32,source:'https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo',checked:'2026-10-30',reserveMargin:1.25},
  budget:{prior:b,additionalReservationUSD:additional,maximumCombinedReservationUSD:b.reservedUSD+additional},
  scope:{conversations:12,families:12,ro:6,en:6,main:8,challenge:4,turns:120,judgments:720,checkpointTargets:48,
   supportedModes:'Fictional two-participant text chats across informal, planning, opinion and Discovery contexts; groups and real traffic distribution unverified.'},
  criteria:{mechanics:'Every planned cell gets a disposition; only complete, individually valid cells enter presentation; zero admitted foreign/future/corrupt locators or duplicate keys.',
   semantics:'Report existing per-class/RO/EN metrics unchanged; reference agreement is not independent semantic validation. Evidence and explanations require documented postprediction review.',
   performance:'Measure per-request and whole-conversation duration and cost; no live-usability acceptance or invented latency target.'}};
 await mkdir(RUN,{recursive:true});
 const outputs={'conversations.json':conversations,'references.json':references,'jobs.json':jobs,'protocol.json':protocol,'prompt.txt':PROMPT};
 const artifacts=[];for(const [name,value]of Object.entries(outputs)){const s=typeof value==='string'?value:text(value);await writeFile(join(RUN,name),s,{flag:'wx'});artifacts.push({path:name,sha256:digest(s)});}
 const code=[];for(const p of [...CODE,ROOT+'corpus-v3.json'])code.push({path:p,sha256:digest(await readFile(p))});
 await exclusive(join(RUN,'lock.json'),{version:VERSION,artifacts,code,priorResultHash:digest(await readFile(join(V2,'results.json')))});
 return verify();
}
export async function verify(){
 await verifyV2();const lock=await json(join(RUN,'lock.json'));assert.equal(lock.version,VERSION);
 for(const a of lock.artifacts)assert.equal(digest(await readFile(join(RUN,a.path))),a.sha256,'frozen-artifact:'+a.path);
 for(const c of lock.code)assert.equal(digest(await readFile(c.path)),c.sha256,'frozen-code:'+c.path);
 assert.equal(digest(await readFile(join(V2,'results.json'))),lock.priorResultHash);
 return{jobs:await json(join(RUN,'jobs.json')),conversations:await json(join(RUN,'conversations.json')),references:await json(join(RUN,'references.json')),protocol:await json(join(RUN,'protocol.json'))};
}
export async function dispatch(job,key,{fetchImpl=globalThis.fetch,signal}={}){
 assert(key,'setup-blocker-key-missing-in-this-process');assert.equal(digest(JSON.stringify(bodyFor(job))),job.requestDigest,'request-integrity');
 const ctrl=new AbortController(),abort=()=>ctrl.abort();if(signal?.aborted)throw Error('cancelled-before-dispatch');signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,job.timeoutMs),start=performance.now();
 try{const r=await fetchImpl('https://api.deepinfra.com/v1/openai/chat/completions',{method:'POST',redirect:'error',signal:ctrl.signal,
   headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(bodyFor(job))});
  const headersMs=performance.now()-start;if(!r.ok)throw Error('provider-http-'+r.status);
  const raw=await r.text();if(bytes(raw)>2097152)throw Error('provider-response-too-large');let envelope;
  try{envelope=JSON.parse(raw);}catch{throw Error('provider-invalid-envelope');}
  if(envelope.model!==MODEL)throw Error('provider-model-mismatch');const u=envelope.usage,c=envelope.choices?.[0];
  if(!Number.isSafeInteger(u?.prompt_tokens)||u.prompt_tokens<0||!Number.isSafeInteger(u?.completion_tokens)||u.completion_tokens<0)throw Error('provider-usage-unavailable');
  return{status:c?.finish_reason==='stop'&&typeof c?.message?.content==='string'?'complete':'incomplete',text:c?.message?.content??null,
   model:envelope.model,finishReason:c?.finish_reason??null,usage:{input:u.prompt_tokens,output:u.completion_tokens},
   costUSD:(u.prompt_tokens*.10+u.completion_tokens*.32)/1e6,usageWithinGuard:u.prompt_tokens<=job.inputUpper&&u.completion_tokens<=job.outputMaximum,
   timing:{headersMs,completeMs:performance.now()-start,firstContentMs:null}};
 }catch(e){if(/^provider-/.test(e.message))throw e;throw Error(ctrl.signal.aborted?'aborted-or-timeout-charge-uncertain':'transport-failed-charge-uncertain');}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
export function report(frozen,results,attempts,b){
 const cells=[],byConversation=[];
 for(const c of frozen.conversations){const own=results.filter(r=>r.conversationId===c.id),received=own.flatMap(r=>r.validation?.cells??[]);
  const seen=new Set();for(const x of received){const key=x.targetId+':'+x.center;assert(!seen.has(c.id+key),'duplicate-assessment');seen.add(c.id+key);cells.push({...x,conversationId:c.id,language:c.language,cohort:c.cohort});}
  const view=presentation(c.built,received);
  for(const author of Object.keys(view.participants)){const s=deriveStructuralObservations({ownerUid:author,turns:c.built.normalized.turns});
   view.participants[author].reciprocity={facts:s.reciprocity,timestampProvenance:c.timestampProvenance,interpretationAccepted:false};
   view.participants[author].rhythm={facts:s.rhythm,timestampProvenance:c.timestampProvenance,interpretationAccepted:false};}
  byConversation.push({id:c.id,language:c.language,cohort:c.cohort,plannedMessages:c.source.messages.length,
   messagesInReceivedInputs:new Set(own.filter(r=>r.provider).flatMap(r=>frozen.jobs.find(j=>j.id===r.id).payload.messages.map(m=>m.id))).size,
   plannedCells:c.built.targets.length*6,presentCells:received.filter(x=>x.present).length,mechanicallyValidCells:received.filter(x=>x.valid).length,
   allCompleteAndValid:own.length===frozen.jobs.filter(j=>j.conversationId===c.id).length&&own.every(r=>r.provider?.status==='complete'&&r.validation?.valid),
   durationMs:own.reduce((n,r)=>n+(r.elapsedMs??0),0),knownCostUSD:own.reduce((n,r)=>n+(r.provider?.costUSD??0),0),
   unknownCostAttempts:attempts.filter(a=>a.conversationId===c.id&&!own.some(r=>r.id===a.id&&r.provider)).length,presentation:view});
 }
 const metrics={};for(const center of CENTERS)for(const language of ['ro','en'])for(const cohort of ['main','challenge']){
  const rows=frozen.references.filter(r=>r.dimension===center&&r.language===language&&r.cohort===cohort).map(ref=>{
   const p=cells.find(c=>c.conversationId===ref.conversationId&&c.targetId===ref.targetId&&c.center===center);return{reference:ref,complete:p?.complete??false,prediction:p};});
  metrics[center+':'+language+':'+cohort]=referenceMetrics(rows,center);
 }
 return{version:VERSION,model:MODEL,productScoresEnabled:false,semanticAcceptance:false,
  counts:{plannedRequests:frozen.jobs.length,attempted:attempts.length,received:results.filter(r=>r.provider).length,complete:results.filter(r=>r.provider?.status==='complete').length,
   plannedMessages:120,plannedJudgments:720,presentJudgments:cells.filter(c=>c.present).length,mechanicallyValidJudgments:cells.filter(c=>c.valid).length},
  budget:b,metrics,byConversation,cells,
  semanticEvidenceReview:null,explanationReview:null,referenceProvenance:'AI-authored, not independent human validation',
  limitations:['Whole requests can expose later text; temporal locators do not prove causal reasoning isolation.','Synthetic timestamps are not real app timing evidence.','Two participants only; groups unverified.','All evaluations are development; no product scores or real-text processing.']};
}
async function saveReport(frozen){const r=report(frozen,await records(RUN,'result-'),await records(RUN,'attempt-'),await budget());
 await writeFile(join(RUN,'results.json.tmp'),text(r));await rename(join(RUN,'results.json.tmp'),join(RUN,'results.json'));return r;}
export async function paid(frozen,key){
 assert(key,'setup-blocker-key-missing-in-this-process');assert(!(await names(RUN)).includes('completion.json'),'batch-closed-no-restart');
 const token=randomUUID(),owned=[],ctrl=new AbortController(),cancel=()=>ctrl.abort();let stopReason=null,transient=0;
 process.once('SIGINT',cancel);
 try{for(const p of [join(COMMON,'active-run.lock'),join(V1,'active-run.lock'),join(V2,'active-run.lock'),join(RUN,'active-run.lock')]){await exclusive(p,{token,pid:process.pid,version:VERSION});owned.push(p);}
  assert.equal((await records(RUN,'attempt-')).length,0,'reserved-run-requires-manual-audit-no-restart');
  const initialBudget=await budget(),wholeReservation=frozen.jobs.reduce((n,j)=>n+Math.round(j.reservedUSD*1e6),0);
  assert(Math.round(initialBudget.reservedUSD*1e6)+wholeReservation<=1000000,'whole-manifest-over-remaining-common-cap');
  for(const job of frozen.jobs){if(ctrl.signal.aborted){stopReason='owner-cancelled';break;}
   await verify();assert(!(await names(RUN)).includes('attempt-'+job.id+'.json'),'no-retry-reserved-job');const b=await budget();assert(Math.round((b.reservedUSD+job.reservedUSD)*1e6)<=1000000,'common-budget-exhausted');
   await exclusive(join(RUN,'attempt-'+job.id+'.json'),{id:job.id,conversationId:job.conversationId,reservedUSD:job.reservedUSD,requestDigest:job.requestDigest,at:new Date().toISOString()});
   const start=performance.now();let record;
   try{const response=await dispatch(job,key,{signal:ctrl.signal}),c=frozen.conversations.find(c=>c.id===job.conversationId),validation=validateV3(response.text,job.payload,c.built);
    for(const cell of validation.cells){cell.complete=response.status==='complete';if(!cell.complete){cell.valid=false;cell.errors.push('incomplete-response');}}
    if(response.status!=='complete'){validation.valid=false;validation.rootErrors.push('incomplete-response');}
    record={id:job.id,conversationId:job.conversationId,provider:response,validation};transient=0;
    if(!response.usageWithinGuard||response.costUSD>job.reservedUSD)stopReason='provider-usage-or-cost-guard';
   }catch(e){const safe=/^(?:provider-[\w-]+|aborted-or-timeout-charge-uncertain|transport-failed-charge-uncertain)$/.test(e.message)?e.message:'local-integrity-failure';
    record={id:job.id,conversationId:job.conversationId,technicalFailure:safe};if(errorPolicy(safe)==='fatal')stopReason=safe;else if(++transient>=2)stopReason='two-consecutive-transient-failures';}
   record.elapsedMs=performance.now()-start;await exclusive(join(RUN,'result-'+job.id+'.json'),record);await saveReport(frozen);
   console.log(JSON.stringify({id:job.id,complete:record.provider?.status==='complete',valid:record.validation?.valid??false,costUSD:record.provider?.costUSD??null,stopReason}));if(stopReason)break;
  }
  await exclusive(join(RUN,'completion.json'),{at:new Date().toISOString(),stopReason,retries:0});
 }catch(e){stopReason='local-integrity-budget-lock-or-storage-stop';
  if(owned.length===4&&!(await names(RUN)).includes('completion.json'))await exclusive(join(RUN,'completion.json'),{at:new Date().toISOString(),stopReason,retries:0});
  throw e;
 }finally{process.removeListener('SIGINT',cancel);for(const p of owned.reverse()){assert.equal((await json(p)).token,token,'lock-ownership');await unlink(p);}}
 return saveReport(frozen);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 try{assert(args.length<=1&&args.every(a=>['--prepare','--paid-qa','--report'].includes(a)),'one-explicit-mode');
  const frozen=args[0]==='--prepare'?await prepare():await verify();
  if(args[0]==='--paid-qa')await paid(frozen,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY);
  else if(args[0]==='--report')console.log(JSON.stringify((await saveReport(frozen)).counts));
  else console.log(JSON.stringify({status:'ready-explicit-paid-start-required',jobs:frozen.jobs.length,scope:frozen.protocol.scope,budget:frozen.protocol.budget,
   secretConfigured:!!(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY),paidCalls:0}));
 }catch(e){console.error(e.message);process.exitCode=1;}
}
