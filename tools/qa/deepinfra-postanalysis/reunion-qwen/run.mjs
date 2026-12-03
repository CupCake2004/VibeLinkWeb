// Isolated fictional QA. Only --paid-qa with exact manifest hash AND cap can send.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir,mkdir,open,unlink} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build as reproduceLocal} from '../rebuild-qwen-comparison-parser-v3.mjs';
import {frozen as globalFrozen,verifyResults as globalResults,reserve,RATES} from '../probe-ca-comparison.mjs';
import {assessReply} from '../probe-qwen-contribution-base.mjs';
import {receive} from '../probe-transport-continuation.mjs';
import {LIMITS} from '../probe-terminal-ceiling.mjs';
import {sha,LOCK} from '../prepare-paired-details.mjs';
import {auditLiteralCitations} from '../literal-citations.mjs';
import {VERSION,IDS,QWEN,SETTINGS,SCHEMA,PROTOCOL,system,bodyFor,decode} from './contract.mjs';
import {reviewTemplate,evaluate,presentation,reportMarkdown} from './review.mjs';

const SELF=fileURLToPath(import.meta.url),HERE=dirname(SELF),ROOT=resolve('output/private-evaluation');
export const RUN=join(ROOT,'2026-11-15-qwen-recorded-reunion-1');
export const PRIOR_CAP=2693303,ENDPOINT='https://api.deepinfra.com/v1/openai/chat/completions';
export const TOTAL_MS=4*LIMITS.total+30000,MAX_BYTES=1048576;
export const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)}),json=async p=>JSON.parse(await readFile(p,'utf8'));
async function exclusive(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const save=(n,v)=>exclusive(join(RUN,n),pretty(v));
export async function ledger(held=null){
 try{const l=await json(LOCK);assert(held&&l.token===held,'another-qa-run-active');}catch(e){if(e.code!=='ENOENT')throw e;}
 const caps=[];for(const d of (await readdir(ROOT,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name)))if(d.isDirectory()&&join(ROOT,d.name)!==RUN){
  const path=join(ROOT,d.name,'attempt.json');try{const b=await readFile(path),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))caps.push({...info(path,b),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}}
 assert.equal(Math.max(...caps.map(c=>c.capMicroUSD)),PRIOR_CAP,'shared-budget-needs-reconciliation');return caps;
}
async function codeClosure(path,load,seen=new Set()){
 path=resolve(path);if(seen.has(path))return;seen.add(path);const b=await load(path);
 for(const m of b.toString().matchAll(/(?:from\s*|import\s*|require\(\s*)['"](\.[^'"]+)['"]/gu))if(/\.(?:mjs|js|json)$/u.test(m[1]))await codeClosure(resolve(dirname(path),m[1]),load,seen);
}
export async function assemble(){
 const prior=await ledger(),l=await reproduceLocal(),g=await globalFrozen(),gr=await globalResults(g);
 assert.equal(l.summary.coverage[0].after,252);assert.equal(l.summary.coverage[1].after,252);
 assert.deepEqual(g.references,l.c.references);assert.equal(l.c.events.length,147);assert.equal(l.c.events.filter(e=>e.important).length,36);
 assert.equal(sha(l.c.files['references.json']),'6601ed2d1656aeb0efab3f65da7890d230000bff6087081d5bbe0ac7d9e174f0');
 const sources=new Map(),load=async path=>{path=resolve(path);const b=await readFile(path);sources.set(path,info(path,b));return b;};
 for(const f of [...l.c.manifest.sources,...g.manifest.sources]){const b=await load(f.path);assert.equal(sha(b),f.sha256);}
 for(const [root,m]of [[resolve('output/private-evaluation/2026-11-13-postanalysis-qwen-contribution-base-1'),l.c.manifest],[resolve('output/private-evaluation/2026-11-13-postanalysis-ca-three-arm-1'),g.manifest]]){
  for(const a of m.artifacts)await load(join(root,a.path));await load(join(root,'manifest.json'));await load(join(root,'attempt.json'));
 }
 const files={},bindings=[],requests=[],put=(n,v)=>files[n]=pretty(v);
 const baseSystem=l.c.files['system.txt'].toString('utf8'),globalRun=resolve('output/private-evaluation/2026-11-13-postanalysis-ca-three-arm-1');
 for(const [i,id]of IDS.entries()){
  const cv=l.c.conversations.find(c=>c.id===id);assert(cv);const bs=l.c.baseline.filter(r=>r.conversationId===id),qs=l.c.results.filter(r=>r.conversationId===id);
  const gq=g.manifest.requests.find(q=>q.arm==='ca-qwen'&&q.conversationId===id),global=gr.find(r=>r.request===gq.id);assert(global.completeReply);assert.equal(global.decoded.status,'all-twelve-available');
  const sourceBindings=[];
  for(const [neutral,rs]of [['S1',bs],['S2',qs]])for(const r of rs){
   assert.equal(r.completeReply,true);assert.equal(JSON.parse(r.rawEnvelope).choices[0].message.content,r.reply);assert.equal(JSON.parse(r.reply).analysis,r.analysis);
   const source=neutral==='S1'?r.provenance: l.c.manifest.requests.find(q=>q.id===r.request);
   const receiptPath=neutral==='S1'?join(source.baseDirectory,'result-'+source.baseRequest+'.json'):join(resolve('output/private-evaluation/2026-11-13-postanalysis-qwen-contribution-base-1'),'result-'+r.request+'.json');
   const bytes=await load(receiptPath),saved=JSON.parse(bytes);assert.equal(saved.reply,r.reply);assert.equal(saved.target,r.target);assert.equal(saved.participant,r.participant);
   assert.equal(saved.requestSha256,neutral==='S1'?source.baseRequestSha256:source.body.sha256);
   sourceBindings.push({neutral,contribution:r.target,participant:r.participant,receipt:info(receiptPath,bytes),requestSha256:saved.requestSha256,sourceManifestSha256:saved.manifestSha256,completeAnalysisSha256:sha(r.analysis),analysisCharacters:r.analysis.length,semanticSelection:false});
  }
  const gb=await load(join(globalRun,'result-'+gq.id+'.json'));assert.equal(JSON.parse(gb).reply,global.reply);
  sourceBindings.push({neutral:'S3',scope:'whole-conversation',receipt:info(join(globalRun,'result-'+gq.id+'.json'),gb),requestSha256:gq.body.sha256,sourceManifestSha256:g.manifestSha,completeRawAnalysisJSONSha256:sha(global.reply),semanticSelection:false});
  const executed=JSON.parse(g.files[gq.body.path]);assert.deepEqual(Object.fromEntries(Object.keys(SETTINGS).map(k=>[k,executed[k]])),SETTINGS);assert.equal(executed.model,QWEN);
  const b=bodyFor(baseSystem,cv,bs,qs,global),wire=Buffer.from(JSON.stringify(b)),request=String(i+1).padStart(2,'0'),path='request-'+request+'.json',inputGuard=wire.length+4096;
  assert(inputGuard+SETTINGS.max_tokens<=RATES[QWEN].context,'conversation-does-not-fit-no-truncation');files[path]=wire;
  requests.push({id:request,conversationId:id,model:QWEN,participants:['P1','P2'],language:cv.language,body:info(path,wire),inputGuard,outputMaximum:SETTINGS.max_tokens,reservationMicroUSD:reserve(QWEN,inputGuard,SETTINGS.max_tokens),messages:cv.messages.length,localProposalsPerSource:cv.targets.length,globalProposals:1,
   priorGlobalOutputTokens:global.usage.output,priorGlobalReplyBytes:Buffer.byteLength(global.reply),outputPlanningHeuristic:{contributionCenterSlots:cv.targets.length*6,tokensPerPotentialDistinctObservation:128,framingMargin:2048,total:cv.targets.length*6*128+2048,notRequiredMatrix:true,notTokenizerMeasurementOrCompletionGuarantee:true}});
  bindings.push({request,conversationId:id,originalMessagesSha256:sha(JSON.stringify(cv.messages)),sources:sourceBindings,
   sourceConfiguration:{S1:'historical direct Llama per contribution',S2:'historical Qwen per contribution',S3:'historical whole-conversation Qwen'},sourceNamesAreNotInPayload:true});
 }
 for(const n of ['conversations.json','references.json','events.json','sequences.json','structural.json','disputes.json'])files[n]=l.c.files[n];
 put('baseline-events-parser-v3.json',l.events.filter(e=>e.arm==='base'));put('baseline-claims-parser-v3.json',l.judgments.filter(e=>e.arm==='base'));put('baseline-sections-parser-v3.json',l.rows.filter(e=>e.arm==='base'));
 put('bindings.json',bindings);put('protocol.json',PROTOCOL);put('schema.json',SCHEMA);files['system.txt']=Buffer.from(system(baseSystem));
 put('documentation.json',{checkedAt:'2026-11-15',model:QWEN,nonThinking:true,thinkingParametersSent:false,
  sources:[{url:'https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507',supports:'Exact non-thinking variant; recommends0.7/0.8/top_k20/min_p0 and16384 output.'},{url:'https://deepinfra.com/Qwen/Qwen3-235B-A22B-Instruct-2507/api',supports:'Standard tariff0.09USD input/0.55USD output per1M;262144 context;OpenAI-compatible route and JSON.'},{url:'https://docs.deepinfra.com/api-reference/chat-completions/openai-chat-completions',supports:'top_k,min_p,temperature,top_p,max_tokens,response_format request fields.'},{url:'https://docs.deepinfra.com/chat/overview',supports:'Most-model max output16384; unset service_tier uses standard scheduling/pricing.'},{url:'https://docs.deepinfra.com/chat/structured-outputs',supports:'JSON Schema structured outputs; not a guarantee of each response or semantic correctness.'}],
  observedCompatibility:'All4 historical global Qwen receipts completed with the exact settings and same participant/string schema shape. Acceptance does not prove internal application of every sampling field. New larger bodies remain untested until this approved experiment.',
  tariff:RATES[QWEN],tier:'standard, service_tier omitted; no caching discounts assumed',existingGlobalManifestSha256:g.manifestSha});
 put('reference-issue-notes.json',{disputes:l.c.references.filter(r=>r.referenceBoundary),additionalRecordedIssue:{id:'CA-NEW-RO-01:t8:listening',relabel:false,note:'Existing question about respecting the request for Ina only while adding an own choice; main reference retained.'},provenance:'AI references and relectures, not independently validated human gold; all material now development.'});
 put('review-before-output-blank.json',reviewTemplate({conversations:l.c.conversations,events:l.c.events,references:l.c.references},[],null));
 for(const path of [SELF,join(HERE,'test.mjs'),join(HERE,'review.mjs')])await codeClosure(path,load);
 await load(join(HERE,'README.md'));
 // Pin latest parser-v3 ratings and former closure without feeding them to Qwen.
 for(const n of ['summary.json','events.json','judgments-preserved.json','sections.json','integrity.json'])await load(join(resolve('output/private-evaluation/2026-11-13-postanalysis-qwen-contribution-base-1/offline-report-parser-v3-1'),n));
 for(const n of ['closure.json','report.md','integrity.json'])await load(join(ROOT,'2026-11-15-offline-jarvis-closure-complementarity-1',n));
 const reservation=requests.reduce((n,q)=>n+q.reservationMicroUSD,0);
 files['manifest-readable.md']=Buffer.from(['# Ultima probă QA de reunire — pregătire','',
  '**Nicio inferență pornită.** Exact4 cereri independente, fără retry/fallback. Configurația de bază și închiderea Jarvis sunt păstrate.','',
  'Intrare: conversația originală integrală +42 analize Llama pe contribuții +42 Qwen pe contribuții +4 Qwen globale, repartizate numai în propria conversație. ID-uri neutre S1/S2/S3. Fără referințe, evaluări, scoruri sau decizii istorice în payload.','',
  'Ieșire: P1/P2 ×clarity/continuity/listening/expression/repair/reflection, toate stringuri; schema completă în schema.json.48 secțiuni,252 referințe,147 comportamente și36 importante sunt numitori diferiți.','',
  'Model: '+QWEN+'. Setări: '+JSON.stringify(SETTINGS)+'. Fără parametri thinking/reasoning sau service_tier.','',
  'Tarif verificat:0,09USD/milion input și0,55USD/milion output, standard. [DeepInfra](https://deepinfra.com/Qwen/Qwen3-235B-A22B-Instruct-2507/api), [modelul exact](https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507).','',
  '|Cerere|Conversație|Bytes|Guard input, nu tokenizare|Output maxim|Rezervă USD|SHA256 corp|','|---|---|---:|---:|---:|---:|---|',...requests.map(q=>`|${q.id}|${q.conversationId}|${q.body.bytes}|${q.inputGuard}|${q.outputMaximum}|${(q.reservationMicroUSD/1e6).toFixed(6)}|${q.body.sha256}|`),'',
  `Registru conservator anterior:${(PRIOR_CAP/1e6).toFixed(6)}USD. Rezervă nouă:${(reservation/1e6).toFixed(6)}USD. Plafon cumulat necesar:${((PRIOR_CAP+reservation)/1e6).toFixed(6)}USD. Nicio rezervă consumată nu este eliberată; soldul contului nu ține loc de aprobare.`,
  'Formula: ceil(1,25 ×(guardInput ×0,09 +16384 ×0,55)) microUSD per cerere. GuardInput este lungimea corpului UTF8 +4096, nu o măsurare de tokenizer sau costul așteptat.','',
  'Dimensionare ieșire: estimarea de planificare permite128 tokenuri pentru fiecare posibilă observație contribuție-centru +2048 de încadrare; nu cere matrice și nu impune modelului o cotă. Este o euristică, nu tokenizare sau garanție. Costul rezervă tot plafonul16384. Istoricul global real oferă un reper suplimentar:','',
  ...requests.map(q=>`- ${q.conversationId}: anterior ${q.priorGlobalOutputTokens} tokenuri output, ${q.priorGlobalReplyBytes} bytes; euristică nouă ${q.outputPlanningHeuristic.total}, plafon ${q.outputMaximum}.`),'',
  'Limite per cerere:10s pregătire/360s headere/30s corp/10s salvare,410s total. Nonstream: nu separăm intern coada/prefill/generarea. Lot:1670s maximum, nu estimare de latență. Răspuns maxim1MiB. Fără continuare după length/timeouts.','',
  'Avansare QA numai dacă toate sunt îndeplinite: >132/147 integral;36/36 importante;≤26 afirmații nesusținute cu inventariere atomică identică;4/4 conversații complete și atribuibile. Calitatea explicației/dovezii, absențele false, erorile de autor/timp, citarea, corectările și regresiile se raportează separat. Nu este acceptare pentru produs.','',
  'Teste: node --test tools/qa/deepinfra-postanalysis/reunion-qwen/test.mjs.15 teste offline, inclusiv fixture istoric pentru echivalența inventarierii. Nu trimit cereri de inferență.','',
  'Execuția cere hashul exact al manifestului și plafonul nou aprobat în CLI. Se rezervă durabil întreg lotul o singură dată. La Ctrl+C nu se mai trimit cereri noi; cea curentă este așteptată numai în limita fixată și salvată dacă revine. Nu relansa.','',
  'După rulare: review-with-sources-blank.json conține secțiunile originale; calificativele rămân necompletate. Relectura AI completă se salvează separat și raportul se produce offline cu --report <cale-absolută-review>. Fără referințe în generator sau selecție după gold.','',
  'Nicio integrare, deploy, schimbare a calculatoarelor, activare de scoruri sau altă probă automată.',''].join('\n'));
 const manifest={version:VERSION,state:'prepared-owner-approval-required',qaOnly:true,model:QWEN,endpoint:ENDPOINT,method:'POST',settings:SETTINGS,response_format:JSON.parse(files['request-01.json']).response_format,
  paidCalls:0,requestedCalls:4,serial:true,retries:0,fallback:false,redirects:false,resume:false,
  scope:{conversations:4,participants:8,sourceContributionResponses:84,sourceGlobalResponses:4,participantCenterSections:48,referenceCells:252,behaviorFacets:147,importantFacets:36,allMaterialDevelopment:true},
  requestOrder:IDS,requests,limitsMs:{perRequest:LIMITS,total:TOTAL_MS},responseBytesMaximum:MAX_BYTES,
  outputSizing:'12 prose sections per request covering6 or12 contributions. Prior global outputs completed under the same16384 ceiling. This generous unchanged ceiling allows preservation of distinct moments, not guaranteed completion. No split,continuation,compression or token-budget increase after results. Context checked with byte guard.',
  budgetMicroUSD:{priorReserved:PRIOR_CAP,requestedReservation:reservation,requestedCumulativeCap:PRIOR_CAP+reservation,retainAllReservations:true,previousAttemptCaps:prior,
   basis:'Per request ceil(1.25*(inputGuard*0.09+16384*0.55)) microUSD. inputGuard=exact serialized request bytes+4096 framing/schema margin; conservative bound, NOT measured tokenizer tokens. Entire output maximum reserved; no discount,refund or reuse of consumed authorizations.'},
  sources:[...sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),artifacts:Object.entries(files).map(([p,b])=>info(p,b)),advance:PROTOCOL.advance,deploy:false,appIntegration:false,productScoresEnabled:false};
 return {manifest,files,conversations:l.c.conversations,references:l.c.references,events:l.c.events,structural:l.c.structural};
}
export async function frozen({beforeRun=false,held=null}={}){
 const mb=await readFile(join(RUN,'manifest.json')),m=JSON.parse(mb),files={};assert.equal(m.version,VERSION);assert.equal(m.requestedCalls,4);assert.equal(m.endpoint,ENDPOINT);assert.equal(m.model,QWEN);assert.deepEqual(m.settings,SETTINGS);assert.deepEqual(m.advance,PROTOCOL.advance);
 for(const f of m.sources){const b=await readFile(f.path);assert.equal(sha(b),f.sha256,'source-integrity');assert.equal(b.length,f.bytes);}
 for(const f of m.artifacts){const b=await readFile(join(RUN,f.path));assert.equal(sha(b),f.sha256,'artifact-integrity');assert.equal(b.length,f.bytes);files[f.path]=b;}
 if(beforeRun){assert.deepEqual((await readdir(RUN)).sort(),['manifest.json',...m.artifacts.map(f=>f.path)].sort(),'attempt-consumed-or-files-changed');assert.deepEqual(await ledger(held),m.budgetMicroUSD.previousAttemptCaps,'budget-ledger-changed');}
 const get=n=>JSON.parse(files[n]),c={manifest:m,manifestSha256:sha(mb),files,conversations:get('conversations.json'),references:get('references.json'),events:get('events.json'),structural:get('structural.json'),baselineEvents:get('baseline-events-parser-v3.json'),baselineClaims:get('baseline-claims-parser-v3.json')};
 assert.equal(m.budgetMicroUSD.priorReserved,PRIOR_CAP);assert.equal(m.budgetMicroUSD.requestedReservation,m.requests.reduce((n,q)=>n+q.reservationMicroUSD,0));assert.equal(m.budgetMicroUSD.requestedCumulativeCap,PRIOR_CAP+m.budgetMicroUSD.requestedReservation);
 for(const q of m.requests){const bytes=files[q.body.path],body=JSON.parse(bytes);assert.equal(sha(bytes),q.body.sha256);assert.equal(body.model,QWEN);assert.equal(q.inputGuard,bytes.length+4096);assert.equal(q.outputMaximum,SETTINGS.max_tokens);assert.equal(q.reservationMicroUSD,reserve(QWEN,q.inputGuard,q.outputMaximum));}
 return c;
}
export function approval(args,c){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+c.manifestSha256,'--approved-cap-micro-usd='+c.manifest.budgetMicroUSD.requestedCumulativeCap],'exact-manifest-and-cap-approval-required');}
export function assess(out,q,key){
 const {jsonValidation,analysis,usableAnalysis,...r}=assessReply(out,q,key);r.decoded=r.completeReply?decode(r.reply):{status:'not-measured',sections:[],errors:[]};
 r.technicalComplete=r.completeReply&&r.decoded.status==='all-twelve-available';r.semanticReview=r.technicalComplete?'pending-offline-AI-not-scored':'technical-missingness-not-abstain';return r;
}
export async function execute(c,key,{send=receive,dispatch,record,stopRequested=()=>false,deadline=Infinity}={}){
 const results=[];let stopped=null;
 for(const q of c.manifest.requests){if(stopRequested()){stopped='owner-interrupted-no-further-send';break;}if(performance.now()+LIMITS.total>deadline){stopped='insufficient-time-before-next-request';break;}
  const b=c.files[q.body.path];assert.equal(sha(b),q.body.sha256,'request-hash-before-send');await dispatch(q);const until=performance.now()+LIMITS.total;
  const out=await send(b,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,networkUntil:until-LIMITS.save,maxBytes:MAX_BYTES});
  const r={...assess(out,q,key),request:q.id,conversationId:q.conversationId,requestSha256:q.body.sha256,manifestSha256:c.manifestSha256,noRetry:true};await record(r,until);results.push(r);
  if(r.transport.error||!r.completeReply||!r.usage||r.outsideReservation){stopped=r.transport.error??(!r.usage?'usage-unknown-reserve-retained':r.outsideReservation?'budget-guard-exceeded':'incomplete-output');break;}
 }return {results,stopped};
}
export function sections(c,results){return c.manifest.requests.flatMap(q=>['P1','P2'].flatMap(participant=>Object.keys(SCHEMA.properties.P1.properties).map(center=>{
 const r=results.find(r=>r.request===q.id),s=r?.decoded.sections.find(s=>s.participant===participant&&s.center===center),cv=c.conversations.find(v=>v.id===q.conversationId),text=s?.text??null;
 return {id:q.conversationId+':'+participant+':'+center,conversationId:q.conversationId,language:cv.language,participant,center,text,status:s?.status??'technical-unavailable',jsonPointer:'/'+participant+'/'+center,sourceTextSha256:text===null?null:sha(text),request:q.id,requestSha256:q.body.sha256,wholeResponseValid:r?.technicalComplete===true,citationAudit:text===null?null:auditLiteralCitations(text,cv.messages)};
})));}
async function paid(args,key){
 assert(typeof key==='string'&&key.length>=16&&/^[A-Za-z0-9._~+/-]+=*$/u.test(key),'setup-key-missing-or-invalid-in-this-process');const start=performance.now(),deadline=start+TOTAL_MS,token=randomUUID();let held=false,interrupted=false,timer;
 const onStop=()=>{interrupted=true;console.error('Oprire cerută: nu trimit alte cereri. Cererea curentă poate fi deja facturată; aștept numai limita fixată și salvez rezultatul. Nu relansa.');};process.on('SIGINT',onStop);process.on('SIGTERM',onStop);
 const watchdog=setTimeout(()=>{console.error('batch-timeout-reservation-retained-no-retry');process.exit(1);},TOTAL_MS);
 try{console.log('Verific cele4 corpuri, proveniența, hashul și plafonul; nicio cerere trimisă încă.');await exclusive(LOCK,pretty({token,pid:process.pid,run:RUN}));held=true;const c=await frozen({beforeRun:true,held:token});approval(args,c);assert(performance.now()-start<LIMITS.prepare,'preparation-timeout-no-send');
  await save('attempt.json',{version:VERSION,at:new Date().toISOString(),manifestSha256:c.manifestSha256,capMicroUSD:c.manifest.budgetMicroUSD.requestedCumulativeCap,previousReservedMicroUSD:PRIOR_CAP,reservedMicroUSD:c.manifest.budgetMicroUSD.requestedReservation,maximumCalls:4,consumed:true,noRetry:true});
  const run=await execute(c,key,{stopRequested:()=>interrupted,deadline:deadline-20000,dispatch:async q=>{await save('dispatch-'+q.id+'.json',{at:new Date().toISOString(),request:q.id,requestSha256:q.body.sha256,manifestSha256:c.manifestSha256,reservationIsPartOfBatch:true});console.log(q.id+'/04 — '+q.conversationId+'; o singură cerere, maximum360s până la headere. Nu relansa.');},record:async(r,until)=>{
   timer=setTimeout(()=>{console.error('result-save-timeout-reservation-retained');process.exit(1);},Math.max(1,Math.min(LIMITS.save,until-performance.now())));
   await save('result-'+r.request+'.json',r);if(r.reply!==null)await exclusive(join(RUN,'reply-'+r.request+'.txt'),r.reply);clearTimeout(timer);timer=null;
   console.log(JSON.stringify({request:r.request,complete:r.completeReply,format:r.decoded.status,sections:r.decoded.sections.filter(s=>s.status==='available').length,costFromUsageUSD:r.conservativeCostMicroUSD===null?null:r.conservativeCostMicroUSD/1e6,error:r.transport.error}));}});
  const rows=sections(c,run.results);await save('automatic-sections.json',rows);await save('review-with-sources-blank.json',reviewTemplate(c,rows,c.manifestSha256));await save('participant-preview-unreviewed.json',presentation(c,rows));
  const done={planned:4,attempted:run.results.length,complete:run.results.filter(r=>r.completeReply).length,technicalComplete:run.results.filter(r=>r.technicalComplete).length,availableSections:rows.filter(r=>r.status==='available').length,plannedSections:48,behaviorFacetsPlanned:147,stopped:run.stopped,elapsedMs:performance.now()-start,providerEstimatedKnownUSD:run.results.reduce((n,r)=>n+(r.providerEstimatedCostUSD??0),0),costFromUsageKnownMicroUSD:run.results.reduce((n,r)=>n+(r.conservativeCostMicroUSD??0),0),unknownCosts:run.results.filter(r=>r.conservativeCostMicroUSD===null).map(r=>r.request),actualInvoiceUSD:null,semanticReview:'pending-offline-AI',noNextRun:true};await save('completion.json',done);return done;
 }finally{clearTimeout(timer);clearTimeout(watchdog);process.off('SIGINT',onStop);process.off('SIGTERM',onStop);if(held&&(await json(LOCK)).token===token)await unlink(LOCK);}
}
export async function readResults(c){const rs=[];for(const q of c.manifest.requests){let r;try{r=await json(join(RUN,'result-'+q.id+'.json'));}catch(e){if(e.code==='ENOENT')continue;throw e;}assert.equal(r.manifestSha256,c.manifestSha256);assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.conversationId,q.conversationId);const checked=assess({...r.transport,raw:r.rawEnvelope},q,'offline-sentinel-never-sent');
 if(r.transport.error!=='credential-echo-withheld')for(const k of Object.keys(checked))assert.deepEqual(r[k],checked[k],'saved-receipt-changed:'+k);
 if(r.reply!==null)assert.equal(await readFile(join(RUN,'reply-'+q.id+'.txt'),'utf8'),r.reply);rs.push(r);}return rs;}
async function report(path){const c=await frozen(),rs=await readResults(c),rows=sections(c,rs),review=await json(resolve(path)),x=evaluate(c,rs,rows,review),out=join(RUN,'offline-report-1');await mkdir(out);await exclusive(join(out,'comparison.json'),pretty(x));await exclusive(join(out,'review-copy.json'),pretty(review));await exclusive(join(out,'report.md'),reportMarkdown(x));return {paidCalls:0,report:out,decision:x.decision};}
const brief=(m,manifestSha256)=>({manifestSha256,requestedCalls:m.requestedCalls,paidCallsByThisCommand:0,budgetMicroUSD:{priorReserved:m.budgetMicroUSD.priorReserved,requestedReservation:m.budgetMicroUSD.requestedReservation,requestedCumulativeCap:m.budgetMicroUSD.requestedCumulativeCap},requests:m.requests.map(q=>({id:q.id,conversationId:q.conversationId,bytes:q.body.bytes,inputGuard:q.inputGuard,outputMaximum:q.outputMaximum,reservationMicroUSD:q.reservationMicroUSD,bodySha256:q.body.sha256}))});
if(process.argv[1]&&resolve(process.argv[1])===SELF)try{const args=process.argv.slice(2);
 if(args.length===1&&args[0]==='--prepare'){const c=await assemble();await mkdir(RUN);for(const[n,b]of Object.entries(c.files))await exclusive(join(RUN,n),b);await save('manifest.json',c.manifest);console.log(JSON.stringify({state:'prepared-no-calls',...brief(c.manifest,sha(pretty(c.manifest)))},null,2));}
 else if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(args[0]==='--report'&&args.length===2)console.log(JSON.stringify(await report(args[1])));
 else if(!args.length){const c=await frozen();console.log(JSON.stringify({state:'offline-status-no-calls',...brief(c.manifest,c.manifestSha256)}));}
 else throw Error('one-explicit-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,170}$/u.test(e.message)?e.message:'local-verification-failed-no-automatic-retry');process.exitCode=1;}
