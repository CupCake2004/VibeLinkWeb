// A single prompt-only candidate. Preparation/status/comparison never dispatch.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {LOCK,LIMITS,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {assessMinimal,SCHEMA} from './probe-minimal-analysis.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';
import {presentAllV2,presentationMarkdownV2} from './full-eight-parser-v2.mjs';
import {build as baselinePresentation,SOURCE as BASE,OUT as PARSER} from './rebuild-full-eight-parser-v2.mjs';
import {metrics} from './finalize-full-eight.mjs';

export {BASE};
export const RUN=resolve('output/private-evaluation/2026-11-08-postanalysis-full-eight-grounding-1');
export const CURRENT_CAP=1418803;
export const TOTAL_MS=6980000;
export const BASE_SHA='bf72c28a2065bb1a95756112a5a67254aa1f3e540086dfdccb1ed3eaae05505f';
export const PARSER_SHA='8258922a9ba2e5e683f1d271fea413016bb830eba64d40d7e64c97144de77d67';
export const ANCHOR='Explicațiile rămân în română, iar citatele se copiază exact din original, în limba sursei. Nu traduce în interiorul ghilimelelor.';
export const ADDITION='Pentru observațiile de comportament, include în aceeași analiză un fragment scurt, exact și relevant din B, între ghilimele; poate susține mai multe centre fără să fie repetat. Descrie numai acțiunea observabilă și relația ei cu rubrica, fără presupuneri despre competență, înțelegere, preferințe sau motive nedemonstrate.';
const SELF=fileURLToPath(import.meta.url),SELECTION=resolve('output/private-evaluation/2026-11-08-postanalysis-criterion-check-1/protocol.json');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
const fullPositive=r=>r.reference!=='abstain'&&!r.referenceBoundary&&r.fullySupported;
const groundedPositive=r=>r.reference!=='abstain'&&!r.referenceBoundary&&r.correctGroundedConclusionAndExplanation;

export function candidateBody(base){
 const b=structuredClone(base);assert.equal(b.messages.length,2);assert.equal(b.messages[0].role,'system');assert.equal(b.messages[1].role,'user');
 assert.equal(b.messages[0].content.split(ANCHOR).length,2,'quote-instruction-missing-or-duplicated');assert(!b.messages[0].content.includes(ADDITION));
 b.messages[0].content=b.messages[0].content.replace(ANCHOR,ANCHOR+'\n'+ADDITION);
 assert.deepEqual({...b,messages:base.messages},base,'non-prompt-change');assert.deepEqual(b.messages[1],base.messages[1],'target-or-task-change');
 assert.deepEqual(b.response_format.json_schema.schema,SCHEMA);assert.equal(b.max_tokens,2304);return b;
}
export function deficitAudit(rows,results){
 const cells=rows.filter(r=>r.correctGroundedConclusionAndExplanation&&!r.fullySupported).map(r=>{
  const a=results.find(a=>a.request===r.request).citationAudit;
  const cause=!r.evidenceRelevant||!r.evidenceSufficient?'insufficient-evidence':a.noQuotedText?'missing-quote':!r.literalEvidenceConditionMet?'nonliteral-or-no-eligible-B-quote':'other-needs-inspection';
  return{id:r.id,request:r.request,target:r.target,language:r.language,center:r.center,cause,claimAsWritten:r.claimAsWritten,
   originalEvidenceRelevant:r.evidenceRelevant,originalEvidenceSufficient:r.evidenceSufficient,originalLiteralCondition:r.literalEvidenceConditionMet,quoteAudit:a};
 });
 const counts=Object.fromEntries(['missing-quote','nonliteral-or-no-eligible-B-quote','insufficient-evidence','other-needs-inspection'].map(k=>[k,cells.filter(r=>r.cause===k).length]));
 assert.equal(cells.length,12);assert.deepEqual(Object.values(counts),[10,2,0,0]);
 return{version:'full-eight-grounding-deficit-1',sourceReviewUnchanged:true,accordingToFrozenAIReviewNotIndependentRevalidation:true,cells,counts,
  affectedResponses:[...new Set(cells.map(r=>r.request))],outsideThese12:rows.filter(r=>r.conclusionAgreement&&!r.correctGroundedConclusionAndExplanation).map(r=>({id:r.id,claim:r.claimAsWritten,note:r.note,evidenceSufficient:r.evidenceSufficient})),
  note:'Ten cells share four analyses with no quoted text. Two cells share one analysis whose only B quote changes În to în. All twelve have sufficient source evidence in the original review; no quote is added or repaired. Other evidence/explanation failures remain separate.'};
}
async function ledger(held=null){
 try{const active=await json(LOCK);assert(held&&active.token===held,'another-qa-run-is-active');}catch(e){if(e.code!=='ENOENT')throw e;}
 const caps=[];for(const d of await readdir(resolve('output/private-evaluation'),{withFileTypes:true}))if(d.isDirectory()){
  const p=join(resolve('output/private-evaluation'),d.name,'attempt.json');if(p===join(RUN,'attempt.json'))continue;
  try{const b=await readFile(p),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))caps.push({...info(p,b),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 caps.sort((a,b)=>a.path.localeCompare(b.path));assert.equal(Math.max(...caps.map(c=>c.capMicroUSD)),CURRENT_CAP,'budget-needs-reconciliation');return caps;
}

export async function assemble(held=null){
 const caps=await ledger(held),p=await baselinePresentation(),mb=await readFile(join(BASE,'manifest.json')),base=JSON.parse(mb);assert.equal(sha(mb),BASE_SHA);
 const pb=await readFile(join(PARSER,'verification.json'));assert.equal(sha(pb),PARSER_SHA);
 for(const[n,b]of Object.entries(p.data))assert.deepEqual(await readFile(join(PARSER,n)),b,'parser-v2-artifact-changed');
 const review=await json(join(BASE,'semantic-judgments.json')),summary=await json(join(BASE,'summary.json')),oldSelection=await json(SELECTION);
 assert.deepEqual([summary.aggregate.conclusionAgreement,summary.aggregate.correctGroundedConclusionAndExplanation,summary.aggregate.fullySupported],[130,125,113]);
 const files={},requests=[],diffs=[],outputs=[];
 for(const[i,q]of base.requests.entries()){
  const old=await readFile(join(BASE,q.body.path));assert.equal(sha(old),q.body.sha256);const body=candidateBody(JSON.parse(old)),b=Buffer.from(JSON.stringify(body)),guard=b.length+4096;
  assert(guard<=98304,'input-guard-exceeded');const id=String(i+1).padStart(2,'0');assert.equal(id,q.id);files[q.body.path]=b;
  requests.push({...q,arm:'grounding-candidate',baselineRequest:q.id,baselineBodySha256:q.body.sha256,body:info(q.body.path,b),inputGuard:guard,
   reservationMicroUSD:Math.ceil((guard*10+body.max_tokens*32)*125/10000)});
  diffs.push({request:id,target:q.target,beforeBodySha256:q.body.sha256,afterBodySha256:sha(b),changedPaths:['messages[0].content: insert two sentences after existing quote instruction'],
   userMessageIdentical:true,schemaIdentical:true,generationIdentical:true,outputLimitIdentical:true});
  outputs.push({target:q.target,request:q.id,files:['request-'+q.id+'.json','result-'+q.id+'.json','reply-'+q.id+'.txt','analysis-'+q.id+'.txt'].map(n=>({path:join(BASE,n),sha256:p.verification.sourceFiles.find(f=>f.path===n).sha256}))});
 }
 assert.equal(requests.length,24);assert.equal(review.rows.length,144);
 for(const n of ['conversations.json','targets.json','references.json','reference-differences.json','structural-facts.json','rubrics.json','schema.json','task.txt'])files[n]=await readFile(join(BASE,n));
 files['baseline-system.txt']=await readFile(join(BASE,'system.txt'));
 files['candidate-system.txt']=Buffer.from(JSON.parse(files['request-01.json']).messages[0].content);
 files['baseline-semantic-judgments.json']=await readFile(join(BASE,'semantic-judgments.json'));
 files['baseline-summary.json']=await readFile(join(BASE,'summary.json'));files['baseline-outputs.json']=pretty(outputs);
 files['deficit-audit.json']=pretty(deficitAudit(review.rows,p.results));
 files['prompt-diff.json']=pretty({before:ANCHOR,after:ANCHOR+'\n'+ADDITION,addition:ADDITION,pairs:diffs,
  unchanged:'Every literal rubric, existing instruction and terminal task; all model/endpoint/schema/sampling/output settings, eligible prefixes and fixed references. No expected answers, few-shot, detail-first ordering, filter or quote completion.'});
 const blueprint=presentAllV2(p.convs,p.targets,requests,[],p.structural,{sourceDirectory:RUN.replace(/\\/gu,'/')});
 files['participant-blueprint.json']=pretty(blueprint);
 const blank={claimAsWritten:null,interpretedLabel:null,conclusionAgreement:null,concreteCorrectExplanation:null,evidenceRelevant:null,evidenceSufficient:null,
  literalEvidenceConditionMet:null,verifiedRelevantBQuoteInAnalysis:null,fullySupported:null,realLackForAbstention:null,positiveSupportOmitted:null,unjustifiedObservation:null,contradiction:null,technicalUnavailable:null,note:null};
 files['review-blank.json']=pretty({state:'blank-before-new-predictions',provenance:'Future documented AI review, not independent human validation',rows:requests.flatMap(q=>SEMANTIC.map(center=>({request:q.id,target:q.target,conversationId:q.conversationId,participant:q.author,language:q.inputLanguage,center,...blank})))});
 files['comparison-blank.json']=pretty({state:'unmeasured',rows:review.rows.map(r=>({id:r.id,target:r.target,center:r.center,language:r.language,referenceBoundary:r.referenceBoundary,
  verdictCorrection:null,verdictRegression:null,groundedCorrection:null,groundedRegression:null,fullCorrection:null,fullRegression:null,documentationOnlyGain:null,newSemanticBehaviorRecovery:null}))});
 files['protected-behaviors.json']=pretty({source:'Frozen base review, not new references',rows:review.rows.filter(groundedPositive).map(r=>({id:r.id,language:r.language,center:r.center,reference:r.reference})),
  why:'Do not trade away an already correct grounded non-disputed behavior for extra citation credit elsewhere.'});
 files['protocol.json']=pretty({version:'full-eight-grounding-controlled-1',scope:'24 candidate-only calls, historical 24 base replies reused; same 144 paired cells / 288 model judgments. Two previously inspected fictional conversations, both authors, every contribution, RO/EN. Not a fresh test.',
  intervention:'Exactly two added general system sentences: a short exact relevant B quote, shareable within analysis; observable action without unsupported assumptions. User message, task, rubrics, schema and generation unchanged.',
  selection:oldSelection.selection,
  explicitConservativeProtection:'In addition, no individual non-disputed support/counter behavior with a correct grounded base interpretation may lose that interpretation; no center/language may lose label agreement or grounded interpretations on non-disputed cells. This protects semantics from being traded for citation credit; it is not a new product threshold.',
  selectionOperational:'Increase fully supported represented behavior count in BOTH RO and EN on non-disputed cells; no per-center/language drop in grounded behavior recovery, label agreement or grounded interpretations, or increase in unjustified observations; no protected individual behavior lost. Otherwise retain the whole base or report inconclusive. No per-center mixing.',
  attribution:'Use unchanged parser v2 for both arms. Preserve duplicates/ambiguous/missing/invalid states and all planned denominators. A missing section never becomes a correct abstention.',
  references:'Byte-identical fixed derived references and all five disputes. Keep the two pre-existing source-label differences visible, without readjudication. AI provenance and historical exposure unchanged.',
  evidence:'Keep the existing full metric: correct grounded verdict/explanation and sufficient relevant evidence, plus at least one exact relevant B quote in the same analysis for positive observations, or a real lack for abstain. No obligatory quote per section or unconditional A citation. Quote exactness alone is not relevance.',
  comparison:'Per center and language, show verdict / grounded explanation / full counts; exact and relevant citations; positive behaviors omitted; unjustified observations; real lack reasons; contradictions; technical failures; paired corrections/regressions. Keep all 144 cells, including disputes and unavailable results.',
  documentationVsSemantics:'If a previously grounded interpretation only gains quote credit, label it documentation-only, NOT new semantic behavior recovery. Report those gains separately; they cannot compensate a semantic regression covered by the protection rules.',
  review:'Same documented rubric-based review as the baseline; not automated semantic scoring, blind review or independent human validation. Do not prefill candidate judgments from the baseline.',
  confounds:'Base replies are historical and reused; provider variability/time/load remain confounds. Same targets/settings do not prove causality. No counter references; sparse positive Reflection/Clarification; new conversations remain a separate later stage.',
  execution:'24 one-B causal-prefix requests in the same order, serial, no retry/fallback/repair. Complete invalid JSON retained and continue; stop on transport/auth/HTTP/schema/incomplete/model/integrity/time/budget error. Preserve every raw reply and all known usage/cost, including invalid responses.',
  structural:'Unchanged local Reciprocity/Rhythm results from the base, using the same synthetic fixture timestamps; not included in semantic percentages or model input. No extra synthesis call.',
  next:'One keep-base/keep-candidate/inconclusive decision after comparison, development only. No automatic reformulation, new model/lot, training, product integration, deploy or scores.'});
 const sources=[];
 for(const f of p.verification.sourceFiles){const path=join(BASE,f.path),b=await readFile(path);assert.equal(sha(b),f.sha256);sources.push(info(path,b));}
 for(const[n]of Object.entries(p.data)){const path=join(PARSER,n);sources.push(info(path,await readFile(path)));}
 for(const path of [...new Set([...base.sourceArtifacts.map(f=>f.path),SELF,SELECTION,
  resolve('tools/qa/deepinfra-postanalysis/full-eight-parser-v2.mjs'),resolve('tools/qa/deepinfra-postanalysis/rebuild-full-eight-parser-v2.mjs'),
  resolve('tools/qa/deepinfra-postanalysis/finalize-full-eight.mjs'),resolve('tools/qa/deepinfra-postanalysis/test-full-eight-grounding.mjs')])])sources.push(info(path,await readFile(path)));
 const reserve=requests.reduce((n,q)=>n+q.reservationMicroUSD,0);
 const manifest={version:'full-eight-grounding-candidate-1',state:'prepared-NOT-approved-NOT-dispatched',qaOnly:true,developmentOnly:true,model:base.model,endpoint:base.endpoint,method:base.method,
  requestedCalls:24,reusedBaselineReplies:24,paidCalls:0,retries:0,fallback:false,redirects:false,serial:true,realConversations:false,deploy:false,productScoresEnabled:false,
  scope:{...base.scope,candidateSemanticJudgments:144,pairedSemanticCells:144,comparedModelJudgments:288,alreadyInspectedDevelopment:true},
  generation:base.generation,schema:base.schema,classInventory:base.classInventory,requests,limitsMs:base.limitsMs,responseBytesMaximum:base.responseBytesMaximum,
  baseline:{directory:BASE,manifestSha256:BASE_SHA,semanticTotals:{verdict:130,grounded:125,full:113},rerun:false},
  parser:{version:'full-eight-section-parser-2',verificationSha256:PARSER_SHA,changed:false},
  sourceArtifacts:sources,artifacts:Object.entries(files).map(([path,b])=>info(path,b)),
  budgetMicroUSD:{priorReserved:CURRENT_CAP,currentApprovedCap:CURRENT_CAP,currentAvailable:0,requestedReservation:reserve,requestedCumulativeCap:CURRENT_CAP+reserve,newReservationApproved:false,
   retainAllPreviousReservations:true,basis:base.budgetMicroUSD.basis,previousAttemptCaps:caps},
  launchGate:'Exact frozen hash and explicit new cumulative cap in CLI. Owner starts once. No paid call during preparation/status/tests; all prior reservations retained.'};
 return{manifest,files,targets:p.targets,conversations:p.convs,structural:p.structural,baselineRows:review.rows};
}

export function compareReviewed(base,candidate){
 assert.equal(base.length,144);assert.equal(candidate.length,144);assert.equal(new Set(base.map(r=>r.id)).size,144);assert.equal(new Set(candidate.map(r=>r.id)).size,144);
 const pairs=base.map(b=>{const c=candidate.find(c=>c.id===b.id);assert(c);for(const k of ['target','center','language','reference','referenceBoundary','conversationId','participant'])assert.deepEqual(c[k],b[k],'review-pair-mismatch');
  for(const k of ['conclusionAgreement','correctGroundedConclusionAndExplanation','fullySupported','unjustifiedObservation','technicalUnavailable'])assert.equal(typeof c[k],'boolean','candidate-review-not-complete');
  assert(c.interpretedLabel===null||(c.center==='expression'?['support','abstain']:['support','counter','abstain']).includes(c.interpretedLabel),'invalid-interpreted-class');
  assert.equal(c.conclusionAgreement,!c.technicalUnavailable&&c.interpretedLabel===c.reference,'inconsistent-review-agreement');
  assert.equal(c.correctGroundedConclusionAndExplanation,c.conclusionAgreement&&c.concreteCorrectExplanation,'inconsistent-grounded-review');
  if(c.technicalUnavailable)assert(c.interpretedLabel===null&&!c.fullySupported,'unavailable-not-an-abstention');
  if(c.fullySupported)assert(c.conclusionAgreement&&c.concreteCorrectExplanation&&c.evidenceRelevant&&c.evidenceSufficient&&(c.reference==='abstain'?c.realLackForAbstention===true:c.literalEvidenceConditionMet));
  return{id:b.id,target:b.target,center:b.center,language:b.language,referenceBoundary:b.referenceBoundary,baseline:b,candidate:c,
   verdictCorrection:!b.conclusionAgreement&&c.conclusionAgreement,verdictRegression:b.conclusionAgreement&&!c.conclusionAgreement,
   groundedCorrection:!b.correctGroundedConclusionAndExplanation&&c.correctGroundedConclusionAndExplanation,groundedRegression:b.correctGroundedConclusionAndExplanation&&!c.correctGroundedConclusionAndExplanation,
   explanationCorrection:!b.concreteCorrectExplanation&&c.concreteCorrectExplanation,explanationRegression:b.concreteCorrectExplanation&&!c.concreteCorrectExplanation,
   evidenceCorrection:(!b.evidenceRelevant||!b.evidenceSufficient)&&c.evidenceRelevant&&c.evidenceSufficient,evidenceRegression:b.evidenceRelevant&&b.evidenceSufficient&&(!c.evidenceRelevant||!c.evidenceSufficient),
   fullCorrection:!b.fullySupported&&c.fullySupported,fullRegression:b.fullySupported&&!c.fullySupported,
   documentationOnlyGain:b.correctGroundedConclusionAndExplanation&&c.correctGroundedConclusionAndExplanation&&b.evidenceRelevant&&b.evidenceSufficient&&!b.literalEvidenceConditionMet&&!b.fullySupported&&c.fullySupported,
   newSemanticBehaviorRecovery:b.reference!=='abstain'&&!b.correctGroundedConclusionAndExplanation&&c.correctGroundedConclusionAndExplanation};});
 const flags=['verdictCorrection','verdictRegression','groundedCorrection','groundedRegression','explanationCorrection','explanationRegression','evidenceCorrection','evidenceRegression','fullCorrection','fullRegression','documentationOnlyGain','newSemanticBehaviorRecovery'];
 const changes=ps=>Object.fromEntries(flags.map(k=>[k,ps.filter(p=>p[k]).length]));
 const grouped=Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(SEMANTIC.map(c=>[c,{base:metrics(base.filter(r=>r.language===l&&r.center===c)),candidate:metrics(candidate.filter(r=>r.language===l&&r.center===c)),changes:changes(pairs.filter(p=>p.language===l&&p.center===c))}]))]));
 const gates=[];for(const l of ['ro','en'])for(const center of SEMANTIC){const b=base.filter(r=>r.language===l&&r.center===center&&!r.referenceBoundary),c=candidate.filter(r=>r.language===l&&r.center===center&&!r.referenceBoundary);
  if(c.filter(groundedPositive).length<b.filter(groundedPositive).length||c.filter(r=>r.unjustifiedObservation).length>b.filter(r=>r.unjustifiedObservation).length||
   c.filter(r=>r.conclusionAgreement).length<b.filter(r=>r.conclusionAgreement).length||c.filter(r=>r.correctGroundedConclusionAndExplanation).length<b.filter(r=>r.correctGroundedConclusionAndExplanation).length)gates.push({language:l,center});}
 const recovered=Object.fromEntries(['ro','en'].map(l=>[l,{base:base.filter(r=>r.language===l&&fullPositive(r)).length,candidate:candidate.filter(r=>r.language===l&&fullPositive(r)).length}]));
 const protectedLost=pairs.filter(p=>groundedPositive(p.baseline)&&!groundedPositive(p.candidate)).map(p=>p.id);
 const bothGain=Object.values(recovered).every(x=>x.candidate>x.base);
 return{pairs,aggregate:{base:metrics(base),candidate:metrics(candidate)},grouped,recovery:recovered,disputed:pairs.filter(p=>p.referenceBoundary),
  changes:changes(pairs),
  decision:{advance:bothGain&&gates.length===0&&protectedLost.length===0,bothLanguagesGainFullySupportedBehavior:bothGain,gates,protectedLost,
   productAccepted:false,perCenterArmMixing:false,automaticNextExperiment:false}};
}

async function exclusive(path,b){const f=await open(path,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const receipt=(n,x)=>exclusive(join(RUN,n),pretty(x));
const budgetSummary=m=>{const b=m.budgetMicroUSD;return{priorReserved:b.priorReserved,currentAvailable:b.currentAvailable,requestedReservation:b.requestedReservation,requestedCumulativeCap:b.requestedCumulativeCap,newReservationApproved:b.newReservationApproved};};
export function verifyApproval(args,m,h){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+h,'--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'exact-manifest-and-new-cap-approval-required');}
export async function verifyFrozen(held=null){
 const names=(await readdir(RUN)).sort();assert(!names.includes('attempt.json'),'batch-already-attempted-no-retry');
 const c=await assemble(held),mb=await readFile(join(RUN,'manifest.json'));assert.deepEqual(mb,pretty(c.manifest),'manifest-bytes-changed');
 assert.deepEqual(names,['manifest.json',...Object.keys(c.files)].sort(),'prepared-directory-changed');
 for(const f of c.manifest.artifacts)assert.deepEqual(await readFile(join(RUN,f.path)),c.files[f.path],'artifact-bytes-changed');return{...c,manifestSha:sha(mb)};
}
async function paid(args,key){
 assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-blocker-key-missing-or-invalid-in-this-process');
 console.log('Verific hashurile și bugetul; niciun apel trimis încă.');
 const start=performance.now(),stop=start+TOTAL_MS,prep=start+LIMITS.prepare,token=randomUUID();
 const timer=(until,why)=>setTimeout(()=>{console.error(why);process.exit(1);},Math.max(0,Math.ceil(until-performance.now())));
 const watchdog=timer(stop,'batch-deadline-reservation-kept-no-retry');let phase=timer(prep,'preparation-deadline-no-dispatch'),owns=false;
 try{await exclusive(LOCK,JSON.stringify({token,pid:process.pid,run:RUN}));owns=true;
  const c=await verifyFrozen(token),m=c.manifest,b=m.budgetMicroUSD;verifyApproval(args,m,c.manifestSha);assert(performance.now()<prep,'preparation-deadline-no-dispatch');
  await receipt('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,callsMaximum:24,retries:0,fallback:false,priorReservedMicroUSD:b.priorReserved,
   reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,ownerApproval:'Explicit exact manifest and new cumulative cap CLI flags'});
  clearTimeout(phase);phase=null;const results=[];let stopped=null;
  for(const q of m.requests){assert(performance.now()<stop-LIMITS.total,'insufficient-time-for-next-request');const bytes=c.files[q.body.path];assert.equal(sha(bytes),q.body.sha256,'request-integrity-before-send');
   await receipt('attempt-'+q.id+'.json',{at:new Date().toISOString(),target:q.target,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,reservationPartOfBatchMicroUSD:q.reservationMicroUSD,noRetry:true});
   console.log(q.id+'/24 '+q.target+' — candidat unic; nu relansa.');const until=Math.min(performance.now()+LIMITS.total,stop-LIMITS.save);
   const outcome=await receive(bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:m.responseBytesMaximum,networkUntil:until-LIMITS.save});
   phase=timer(Math.min(performance.now()+LIMITS.save,until),'receipt-deadline-reservation-kept-no-retry');
   const r=assessMinimal(outcome,q,m.model,key),t=c.targets.find(t=>t.key===q.target),citationAudit=auditLiteralCitations(r.usableAnalysis?r.analysis:null,t.prefix);
   const saved={...r,request:q.id,target:q.target,conversationId:q.conversationId,targetId:q.turnId,participant:q.author,inputLanguage:q.inputLanguage,arm:q.arm,
    baselineRequest:q.baselineRequest,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,citationAudit,noRetry:true};
   await receipt('result-'+q.id+'.json',saved);if(r.reply!==null)await exclusive(join(RUN,'reply-'+q.id+'.txt'),r.reply);if(r.analysis!==null)await exclusive(join(RUN,'analysis-'+q.id+'.txt'),r.analysis);
   clearTimeout(phase);phase=null;results.push(saved);console.log(JSON.stringify({target:q.target,complete:r.completeReply,usable:r.usableAnalysis,JSONStatus:r.jsonValidation.status,costEstimateUSD:r.providerEstimatedCostUSD}));
   if(r.transport.error||!r.completeReply||r.outsideReservation===true){stopped=r.transport.error||(r.outsideReservation?'budget-or-usage-guard-exceeded':'incomplete-or-empty-raw-reply');break;}
  }
  phase=timer(Math.min(performance.now()+LIMITS.save,stop),'completion-deadline-reservation-kept-no-retry');
  const view=presentAllV2(c.conversations,c.targets,m.requests,results,c.structural,{finished:true,sourceDirectory:RUN.replace(/\\/gu,'/')});
  await receipt('participant-presentation.json',view);await exclusive(join(RUN,'participant-presentation.md'),Buffer.from(presentationMarkdownV2(view)));
  const done={at:new Date().toISOString(),elapsedMs:performance.now()-start,plannedRequests:24,attemptedRequests:results.length,completeReplies:results.filter(r=>r.completeReply).length,
   JSONConforming:results.filter(r=>r.jsonValidation.status==='valid').length,usableAnalyses:results.filter(r=>r.usableAnalysis).length,plannedCandidateJudgments:144,
   reusedBaselineJudgments:144,participantCoverage:view.coverage,semanticReview:'pending-not-automatically-scored',stopped,noNextRun:true,capMicroUSD:b.requestedCumulativeCap};
  await receipt('completion.json',done);return done;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{const args=process.argv.slice(2);
 if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(args.length===1&&args[0]==='--prepare'){const c=await assemble();await mkdir(RUN);for(const[n,b]of Object.entries(c.files))await exclusive(join(RUN,n),b);
  await receipt('manifest.json',c.manifest);const v=await verifyFrozen();console.log(JSON.stringify({state:'prepared-not-approved-no-paid-calls',manifestSha256:v.manifestSha,budget:budgetSummary(c.manifest),plannedCandidateCalls:24}));}
 else if(!args.length){const c=await verifyFrozen();console.log(JSON.stringify({state:'verified-not-dispatched',manifestSha256:c.manifestSha,budget:budgetSummary(c.manifest),paidCalls:0}));}
 else throw Error('one-explicit-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,140}$/.test(e.message)?e.message:'local-check-failed');process.exitCode=1;}}
