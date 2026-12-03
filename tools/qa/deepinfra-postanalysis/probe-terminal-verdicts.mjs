// One owner-launched, fixed terminal-serialization candidate. Prepare/status/test are offline.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {LOCK,LIMITS,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {loadInputs} from './simulate-participant-indicator-uncertainty.mjs';
import {executeSerial} from './probe-fresh-paired-eight.mjs';
import {ORDER,RULE} from './terminal-verdict-protocol.mjs';
import {candidateBody,INSTRUCTION,VERSION,decodeTerminalReceipt,BEGIN,END} from './terminal-verdict-contract.mjs';
import {reviewTemplate,evaluate,reportMarkdown} from './terminal-verdict-report.mjs';

const ROOT=resolve('output/private-evaluation'),SELF=fileURLToPath(import.meta.url);
export const RUN=join(ROOT,'2026-11-11-postanalysis-terminal-verdicts-1');
const CURRENT_CAP=2010130,CALLS=12,TOTAL=CALLS*LIMITS.total+20000;
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n'),json=async p=>JSON.parse(await readFile(p,'utf8'));
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
async function ledger(held){
 try{const x=await json(LOCK);assert(held&&x.token===held,'another-qa-run-is-active');}catch(e){if(e.code!=='ENOENT')throw e;}
 const caps=[];for(const d of (await readdir(ROOT,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name)))if(d.isDirectory()&&join(ROOT,d.name)!==RUN){
  const p=join(ROOT,d.name,'attempt.json');try{const b=await readFile(p),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))caps.push({...info(p,b),capMicroUSD:a.capMicroUSD,manifestSha256:a.manifestSha256??null});}catch(e){if(e.code!=='ENOENT')throw e;}}
 assert.equal(Math.max(...caps.map(a=>a.capMicroUSD)),CURRENT_CAP,'current-ledger-needs-reconciliation');
 const latest=caps.find(a=>a.capMicroUSD===CURRENT_CAP),mb=await readFile(join(resolve(latest.path,'..'),'manifest.json'));
 assert.equal(sha(mb),latest.manifestSha256,'latest-approved-manifest-mismatch');assert.equal(JSON.parse(mb).budgetMicroUSD.requestedCumulativeCap,CURRENT_CAP);
 return{caps,latestApproved:latest,currentApprovedCap:CURRENT_CAP,conservativeReserved:CURRENT_CAP,unallocatedWithinApprovedCap:0,
  providerCreditBalance:'not-read-not-authorization',unknownOldCosts:'retained-in-prior-conservative-reservations'};
}
export async function assemble(held=null){
 const budgetState=await ledger(held),s=await loadInputs(),sources=new Map(s.v2InputInventory.map(x=>[x.path,x])),files={};
 for(const a of budgetState.caps)sources.set(a.path,a);
 const load=async path=>{const b=await readFile(path);sources.set(path,info(path,b));return b;};
 const requests=[],targets=[],bindings=[],references=[],baselineCells=[],historicalReplies=[],selection=[];let template;
 for(const [i,key]of ORDER.entries()){
  const existing=s.cells.filter(r=>r.id.startsWith(key+':'));assert.equal(existing.length,6);assert(existing.every(r=>r.measured),'historical-base-target-incomplete');
  const r0=existing[0],dir=r0.provenance.sourceDirectory,m=JSON.parse(await load(join(dir,'manifest.json'))),oldq=m.requests.find(q=>q.id===r0.provenance.request);assert(!oldq.arm||oldq.arm==='base');
  const oldBytes=await load(join(dir,oldq.body.path));assert.equal(sha(oldBytes),oldq.body.sha256);const old=JSON.parse(oldBytes);assert.deepEqual(Buffer.from(JSON.stringify(old)),oldBytes);
  const oldResult=JSON.parse(await load(join(dir,'result-'+oldq.id+'.json')));assert(oldResult.completeReply&&oldResult.usableAnalysis);assert.equal(oldResult.requestSha256,oldq.body.sha256);
  assert.deepEqual(m.limitsMs.perRequest,LIMITS);assert.equal(old.max_tokens,2304);
  const t=JSON.parse(await load(join(dir,'targets.json'))).find(t=>t.key===key);assert(t);assert.equal(t.author,r0.participant);assert.equal(t.prefix.length,t.ordinal+1);targets.push(t);
  const body=candidateBody(old),back=structuredClone(body);back.messages[0].content=back.messages[0].content.slice(0,-INSTRUCTION.length);assert.deepEqual(back,old,'change-is-not-system-append-only');
  if(!template)template=old;assert.equal(old.messages[0].content,template.messages[0].content);
  const id=String(i+1).padStart(2,'0'),path='request-'+id+'.json',b=Buffer.from(JSON.stringify(body)),inputGuard=b.length+4096;assert(inputGuard+body.max_tokens<=98304,'request-does-not-fit-no-truncation');files[path]=b;
  const maxBlock=BEGIN+'\n'+['clarity','continuity','listening','expression','repair','reflection'].map(k=>k+'=inconclusive').join('\n')+'\n'+END;
  const blockByteGuard=Buffer.byteLength(JSON.stringify(maxBlock))+128;assert(oldResult.usage?.output+blockByteGuard<=body.max_tokens,'existing-output-cap-insufficient-no-automatic-change');
  const q={id,arm:'terminal-candidate',target:key,turnId:t.id,conversationId:t.conversationId,author:t.author,inputLanguage:t.language,ordinal:t.ordinal,A:t.A,B:t.B,visibleMessages:t.eligible_ids,
   body:info(path,b),inputGuard,outputMaximum:old.max_tokens,reservationMicroUSD:Math.ceil((inputGuard*10+old.max_tokens*32)*125/10000),
   historical:{sourceDirectory:dir,request:oldq.id,bodySha256:oldq.body.sha256,outputTokens:oldResult.usage.output},
   outputPlanning:{unchangedMaximum:old.max_tokens,extraTerminalByteBasedTokenGuard:blockByteGuard,oldActualOutputPlusGuard:oldResult.usage.output+blockByteGuard,tokenizerMeasurement:false,completionGuarantee:false}};
  requests.push(q);bindings.push({key,request:id,requestSha256:q.body.sha256,conversationId:t.conversationId,turnId:t.id,author:t.author,language:t.language});
  const refs=JSON.parse(await load(join(dir,'references.json'))).filter(r=>r.targetKey===key);assert.equal(refs.length,6);references.push(...refs);
  const originalReview=JSON.parse(await load(r0.provenance.reviewPath));
  const hs=Array.isArray(originalReview)?originalReview.filter(r=>r.target===key).map(r=>r.base):originalReview.rows.filter(r=>r.target===key);assert.equal(hs.length,6);baselineCells.push(...hs);
  historicalReplies.push({key,sourceDirectory:dir,request:oldq.id,requestSha256:oldq.body.sha256,analysis:oldResult.analysis,analysisSha256:sha(Buffer.from(oldResult.analysis)),reply:oldResult.reply,
   transport:oldResult.transport,usage:oldResult.usage,providerEstimatedCostUSD:oldResult.providerEstimatedCostUSD});
  selection.push({key,language:t.language,author:t.author,sourceDirectory:dir,sourceConversationContributions:JSON.parse(await load(join(dir,'conversations.json'))).find(c=>c.id===t.conversationId).targets.length,
   originalRequest:oldq.id,eligibleMessageIds:t.eligible_ids,historyMessages:t.prefix.length-t.A.length-t.B.length,selectionStatus:'inspected-development-not-new-generalization'});
 }
 assert.equal(targets.filter(t=>t.language==='ro').length,6);assert.equal(targets.filter(t=>t.language==='en').length,6);assert.equal(references.length,72);
 for(const q of requests)assert.equal(q.arm,'terminal-candidate');
 const inventory=['ro','en'].flatMap(language=>['clarity','continuity','listening','expression','repair','reflection'].map(center=>{const rs=references.filter(r=>r.language===language&&r.center===center);return{language,center,planned:rs.length,
  labels:Object.fromEntries(['support','counter','abstain'].map(l=>[l,rs.filter(r=>r.label===l).length])),disputed:rs.filter(r=>r.referenceBoundary).length,uncovered:['support','counter','abstain'].filter(l=>!(center==='expression'&&l==='counter')&&!rs.some(r=>r.label===l))};}));
 files['targets.json']=pretty(targets);files['bindings.json']=pretty(bindings);files['references.json']=pretty(references);files['baseline-cells.json']=pretty(baselineCells);files['historical-replies.json']=pretty(historicalReplies);
 files['selection.json']=pretty(selection);files['class-inventory.json']=pretty(inventory);files['protocol.json']=pretty(RULE);files['review-blank.json']=pretty(reviewTemplate(targets,references));
 files['terminal-instruction.txt']=Buffer.from(INSTRUCTION);files['base-system.txt']=Buffer.from(template.messages[0].content);files['candidate-system.txt']=Buffer.from(template.messages[0].content+INSTRUCTION);
 files['prompt-diff.json']=pretty({operation:'append-only',jsonPointer:'/messages/0/content',addition:INSTRUCTION,
  reason:'The old no-verdict-code rule is kept verbatim; an explicit same-system scoped exception permits ONLY the terminal block. No lower-priority override or contradiction is left implicit.',
  unchanged:['all-original-system-text','entire-user-message','model','endpoint','schema-analysis-string','temperature','top_p','n','stream','max_tokens=2304','transport-limits','eligible-prefix','fixed-references'],
  baseSystemSha256:sha(Buffer.from(template.messages[0].content)),candidateSystemSha256:sha(Buffer.from(template.messages[0].content+INSTRUCTION))});
 for(const n of ['terminal-verdict-contract.mjs','terminal-verdict-protocol.mjs','terminal-verdict-report.mjs','probe-terminal-verdicts.mjs','test-terminal-verdicts.mjs','participant-indicator-uncertainty-qa.mjs','participant-indicator-qa.mjs','probe-fresh-paired-eight.mjs',
  'probe-transport-continuation.mjs','probe-minimal-analysis.mjs','probe-free-explanation.mjs','prepare-paired-details.mjs','full-eight-parser-v2.mjs'])await load(fileURLToPath(new URL('./'+n,import.meta.url)));
 const reserve=requests.reduce((s,q)=>s+q.reservationMicroUSD,0),scope={targets:12,languages:{ro:6,en:6},plannedSemanticCells:72,selectedConversations:new Set(targets.map(t=>t.conversationId)).size,
  selectedParticipants:new Set(targets.map(t=>t.conversationId+':'+t.author)).size,originalBaseReexecutions:0,partialConversationSubset:true,notWholeConversationOrGeneralParticipant:true,
  historicalInconclusiveCells:baselineCells.filter(r=>r.interpretedLabel===null).map(r=>r.id),disputedCells:references.filter(r=>r.referenceBoundary).map(r=>r.id)};
 const manifest={version:'terminal-verdict-candidate-1',state:'prepared-not-approved-not-dispatched',qaOnly:true,developmentOnly:true,realConversations:false,deploy:false,productScoresEnabled:false,
  model:template.model,endpoint:'https://api.deepinfra.com/v1/openai/chat/completions',method:'POST',schema:template.response_format,
  generation:{temperature:template.temperature,top_p:template.top_p,n:template.n,stream:template.stream,max_tokens:template.max_tokens},
  scope,requestedCalls:CALLS,paidCalls:0,serial:true,retries:0,fallback:false,redirects:false,limitsMs:{perRequest:LIMITS,total:TOTAL},responseBytesMaximum:1048576,requests,
  evaluationPrepared:{protocol:'protocol.json',blankReview:'review-blank.json',automatic:'After dispatch: automatic-summary.json, automatic-cell-comparison.json, model-votes.json, model-only-indicators.json, offline-reference-indicators.json, statistics-comparison.json, label-agreement.json, resources.json, report-automatic.md',
   finalization:'Same executable --report <completed-review.json>; no paid mode, no new manifest. AI review changes a derived review data file only, not these frozen inputs or raw replies.'},
  sources:[...sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),artifacts:Object.entries(files).map(([p,b])=>info(p,b)),
  budgetMicroUSD:{...budgetState,priorReserved:CURRENT_CAP,requestedReservation:reserve,requestedCumulativeCap:CURRENT_CAP+reserve,retainAllOldAndNewReservations:true,
   basis:'Pinned existing QA estimate, NOT current tariff or actual invoice: sum ceil(1.25*(inputGuard*0.10+max_tokens*0.32)) microUSD; inputGuard=exact wire bytes+4096, not tokenizer measurement.'}};
 files['preparation.md']=Buffer.from(['# Candidat terminal — pregătire QA','',
  '12 cereri noi, 72 celule; numai fragmente fictive existente. Nu se relansează baza. Doar instrucțiunea terminală este adăugată în system; mesajul user, schema, rubricile, politica Exprimării, max_tokens=2304 și limitele bazei rămân identice.','',
  'Excepția de serializare este explicită în același system, pentru a nu contrazice implicit regula veche fără coduri de verdict. Inconclusive este starea concluziei, nu o nouă clasă comportamentală.','',
  ...selection.map(x=>'- '+x.key+' / '+x.author+' / '+x.language.toUpperCase()+': prefix '+x.eligibleMessageIds.join(',')+'.'),'',
  'Selecția include regula confundată cu poziție proprie (FRESH-RO-01/t2), refuzul clarificării (t3), confirmările generice RO/EN, încălcarea restricției EN, întrebarea și răspunsul de clarificare, autorepararea și reconsiderarea. Cele două celule istorice neconcludente sunt păstrate; două referințe disputate rămân distincte. Inventarul automat arată lipsa unor clase counter pe centre/limbi: nu pretindem acoperire egală sau validare de produs.','',
  'Parserul citește numai blocul unic terminal. Toate cele șase voturi ale unui bloc invalid sunt indisponibile, nu abstain. Nu se fac reparații sau inferențe din proză. Consecvența semantică necesită relectura QA separată; calculul statistic nu o așteaptă și nu folosește referințe.','',
  RULE.criteria,'',
  ...requests.map(q=>'- '+q.id+' '+q.target+': '+q.body.bytes+' bytes, SHA '+q.body.sha256+', guard input '+q.inputGuard+', max output '+q.outputMaximum+', rezervă '+q.reservationMicroUSD+' microUSD; output istoric '+q.historical.outputTokens+' + guard bloc '+q.outputPlanning.extraTerminalByteBasedTokenGuard+'.'),'',
  'Dimensionarea este conservatoare pe bytes plus outputul istoric măsurat, nu tokenizare reală sau garanție de finalizare. Nu se schimbă plafonul de ieșire pentru a face proba să treacă.','',
  'Registru conservator verificat: '+(CURRENT_CAP/1e6).toFixed(6)+' USD; disponibil nealocat în plafon: 0. Rezervă nouă solicitată: '+(reserve/1e6).toFixed(6)+' USD; plafon nou solicitat: '+((CURRENT_CAP+reserve)/1e6).toFixed(6)+' USD. Soldul contului nu a fost citit și nu este autorizare. Ratele sunt reperul QA deja folosit, nu o factură.','',
  'Transport neschimbat față de bază: prepare 10 s, headere 240 s, body 30 s, salvare 10 s, total 290 s/cerere. Lot serial maximum '+TOTAL/1000+' s, nu estimare de latență. Fără retry/fallback. Erorile complete de bloc/JSON se înregistrează și lotul continuă; problemele de transport/auth/schema endpoint, metering, integritate sau buget opresc lotul.','',
  'După execuție se generează automat numărătorile și indicatorii pe subset, plus acordul claselor cu referința. Relectura AI completează review data separat și finalizează raportul cu comanda --report; codul, manifestul și predicțiile nu se schimbă. Fără integrare, bare, deploy sau următor experiment automat.',''].join('\n'));
 manifest.artifacts=Object.entries(files).map(([p,b])=>info(p,b));return{manifest,files,targets,bindings,references,baselineCells,historicalReplies};
}
async function exclusive(path,b){const f=await open(path,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const save=(name,x)=>exclusive(join(RUN,name),pretty(x));
export function approval(args,m,h){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+h,'--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'new-exact-manifest-and-budget-approval-required');}
export async function frozen(held=null,{consumed=false}={}){
 const names=await readdir(RUN);if(!consumed)assert(!names.includes('attempt.json'),'already-attempted-no-retry');const c=await assemble(held),mb=await readFile(join(RUN,'manifest.json'));assert.deepEqual(mb,pretty(c.manifest),'manifest-changed');
 for(const [p,b]of Object.entries(c.files))assert.deepEqual(await readFile(join(RUN,p)),b,'frozen-artifact-changed');return{...c,manifestSha:sha(mb)};
}
export async function execute(c,key,options){
 const send=options.send;return executeSerial(c,key,{...options,send:async(...args)=>{
  const out=await send(...args);if(!out.error&&out.raw){let x;try{x=JSON.parse(out.raw);}catch{}
   if(x&&![x.usage?.prompt_tokens,x.usage?.completion_tokens].every(n=>Number.isSafeInteger(n)&&n>=0))return{...out,error:'usage-missing-reserve-retained'};}
  return out;
 },saveResult:async(r,until)=>{r.terminal=decodeTerminalReceipt(r);await options.saveResult(r,until);}});
}
async function writeAutomatic(c,results){
 const x=evaluate(c,results);await save('automatic-summary.json',{mechanics:x.mechanics,overall:x.overall,grouped:x.grouped,undisputed:x.undisputed,decision:x.decision,cost:x.cost});
 await save('automatic-cell-comparison.json',x.rows);await save('resources.json',x.resources);await save('label-agreement.json',x.labelAgreement);await save('model-votes.json',x.modelVotes);await save('model-only-indicators.json',x.modelOnlyIndicators);await save('offline-reference-indicators.json',x.offlineReferenceIndicators);await save('statistics-comparison.json',x.statistics);
 await exclusive(join(RUN,'report-automatic.md'),reportMarkdown(x));return x;
}
async function paid(args,key){
 assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-key-missing-or-invalid');
 const start=performance.now(),deadline=start+TOTAL,token=randomUUID();let owns=false,phase;
 const timer=(ms,why)=>setTimeout(()=>{console.error(why);process.exit(1);},Math.max(0,Math.ceil(ms)));
 const watchdog=timer(TOTAL,'batch-deadline-no-retry-reserve-retained');
 try{
  phase=timer(LIMITS.prepare,'preparation-timeout-no-dispatch');await exclusive(LOCK,pretty({token,pid:process.pid,run:RUN}));owns=true;
  console.log('Verific hashurile și plafonul nou; încă nu am trimis cereri.');const c=await frozen(token),m=c.manifest,b=m.budgetMicroUSD;approval(args,m,c.manifestSha);assert(performance.now()-start<LIMITS.prepare,'preparation-timeout-no-dispatch');
  await save('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,callsMaximum:CALLS,retries:0,fallback:false});clearTimeout(phase);phase=null;
  const run=await execute(c,key,{send:receive,deadline:deadline-10000,saveAttempt:async q=>{await save('attempt-'+q.id+'.json',{request:q.id,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,at:new Date().toISOString(),noRetry:true});console.log(q.id+'/12 — '+q.target+'; o singură cerere, nu relansa.');},
   saveResult:async(r,until)=>{phase=timer(Math.min(LIMITS.save,until-performance.now()),'receipt-timeout-no-retry');await save('result-'+r.request+'.json',r);if(r.reply!==null)await exclusive(join(RUN,'reply-'+r.request+'.txt'),r.reply);if(r.analysis!==null)await exclusive(join(RUN,'analysis-'+r.request+'.txt'),r.analysis);clearTimeout(phase);phase=null;}});
  phase=timer(10000,'final-report-timeout-no-retry');const done={planned:CALLS,attempted:run.results.length,complete:run.results.filter(r=>r.completeReply).length,
   stopped:run.stopped,elapsedMs:performance.now()-start,knownProviderEstimateUSD:run.results.reduce((s,r)=>s+(r.providerEstimatedCostUSD??0),0),unknownCost:run.results.filter(r=>r.providerEstimatedCostUSD===null).map(r=>r.request),actualInvoiceUSD:null,noNextRun:true};
  await save('completion.json',done);const x=await writeAutomatic(c,run.results);return{...done,mechanics:x.mechanics,semanticReview:'pending-separate-offline-rereading',productScoresEnabled:false};
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}
async function finalReport(reviewPath){
 // Offline finalization verifies frozen bytes directly, without requiring the old budget to still be current.
 const mb=await readFile(join(RUN,'manifest.json')),manifest=JSON.parse(mb),manifestSha=sha(mb);
 const attempt=await json(join(RUN,'attempt.json'));assert.equal(attempt.manifestSha256,manifestSha);assert.equal(attempt.capMicroUSD,manifest.budgetMicroUSD.requestedCumulativeCap);
 const files={};for(const a of manifest.artifacts){const b=await readFile(join(RUN,a.path));assert.equal(sha(b),a.sha256);files[a.path]=b;}
 for(const a of manifest.sources)assert.equal(sha(await readFile(a.path)),a.sha256,'source-changed-before-offline-finalization');
 const get=n=>JSON.parse(files[n]),c={manifest,manifestSha,files,targets:get('targets.json'),bindings:get('bindings.json'),references:get('references.json'),baselineCells:get('baseline-cells.json'),historicalReplies:get('historical-replies.json')};const results=[];
 for(const q of c.manifest.requests){try{const r=await json(join(RUN,'result-'+q.id+'.json'));assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,c.manifestSha);results.push(r);}catch(e){if(e.code!=='ENOENT')throw e;}}
 const review=await json(resolve(reviewPath)),x=evaluate(c,results,review),dir=join(RUN,'offline-report-1');await mkdir(dir);
 await exclusive(join(dir,'summary.json'),pretty({mechanics:x.mechanics,overall:x.overall,grouped:x.grouped,undisputed:x.undisputed,decision:x.decision,cost:x.cost}));
 await exclusive(join(dir,'cell-review.json'),pretty(x.rows));await exclusive(join(dir,'report.md'),reportMarkdown(x));
 return{state:'offline-report-complete',directory:dir,decision:x.decision,paidCalls:0};
}
const status=c=>({state:'prepared-not-dispatched',manifestSha256:c.manifestSha,requests:CALLS,paidCalls:0,scope:c.manifest.scope,
 priorReserved:c.manifest.budgetMicroUSD.priorReserved,newReservation:c.manifest.budgetMicroUSD.requestedReservation,requestedCumulativeCap:c.manifest.budgetMicroUSD.requestedCumulativeCap});
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{const args=process.argv.slice(2);
 if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(args.length===1&&args[0]==='--prepare'){const c=await assemble();await mkdir(RUN);for(const [p,b]of Object.entries(c.files))await exclusive(join(RUN,p),b);await save('manifest.json',c.manifest);console.log(JSON.stringify(status(await frozen())));}
 else if(args.length===2&&args[0]==='--report')console.log(JSON.stringify(await finalReport(args[1])));
 else if(!args.length){let attempted=false;try{await readFile(join(RUN,'attempt.json'));attempted=true;}catch(e){if(e.code!=='ENOENT')throw e;}
  if(attempted){let completion=null;try{completion=await json(join(RUN,'completion.json'));}catch(e){if(e.code!=='ENOENT')throw e;}console.log(JSON.stringify({state:'attempt-consumed-no-retry',completion}));}
  else console.log(JSON.stringify(status(await frozen())));
 }else throw Error('one-explicit-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,140}$/.test(e.message)?e.message:'local-verification-failed');process.exitCode=1;}}
