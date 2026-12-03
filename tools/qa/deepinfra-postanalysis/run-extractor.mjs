// Manual fictional QA only. No retries, training, response repair or product integration.
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {RUN,verify,body} from './prepare-extractor.mjs';
import {MODEL,CENTERS,VERSION,buildConversation,validate,presentation} from './extractor.mjs';
import {digest} from './contract-v3.mjs';
import {budget as priorBudget,RUN as FEWSHOT} from './compare-fewshot.mjs';
import {RUN as V3} from './batch-v3.mjs';
import {RUN as V2,V1,errorPolicy} from './batch-v2.mjs';
const COMMON=resolve('output/private-evaluation/deepinfra-qa-budget-1');
const CODE=['run-extractor.mjs','test-run-extractor.mjs'].map(n=>'tools/qa/deepinfra-postanalysis/'+n);
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const serial=x=>JSON.stringify(x,null,2)+'\n';
const exclusive=(p,x)=>writeFile(p,serial(x),{flag:'wx'});
const names=async p=>readdir(p).catch(e=>{if(e.code==='ENOENT')return[];throw e;});
const records=async(dir,prefix)=>Promise.all((await names(dir)).filter(n=>n.startsWith(prefix)&&n.endsWith('.json')).sort().map(n=>json(join(dir,n))));
const micro=x=>Math.ceil(x*1e6-1e-8);
export async function freezeRunner(){
 await verify();const sources=[];
 for(const path of [...CODE,join(RUN,'lock.json')])sources.push({path,sha256:digest(await readFile(path))});
 await exclusive(join(RUN,'runner-freeze.json'),{version:VERSION,sources,paidCalls:0,executionGate:'Explicit manual --paid-qa only; no automatic dispatch.'});
 return verifyRunner();
}
export async function verifyRunner(){
 const f=await verify(),lock=await json(join(RUN,'runner-freeze.json'));assert.equal(lock.version,VERSION);
 for(const s of lock.sources)assert.equal(digest(await readFile(s.path)),s.sha256,'runner-integrity');
 assert.equal(f.jobs.length,12);assert.equal(new Set(f.jobs.map(j=>j.id)).size,12);
 assert(f.jobs.every(j=>/^[A-Za-z0-9-]+$/.test(j.id)),'job-id');
 return f;
}
export async function budget(dir=RUN,getPrior=priorBudget){
 const prior=await getPrior(),attempts=await records(dir,'attempt-'),results=await records(dir,'result-');let reserved=micro(prior.reservedUSD),cost=0,unknown=0;
 for(const a of attempts){assert(Number.isFinite(a.reservedUSD)&&a.reservedUSD>0,'attempt-budget');const c=results.find(r=>r.id===a.id)?.provider?.costUSD;
  assert(c===undefined||Number.isFinite(c)&&c>=0,'record-cost');reserved+=Math.max(micro(a.reservedUSD),micro(c??0));if(c===undefined)unknown++;else cost+=c;
 }
 return{capUSD:1,prior,reservedUSD:reserved/1e6,knownCostUSD:prior.knownCostUSD+cost,currentKnownCostUSD:cost,unknownCostAttempts:prior.unknownCostAttempts+unknown,remainingUSD:(1000000-reserved)/1e6};
}
export async function dispatch(job,key,{fetchImpl=globalThis.fetch,signal}={}){
 assert(key,'setup-blocker-key-missing-in-this-process');const request=body(job);assert.equal(digest(JSON.stringify(request)),job.requestDigest,'request-integrity');
 const controller=new AbortController(),abort=()=>controller.abort();if(signal?.aborted)throw Error('cancelled-before-dispatch');signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,job.timeoutMs),start=performance.now();let rawEnvelope;
 try{
  const r=await fetchImpl('https://api.deepinfra.com/v1/openai/chat/completions',{method:'POST',redirect:'error',signal:controller.signal,headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(request)});
  if(!r.ok)throw Error('provider-http-'+r.status);const headersMs=performance.now()-start,chunks=[],reader=r.body.getReader();let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>job.responseBytesMaximum){await reader.cancel();throw Error('provider-response-too-large');}chunks.push(value);}
  rawEnvelope=Buffer.concat(chunks).toString('utf8');let e;try{e=JSON.parse(rawEnvelope);}catch{throw Error('provider-invalid-envelope');}
  if(e.model!==MODEL)throw Error('provider-model-mismatch');const u=e.usage,c=e.choices?.[0];
  if(!Number.isSafeInteger(u?.prompt_tokens)||u.prompt_tokens<0||!Number.isSafeInteger(u?.completion_tokens)||u.completion_tokens<0)throw Error('provider-usage-unavailable');
  const metered=(u.prompt_tokens*.10+u.completion_tokens*.32)/1e6,invoice=e.inference_status?.cost;
  if(invoice!==undefined&&(!Number.isFinite(invoice)||invoice<0))throw Error('provider-cost-invalid');
  return{model:e.model,status:c?.finish_reason==='stop'&&typeof c?.message?.content==='string'?'complete':'incomplete',text:c?.message?.content??null,rawEnvelope,
   finishReason:c?.finish_reason??null,usage:{input:u.prompt_tokens,output:u.completion_tokens},costUSD:Math.max(metered,invoice??0),meteredCostUSD:metered,invoiceCostUSD:invoice??null,
   usageWithinGuard:u.prompt_tokens<=job.inputUpper&&u.completion_tokens<=job.outputMaximum,timing:{headersMs,completeMs:performance.now()-start,firstContentMs:null}};
 }catch(e){const code=/^provider-[\w-]+$/.test(e.message)?e.message:controller.signal.aborted?'aborted-or-timeout-charge-uncertain':'transport-failed-charge-uncertain';
  throw Object.assign(Error(code),rawEnvelope===undefined?{}:{rawEnvelope});
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
export async function saveReport(frozen,dir=RUN,getPrior=priorBudget){
 const attempts=await records(dir,'attempt-'),results=await records(dir,'result-'),perCenter={};
 for(const center of CENTERS){const rows=results.flatMap(r=>r.validation?.rows??[]).filter(r=>r.center===center);perCenter[center]={emitted:rows.length,valid:rows.filter(r=>r.valid).length,invalid:rows.filter(r=>!r.valid).length};}
 const report={version:VERSION,createdAt:new Date().toISOString(),plannedRequests:frozen.jobs.length,attempted:attempts.length,received:results.filter(r=>r.provider).length,receivedEnvelopes:results.filter(r=>r.provider||r.rawEnvelope!==undefined).length,
  completeResponses:results.filter(r=>r.provider?.status==='complete').length,fullyMechanicallyValidResponses:results.filter(r=>r.validation?.status==='complete').length,
  technicalFailures:results.filter(r=>r.technicalFailure).length,unattempted:frozen.jobs.filter(j=>!attempts.some(a=>a.id===j.id)).map(j=>j.id),
  rows:results.map(r=>({id:r.id,language:r.language,cohort:r.cohort,status:r.validation?.status??'technical-unavailable',observations:r.validation?.status==='technical-unavailable'?null:r.validation?.rows.filter(x=>x.kind==='observations').length??null,
   uncertainties:r.validation?.status==='technical-unavailable'?null:r.validation?.rows.filter(x=>x.kind==='uncertainties').length??null,costUSD:r.provider?.costUSD??null,elapsedMs:r.elapsedMs,technicalFailure:r.technicalFailure??null})),
  perCenter,budget:await budget(dir,getPrior),semanticMetrics:null,semanticReviewRequired:true,
  note:'Mechanical validity is not semantic correctness. Review every emitted row and all reference omissions. Missing results are not abstentions.',productAcceptance:false,productScoresEnabled:false};
 // Append-only snapshots avoid replacement races and preserve every prior checkpoint.
 report.snapshotFile='execution-report-'+randomUUID()+'.json';await exclusive(join(dir,report.snapshotFile),report);return report;
}
export async function paid(frozen,key,{dir=RUN,lockDirs=[COMMON,V1,V2,V3,FEWSHOT,RUN],getPrior=priorBudget,check=verifyRunner,fetchImpl=globalThis.fetch}={}){
 assert(key,'setup-blocker-key-missing-in-this-process');assert(!(await names(dir)).includes('completion.json'),'batch-closed-no-restart');
 const token=randomUUID(),owned=[],controller=new AbortController(),cancel=()=>controller.abort();let stopReason=null,transient=0,started=false;
 process.once('SIGINT',cancel);process.once('SIGTERM',cancel);
 try{
  for(const p of lockDirs.map(p=>join(p,'active-run.lock'))){await exclusive(p,{token,pid:process.pid,run:dir});owned.push(p);}
  await check();assert.equal((await records(dir,'attempt-')).length,0,'prior-attempt-no-restart');const b=await budget(dir,getPrior),reservation=frozen.jobs.reduce((n,j)=>n+micro(j.reservedUSD),0);
  assert(micro(b.reservedUSD)+reservation<=1000000,'whole-manifest-budget');
  await exclusive(join(dir,'budget-reservation.json'),{at:new Date().toISOString(),prior:b,manifestMicroUSD:reservation,capMicroUSD:1000000});started=true;
  for(const job of frozen.jobs){
   if(controller.signal.aborted){stopReason='owner-cancelled';break;}await check();const current=await budget(dir,getPrior);assert(micro(current.reservedUSD)+micro(job.reservedUSD)<=1000000,'common-budget');
   await exclusive(join(dir,'attempt-'+job.id+'.json'),{id:job.id,conversationId:job.conversationId,reservedUSD:job.reservedUSD,requestDigest:job.requestDigest,at:new Date().toISOString()});
   const start=performance.now();let record={id:job.id,conversationId:job.conversationId,language:job.language,cohort:job.cohort};
   console.log(JSON.stringify({id:job.id,status:'dispatching',completed:(await records(dir,'result-')).length,total:frozen.jobs.length}));
   try{
    record.provider=await dispatch(job,key,{fetchImpl,signal:controller.signal});
    const c=frozen.conversations.find(c=>c.id===job.conversationId),built=buildConversation(c.source);
    record.validation=validate(record.provider.text,built,{complete:record.provider.status==='complete'});record.presentation=presentation(built,record.validation);transient=0;
    if(!record.provider.usageWithinGuard||record.provider.costUSD>job.reservedUSD)stopReason='provider-usage-or-cost-guard';
   }catch(e){const safe=/^(?:provider-[\w-]+|aborted-or-timeout-charge-uncertain|transport-failed-charge-uncertain|cancelled-before-dispatch)$/.test(e.message)?e.message:'local-integrity-failure';
    record.technicalFailure=safe;if(e.rawEnvelope!==undefined)record.rawEnvelope=e.rawEnvelope;
    if(controller.signal.aborted)stopReason='owner-cancelled';else if(errorPolicy(safe)==='fatal')stopReason=safe;else if(++transient>=2)stopReason='two-consecutive-transient-failures';
   }
   record.elapsedMs=performance.now()-start;await exclusive(join(dir,'result-'+job.id+'.json'),record);await saveReport(frozen,dir,getPrior);
   console.log(JSON.stringify({id:job.id,complete:record.provider?.status==='complete',mechanicallyValid:record.validation?.status==='complete',costUSD:record.provider?.costUSD??null,stopReason}));if(stopReason)break;
  }
  await exclusive(join(dir,'completion.json'),{at:new Date().toISOString(),stopReason,retries:0,semanticReviewPending:true});
 }catch(e){if(started&&!(await names(dir)).includes('completion.json'))await exclusive(join(dir,'completion.json'),{at:new Date().toISOString(),stopReason:'integrity-budget-storage-stop',retries:0});throw e;
 }finally{
  process.removeListener('SIGINT',cancel);process.removeListener('SIGTERM',cancel);
  for(const p of owned.reverse()){assert.equal((await json(p)).token,token,'lock-ownership');await unlink(p);}
 }
 return saveReport(frozen,dir,getPrior);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const args=process.argv.slice(2);assert(args.length<=1&&args.every(a=>['--freeze','--paid-qa','--report'].includes(a)),'one-explicit-mode');
  const f=args[0]==='--freeze'?await freezeRunner():await verifyRunner();f.conversations=await json(join(RUN,'conversations.json'));
  if(args[0]==='--paid-qa')await paid(f,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY);
  else if(args[0]==='--report')console.log(JSON.stringify(await saveReport(f)));
  else console.log(JSON.stringify({status:'ready-manual-start-required',requests:f.jobs.length,paidCalls:0,secretConfigured:!!(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY),budget:await budget(),newReservationUSD:f.protocol.budget.wholeManifestReservationUSD}));
 }catch(e){console.error(/^[\w:./ -]+$/.test(e.message)?e.message:'local-check-failed-no-secret-output');process.exitCode=1;}
}
