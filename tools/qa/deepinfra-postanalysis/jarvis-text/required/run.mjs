// No inference during prepare/status/offline-check. Paid route requires owner
// approval of this exact manifest and cumulative cap, never a previous attempt.
import assert from 'node:assert/strict';
import {readFile,readdir,mkdir,open,unlink} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {loadRecorded,build as buildOptional,EXPECTED as OPTIONAL_SHA} from '../review-results.mjs';
import {RUN as OPTIONAL_RUN} from '../run.mjs';
import {INSTRUCTION,PROTOCOL,VERSION,PRIOR_CAP,makePlan,FIRST_CHOICE} from './contract.mjs';
import {runSession} from './session.mjs';
import {ENDPOINT,receiveAnthropic,bytes} from '../wire.mjs';
import {MODEL} from '../sdk-adapter.mjs';
import {TOOL_INSTRUCTION as OPTIONAL_INSTRUCTION} from '../source-tool.mjs';
import {SEMANTIC} from '../../full-eight-presentation.mjs';
import {auditLiteralCitations} from '../../literal-citations.mjs';
import {sha,LOCK} from '../../prepare-paired-details.mjs';
export const RUN=resolve('output/private-evaluation/2026-11-14-jarvis-text-required-qa-1');
const ROOT=resolve('output/private-evaluation'),HERE=dirname(fileURLToPath(import.meta.url)),execute=promisify(execFile);
const OWN=['README.md','contract.mjs','sdk.mjs','condition.mjs','session.mjs','run.mjs','test.mjs'];
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n'),json=async p=>JSON.parse(await readFile(p,'utf8')),info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
async function exclusive(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const save=(n,x)=>exclusive(join(RUN,n),pretty(x));
async function unconsumed(){try{await readFile(join(RUN,'attempt.json'));throw Error('attempt-consumed-do-not-relaunch');}catch(e){if(e.code!=='ENOENT')throw e;}}
async function ledger(held=null){
 try{const l=await json(LOCK);assert(held&&held===l.token,'another-qa-run-active');}catch(e){if(e.code!=='ENOENT')throw e;}
 const caps=[];for(const d of (await readdir(ROOT,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name)))if(d.isDirectory()&&join(ROOT,d.name)!==RUN){const p=join(ROOT,d.name,'attempt.json');try{const b=await readFile(p),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))caps.push({...info(p,b),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}}
 assert.equal(Math.max(...caps.map(c=>c.capMicroUSD)),PRIOR_CAP,'budget-ledger-needs-reconciliation');return caps;
}
export async function assemble(){
 const caps=await ledger(),old=await loadRecorded();assert.equal(old.manifestSha256,OPTIONAL_SHA);const sources=new Map(old.manifest.sources.map(s=>[s.path,s])),files={},put=(n,x)=>files[n]=pretty(x);
 const capture=async p=>{const b=await readFile(p);sources.set(resolve(p),info(resolve(p),b));return b;};
 for(const f of old.originalFiles)assert.equal(sha(await capture(join(OPTIONAL_RUN,f.path))),f.sha256);
 for(const p of OWN)await capture(join(HERE,p));
 for(const p of ['review-results.mjs','test-review-results.mjs'])await capture(join(HERE,'..',p));
 for(const p of ['summary.json','review-completed-ai.json','paired-cells.json','integrity.json','report.md'])files['optional/'+p]=await capture(join(OPTIONAL_RUN,'offline-report-1',p));
 const optionalReview=JSON.parse(files['optional/review-completed-ai.json']);assert(optionalReview.completed);assert.equal(optionalReview.manifestSha256,OPTIONAL_SHA);assert.equal(optionalReview.cells.length,36);
 const optionalSummary=JSON.parse(files['optional/summary.json']);assert.equal(optionalSummary.fullPlan.base.integral,28);assert.equal(optionalSummary.fullPlan.jarvis.integral,30);assert.equal(optionalSummary.execution.toolExecutions,0);
 const optionalIntegrity=JSON.parse(files['optional/integrity.json']);assert.deepEqual(optionalIntegrity.originalFiles,old.originalFiles);assert.equal(optionalIntegrity.newReviewSourceSha256,sha(await readFile(join(HERE,'../review-results.mjs'))));
 const reproduced=buildOptional(old);assert.deepEqual(optionalReview.cells,reproduced.candidate);assert.deepEqual(optionalSummary,reproduced.summary);
 const plans=[];
 for(const p of old.plans){
  const next=makePlan(p.baseBody,p.target,p.id);plans.push(next);files['base-request-'+p.id+'.json']=old.files['base-request-'+p.id+'.json'];files['request-'+p.id+'-round-1.json']=bytes(next.initialBody);
  files['candidate-system-'+p.id+'.txt']=Buffer.from(next.initialBody.system);files['user-'+p.id+'.txt']=Buffer.from(p.baseBody.messages[1].content);
  files['optional/session-'+p.id+'.json']=await capture(join(OPTIONAL_RUN,'session-'+p.id+'.json'));
  assert.equal(next.initialBody.messages[0].content,p.initialBody.messages[0].content);assert.equal(next.initialBody.system,p.baseBody.messages[0].content+INSTRUCTION);
  const delta={...next.initialBody};delete delta.tool_choice;delta.system=p.initialBody.system;assert.deepEqual(delta,p.initialBody,'unplanned-optional-arm-payload-difference');
 }
 for(const n of ['targets.json','references.json','events.json','baseline-responses.json','baseline-sections.json','baseline-claims.json','baseline-events.json','baseline-status.json','structural.json','reference-issue-notes.json','class-coverage.json','local-final-schema.json','source-inspection.json'])files[n]=old.files[n];
 files['optional-instruction.txt']=Buffer.from(OPTIONAL_INSTRUCTION);files['required-instruction.txt']=Buffer.from(INSTRUCTION);put('protocol.json',PROTOCOL);
 put('configuration-diff.json',{semanticSystemPrefixChanged:false,userTextChanged:false,modelChanged:false,parametersChanged:false,toolDefinitionChanged:false,finalSchemaChanged:false,validatorChanged:false,parserChanged:false,referenceChanged:false,transportEndpointChangedFromOptional:false,
  changes:[{field:'system operational suffix',old:OPTIONAL_INSTRUCTION,candidate:INSTRUCTION},{field:'tool_choice first generation ONLY',old:'omitted',candidate:FIRST_CHOICE}],
  sdk:'Pinned SDK unchanged. New SDK caller differs only in operational instruction. query options expose no tool-choice parameter; existing loopback guard adds it to the actual provider body. Following rounds omit it, no silent fallback.',
  baseComparatorCaveat:'As already declared in optional experiment, native Anthropic transport does NOT carry OpenAI response_format; minimal analysis is the same prompt/local-validator contract, not provider constrained decoding. This is not a clean causal tool-only ablation versus original direct base.'});
 put('compatibility.json',{checkedOn:'2026-11-14',status:'named-forcing-on-exact-provider-model-SDK-UNCONFIRMED',endpoint:ENDPOINT,model:MODEL,requestedFirstToolChoice:FIRST_CHOICE,
  providerDocumentation:[{url:'https://docs.deepinfra.com/api-reference/chat-completions/anthropic-messages',finding:'Anthropic endpoint documents tool_choice as object|null; no per-model named-mode guarantee or enumerated nested fields in retrieved reference.'},{url:'https://docs.deepinfra.com/api-reference/chat-completions/openai-chat-completions',finding:'Different endpoint explicitly describes required/named choice. Not used as proof about native Anthropic.'},{url:'https://docs.deepinfra.com/chat/tool-calling',finding:'Feature table explicitly lists auto/none; does not independently confirm named enforcement for Llama on native Anthropic.'},{url:'https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo/api',finding:'Exact model advertises function calling,131072 context,standard price0.10USD/M input and0.32USD/M output; tool definition accepted in prior six calls, but no real tool_use emitted.'}],
  SDK:{version:'0.3.220',typescriptDefinition:'@anthropic-ai/sdk/resources/messages/messages.d.ts defines ToolChoiceTool={type:tool,name:string}; Agent SDK query options do not expose tool_choice/toolChoice. This is not a provider support guarantee.',tested:'Required block, first-only field injection,actual SDK+MCP loop,source-result return,3-round cap and off-condition final behavior tested against LOCAL fixtures only.'},
  paidVerification:'First real target request tests requested named mode within this same six-session manifest. No extra compatibility call. A rejection stops all; ignoring it/direct final fails that session condition without repetition. One successful trace demonstrates this execution, not universal forced decoding.'});
 const refs=JSON.parse(files['references.json']);assert.equal(refs.length,36);
 put('review-blank.json',{version:VERSION,completed:false,provenance:'Same-assistant AI review with fixed references visible after inference; no new human-independent gold. Preserve existing base/optional judgments.',
  cells:refs.map(r=>({id:r.id,conditionEligible:null,rawAvailability:null,modelPolarity:null,verdictAgrees:null,explanationCorrect:null,evidenceRelevant:null,evidenceSufficient:null,actorAndSourceCorrect:null,chronologyCorrect:null,unsupportedClaims:[],falseAbsence:null,referenceDisputed:r.referenceBoundary===true,note:null})),
  toolUse:plans.map(p=>({target:p.target.key,executed:null,returnedIds:[],deliveredIds:[],requiredCoverage:null,claimsSupportedByReturnedSource:[],claimsUsingUnconsultedHistory:[],correctUseOfReturnedInformation:null,note:null})),
  reporting:'Do not give credit merely for tool use. Compare all36 planned cells and common condition-eligible availability; preserve raw direct answers in a separate off-condition diagnostic. Report semantic failures even after successful consultation. No manual text boundary passed off as automatic parser availability.'});
 const reservation=plans.reduce((n,p)=>n+p.reservationMicroUSD,0),cap=PRIOR_CAP+reservation;
 files['preparation.md']=Buffer.from(['# Jarvis — consultare obligatorie a sursei, QA separat','',
  '**Pregătit,0 apeluri plătite.**6 ținte existente,3RO/3EN,36 celule. Reperele direct Llama și Jarvis opțional sunt salvate și NU se relansează.23 comportamente prezente,5 importante; material cunoscut, referințe AI.','',
  '## Schimbările exacte','',PROTOCOL.changes,'',
  'Blocul opțional este în optional-instruction.txt. Blocul nou, integral:','', '```text',INSTRUCTION,'```','',
  'Prima cerere adaugă `tool_choice`:','', '```json',JSON.stringify(FIRST_CHOICE,null,2),'```','',
  'Ulterior câmpul este omis, ca în reperul opțional; altfel am forța din nou unealta în locul analizei finale. Nu schimbăm schema uneltei, JSON-ul analysis, rubricile, eșantioanele sau parametrii. configuration-diff.json este verificată offline, fără referințe în payload.','',
  '## Suportul forțării: ce știm și ce NU știm','',PROTOCOL.compatibility,'',
  'Nu afirmăm compatibilitate doar pentru că furnizorul a acceptat definiția uneltei. Solicitarea modului numit este experimentală și face parte explicit din corpul aprobat. Nicio probă plătită separată, nicio înlocuire automată cu auto sau cu endpointul OpenAI. Acceptare HTTP nu înseamnă că forțarea a fost aplicată.','',
  '## Condiția experimentală, nu credit semantic','',PROTOCOL.condition,'',PROTOCOL.eligibility,'',PROTOCOL.access,'',
  'B+A se determină numai din ținta aplicației, fără referințe. Necesitatea unui alt mesaj istoric și relevanța lui rămân relectură semantică, nu o regulă ascunsă bazată pe gold. Păstrăm ID-urile cerute, rezultatul exact, ID-ul tool_use, runda în care tool_result a fost transmis și hashul cererii, apoi finalul ulterior. Nu putem demonstra numai din această urmă cum a raționat intern modelul.','',
  '|Sesiune|Țintă|Limbă|B+A obligatorii|Bytes prima cerere|Rezervă3runde,microUSD|SHA256 inițial|','|---|---|---|---|---:|---:|---|',
  ...plans.map(p=>`|${p.id}|${p.target.key}|${p.target.language}|${[...p.target.B,...p.target.A].join(',')}|${bytes(p.initialBody).length}|${p.reservationMicroUSD}|${p.initialBodySha256}|`),'',
  '## Limite și rezervă','',PROTOCOL.sequence,'',PROTOCOL.limits,'',PROTOCOL.stops,'',
  'Rezervarea pentru TOATE cele18 generații: **'+(reservation/1e6).toFixed(6)+'USD**. Plafon conservator anterior **'+(PRIOR_CAP/1e6).toFixed(6)+'USD**; plafon cumulat necesar **'+(cap/1e6).toFixed(6)+'USD**. Rezerva veche nu este eliberată automat doar pentru că factura estimată a fost mică.','',PROTOCOL.budget,'',
  'Corpurile inițiale sunt exacte și hashate. Corpurile2/3 sunt adaptive după răspunsul real și rezultatul MCP; constructorul,plafoanele și verificarea istoricului sunt înghețate, iar corpul exact și hashul se salvează înainte de fiecare trimitere. Nu inventăm hashuri pentru răspunsuri viitoare.','',
  '## Evaluare fixată înaintea predicțiilor','',PROTOCOL.evaluation,'',PROTOCOL.decision,'',
  'Baza directă păstrată:32/36 verdicte,28/36 integral,19/23 comportamente integral,5/5 importante. Opțional:32/36,30/36,18/23,4/5. Acestea rămân istorice, nu etichete de introdus în prompt. Noile răspunsuri nu vor fi corectate/filtrate după referințe.','',
  'Acoperire limitată: nu există Reflecție pozitivă EN sau counter la Claritate/Continuitate/Reflecție în acest subset; controalele de abținere nu demonstrează aceste capacități. class-coverage.json păstrează inventarul exact. Cele6 contribuții provin din3 conversații fictive și nu sunt6 situații independente.','',
  'review-blank.json este fixată și necompletată. După probă se creează local review-after-run-blank.json cu textul nemodificat, starea condiției și citarea; judecățile semantice rămân goale pentru relectură. Absența sursei nu devine abținere, iar comportamentele greșite după consultare rămân în numitori.','',PROTOCOL.product,''].join('\n'));
 const manifest={version:VERSION,state:'prepared-owner-budget-approval-required',qaOnly:true,paidCalls:0,model:MODEL,endpoint:ENDPOINT,anthropicVersion:'2023-06-01',parentOptionalManifestSha256:OPTIONAL_SHA,
  sessions:6,maximumEndpointGenerations:18,maximumToolExecutions:12,retries:0,fallback:false,serial:true,firstChoice:FIRST_CHOICE,namedForcingCompatibility:'UNCONFIRMED-real-execution-required',
  scope:{targets:6,RO:3,EN:3,plannedNewSemanticCells:36,presentBehaviors:23,important:5,historicalComparators:2,reusedReplies:12,allAlreadyInspectedDevelopment:true,AIReferences:true},
  limits:{providerRoundMs:{headers:360000,body:30000,save:10000,total:410000},sessionMaximumMs:1260000,batchMaximumMs:7580000,responseMaximumBytes:1048576,toolResultMaximumBytes:8192,sdkWireMaximumBytes:98304},
  sessionsPlan:plans.map(p=>({id:p.id,target:p.target.key,language:p.target.language,author:p.target.author,A:p.target.A,B:p.target.B,eligibleIds:p.target.eligible_ids,baseRequest:info('base-request-'+p.id+'.json',files['base-request-'+p.id+'.json']),initialBody:info('request-'+p.id+'-round-1.json',files['request-'+p.id+'-round-1.json']),rounds:p.rounds,reservationMicroUSD:p.reservationMicroUSD})),
  budgetMicroUSD:{priorReserved:PRIOR_CAP,requestedReservation:reservation,requestedCumulativeCap:cap,retainAllOldReservations:true,previousAttemptCaps:caps},
  sources:[...sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),artifacts:Object.entries(files).map(([n,b])=>info(n,b)),appIntegration:false,deploy:false,productScoresEnabled:false};
 return {manifest,files,plans};
}
export async function offlineCheck(){
 const testedSources=await Promise.all(OWN.map(async n=>{const p=join(HERE,n);return info(p,await readFile(p));}));
 const r=await execute(process.execPath,['--test','--test-reporter=spec',join(HERE,'test.mjs'),join(HERE,'../test-review-results.mjs'),join(HERE,'../../test-full-eight-parser-v3.mjs'),resolve('functions/test/deepinfra_postanalysis.test.mjs'),join(HERE,'../../test.mjs')],{cwd:resolve('.'),encoding:'utf8',maxBuffer:2*1024*1024,timeout:120000});
 const proof={version:'required-source-offline-proof-1',exitCode:0,createdAt:new Date().toISOString(),paidCalls:0,modelCalls:0,provider:'deterministic LOCAL fixture only',testedSources,stdout:r.stdout,stderr:r.stderr};await mkdir(join(HERE,'../workspace'),{recursive:true});const p=join(HERE,'../workspace','required-verification-'+Date.now()+'.json');await exclusive(p,pretty(proof));return {proof:p,...proof};
}
export async function prepare(){
 const checks=(await readdir(join(HERE,'../workspace'))).filter(n=>/^required-verification-\d+\.json$/u.test(n)).sort();assert(checks.length,'offline-proof-required');const proofPath=join(HERE,'../workspace',checks.at(-1)),proofBytes=await readFile(proofPath),proof=JSON.parse(proofBytes);assert.equal(proof.exitCode,0);assert.equal(proof.paidCalls,0);assert.equal(proof.modelCalls,0);for(const f of proof.testedSources)assert.equal(sha(await readFile(f.path)),f.sha256,'offline-proof-stale');
 const c=await assemble();c.files['offline-verification.json']=proofBytes;c.manifest.artifacts.push(info('offline-verification.json',proofBytes));c.manifest.sources.push(info(proofPath,proofBytes));
 await mkdir(RUN,{recursive:true});assert.equal((await readdir(RUN)).length,0,'preparation-directory-not-empty');for(const [n,b]of Object.entries(c.files)){await mkdir(dirname(join(RUN,n)),{recursive:true});await exclusive(join(RUN,n),b);}await save('manifest.json',c.manifest);return status();
}
export async function frozen({beforeRun=false,held=null}={}){
 const mb=await readFile(join(RUN,'manifest.json')),manifest=JSON.parse(mb),files={};assert.equal(manifest.version,VERSION);assert.equal(manifest.model,MODEL);assert.equal(manifest.endpoint,ENDPOINT);assert.equal(manifest.parentOptionalManifestSha256,OPTIONAL_SHA);assert.deepEqual(manifest.firstChoice,FIRST_CHOICE);
 for(const f of manifest.sources){const b=await readFile(f.path);assert.equal(b.length,f.bytes);assert.equal(sha(b),f.sha256,'source-sha-changed');}
 for(const f of manifest.artifacts){const b=await readFile(join(RUN,f.path));assert.equal(b.length,f.bytes);assert.equal(sha(b),f.sha256,'artifact-sha-changed');files[f.path]=b;}
 const targets=JSON.parse(files['targets.json']),plans=manifest.sessionsPlan.map(q=>{const p=makePlan(JSON.parse(files[q.baseRequest.path]),targets.find(t=>t.key===q.target),q.id);assert.equal(p.initialBodySha256,q.initialBody.sha256);assert.deepEqual(p.rounds,q.rounds);assert.equal(p.reservationMicroUSD,q.reservationMicroUSD);return p;});assert.equal(plans.length,6);assert.equal(plans.reduce((n,p)=>n+p.reservationMicroUSD,0),manifest.budgetMicroUSD.requestedReservation);
 if(beforeRun){await unconsumed();assert.deepEqual(await ledger(held),manifest.budgetMicroUSD.previousAttemptCaps,'budget-ledger-changed');}return {manifest,manifestSha256:sha(mb),files,plans};
}
export async function status(){const c=await frozen();let consumed=false;try{await unconsumed();}catch(e){if(e.message!=='attempt-consumed-do-not-relaunch')throw e;consumed=true;}return {status:consumed?'attempt-consumed-no-rerun':'ready-owner-approval-required',paidCallsStartedByThisCommand:0,manifest:join(RUN,'manifest.json'),manifestSha256:c.manifestSha256,sessions:6,maximumEndpointGenerations:18,reservationMicroUSD:c.manifest.budgetMicroUSD.requestedReservation,cumulativeCapMicroUSD:c.manifest.budgetMicroUSD.requestedCumulativeCap,compatibility:c.manifest.namedForcingCompatibility};}
export async function reviewSheet(c,receipts){
 const refs=JSON.parse(c.files['references.json']);await save('review-after-run-blank.json',{...JSON.parse(c.files['review-blank.json']),manifestSha256:c.manifestSha256,
  cells:refs.map(ref=>{const target=ref.id.slice(0,ref.id.lastIndexOf(':')),r=receipts.find(r=>r.target===target),p=c.plans.find(p=>p.target.key===target),s=r?.parsed?.sections[ref.center],text=r?.completeFinal&&r.validation.status==='valid'&&s?.status==='available'?s.fragments[0].text:null;
   return {id:ref.id,target,reference:ref,conditionEligible:r?.usableMechanismAnalysis===true,condition:r?.condition??null,rawAvailability:text===null?'technical-unavailable':'available',eligibleAvailability:text!==null&&r?.usableMechanismAnalysis?'available':'condition-or-technical-unavailable',originalText:text,sourceAnalysisSha256:r?.validation.analysis?sha(r.validation.analysis):null,fragments:s?.fragments??[],citationAudit:text===null?null:auditLiteralCitations(text,p.target.prefix),modelPolarity:null,verdictAgrees:null,explanationCorrect:null,evidenceRelevant:null,evidenceSufficient:null,actorAndSourceCorrect:null,chronologyCorrect:null,unsupportedClaims:[],note:null};})});
}
export async function paid({manifestSha256,approvedCapMicroUSD}){
 const c=await frozen({beforeRun:true});assert.equal(manifestSha256,c.manifestSha256,'exact-owner-manifest-sha-required');assert.equal(approvedCapMicroUSD,c.manifest.budgetMicroUSD.requestedCumulativeCap,'exact-owner-cap-required');
 const key=process.env.DEEPINFRA_QA_TOKEN??process.env.DEEPINFRA_API_KEY;assert(typeof key==='string'&&key.length>=16&&!/[\r\n]/u.test(key),'setup-key-missing-or-invalid-in-this-process');
 const token=randomUUID(),receipts=[];let held=false,interrupt=false,stopped=null;const onInterrupt=()=>{interrupt=true;console.error('Stop requested: no new sends. Current paid request may still take its bounded wait; do not relaunch.');};process.on('SIGINT',onInterrupt);process.on('SIGTERM',onInterrupt);
 try{
  await exclusive(LOCK,pretty({token,run:RUN,createdAt:new Date().toISOString()}));held=true;await frozen({beforeRun:true,held:token});await save('attempt.json',{version:VERSION,createdAt:new Date().toISOString(),manifestSha256:c.manifestSha256,capMicroUSD:approvedCapMicroUSD,reservedMicroUSD:c.manifest.budgetMicroUSD.requestedReservation,previousReservedMicroUSD:PRIOR_CAP,sessions:6,maximumEndpointGenerations:18,noRetry:true,consumed:true});
  const start=performance.now();
  for(const p of c.plans){
   if(interrupt){stopped='owner-interrupt-before-next-session';break;}if(performance.now()-start+c.manifest.limits.sessionMaximumMs>c.manifest.limits.batchMaximumMs){stopped='batch-deadline';break;}
   console.log(p.id+'/06 — '+p.target.key+'; consultare obligatorie, maximum3 generații.');let calls=0,known=[],r;
   try{r=await runSession(p,key,{workspace:join(HERE,'../workspace','required-paid-'+token+'-'+p.id),
    send:async(body,secret,options)=>{assert(!interrupt,'owner-interrupt-before-dispatch');calls++;return receiveAnthropic(body,secret,options);},
    onAttempt:async a=>{assert(!interrupt,'owner-interrupt-before-dispatch');const name='wire-'+p.id+'-round-'+a.round+'.json',b=bytes(a.body);assert.equal(sha(b),a.sha256);await exclusive(join(RUN,name),b);await save('dispatch-'+p.id+'-round-'+a.round+'.json',{session:p.id,round:a.round,manifestSha256:c.manifestSha256,body:info(name,b),reservedMicroUSD:p.rounds[a.round-1].reservationMicroUSD,createdAt:new Date().toISOString(),costUntilReceipt:'unknown; never retry'});console.log('  runda '+a.round+': dispatch unic, '+b.length+' bytes');},
    onRound:async a=>{known.push(a);await save('receipt-'+p.id+'-round-'+a.round+'.json',{...a,session:p.id,target:p.target.key,manifestSha256:c.manifestSha256});console.log('  runda '+a.round+': '+(a.error??a.stopReason)+'; cost estimat '+(a.conservativeKnownUSD??'necunoscut'));},
    onTool:async a=>{await save('tool-'+p.id+'-round-'+a.round+'.json',a);console.log('  sursă: '+(a.result.isError?'EROARE':a.ids.join(',')));}});}
   catch{r={target:p.target.key,rounds:known,toolCalls:[],toolExecutions:null,sdkEvents:[],finalText:null,completeFinal:false,validation:{status:'not-measured',analysis:null},condition:{met:false,reasons:['local-session-or-save-failure']},usableMechanismAnalysis:false,fatal:'local-session-or-save-failure',endpointCalls:calls,elapsedMs:null};}
   if(calls!==r.rounds.length)r.fatal='dispatch-receipt-mismatch';r.endpointCalls=calls;r.unreceiptedEndpointCalls=Math.max(0,calls-r.rounds.length);r.manifestSha256=c.manifestSha256;r.session=p.id;await save('session-'+p.id+'.json',r);receipts.push(r);
   console.log('  condiția consultării: '+(r.condition.met?'ÎNDEPLINITĂ':'EȘEC — fără relansare'));
   if(r.fatal&&r.fatal!=='generation-cap-no-final'){stopped=r.fatal;break;}
  }
  const all=receipts.flatMap(r=>r.rounds),sectionCount=eligible=>receipts.filter(r=>r.completeFinal&&r.validation.status==='valid'&&(!eligible||r.usableMechanismAnalysis)).reduce((n,r)=>n+SEMANTIC.filter(center=>r.parsed.sections[center].status==='available').length,0),completion={plannedSessions:6,attemptedSessions:receipts.length,endpointGenerations:receipts.reduce((n,r)=>n+r.endpointCalls,0),maximumEndpointGenerations:18,completeFinals:receipts.filter(r=>r.completeFinal).length,validJSONFinals:receipts.filter(r=>r.completeFinal&&r.validation.status==='valid').length,conditionMetSessions:receipts.filter(r=>r.condition.met).length,eligibleMechanismFinals:receipts.filter(r=>r.usableMechanismAnalysis).length,rawAvailableSections:sectionCount(false),conditionEligibleSections:sectionCount(true),plannedSections:36,
   toolExecutions:receipts.reduce((n,r)=>n+(r.toolExecutions??0),0),unknownToolExecutionSessions:receipts.filter(r=>r.toolExecutions===null).map(r=>r.session),knownEstimatedCostUSD:all.filter(r=>r.conservativeKnownUSD!==null).reduce((n,r)=>n+r.conservativeKnownUSD,0),unknownCostRounds:all.filter(r=>r.conservativeKnownUSD===null).map(r=>r.bodySha256),unreceiptedEndpointCalls:receipts.reduce((n,r)=>n+r.unreceiptedEndpointCalls,0),actualInvoiceUSD:null,stopped,elapsedMs:performance.now()-start,semanticReview:'pending-offline-AI; no credit inferred from consultation',retry:false,nextRun:false,productScoresEnabled:false};
  await save('completion.json',completion);await reviewSheet(c,receipts);return completion;
 }finally{process.off('SIGINT',onInterrupt);process.off('SIGTERM',onInterrupt);if(held){const l=await json(LOCK);assert.equal(l.token,token);await unlink(LOCK);}}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),get=n=>args.find(a=>a.startsWith(n+'='))?.slice(n.length+1);
 try{let r;if(args.includes('--prepare')){assert.equal(args.length,1);r=await prepare();}else if(args.includes('--offline-check')){assert.equal(args.length,1);r=await offlineCheck();}else if(args.includes('--paid-qa')){assert.equal(args.length,3);r=await paid({manifestSha256:get('--manifest-sha256'),approvedCapMicroUSD:Number(get('--approved-cap-micro-usd'))});}else{assert.equal(args.length,0);r=await status();}console.log(JSON.stringify(r,null,2));}
 catch(e){console.error('QA stopped: '+(/^[A-Za-z0-9_-]{1,120}$/u.test(e.message)?e.message:e.code??'offline-integrity-or-setup-failure'));process.exitCode=1;}
}
