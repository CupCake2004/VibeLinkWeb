// Preparation is offline. Only the exact owner-approved CLI dispatches paid fictional QA.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha,LOCK} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {assessFree} from './probe-free-explanation.mjs';
import {LIMITS} from './probe-terminal-ceiling.mjs';
import {SCHEMA} from './probe-minimal-analysis.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';
import {KNOWN,newFixtures,structuralFor,IMPORTANT,SEQUENCES} from './ca-comparison-fixtures.mjs';
import {LLAMA,QWEN,ARMS,MAX_OUTPUT,CA_SCHEMA,CA_OPENING,CA_SCOPE,CA_TASK,PROTOCOL,baseInput,caBody,decode} from './ca-comparison-contract.mjs';
import {records,blankReview,presentation,previewMarkdown,evaluate} from './ca-comparison-review.mjs';

const SELF=fileURLToPath(import.meta.url),HERE=dirname(SELF),ROOT=resolve('output/private-evaluation');
export const RUN=join(ROOT,'2026-11-13-postanalysis-ca-three-arm-1');
export const PRIOR_CAP=2249964,ENDPOINT='https://api.deepinfra.com/v1/openai/chat/completions';
export const RATES={ [LLAMA]:{input:.10,output:.32,context:131072},[QWEN]:{input:.09,output:.55,context:262144} };
const MAX_BYTES=1048576,CALLS=32,TOTAL_MS=CALLS*LIMITS.total+20000;
export const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n'),info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
const json=async p=>JSON.parse(await readFile(p,'utf8'));
export const reserve=(model,input,output)=>Math.ceil((input*Math.round(RATES[model].input*100)+output*Math.round(RATES[model].output*100))*125/10000);
async function exclusive(path,b){const f=await open(path,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const save=(name,x)=>exclusive(join(RUN,name),pretty(x));

export async function ledger(held=null){
 try{const l=await json(LOCK);assert(held&&l.token===held,'another-qa-run-active');}catch(e){if(e.code!=='ENOENT')throw e;}
 const caps=[];
 for(const d of (await readdir(ROOT,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name)))if(d.isDirectory()&&join(ROOT,d.name)!==RUN){
  const p=join(ROOT,d.name,'attempt.json');try{const b=await readFile(p),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))caps.push({...info(p,b),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 assert.equal(Math.max(...caps.map(a=>a.capMicroUSD)),PRIOR_CAP,'shared-budget-needs-reconciliation');return caps;
}
export function assess(outcome,q,key){
 const r=assessFree(outcome,q,q.model,key),rate=RATES[q.model];
 // Preserve known usage and provider estimate even when the envelope/model/output is rejected.
 if(r.usage){r.conservativeCostMicroUSD=Math.ceil(Math.max(r.usage.input*rate.input+r.usage.output*rate.output,(r.providerEstimatedCostUSD??0)*1e6));
  r.outsideReservation=r.usage.input>q.inputGuard||r.usage.output>q.outputMaximum||r.conservativeCostMicroUSD>q.reservationMicroUSD;}
 return r;
}
async function overlapCheck(fresh,load){
 const texts=[],walk=v=>{if(!v||typeof v!=='object')return;if(typeof v.text==='string')texts.push(v.text);for(const x of Object.values(v))if(x&&typeof x==='object')walk(x);};
 const sources=[];
 for(const d of (await readdir(ROOT,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name)))if(d.isDirectory()&&join(ROOT,d.name)!==RUN){
  const p=join(ROOT,d.name,'conversations.json');try{const b=await load(p);walk(JSON.parse(b));sources.push(info(p,b));}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 const normalize=t=>t.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[],ngrams=t=>{const w=normalize(t);return w.length>=12?Array.from({length:w.length-11},(_,i)=>w.slice(i,i+12).join(' ')):[];};
 const old=new Set(texts.flatMap(ngrams)),conflicts=[];
 for(const c of fresh)for(const m of c.sourceMessages){const found=ngrams(m.text).filter(n=>old.has(n));if(found.length)conflicts.push({conversationId:c.id,messageId:m.id,sharedTwelveWordSpans:found});}
 assert.equal(conflicts.length,0,'new-family-overlap-needs-review');
 return {version:'preprediction-new-family-overlap-1',sources: sources.map(s=>s.path),existingTextEntries:texts.length,conflicts,
  scope:'Exact normalized contiguous 12-word overlap against existing conversations.json corpus files; no prediction/review inputs. Different new RO/EN scenes and unique family IDs manually checked before outputs. NOT proof of absence of every semantic paraphrase, unseen material or model pretraining exposure.'};
}
async function sourceClosure(path,load,visited=new Set()){
 path=resolve(path);if(visited.has(path))return;visited.add(path);const b=await load(path),text=b.toString('utf8');
 const links=[...text.matchAll(/(?:from\s*|import\s*|require\(\s*)['"](\.[^'"]+)['"]/gu)].map(x=>x[1]);
 for(const p of links)if(/\.(mjs|js|json)$/u.test(p))await sourceClosure(resolve(dirname(path),p),load,visited);
}
export async function assemble(){
 const caps=await ledger(),sources=new Map(),files={},load=async p=>{const b=await readFile(p);sources.set(resolve(p),info(resolve(p),b));return b;};
 const conversations=[],references=[],baseline=[],identities=[];let template,task;
 for(const s of KNOWN){
  const dir=join(ROOT,s.run),mb=await load(join(dir,'manifest.json'));assert.equal(sha(mb),s.manifestSha256);const m=JSON.parse(mb);assert.equal(m.endpoint,ENDPOINT);
  const oldObj=async n=>{const b=await load(join(dir,n)),pin=m.artifacts.find(x=>x.path===n);assert(pin);assert.equal(sha(b),pin.sha256,'known-artifact-changed');return JSON.parse(b);};
  const original=(await oldObj('conversations.json')).find(c=>c.id===s.id);assert(original?.closed);const c={...original,cohort:'known'};conversations.push(c);
  references.push(...(await oldObj('references.json')).filter(r=>r.conversationId===s.id));
  const own=m.requests.filter(q=>q.conversationId===s.id&&(!q.arm||q.arm==='base')).sort((a,b)=>a.ordinal-b.ordinal);assert.equal(own.length,c.messages.length);
  if(task===undefined)task=(await load(join(dir,'task.txt'))).toString('utf8');
  for(const q of own){
   const b=await load(join(dir,q.body.path));assert.equal(sha(b),q.body.sha256);const body=JSON.parse(b),rb=await load(join(dir,'result-'+q.id+'.json')),r=JSON.parse(rb),t=c.targets.find(t=>t.key===q.target);
   assert(t);assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,s.manifestSha256);assert(r.completeReply&&r.usableAnalysis);assert.equal(r.finishReason,'stop');
   assert.equal(JSON.parse(r.rawEnvelope).choices[0].message.content,r.reply);assert.equal(JSON.parse(r.reply).analysis,r.analysis);
   assert.equal((await load(join(dir,'analysis-'+q.id+'.txt'))).toString('utf8'),r.analysis);assert.equal((await load(join(dir,'reply-'+q.id+'.txt'))).toString('utf8'),r.reply);
   assert.equal(body.model,LLAMA);assert.deepEqual(body.response_format.json_schema.schema,SCHEMA);assert.equal(body.temperature,0);assert.equal(body.top_p,1);assert.equal(body.max_tokens,2304);
   if(!template)template=body;assert.deepEqual({...body,messages:template.messages},template,'base-configuration-drift');assert.equal(body.messages[0].content,template.messages[0].content);
   assert.equal(body.messages[1].content.split('</conversatie>\n\n').at(-1),task,'base-task-not-identical');
   assert.equal(body.messages[1].content,baseInput(c,t,task),'base-formatter-not-exact');
   const rebuilt={...template,messages:[template.messages[0],{role:'user',content:baseInput(c,t,task)}]};assert.deepEqual(Buffer.from(JSON.stringify(rebuilt)),b,'base-request-bytes-not-exact');
   baseline.push({conversationId:c.id,target:t.key,participant:t.author,source:{historical:true,directory:dir,request:q.id,requestSha256:sha(b),receiptSha256:sha(rb),manifestSha256:s.manifestSha256,
    elapsedMs:r.transport.timing?.elapsedMs??null,usage:r.usage,providerEstimatedCostUSD:r.providerEstimatedCostUSD,actualInvoiceUSD:null},decoded:decode(body,r.reply,c,t)});
  }
  identities.push({conversationId:c.id,sourceDirectory:dir,sourceManifestSha256:s.manifestSha256,reusedReplies:own.length,newBaseCalls:0});
 }
 assert.equal(baseline.length,18);
 const fresh=newFixtures();conversations.push(...fresh.conversations);references.push(...fresh.references);assert.equal(conversations.length,4);assert.equal(references.length,252);
 const overlap=await overlapCheck(fresh.conversations,load),structural=conversations.flatMap(structuralFor);
 const events=references.filter(r=>r.label!=='abstain').map(r=>({...r,participant:r.author,cohort:conversations.find(c=>c.id===r.conversationId).cohort,important:IMPORTANT[r.conversationId].includes(r.targetId+':'+r.center)}));
 const sequences=SEQUENCES.map(([conversationId,messageIds,expected],i)=>({id:'sequence-'+(i+1),conversationId,messageIds,expected,language:conversations.find(c=>c.id===conversationId).language,
  cohort:conversations.find(c=>c.id===conversationId).cohort,provenance:'AI reference, fixed before these provider predictions, not included in payload'}));
 const requests=[];
 const add=(arm,c,t=null)=>{
  const body=arm==='base'?{...structuredClone(template),messages:[structuredClone(template.messages[0]),{role:'user',content:baseInput(c,t,task)}]}:caBody(template,c,arm),b=Buffer.from(JSON.stringify(body));
  const id=String(requests.length+1).padStart(2,'0'),path='request-'+id+'.json',inputGuard=b.length+4096;assert(inputGuard+body.max_tokens<=RATES[body.model].context,'full-input-output-guard-does-not-fit-no-truncation');files[path]=b;
  requests.push({id,arm,conversationId:c.id,cohort:c.cohort,model:body.model,inputLanguage:c.language,outputLanguage:'ro',target:t?.key??null,author:t?.author??null,
   visibleMessages:t?.eligible_ids??c.messages.map(m=>m.id),body:info(path,b),inputGuard,outputMaximum:body.max_tokens,reservationMicroUSD:reserve(body.model,inputGuard,body.max_tokens)});
 };
 // CA order is balanced two-first/two-second per model; base conversations straddle CA calls in the new cohorts.
 add('ca-llama',conversations[0]);add('ca-qwen',conversations[0]);add('ca-qwen',conversations[1]);add('ca-llama',conversations[1]);
 for(const t of fresh.conversations[0].targets)add('base',fresh.conversations[0],t);
 add('ca-llama',fresh.conversations[0]);add('ca-qwen',fresh.conversations[0]);add('ca-qwen',fresh.conversations[1]);add('ca-llama',fresh.conversations[1]);
 for(const t of fresh.conversations[1].targets)add('base',fresh.conversations[1],t);
 assert.equal(requests.length,CALLS);assert.equal(requests.filter(q=>q.arm==='base').length,24);for(const arm of ARMS.slice(1))assert.equal(requests.filter(q=>q.arm===arm).length,4);
 const put=(n,x)=>files[n]=pretty(x);
 put('conversations.json',conversations);put('references.json',references);put('events.json',events);put('sequences.json',sequences);put('baseline-reused.json',baseline);put('structural.json',structural);put('overlap-check.json',overlap);put('protocol.json',PROTOCOL);
 files['base-system.txt']=Buffer.from(template.messages[0].content);files['base-task.txt']=Buffer.from(task);files['ca-system.txt']=Buffer.from(JSON.parse(files['request-01.json']).messages[0].content);files['ca-task.txt']=Buffer.from(CA_TASK);put('ca-response-format.json',JSON.parse(files['request-01.json']).response_format);
 const inventory=conversations.flatMap(c=>SEMANTIC.map(center=>({conversationId:c.id,cohort:c.cohort,language:c.language,center,contributions:c.messages.length,
  classes:Object.fromEntries(['support','counter','abstain'].map(label=>[label,references.filter(r=>r.conversationId===c.id&&r.center===center&&r.label===label).length])),
  disputed:references.filter(r=>r.conversationId===c.id&&r.center===center&&r.referenceBoundary).map(r=>r.id),important:events.filter(e=>e.conversationId===c.id&&e.center===center&&e.important).length})));
 put('reference-inventory.json',inventory);put('disputes.json',references.filter(r=>r.referenceBoundary));
 const classCoverage=['ro','en'].flatMap(language=>SEMANTIC.map(center=>({language,center,classes:Object.fromEntries(['support','counter','abstain'].map(label=>[label,references.filter(r=>r.language===language&&r.center===center&&r.label===label).length]))})));
 put('class-coverage.json',classCoverage);
 const historicGaps=baseline.flatMap(b=>b.decoded.sections.filter(s=>s.text===null).map(s=>({target:b.target,center:s.center,status:s.status})));
 const diff={base:{sourceBodies:baseline.map(b=>b.source),systemSha256:sha(template.messages[0].content),responseFormatSha256:sha(JSON.stringify(template.response_format)),settings:Object.fromEntries(Object.entries(template).filter(([k])=>k!=='messages'&&k!=='response_format')),userFormatter:'exact original byte comparison for all18 reused requests'},
  ca:{replaceSystemLines:{before:template.messages[0].content.split('\n').slice(0,2),after:[CA_OPENING,CA_SCOPE]},remainingSystemLinesByteIdentical:true,userTask:{before:task,after:CA_TASK},schema:{before:template.response_format,after:JSON.parse(files['request-01.json']).response_format},max_tokens:{before:template.max_tokens,after:MAX_OUTPUT}},
  llamaToQwen:{model:[LLAMA,QWEN],temperature:[0,.7],top_p:[1,.8],top_k:['absent',20],min_p:['absent',0],sameCandidateMessagesAndSchema:true,thinkingParameters:false},causalLimit:PROTOCOL.configurations};put('exact-configuration-diff.json',diff);
 const measurements=conversations.map(c=>{let envelope=Object.fromEntries(['P1','P2'].map(p=>[p,Object.fromEntries(SEMANTIC.map(center=>{const own=baseline.filter(b=>b.participant===p).flatMap(b=>b.decoded.sections.filter(s=>s.center===center&&s.text));const longest=own.sort((a,b)=>Buffer.byteLength(b.text)-Buffer.byteLength(a.text))[0];assert(longest);return[center,longest.text];}))]));
  const observedTwelveSectionBytes=Buffer.byteLength(JSON.stringify(envelope)),planningBytes=Math.ceil(observedTwelveSectionBytes*2)+512;assert(planningBytes<=MAX_OUTPUT,'planning-envelope-exceeds-output-cap');
  return {conversationId:c.id,messages:c.messages.length,characters:c.sourceMessages.reduce((n,m)=>n+m.text.length,0),candidateSections:12,outputMaximum:MAX_OUTPUT,observedTwelveSectionBytes,planningBytes,
   sizingMethod:'Longest observed automatically extracted original base section per participant/center across18 historical replies,12 fields serialized; doubled plus512 bytes. Sizing only, never semantic selection. Conservative byte convention, NOT actual tokenizer measurement or completion guarantee.',
   requests:requests.filter(q=>q.conversationId===c.id).map(q=>({id:q.id,arm:q.arm,bytes:q.body.bytes,inputGuard:q.inputGuard,outputMaximum:q.outputMaximum,combined:q.inputGuard+q.outputMaximum}))};});put('size-measurements.json',measurements);
 const docs={checkedOn:'2026-11-13',standardRatesUSDPerMillion:RATES,endpoint:ENDPOINT,
  sources:['https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo/api','https://deepinfra.com/Qwen/Qwen3-235B-A22B-Instruct-2507/api','https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507','https://docs.deepinfra.com/api-reference/chat-completions/openai-chat-completions','https://docs.deepinfra.com/chat/structured-outputs','https://docs.deepinfra.com/chat/overview','https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0136100'],
  scope:'Prices/context documented per exact model; standard tier, no service_tier. Qwen nonthinking recommended. Object/required/string/closed use documented mechanisms; exact new nested12-string schema and16384 output on this Llama path not yet observed. Endpoint error stops; no fallback. CA repair-initiation/solution distinctions organize reading, not psychometric validation of eight centers. Fictional data are not natural CA corpus.'};put('documentation.json',docs);
 const context={conversations,references,events,sequences,baseline,structural};put('review-plan-blank.json',blankReview(context));
 for(const n of ['probe-ca-comparison.mjs','ca-comparison-fixtures.mjs','ca-comparison-contract.mjs','ca-comparison-review.mjs','test-ca-comparison.mjs'])await sourceClosure(join(HERE,n),load);
 const reservation=requests.reduce((n,q)=>n+q.reservationMicroUSD,0);
 files['preparation.md']=Buffer.from(['# QA: baza pe contribuții versus CA–Llama / CA–Qwen','',
  'Pregătit offline;0 apeluri noi. Patru conversații fictive,2RO/2EN,2cunoscute/2noi,8 participanți.18 răspunsuri ale bazei reutilizate exact;24 răspunsuri ale bazei noi;8 cereri CA (4/model),maximum32 apeluri.','',
  ...conversations.map(c=>'- '+c.id+' ('+c.language+'/'+c.cohort+'): '+c.messages.length+' contribuții, '+c.family+'.'),' ',
  '42 contribuții inventariate inclusiv cele inițiale fără A;252 referințe pe șase rubrici,108 istorice neschimbate și144 noi AI. Evenimente recuperabile: '+events.length+'; importante: '+events.filter(e=>e.important).length+'. Cele96 câmpuri CA (48/model) nu sunt comparate ca procent cu cele252 celule de referință.','',
  'Baza istorică are106/108 secțiuni delimitate de parserul v2. Cele două lipsuri rămân: '+historicGaps.map(g=>g.target+'/'+g.center).join(', ')+'. Nu le reparăm manual și nu relansăm baza. Comparația principală folosește disponibilitatea comună, alături de planul complet; recuperarea unui text absent la bază nu este contabilizată drept corectare semantică.','',
  '## Diferența și compatibilitatea','',PROTOCOL.configurations,'',
  'Schema candidaților este un obiect P1/P2, fiecare cu șase stringuri numite după centre. Fără anyOf, coduri de verdict, terminal fragil, minLength sau limite de caractere. Câmpul lipsă/gol este lipsă tehnică; proza intactă și citatele exacte nu implică semantică acceptată. Nu reintroducem matricea cu șase rezultate per tură.','',
  'Promptul exact este în base-system.txt/base-task.txt și ca-system.txt/ca-task.txt; diferența integrală în exact-configuration-diff.json. Restul systemului cu toate rubricile și delimitările bazei este identic. Datele și referințele sunt separate; niciun rezultat anterior nu intră în cereri.','',
  '## Măsurare și criteriu','',PROTOCOL.matching,'',PROTOCOL.inventory,'',PROTOCOL.review,'',PROTOCOL.advance,'',
  'Fișa pregătită cere evaluarea tuturor afirmațiilor, ancore originale și asocierea cu aceleași evenimente/controale/secvențe. După execuție se generează automat doar legăturile către proză, nu judecăți semantice. --report încheie comparația offline din copia relecturii. Nu este necesar un nou lot sau un apel de sinteză.','',
  'Șapte referințe de graniță rămân separate (patru istorice, trei noi). class-coverage.json arată clasele efectiv reprezentate; nu forțăm cote. Counter absent: '+classCoverage.filter(x=>x.center!=='expression'&&!x.classes.counter).map(x=>x.language+'/'+x.center).join(', ')+'. Aceste capacități negative nu pot fi evaluate în straturile respective. Exprimarea rămâne binară.','',
  '## Dimensiune / operațiuni','',...measurements.map(m=>'- '+m.conversationId+': '+m.characters+' caractere conversație; înveliș măsurat12secțiuni '+m.observedTwelveSectionBytes+' bytes; plan cu marjă '+m.planningBytes+'; plafon comun CA16384 tokenuri, nu țintă și nu garanție.'),'',
  'Input guard = bytes corp exact+4096, nu tokenizare reală. Contextele complete încap cu rezerva output; fără trunchiere tacită. Baza păstrează2304 output. Transport:10s pregătire,360s headere,30s recepție,10s salvare;maximum410s/cerere și'+TOTAL_MS+'ms lot. La nonstream așteptarea headerelor poate include generare/coadă; nu putem separa intern.','',PROTOCOL.execution,'',
  '## Buget','',
  'Tarife standard verificate: Llama0,10/0,32 USD și Qwen0,09/0,55 USD per milion input/output. Rezervă = ceil(1,25 × (guard input × tarif input + plafon output × tarif output)) în microUSD, per cerere. Istoricul și toate costurile necunoscute rămân rezervate.','',
  'Plafon conservator existent: '+(PRIOR_CAP/1e6).toFixed(6)+' USD. Supliment necesar: '+(reservation/1e6).toFixed(6)+' USD. Plafon cumulat solicitat: '+((PRIOR_CAP+reservation)/1e6).toFixed(6)+' USD. Soldul contului nu reprezintă aprobare. Aceste sume nu sunt costul facturat.','',
  '|Nr|Braț|Conversație/țintă|Bytes|Guard input|Rezervă microUSD|SHA256|','|---|---|---|---:|---:|---:|---|',...requests.map(q=>'|'+q.id+'|'+q.arm+'|'+(q.target??q.conversationId)+'|'+q.body.bytes+'|'+q.inputGuard+'|'+q.reservationMicroUSD+'|'+q.body.sha256+'|'),' ',PROTOCOL.resources,'',
  'Modelele CA au aceeași sarcină și schemă. Ordinea este echilibrată Llama–Qwen/Qwen–Llama de două ori; baza nouă precedă candidații RO și urmează candidații EN. Comparațiile pe cunoscute folosesc rezultate istorice, nu un test contemporan perfect controlat. Cele două familii noi sunt un lot mic construit, nu o validare independentă RO/EN.',''].join('\n'));
 const manifest={version:'ca-three-arm-comparison-1',state:'prepared-owner-approval-required',qaOnly:true,paidCalls:0,realConversations:false,deploy:false,productScoresEnabled:false,endpoint:ENDPOINT,
  requestedCalls:CALLS,reusedBaseReplies:18,serial:true,retries:0,fallback:false,redirects:false,limitsMs:{perRequest:LIMITS,total:TOTAL_MS},responseBytesMaximum:MAX_BYTES,
  scope:{conversations:4,newConversations:2,knownConversations:2,participants:8,messages:42,baseContributions:42,perTurnReferences:252,historicalAutomaticSections:108-historicGaps.length,historicalSectionGaps:historicGaps,candidateSectionsPerArm:48,structuralCenters:2,structuralInSemanticDenominator:false,events:events.length,important:events.filter(e=>e.important).length},
  identity:diff.base,known:identities,requests,models:{llama:LLAMA,qwen:QWEN},rates:RATES,sourceIntegrity:'All reused requests/results and dependency source files pinned below; exact base formatter verified against every reused request.',
  sources:[...sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),artifacts:Object.entries(files).map(([p,b])=>info(p,b)),
  budgetMicroUSD:{priorReserved:PRIOR_CAP,requestedReservation:reservation,requestedCumulativeCap:PRIOR_CAP+reservation,currentAvailable:0,retainAllReservations:true,previousAttemptCaps:caps}};
 return {manifest,files,...context};
}

export function approval(args,m,h){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+h,'--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'exact-manifest-and-cap-required');}
export async function frozen({beforeRun=false,held=null}={}){
 const mb=await readFile(join(RUN,'manifest.json')),m=JSON.parse(mb),files={};
 assert.equal(m.version,'ca-three-arm-comparison-1');assert.equal(m.requestedCalls,CALLS);assert.equal(m.endpoint,ENDPOINT);
 for(const s of m.sources){const b=await readFile(s.path);assert.equal(b.length,s.bytes);assert.equal(sha(b),s.sha256,'frozen-source-changed');}
 for(const f of m.artifacts){const b=await readFile(join(RUN,f.path));assert.equal(b.length,f.bytes);assert.equal(sha(b),f.sha256,'frozen-artifact-changed');files[f.path]=b;}
 if(beforeRun){assert.deepEqual((await readdir(RUN)).sort(),['manifest.json',...m.artifacts.map(a=>a.path)].sort(),'already-attempted-or-prepared-directory-changed');
  assert.deepEqual(await ledger(held),m.budgetMicroUSD.previousAttemptCaps,'shared-budget-ledger-changed');}
 const get=n=>JSON.parse(files[n]);
 const context={manifest:m,manifestSha:sha(mb),files,conversations:get('conversations.json'),references:get('references.json'),events:get('events.json'),sequences:get('sequences.json'),baseline:get('baseline-reused.json'),structural:get('structural.json')};
 assert.equal(context.references.length,m.scope.perTurnReferences);assert.equal(context.events.length,m.scope.events);
 assert.equal(m.requests.reduce((n,q)=>n+q.reservationMicroUSD,0),m.budgetMicroUSD.requestedReservation);
 assert.equal(PRIOR_CAP+m.budgetMicroUSD.requestedReservation,m.budgetMicroUSD.requestedCumulativeCap);
 for(const q of m.requests){const b=files[q.body.path];assert.equal(sha(b),q.body.sha256);assert.equal(b.length,q.body.bytes);assert.equal(q.inputGuard,b.length+4096);
  const body=JSON.parse(b);assert.equal(body.model,q.model);assert.equal(body.max_tokens,q.outputMaximum);assert.equal(q.reservationMicroUSD,reserve(q.model,q.inputGuard,q.outputMaximum));
  assert.equal(body.stream,false);assert.equal(body.n,1);assert(q.inputGuard+q.outputMaximum<=RATES[q.model].context);}
 return context;
}
export async function execute(c,key,{send,saveAttempt,saveResult,deadline}){
 const results=[];let stopped=null;
 for(const q of c.manifest.requests){
  if(performance.now()+LIMITS.total>deadline){stopped='insufficient-time-before-next-dispatch';break;}
  const bytes=c.files[q.body.path];assert.equal(sha(bytes),q.body.sha256,'request-sha256-before-dispatch');await saveAttempt(q);
  const until=performance.now()+LIMITS.total;
  const outcome=await send(bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:MAX_BYTES,networkUntil:until-LIMITS.save});
  const r=assess(outcome,q,key),conv=c.conversations.find(x=>x.id===q.conversationId),target=q.target?conv.targets.find(t=>t.key===q.target):null;
  const record={...r,request:q.id,arm:q.arm,conversationId:q.conversationId,target:q.target,participant:q.author,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,
   decoded:r.completeReply?decode(JSON.parse(bytes),r.reply,conv,target):{status:'unavailable',sections:[]},noRetry:true};
  await saveResult(record,until);results.push(record);
  if(r.transport.error||!r.completeReply||!r.usage||r.outsideReservation){stopped=r.transport.error??(!r.usage?'unknown-usage-reserve-retained':r.outsideReservation?'budget-guard-exceeded':'incomplete-or-empty-reply');break;}
 }
 return {results,stopped};
}
export async function verifyResults(c){
 const results=[];
 for(const q of c.manifest.requests){let r;try{r=await json(join(RUN,'result-'+q.id+'.json'));}catch(e){if(e.code==='ENOENT')continue;throw e;}
  assert.equal(r.manifestSha256,c.manifestSha);assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.request,q.id);assert.equal(r.arm,q.arm);
  if(r.reply!==null){assert.equal(await readFile(join(RUN,'reply-'+q.id+'.txt'),'utf8'),r.reply);assert.equal(JSON.parse(r.rawEnvelope).choices[0].message.content,r.reply);}
  const conv=c.conversations.find(x=>x.id===q.conversationId),target=q.target?conv.targets.find(t=>t.key===q.target):null;
  assert.deepEqual(r.decoded,r.completeReply?decode(JSON.parse(c.files[q.body.path]),r.reply,conv,target):{status:'unavailable',sections:[]},'saved-decoding-mismatch');results.push(r);
 }
 return results;
}
async function paid(args,key){
 assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-key-missing-or-invalid-in-this-process');
 const start=performance.now(),deadline=start+TOTAL_MS,token=randomUUID();let owns=false,phase;
 const timer=(ms,reason)=>setTimeout(()=>{console.error(reason);process.exit(1);},ms),watchdog=timer(TOTAL_MS,'batch-deadline-no-retry-reserve-retained');
 try{
  phase=timer(LIMITS.prepare,'local-preparation-timeout-no-dispatch');await exclusive(LOCK,pretty({token,pid:process.pid,run:RUN}));owns=true;
  console.log('Verific hashurile, baza reutilizată și registrul. Niciun apel trimis încă.');
  const c=await frozen({beforeRun:true,held:token});approval(args,c.manifest,c.manifestSha);assert(performance.now()-start<LIMITS.prepare,'preparation-timeout');
  const budget=c.manifest.budgetMicroUSD;
  await save('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,priorReservedMicroUSD:PRIOR_CAP,reservationMicroUSD:budget.requestedReservation,capMicroUSD:budget.requestedCumulativeCap,callsMaximum:CALLS,retries:0,fallback:false});
  clearTimeout(phase);phase=null;
  const done=await execute(c,key,{send:receive,deadline:deadline-10000,saveAttempt:async q=>{
   await save('attempt-'+q.id+'.json',{at:new Date().toISOString(),request:q.id,arm:q.arm,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,noRetry:true});
   console.log(q.id+'/'+CALLS+' — '+q.arm+' / '+(q.target??q.conversationId)+'; o singură cerere, nu relansa.');
  },saveResult:async(r,until)=>{
   phase=timer(Math.max(1,Math.min(LIMITS.save,until-performance.now())),'receipt-save-timeout-no-retry');await save('result-'+r.request+'.json',r);
   if(r.reply!==null)await exclusive(join(RUN,'reply-'+r.request+'.txt'),r.reply);clearTimeout(phase);phase=null;
   console.log(JSON.stringify({request:r.request,complete:r.completeReply,format:r.decoded.status,usage:r.usage,providerEstimatedUSD:r.providerEstimatedCostUSD,error:r.transport.error}));
  }});
  phase=timer(10000,'completion-save-timeout-reserve-retained');const rows=records(c,done.results),view=presentation(c,rows);
  await save('automatic-sections.json',rows);await save('review-with-sources-blank.json',blankReview(c,rows));await save('participant-comparison.json',view);
  await exclusive(join(RUN,'participant-qa-preview.md'),previewMarkdown(view));
  const completion={planned:CALLS,attempted:done.results.length,complete:done.results.filter(r=>r.completeReply).length,stopped:done.stopped,elapsedMs:performance.now()-start,
   arms:ARMS.map(arm=>({arm,sections:rows.filter(r=>r.arm===arm).length,available:rows.filter(r=>r.arm===arm&&r.text!==null).length,semanticReview:'pending-not-inferred'})),
   providerEstimatedKnownUSD:done.results.reduce((n,r)=>n+(r.providerEstimatedCostUSD??0),0),unknownCosts:done.results.filter(r=>r.providerEstimatedCostUSD===null).map(r=>r.request),actualInvoiceUSD:null,
   semanticReview:'pending-offline-AI; format is not semantic correctness',noNextRun:true};await save('completion.json',completion);return completion;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}
async function report(reviewFile){
 const c=await frozen(),results=await verifyResults(c),rows=records(c,results),review=await json(resolve(reviewFile)),evaluation=evaluate(c,rows,review),out=join(RUN,'offline-report-1');
 await mkdir(out);for(const[n,value]of Object.entries({'comparison.json':evaluation,'review-copy.json':review,'participant-comparison.json':presentation(c,rows)}))await exclusive(join(out,n),pretty(value));
 const resources=c.conversations.flatMap(conv=>ARMS.map(arm=>{
  const historical=arm==='base'?c.baseline.filter(b=>b.conversationId===conv.id).map(b=>({historical:true,...b.source})):[],qs=c.manifest.requests.filter(q=>q.conversationId===conv.id&&q.arm===arm),rs=qs.map(q=>results.find(r=>r.request===q.id));
  const measured=[...historical.map(h=>({elapsedMs:h.elapsedMs,providerEstimatedCostUSD:h.providerEstimatedCostUSD,usage:h.usage})),...rs.map(r=>({elapsedMs:r?.transport.timing?.elapsedMs??null,providerEstimatedCostUSD:r?.providerEstimatedCostUSD??null,usage:r?.usage??null}))];
  return {conversationId:conv.id,cohort:conv.cohort,arm,plannedCalls:historical.length+qs.length,newCalls:qs.length,historicalCalls:historical.length,
   knownElapsedMsSum:measured.reduce((n,r)=>n+(r.elapsedMs??0),0),unknownTimes:measured.filter(r=>r.elapsedMs===null).length,providerKnownEstimateUSD:measured.reduce((n,r)=>n+(r.providerEstimatedCostUSD??0),0),unknownCosts:measured.filter(r=>r.providerEstimatedCostUSD===null).length,
   note:'Sum of all per-contribution requests versus one whole-conversation request. Historical/current timing confounded; estimates not verified invoice.'};
 }));await exclusive(join(out,'resources.json'),pretty(resources));
 const lines=['# CA — comparație offline a trei configurații','',c.manifestSha,'','Relectură AI cu referințe vizibile. Nicio acceptare de produs și nicio alegere pe centre. Originalele neschimbate.','',
  '## Evenimente și afirmații, separat pe cohortă/limbă/centru','',
  '|Cohortă|Limbă|Centru|Braț|Recuperate integral/evenimente|Importante recuperate/plan|Omise|Nedisponibile|Afirmații false|Explicații slabe|Atribuire greșită|','|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|',
  ...evaluation.strata.map(s=>`|${s.cohort}|${s.language}|${s.center}|${s.arm}|${s.fullRecovered}/${s.events}|${s.importantRecovered}/${s.important}|${s.omitted}|${s.unavailable}|${s.falseClaims}|${s.weakClaims}|${s.wrongActorOrSource}|`),'',
  '## Decizii predeclarate','',...evaluation.decisions.map(d=>d.arm+': '+d.status+'\n\n'+JSON.stringify(d.guards,null,2)+'\n'),
  'Diferențele pe aceleași evenimente sunt în comparison.json, inclusiv disputele, omisiunile și ancorele exacte. Citatele exacte rămân verificări mecanice separate în automatic-sections.json; nu demonstrează relevanța.','',
  'Resursele sunt însumate per conversație în resources.json; nu comparăm latența unei singure ture cu întreaga conversație. Previzualizarea păstrează originalele și toate cele opt centre în participant-qa-preview.md.',''];
 await exclusive(join(out,'raport-final.md'),lines.join('\n'));return {reportDirectory:out,decisions:evaluation.decisions,paidCalls:0};
}
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{
 const args=process.argv.slice(2);
 if(args.length===1&&args[0]==='--prepare'){
  const c=await assemble();await mkdir(RUN);for(const[n,b]of Object.entries(c.files))await exclusive(join(RUN,n),b);await save('manifest.json',c.manifest);
  console.log(JSON.stringify({state:'prepared-not-dispatched',manifestSha256:sha(pretty(c.manifest)),calls:CALLS,budgetMicroUSD:c.manifest.budgetMicroUSD}));
 }else if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(args[0]==='--report'&&args.length===2)console.log(JSON.stringify(await report(args[1])));
 else if(args.length===0){const c=await frozen();console.log(JSON.stringify({state:'frozen-offline-status',manifestSha256:c.manifestSha,requestedCalls:CALLS,budget:c.manifest.budgetMicroUSD,paidCallsStartedByStatus:0}));}
 else throw Error('one-explicit-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,140}$/u.test(e.message)?e.message:'local-check-failed');process.exitCode=1;}}
