// Owner-run fictional QA. Prepare/status/report never read a key or dispatch inference.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {frozen as parentFrozen,verifyResults as parentResults,RUN as PARENT,assess,reserve,RATES} from './probe-ca-comparison.mjs';
import {baseInput,LLAMA,QWEN} from './ca-comparison-contract.mjs';
import {SCHEMA,validateAnalysis} from './probe-minimal-analysis.mjs';
import {splitSixV2,VERSION as PARSER,presentAllV2,presentationMarkdownV2} from './full-eight-parser-v2.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {LIMITS} from './probe-terminal-ceiling.mjs';
import {sha,LOCK} from './prepare-paired-details.mjs';
import {RULE,sections,reviewBlank,evaluate,markdown} from './qwen-contribution-report.mjs';

const ROOT=resolve('output/private-evaluation'),SELF=fileURLToPath(import.meta.url),HERE=dirname(SELF);
export const RUN=join(ROOT,'2026-11-13-postanalysis-qwen-contribution-base-1');
export const PARENT_SHA='d2f82a182c610d001a422b75fa2a40e8962d048f7038abb37051390de266eabd',PRIOR_CAP=2389259;
const ENDPOINT='https://api.deepinfra.com/v1/openai/chat/completions',CALLS=42,TOTAL=CALLS*LIMITS.total+20000,MAX_BYTES=1048576;
const BASE_REVIEW_SHA='4d0ff30988ef738f02a13c5912b9dd7c1ce9e1754ceef0c7181e3015e579bfef';
export const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n'),info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
const json=async p=>JSON.parse(await readFile(p,'utf8'));
async function exclusive(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const save=(n,x)=>exclusive(join(RUN,n),pretty(x));
export function qwenBody(base){
 assert.equal(base.model,LLAMA);assert.deepEqual(Object.keys(base).sort(),['model','messages','temperature','top_p','max_tokens','n','stream','response_format'].sort());
 assert.equal(base.temperature,0);assert.equal(base.top_p,1);assert.equal(base.max_tokens,2304);assert.equal(base.n,1);assert.equal(base.stream,false);assert.deepEqual(base.response_format.json_schema.schema,SCHEMA);
 const b={...structuredClone(base),model:QWEN};assert.deepEqual({...b,model:LLAMA},base,'only-model-may-change');return b;
}
export function assessReply(outcome,q,key){
 const r=assess(outcome,{...q,model:QWEN},key);r.jsonValidation=r.reply===null?{status:'not-measured',analysis:null,errors:[]}:validateAnalysis(r.reply);r.analysis=r.jsonValidation.analysis;
 if(r.analysis?.includes(key)){r.rawEnvelope=null;r.reply=null;r.analysis=null;r.completeReply=false;r.transport.error='credential-echo-withheld';r.jsonValidation={status:'not-measured',analysis:null,errors:[]};}
 if(r.transport.error==='credential-echo-withheld'&&outcome.raw!==null){
  // Read numeric metering only. Never persist the rejected envelope or any text
  // from it, and do not lose a known charge merely because content is withheld.
  let u;try{u=JSON.parse(outcome.raw).usage;}catch{}
  if(Number.isFinite(u?.estimated_cost)&&u.estimated_cost>=0)r.providerEstimatedCostUSD=u.estimated_cost;
  if([u?.prompt_tokens,u?.completion_tokens].every(v=>Number.isSafeInteger(v)&&v>=0)){
   r.usage={input:u.prompt_tokens,output:u.completion_tokens};r.conservativeCostMicroUSD=Math.ceil(Math.max(u.prompt_tokens*RATES[QWEN].input+u.completion_tokens*RATES[QWEN].output,(r.providerEstimatedCostUSD??0)*1e6));
   r.outsideReservation=u.prompt_tokens>q.inputGuard||u.completion_tokens>q.outputMaximum||r.conservativeCostMicroUSD>q.reservationMicroUSD;
  }
 }
 r.usableAnalysis=r.completeReply&&r.jsonValidation.status==='valid';r.semanticReview=r.usableAnalysis?'pending-offline-AI':'not-measured-no-usable-analysis';return r;
}
export function verifyReceipt(c,q,r){
 assert.equal(r.request,q.id);assert.equal(r.conversationId,q.conversationId);assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,c.manifestSha);assert.equal(r.target,q.target);assert.equal(r.participant,q.author);
 if(r.transport.error==='credential-echo-withheld'){
  // Withheld bytes cannot be replayed. Preserve known metering from the receipt,
  // but never pretend its missing raw provider envelope has been revalidated.
  assert.equal(r.rawEnvelope,null);assert.equal(r.reply,null);assert.equal(r.analysis,null);assert.equal(r.completeReply,false);assert.equal(r.usableAnalysis,false);assert.equal(r.jsonValidation.status,'not-measured');
  assert(r.providerEstimatedCostUSD===null||Number.isFinite(r.providerEstimatedCostUSD));
 }else{
  const reproduced=assessReply({...r.transport,raw:r.rawEnvelope},q,'offline-integrity-only-never-sent');
  for(const k of ['transport','reply','analysis','usage','providerEstimatedCostUSD','conservativeCostMicroUSD','outsideReservation','completeReply','jsonValidation','usableAnalysis'])assert.deepEqual(r[k],reproduced[k]);
 }
 assert.deepEqual(r.parsed,splitSixV2(r.usableAnalysis?r.analysis:null,c.targets.find(t=>t.key===q.target).prefix));
}
export async function ledger(held=null){
 try{const l=await json(LOCK);assert(held&&held===l.token,'another-qa-run-active');}catch(e){if(e.code!=='ENOENT')throw e;}
 const caps=[];for(const d of (await readdir(ROOT,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name)))if(d.isDirectory()&&join(ROOT,d.name)!==RUN){
  const p=join(ROOT,d.name,'attempt.json');try{const b=await readFile(p),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))caps.push({...info(p,b),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}}
 assert.equal(Math.max(...caps.map(x=>x.capMicroUSD)),PRIOR_CAP,'shared-budget-needs-reconciliation');return caps;
}
async function closure(p,load,seen=new Set()){
 p=resolve(p);if(seen.has(p))return;seen.add(p);const b=await load(p);
 for(const m of b.toString().matchAll(/(?:from\s*|import\s*|require\(\s*)['"](\.[^'"]+)['"]/gu))if(/\.(mjs|js|json)$/u.test(m[1]))await closure(resolve(dirname(p),m[1]),load,seen);
}
export async function assemble(){
 const prior=await ledger(),p=await parentFrozen();assert.equal(p.manifestSha,PARENT_SHA);const old=await parentResults(p);assert.equal(old.length,32);
 const sources=new Map(p.manifest.sources.map(s=>[s.path,s])),load=async path=>{const b=await readFile(path);sources.set(resolve(path),info(resolve(path),b));return b;};
 for(const a of p.manifest.artifacts)await load(join(PARENT,a.path));await load(join(PARENT,'manifest.json'));await load(join(PARENT,'attempt.json'));
 const rb=await load(join(PARENT,'offline-report-1/comparison.json'));assert.equal(sha(rb),BASE_REVIEW_SHA);const previous=JSON.parse(rb);
 const reviewBytes=await load(join(PARENT,'review-completed-ai.json')),originalReview=JSON.parse(reviewBytes);assert(originalReview.completed);assert.equal(originalReview.manifestSha256,PARENT_SHA);
 await load(join(PARENT,'review-completion-notes-ai.json'));const baselineSections=(await json(join(PARENT,'automatic-sections.json'))).filter(r=>r.arm==='base');await load(join(PARENT,'automatic-sections.json'));
 assert.equal(baselineSections.length,252);assert.equal(baselineSections.filter(r=>r.text!==null).length,249);
 const baselineReview={sections:originalReview.sections.filter(r=>r.id.startsWith('base:')),events:originalReview.events.filter(r=>r.arm==='base'),sequences:originalReview.sequences.filter(r=>r.arm==='base'),sourceSha256:sha(reviewBytes)};
 assert.equal(baselineReview.events.length,147);assert.equal(baselineReview.sections.length,252);
 const files={},requests=[],bindings=[],baseline=[],targets=p.conversations.flatMap(c=>c.targets.map(t=>({...t,prefix:c.messages.slice(0,t.ordinal+1)})));
 let system,format,settings;
 for(const [i,t]of targets.entries()){
  const c=p.conversations.find(c=>c.id===t.conversationId),hist=p.baseline.find(b=>b.target===t.key),oldq=hist?null:p.manifest.requests.find(q=>q.arm==='base'&&q.target===t.key);
  assert(hist||oldq);const directory=hist?hist.source.directory:PARENT,oldId=hist?hist.source.request:oldq.id,expected=hist?hist.source.requestSha256:oldq.body.sha256;
  const bytes=await load(join(directory,'request-'+oldId+'.json'));assert.equal(sha(bytes),expected);const body=JSON.parse(bytes),receiptBytes=await load(join(directory,'result-'+oldId+'.json')),r=JSON.parse(receiptBytes);
  if(hist)assert.equal(sha(receiptBytes),hist.source.receiptSha256);
  assert.equal(r.target,t.key);assert.equal(r.participant,t.author);assert.equal(r.conversationId,c.id);assert.equal(r.request,oldId);
  assert(r.completeReply&&r.finishReason==='stop');assert.equal(r.requestSha256,expected);assert.equal(r.manifestSha256,hist?hist.source.manifestSha256:PARENT_SHA);
  assert.equal(JSON.parse(r.rawEnvelope).model,LLAMA);assert.equal(JSON.parse(r.rawEnvelope).choices[0].message.content,r.reply);
  const verified=validateAnalysis(r.reply);assert.equal(verified.status,'valid');const analysis=verified.analysis;
  if(Object.hasOwn(r,'analysis'))assert.equal(analysis,r.analysis);
  if(r.decoded?.rawAnalysis!==undefined)assert.equal(analysis,r.decoded.rawAnalysis);
  assert.equal(body.messages[1].content,baseInput(c,t,p.files['base-task.txt'].toString('utf8')));assert.equal(sha(body.messages[0].content),p.manifest.identity.systemSha256);
  assert.equal(sha(JSON.stringify(body.response_format)),p.manifest.identity.responseFormatSha256);
  if(system===undefined){system=body.messages[0].content;format=body.response_format;settings=Object.fromEntries(Object.entries(body).filter(([k])=>!['model','messages','response_format'].includes(k)));}
  assert.deepEqual(Object.fromEntries(Object.entries(body).filter(([k])=>!['model','messages','response_format'].includes(k))),settings);
  const b=qwenBody(body),wire=Buffer.from(JSON.stringify(b)),id=String(i+1).padStart(2,'0'),path='request-'+id+'.json',guard=wire.length+4096;
  assert.deepEqual(Buffer.from(JSON.stringify({...b,model:LLAMA})),bytes,'original-body-bytes-not-exact');assert(guard+2304<=RATES[QWEN].context);
  files[path]=wire;
  requests.push({id,arm:'qwen',model:QWEN,target:t.key,turnId:t.id,ordinal:t.ordinal,conversationId:c.id,cohort:c.cohort,author:t.author,inputLanguage:c.language,outputLanguage:'ro',A:t.A,B:t.B,visibleMessages:t.eligible_ids,
   body:info(path,wire),inputGuard:guard,outputMaximum:2304,reservationMicroUSD:reserve(QWEN,guard,2304)});
  bindings.push({target:t.key,qwenRequest:id,baseDirectory:directory,baseRequest:oldId,baseRequestSha256:sha(bytes),baseReceiptSha256:sha(receiptBytes),baseManifestSha256:r.manifestSha256,
   onlyChangedPayloadField:'model',messagesIdentical:true,responseFormatIdentical:true,generationIdentical:true,originalBody:info(join(directory,'request-'+oldId+'.json'),bytes)});
  const parsed=splitSixV2(analysis,t.prefix);
  for(const center of SEMANTIC){const row=baselineSections.find(x=>x.target===t.key&&x.center===center),s=parsed.sections[center];assert(row);assert.equal(row.text,s.status==='available'?s.fragments[0].text:null);
   assert.equal(row.participant,t.author);assert.equal(row.conversationId,c.id);assert.equal(row.language,c.language);assert.equal(row.id,'base:'+c.id+':'+t.author+':'+center+':'+t.key);assert.equal(row.sourceTextSha256,row.text===null?null:sha(row.text));}
  baseline.push({request:id,target:t.key,participant:t.author,conversationId:c.id,analysis,reply:r.reply,rawEnvelope:r.rawEnvelope,parsed,usableAnalysis:true,completeReply:true,
   transport:r.transport,usage:r.usage,providerEstimatedCostUSD:r.providerEstimatedCostUSD,provenance:bindings.at(-1),newCharge:false});
 }
 assert.equal(requests.length,CALLS);assert.equal(new Set(requests.map(q=>q.target)).size,42);
 const put=(n,v)=>files[n]=pretty(v);
 for(const n of ['conversations.json','references.json','events.json','sequences.json','structural.json','disputes.json','class-coverage.json','reference-inventory.json'])files[n]=p.files[n];
 put('targets.json',targets);put('baseline-responses.json',baseline);put('baseline-sections.json',baselineSections);put('baseline-review.json',baselineReview);put('baseline-review-context.json',{claims:previous.claims.filter(r=>r.arm==='base'),events:previous.events.filter(r=>r.arm==='base'),summarySource:join(PARENT,'offline-report-1/summary-reviewed.json')});
 files['reference-issue-notes.json']=await load(join(PARENT,'review-completion-notes-ai.json'));put('bindings.json',bindings);put('protocol.json',RULE);files['system.txt']=Buffer.from(system);files['task.txt']=p.files['base-task.txt'];put('response-format.json',format);
 put('request-diff.json',{onlyPayloadChange:{model:{before:LLAMA,after:QWEN}},unchanged:{settings,response_format:format,systemSha256:sha(system),responseFormatSha256:sha(JSON.stringify(format))},rows:bindings,
  note:'No CA/terminal generation parameters are inherited. Omitted model-specific defaults and exact server weight revision remain unmeasured.'});
 put('compatibility.json',{checkedOn:'2026-11-13',model:QWEN,endpoint:ENDPOINT,settings,wireSchema:format,priceUSDPerMillion:{input:.09,output:.55},contextTokens:262144,
  sources:['https://deepinfra.com/Qwen/Qwen3-235B-A22B-Instruct-2507/api','https://docs.deepinfra.com/api-reference/chat-completions/openai-chat-completions','https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507'],
  evidence:'Endpoint documents temperature in[0,2] and top_p1. Qwen recommends0.7/0.8 but that is not a documented rejection of0/1. Therefore only the model changes; no recommended sampling defaults are added. Existing Qwen JSON success used different sampling/output settings, so exact model+current0/1/2304 combination acceptance remains unobserved until this owner-launched run. Rejection stops, never changes parameters.',
  thinking:'Exact Instruct-2507 nonthinking model; no thinking parameter added.',providerDefaults:'Unspecified top_k/min_p/internal sampling, backend revision and determinism not verified.'});
 const c={conversations:p.conversations,references:p.references,events:p.events,sequences:p.sequences,structural:p.structural,targets,baseline,baselineReview,baselineSections};
 put('review-plan-blank.json',reviewBlank({...c,manifest:{requests}},sections({...c,manifest:{requests}},[])));
 for(const n of ['probe-qwen-contribution-base.mjs','qwen-contribution-report.mjs','test-qwen-contribution-base.mjs'])await closure(join(HERE,n),load);
 const reservation=requests.reduce((n,q)=>n+q.reservationMicroUSD,0);
 files['preparation.md']=Buffer.from(['# Qwen în configurația exactă a bazei pe contribuții','',
  'Offline,0 apeluri.42 cereri NOI Qwen;42 răspunsuri Llama reutilizate exact,18 din cele două surse istorice și24 din comparația CA. Nicio relansare Llama. Toate cele patru conversații sunt acum material inspectat de dezvoltare.','',
  ...p.conversations.map(c=>'- '+c.id+' / '+c.language+' / cohortă anterioară '+c.cohort+' / '+c.targets.length+' contribuții.'),'',
  '## Modificarea unică','',
  'model: '+LLAMA+' → '+QWEN+'. În rest corpurile JSON sunt identice cu cele executate ale bazei, verificabile prin înlocuirea inversă a modelului și SHA256.','',
  'temperature0;top_p1;max_tokens2304;n1;streamfalse;schema analysis:string obligatoriu și fără proprietăți suplimentare. Fără CA, bloc terminal, few-shot, top_k/min_p/seed/thinking adăugate. Instrucțiunea poate menționa «fără coduri de verdict» pentru proză; aceasta nu este un bloc terminal.','',
  'Setările0/1 sunt documentate de endpoint; recomandările Qwen0.7/0.8 nu sunt incompatibilități. Nu substituim recomandările și nu creștem limita la16384. Compatibilitatea exactă se măsoară prin această rulare, nu prin testele offline. Refuzul endpointului oprește lotul.','',
  '## Referințe / comparație','',RULE.scope,'',RULE.references,'',RULE.matching,'',RULE.denominators,'',RULE.advance,'',RULE.reporting,'',
  'Schema/promptul exacte sunt în system.txt,task.txt,response-format.json. bindings.json și request-diff.json leagă toate cele42 perechi. Fișa conține baseline review păstrat și câmpuri Qwen goale, fără a introduce vreun răspuns în payload. Review/metrici se încheie offline cu --report, fără nouă pregătire sau inferență.','',
  '## Buget și transport','',
  'Preț standard verificat:0,09USD/milion input;0,55USD/milion output. Rezervă per cerere:ceil(1,25×(guard_input×0,09+2304×0,55)) microUSD. Guard input=bytes JSON exact+4096, estimare conservatoare, NU tokenizare măsurată. Toate prefixele integrale+2304 încap în262144. Nu se scurtează nimic.','',
  'Plafon anterior conservator '+(PRIOR_CAP/1e6).toFixed(6)+'USD; supliment necesar '+(reservation/1e6).toFixed(6)+'USD; plafon cumulat solicitat '+((PRIOR_CAP+reservation)/1e6).toFixed(6)+'USD. Toate rezervele vechi/necunoscute sunt păstrate; costul real mic al lotului anterior nu eliberează automat credit QA.','',
  'Transport neschimbat:pregătire10s,headere360s,body30s,salvare10s,total410s/cerere;lot maxim'+TOTAL+'ms (plafon de siguranță, nu latență estimată). Nonstream: așteptarea furnizorului și generarea nu sunt separate intern.','',RULE.execution,'',
  '|Nr|Țintă|Limbă/autor|Bytes|Guard input|Rezervă microUSD|SHA256|','|---|---|---|---:|---:|---:|---|',...requests.map(q=>`|${q.id}|${q.target}|${q.inputLanguage}/${q.author}|${q.body.bytes}|${q.inputGuard}|${q.reservationMicroUSD}|${q.body.sha256}|`),'',RULE.structural,''].join('\n'));
 const manifest={version:'qwen-exact-base-contributions-1',state:'prepared-owner-approval-required',qaOnly:true,model:QWEN,endpoint:ENDPOINT,method:'POST',settings,response_format:format,
  identity:{parentManifestSha256:PARENT_SHA,systemSha256:sha(system),responseFormatSha256:sha(JSON.stringify(format)),onlyChangedPayloadField:'model'},requestedCalls:CALLS,reusedLlamaReplies:42,paidCalls:0,retries:0,fallback:false,serial:true,redirects:false,
  scope:{conversations:4,participants:8,targets:42,RO:24,EN:18,semanticCells:252,events:147,important:36,baseSectionsAvailable:249,baseEventAvailability:146,knownNewAreHistoricalTags:true},
  limitsMs:{perRequest:LIMITS,total:TOTAL},responseBytesMaximum:MAX_BYTES,requests,sources:[...sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),artifacts:Object.entries(files).map(([p,b])=>info(p,b)),
  budgetMicroUSD:{priorReserved:PRIOR_CAP,requestedReservation:reservation,requestedCumulativeCap:PRIOR_CAP+reservation,retainAllReservations:true,previousAttemptCaps:prior},deploy:false,appIntegration:false,productScoresEnabled:false};
 return {...c,manifest,files};
}

export async function frozen({beforeRun=false,held=null}={}){
 const mb=await readFile(join(RUN,'manifest.json')),m=JSON.parse(mb),files={};assert.equal(m.version,'qwen-exact-base-contributions-1');assert.equal(m.requestedCalls,42);assert.equal(m.model,QWEN);assert.equal(m.endpoint,ENDPOINT);
 for(const f of m.sources){const b=await readFile(f.path);assert.equal(sha(b),f.sha256,'source-changed');assert.equal(b.length,f.bytes);}
 for(const f of m.artifacts){const b=await readFile(join(RUN,f.path));assert.equal(sha(b),f.sha256,'artifact-changed');assert.equal(b.length,f.bytes);files[f.path]=b;}
 if(beforeRun){assert.deepEqual((await readdir(RUN)).sort(),['manifest.json',...m.artifacts.map(a=>a.path)].sort(),'attempt-consumed-or-files-changed');assert.deepEqual(await ledger(held),m.budgetMicroUSD.previousAttemptCaps,'budget-ledger-changed');}
 const get=n=>JSON.parse(files[n]),c={manifest:m,manifestSha:sha(mb),files,conversations:get('conversations.json'),references:get('references.json'),events:get('events.json'),sequences:get('sequences.json'),structural:get('structural.json'),targets:get('targets.json'),baseline:get('baseline-responses.json'),baselineSections:get('baseline-sections.json'),baselineReview:get('baseline-review.json')};
 assert.equal(c.baseline.length,42);assert.equal(m.budgetMicroUSD.requestedReservation,m.requests.reduce((n,q)=>n+q.reservationMicroUSD,0));assert.equal(PRIOR_CAP+m.budgetMicroUSD.requestedReservation,m.budgetMicroUSD.requestedCumulativeCap);
 for(const q of m.requests){const b=files[q.body.path],body=JSON.parse(b),bind=get('bindings.json').find(x=>x.qwenRequest===q.id),old=JSON.parse(await readFile(bind.originalBody.path));
  assert.equal(sha(b),q.body.sha256);assert.equal(q.inputGuard,b.length+4096);assert.deepEqual(body,qwenBody(old));assert.equal(q.reservationMicroUSD,reserve(QWEN,q.inputGuard,2304));}
 return c;
}
export function approve(args,c){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+c.manifestSha,'--approved-cap-micro-usd='+c.manifest.budgetMicroUSD.requestedCumulativeCap],'exact-hash-and-cap-required');}
export async function execute(c,key,{send,saveAttempt,saveResult,deadline=Infinity}){
 const results=[];let stopped=null;
 for(const q of c.manifest.requests){if(performance.now()+LIMITS.total>deadline){stopped='insufficient-time-before-next-request';break;}
  const bytes=c.files[q.body.path];assert.equal(sha(bytes),q.body.sha256,'request-hash-before-dispatch');await saveAttempt(q);const until=performance.now()+LIMITS.total;
  const out=await send(bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,networkUntil:until-LIMITS.save,maxBytes:MAX_BYTES}),t=c.targets.find(t=>t.key===q.target);
  const r={...assessReply(out,q,key),request:q.id,participant:q.author,target:q.target,conversationId:q.conversationId,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,noRetry:true};
  r.parsed=splitSixV2(r.usableAnalysis?r.analysis:null,t.prefix);await saveResult(r,until);results.push(r);
  if(r.transport.error||!r.completeReply||!r.usage||r.outsideReservation){stopped=r.transport.error??(!r.usage?'usage-unknown-reserve-retained':r.outsideReservation?'budget-guard-exceeded':'incomplete-or-empty-output');break;}
 }return {results,stopped};
}
async function derived(c,rs,{dir=RUN,review=null}={}){
 const rows=sections(c,rs),put=(n,x)=>exclusive(join(dir,n),pretty(x)),qview=presentAllV2(c.conversations,c.targets,c.manifest.requests,rs,c.structural,{finished:true,sourceDirectory:RUN});
 await put('automatic-sections.json',rows);await put('qwen-participant-comparison.json',qview);await exclusive(join(dir,'qwen-participant-preview.md'),presentationMarkdownV2(qview));
 if(!review)await put('review-with-sources-blank.json',reviewBlank(c,rows));
 else{const x=evaluate({...c,results:rs},rows,review);await put('comparison.json',x);await put('review-copy.json',review);await exclusive(join(dir,'report.md'),markdown(x));
  const resources=c.conversations.map(cv=>({conversationId:cv.id,priorCohort:cv.cohort,language:cv.language,base:{requests:cv.targets.length,elapsedMsSum:c.baseline.filter(r=>r.conversationId===cv.id).reduce((n,r)=>n+(r.transport.timing?.elapsedMs??0),0),providerEstimatedUSD:c.baseline.filter(r=>r.conversationId===cv.id).reduce((n,r)=>n+(r.providerEstimatedCostUSD??0),0),historical:true},
   qwen:{plannedRequests:cv.targets.length,received:rs.filter(r=>r.conversationId===cv.id).length,elapsedMsSumKnown:rs.filter(r=>r.conversationId===cv.id).reduce((n,r)=>n+(r.transport.timing?.elapsedMs??0),0),providerEstimatedKnownUSD:rs.filter(r=>r.conversationId===cv.id).reduce((n,r)=>n+(r.providerEstimatedCostUSD??0),0),unknownCostRequests:rs.filter(r=>r.conversationId===cv.id&&r.providerEstimatedCostUSD===null).map(r=>r.request)},actualInvoiceUSD:null}));
  await put('resources.json',resources);return x;
 }return rows;
}
async function paid(args,key){
 assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/u.test(key),'setup-key-missing-or-invalid');const start=performance.now(),end=start+TOTAL,token=randomUUID();let owns=false,phase;
 const timer=(ms,reason)=>setTimeout(()=>{console.error(reason);process.exit(1);},Math.max(1,ms)),watchdog=timer(TOTAL,'batch-deadline-reserve-retained-no-retry');
 try{phase=timer(LIMITS.prepare,'preparation-timeout-no-dispatch');await exclusive(LOCK,pretty({token,pid:process.pid,run:RUN}));owns=true;console.log('Verific42 perechi, hashurile și plafonul; niciun apel trimis încă.');
  const c=await frozen({beforeRun:true,held:token});approve(args,c);assert(performance.now()-start<LIMITS.prepare);const b=c.manifest.budgetMicroUSD;
  await save('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,callsMaximum:42,priorReservedMicroUSD:PRIOR_CAP,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,retries:0,fallback:false});clearTimeout(phase);phase=null;
  const run=await execute(c,key,{send:receive,deadline:end-10000,saveAttempt:async q=>{await save('attempt-'+q.id+'.json',{request:q.id,target:q.target,at:new Date().toISOString(),requestSha256:q.body.sha256,manifestSha256:c.manifestSha,noRetry:true});console.log(q.id+'/42 — '+q.target+'; o singură cerere Qwen, nu relansa.');},saveResult:async(r,until)=>{
   phase=timer(Math.min(LIMITS.save,until-performance.now()),'result-save-timeout');await save('result-'+r.request+'.json',r);if(r.reply!==null)await exclusive(join(RUN,'reply-'+r.request+'.txt'),r.reply);if(r.analysis!==null)await exclusive(join(RUN,'analysis-'+r.request+'.txt'),r.analysis);clearTimeout(phase);phase=null;
   console.log(JSON.stringify({request:r.request,complete:r.completeReply,json:r.jsonValidation.status,sections:SEMANTIC.filter(c=>r.parsed.sections[c].status==='available').length,costEstimateUSD:r.providerEstimatedCostUSD,error:r.transport.error}));}});
  phase=timer(10000,'completion-save-timeout');const rows=await derived(c,run.results),done={planned:42,received:run.results.length,complete:run.results.filter(r=>r.completeReply).length,jsonValid:run.results.filter(r=>r.usableAnalysis).length,automaticSections:rows.filter(r=>r.arm==='qwen'&&r.text!==null).length,plannedSections:252,stopped:run.stopped,elapsedMs:performance.now()-start,
   providerEstimatedKnownUSD:run.results.reduce((n,r)=>n+(r.providerEstimatedCostUSD??0),0),unknownCosts:run.results.filter(r=>r.providerEstimatedCostUSD===null).map(r=>r.request),actualInvoiceUSD:null,semanticReview:'pending-offline-AI; no success inferred',noNextRun:true};await save('completion.json',done);return done;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}
async function report(path){const c=await frozen(),rs=[];
 for(const q of c.manifest.requests){let r;try{r=await json(join(RUN,'result-'+q.id+'.json'));}catch(e){if(e.code==='ENOENT')continue;throw e;}
  verifyReceipt(c,q,r);if(r.reply!==null)assert.equal(await readFile(join(RUN,'reply-'+q.id+'.txt'),'utf8'),r.reply);if(r.analysis!==null)assert.equal(await readFile(join(RUN,'analysis-'+q.id+'.txt'),'utf8'),r.analysis);rs.push(r);
 }const review=await json(resolve(path)),dir=join(RUN,'offline-report-1');evaluate({...c,results:rs},sections(c,rs),review);await mkdir(dir);const x=await derived(c,rs,{dir,review});return {report:dir,decision:x.decision,paidCalls:0};}
if(process.argv[1]&&resolve(process.argv[1])===SELF)try{const args=process.argv.slice(2);
 if(args.length===1&&args[0]==='--prepare'){const c=await assemble();await mkdir(RUN);for(const[n,b]of Object.entries(c.files))await exclusive(join(RUN,n),b);await save('manifest.json',c.manifest);console.log(JSON.stringify({state:'prepared-not-dispatched',manifestSha256:sha(pretty(c.manifest)),calls:42,reserve:c.manifest.budgetMicroUSD.requestedReservation,cap:c.manifest.budgetMicroUSD.requestedCumulativeCap}));}
 else if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(args[0]==='--report'&&args.length===2)console.log(JSON.stringify(await report(args[1])));
 else if(!args.length){const c=await frozen();console.log(JSON.stringify({state:'offline-status',manifestSha256:c.manifestSha,calls:42,reserve:c.manifest.budgetMicroUSD.requestedReservation,cap:c.manifest.budgetMicroUSD.requestedCumulativeCap,paidCallsByStatus:0}));}
 else throw Error('one-explicit-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,160}$/u.test(e.message)?e.message:'local-verification-failed');process.exitCode=1;}
