// One prompt-only development diagnostic. No dispatch from prepare/status/tests.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {TASK} from './probe-four-centers.mjs';
import {DELIMITATIONS} from './probe-four-centers-delimited.mjs';
import {SCHEMA,assessMinimal} from './probe-minimal-analysis.mjs';
import {LOCK,LIMITS,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';

export const RUN=resolve('output/private-evaluation/2026-11-08-postanalysis-criterion-check-1');
export const BASE=resolve('output/private-evaluation/2026-11-08-postanalysis-evidence-first-comparison-1');
export const BASE_SHA='7f1e1edb06fa5378682ad8a1b7d3e052c72a9195bd0c0b549129ba60da7df230';
export const REGISTER=resolve('tools/qa/deepinfra-postanalysis/baseline-reference.json');
export const REGISTER_SHA='de7bd5a3658c0405123c25a609ab478a3de85ea4f60be12a031a224fcfb639e3';
export const CURRENT_CAP=1322762;
export const CENTERS=['clarity','continuity','listening','expression'];
export const TOTAL_MS=24*LIMITS.total+20000;
export const OLD_CORE=DELIMITATIONS.split('\n').slice(1,5).join('\n');
export const NEW_CORE=`Claritate: Se înțelege sensul lui B? Inteligibilitatea nu depinde de adevăr, relevanță sau existența unei opinii; un referent necesar indisponibil nu se presupune.
Continuitate: B dezvoltă tema sau trece demonstrabil la alta? O soluție poate continua tema chiar încălcând o condiție; confirmarea fără dezvoltare nu demonstrează ruptura.
Ascultare: Ce informație concretă din A sau istoricul eligibil este folosită în B? Primirea ori confirmarea nu demonstrează singură preluarea. Lipsa preluării nu demonstrează automat deformare, ignorare relevantă ori concluzie incompatibilă; acestea cer dovadă proprie.
Exprimare: Ce idee, preferință, trăire, alegere ori limită proprie identifici în B folosind contextul disponibil? Persoana întâi nu transformă faptul exterior în poziție proprie; separă poziția autorului de relatarea altcuiva, inclusiv în conținutul mixt.`;
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const wire=x=>Buffer.from(JSON.stringify(x),'utf8');
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n','utf8');
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
const SELF=fileURLToPath(import.meta.url);

export function candidateBody(executed){
 const b=structuredClone(executed);assert.equal(b.messages.length,2);assert.equal(b.messages[0].role,'system');assert.equal(b.messages[1].role,'user');
 assert.equal(b.messages[0].content.split(OLD_CORE).length,2,'baseline-block-missing-or-repeated');
 assert(b.messages[1].content.endsWith(TASK),'baseline-terminal-task-changed');
 b.messages[0].content=b.messages[0].content.replace(OLD_CORE,NEW_CORE);
 assert.deepEqual({...b,messages:executed.messages},executed,'non-prompt-change');assert.deepEqual(b.messages[1],executed.messages[1],'input-or-task-changed');
 assert.deepEqual(b.response_format.json_schema.schema,SCHEMA);assert.equal(b.max_tokens,1536);return b;
}

async function ledger(){
 const rows=[];
 for(const d of await readdir(resolve('output/private-evaluation'),{withFileTypes:true}))if(d.isDirectory()){
  const p=join(resolve('output/private-evaluation'),d.name,'attempt.json');if(p===join(RUN,'attempt.json'))continue;
  try{const bytes=await readFile(p),a=JSON.parse(bytes);if(Number.isSafeInteger(a.capMicroUSD))rows.push({...info(p,bytes),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 rows.sort((a,b)=>a.path.localeCompare(b.path));assert.equal(Math.max(...rows.map(x=>x.capMicroUSD)),CURRENT_CAP,'budget-needs-reconciliation');return rows;
}

export async function assemble(){
 const mb=await readFile(join(BASE,'manifest.json')),base=JSON.parse(mb),rb=await readFile(REGISTER),reg=JSON.parse(rb);
 assert.equal(sha(mb),BASE_SHA);assert.equal(sha(rb),REGISTER_SHA);assert.equal(reg.perCenterArmMixing,false);assert.equal(reg.productAccepted,false);
 for(const f of [...base.artifacts,...base.sourceArtifacts])assert.equal(sha(await readFile(f.path.includes(':')?f.path:join(BASE,f.path))),f.sha256,'frozen-source-changed');
 const verification=await json(join(BASE,'verification.json'));
 for(const f of verification.outputs)assert.equal(sha(await readFile(join(BASE,f.path))),f.sha256,'final-report-changed');
 const done=await json(join(BASE,'completion.json'));assert.equal(done.attemptedRequests,48);assert.equal(done.usableAnalyses,48);assert.equal(done.stopped,null);
 const review=await json(join(BASE,'semantic-judgments.json')),summary=await json(join(BASE,'summary.json')),oldProtocol=await json(join(BASE,'protocol.json'));
 assert.equal(sha(await readFile(reg.comparison.review.path)),reg.comparison.review.sha256);assert.equal(sha(await readFile(reg.comparison.summary.path)),reg.comparison.summary.sha256);
 assert.equal(summary.decision.advance,false);
 const corpus=await json(join(BASE,'corpus.json')),refs=await json(join(BASE,'references.json')),files={},requests=[],diffs=[],baselineOutputs=[];
 for(const[i,q]of base.requests.filter(q=>q.arm==='base').entries()){
  const bytes=await readFile(join(BASE,q.body.path));assert.equal(sha(bytes),q.body.sha256);
  const result=await json(join(BASE,'result-'+q.id+'.json')),a=await json(join(BASE,'attempt-'+q.id+'.json'));
  assert.equal(result.requestSha256,q.body.sha256);assert.equal(a.requestSha256,q.body.sha256);assert.equal(result.manifestSha256,BASE_SHA);
  const reproduced=assessMinimal({...result.transport,raw:result.rawEnvelope},q,base.model,'offline-not-a-secret');
  for(const[k,v]of Object.entries(reproduced))assert.deepEqual(result[k],v,'baseline-receipt-changed');
  assert.equal(result.analysis,await readFile(join(BASE,'analysis-'+q.id+'.txt'),'utf8'));assert.equal(result.reply,await readFile(join(BASE,'reply-'+q.id+'.txt'),'utf8'));
  const entry=corpus.find(e=>e.id===q.target);assert.deepEqual(entry.messages.map(e=>e.id),q.visibleMessages);assert.deepEqual(entry.target.B,[entry.messages.at(-1).id]);assert.equal(entry.messages.at(-1).author,q.author);
  const body=candidateBody(JSON.parse(bytes)),b=wire(body),id=String(i+1).padStart(2,'0'),p='request-'+id+'.json',guard=b.length+4096;
  assert(guard<=98304,'input-guard-exceeded');files[p]=b;
  requests.push({...q,id,arm:'criterion-check',body:info(p,b),baselineRequest:q.id,baselineBodySha256:q.body.sha256,inputGuard:guard,
   reservationMicroUSD:Math.ceil((guard*10+body.max_tokens*32)*125/10000)});
  diffs.push({target:q.target,baselineRequest:q.id,candidateRequest:id,baselineBodySha256:q.body.sha256,candidateBodySha256:sha(b),
   changedPaths:['messages[0].content: replace four-line Romanian delimitation block only'],userMessageIdentical:true,otherSettingsIdentical:true});
  baselineOutputs.push({target:q.target,request:q.id,body:info(join(BASE,q.body.path),bytes),
   receipt:info(join(BASE,'result-'+q.id+'.json'),await readFile(join(BASE,'result-'+q.id+'.json'))),
   analysis:info(join(BASE,'analysis-'+q.id+'.txt'),Buffer.from(result.analysis)),reply:info(join(BASE,'reply-'+q.id+'.txt'),Buffer.from(result.reply))});
 }
 assert.equal(requests.length,24);assert.equal(refs.length,96);assert.equal(corpus.length,24);
 for(const n of ['corpus.json','references.json','rubrics.json'])files[n]=await readFile(join(BASE,n));
 files['baseline-reference.json']=rb;
 files['baseline-judgments.json']=pretty({manifestSha256:BASE_SHA,provenance:review.provenance,rows:review.rows.filter(r=>r.arm==='base')});
 files['baseline-summary.json']=pretty({manifestSha256:BASE_SHA,aggregate:summary.aggregate.base,grouped:summary.grouped.base,resources:summary.resources.base});
 files['baseline-outputs.json']=pretty(baselineOutputs);
 files['protected-baseline-inventory.json']=pretty({sourceRegistrySha256:REGISTER_SHA,recognized:reg.nextWorkFocus.protectedRecognizedBehaviors,
  grounded:reg.nextWorkFocus.protectedGroundedBehaviors,abstentions:reg.nextWorkFocus.protectedJustifiedAbstentions,interpretation:reg.protectionInterpretation});
 files['prompt-diff.json']=pretty({before:OLD_CORE,after:NEW_CORE,pairs:diffs,
  unchanged:'Literal English rubrics/policy 2, common system prefix/suffix, task, schema, parameters and every own causal prefix. No evidence-first ordering, examples, expected labels or target score.'});
 const firstBase=JSON.parse(await readFile(join(BASE,base.requests.find(q=>q.arm==='base').body.path)));
 files['baseline-system.txt']=Buffer.from(firstBase.messages[0].content,'utf8');files['candidate-system.txt']=Buffer.from(candidateBody(firstBase).messages[0].content,'utf8');
 files['terminal-task.txt']=Buffer.from(TASK,'utf8');files['schema.json']=pretty(SCHEMA);
 files['prompt-audit.md']=Buffer.from(`# Verificare înaintea intervenției\n\nNu este demonstrată o contradicție între rubricile literale și blocul românesc al bazei. Nu afirmăm că regulile lipsesc sau că redundanța este cauza dovedită a erorilor.\n\nRegulile despre inteligibilitate/relevanță, restricție/deraiere, confirmare/preluare și relatare/poziție proprie apar atât în rubricile englezești, cât și în delimitările românești. Independența centrelor apare de asemenea repetat. „Sufficiently clear explanation” nu cere o explicație amplă când sensul unei contribuții scurte este inteligibil: alternativa „intelligible meaning” rămâne în rubrica neschimbată.\n\nGranițele operaționale încă ratate sunt alegerea criteriului propriu și separarea lipsei dovezii pozitive de dovada negativă. Acesta este un control al prezentării instrucțiunii, nu repararea unui defect logic demonstrat și nu dovada că promptul explică toate greșelile.\n\n## Bloc exact înainte\n\n${OLD_CORE}\n\n## Bloc exact după\n\n${NEW_CORE}\n\nO singură înlocuire de bloc în system. Nu se schimbă ordinea explicației cerută de task și nu se adaugă formular sau câmp. Ipoteza observabilă: scad atribuirea preluării din confirmări, negativele fără dovadă, confuzia restricție/deraiere și relevanță/inteligibilitate, fără pierderea comportamentelor reale pe centru și limbă. Este o ipoteză, nu o reparare garantată.\n\nCele 24 de intrări NEF sunt deja inspectate. Aceasta rămâne comparație de dezvoltare cu baza istorică înghețată, nu test nou sau dovadă cauzală izolată de variația furnizorului în timp.\n`,'utf8');
 const blank={claimAsWritten:null,interpretedLabel:null,interpretationStatus:null,conclusionAgreement:null,concreteCorrectExplanation:null,
  evidenceRelevant:null,evidenceSufficient:null,verifiedRelevantBQuoteInAnalysis:null,realLackForAbstention:null,fullySupported:null,
  positiveBehaviorOmitted:null,unjustifiedObservation:null,contradiction:null,referenceDispute:null,technicalUnavailable:null,note:null};
 files['review-blank.json']=pretty({state:'blank-before-predictions',provenance:'Future documented AI review, not independent human validation',rows:requests.map(q=>({request:q.id,target:q.target,
  language:q.inputLanguage,analysis:null,cells:Object.fromEntries(CENTERS.map(c=>[c,structuredClone(blank)]))}))});
 files['comparison-blank.json']=pretty({state:'pending-not-scored',rows:requests.flatMap(q=>CENTERS.map(center=>({target:q.target,center,language:q.inputLanguage,baselineRequest:q.baselineRequest,
  verdictCorrection:null,verdictRegression:null,explanationCorrection:null,explanationRegression:null,evidenceCorrection:null,evidenceRegression:null,technicalFailure:null})))});
 files['protocol.json']=pretty({version:'criterion-check-development-comparison-1',scope:'24 already inspected RO/EN targets, 12 correlated families, 96 fixed reference cells. 24 new candidate-only calls; reuse all 24 executed BASE responses, never mix per-center arms.',
  intervention:'Only one four-line system block is replaced by center-specific criterion checks. Original task/ordering, English rubrics, expression policy 2, minimal schema and generation remain unchanged.',
  sourceProtocol:{directory:BASE,path:'protocol.json',sha256:sha(await readFile(join(BASE,'protocol.json')))},
  review:oldProtocol.review,metrics:oldProtocol.metrics,selection:oldProtocol.selection,coverage:oldProtocol.coverage,boundaries:oldProtocol.boundaries,
  comparison:'Same semantic method and complete 96 paired-cell denominators. Report label/explanation/evidence/quote agreement, per-class precision/recall/matrices, behavior recovery/omissions, unjustified observations, abstention reasons, contradictions, technical failures and all corrections/regressions per center and language. Preserve reference disputes separately without relabeling.',
  preservation:'Explicitly show regressions among the existing 54 correctly classified support/counter cases, 52 grounded behaviors and 21 justified abstentions. These are reporting inventories, not a new post-hoc acceptance threshold. Existing per-center/language gate remains literal.',
  citations:'Use the same literal checker and manual relevance/sufficiency review. Preserve all raw text and nested-delimiter ambiguities. No repairs, normalization, automatic label filling or stricter locator requirements.',
  totalTarget:'90–92/96 is only an owner-described ambitious development aspiration; NOT a selection criterion, class quota, product threshold or provider input.',
  confounds:'Historical base is reused, not rerun. Provider nondeterminism/time/load remain confounds; paired content and exact settings do not prove causality. All material is already development. New conversations and common six-center/whole-conversation analysis remain later requirements.',
  execution:'Fixed baseline target order, 24 one-target serial requests. No retry/fallback/response repair. Complete invalid JSON or semantic errors are retained and continue; stop on HTTP/auth/schema/transport/incomplete/wrong-model/integrity/time/usage/budget error.',
  resources:'Same per-request limits; report sums and per-request distributions separately, never imply whole-conversation or live throughput. Actual billing remains unknown without invoice/account evidence.',
  next:'One explicit keep/revert/not-solved decision after review, no automatic reformulation/next batch/model, training, real conversations, integration, deploy or product scores. Reciprocity/Rhythm unchanged; Clarification/Reflection not silently merged.'});
 const caps=await ledger(),reserve=requests.reduce((s,q)=>s+q.reservationMicroUSD,0),sources=[];
 for(const p of [SELF,REGISTER,...reg.sourceCode.map(x=>x.path)])sources.push(info(p,await readFile(p)));
 const manifest={version:'minimal-criterion-check-1',state:'prepared-NOT-approved-NOT-dispatched',qaOnly:true,developmentOnly:true,
  model:base.model,endpoint:base.endpoint,method:base.method,requestedCalls:24,reusedBaselineResponses:24,paidCalls:0,retries:0,fallback:false,redirects:false,serial:true,
  realConversations:false,deploy:false,productScoresEnabled:false,scope:{targets:24,families:12,referenceCells:96,candidateJudgments:96,comparedModelJudgments:192,centers:CENTERS,inputLanguages:['ro','en'],outputLanguage:'ro',alreadyInspected:true,wholeConversationAnalysis:false},
  generation:base.generation,schema:SCHEMA,classInventory:base.classInventory,requests,limitsMs:{perRequest:LIMITS,total:TOTAL_MS},responseBytesMaximum:base.responseBytesMaximum,
  baseline:{directory:BASE,manifestSha256:BASE_SHA,registerSha256:REGISTER_SHA,reviewSha256:reg.comparison.review.sha256,rerun:false,arm:'base'},
  sourceArtifacts:sources,artifacts:Object.entries(files).map(([p,b])=>info(p,b)),
  budgetMicroUSD:{priorReserved:CURRENT_CAP,currentApprovedCap:CURRENT_CAP,currentAvailable:0,requestedReservation:reserve,requestedCumulativeCap:CURRENT_CAP+reserve,
   newReservationApproved:false,retainAllPreviousReservations:true,basis:base.budgetMicroUSD.basis,previousAttemptCaps:caps},
  launchGate:'Exact manifest hash and explicit NEW cumulative-cap approval required. Prepare/status/tests never dispatch. One durable attempt, no retry or fallback.'};
 return{manifest,files,corpus,refs};
}

async function exclusive(path,data){const f=await open(path,'wx');try{await f.writeFile(data);await f.sync();}finally{await f.close();}}
const receipt=(n,x)=>exclusive(join(RUN,n),pretty(x));
export function verifyApproval(args,m,h){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+h,'--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'explicit-budget-and-manifest-approval-required');}
export async function verifyFrozen(){
 const names=(await readdir(RUN)).sort();assert(!names.includes('attempt.json'),'batch-already-attempted-no-retry');
 const c=await assemble(),mb=await readFile(join(RUN,'manifest.json'));assert.deepEqual(mb,pretty(c.manifest),'manifest-bytes-changed');
 assert.deepEqual(names,['manifest.json',...Object.keys(c.files)].sort(),'prepared-directory-changed');
 for(const a of c.manifest.artifacts)assert.deepEqual(await readFile(join(RUN,a.path)),c.files[a.path],'prepared-artifact-changed');return{...c,manifestSha:sha(mb)};
}

async function paid(args,key){
 assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-blocker-key-missing-or-invalid-in-this-process');
 console.log('Verificare locală a manifestului și bugetului; nicio cerere trimisă încă.');
 const start=performance.now(),stop=start+TOTAL_MS,prep=start+LIMITS.prepare,token=randomUUID();
 const timer=(until,reason)=>setTimeout(()=>{console.error(reason);process.exit(1);},Math.max(0,Math.ceil(until-performance.now())));
 const watchdog=timer(stop,'batch-total-deadline-reservation-kept-no-retry');let phase=timer(prep,'preparation-deadline-no-dispatch'),owns=false;
 try{
  await exclusive(LOCK,JSON.stringify({token,pid:process.pid,run:RUN}));owns=true;const c=await verifyFrozen(),m=c.manifest,b=m.budgetMicroUSD;
  verifyApproval(args,m,c.manifestSha);assert(performance.now()<prep,'preparation-deadline-no-dispatch');
  await receipt('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,callsMaximum:24,retries:0,fallback:false,
   priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,ownerApproval:'Explicit NEW cumulative cap and exact manifest CLI flags'});
  clearTimeout(phase);phase=null;const results=[];let stopped=null;
  for(const q of m.requests){
   assert(performance.now()<stop-LIMITS.total,'insufficient-time-for-next-request');const bytes=c.files[q.body.path];assert.equal(sha(bytes),q.body.sha256,'request-integrity-before-send');
   await receipt('attempt-'+q.id+'.json',{at:new Date().toISOString(),target:q.target,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,reservationPartOfBatchMicroUSD:q.reservationMicroUSD,noRetry:true});
   console.log(q.id+'/24 '+q.target+': o singură cerere; nu relansa.');const until=Math.min(performance.now()+LIMITS.total,stop-LIMITS.save);
   const outcome=await receive(bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:m.responseBytesMaximum,networkUntil:until-LIMITS.save});
   phase=timer(Math.min(performance.now()+LIMITS.save,until),'receipt-deadline-reservation-kept-no-retry');
   const r=assessMinimal(outcome,q,m.model,key),e=c.corpus.find(e=>e.id===q.target),citationAudit=auditLiteralCitations(r.usableAnalysis?r.analysis:null,e.messages);
   await receipt('result-'+q.id+'.json',{...r,target:q.target,arm:q.arm,baselineRequest:q.baselineRequest,inputLanguage:q.inputLanguage,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,citationAudit,meteringUnknown:r.conservativeCostMicroUSD===null,noRetry:true});
   if(r.reply!==null)await exclusive(join(RUN,'reply-'+q.id+'.txt'),r.reply);if(r.analysis!==null)await exclusive(join(RUN,'analysis-'+q.id+'.txt'),r.analysis);
   clearTimeout(phase);phase=null;results.push(r);console.log(JSON.stringify({target:q.target,usableAnalysis:r.usableAnalysis,JSONStatus:r.jsonValidation.status,costEstimateUSD:r.providerEstimatedCostUSD}));
   if(r.transport.error||!r.completeReply||r.outsideReservation===true){stopped=r.transport.error||(r.outsideReservation?'budget-or-usage-guard-exceeded':'incomplete-or-empty-raw-reply');break;}
  }
  phase=timer(Math.min(performance.now()+LIMITS.save,stop),'completion-deadline-reservation-kept-no-retry');
  const out={at:new Date().toISOString(),elapsedMs:performance.now()-start,plannedRequests:24,attemptedRequests:results.length,
   completeReplies:results.filter(r=>r.completeReply).length,JSONConforming:results.filter(r=>r.jsonValidation.status==='valid').length,usableAnalyses:results.filter(r=>r.usableAnalysis).length,
   plannedCandidateJudgments:96,reusedBaselineJudgments:96,semanticReview:'pending-not-automatically-scored',stopped,noNextRun:true,capMicroUSD:b.requestedCumulativeCap};
  await receipt('completion.json',out);return out;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}

if(process.argv[1]&&resolve(process.argv[1])===SELF){
 try{const args=process.argv.slice(2);
  if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
  else if(args.length===1&&args[0]==='--prepare'){
   const c=await assemble();await mkdir(RUN);for(const[n,b]of Object.entries(c.files))await exclusive(join(RUN,n),b);await receipt('manifest.json',c.manifest);
   const v=await verifyFrozen();console.log(JSON.stringify({status:'prepared-not-approved-no-paid-calls',manifestSha256:v.manifestSha,budgetMicroUSD:c.manifest.budgetMicroUSD,requests:24,judgments:96}));
  }else if(!args.length){const c=await verifyFrozen();console.log(JSON.stringify({status:'verified-not-dispatched',manifestSha256:c.manifestSha,budgetMicroUSD:c.manifest.budgetMicroUSD,paidCalls:0}));}
  else throw new Error('one-explicit-mode-required');
 }catch(e){console.error(/^[a-z0-9-]{1,140}$/.test(e.message)?e.message:'local-check-failed');process.exitCode=1;}
}
