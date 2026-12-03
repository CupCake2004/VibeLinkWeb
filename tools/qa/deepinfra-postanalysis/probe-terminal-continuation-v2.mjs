// Owner-launched continuation: exactly eleven NEW requests; existing t6 is never sent again.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir,mkdir,open,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha,LOCK} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {assessMinimal} from './probe-minimal-analysis.mjs';
import {readSource,SOURCE,SOURCE_SHA} from './reprocess-terminal-parser-v2.mjs';
import {VERSION as PARSER,decodeTerminalReceiptV2} from './terminal-verdict-parser-v2.mjs';
import {ORDER,RULE} from './terminal-verdict-protocol.mjs';
import {LIMITS} from './probe-terminal-ceiling.mjs';
import {reviewTemplate,evaluate,reportMarkdown} from './terminal-continuation-report-v2.mjs';
const ROOT=resolve('output/private-evaluation'),SELF=fileURLToPath(import.meta.url);
export const RUN=join(ROOT,'2026-11-12-postanalysis-terminal-continuation-2');
export const CURRENT_CAP=2044774,CALLS=11,TOTAL=CALLS*LIMITS.total+20000;
const INITIAL=join(ROOT,'2026-11-11-postanalysis-terminal-verdicts-1'),INITIAL_SHA='26139dce8677db7670bb9f6747d035ef3c88079c858e45296350c22d027e8841';
const PARSER_RUN=join(ROOT,'2026-11-12-postanalysis-terminal-parser-2'),PARSER_PROOF_SHA='bebe844e60685e231ab88886eb7e16e047200bf5ae0720fa6ea192da5447f3b5';
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n'),info=(path,b)=>({path,bytes:b.length,sha256:sha(b)}),json=async p=>JSON.parse(await readFile(p,'utf8'));
export async function assemble(held=null){
 try{const l=await json(LOCK);assert(held&&l.token===held,'another-qa-run-is-active');}catch(e){if(e.code!=='ENOENT')throw e;}
 const s=await readSource();assert.equal(Math.max(...s.ledger.map(x=>x.capMicroUSD)),CURRENT_CAP,'current-ledger-needs-reconciliation');
 const load=s.load,ib=await load(join(INITIAL,'manifest.json'));assert.equal(sha(ib),INITIAL_SHA);const initial=JSON.parse(ib);
 for(const a of initial.artifacts)assert.equal(sha(await load(join(INITIAL,a.path))),a.sha256,'initial-selection-artifact-changed');
 const proofBytes=await load(join(PARSER_RUN,'provenance.json'));assert.equal(sha(proofBytes),PARSER_PROOF_SHA);const proof=JSON.parse(proofBytes);assert.equal(proof.parserChange.newVersion,PARSER);
 for(const a of proof.sources)assert.equal(sha(await load(a.path)),a.sha256,'parser-provenance-source-changed');for(const a of proof.outputs)assert.equal(sha(await load(join(PARSER_RUN,a.path))),a.sha256,'parser-reprocessing-output-changed');
 const templateBytes=await load(join(SOURCE,'request-01.json')),template=JSON.parse(templateBytes);assert.equal(template.max_tokens,8192);assert.deepEqual(s.m.limitsMs,LIMITS);
 const targets=JSON.parse(await load(join(INITIAL,'targets.json'))),references=JSON.parse(await load(join(INITIAL,'references.json'))),baselineCells=JSON.parse(await load(join(INITIAL,'baseline-cells.json'))),historicalReplies=JSON.parse(await load(join(INITIAL,'historical-replies.json')));
 assert.deepEqual(initial.requests.map(q=>q.target),ORDER,'original-selection-differs');assert.deepEqual(targets.map(t=>t.key),ORDER);assert.equal(targets.length,12);assert.equal(references.length,72);assert.equal(new Set(references.map(r=>r.id)).size,72);assert.equal(baselineCells.length,72);
 assert.equal(targets.filter(t=>t.language==='ro').length,6);assert.equal(targets.filter(t=>t.language==='en').length,6);assert.equal(ORDER[0],'NEW-RO-02:t6');assert.equal(s.r.target,ORDER[0]);assert.equal(decodeTerminalReceiptV2(s.r).status,'valid');
 const files={},requests=[],bindings=[],inventory=[];
 for(const oldq of initial.requests){
  const t=targets.find(t=>t.key===oldq.target),ob=await load(join(INITIAL,oldq.body.path));assert.equal(sha(ob),oldq.body.sha256);const old=JSON.parse(ob),body=structuredClone(old);body.max_tokens=8192;
  const verify=structuredClone(body);verify.messages[1].content=template.messages[1].content;assert.deepEqual(verify,template,'configuration-not-identical-to-complete-8192-probe');assert.equal(t.author,oldq.author);assert.equal(t.prefix.at(-1).author,t.author);assert.equal(t.prefix.length,t.ordinal+1);assert.deepEqual(t.B,[t.prefix.at(-1).id]);assert.deepEqual(oldq.visibleMessages,t.prefix.map(m=>m.id));assert.deepEqual(oldq.A,t.A);assert.deepEqual(oldq.B,t.B);
  const b=Buffer.from(JSON.stringify(body)),inputGuard=b.length+4096;assert(inputGuard+8192<=98304,'input-guard-does-not-fit-no-truncation');
  const reused=oldq.target===ORDER[0];if(reused)assert.deepEqual(b,templateBytes,'reused-t6-body-differs');
  const entry={originalRequest:oldq.id,target:t.key,language:t.language,author:t.author,A:t.A,B:t.B,eligibleMessageIds:t.eligible_ids,status:reused?'existing-complete-8192-reused':'new-request',
   bodySha256:sha(b),newDispatchNumber:reused?null:requests.length+1};inventory.push(entry);
  bindings.push({key:t.key,request:oldq.id,requestSha256:sha(b),conversationId:t.conversationId,turnId:t.id,author:t.author,language:t.language,AIds:t.A,BIds:t.B,eligibleIds:t.eligible_ids,
   sourceReceiptFile:reused?join(SOURCE,'result-01.json'):join(RUN,'result-'+oldq.id+'.json')});
  if(!reused){files[oldq.body.path]=b;requests.push({...oldq,arm:'terminal-8192-parser-v2-continuation',dispatchNumber:requests.length+1,body:info(oldq.body.path,b),inputGuard,outputMaximum:8192,
    reservationMicroUSD:Math.ceil((inputGuard*10+8192*32)*125/10000),outputPlanning:{maximum:8192,completionGuarantee:false,sameMaximumAsCompleteProbe:true}});}
 }
 assert.equal(requests.length,CALLS);assert.equal(requests.filter(q=>q.inputLanguage==='ro').length,5);assert.equal(requests.filter(q=>q.inputLanguage==='en').length,6);assert(!requests.some(q=>q.id==='01'||q.target===ORDER[0]));
 const put=(n,x)=>files[n]=pretty(x),reusedReviewPath=join(SOURCE,'semantic-review-ai.json'),reusedReviewBytes=await load(reusedReviewPath),reusedReview=JSON.parse(reusedReviewBytes);
 assert.equal(reusedReview.sourceAnalysisSha256,sha(s.r.analysis));assert.equal(reusedReview.sourceManifestSha256,SOURCE_SHA);
 const seedReview=reviewTemplate(targets,references,reusedReview,s.r,{path:reusedReviewPath,sha256:sha(reusedReviewBytes)});assert.equal(seedReview.rows.filter(r=>r.reviewOrigin!==null).length,6);
 put('targets.json',targets);put('inventory.json',inventory);put('references.json',references);put('historical-baseline-cells.json',baselineCells);put('historical-replies.json',historicalReplies);put('bindings.json',bindings);put('review-template.json',seedReview);
 files['class-inventory.json']=await load(join(INITIAL,'class-inventory.json'));files['system.txt']=Buffer.from(template.messages[0].content);put('response-format.json',template.response_format);
 put('configuration-diff.json',{baselineCompleteProbe:{manifestSha256:SOURCE_SHA,bodySha256:sha(templateBytes)},requestModification:'For each of the 11 other fixed targets, only messages[1].content is changed to its ORIGINAL eligible user prefix. No system/schema/generation/transport changes.',
  initial2304Manifest:{sha256:INITIAL_SHA,newBodiesDifferOnlyInMaxTokens:8192},parser:PARSER,calculator:'unchanged participant-center-indicator-simulation-2 helpers',reusedResultUnmodified:true,noReplacementTargets:true});
 const protocol={version:'terminal-continuation-v2-protocol-1',scope:'11 NEW calls, 5 RO/6 EN; one saved complete t6 response reused once. Combined 12 targets / 72 cells, 6 existing + 66 new; same inspected material, not generalization.',
  originalCriteriaUnchanged:RULE.criteria,referencePolicy:RULE.comparison,independence:RULE.independence,calculation:RULE.calculation,
  parser:'Frozen center-terminal-verdict-parser-2, no changes after outputs. Complete invalid JSON/block are recorded and serial evaluation continues. Invalid/incomplete/missing responses are NEVER abstain/inconclusive.',
  stopping:'Stop on transport/HTTP/auth/endpoint-schema incompatibility, incomplete generation, model mismatch, missing metering, reserve/usage guard, integrity or deadline failure. No retry/fallback, paid repair, replacement or resume. No stop merely because a complete response is semantically wrong.',
  review:'All 72 cells retain explicit provider label vs independent AI interpretation of their explanation, internal agreement, fixed-reference agreement, own-center explanation, relevant/sufficient evidence, unjustified observations and omissions. AI rereading has references visible, not independent human validation. The six t6 assessments are reused unchanged in substance, with provenance, not re-adjudicated.',
  reviewData:'review-template.json has 6 reused entries and 66 blank entries. After outputs, fill a separate derived review file; --report <file> validates hashes/locations, freezes the old t6 assessment and writes the final report without inference or new preparation.',
  availability:'72 planned cells always shown. Numeric model/reference comparison uses the same mechanically available cells, never a quality-filtered selection. Missingness is displayed separately; indicators describe only the selected subset.',
  baseline:'Reuse historical base replies, never rerun. Compare same cells; distinguish label/quality corrections, regressions and technical losses. Supplier variation over time is uncontrolled.',
  product:'Three conclusions: automatic path, prose/code consistency, semantic quality vs history. No retrospective thresholds, center-wise mixing, product activation, deploy or automatic next experiment.'};put('protocol.json',protocol);
 const implementations={};for(const [label,n]of Object.entries({parser:'terminal-verdict-parser-v2.mjs',calculator:'participant-indicator-uncertainty-qa.mjs',rawCounts:'participant-indicator-qa.mjs',modelOnlyAdapter:'terminal-continuation-report-v2.mjs',sectionParser:'full-eight-parser-v2.mjs'})){
  const p=fileURLToPath(new URL('./'+n,import.meta.url)),b=await load(p);implementations[label]={...info(p,b),version:label==='parser'?PARSER:label==='calculator'?'participant-center-indicator-simulation-2':undefined};
 }
 for(const n of ['probe-terminal-continuation-v2.mjs','terminal-continuation-report-v2.mjs','test-terminal-continuation-v2.mjs','probe-terminal-ceiling.mjs','probe-transport-continuation.mjs','probe-free-explanation.mjs','probe-minimal-analysis.mjs','terminal-verdict-contract.mjs','terminal-verdict-protocol.mjs'])await load(fileURLToPath(new URL('./'+n,import.meta.url)));
 const reserve=requests.reduce((n,q)=>n+q.reservationMicroUSD,0),manifest={version:'terminal-continuation-v2-eleven-1',state:'prepared-not-approved-not-dispatched',qaOnly:true,developmentOnly:true,realConversations:false,deploy:false,productScoresEnabled:false,
  model:template.model,endpoint:s.m.endpoint,method:'POST',schema:template.response_format,generation:s.m.generation,
  identity:{initialSelectionManifestSha256:INITIAL_SHA,complete8192ManifestSha256:SOURCE_SHA,parserReprocessingProofSha256:PARSER_PROOF_SHA,
   systemSha256:sha(files['system.txt']),schemaSha256:sha(Buffer.from(JSON.stringify(template.response_format.json_schema.schema))),responseFormatSha256:sha(Buffer.from(JSON.stringify(template.response_format))),implementations},
  scope:{plannedTargets:12,plannedCells:72,reusedTargets:1,reusedCells:6,newTargets:11,newCells:66,combinedLanguages:{ro:6,en:6},newLanguages:{ro:5,en:6},partialConversationSubset:true,conversations:4,participantGroups:7,baseReexecutions:0,incomplete2304RepliesCounted:0},
  reusedResponse:{target:s.r.target,request:'01',sourceDirectory:SOURCE,resultFile:join(SOURCE,'result-01.json'),resultSha256:sha(await load(join(SOURCE,'result-01.json'))),sourceManifestSha256:SOURCE_SHA,requestSha256:s.r.requestSha256,analysisSha256:sha(s.r.analysis),newDispatch:false,newCharge:false},
  requestedCalls:CALLS,paidCalls:0,requests,serial:true,retries:0,fallback:false,redirects:false,limitsMs:{perRequest:LIMITS,total:TOTAL},responseBytesMaximum:s.m.responseBytesMaximum,
  budgetMicroUSD:{priorReserved:CURRENT_CAP,currentApprovedCap:CURRENT_CAP,unallocatedWithinApprovedCap:0,requestedReservation:reserve,requestedCumulativeCap:CURRENT_CAP+reserve,newApprovalRequired:true,oldUnattemptedReservationsNotReleased:true,
   previousAttempts:s.ledger,providerCreditBalance:'not-read-not-authorization',basis:'Existing pinned/checked standard QA rates: ceil(1.25*(inputGuard*0.10+8192*0.32)) microUSD per NEW request; inputGuard=exact wire bytes+4096, not tokenizer measurement. Reused t6 reservation=0; all prior reservations retained.'},
  sources:[...s.sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),artifacts:[],
  evaluationPrepared:{automatic:'After execution: completion.json, automatic-summary.json, cells.json, model-votes.json, model-only-indicators.json, offline-reference-indicators.json, statistics-comparison.json, report-automatic.md, plus every NEW raw receipt/reply/analysis.',
   final:'Same executable --report <completed-review.json>, no network/new preparation. Final summary, complete cells, changes, statistics and report are saved in offline-report-1/. Reused raw response stays in its original directory.'}};
 files['preparation.md']=Buffer.from(['# Continuarea selecției terminale — pregătire','',
  'Exact 11 cereri noi: cinci RO și șase EN. NEW-RO-02:t6 se reutilizează din proba completă 8192, nu se trimite din nou. Numitor reunit: 12 ținte / 72 celule (6 existente + 66 noi). Încercarea 2304 nu este inclusă.','',
  ...inventory.map(x=>'- '+x.originalRequest+' '+x.target+' / '+x.author+' / '+x.language+': '+x.status+'; prefix '+x.eligibleMessageIds.join(',')+'.'),'',
  'Systemul, schema analysis, modelul, parametrii 0/1/n1/nonstream/max_tokens8192 și transportul sunt cele efectiv executate în proba completă. Se schimbă numai user-ul cu prefixul original al fiecărei ținte. Parserul terminal v2 și calculatorul v2 sunt înghețate prin hash. Nu se corectează promptul pentru Exprimare sau spațiere.','',
  ...requests.map(q=>'- '+q.id+' '+q.target+': '+q.body.bytes+' bytes, SHA256 '+q.body.sha256+', guard input '+q.inputGuard+', rezervă '+q.reservationMicroUSD+' microUSD.'),'',
  'Transport: prepare 10 s, headere 360 s, body 30 s, salvare 10 s, total 410 s/cerere. Buget de timp lot '+TOTAL/1000+' s; nu este estimare de durată normală.','',
  protocol.stopping,'',
  'Rezervări conservatoare existente '+(CURRENT_CAP/1e6).toFixed(6)+' USD; disponibil nealocat 0. Rezervă nouă '+(reserve/1e6).toFixed(6)+' USD; plafon cumulat solicitat '+((CURRENT_CAP+reserve)/1e6).toFixed(6)+' USD. Nu se reutilizează aprobări consumate sau rezervări istorice.','',
  'Relectura pe t6 este reutilizată, nu adjudecată din nou; cele 66 de rânduri noi sunt goale. Nu inferăm semantica din parser. Raportarea finală se poate încheia prin --report folosind date de relectură derivate, fără cod nou sau apeluri suplimentare.','',
  RULE.criteria,'',
  'Comparație de dezvoltare cu ieșiri istorice; variația furnizorului în timp nu este controlată. Nicio acceptare automată pentru produs, integrare, deploy sau scoruri.',''].join('\n'));
 manifest.artifacts=Object.entries(files).map(([p,b])=>info(p,b));return{manifest,files,targets,references,baselineCells,historicalReplies,bindings,seedReview,reusedReceipt:s.r};
}
async function exclusive(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const save=(n,x)=>exclusive(join(RUN,n),pretty(x));
export function approval(args,c){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+c.manifestSha,'--approved-cap-micro-usd='+c.manifest.budgetMicroUSD.requestedCumulativeCap],'new-exact-manifest-and-budget-approval-required');}
export async function frozen(held=null){assert(!(await readdir(RUN)).includes('attempt.json'),'attempt-consumed-no-retry');const c=await assemble(held),mb=await readFile(join(RUN,'manifest.json'));assert.deepEqual(mb,pretty(c.manifest),'manifest-changed');for(const[p,b]of Object.entries(c.files))assert.deepEqual(await readFile(join(RUN,p)),b,'artifact-changed');return{...c,manifestSha:sha(mb)};}
export async function executeNew(c,key,{send=receive,saveAttempt,saveResult,deadline=performance.now()+TOTAL}={}){
 const results=[];let stopped=null;
 for(const q of c.manifest.requests){assert(q.id!=='01'&&q.target!=='NEW-RO-02:t6','reused-target-must-not-be-dispatched');if(performance.now()>=deadline-LIMITS.total){stopped='insufficient-time-for-next-request';break;}
  const b=c.files[q.body.path];assert.equal(sha(b),q.body.sha256,'request-hash-before-dispatch');await saveAttempt(q);const until=Math.min(performance.now()+LIMITS.total,deadline-LIMITS.save);
  let out=await send(b,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:c.manifest.responseBytesMaximum,networkUntil:until-LIMITS.save});
  if(!out.error&&out.raw){let x;try{x=JSON.parse(out.raw);}catch{}if(x&&![x.usage?.prompt_tokens,x.usage?.completion_tokens].every(n=>Number.isSafeInteger(n)&&n>=0))out={...out,error:'usage-missing-reserve-retained'};}
  const r=assessMinimal(out,q,c.manifest.model,key),record={...r,request:q.id,target:q.target,participant:q.author,conversationId:q.conversationId,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,noRetry:true};record.terminalV2=decodeTerminalReceiptV2(record);
  await saveResult(record,until);results.push(record);if(r.transport.error||!r.completeReply||r.outsideReservation===true){stopped=r.transport.error||(r.outsideReservation?'budget-or-usage-guard-exceeded':'incomplete-or-empty-raw-reply');break;}
 }
 return{results,stopped};
}
async function saveReports(c,results){const x=evaluate(c,results);await save('automatic-summary.json',{mechanics:x.mechanics,overall:x.overall,grouped:x.grouped,undisputed:x.undisputed,conclusion:x.conclusion,resources:x.resources});await save('cells.json',x.rows);await save('model-votes.json',x.modelVotes);await save('model-only-indicators.json',x.modelOnlyIndicators);await save('offline-reference-indicators.json',x.offlineReferenceIndicators);await save('statistics-comparison.json',x.statistics);await exclusive(join(RUN,'report-automatic.md'),reportMarkdown(x));return x;}
async function paid(args,key){assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/u.test(key),'setup-key-missing-or-invalid');const start=performance.now(),deadline=start+TOTAL,token=randomUUID();let owns=false,phase;
 const timer=(ms,why)=>setTimeout(()=>{console.error(why);process.exit(1);},Math.max(0,Math.ceil(ms))),watchdog=timer(TOTAL,'batch-deadline-no-retry-reserve-retained');
 try{phase=timer(LIMITS.prepare,'preparation-deadline-no-dispatch');await exclusive(LOCK,pretty({token,pid:process.pid,run:RUN}));owns=true;console.log('Verific toate hashurile și plafonul nou; t6 nu se retrimite.');const c=await frozen(token);approval(args,c);assert(performance.now()-start<LIMITS.prepare,'preparation-deadline-no-dispatch');const b=c.manifest.budgetMicroUSD;
  await save('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,callsMaximum:11,reusedResponses:1,retries:0,fallback:false});clearTimeout(phase);phase=null;
  const run=await executeNew(c,key,{deadline:deadline-10000,saveAttempt:async q=>{await save('attempt-'+q.id+'.json',{at:new Date().toISOString(),request:q.id,target:q.target,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,noRetry:true});console.log(q.dispatchNumber+'/11 — '+q.target+' (request '+q.id+'); o singură trimitere, nu relansa.');},
   saveResult:async(r,until)=>{phase=timer(Math.min(LIMITS.save,until-performance.now()),'receipt-saving-deadline-no-retry');await save('result-'+r.request+'.json',r);if(r.reply!==null)await exclusive(join(RUN,'reply-'+r.request+'.txt'),r.reply);if(r.analysis!==null)await exclusive(join(RUN,'analysis-'+r.request+'.txt'),r.analysis);clearTimeout(phase);phase=null;}});
  phase=timer(10000,'report-saving-deadline-no-retry');const x=await saveReports(c,run.results),done={plannedNewRequests:11,attemptedNewRequests:run.results.length,reusedResponses:1,combinedPlannedTargets:12,plannedCells:72,mechanics:x.mechanics,stopped:run.stopped,elapsedMs:performance.now()-start,resources:x.resources,noNextRun:true,semanticReview:'pending-for-new-prose; existing six t6 entries preserved in review-template.json'};await save('completion.json',done);return done;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}}
async function finalReport(path){const mb=await readFile(join(RUN,'manifest.json')),manifest=JSON.parse(mb),manifestSha=sha(mb),a=await json(join(RUN,'attempt.json'));assert.equal(a.manifestSha256,manifestSha);assert.equal(a.capMicroUSD,manifest.budgetMicroUSD.requestedCumulativeCap);
 const files={};for(const f of manifest.artifacts){files[f.path]=await readFile(join(RUN,f.path));assert.equal(sha(files[f.path]),f.sha256);}for(const s of manifest.sources)assert.equal(sha(await readFile(s.path)),s.sha256);
 const reusedBytes=await readFile(manifest.reusedResponse.resultFile);assert.equal(sha(reusedBytes),manifest.reusedResponse.resultSha256);const get=n=>JSON.parse(files[n]);
 const c={manifest,manifestSha,files,targets:get('targets.json'),references:get('references.json'),baselineCells:get('historical-baseline-cells.json'),bindings:get('bindings.json'),seedReview:get('review-template.json'),reusedReceipt:JSON.parse(reusedBytes)},results=[];
 for(const q of manifest.requests)try{const r=await json(join(RUN,'result-'+q.id+'.json'));assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,manifestSha);results.push(r);}catch(e){if(e.code!=='ENOENT')throw e;}
 const x=evaluate(c,results,await json(resolve(path))),dir=join(RUN,'offline-report-1');await mkdir(dir);for(const[n,data]of Object.entries({'summary.json':{mechanics:x.mechanics,overall:x.overall,grouped:x.grouped,undisputed:x.undisputed,conclusion:x.conclusion,resources:x.resources},'cells.json':x.rows,'model-votes.json':x.modelVotes,'model-only-indicators.json':x.modelOnlyIndicators,'offline-reference-indicators.json':x.offlineReferenceIndicators,'statistics-comparison.json':x.statistics}))await exclusive(join(dir,n),pretty(data));await exclusive(join(dir,'report.md'),reportMarkdown(x));return{state:'offline-review-complete',directory:dir,conclusion:x.conclusion,newPaidCalls:0};}
const status=c=>({state:'prepared-not-dispatched',manifestSha256:c.manifestSha,newCalls:11,reusedResponses:1,combinedTargets:12,plannedCells:72,paidCalls:0,priorReserved:c.manifest.budgetMicroUSD.priorReserved,newReservation:c.manifest.budgetMicroUSD.requestedReservation,requestedCumulativeCap:c.manifest.budgetMicroUSD.requestedCumulativeCap});
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{const args=process.argv.slice(2);
 if(args.length===1&&args[0]==='--prepare'){const c=await assemble();await mkdir(RUN);for(const[p,b]of Object.entries(c.files))await exclusive(join(RUN,p),b);await save('manifest.json',c.manifest);console.log(JSON.stringify(status(await frozen())));}
 else if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(args[0]==='--report'&&args.length===2)console.log(JSON.stringify(await finalReport(args[1])));
 else if(!args.length){const ns=await readdir(RUN);console.log(JSON.stringify(ns.includes('attempt.json')?{state:'attempt-consumed-no-retry',completion:ns.includes('completion.json')?await json(join(RUN,'completion.json')):null}:status(await frozen())));}
 else throw Error('one-explicit-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,140}$/u.test(e.message)?e.message:'offline-verification-failed');process.exitCode=1;}}
