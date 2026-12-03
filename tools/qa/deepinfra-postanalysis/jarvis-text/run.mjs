// Prepare/status/offline reporting NEVER dispatch inference or read a provider key.
// Owner-run QA only. No application integration and no upstream Jarvis execution.
import assert from 'node:assert/strict';
import {open,readFile,readdir,mkdir,unlink} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {load} from '../finalize-qwen-contribution-ai.mjs';
import {RUN as PARENT} from '../probe-qwen-contribution-base.mjs';
import {sha,LOCK} from '../prepare-paired-details.mjs';
import {splitSixV3,VERSION as PARSER} from '../full-eight-parser-v3.mjs';
import {auditLiteralCitations} from '../literal-citations.mjs';
import {SEMANTIC} from '../full-eight-presentation.mjs';
import {SCHEMA} from '../probe-minimal-analysis.mjs';
import {MODEL} from './sdk-adapter.mjs';
import {TOOL_INSTRUCTION} from './source-tool.mjs';
import {ENDPOINT,receiveAnthropic} from './wire.mjs';
import {runSession} from './session.mjs';
import {SOURCE_COMMIT,PRIOR_CAP,PROTOCOL,SELECTION,makePlan} from './protocol.mjs';

const HERE=dirname(fileURLToPath(import.meta.url)),ROOT=resolve('output/private-evaluation');
export const RUN=join(ROOT,'2026-11-14-jarvis-text-source-qa-1');
const PRIOR_MANIFEST='daa3cbf892eb593512da2d44963847a0db7d9a4796137d9012e2de6e800118ae';
const execute=promisify(execFile),pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n'),json=async p=>JSON.parse(await readFile(p,'utf8'));
const QA_FILES=['.gitignore','README.md','THIRD-PARTY-NOTICES.md','source-tool.mjs','sdk-adapter.mjs','sse.mjs','wire.mjs','session.mjs','protocol.mjs','run.mjs','test.mjs','offline-sdk-probe.mjs','runtime/package.json','runtime/package-lock.json'];
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
export async function exclusive(path,b){const f=await open(path,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const save=(name,x)=>exclusive(join(RUN,name),pretty(x));
async function ledger(held=null){
 try{const l=await json(LOCK);assert(held&&held===l.token,'another-qa-run-active');}catch(e){if(e.code!=='ENOENT')throw e;}
 const caps=[];
 for(const d of (await readdir(ROOT,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name)))if(d.isDirectory()&&join(ROOT,d.name)!==RUN){
  const p=join(ROOT,d.name,'attempt.json');try{const b=await readFile(p),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))caps.push({...info(p,b),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}
 }assert.equal(Math.max(...caps.map(x=>x.capMicroUSD)),PRIOR_CAP,'budget-ledger-needs-reconciliation');return caps;
}
async function sourceInspection(){
 const git=(...args)=>execute('git',['-C',join(HERE,'upstream'),...args],{encoding:'buffer',maxBuffer:4*1024*1024});
 assert.equal((await git('rev-parse','HEAD')).stdout.toString().trim(),SOURCE_COMMIT);
 const files={};for(const p of ['LICENSE','package.json','package-lock.json','bridge/server.mjs','bridge/ui.mjs','bridge/policy.mjs'])files['source/'+p.replaceAll('/','__')]=(await git('show',SOURCE_COMMIT+':'+p)).stdout;
 const upstreamLock=JSON.parse(files['source/package-lock.json']);assert.equal(upstreamLock.packages['node_modules/@anthropic-ai/claude-agent-sdk'].version,'0.3.220');
 const runtimeLock=await json(join(HERE,'runtime/package-lock.json'));
 for(const name of ['@anthropic-ai/claude-agent-sdk','@anthropic-ai/sdk','@modelcontextprotocol/sdk','zod'])assert.equal(runtimeLock.packages['node_modules/'+name].version,upstreamLock.packages['node_modules/'+name].version);
 const observation={repository:'https://github.com/adewaskar/jarvis',commit:SOURCE_COMMIT,license:'MIT',copyright:'Copyright (c) 2026 Aditya Dewaskar',
  inspected:['bridge/server.mjs','bridge/ui.mjs','bridge/policy.mjs','package.json','package-lock.json','LICENSE'],
  reused:'query(custom systemPrompt)+createSdkMcpServer/tool closure+PreToolUse/default-deny and canUseTool gate. Adapted API pattern, not a startup of the upstream bridge.',
  excluded:'No imports/execution of upstream bridge, .claude personal configuration, Jarvis UI/avatar/voice/camera, writes, files, web/search, account connectors or other provider keys.',
  sdk:{version:'0.3.220',bundledCLI:'2.1.220',license:'SEE LICENSE IN README.md; NOT covered by Jarvis MIT',sourceLockIntegrity:upstreamLock.packages['node_modules/@anthropic-ai/claude-agent-sdk'].integrity},
  compatibility:'Real SDK with local MCP and fake provider tested offline. DeepInfra native Anthropic+exact Llama+tool schema still unobserved; failure stops without fallback.',
  sources:['https://github.com/adewaskar/jarvis/tree/'+SOURCE_COMMIT,'https://docs.deepinfra.com/integrations/anthropic','https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo/api'],
  ratesCheckedOn:'2026-11-14',ratesUSDPerMillion:{input:.10,output:.32},context:131072};
 files['source-inspection.json']=pretty(observation);return files;
}
export async function assemble(){
 const previousAttemptCaps=await ledger(),c=await load();assert.equal(c.manifestSha,PRIOR_MANIFEST);
 const files=await sourceInspection(),sources=new Map(),put=(name,x)=>files[name]=pretty(x),capture=async p=>{const b=await readFile(p);sources.set(resolve(p),info(resolve(p),b));return b;};
 // Freeze the exact existing helper closure already verified by the parent, plus
 // the new isolated runtime. Do not recursively traverse node_modules/junctions.
 for(const f of c.manifest.sources)sources.set(f.path,f);
 await capture(join(PARENT,'manifest.json'));await capture(join(PARENT,'attempt.json'));
 for(const p of [...QA_FILES,
  'runtime/node_modules/@anthropic-ai/claude-agent-sdk/sdk.mjs','runtime/node_modules/@anthropic-ai/claude-agent-sdk/package.json','runtime/node_modules/@anthropic-ai/claude-agent-sdk-win32-x64/claude.exe',
  'runtime/node_modules/@anthropic-ai/sdk/package.json','runtime/node_modules/@modelcontextprotocol/sdk/package.json','runtime/node_modules/zod/package.json'])await capture(join(HERE,p));
 for(const p of ['full-eight-parser-v3.mjs','finalize-qwen-contribution-ai.mjs','qwen-contribution-annotations-ai.mjs'])await capture(join(HERE,'..',p));
 // Runtime JS used by SDK, MCP and zod: hash every installed file (except the
 // already-pinned native executable), without following links or other folders.
 async function dependencyFiles(dir){for(const e of await readdir(dir,{withFileTypes:true})){assert(!e.isSymbolicLink(),'runtime-link-not-allowed');const p=join(dir,e.name);if(e.isDirectory())await dependencyFiles(p);else if(e.isFile()&&!p.endsWith('claude.exe'))await capture(p);}}
 await dependencyFiles(join(HERE,'runtime/node_modules'));
 const rr=join(PARENT,'offline-report-parser-v3-1'),parsedRows=JSON.parse(await capture(join(rr,'sections.json'))),judgments=JSON.parse(await capture(join(rr,'judgments-preserved.json'))),events=JSON.parse(await capture(join(rr,'events.json')));
 for(const p of ['summary.json','integrity.json'])await capture(join(rr,p));
 const keys=new Set(SELECTION.map(s=>s[0])),targets=[],plans=[],baseline=[];
 for(const [i,[key,language,rationale]]of SELECTION.entries()){
  const target=c.targets.find(t=>t.key===key),old=c.baseline.find(b=>b.target===key);assert(target&&old);assert.equal(target.language,language);assert.equal(target.prefix.at(-1).id,target.B[0]);
  assert.deepEqual(target.prefix.map(m=>m.id),target.eligible_ids);assert.equal(target.prefix.length,target.ordinal+1);
  const original=await capture(old.provenance.originalBody.path);assert.equal(sha(original),old.provenance.baseRequestSha256);
  assert.equal(sha(await capture(join(old.provenance.baseDirectory,'result-'+old.provenance.baseRequest+'.json'))),old.provenance.baseReceiptSha256);
  const body=JSON.parse(original);assert.deepEqual(body.response_format.json_schema.schema,SCHEMA);
  const p=makePlan(body,target,String(i+1).padStart(2,'0'));plans.push(p);targets.push({...target,selectionRationale:rationale});
  files['base-request-'+p.id+'.json']=original;files['request-'+p.id+'-round-1.json']=Buffer.from(JSON.stringify(p.initialBody));
  files['base-system-'+p.id+'.txt']=Buffer.from(body.messages[0].content);files['base-user-'+p.id+'.txt']=Buffer.from(body.messages[1].content);
  files['candidate-system-'+p.id+'.txt']=Buffer.from(p.initialBody.system);
  const parsed=splitSixV3(old.analysis,target.prefix);for(const center of SEMANTIC){const row=parsedRows.find(r=>r.arm==='base'&&r.target===key&&r.center===center);assert(row);assert.equal(row.status,parsed.sections[center].status);assert.equal(row.text,parsed.sections[center].fragments[0]?.text??null);}
  baseline.push({...old,parsed,newCharge:false,selectionRationale:rationale});
 }
 const refs=c.references.filter(r=>keys.has(r.id.slice(0,r.id.lastIndexOf(':')))),facets=c.events.filter(e=>keys.has(e.targetKey));assert.equal(refs.length,36);
 const baseClaims=judgments.filter(r=>r.arm==='base'&&keys.has(r.target)),baseEvents=events.filter(r=>r.arm==='base'&&keys.has(r.targetKey)),baseSections=parsedRows.filter(r=>r.arm==='base'&&keys.has(r.target));
 assert.equal(baseSections.length,36);assert.equal(baseEvents.length,facets.length);
 put('targets.json',targets);put('references.json',refs);put('events.json',facets);put('baseline-responses.json',baseline);put('baseline-sections.json',baseSections);put('baseline-claims.json',baseClaims);put('baseline-events.json',baseEvents);
 put('structural.json',c.structural.filter(r=>targets.some(t=>t.conversationId===r.conversationId)));
 files['reference-issue-notes.json']=c.files['reference-issue-notes.json'];put('protocol.json',PROTOCOL);files['tool-instruction.txt']=Buffer.from(TOOL_INSTRUCTION);put('local-final-schema.json',SCHEMA);
 put('review-blank.json',{version:'jarvis-source-review-1',completed:false,provenance:'AI relecture after execution, references visible; not human independent agreement. Historical baseline judgments copied, not changed.',
  cells:refs.map(r=>({id:r.id,target:r.id.slice(0,r.id.lastIndexOf(':')),center:r.center,language:r.language,participant:r.author,technicalAvailability:null,modelPolarity:null,verdictAgrees:null,explanationCorrect:null,evidenceRelevant:null,evidenceSufficient:null,actorAndSourceCorrect:null,chronologyCorrect:null,claims:[],note:null})),
  behaviors:facets.map(e=>({id:e.id,important:e.important??false,status:null,matchingClaimIds:[],note:null})),
  toolUse:targets.map(t=>({target:t.key,sourceConsulted:null,consultedIds:[],claimsUsingReturnedInformation:[],correctUse:null,provenanceNote:null})),
  credit:'Keep conclusion,explanation,relevance,sufficiency,owner,chronology,literal-quote status separate. Integral requires all semantic/evidence flags true; a quote/tool call alone earns no credit. Distinct claims/behavior facets, no duplicate precision/recall. Absent output is technical-unavailable, not abstain. Preserve disputes and show exclusion separately.'});
 const inventory=Object.fromEntries(['ro','en'].map(language=>[language,Object.fromEntries(SEMANTIC.map(center=>[center,refs.filter(r=>r.language===language&&r.center===center).reduce((a,r)=>(a[r.label]=(a[r.label]??0)+1,a),{})]))]));put('class-coverage.json',inventory);
 const reservation=plans.reduce((n,p)=>n+p.reservationMicroUSD,0);
 put('baseline-status.json',{planned:36,available:baseSections.filter(s=>s.status==='available').length,facets:baseEvents.length,recovered:baseEvents.filter(e=>e.status==='recovered').length,partial:baseEvents.filter(e=>e.status==='partial').length,omitted:baseEvents.filter(e=>e.status==='omitted').length,important:baseEvents.filter(e=>e.important).length,importantRecovered:baseEvents.filter(e=>e.important&&e.status==='recovered').length,claims:baseClaims.length,falseClaims:baseClaims.filter(c=>!c.correct).length,disputed:refs.filter(r=>r.referenceBoundary).map(r=>r.id),provenance:'Preserved historical parser-v3 judgments; not new labels or rerun model output.'});
 files['preparation.md']=Buffer.from(['# Jarvis — consultarea sursei, pregătire QA','',
  '**Pregătit, nu executat.0 apeluri plătite.**6 sesiuni /3RO+3EN /36 celule /23 comportamente de referință /5 importante. Material fictiv deja inspectat, referințe AI. Nu este test nou de generalizare.','',
  '## Arhitectură și proveniență','',
  'Jarvis commit '+SOURCE_COMMIT+';MIT. Reutilizare efectivă: Claude Agent SDK0.3.220, query+serverMCP în proces+unealtă+hooks de acces. Bridge-ul original nu este executat. Licența SDK este separată. source-inspection.json și source/ păstrează codul inspectat, lockul și licența.','',
  'CLI QA → SDK → gardă loopback → '+ENDPOINT+' → '+MODEL+'. Cheia reală există doar în backend; SDK primește un token local. Nicio cerere Claude/Qwen/alt model; niciun conector personal/voce/cameră/web/shell/fișiere. Unealta citește exact mesajele din prefixul țintei, nu rubrici gold.','',
  PROTOCOL.unchanged,'',PROTOCOL.differences,'',PROTOCOL.compatibility,'',
  '## Diferența textuală exactă','',
  'System semantic al bazei rămâne un prefix byte-identical; se adaugă NUMAI blocul de mai jos. User al bazei rămâne byte-identical. SDK administrative additions are stripped, not silently added to the prompt.','',
  '```text',TOOL_INSTRUCTION,'```','',
  'base-request-NN.json / base-system-NN.txt / base-user-NN.txt păstrează originalele; candidate-system-NN.txt și request-NN-round-1.json sunt intrările inițiale exacte. Obiectul minimal analysis rămâne contract LOCAL, nu JSON-schema constrained decoding la furnizor.','',
  '## Ținte înghețate','',
  '|Ordine|Țintă|Limbă|Motiv|','|---|---|---|---|',...SELECTION.map(([k,l,r],i)=>`|${i+1}|${k}|${l}|${r}|`),'',
  'Baza istorică păstrată:36 secțiuni;19/23 comportamente integral recuperate,2 parțiale,2 omise;5/5 importante;4 afirmații nesusținute din36 afirmații. O celulă de Continuitate EN este disputată și se arată separat, fără reetichetare.','',
  'Lipsuri ale acoperirii: nu avem Reflecție pozitivă EN sau counter la Claritate/Continuitate/Reflecție în acest subset. Nu deducem capabilitatea acestora din controalele de abținere. class-coverage.json păstrează inventarul exact.','',
  '## Execuție și buget','',PROTOCOL.execution,'',PROTOCOL.stopping,'',PROTOCOL.budget,'',PROTOCOL.artifacts,'',
  'Tarif documentat14.11.2026:0,10USD/M input;0,32USD/M output. Guard=bytesJSON+4096 (nu tokenizer măsurat); output2304 fiecare rundă. Runda2≤32768 bytes /guard36864 /rezervă5530microUSD. Runda3≤49152 bytes /guard53248 /rezervă7578microUSD. Rezultatul uneltei≤8192bytes; nu se trunchiază nimic.','',
  'Plafon istoric conservator: **'+(PRIOR_CAP/1e6).toFixed(6)+'USD**. Supliment solicitat: **'+(reservation/1e6).toFixed(6)+'USD**. Plafon cumulat necesar: **'+((PRIOR_CAP+reservation)/1e6).toFixed(6)+'USD**. Soldul contului nu este autorizare și nu este folosit pentru extinderea probei.','',
  '|Sesiune|Bytes inițiali|SHA256 corp inițial|Rezervă maximă3runde,microUSD|','|---|---:|---|---:|',...plans.map(p=>`|${p.id}|${Buffer.byteLength(JSON.stringify(p.initialBody))}|${p.initialBodySha256}|${p.reservationMicroUSD}|`),'',
  'Per generație≤410s (headere360s+body30s+salvare10s; restul marjă). Sesiune≤1260s;lot≤7580s. Limite, nu latențe estimate. Nu distingem prefill/generare internă din transportul nonstream. Orice cost necunoscut rămâne necunoscut; păstrăm rezervarea. Contorizăm separat endpoint, sesiuni,unelte și rute locale SDK refuzate.','',
  '## Relectură și decizie','',PROTOCOL.matching,'',PROTOCOL.evaluation,'',PROTOCOL.advance,'',PROTOCOL.review,'',PROTOCOL.structural,'',
  'review-blank.json este fixată înaintea predicțiilor. După execuție, review-after-run-blank.json va lega doar textul brut și disponibilitatea mecanică de celule, cu judecățile noi goale. Nu există etichete așteptate în payload, nici selector după referințe, nici vechiul verificator ca filtru.','',
  'Rezultat semantic încă nemăsurat. Un test SDK cu răspunsuri false poate demonstra traseul și limitele, nu compatibilitatea reală sau calitatea Llama. Nu pornim automat alt experiment.',''].join('\n'));
 const manifest={version:'jarvis-text-source-qa-1',state:'prepared-owner-budget-approval-required',qaOnly:true,paidCalls:0,model:MODEL,endpoint:ENDPOINT,anthropicVersion:'2023-06-01',sourceCommit:SOURCE_COMMIT,parser:PARSER,
  semanticBaseManifestSha256:PRIOR_MANIFEST,sessions:6,maximumEndpointGenerations:18,maximumToolExecutions:12,retries:0,fallback:false,serial:true,configurationComparisonNotPureToolAblation:true,
  scope:{targets:6,RO:3,EN:3,plannedSemanticCells:36,presentReferenceFacets:facets.length,important:facets.filter(e=>e.important).length,allAlreadyInspectedDevelopment:true,AIReferences:true,structuralOutsideSemanticDenominator:true},
  limits:{providerRoundMs:{headers:360000,body:30000,save:10000,total:410000},sessionMaximumMs:1260000,batchMaximumMs:7580000,responseMaximumBytes:1048576,toolResultMaximumBytes:8192,sdkWireMaximumBytes:98304},
  adaptiveBodies:'Only first bodies precomputed. Round2/3 depend on original returned messages. Frozen canonical builder+history matching+byte caps; exact body and SHA256 saved BEFORE each paid dispatch.',
  sessionsPlan:plans.map(p=>({id:p.id,target:p.target.key,language:p.target.language,author:p.target.author,A:p.target.A,B:p.target.B,eligibleIds:p.target.eligible_ids,baseRequest:info('base-request-'+p.id+'.json',files['base-request-'+p.id+'.json']),initialBody:info('request-'+p.id+'-round-1.json',files['request-'+p.id+'-round-1.json']),rounds:p.rounds,reservationMicroUSD:p.reservationMicroUSD})),
  budgetMicroUSD:{priorReserved:PRIOR_CAP,requestedReservation:reservation,requestedCumulativeCap:PRIOR_CAP+reservation,retainAllOldReservations:true,previousAttemptCaps},
  sources:[...sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),artifacts:Object.entries(files).map(([p,b])=>info(p,b)),productScoresEnabled:false,appIntegration:false,deploy:false};
 return {manifest,files,plans};
}
export async function offlineCheck(){
 const testedSources=await Promise.all(QA_FILES.map(async p=>{const b=await readFile(join(HERE,p));return info(join(HERE,p),b);}));
 const r=await execute(process.execPath,['--test','--test-reporter=spec',join(HERE,'test.mjs'),join(HERE,'../test-full-eight-parser-v3.mjs'),resolve('functions/test/deepinfra_postanalysis.test.mjs'),join(HERE,'../test.mjs')],{cwd:resolve('.'),encoding:'utf8',maxBuffer:2*1024*1024,timeout:120000});
 const report={version:'jarvis-text-offline-proof-1',createdAt:new Date().toISOString(),exitCode:0,paidCalls:0,modelCalls:0,realSDK:true,provider:'deterministic local fixtures ONLY',testedSources,stdout:r.stdout,stderr:r.stderr};
 await mkdir(join(HERE,'workspace'),{recursive:true});const p=join(HERE,'workspace','offline-verification-'+Date.now()+'.json');await exclusive(p,pretty(report));return {proof:p,...report};
}
export async function prepare(){
 const checks=(await readdir(join(HERE,'workspace'))).filter(n=>/^offline-verification-\d+\.json$/u.test(n)).sort();assert(checks.length,'offline-proof-required');
 const proofPath=join(HERE,'workspace',checks.at(-1)),proofBytes=await readFile(proofPath),proof=JSON.parse(proofBytes);assert.equal(proof.exitCode,0);assert.equal(proof.paidCalls,0);assert.equal(proof.modelCalls,0);
 for(const f of proof.testedSources)assert.equal(sha(await readFile(f.path)),f.sha256,'offline-proof-stale');
 const c=await assemble();c.files['offline-verification.json']=proofBytes;c.manifest.artifacts.push(info('offline-verification.json',proofBytes));c.manifest.sources.push(info(proofPath,proofBytes));
 await mkdir(RUN,{recursive:true});assert.equal((await readdir(RUN)).length,0,'preparation-directory-not-empty');for(const [n,b]of Object.entries(c.files)){await mkdir(dirname(join(RUN,n)),{recursive:true});await exclusive(join(RUN,n),b);}await save('manifest.json',c.manifest);return status();
}
export async function frozen({beforeRun=false,held=null}={}){
 const mb=await readFile(join(RUN,'manifest.json')),manifest=JSON.parse(mb),files={};assert.equal(manifest.version,'jarvis-text-source-qa-1');assert.equal(manifest.model,MODEL);assert.equal(manifest.endpoint,ENDPOINT);assert.equal(manifest.sourceCommit,SOURCE_COMMIT);
 for(const f of manifest.sources){const b=await readFile(f.path);assert.equal(b.length,f.bytes,'source-bytes-changed');assert.equal(sha(b),f.sha256,'source-sha-changed');}
 for(const f of manifest.artifacts){const b=await readFile(join(RUN,f.path));assert.equal(b.length,f.bytes,'artifact-bytes-changed');assert.equal(sha(b),f.sha256,'artifact-sha-changed');files[f.path]=b;}
 const targets=JSON.parse(files['targets.json']),plans=manifest.sessionsPlan.map(q=>{
  const plan=makePlan(JSON.parse(files[q.baseRequest.path]),targets.find(t=>t.key===q.target),q.id);assert.equal(plan.initialBodySha256,q.initialBody.sha256);assert.deepEqual(plan.rounds,q.rounds);assert.equal(plan.reservationMicroUSD,q.reservationMicroUSD);return plan;});
 assert.equal(plans.length,6);assert.equal(plans.reduce((n,p)=>n+p.reservationMicroUSD,0),manifest.budgetMicroUSD.requestedReservation);
 if(beforeRun){await assertUnconsumed();assert.deepEqual(await ledger(held),manifest.budgetMicroUSD.previousAttemptCaps,'budget-ledger-changed');}
 return {manifest,manifestSha256:sha(mb),files,plans};
}
async function assertUnconsumed(){try{await readFile(join(RUN,'attempt.json'));throw Error('attempt-already-consumed-do-not-relaunch');}catch(e){if(e.code!=='ENOENT')throw e;}}
export async function status(){const c=await frozen();let attempt=false;try{await readFile(join(RUN,'attempt.json'));attempt=true;}catch(e){if(e.code!=='ENOENT')throw e;}return {status:attempt?'attempt-consumed-no-rerun':'ready-owner-approval-required',paidCallsStartedByThisCommand:0,manifest:join(RUN,'manifest.json'),manifestSha256:c.manifestSha256,sessions:6,maximumEndpointGenerations:18,budgetMicroUSD:c.manifest.budgetMicroUSD,sourceFilesPinned:c.manifest.sources.length};}
export async function paid({manifestSha256,approvedCapMicroUSD}){
 const c=await frozen({beforeRun:true});assert.equal(manifestSha256,c.manifestSha256,'owner-manifest-sha256-required');assert.equal(approvedCapMicroUSD,c.manifest.budgetMicroUSD.requestedCumulativeCap,'exact-owner-cap-required');
 const key=process.env.DEEPINFRA_QA_TOKEN??process.env.DEEPINFRA_API_KEY;assert(typeof key==='string'&&key.length>=16&&!/[\r\n]/u.test(key),'setup-key-missing-or-invalid-in-this-process');
 const token=randomUUID();let held=false,stopped=null,interrupt=false;const receipts=[];const onInterrupt=()=>{interrupt=true;console.error('Stop requested: no new dispatch. Current paid response may take its bounded wait; do not relaunch.');};
 process.on('SIGINT',onInterrupt);process.on('SIGTERM',onInterrupt);
 try{
  await exclusive(LOCK,pretty({token,run:RUN,createdAt:new Date().toISOString()}));held=true;await frozen({beforeRun:true,held:token});
  await save('attempt.json',{version:'jarvis-text-attempt-1',createdAt:new Date().toISOString(),manifestSha256:c.manifestSha256,capMicroUSD:approvedCapMicroUSD,reservedMicroUSD:c.manifest.budgetMicroUSD.requestedReservation,previousReservedMicroUSD:PRIOR_CAP,sessions:6,maximumEndpointGenerations:18,noRetry:true,consumed:true});
  const batchStart=performance.now();
  for(const plan of c.plans){
   if(interrupt){stopped='owner-interrupt-before-next-session';break;}if(performance.now()-batchStart+c.manifest.limits.sessionMaximumMs>c.manifest.limits.batchMaximumMs){stopped='batch-deadline';break;}
   console.log(plan.id+'/06 — '+plan.target.key+'; maximum3 generații, fără relansare.');
   let calls=0,known=[],r;
   try{r=await runSession(plan,key,{workspace:join(HERE,'workspace','paid-'+token+'-'+plan.id),
    send:async(body,secret,options)=>{assert(!interrupt,'owner-interrupt-before-dispatch');calls++;return receiveAnthropic(body,secret,options);},
    onAttempt:async a=>{assert(!interrupt,'owner-interrupt-before-dispatch');const n='wire-'+plan.id+'-round-'+a.round+'.json',b=Buffer.from(JSON.stringify(a.body));assert.equal(sha(b),a.sha256);await exclusive(join(RUN,n),b);await save('dispatch-'+plan.id+'-round-'+a.round+'.json',{session:plan.id,round:a.round,manifestSha256:c.manifestSha256,body:info(n,b),reservedMicroUSD:plan.rounds[a.round-1].reservationMicroUSD,createdAt:new Date().toISOString(),costUntilReceipt:'unknown; do not retry'});console.log('  runda '+a.round+': dispatch unic, '+b.length+' bytes');},
    onRound:async a=>{known.push(a);await save('receipt-'+plan.id+'-round-'+a.round+'.json',{...a,session:plan.id,target:plan.target.key,manifestSha256:c.manifestSha256});console.log('  runda '+a.round+': '+(a.error??a.stopReason)+'; cost estimat '+(a.conservativeKnownUSD??'necunoscut'));},
    onTool:async a=>save('tool-'+plan.id+'-round-'+a.round+'.json',a)});}
   catch{r={target:plan.target.key,rounds:known,toolCalls:[],toolExecutions:null,sdkEvents:[],finalText:null,completeFinal:false,validation:{status:'not-measured',analysis:null},fatal:'local-session-or-save-failure',endpointCalls:calls,elapsedMs:null};}
   if(calls!==r.rounds.length)r.fatal='dispatch-receipt-mismatch';r.endpointCalls=calls;r.unreceiptedEndpointCalls=Math.max(0,calls-r.rounds.length);
   r.manifestSha256=c.manifestSha256;r.session=plan.id;await save('session-'+plan.id+'.json',r);receipts.push(r);
   if(r.fatal&&r.fatal!=='generation-cap-no-final'){stopped=r.fatal;break;}
  }
  const metered=receipts.flatMap(r=>r.rounds),completion={plannedSessions:6,attemptedSessions:receipts.length,endpointGenerations:receipts.reduce((n,r)=>n+r.endpointCalls,0),maximumEndpointGenerations:18,completeFinals:receipts.filter(r=>r.completeFinal).length,validJSONFinals:receipts.filter(r=>r.completeFinal&&r.validation.status==='valid').length,
   availableSections:receipts.filter(r=>r.completeFinal&&r.validation.status==='valid').reduce((n,r)=>n+SEMANTIC.filter(center=>r.parsed.sections[center].status==='available').length,0),plannedSections:36,
   toolExecutions:receipts.reduce((n,r)=>n+(r.toolExecutions??0),0),unknownToolExecutionSessions:receipts.filter(r=>r.toolExecutions===null).map(r=>r.session),knownEstimatedCostUSD:metered.filter(r=>r.conservativeKnownUSD!==null).reduce((n,r)=>n+r.conservativeKnownUSD,0),unknownCostRounds:metered.filter(r=>r.conservativeKnownUSD===null).map(r=>r.bodySha256),unreceiptedEndpointCalls:receipts.reduce((n,r)=>n+r.unreceiptedEndpointCalls,0),actualInvoiceUSD:null,
   stopped,elapsedMs:performance.now()-batchStart,semanticReview:'pending-offline-AI; no semantic success inferred',retry:false,nextRun:false,productScoresEnabled:false};
  await save('completion.json',completion);
  const refs=JSON.parse(c.files['references.json']);await save('review-after-run-blank.json',{...JSON.parse(c.files['review-blank.json']),manifestSha256:c.manifestSha256,
   cells:refs.map(ref=>{const key=ref.id.slice(0,ref.id.lastIndexOf(':')),r=receipts.find(r=>r.target===key),t=c.plans.find(p=>p.target.key===key).target,s=r?.parsed.sections[ref.center],text=r?.completeFinal&&r.validation.status==='valid'&&s?.status==='available'?s.fragments[0].text:null;
    return {id:ref.id,technicalAvailability:text!==null?'available':'technical-unavailable',originalText:text,sourceAnalysisSha256:r?.validation.analysis?sha(r.validation.analysis):null,fragments:s?.fragments??[],citationAudit:text===null?null:auditLiteralCitations(text,t.prefix),reference:ref,modelPolarity:null,verdictAgrees:null,explanationCorrect:null,evidenceRelevant:null,evidenceSufficient:null,actorAndSourceCorrect:null,chronologyCorrect:null,claims:[],note:null};})});
  return completion;
 }finally{
  process.off('SIGINT',onInterrupt);process.off('SIGTERM',onInterrupt);
  if(held){const l=await json(LOCK);assert.equal(l.token,token);await unlink(LOCK);}
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),get=n=>args.find(a=>a.startsWith(n+'='))?.slice(n.length+1);
 try{let r;if(args.includes('--prepare')){assert.equal(args.length,1);r=await prepare();}else if(args.includes('--offline-check')){assert.equal(args.length,1);r=await offlineCheck();}else if(args.includes('--paid-qa')){assert.equal(args.length,3);r=await paid({manifestSha256:get('--manifest-sha256'),approvedCapMicroUSD:Number(get('--approved-cap-micro-usd'))});}else{assert.equal(args.length,0);r=await status();}console.log(JSON.stringify(r,null,2));}
 catch(e){console.error('QA stopped: '+(/^[A-Za-z0-9_-]{1,120}$/u.test(e.message)?e.message:e.code??'offline-integrity-or-setup-failure'));process.exitCode=1;}
}
