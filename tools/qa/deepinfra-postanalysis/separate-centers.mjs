// Owner-approved fictional QA, 2026-11-02. Manual start; no retries or integration.
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir,mkdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {PROMPT,MODEL,CENTERS,digest,validateV3,buildConversation,presentation} from './contract-v3.mjs';
import {request,RUN as SOURCE,verify as verifySource} from './compare-fewshot.mjs';
import {reserveUSD,RUN as V3} from './batch-v3.mjs';
import {V1,RUN as V2,errorPolicy} from './batch-v2.mjs';
import {budget as accumulatedBudget,verifyRunner as verifyExtractor} from './run-extractor.mjs';
import {RUN as EXTRACTOR} from './prepare-extractor.mjs';
import {deriveStructuralObservations} from '../../../frontend/analysis/structural-observations.mjs';
export const RUN=resolve('output/private-evaluation/2026-11-02-separated-centers-1');
const ROOT='tools/qa/deepinfra-postanalysis/',APPROVAL=ROOT+'approved-separation-manifest.json';
const CODE=['separate-centers.mjs','test-separate-centers.mjs'].map(n=>ROOT+n);
const IDS=['NEW-RO-02','NEW-EN-03'],COMMON=resolve('output/private-evaluation/deepinfra-qa-budget-1');
const json=async p=>JSON.parse(await readFile(p,'utf8')),serial=x=>JSON.stringify(x,null,2)+'\n';
const exclusive=(p,x)=>writeFile(p,serial(x),{flag:'wx'});
const names=async p=>readdir(p).catch(e=>{if(e.code==='ENOENT')return[];throw e;});
const records=async(d,p)=>Promise.all((await names(d)).filter(n=>n.startsWith(p)&&n.endsWith('.json')).sort().map(n=>json(join(d,n))));
const micro=x=>Math.ceil(x*1e6-1e-8),bytes=x=>Buffer.byteLength(JSON.stringify(x),'utf8');
const originalRubric=c=>PROMPT.split('\n').find(l=>l.startsWith(c+':')||l.startsWith(c+' ('));
export function focused(c){
 let p=PROMPT.split('\n').filter(l=>!CENTERS.some(k=>k!==c&&(l.startsWith(k+':')||l.startsWith(k+' (')))).join('\n').replace('Judge all six centers independently:','Judge only '+c+':').replace('Assess ALL assigned targets, independently for all six centers and both participants.','Assess ALL assigned targets for '+c+' and both participants.');
 const relational=['continuity','listening','repair'].includes(c);
 p=p.replace('Continuity/listening/repair also require relevant A evidence when A exists.',relational?'Also require relevant A evidence when A exists.':'');
 p=p.replace('For clarity, expression and reflection, quote A/history ONLY when the actual claim depends on the question, attribution, a referent or other contextual information.',relational?'':'Quote A/history ONLY when the actual claim depends on the question, attribution, a referent or other contextual information.');
 if(c!=='expression')p=p.replace("A quoted person's experience is not the speaker's own experience; attribution disclaimers are not automatically privacy preferences.",'');
 p=p.replace('The six centers must not be forced to agree.','');
 if(c!=='expression')p=p.replace('Expression has no counter.','');else p=p.replace('support_observed/counter_observed','support_observed');
 if(c!=='repair')p=p.replace('An opportunity can be in A even if B does not repair it.','');
 
 p=p.replace('An opening can show intelligibility or own expression, but absent prior interaction must not be invented.',c==='clarity'?'An opening can show intelligibility, but absent prior interaction must not be invented.':c==='expression'?'An opening can show own expression, but absent prior interaction must not be invented.':'Absent prior interaction must not be invented.');
 p=p.replace('B alone can establish self-contained intelligibility or explicit own expression/reconsideration.',c==='clarity'?'B alone can establish self-contained intelligibility.':c==='expression'?'B alone can establish explicit own expression.':c==='reflection'?'B alone can establish explicit own reconsideration.':'');
 if(c!=='clarity')p=p.replace('Missing referents do not establish incoherence.','');
 assert(p.includes(originalRubric(c)));assert.equal(CENTERS.filter(k=>p.includes(originalRubric(k))).length,1);return p;
}

export function makeJobs(source){
 const jobs=[];
 for(const id of IDS){const old=source.jobs.find(j=>j.conversationId===id&&j.arm==='control'),control=request(old,PROMPT);
  assert.equal(digest(JSON.stringify(control)),old.requestDigest,'v3-reference-body');
  for(const center of ['v3',...CENTERS]){const body=structuredClone(control);
   if(center!=='v3'){body.messages[0].content=focused(center);const s=body.response_format.json_schema.schema.properties.targets.items.properties.centers;s.properties={[center]:s.properties[center]};s.required=[center];body.response_format.json_schema.name='vibelink_evidence_3_'+center;}
   const inputUpper=bytes({messages:body.messages,schema:body.response_format.json_schema.schema})+4096;
   jobs.push({id:id+'-'+center,conversationId:id,arm:center==='v3'?'v3':'separate',center,body,inputUpper,outputMaximum:body.max_tokens,bodyBytes:bytes(body),requestDigest:digest(JSON.stringify(body)),reservedUSD:reserveUSD(inputUpper,body.max_tokens),timeoutMs:300000,responseBytesMaximum:2097152});
  }
 }
 const order=[IDS[0]+'-v3',...CENTERS.map(c=>IDS[0]+'-'+c),...CENTERS.map(c=>IDS[1]+'-'+c),IDS[1]+'-v3'];
 return order.map(id=>jobs.find(j=>j.id===id));
}
export async function prepare(){
 const source=await verifySource();await verifyExtractor();assert.equal((await names(RUN)).length,0,'no-overwrite');
 const approved=await json(APPROVAL),jobs=makeJobs(source),prior=await accumulatedBudget();
 for(const j of jobs){const a=approved.requests.find(x=>x.id===j.id);assert(a,'unapproved-job');
  assert.equal(j.requestDigest,a.sha256);assert.equal(j.inputUpper,a.inputGuard);assert.equal(j.bodyBytes,a.bodyBytes);assert.equal(j.reservedUSD,a.reservedUSD);}
 const total=jobs.reduce((n,j)=>n+micro(j.reservedUSD),0);assert.equal(total,114570);assert.equal(micro(prior.reservedUSD),871549);assert(micro(prior.reservedUSD)+total<=1000000);
 const conversations=source.conversations.filter(c=>IDS.includes(c.id)).map(c=>({id:c.id,language:c.language,source:c.source}));
 const references=source.references.filter(r=>IDS.includes(r.conversationId)),nominations=await json(join(SOURCE,'final-reference-review-nominations.json'));
 const contested=[...new Set(nominations.map(n=>n.key))].filter(k=>IDS.some(id=>k.startsWith(id+':'))).sort();
 assert.equal(references.length,144);assert.equal(contested.length,13);
 const protocol={version:'separated-centers-1',ownerApproved:'2026-11-02',requests:14,plannedCellsPerArm:144,ids:IDS,order:jobs.map(j=>j.id),contested,
  criteria:{completeContractCoverage:true,noTechnicalFailures:true,strictSupportRecallNoRegressionPerCenterLanguage:true,explicitCorrectionRequiredEachLanguage:true,noAdditionalUnjustifiedDecisionsPerCenterLanguage:true},
  review:'Verdict, evidence relevance and explanation reviewed separately, then paired on every fixed cell; primary all 144, secondary without 13 preflagged disputes. No reference changes or per-center arm picking.',
  scope:'Inspected fictional development data, no counter references; no product validation. Literal v3 rubrics, no clarification rewrite or few-shot.',
  budget:{prior,newMaximumUSD:total/1e6,combinedMaximumUSD:(micro(prior.reservedUSD)+total)/1e6,remainingUSD:(1000000-micro(prior.reservedUSD)-total)/1e6},
  limits:{outputMaximum:16384,timeoutMs:300000,responseBytesMaximum:2097152,retries:0},
  stopping:'Auth/billing/schema/usage/budget/integrity/rate-limit or two consecutive transient failures. Complete invalid/incomplete answers are retained, not repaired; no automatic restart.',
  structural:'Existing factual calculators only; synthetic timestamps do not establish reading or availability.',semanticReviewPending:true,productScoresEnabled:false,training:false,deploy:false};
 await mkdir(RUN,{recursive:true});const artifacts=[];
 for(const [path,value]of Object.entries({'jobs.json':jobs,'conversations.json':conversations,'references.json':references,'protocol.json':protocol})){const text=serial(value);await writeFile(join(RUN,path),text,{flag:'wx'});artifacts.push({path,sha256:digest(text)});}
 const sources=[];for(const path of [...CODE,APPROVAL,join(SOURCE,'final-reference-review-nominations.json'),join(EXTRACTOR,'completion.json')])sources.push({path,sha256:digest(await readFile(path))});
 await exclusive(join(RUN,'lock.json'),{artifacts,sources});return verify();
}
export async function verify(){
 await verifySource();await verifyExtractor();const lock=await json(join(RUN,'lock.json'));
 for(const p of lock.artifacts)assert.equal(digest(await readFile(join(RUN,p.path))),p.sha256,'artifact-integrity');
 for(const p of lock.sources)assert.equal(digest(await readFile(p.path)),p.sha256,'source-integrity');
 const f={};for(const k of ['jobs','conversations','references','protocol'])f[k]=await json(join(RUN,k+'.json'));
 for(const j of f.jobs)assert.equal(digest(JSON.stringify(j.body)),j.requestDigest,'request-integrity');return f;
}
export function validate(raw,job,built,complete=true){
 if(job.arm==='v3'){const v=validateV3(raw,JSON.parse(job.body.messages[1].content),built);return finish(v,complete);}
 const payload={targets:built.targets};let parsed;try{parsed=JSON.parse(raw);}catch{}
 // Null projection adapts the existing validator only; never saved as predictions or counted.
 const projected=structuredClone(parsed);
 for(const r of Array.isArray(projected?.targets)?projected.targets:[])if(r&&typeof r.centers==='object'&&r.centers&&!Array.isArray(r.centers))r.centers={...Object.fromEntries(CENTERS.map(c=>[c,null])),[job.center]:r.centers[job.center]};
 const v=validateV3(JSON.stringify(projected),payload,built);v.raw=parsed;
 v.cells=v.cells.filter(c=>c.center===job.center);
 for(const c of v.cells){const rows=Array.isArray(parsed?.targets)?parsed.targets:[],r=rows.find(r=>r?.id===c.targetId);
  if(!r?.centers||Object.keys(r.centers).length!==1||!Object.hasOwn(r.centers,job.center)){c.valid=false;c.errors.push('single-center-shape');}}
 return finish(v,complete);
}
function finish(v,complete){
 for(const c of v.cells){c.complete=complete;if(!complete||v.rootErrors.length){c.valid=false;c.errors.push(!complete?'incomplete-response':'root-invalid');}}
 v.valid=complete&&!v.rootErrors.length&&v.cells.every(c=>c.valid);return v;
}
export async function dispatch(j,key,{fetchImpl=globalThis.fetch,signal}={}){
 assert(key,'setup-blocker-key-missing-in-this-process');assert.equal(digest(JSON.stringify(j.body)),j.requestDigest);
 const controller=new AbortController(),abort=()=>controller.abort();if(signal?.aborted)throw Error('cancelled-before-dispatch');signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,j.timeoutMs),start=performance.now();let rawEnvelope;
 try{const r=await fetchImpl('https://api.deepinfra.com/v1/openai/chat/completions',{method:'POST',redirect:'error',signal:controller.signal,headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(j.body)});
  if(!r.ok)throw Error('provider-http-'+r.status);const reader=r.body.getReader(),chunks=[];let size=0;
  while(true){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>j.responseBytesMaximum){await reader.cancel();throw Error('provider-response-too-large');}chunks.push(x.value);}
  rawEnvelope=Buffer.concat(chunks).toString('utf8');let e;try{e=JSON.parse(rawEnvelope);}catch{throw Error('provider-invalid-envelope');}
  if(e.model!==MODEL)throw Error('provider-model-mismatch');const u=e.usage,c=e.choices?.[0],invoice=e.inference_status?.cost;
  if(!Number.isSafeInteger(u?.prompt_tokens)||u.prompt_tokens<0||!Number.isSafeInteger(u?.completion_tokens)||u.completion_tokens<0)throw Error('provider-usage-unavailable');
  if(invoice!==undefined&&(!Number.isFinite(invoice)||invoice<0))throw Error('provider-cost-invalid');
  const metered=(u.prompt_tokens*.10+u.completion_tokens*.32)/1e6;
  return{rawEnvelope,text:c?.message?.content??null,status:c?.finish_reason==='stop'&&typeof c?.message?.content==='string'?'complete':'incomplete',finishReason:c?.finish_reason??null,model:e.model,usage:u,costUSD:Math.max(metered,invoice??0),usageWithinGuard:u.prompt_tokens<=j.inputUpper&&u.completion_tokens<=j.outputMaximum,completeMs:performance.now()-start};
 }catch(e){throw Object.assign(Error(/^provider-[\w-]+$/.test(e.message)?e.message:controller.signal.aborted?'aborted-or-timeout-charge-uncertain':'transport-failed-charge-uncertain'),rawEnvelope===undefined?{}:{rawEnvelope});}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
export function compare(f,results){
 const cells=f.references.map(ref=>{const pair={id:ref.id,reference:ref,contested:f.protocol.contested.includes(ref.id)};
  for(const arm of ['v3','separate']){const job=f.jobs.find(j=>j.conversationId===ref.conversationId&&j.arm===arm&&(arm==='v3'||j.center===ref.dimension)),r=results.find(r=>r.id===job.id),c=r?.validation?.cells.find(c=>c.targetId===ref.targetId&&c.center===ref.dimension);
   pair[arm]={received:!!r?.provider,complete:r?.provider?.status==='complete',valid:c?.valid??false,errors:c?.errors??['unavailable'],value:c?.value??null,labelCorrect:c?.value?.label===ref.label,semanticReview:null};}
  pair.labelCorrection=!pair.v3.labelCorrect&&pair.separate.labelCorrect;pair.labelRegression=pair.v3.labelCorrect&&!pair.separate.labelCorrect;return pair;});
 const timing=Object.fromEntries(IDS.map(id=>[id,Object.fromEntries(['v3','separate'].map(arm=>{const jobs=f.jobs.filter(j=>j.conversationId===id&&j.arm===arm),rs=jobs.map(j=>results.find(r=>r.id===j.id)),complete=rs.every(r=>r?.provider?.status==='complete'),known=rs.filter(r=>Number.isFinite(r?.provider?.costUSD));return[arm,{plannedRequests:jobs.length,completeConversationResult:complete,totalElapsedMs:complete?rs.reduce((n,r)=>n+r.elapsedMs,0):null,totalCostUSD:known.length===jobs.length?known.reduce((n,r)=>n+r.provider.costUSD,0):null,partialKnownCostUSD:known.reduce((n,r)=>n+r.provider.costUSD,0)}];}))]));
 const summaries={};for(const subset of ['all','without-contested'])summaries[subset]=Object.fromEntries(CENTERS.flatMap(center=>['ro','en'].map(language=>{const rows=cells.filter(c=>c.reference.dimension===center&&c.reference.language===language&&(subset==='all'||!c.contested));return[center+':'+language,{cases:rows.length,...Object.fromEntries(['v3','separate'].map(a=>[a,{valid:rows.filter(c=>c[a].valid).length,labelCorrect:rows.filter(c=>c[a].labelCorrect).length,supportCases:rows.filter(c=>c.reference.label==='support').length,supportLabelRecovered:rows.filter(c=>c.reference.label==='support'&&c[a].labelCorrect).length}]))}];})));
 const presentations={};for(const convo of f.conversations){const built=buildConversation(convo.source);presentations[convo.id]={};
  for(const arm of ['v3','separate']){const own=results.filter(r=>r.conversationId===convo.id&&r.arm===arm).flatMap(r=>r.validation?.cells??[]);const p=presentation(built,own);
   for(const [who,cards]of Object.entries(p.participants)){const facts=deriveStructuralObservations({ownerUid:who,turns:built.normalized.turns});cards.reciprocity={facts:facts.reciprocity,interpretationAccepted:false};cards.rhythm={facts:facts.rhythm,interpretationAccepted:false};}presentations[convo.id][arm]=p;}
 }
 return{plannedCellsPerArm:144,cells,summaries,timing,presentations,semanticReviewPending:true,decision:'pending-semantic-review-not-product-acceptance',productScoresEnabled:false};
}
export async function save(f,dir=RUN,getPrior=accumulatedBudget){
 const results=await records(dir,'result-'),report={...compare(f,results),budget:await accumulatedBudget(dir,getPrior),createdAt:new Date().toISOString()};report.snapshotFile='comparison-'+randomUUID()+'.json';await exclusive(join(dir,report.snapshotFile),report);return report;
}
export async function paid(f,key,{dir=RUN,getPrior=accumulatedBudget,check=verify,fetchImpl=globalThis.fetch,lockDirs=[COMMON,V1,V2,V3,SOURCE,EXTRACTOR,RUN]}={}){
 assert(key,'setup-blocker-key-missing-in-this-process');assert(!(await names(dir)).includes('completion.json'),'batch-closed-no-restart');
 const owned=[],token=randomUUID(),controller=new AbortController(),cancel=()=>controller.abort();let started=false,stopReason=null,transient=0;
 process.once('SIGINT',cancel);process.once('SIGTERM',cancel);
 try{for(const d of lockDirs){const p=join(d,'active-run.lock');await exclusive(p,{token,pid:process.pid});owned.push(p);}
  await check();assert.equal((await records(dir,'attempt-')).length,0,'prior-attempt-no-restart');const prior=await getPrior(),total=f.jobs.reduce((n,j)=>n+micro(j.reservedUSD),0);
  assert.equal(micro(prior.reservedUSD),871549,'prior-budget-changed');assert.equal(total,114570,'approved-manifest-budget');assert(micro(prior.reservedUSD)+total<=1000000,'common-budget');
  await exclusive(join(dir,'budget-reservation.json'),{prior,manifestMicroUSD:total,capMicroUSD:1000000});started=true;
  for(const j of f.jobs){if(controller.signal.aborted){stopReason='owner-cancelled';break;}await check();const b=await accumulatedBudget(dir,getPrior);assert(micro(b.reservedUSD)+micro(j.reservedUSD)<=1000000,'common-budget');
   await exclusive(join(dir,'attempt-'+j.id+'.json'),{id:j.id,reservedUSD:j.reservedUSD,requestDigest:j.requestDigest,at:new Date().toISOString()});const start=performance.now();const r={id:j.id,conversationId:j.conversationId,arm:j.arm,center:j.center};
   console.log(JSON.stringify({id:j.id,status:'dispatching',total:f.jobs.length}));
   try{r.provider=await dispatch(j,key,{fetchImpl,signal:controller.signal});const c=f.conversations.find(c=>c.id===j.conversationId);
    r.validation=validate(r.provider.text,j,buildConversation(c.source),r.provider.status==='complete');transient=0;
    if(!r.provider.usageWithinGuard||r.provider.costUSD>j.reservedUSD)stopReason='provider-usage-or-cost-guard';
   }catch(e){const safe=/^(provider-[\w-]+|aborted-or-timeout-charge-uncertain|transport-failed-charge-uncertain|cancelled-before-dispatch)$/.test(e.message)?e.message:'local-integrity-failure';r.technicalFailure=safe;if(e.rawEnvelope!==undefined)r.rawEnvelope=e.rawEnvelope;
    if(controller.signal.aborted)stopReason='owner-cancelled';else if(errorPolicy(safe)==='fatal')stopReason=safe;else if(++transient>=2)stopReason='two-consecutive-transient-failures';}
   r.elapsedMs=performance.now()-start;await exclusive(join(dir,'result-'+j.id+'.json'),r);await save(f,dir,getPrior);console.log(JSON.stringify({id:j.id,complete:r.provider?.status==='complete',valid:r.validation?.valid??false,costUSD:r.provider?.costUSD??null,stopReason}));if(stopReason)break;
  }
  await exclusive(join(dir,'completion.json'),{at:new Date().toISOString(),stopReason,retries:0,semanticReviewPending:true});
 }catch(e){if(started&&!(await names(dir)).includes('completion.json'))await exclusive(join(dir,'completion.json'),{stopReason:'integrity-budget-storage-stop',retries:0});throw e;}
 finally{process.removeListener('SIGINT',cancel);process.removeListener('SIGTERM',cancel);for(const p of owned.reverse()){assert.equal((await json(p)).token,token);await unlink(p);}}
 return save(f,dir,getPrior);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const args=process.argv.slice(2);assert(args.length<=1&&args.every(a=>['--prepare','--paid-qa','--report'].includes(a)),'one-explicit-mode');const f=args[0]==='--prepare'?await prepare():await verify();
  if(args[0]==='--paid-qa')await paid(f,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY);
  else if(args[0]==='--report')console.log(JSON.stringify(await save(f)));
  else console.log(JSON.stringify({status:'ready-manual-start-required',requests:f.jobs.length,paidCalls:0,secretConfigured:!!(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY),budget:f.protocol.budget}));
 }catch(e){console.error(/^[\w:./ -]+$/.test(e.message)?e.message:'local-check-failed-no-secret-output');process.exitCode=1;}
}

