// One prompt-only QA candidate on already inspected material. No automatic paid invocation.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUN as BASE,OUTPUT_MAX,TOTAL_MS} from './probe-four-centers.mjs';
import {assessMinimal,SCHEMA} from './probe-minimal-analysis.mjs';
import {LOCK,LIMITS,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';

export const RUN=resolve('output/private-evaluation/2026-11-07-postanalysis-four-centers-delimited-1');
export const BASELINE_SHA='31669cca1cab207630626caf09164044e6a2afb2a652ace183afd345aaeab91f';
export const CENTERS=Object.freeze(['clarity','continuity','listening','expression']);
export const DELIMITATIONS=`Delimitări ale criteriilor existente:
Claritate: evaluează inteligibilitatea contribuției B. Lipsa relevanței față de A sau lipsa unei opinii personale nu demonstrează neclaritate.
Continuitate: evaluează dezvoltarea subiectului. Încălcarea unei restricții nu demonstrează singură deraierea; o confirmare generică nu demonstrează automat nici dezvoltare, nici ruptură.
Ascultare: identifică informația ori restricția concretă și modul demonstrabil în care B o tratează. Primirea notificării nu dovedește înțelegerea. Absența dovezii pozitive nu justifică singură o observație negativă.
Exprimare: identifică ideea, preferința, trăirea, alegerea identificabilă sau limita proprie. Autoratul unui fapt, formularea la persoana întâi și relevanța conversațională nu sunt suficiente.
Centrele pot avea rezultate diferite pentru aceeași replică. Fiecare explicație trebuie susținută prin propriul criteriu.
Explicațiile rămân în română, iar citatele se copiază exact din original, în limba sursei. Nu traduce în interiorul ghilimelelor.`;
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const wire=v=>Buffer.from(JSON.stringify(v),'utf8');
const pretty=v=>Buffer.from(JSON.stringify(v,null,2)+'\n','utf8');
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});

export function candidateBody(executed){
 assert.equal(executed.messages.length,2);assert.equal(executed.messages[0].role,'system');assert.equal(executed.messages[1].role,'user');
 assert(!executed.messages[0].content.includes(DELIMITATIONS),'candidate-already-applied');
 const candidate=structuredClone(executed);candidate.messages[0].content+='\n\n'+DELIMITATIONS;
 assert.deepEqual({...candidate,messages:executed.messages},executed,'non-prompt-change');assert.deepEqual(candidate.messages[1],executed.messages[1],'input-changed');
 assert.deepEqual(candidate.response_format.json_schema.schema,SCHEMA);assert.equal(candidate.max_tokens,OUTPUT_MAX);
 return candidate;
}

async function budgetLedger(){
 const list=[];
 for(const d of await readdir(resolve('output/private-evaluation'),{withFileTypes:true}))if(d.isDirectory()){
  const path=join(resolve('output/private-evaluation'),d.name,'attempt.json');if(path===join(RUN,'attempt.json'))continue;
  try{const a=await json(path);if(Number.isSafeInteger(a.capMicroUSD))list.push({path,capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 list.sort((a,b)=>a.path.localeCompare(b.path));assert.equal(Math.max(...list.map(x=>x.capMicroUSD)),1185778,'budget-needs-reconciliation');return list;
}

// Read executed frozen bytes; do not regenerate/retrain/re-adjudicate the baseline.
export async function assemble(){
 const mb=await readFile(join(BASE,'manifest.json')),base=JSON.parse(mb);assert.equal(sha(mb),BASELINE_SHA);
 assert.equal(base.model,'meta-llama/Llama-3.3-70B-Instruct-Turbo');assert.equal(base.endpoint,'https://api.deepinfra.com/v1/openai/chat/completions');
 const [attempt,done,review,summary,verification]=await Promise.all(['attempt.json','completion.json','semantic-judgments.json','summary.json','verification.json'].map(n=>json(join(BASE,n))));
 assert.equal(attempt.manifestSha256,BASELINE_SHA);assert.equal(attempt.capMicroUSD,1185778);assert.equal(attempt.priorReservedMicroUSD+attempt.reservationMicroUSD,attempt.capMicroUSD);
 assert.equal(done.attemptedRequests,32);assert.equal(done.usableAnalyses,32);assert.equal(done.stopped,null);assert.equal(done.noNextRun,true);
 assert.equal(review.manifestSha256,BASELINE_SHA);assert.equal(summary.totals.conclusionAgreement,99);assert.equal(summary.totals.sourceSupportedConclusionAndExplanation,96);assert.equal(summary.totals.fullySupportedIncludingCitations,77);
 assert.equal(verification.manifestSha256,BASELINE_SHA);
 for(const f of verification.outputs)assert.equal(sha(await readFile(join(BASE,f.path))),f.sha256,'baseline-review-changed');
 for(const f of base.artifacts)assert.equal(sha(await readFile(join(BASE,f.path))),f.sha256,'baseline-artifact-changed');
 const originalInventory=await json(join(BASE,'baseline-inventory.json'));
 for(const f of originalInventory.files)assert.equal(sha(await readFile(join(originalInventory.directory,f.path))),f.sha256,'historical-cr-baseline-changed');
 const corpus=await json(join(BASE,'corpus.json')),refs=await json(join(BASE,'references.json')),files={},bodies=[],requests=[],diffs=[],baselineCitation=[];
 for(const q of base.requests){
  const bytes=await readFile(join(BASE,q.body.path));assert.equal(sha(bytes),q.body.sha256);const executed=JSON.parse(bytes);
  const [r,a,raw,analysis]=await Promise.all([json(join(BASE,'result-'+q.id+'.json')),json(join(BASE,'attempt-'+q.id+'.json')),readFile(join(BASE,'reply-'+q.id+'.txt'),'utf8'),readFile(join(BASE,'analysis-'+q.id+'.txt'),'utf8')]);
  assert.equal(r.requestSha256,q.body.sha256);assert.equal(a.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,BASELINE_SHA);assert.equal(raw,r.reply);assert.equal(analysis,r.analysis);
  const reproduced=assessMinimal({...r.transport,raw:r.rawEnvelope},q,base.model,'offline-not-a-secret');for(const[k,v]of Object.entries(reproduced))assert.deepEqual(r[k],v,'baseline-receipt-changed');
  assert.equal(r.usableAnalysis,true);assert.equal(r.outsideReservation,false);
  const e=corpus.find(e=>e.id===q.target);assert(e);assert.deepEqual(e.messages.map(m=>m.id),e.target.eligible_ids);assert.equal(e.messages.at(-1).author,e.target.author);
  const body=candidateBody(executed),candidate=wire(body),inputGuard=candidate.length+4096;assert(inputGuard<=98304,'input-guard-exceeded');
  const reservation=Math.ceil((inputGuard*10+body.max_tokens*32)*125/10000);
  files[q.body.path]=candidate;bodies.push(body);requests.push({...q,body:info(q.body.path,candidate),baselineBodySha256:q.body.sha256,inputGuard,reservationMicroUSD:reservation});
  diffs.push({target:q.target,baselineBodySha256:q.body.sha256,candidateBodySha256:sha(candidate),changedPaths:['messages[0].content: append only'],userMessageIdentical:true,allOtherFieldsIdentical:true,
   baselineSystem:executed.messages[0].content,candidateSystem:body.messages[0].content});
  baselineCitation.push({target:q.target,audit:auditLiteralCitations(analysis,e.messages)});
 }
 assert.equal(requests.length,32);assert.equal(refs.length,128);
 const baselineInventory=[];for(const n of(await readdir(BASE)).sort())baselineInventory.push(info(n,await readFile(join(BASE,n))));
 for(const name of ['corpus.json','references.json','rubrics.json','overlap-check.json','baseline-open-issues.json'])files[name]=await readFile(join(BASE,name));
 files['baseline-inventory.json']=pretty({directory:BASE,manifestSha256:BASELINE_SHA,files:baselineInventory,historicalScoresUnchanged:true});
 files['baseline-judgments.json']=await readFile(join(BASE,'semantic-judgments.json'));files['baseline-summary.json']=await readFile(join(BASE,'summary.json'));
 files['baseline-citation-check.json']=pretty({method:'Same literal matching check, no baseline text repairs or rescoring.',rows:baselineCitation});
 const boundaries=review.rows.flatMap(r=>CENTERS.filter(c=>r.cells[c].referenceBoundaryForDiscussion).map(c=>({target:r.targetId,center:c,reference:r.cells[c].reference,note:r.cells[c].note})));
 assert.equal(boundaries.length,6);
 files['reference-boundaries.json']=pretty({version:'preserved-four-center-boundaries-1',fixedLabelsUnchanged:true,rows:boundaries});
 files['request-diff.json']=pretty(diffs);files['prompt-addition.txt']=Buffer.from(DELIMITATIONS+'\n','utf8');
 const blank={claimAsWritten:null,interpretedLabelForComparison:null,interpretationStatus:null,agreesWithFixedReference:null,concreteCorrectExplanation:null,evidenceContentSupportedInEligiblePrefix:null,
  semanticallySupportedConclusionAndExplanation:null,fullySupportedIncludingCitations:null,positiveBehaviorOmitted:null,unjustifiedObservation:null,abstentionHasRealLack:null,contradiction:null,note:null};
 files['review-blank.json']=pretty({state:'blank-before-predictions',provenance:'Future documented AI review, not independent human validation',rows:corpus.map(e=>({targetId:e.id,family:e.family,inputLanguage:e.language,analysis:null,quoteAudit:null,cells:Object.fromEntries(CENTERS.map(c=>[c,structuredClone(blank)]))}))});
 files['comparison-blank.json']=pretty({state:'pending-not-scored',units:128,baselineProvenance:review.provenance,sourceManifestSha256:BASELINE_SHA,
  rows:corpus.flatMap(e=>CENTERS.map(center=>({target:e.id,center,language:e.language,conclusionCorrection:null,conclusionRegression:null,explanationCorrection:null,explanationRegression:null,evidenceCorrection:null,evidenceRegression:null,technicalFailure:null,referenceBoundary:null,note:null})))});
 files['protocol.json']=pretty({version:'four-center-prompt-delimitations-comparison-1',
  scope:'One candidate on the exact 32 already inspected targets, 128 judgments, 16 scenes/14 families with EN adaptations. Development diagnostic only, not a new generalization test.',
  intervention:'Only messages[0].content changes: append the owner-specified center boundaries and original-language quotation rule. No examples, target labels or case-specific instructions.',
  preserved:'Executed baseline messages[1], every prefix/author/ID, corpus, references, rubrics/policy 2, model, endpoint, generation, minimal schema, decoder and transport limits. No head training or application edits.',
  output:'Exactly one analysis string; ordinary Romanian explanations and short original-language quotes. No complex schema, scores, verdict fields or character cap. The baseline 1536 output tokens and 1–2 sentences per center remain.',
  citations:'Add local observation audit only. Literal comparison without Unicode/case/space normalization, translation or automatic replacement. Check complete and distinct quotes. An exact match does not prove relevance, sufficient evidence or semantic correctness; unmatched/missing quotes do not become correct abstention.',
  references:'Same fixed AI references/provenance, not human gold. Six boundary cells are frozen separately and retained in all denominators. No relabeling, automatic adjudication or adjusted scores.',
  relecture:'Record candidate actual claims, evidence and explanations per center/language before producing paired changes. Review remains AI, not independent human validation. Wrong-axis/mixed/inconclusive statements stay visible, not forced into a favorable class.',
  comparison:'Reuse baseline results, do not rerun them. Compare the same 128 planned cells: label/conclusion agreement, explanation and grounding, full verified quotation/real absence; corrections and regressions per axis and center/language. Report recovered support/counter with denominators, unsupported observations, justified/false abstentions, technical failures and inconclusive claims. Do not discard failed pairs or select centers from different arms.',
  citationMetric:'Keep the baseline separation: 99/128 conclusion agreement, 96/128 source-supported conclusion+explanation, 77/128 also citation-compliant. For an observed behavior require verified relevant B quotation within the same analysis plus semantic correctness; a real absence needs correct explanation, not invented behavioral evidence. No mandatory A/B locator fields are added.',
  boundaryReporting:'Show the six flagged cells separately, without excluding them from the main 128-cell table. A model disagreement does not decide their labels.',
  causality:'Prompt-only wire change and fixed material support a paired development diagnostic. Model nondeterminism and provider/load/time differ between historical and current calls. No independent generalization or causal latency improvement is demonstrated.',
  execution:'Fixed previous order, 32 one-target serial requests, no retry/fallback. Retain complete invalid JSON/semantic errors and continue. Stop on HTTP/auth/schema error, transport, incomplete/empty raw reply, wrong model, integrity, time or budget guard.',
  next:'No automatic reformulation, next batch, six-center run, real conversations, integration, deploy or score activation. Reciprocity/Rhythm calculators unchanged.'});
 const ledger=await budgetLedger(),reserve=requests.reduce((s,q)=>s+q.reservationMicroUSD,0),prior=attempt.capMicroUSD;
 const manifest={version:'four-center-minimal-prompt-delimitations-1',state:'prepared-owner-launch-only',model:base.model,endpoint:base.endpoint,method:'POST',qaOnly:true,developmentOnly:true,
  realConversations:false,deploy:false,productScoresEnabled:false,requestedCalls:32,paidCalls:0,retries:0,fallback:false,redirects:false,serial:true,
  scope:{...base.scope,alreadyInspectedMaterial:true,newGeneralizationTest:false},requestOrder:base.requestOrder,requests,classInventory:base.classInventory,
  generation:base.generation,schema:base.schema,limitsMs:base.limitsMs,responseBytesMaximum:base.responseBytesMaximum,
  changedPaths:['messages[0].content: append delimitations only'],localMeasurementOnly:'Add literal-citation report; no effect on request/decoder or response repair.',
  sourceBaseline:{directory:BASE,manifestSha256:BASELINE_SHA,rerun:false,conclusionAgreement:99,sourceSupportedConclusionAndExplanation:96,includingCitations:77},
  artifacts:Object.entries(files).map(([path,b])=>info(path,b)),
  budgetMicroUSD:{priorReserved:prior,currentCap:prior,currentAvailable:0,requestedReservation:reserve,requestedCumulativeCap:prior+reserve,retainAllPreviousReservations:true,
   basis:base.budgetMicroUSD.basis,previousAttemptCaps:ledger,interruption:'Reserve the whole batch once, retained on interruption; per-request parts do not reserve again.'},
  launchGate:'Exact manifest SHA and cumulative cap required; one durable attempt only. Prepare/status/tests have no paid calls.'};
 return{manifest,files,bodies,corpus,refs,baseline:base};
}

async function exclusive(path,data){const f=await open(path,'wx');try{await f.writeFile(data);await f.sync();}finally{await f.close();}}
const receipt=(name,v)=>exclusive(join(RUN,name),pretty(v));
export function verifyApproval(args,m,hash){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+hash,'--cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'exact-manifest-hash-and-cap-required');}
export async function verifyFrozen(){
 const names=(await readdir(RUN)).sort();assert(!names.includes('attempt.json'),'batch-already-attempted-no-retry');
 const c=await assemble(),mb=await readFile(join(RUN,'manifest.json'));assert.deepEqual(mb,pretty(c.manifest),'manifest-bytes-changed');
 assert.deepEqual(names,['manifest.json',...Object.keys(c.files)].sort(),'prepared-directory-changed');
 for(const a of c.manifest.artifacts){const b=await readFile(join(RUN,a.path));assert.equal(sha(b),a.sha256);assert.deepEqual(b,c.files[a.path]);}
 return{...c,manifestSha:sha(mb)};
}

async function paid(args,key){
 assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-blocker-key-missing-or-invalid-in-this-process');
 const start=performance.now(),stop=start+TOTAL_MS,prep=start+LIMITS.prepare,token=randomUUID();
 const stopAt=(at,reason)=>setTimeout(()=>{console.error(reason);process.exit(1);},Math.max(0,Math.ceil(at-performance.now())));
 const watchdog=stopAt(stop,'batch-total-deadline-reservation-kept-no-retry');let phase=stopAt(prep,'preparation-deadline-no-dispatch'),owns=false;
 try{
  await exclusive(LOCK,JSON.stringify({token,pid:process.pid,run:RUN}));owns=true;const c=await verifyFrozen(),m=c.manifest,b=m.budgetMicroUSD;verifyApproval(args,m,c.manifestSha);
  assert(performance.now()<prep,'preparation-deadline-no-dispatch');
  await receipt('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,callsMaximum:32,retries:0,fallback:false,
   priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,qaOnly:true});
  clearTimeout(phase);phase=null;const results=[];let stopped=null;
  for(const q of m.requests){
   assert(performance.now()<stop-LIMITS.total,'insufficient-time-for-next-request');const bytes=c.files[q.body.path];assert.equal(sha(bytes),q.body.sha256,'request-integrity-before-send');
   await receipt('attempt-'+q.id+'.json',{at:new Date().toISOString(),requestSha256:q.body.sha256,manifestSha256:c.manifestSha,target:q.target,family:q.family,
    inputLanguage:q.inputLanguage,reservationPartOfBatchMicroUSD:q.reservationMicroUSD,noRetry:true});
   console.log('Delimitări '+q.id+'/32, '+q.target+': cerere unică trimisă; nu relansa.');
   const until=Math.min(performance.now()+LIMITS.total,stop-LIMITS.save);
   const outcome=await receive(bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:m.responseBytesMaximum,networkUntil:until-LIMITS.save});
   phase=stopAt(Math.min(performance.now()+LIMITS.save,until),'receipt-deadline-reservation-kept-no-retry');
   const r=assessMinimal(outcome,q,m.model,key),e=c.corpus.find(e=>e.id===q.target);
   const citationAudit=auditLiteralCitations(r.usableAnalysis?r.analysis:null,e.messages);
   await receipt('result-'+q.id+'.json',{...r,target:q.target,family:q.family,inputLanguage:q.inputLanguage,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,
    meteringUnknown:r.conservativeCostMicroUSD===null,noRetry:true,citationAudit});
   if(r.reply!==null)await exclusive(join(RUN,'reply-'+q.id+'.txt'),r.reply);if(r.analysis!==null)await exclusive(join(RUN,'analysis-'+q.id+'.txt'),r.analysis);
   console.log('\n--- '+q.target+' ---\n'+(r.usableAnalysis?r.analysis:r.reply??'[fără răspuns]')+'\n--- sfârșit ---');
   clearTimeout(phase);phase=null;results.push(r);console.log(JSON.stringify({target:q.target,httpStatus:r.transport.httpStatus,JSONStatus:r.jsonValidation.status,
    usableAnalysis:r.usableAnalysis,quoteOccurrences:citationAudit.total??null,exactQuotes:citationAudit.exact??null,costEstimateUSD:r.providerEstimatedCostUSD}));
   if(r.transport.error||!r.completeReply||r.outsideReservation===true){stopped=r.transport.error||(r.outsideReservation?'budget-or-usage-guard-exceeded':'incomplete-or-empty-raw-reply');break;}
  }
  phase=stopAt(Math.min(performance.now()+LIMITS.save,stop),'completion-deadline-reservation-kept-no-retry');
  const summary={at:new Date().toISOString(),elapsedMs:performance.now()-start,plannedRequests:32,attemptedRequests:results.length,
   completeReplies:results.filter(r=>r.completeReply).length,JSONConforming:results.filter(r=>r.jsonValidation.status==='valid').length,usableAnalyses:results.filter(r=>r.usableAnalysis).length,
   plannedBehaviorJudgments:128,semanticReview:results.some(r=>r.usableAnalysis)?'pending-not-automatically-scored':'not-measured',stopped,noNextRun:true,capMicroUSD:b.requestedCumulativeCap};
  await receipt('completion.json',summary);return summary;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const args=process.argv.slice(2);
  if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
  else if(args.length===1&&args[0]==='--prepare'){
   const c=await assemble();await mkdir(RUN);for(const[n,b]of Object.entries(c.files))await exclusive(join(RUN,n),b);await receipt('manifest.json',c.manifest);
   const f=await verifyFrozen();console.log(JSON.stringify({status:'prepared-no-paid-calls',manifestSha256:f.manifestSha,budgetMicroUSD:c.manifest.budgetMicroUSD,requests:32,judgments:128}));
  }else if(!args.length){const c=await verifyFrozen();console.log(JSON.stringify({status:'verified-not-dispatched',manifestSha256:c.manifestSha,budgetMicroUSD:c.manifest.budgetMicroUSD,paidCalls:0}));}
  else throw new Error('one-explicit-mode-required');
 }catch(e){console.error(/^[a-z0-9-]{1,140}$/.test(e.message)?e.message:'local-check-failed');process.exitCode=1;}
}
