// Explicit six-center extension of the confirmed base; preparation never dispatches.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUBRICS} from '../../../functions/conversation.postanalysis.contract.mjs';
import {CLARIFICATION_NOTE,REFLECTION_NOTE} from './probe-cr-development.mjs';
import {TASK as FOUR_TASK} from './probe-four-centers.mjs';
import {SCHEMA,assessMinimal} from './probe-minimal-analysis.mjs';
import {LOCK,LIMITS,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {fixtures,CENTERS} from './full-eight-fixtures.mjs';
import {presentAll,presentationMarkdown} from './full-eight-presentation.mjs';

export const RUN=resolve('output/private-evaluation/2026-11-08-postanalysis-full-eight-1');
export const REGISTER=resolve('tools/qa/deepinfra-postanalysis/baseline-reference.json');
export const REGISTER_SHA='de7bd5a3658c0405123c25a609ab478a3de85ea4f60be12a031a224fcfb639e3';
export const CR=resolve('output/private-evaluation/2026-11-05-postanalysis-cr-ro-en-1');
export const CR_SHA='9af60764a17d7f716a2c13723a3b1c46da7da2d43512401a9d833aaa6e6f79f9';
export const CURRENT_CAP=1363994;
export const OUTPUT_MAX=2304;
export const TOTAL_MS=24*LIMITS.total+20000;
export const TASK=FOUR_TASK.replace('Claritate, Continuitate, Ascultare și Exprimare','Claritate, Continuitate, Ascultare, Exprimare, Clarificare și Reflecție');
export const CR_SEMANTIC_TASK='Precizează separat dacă încearcă să lămurească o neînțelegere și dacă își reconsideră propria interpretare.';
export const OPENING_NOTE='Contribuția inițială poate să nu aibă intervenție A. Nu inventa intervenții anterioare. Aplică fiecare rubrică textului disponibil; lipsa lui A nu anulează conținutul autonom al lui B.';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const wire=x=>Buffer.from(JSON.stringify(x),'utf8');
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n','utf8');
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
const SELF=fileURLToPath(import.meta.url);

export function extendedSystem(baseSystem){
 assert(baseSystem.includes('Judecă cele patru centre independent;'));
 assert(!baseSystem.includes(CLARIFICATION_NOTE));assert(!baseSystem.includes(REFLECTION_NOTE));
 const marker='\n\nDelimitări ale criteriilor existente:',at=baseSystem.indexOf(marker);assert(at>0);
 const extra=RUBRICS.filter(r=>r.startsWith('repair:')||r.startsWith('reflection:'));assert.equal(extra.length,2);
 return(baseSystem.slice(0,at)+'\n'+extra.join('\n')+baseSystem.slice(at)).replace('Judecă cele patru centre independent;','Judecă cele șase centre independent;')+
  '\n'+CLARIFICATION_NOTE+'\n'+REFLECTION_NOTE+'\n'+CR_SEMANTIC_TASK+'\n'+OPENING_NOTE;
}
export function buildBody(template,target){
 const b=structuredClone(template);assert.deepEqual(target.prefix.map(m=>m.id),target.eligible_ids);assert.equal(target.prefix.at(-1).author,target.author);
 assert.deepEqual(target.B,[target.prefix.at(-1).id]);assert.deepEqual(target.A,target.ordinal?[target.prefix.at(-2).id]:[]);
 const lines=target.prefix.map(m=>'['+m.id+' | '+m.author+' | '+(target.B.includes(m.id)?'B':target.A.includes(m.id)?'A':'istoric')+']\n'+m.parts.map(p=>'['+p.id+'] '+p.text).join('\n'));
 b.messages[0].content=extendedSystem(template.messages[0].content);
 b.messages[1].content='Conversație fictivă încheiată: '+target.conversationId+'\nȚintă: '+target.id+'\nAutorul contribuției B: '+target.author+
  '\nIntervenția A: '+(target.A.length?target.A.join(', '):'absentă — contribuție inițială')+'\nContribuția B: '+target.B.join(', ')+
  '\n\n<conversatie>\n'+lines.join('\n\n')+'\n</conversatie>\n\n'+TASK;
 b.max_tokens=OUTPUT_MAX;assert.deepEqual({...b,messages:template.messages,max_tokens:template.max_tokens},template,'unexpected-setting-change');
 assert.deepEqual(b.response_format.json_schema.schema,SCHEMA);return b;
}

async function ledger(){const rows=[];
 for(const d of await readdir(resolve('output/private-evaluation'),{withFileTypes:true}))if(d.isDirectory()){
  const p=join(resolve('output/private-evaluation'),d.name,'attempt.json');if(p===join(RUN,'attempt.json'))continue;
  try{const bytes=await readFile(p),a=JSON.parse(bytes);if(Number.isSafeInteger(a.capMicroUSD))rows.push({...info(p,bytes),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 rows.sort((a,b)=>a.path.localeCompare(b.path));assert.equal(Math.max(...rows.map(x=>x.capMicroUSD)),CURRENT_CAP,'budget-needs-reconciliation');return rows;
}

async function outputMeasurements(reg,crm){
 const sources=[],four=[],two=[];
 for(const item of reg.userInput.completeBodyBindings){const bytes=await readFile(item.receipt.path);assert.equal(sha(bytes),item.receipt.sha256);const r=JSON.parse(bytes);assert(r.completeReply);four.push(r.usage.output);sources.push(info(item.receipt.path,bytes));}
 for(const q of crm.requests){const p=join(CR,'result-'+q.id+'.json'),bytes=await readFile(p),r=JSON.parse(bytes);assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,CR_SHA);assert(r.completeReply);two.push(r.usage.output);sources.push(info(p,bytes));}
 const observed={fourCenters:{responses:four.length,maximumOutputTokens:Math.max(...four),previousLimit:1536},twoCenters:{responses:two.length,maximumOutputTokens:Math.max(...two),previousLimit:768}};
 return{sources,measurement:{version:'six-center-output-planning-1',observed,
  fixedLimit:OUTPUT_MAX,tokensPerCenterBudget:384,rule:'1536/4 = 768/2 = 384 reserved tokens/center; six centers => 2304. Preserve remaining generation parameters.',
  additiveHistoricalMax:Math.max(...four)+Math.max(...two),
  limitation:'Additive historical maxima and per-center allowance are planning evidence, NOT measurement of joint six-center output or a completion guarantee. Whole causal prefixes can increase quoting/explanation length. finish_reason=length or incomplete output is technical failure, never repaired or retried.'}};
}

export async function assemble(){
 const rb=await readFile(REGISTER),reg=JSON.parse(rb);assert.equal(sha(rb),REGISTER_SHA);assert.equal(reg.productAccepted,false);
 const sourceManifest=await readFile(reg.comparison.manifest.path);assert.equal(sha(sourceManifest),reg.comparison.manifest.sha256);
 for(const s of reg.sourceCode)assert.equal(sha(await readFile(s.path)),s.sha256,'base-source-changed');
 const seed=reg.userInput.completeBodyBindings[0],bytes=await readFile(seed.body.path);assert.equal(sha(bytes),seed.body.sha256);const template=JSON.parse(bytes);
 assert.equal(template.messages[0].content,reg.systemPrompt.text);assert.equal(template.max_tokens,1536);
 const cmb=await readFile(join(CR,'manifest.json'));assert.equal(sha(cmb),CR_SHA);const crm=JSON.parse(cmb);
 for(const f of crm.artifacts)assert.equal(sha(await readFile(join(CR,f.path))),f.sha256,'CR-source-changed');
 const crbody=JSON.parse(await readFile(join(CR,crm.requests[0].body.path)));assert(crbody.messages[0].content.includes(CLARIFICATION_NOTE));assert(crbody.messages[0].content.includes(REFLECTION_NOTE));
 assert(crbody.messages[1].content.includes(CR_SEMANTIC_TASK));
 const f=await fixtures(),size=await outputMeasurements(reg,crm),files={},requests=[];
 for(const[i,t]of f.targets.entries()){
  const body=buildBody(template,t),id=String(i+1).padStart(2,'0'),p='request-'+id+'.json',b=wire(body),guard=b.length+4096;assert(guard<=98304,'complete-prefix-does-not-fit');files[p]=b;
  requests.push({id,target:t.key,turnId:t.id,conversationId:t.conversationId,author:t.author,inputLanguage:t.language,outputLanguage:'ro',ordinal:t.ordinal,
   body:info(p,b),inputGuard:guard,outputMaximum:OUTPUT_MAX,reservationMicroUSD:Math.ceil((guard*10+OUTPUT_MAX*32)*125/10000),visibleMessages:t.eligible_ids,A:t.A,B:t.B});
 }
 const inventory=Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(CENTERS.map(c=>[c,Object.fromEntries(['support','counter','abstain'].map(v=>[v,f.references.filter(r=>r.language===l&&r.center===c&&r.label===v).length]))]))]));
 files['conversations.json']=pretty(f.conversations);files['targets.json']=pretty(f.targets);files['references.json']=pretty(f.references);
 files['reference-differences.json']=pretty({originalsAndScoresUnchanged:true,fixedBeforeNewInference:true,AIOnly:true,changes:f.changes,
  disputed:f.references.filter(r=>r.referenceBoundary).map(r=>({id:r.id,label:r.label,alternative:r.alternative,reason:r.boundaryReason})),
  warning:'Two derived rubric/context corrections are NOT a model improvement. Keep source-label comparisons and disputed cells visible in the final report.'});
 files['structural-facts.json']=pretty(f.structural);files['rubrics.json']=pretty({literal:RUBRICS,expressionPolicy:2,clarificationInstruction:CLARIFICATION_NOTE,reflectionInstruction:REFLECTION_NOTE});
 files['system.txt']=Buffer.from(extendedSystem(template.messages[0].content),'utf8');files['task.txt']=Buffer.from(TASK,'utf8');files['schema.json']=pretty(SCHEMA);
 files['configuration-diff.json']=pretty({sourceRegistrySha256:REGISTER_SHA,baseSystemSha256:reg.systemPrompt.sha256Utf8,newSystemSha256:sha(files['system.txt']),
  changes:['Extend four-center task/list to six and its administrative center count','Add unchanged repair/reflection literal rubrics and both executed CR notes plus its specific semantic task sentence','Explicit initial contribution without A','max_tokens 1536 => 2304, preserving 384 tokens/center'],
  unchanged:['Entire four-center literal rubrics and Romanian delimitations, not the rejected criterion/evidence-first candidates','Minimal one-string schema, model, endpoint, temperature=0, top_p=1, n=1, stream=false','Existing clarification/reflection definitions','One complete contribution B / physically eligible prefix, no other model outputs','No second synthesis call, filtering, labels-by-regex or product score'],
  firstContribution:'Included for BOTH conversations; absence of A is input metadata, not automatic abstain for every center.'});
 files['output-size-measurement.json']=pretty({...size.measurement,requests:requests.map(q=>({id:q.id,target:q.target,bytes:q.body.bytes,inputGuard:q.inputGuard,outputLimit:q.outputMaximum})),
  inputSizeScope:'Exact UTF-8 request bytes; byte+4096 guard is conservative QA budget input bound, not an actual tokenizer count. No history is removed to fit.'});
 const blueprint=presentAll(f.conversations,f.targets,requests,new Map(),f.structural);
 files['participant-blueprint.json']=pretty(blueprint);files['participant-blueprint.md']=Buffer.from(presentationMarkdown(blueprint),'utf8');
 const blank={claimAsWritten:null,interpretedLabel:null,interpretationStatus:null,conclusionAgreement:null,concreteCorrectExplanation:null,evidenceRelevant:null,evidenceSufficient:null,
  fullySupported:null,realLackForAbstention:null,behaviorOmitted:null,unjustifiedObservation:null,contradiction:null,technicalUnavailable:null,referenceDispute:null,note:null};
 files['review-blank.json']=pretty({state:'blank-before-predictions',provenance:'Future separate documented AI review, not human independent validation',rows:requests.flatMap(q=>CENTERS.map(center=>({request:q.id,target:q.target,conversationId:q.conversationId,participant:q.author,language:q.inputLanguage,center,...blank})))});
 files['protocol.json']=pretty({version:'full-eight-six-semantic-closed-conversation-1',scope:'Two existing fictional closed conversations, 12 complete contributions each, all authors and opening turns. N=24 => 6*N=144 semantic judgments. Four participant views with eight centers; structural facts NEVER enter the semantic percentage.',
  selection:'NEW-RO-02 (study coordination) and NEW-EN-01 (visible mending), main social/practical contexts, already inspected development. Not a new generalization sample. No claim of broad representativeness.',
  unit:'B is the complete source speaker turn; A is immediately prior complete turn, history for interpretation. Opening A=[]; each request physically contains ONLY the prefix through its B. No source future, timestamp or previous result enters model input.',
  configuration:'Confirmed four-center base extended explicitly with the separate CR rubric/instructions. No assumption of transfer. Schema stays analysis:string. The sole authorized generation change is 2304 max output for six centers; all other generation fixed.',
  references:'144 fixed derived AI references before new predictions; original source unchanged. Two explicit derived corrections and five disputed cells are saved separately; preserve both source-label and derived-label views. Human validation is absent. Do not change references after outputs.',
  eligibility:'Reference evidence validated from original text and only target-eligible IDs/offsets; model quotes checked only against the physically supplied prefix. Exact matching never certifies relevance/sufficiency or hidden reasoning.',
  evaluation:'Separately per six centers and input RO/EN: complete/mechanically usable replies; inferred prose verdict vs fixed reference; concrete correct in-Romanian explanation; relevant/sufficient evidence; exact/distinct quotes; omissions of present behaviors; unjustified observations; real/fictitious abstention reasons; contradictions; technical failures. All 144 remain denominators; incomplete/invalid/missing cells never become correct abstention.',
  unsupportedCapacity:'No counter references occur naturally in these two conversations; do NOT force labels or claim negative-behavior recognition. Reflection has only one support per language; repair has three per language plus disputed opportunities. Report positive recall rather than letting abstentions dominate.',
  criteria:'Existing product acceptance criteria are unchanged and not satisfied by this small AI-reviewed development sample. This stage reports full joint performance before deciding any filter; no new total threshold, automatic promotion, per-center arm selection or filtering.',
  aggregation:'Deterministic grouping by conversation/participant/center, preserving every target/raw analysis and all absence/error states. Center-heading attribution is mechanical only; ambiguous/missing headings remain visible. A heading-attribution failure does not automatically establish a semantic error or behavioral absence: review all raw text separately. No verdict inference by regex or summary LLM.',
  structural:'Reuse current production calculators and independent arithmetic reference with the exact pre-existing synthetic send timestamps. Clearly label QA synthetic provenance; not real sending/reading/availability or personality. Missing-timestamp control returns unavailable, not zero. No quality scores/formula change.',
  execution:'One frozen serial request per B, 24 maximum; no retry/fallback/paid repair. Complete invalid JSON retained and continue; stop on HTTP/auth/schema/transport/incomplete/wrong-model/integrity/time/usage/budget error. Preserve partial/unattempted contributions in participant presentation.',
  final:'Show all observations, abstentions, errors, technical gaps, per-conversation duration/cost and participant views of all eight centers. Then decide whether a filter is needed and what problem it would solve. No automatic new model/prompt/lot, real conversations, integration or deployment.'});
 const caps=await ledger(),reserve=requests.reduce((n,q)=>n+q.reservationMicroUSD,0),sources=[info(REGISTER,rb),info(reg.comparison.manifest.path,sourceManifest),info(seed.body.path,bytes),info(join(CR,'manifest.json'),cmb),...f.sourceFiles,...size.sources];
 for(const p of [SELF,resolve('tools/qa/deepinfra-postanalysis/full-eight-fixtures.mjs'),resolve('tools/qa/deepinfra-postanalysis/full-eight-presentation.mjs'),
  resolve('tools/qa/deepinfra-postanalysis/probe-cr-development.mjs'),resolve('tools/qa/deepinfra-postanalysis/probe-four-centers.mjs'),resolve('tools/qa/deepinfra-postanalysis/probe-minimal-analysis.mjs'),
  resolve('tools/qa/deepinfra-postanalysis/prepare-paired-details.mjs'),resolve('tools/qa/deepinfra-postanalysis/probe-transport-continuation.mjs'),resolve('tools/qa/deepinfra-postanalysis/literal-citations.mjs'),
  resolve('functions/conversation.postanalysis.contract.mjs'),resolve('frontend/analysis/e2ee-ephemeral-facts.mjs'),resolve('frontend/analysis/structural-observations.mjs'),resolve('frontend/analysis/dialogue-observations.mjs'),resolve('tools/qa/structural-arithmetic-reference.mjs'),
  resolve('frontend/analysis/eight-center-contract.mjs'),resolve('frontend/analysis/center-release-contract.mjs')])sources.push(info(p,await readFile(p)));
 const manifest={version:'full-eight-minimal-six-semantic-1',state:'prepared-NOT-approved-NOT-dispatched',qaOnly:true,developmentOnly:true,model:template.model,endpoint:reg.endpoint,method:'POST',
  requestedCalls:24,paidCalls:0,retries:0,fallback:false,redirects:false,serial:true,realConversations:false,deploy:false,productScoresEnabled:false,
  scope:{conversations:2,participants:4,contributions:24,semanticJudgments:144,semanticCenters:CENTERS,structuralCenters:['reciprocity','rhythm'],structuralInSemanticDenominator:false,
   bothParticipants:true,openingContributionsIncluded:2,allSourceContributionsIncluded:true,wholeConversationCoveragePlanned:true,requestsPerContribution:1,extraSynthesisCalls:0,filterApplied:false},
  classInventory:inventory,requests,generation:{...JSON.parse(sourceManifest).generation,max_tokens:OUTPUT_MAX},schema:SCHEMA,limitsMs:{perRequest:LIMITS,total:TOTAL_MS},responseBytesMaximum:1048576,
  baseline:{registerSha256:REGISTER_SHA,unchanged:true,jointExtensionAccepted:false},crReference:{manifestSha256:CR_SHA,definitionsUnchanged:true},
  sourceArtifacts:sources,artifacts:Object.entries(files).map(([p,b])=>info(p,b)),
  budgetMicroUSD:{priorReserved:CURRENT_CAP,currentApprovedCap:CURRENT_CAP,currentAvailable:0,requestedReservation:reserve,requestedCumulativeCap:CURRENT_CAP+reserve,newReservationApproved:false,
   retainAllPreviousReservations:true,basis:JSON.parse(sourceManifest).budgetMicroUSD.basis,previousAttemptCaps:caps},
  launchGate:'Exact frozen hash and explicit NEW cumulative cap approval. All 24 requests and derived references are fixed before predictions. Preparation/status/tests never dispatch.'};
 return{manifest,files,...f};
}

async function exclusive(path,b){const f=await open(path,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const receipt=(n,x)=>exclusive(join(RUN,n),pretty(x));
export function verifyApproval(args,m,h){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+h,'--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'explicit-budget-and-manifest-approval-required');}
export async function verifyFrozen(){const names=(await readdir(RUN)).sort();assert(!names.includes('attempt.json'),'batch-already-attempted-no-retry');
 const c=await assemble(),mb=await readFile(join(RUN,'manifest.json'));assert.deepEqual(mb,pretty(c.manifest),'manifest-bytes-changed');assert.deepEqual(names,['manifest.json',...Object.keys(c.files)].sort(),'prepared-directory-changed');
 for(const f of c.manifest.artifacts)assert.deepEqual(await readFile(join(RUN,f.path)),c.files[f.path],'prepared-artifact-changed');return{...c,manifestSha:sha(mb)};}

async function paid(args,key){
 assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-blocker-key-missing-or-invalid-in-this-process');console.log('Verific manifestul complet și bugetul; niciun apel trimis încă.');
 const start=performance.now(),stop=start+TOTAL_MS,prep=start+LIMITS.prepare,token=randomUUID(),timer=(until,why)=>setTimeout(()=>{console.error(why);process.exit(1);},Math.max(0,Math.ceil(until-performance.now())));
 const watchdog=timer(stop,'batch-total-deadline-reservation-kept-no-retry');let phase=timer(prep,'preparation-deadline-no-dispatch'),owns=false;
 try{await exclusive(LOCK,JSON.stringify({token,pid:process.pid,run:RUN}));owns=true;const c=await verifyFrozen(),m=c.manifest,b=m.budgetMicroUSD;verifyApproval(args,m,c.manifestSha);assert(performance.now()<prep,'preparation-deadline-no-dispatch');
  await receipt('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,callsMaximum:24,retries:0,fallback:false,priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,ownerApproval:'Explicit exact manifest and NEW cumulative cap flags'});
  clearTimeout(phase);phase=null;const results=[];let stopped=null;
  for(const q of m.requests){assert(performance.now()<stop-LIMITS.total,'insufficient-time-for-next-request');const bytes=c.files[q.body.path];assert.equal(sha(bytes),q.body.sha256,'request-integrity-before-send');
   await receipt('attempt-'+q.id+'.json',{at:new Date().toISOString(),target:q.target,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,reservationPartOfBatchMicroUSD:q.reservationMicroUSD,noRetry:true});
   console.log(q.id+'/24 '+q.target+' — '+q.author+': șase centre, o singură cerere.');const until=Math.min(performance.now()+LIMITS.total,stop-LIMITS.save);
   const outcome=await receive(bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:m.responseBytesMaximum,networkUntil:until-LIMITS.save});phase=timer(Math.min(performance.now()+LIMITS.save,until),'receipt-deadline-reservation-kept-no-retry');
   const r=assessMinimal(outcome,q,m.model,key),t=c.targets.find(t=>t.key===q.target),citationAudit=auditLiteralCitations(r.usableAnalysis?r.analysis:null,t.prefix);
   const saved={...r,request:q.id,target:q.target,conversationId:q.conversationId,targetId:q.turnId,participant:q.author,inputLanguage:q.inputLanguage,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,citationAudit,noRetry:true};
   await receipt('result-'+q.id+'.json',saved);if(r.reply!==null)await exclusive(join(RUN,'reply-'+q.id+'.txt'),r.reply);if(r.analysis!==null)await exclusive(join(RUN,'analysis-'+q.id+'.txt'),r.analysis);
   clearTimeout(phase);phase=null;results.push(saved);console.log(JSON.stringify({target:q.target,complete:r.completeReply,usableAnalysis:r.usableAnalysis,JSONStatus:r.jsonValidation.status,costEstimateUSD:r.providerEstimatedCostUSD}));
   if(r.transport.error||!r.completeReply||r.outsideReservation===true){stopped=r.transport.error||(r.outsideReservation?'budget-or-usage-guard-exceeded':'incomplete-or-empty-raw-reply');break;}
  }
  phase=timer(Math.min(performance.now()+LIMITS.save,stop),'completion-deadline-reservation-kept-no-retry');
  const view=presentAll(c.conversations,c.targets,m.requests,results,c.structural,{finished:true});await receipt('participant-presentation.json',view);await exclusive(join(RUN,'participant-presentation.md'),Buffer.from(presentationMarkdown(view),'utf8'));
  const out={at:new Date().toISOString(),elapsedMs:performance.now()-start,plannedRequests:24,attemptedRequests:results.length,completeReplies:results.filter(r=>r.completeReply).length,
   JSONConforming:results.filter(r=>r.jsonValidation.status==='valid').length,usableAnalyses:results.filter(r=>r.usableAnalysis).length,plannedSemanticJudgments:144,structuralInSemanticDenominator:false,
   participantCoverage:view.coverage,semanticReview:'pending-not-automatically-scored',stopped,noNextRun:true,capMicroUSD:b.requestedCumulativeCap};await receipt('completion.json',out);return out;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}

if(process.argv[1]&&resolve(process.argv[1])===SELF){try{const args=process.argv.slice(2);
 if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(args.length===1&&args[0]==='--prepare'){const c=await assemble();await mkdir(RUN);for(const[n,b]of Object.entries(c.files))await exclusive(join(RUN,n),b);await receipt('manifest.json',c.manifest);const v=await verifyFrozen();console.log(JSON.stringify({status:'prepared-not-approved-no-paid-calls',manifestSha256:v.manifestSha,budgetMicroUSD:c.manifest.budgetMicroUSD,scope:c.manifest.scope}));}
 else if(!args.length){const c=await verifyFrozen();console.log(JSON.stringify({status:'verified-not-dispatched',manifestSha256:c.manifestSha,budgetMicroUSD:c.manifest.budgetMicroUSD,paidCalls:0}));}
 else throw new Error('one-explicit-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,140}$/.test(e.message)?e.message:'local-check-failed');process.exitCode=1;}}
