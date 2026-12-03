// One owner-approved fictional comparison. Existing v3 rubric, schema and validator.
import {readFile,writeFile,mkdir,readdir,rename,unlink,stat} from 'node:fs/promises';
import {resolve,join,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {VERSION as INPUT,MODEL,CENTERS,PROMPT,digest,buildConversation,schemaFor,validateV3,resolveEvidence} from './contract-v3.mjs';
import {DECISIONS} from './contract-v2.mjs';
import {RUN as V3,verify as verifyV3,budget as priorBudget,reserveUSD,report as reportV3} from './batch-v3.mjs';
import {RUN as V2,V1,errorPolicy} from './batch-v2.mjs';
import {referenceMetrics} from './report-v2.mjs';
export const RUN=resolve('output/private-evaluation/2026-10-31-deepinfra-fewshot-comparison-1');
export const ROOT='tools/qa/deepinfra-postanalysis/';
const PROPOSAL=join(V3,'fewshot-proposal-1'),COMMON=resolve('output/private-evaluation/deepinfra-qa-budget-1');
const ARCHIVE=resolve('../Documentatii si teste/VibeLinkWeb');
const CODE=['compare-fewshot.mjs','test-fewshot.mjs'].map(p=>ROOT+p);
const DATA=['corpus-fewshot.json','references-fewshot.json','review-fewshot.json'].map(p=>ROOT+p);
const ARMS=['control','fewshot'];
const readJSON=async p=>JSON.parse(await readFile(p,'utf8'));
const serial=x=>JSON.stringify(x,null,2)+'\n';
const exclusive=(p,x)=>writeFile(p,serial(x),{flag:'wx'});
const names=async p=>readdir(p).catch(e=>{if(e.code==='ENOENT')return[];throw e;});
const records=async prefix=>Promise.all((await names(RUN)).filter(n=>n.startsWith(prefix)&&n.endsWith('.json')).sort().map(n=>readJSON(join(RUN,n))));
const bytes=x=>Buffer.byteLength(typeof x==='string'?x:JSON.stringify(x),'utf8');
export function request(job,prompt){return{model:MODEL,messages:[{role:'system',content:prompt},{role:'user',content:JSON.stringify(job.payload)}],
 temperature:0,top_p:1,max_tokens:16384,n:1,stream:false,response_format:{type:'json_schema',json_schema:{name:'vibelink_evidence_3',strict:true,schema:job.schema}}};}
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const grams=s=>{const w=normalize(s).split(' ');return new Set(w.slice(4).map((_,i)=>w.slice(i,i+5).join(' ')));};
const overlap=(a,b)=>{let n=0;for(const x of a)if(b.has(x))n++;return a.size+b.size-n?n/(a.size+b.size-n):0;};
export async function separation(corpus){
 // Existing text-bearing data only. Numeric vectors/weights and source code are not copied.
 const paths=execFileSync('rg',['--files',ARCHIVE,'output/private-evaluation','-g','*.json','-g','!node_modules','-g','!.git'],{encoding:'utf8',maxBuffer:16e6}).trim().split(/\r?\n/);
 const files=[],skipped=[],old=new Map();
 function collect(v,path){if(!v||typeof v!=='object')return;
  if(Array.isArray(v)){for(const x of v)collect(x,path);return;}
  for(const [k,x]of Object.entries(v)){
   if(typeof x==='string'&&/^(?:text|contextA|replyB|encoderInput|responseB|context_a|response_b)$/.test(k)&&normalize(x).split(' ').length>=5)old.set(normalize(x),{text:x,path});
   else if(k==='rows'&&Array.isArray(x))for(const row of x){const s=typeof row==='string'?row:row?.[0];if(typeof s==='string'&&s.split(/\s+/).length>=5)old.set(normalize(s),{text:s,path});}
   else collect(x,path);
  }
 }
 for(const p of paths){if(p.startsWith(RUN)||!/(?:corpus|conversations|fixtures|reference|fitting|examples|sample|annotations|records|dataset|manifest|review|blind|bundle)/i.test(basename(p)))continue;
  const size=(await stat(p)).size;if(size>5000000){skipped.push({path:p,reason:'over-5MB-numeric-or-large-artifact-not-claimed-inspected'});continue;}
  const raw=await readFile(p);let parsed;try{parsed=JSON.parse(raw);}catch{skipped.push({path:p,reason:'invalid-json'});continue;}
  collect(parsed,p);files.push({path:p,sha256:digest(raw)});
 }
 const demo=await readJSON(join(PROPOSAL,'demonstrations.json'));
 for(const d of demo.demonstrations)for(const f of d.frames)old.set(normalize(f.text),{text:f.text,path:'demonstration:'+d.id});
 const existing=[...old.values()].map(x=>({...x,g:grams(x.text)})),checks=[];const own=new Set();
 for(const c of corpus.conversations){let best={similarity:0};for(const [i,t]of c.rows.entries()){
   const n=normalize(t);if(n.split(' ').length>=5){assert(!own.has(n),'new-message-duplicate');own.add(n);}const g=grams(t);
   for(const o of existing){assert(n!==normalize(o.text),'old-exact-text:'+c.id+':'+i);const similarity=overlap(g,o.g);if(similarity>best.similarity)best={similarity,newTurn:i,oldPath:o.path,oldText:o.text};}
  }assert(best.similarity<.5,'near-duplicate-requires-preprediction-review:'+c.id);
  checks.push({id:c.id,family:c.family,manualSceneReview:c.separation,nearestFiveGram:best});
 }
 return{files,skipped,oldDistinctTexts:old.size,checks,demonstrationFamilies:demo.demonstrations.map(d=>d.family),
  scope:'Exact/5-gram checks on discoverable text-bearing JSON plus explicit scene review. Not a guarantee of semantic independence or an embedding-based deduplicator.',
  reviewProvenance:'Same AI author; no independent human or separate agent review claimed.'};
}
export function inventory(refs){return Object.fromEntries(CENTERS.flatMap(center=>['ro','en'].map(language=>{
 const r=refs.filter(x=>x.dimension===center&&x.language===language),count=key=>Object.fromEntries([...new Set(r.map(x=>x[key]))].map(v=>[v,r.filter(x=>x[key]===v).length]));
 return[center+':'+language,{planned:r.length,classes:count('label'),reasons:count('reason'),opportunity:count('opportunity'),
  missingClasses:(center==='expression'?['support','abstain']:['support','counter','abstain']).filter(l=>!r.some(x=>x.label===l))}];
})));}
export async function prepare(){
 await verifyV3();assert.equal((await names(RUN)).length,0,'new-run-directory-not-empty');
 const corpus=await readJSON(DATA[0]),first=await readJSON(DATA[1]),review=await readJSON(DATA[2]),plan=await readJSON(join(PROPOSAL,'comparison-plan.json'));
 const prompts={control:await readFile(join(V3,'prompt.txt'),'utf8'),fewshot:await readFile(join(PROPOSAL,'prompt-candidate.txt'),'utf8')};
 assert.equal(prompts.control,PROMPT);assert(prompts.fewshot.startsWith(PROMPT));
 for(const a of ARMS)assert.equal(digest(prompts[a]),plan.arms[a].sha256);
 assert.equal(corpus.conversations.length,12);assert.equal(new Set(corpus.conversations.map(c=>c.family)).size,12);
 const conversations=[],references=[],jobs=[];
 for(const c of corpus.conversations){
  assert.equal(c.rows.length,12);assert.equal(first.rows[c.id].length,12);assert(['main','challenge'].includes(c.cohort));
  const source={schemaVersion:1,id:c.id,language:c.language,owner:'P1',messages:c.rows.map((text,i)=>({id:'m'+i,author:i%2?'P2':'P1',text,sentAtMs:1800000000000+i*17000+(i%3)*1000}))};
  const built=buildConversation(source);assert.equal(built.targets.length,12);
  const payload={version:INPUT,conversation_id:c.id,language:c.language,snapshot:built.snapshot,targets:built.targets,messages:built.messages,history_omitted:[],
   scope:'All assigned turns, both authors; later turns in the request are ineligible for earlier targets.'};
  conversations.push({...c,source,built,timestampProvenance:'synthetic-send-times-not-real-session'});
  for(const [i,row]of first.rows[c.id].entries()){
   assert(/^[SCNUGI]{6}$/.test(row[0])&&row[1].length===6&&row[1].every(x=>x.trim()),'reference-row');
   for(const [k,dimension]of CENTERS.entries()){
    const edit=review.changes.find(x=>x[0]===c.id&&x[1]===i&&x[2]===dimension),code=edit?.[3]??row[0][k];
    const [label,reason]=DECISIONS[first.codebook[code]],t=built.targets[i];assert(dimension!=='expression'||label!=='counter');
    // Full B + immediately relevant A locators are fixed references, not a requirement for exact model locator identity.
    const messageIds=label==='abstain'?[]:[...t.B,...t.A];
    const locators=built.segments.filter(s=>messageIds.includes(s.messageId)).map(s=>s.id),evidence=resolveEvidence(locators,built,t);
    references.push({id:c.id+':'+t.id+':'+dimension,conversationId:c.id,targetId:t.id,author:t.author,language:c.language,cohort:c.cohort,family:c.family,
     dimension,label,reason,rationale:edit?.[4]??row[1][k],evidence,eligibleIds:t.eligible_ids,
     missing:label==='abstain'?(edit?.[4]??row[1][k]):'',opportunity:label!=='abstain'?'observed':reason==='no_opportunity'?'absent':'evidence-insufficient',
     provenance:'AI authored and same-author preprediction rereading; not independent human reference',developmentOnly:true});
   }
  }
  const schema=schemaFor(payload),prototype={targets:built.targets.map(t=>({id:t.id,centers:Object.fromEntries(CENTERS.map(center=>[center,{decision:'support_observed',
   reflection:c.language==='ro'?'Observație contextuală susținută de contribuția autorului și informația relevantă disponibilă.':'A contextual observation supported by the author contribution and the relevant available information.',
   evidence:built.segments.filter(s=>[...t.A,...t.B].includes(s.messageId)).map(s=>s.id).slice(0,6),missing:''}]))}))};
  const prototypeBytes=bytes(prototype),estimatedOutputTokens=Math.ceil(prototypeBytes/2*1.5+256);assert(estimatedOutputTokens<=16384,'fixed-whole-output-envelope-does-not-fit');
  for(const arm of ARMS){const j={id:c.id+'-'+arm,conversationId:c.id,arm,payload,schema,outputMaximum:16384,timeoutMs:300000,prototypeBytes,estimatedOutputTokens};
   j.inputUpper=bytes({messages:request(j,prompts[arm]).messages,schema})+4096;assert(j.inputUpper<=32768,'input-manifest-does-not-fit');
   j.reservedUSD=reserveUSD(j.inputUpper,j.outputMaximum);j.requestDigest=digest(JSON.stringify(request(j,prompts[arm])));jobs.push(j);
  }
  const [a,b]=ARMS.map(arm=>request(jobs.find(j=>j.conversationId===c.id&&j.arm===arm),prompts[arm]));b.messages[0].content=a.messages[0].content;assert.deepEqual(a,b,'arms-differ-beyond-system-demonstrations');
 }
 assert.equal(references.length,864);assert.equal(conversations.filter(c=>c.language==='ro').length,6);assert.equal(conversations.filter(c=>c.cohort==='main').length,8);
 const ordered=plan.execution.pairedOrder.flatMap(p=>p.order.map(a=>jobs.find(j=>j.id===p.conversation+'-'+a)));assert.equal(new Set(ordered.map(j=>j.id)).size,24);
 const b=await priorBudget(),additional=ordered.reduce((n,j)=>n+Math.round(j.reservedUSD*1e6),0)/1e6;assert(b.reservedUSD+additional<=1,'whole-manifest-common-cap');
 const split=await separation(corpus),protocol={...plan,status:'frozen-owner-approved-2026-10-31',datasetActual:{conversations:12,families:12,turns:144,cellsPerArm:864,requests:24,inventory:inventory(references)},
  referenceReview:review,pricingRechecked:{url:'https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo',date:'2026-10-31',inputPerMillionUSD:.10,outputPerMillionUSD:.32},
  budget:{capUSD:1,prior:b,wholeManifestReservationUSD:additional,combinedReservationUSD:b.reservedUSD+additional,remainingUSD:1-b.reservedUSD-additional},
  provenance:corpus.provenance,productAcceptance:false,independentHumanValidation:false};
 await mkdir(RUN,{recursive:true});const artifacts=[];
 for(const [p,v]of Object.entries({'conversations.json':conversations,'references.json':references,'jobs.json':ordered,'protocol.json':protocol,'separation.json':split,
  'prompt-control.txt':prompts.control,'prompt-fewshot.txt':prompts.fewshot})){const s=typeof v==='string'?v:serial(v);await writeFile(join(RUN,p),s,{flag:'wx'});artifacts.push({path:p,sha256:digest(s)});}
 const sources=[];for(const p of [...CODE,...DATA,join(PROPOSAL,'comparison-plan.json'),join(PROPOSAL,'demonstrations.json')])sources.push({path:p,sha256:digest(await readFile(p))});
 await exclusive(join(RUN,'lock.json'),{version:'deepinfra-controlled-fewshot-1',artifacts,sources,paidCallsAtFreeze:0});return verify();
}
export async function verify(){
 await verifyV3();const lock=await readJSON(join(RUN,'lock.json'));
 for(const p of lock.artifacts)assert.equal(digest(await readFile(join(RUN,p.path))),p.sha256,'artifact-integrity:'+p.path);
 for(const p of lock.sources)assert.equal(digest(await readFile(p.path)),p.sha256,'source-integrity:'+p.path);
 const frozen={};for(const p of ['conversations','references','jobs','protocol'])frozen[p]=await readJSON(join(RUN,p+'.json'));
 frozen.prompts=Object.fromEntries(await Promise.all(ARMS.map(async a=>[a,await readFile(join(RUN,'prompt-'+a+'.txt'),'utf8')])));
 for(const j of frozen.jobs)assert.equal(digest(JSON.stringify(request(j,frozen.prompts[j.arm]))),j.requestDigest,'request-integrity');return frozen;
}
export async function budget(){
 const old=await priorBudget(),attempts=await records('attempt-'),results=await records('result-');let used=0,cost=0,unknown=0;
 for(const a of attempts){const c=results.find(r=>r.id===a.id)?.provider?.costUSD;used+=Math.max(Math.round(a.reservedUSD*1e6),Math.ceil((c??0)*1e6));if(Number.isFinite(c))cost+=c;else unknown++;}
 return{capUSD:1,prior:old,reservedUSD:(Math.round(old.reservedUSD*1e6)+used)/1e6,knownCostUSD:old.knownCostUSD+cost,currentKnownCostUSD:cost,
  unknownCostAttempts:old.unknownCostAttempts+unknown,remainingUSD:(1000000-Math.round(old.reservedUSD*1e6)-used)/1e6};
}
export async function dispatch(j,prompt,key,{fetchImpl=globalThis.fetch,signal}={}){
 assert(key,'setup-blocker-key-missing-in-this-process');const body=request(j,prompt);assert.equal(digest(JSON.stringify(body)),j.requestDigest,'request-integrity');
 const ctrl=new AbortController(),abort=()=>ctrl.abort();if(signal?.aborted)throw Error('cancelled-before-dispatch');signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,j.timeoutMs),start=performance.now();
 try{const r=await fetchImpl('https://api.deepinfra.com/v1/openai/chat/completions',{method:'POST',redirect:'error',signal:ctrl.signal,
   headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body)});
  if(!r.ok)throw Error('provider-http-'+r.status);const headersMs=performance.now()-start,reader=r.body.getReader(),chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2097152){await reader.cancel();throw Error('provider-response-too-large');}chunks.push(value);}
  const rawEnvelope=Buffer.concat(chunks).toString('utf8');let e;try{e=JSON.parse(rawEnvelope);}catch{throw Error('provider-invalid-envelope');}
  assert(e.model===MODEL,'provider-model-mismatch');const u=e.usage,c=e.choices?.[0];
  if(!Number.isSafeInteger(u?.prompt_tokens)||u.prompt_tokens<0||!Number.isSafeInteger(u?.completion_tokens)||u.completion_tokens<0)throw Error('provider-usage-unavailable');
  const metered=(u.prompt_tokens*.10+u.completion_tokens*.32)/1e6,invoice=e.inference_status?.cost;
  if(invoice!==undefined&&(!Number.isFinite(invoice)||invoice<0))throw Error('provider-cost-invalid');
  return{model:e.model,status:c?.finish_reason==='stop'&&typeof c?.message?.content==='string'?'complete':'incomplete',text:c?.message?.content??null,rawEnvelope,
   finishReason:c?.finish_reason??null,usage:{input:u.prompt_tokens,output:u.completion_tokens},costUSD:Math.max(metered,invoice??0),meteredCostUSD:metered,invoiceCostUSD:invoice??null,
   usageWithinGuard:u.prompt_tokens<=j.inputUpper&&u.completion_tokens<=16384,timing:{headersMs,completeMs:performance.now()-start,firstContentMs:null}};
 }catch(e){if(/^provider-/.test(e.message))throw e;throw Error(ctrl.signal.aborted?'aborted-or-timeout-charge-uncertain':'transport-failed-charge-uncertain');}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
export function compare(frozen,results,attempts,b){
 const arms={};for(const arm of ARMS){const own=results.filter(r=>r.arm===arm),f={...frozen,jobs:frozen.jobs.filter(j=>j.arm===arm)};
  const report=reportV3(f,own,attempts.filter(a=>a.arm===arm),b);
  report.counts.plannedMessages=144;report.counts.plannedJudgments=864;
  report.metricsAll=Object.fromEntries(CENTERS.flatMap(center=>['ro','en'].map(language=>{const rows=frozen.references.filter(r=>r.dimension===center&&r.language===language).map(reference=>{
   const prediction=report.cells.find(c=>c.conversationId===reference.conversationId&&c.targetId===reference.targetId&&c.center===center);return{reference,prediction,complete:prediction?.complete??false};});
   const m=referenceMetrics(rows,center),labels=center==='expression'?['support','abstain']:['support','counter','abstain'];
   m.constants=Object.fromEntries(labels.map(label=>[label,{matches:rows.filter(r=>r.reference.label===label).length,planned:rows.length,labelOnly:true}]));return[center+':'+language,m];})));
  arms[arm]=report;
 }
 const paired=frozen.references.map(ref=>{const p=Object.fromEntries(ARMS.map(a=>{const c=arms[a].cells.find(c=>c.conversationId===ref.conversationId&&c.targetId===ref.targetId&&c.center===ref.dimension);
  return[a,{label:c?.value?.label??null,correct:c?.value?.label===ref.label,valid:c?.valid??false,complete:c?.complete??false}];}));
  return{id:ref.id,language:ref.language,center:ref.dimension,cohort:ref.cohort,reference:ref.label,...p,correction:!p.control.correct&&p.fewshot.correct,regression:p.control.correct&&!p.fewshot.correct};});
 return{version:'deepinfra-controlled-fewshot-1',plannedPerArm:{requests:12,targets:144,judgments:864},budget:b,arms,paired,
  semanticReview:null,decision:'pending-complete-comparison-and-documented-evidence-explanation-review',productAcceptance:false,
  referenceProvenance:'AI and same-author rereading, not independent human gold',closedNoAutomaticNextExperiment:true};
}
export async function saveReport(frozen){const result=compare(frozen,await records('result-'),await records('attempt-'),await budget());
 await writeFile(join(RUN,'results.json.tmp'),serial(result));await rename(join(RUN,'results.json.tmp'),join(RUN,'results.json'));return result;}
export async function paid(frozen,key){
 assert(key,'setup-blocker-key-missing-in-this-process');assert(!(await names(RUN)).includes('completion.json'),'batch-closed-no-restart');
 const token=randomUUID(),owned=[],ctrl=new AbortController(),cancel=()=>ctrl.abort();let stopReason=null,transient=0;process.once('SIGINT',cancel);
 try{for(const p of [COMMON,V1,V2,V3,RUN].map(p=>join(p,'active-run.lock'))){await exclusive(p,{token,pid:process.pid,run:RUN});owned.push(p);}
  assert.equal((await records('attempt-')).length,0,'prior-attempt-no-restart');const b=await budget(),reserve=frozen.jobs.reduce((n,j)=>n+Math.round(j.reservedUSD*1e6),0);
  assert(Math.round(b.reservedUSD*1e6)+reserve<=1000000,'whole-manifest-budget');
  await exclusive(join(RUN,'budget-reservation.json'),{at:new Date().toISOString(),prior:b,manifestMicroUSD:reserve,capMicroUSD:1000000});
  for(const j of frozen.jobs){if(ctrl.signal.aborted){stopReason='owner-cancelled';break;}await verify();const b=await budget();assert(Math.round(b.reservedUSD*1e6)+Math.round(j.reservedUSD*1e6)<=1000000,'common-budget');
   await exclusive(join(RUN,'attempt-'+j.id+'.json'),{id:j.id,arm:j.arm,conversationId:j.conversationId,reservedUSD:j.reservedUSD,requestDigest:j.requestDigest,at:new Date().toISOString()});
   const start=performance.now();let record;console.log(JSON.stringify({id:j.id,status:'dispatching',completed:(await records('result-')).length,total:24}));
   try{const response=await dispatch(j,frozen.prompts[j.arm],key,{signal:ctrl.signal}),c=frozen.conversations.find(c=>c.id===j.conversationId),validation=validateV3(response.text,j.payload,c.built);
    for(const cell of validation.cells){cell.complete=response.status==='complete';if(!cell.complete){cell.valid=false;cell.errors.push('incomplete-response');}}
    if(response.status!=='complete'){validation.valid=false;validation.rootErrors.push('incomplete-response');}
    record={id:j.id,arm:j.arm,conversationId:j.conversationId,provider:response,validation};transient=0;
    if(!response.usageWithinGuard||response.costUSD>j.reservedUSD)stopReason='provider-usage-or-cost-guard';
   }catch(e){const safe=/^(?:provider-[\w-]+|aborted-or-timeout-charge-uncertain|transport-failed-charge-uncertain)$/.test(e.message)?e.message:'local-integrity-failure';
    record={id:j.id,arm:j.arm,conversationId:j.conversationId,technicalFailure:safe};if(errorPolicy(safe)==='fatal')stopReason=safe;else if(++transient>=2)stopReason='two-consecutive-transient-failures';}
   record.elapsedMs=performance.now()-start;await exclusive(join(RUN,'result-'+j.id+'.json'),record);await saveReport(frozen);
   console.log(JSON.stringify({id:j.id,complete:record.provider?.status==='complete',valid:record.validation?.valid??false,costUSD:record.provider?.costUSD??null,stopReason}));if(stopReason)break;
  }
  await exclusive(join(RUN,'completion.json'),{at:new Date().toISOString(),stopReason,retries:0});
 }catch(e){if(owned.length===5&&!(await names(RUN)).includes('completion.json'))await exclusive(join(RUN,'completion.json'),{at:new Date().toISOString(),stopReason:'integrity-budget-storage-stop',retries:0});throw e;}
 finally{process.removeListener('SIGINT',cancel);for(const p of owned.reverse()){assert.equal((await readJSON(p)).token,token,'lock-ownership');await unlink(p);}}
 return saveReport(frozen);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const args=process.argv.slice(2);assert(args.length<=1&&args.every(a=>['--prepare','--paid-qa','--report'].includes(a)),'one-explicit-mode');
  const f=args[0]==='--prepare'?await prepare():await verify();
  if(args[0]==='--paid-qa')await paid(f,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY);
  else if(args[0]==='--report')console.log(JSON.stringify((await saveReport(f)).plannedPerArm));
  else console.log(JSON.stringify({status:'ready-explicit-paid-start-required',requests:f.jobs.length,paidCalls:0,secretConfigured:!!(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY),budget:f.protocol.budget,run:RUN}));
 }catch(e){console.error(/^[\w:./ -]+$/.test(e.message)?e.message:'local-check-failed-no-secret-output');process.exitCode=1;}
}
