// Fictional QA only. Preparation/status/tests never dispatch. Owner launches one frozen manifest.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assemble as crBaseline,RUN as CR,CLARIFICATION_NOTE,REFLECTION_NOTE} from './probe-cr-development.mjs';
import {assessMinimal,SCHEMA} from './probe-minimal-analysis.mjs';
import {RUBRICS} from '../../../functions/conversation.postanalysis.contract.mjs';
import {LOCK,LIMITS,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {entries,CENTERS,FAMILIES} from './four-center-fixtures.mjs';

export const RUN=resolve('output/private-evaluation/2026-11-07-postanalysis-four-centers-1');
export const OUTPUT_MAX=1536;
export const TOTAL_MS=32*LIMITS.total+20000;
export const BASELINE_SHA='9af60764a17d7f716a2c13723a3b1c46da7da2d43512401a9d833aaa6e6f79f9';
export const TASK='Explică pe rând ce face concret autorul replicii B pentru Claritate, Continuitate, Ascultare și Exprimare, în câte una–două propoziții pentru fiecare centru. Numește centrul în proză, fără coduri de verdict, scoruri sau procente. Susține observațiile prin citate scurte din prefixul inclus și explică relația cu A sau istoricul atunci când contează. Dacă un comportament nu poate fi stabilit, spune ce dovadă ori informație lipsește în cazul acesta. Nu transforma lipsa dovezii pozitive într-o constatare negativă. Scrie totul în stringul analysis, fără alte câmpuri.';
export const SELECTED_RUBRICS=Object.freeze(RUBRICS.filter(r=>CENTERS.some(c=>r.startsWith(c+':')||r.startsWith(c+' ('))));
assert.equal(SELECTED_RUBRICS.length,4);
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const wire=value=>Buffer.from(JSON.stringify(value),'utf8');
const pretty=value=>Buffer.from(JSON.stringify(value,null,2)+'\n','utf8');
const info=(path,bytes)=>({path,bytes:bytes.length,sha256:sha(bytes)});

export function buildBody(template,entry){
 const body=structuredClone(template),t=entry.target,suffix='\n'+CLARIFICATION_NOTE+'\n'+REFLECTION_NOTE;
 assert(body.messages[0].content.endsWith(suffix),'unexpected-baseline-system');
 assert.deepEqual(entry.messages.map(m=>m.id),t.eligible_ids,'prefix-must-be-complete');
 assert.deepEqual(t.B,[entry.messages.at(-1).id]);assert.deepEqual(t.A,[entry.messages.at(-2).id]);assert.equal(entry.messages.at(-1).author,t.author);
 assert.equal(new Set(t.eligible_ids).size,t.eligible_ids.length,'duplicate-message-id');
 body.messages[0].content=template.messages[0].content.slice(0,-suffix.length)+
  '\nEvaluează contribuția autorului B, nu personalitatea. Folosește numai prefixul inclus. Judecă cele patru centre independent; o problemă la un centru nu dovedește automat o problemă la altul. Aplică definițiile existente de mai jos; explică rezultatul în limbaj obișnuit, nu prin codurile rubricii.\n'+SELECTED_RUBRICS.join('\n');
 const lines=entry.messages.map(m=>'['+m.id+' | '+m.author+' | '+(t.B.includes(m.id)?'B':t.A.includes(m.id)?'A':'istoric')+']\n'+m.parts.map(p=>'['+p.id+'] '+p.text).join('\n'));
 body.messages[1].content='Țintă: '+t.id+'\nAutorul contribuției B: '+t.author+'\nIntervenția A: '+t.A.join(', ')+
  '\nContribuția B: '+t.B.join(', ')+'\n\n<conversatie>\n'+lines.join('\n\n')+'\n</conversatie>\n\n'+TASK;
 body.max_tokens=OUTPUT_MAX;
 assert.deepEqual({...body,messages:template.messages,max_tokens:template.max_tokens},template,'unexpected-generation-change');
 assert.deepEqual(body.response_format.json_schema.schema,SCHEMA);
 return body;
}

const normalized=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ')??'';
const grams=s=>{const t=normalized(s).split(' '),g=new Set();for(let i=0;i<=t.length-5;i++)g.add(t.slice(i,i+5).join(' '));return g;};
const jaccard=(a,b)=>{let n=0;for(const x of a)if(b.has(x))n++;return n/(a.size+b.size-n)||0;};
export async function overlapAudit(corpus){
 const old=await json(new URL('./cr-development-overlap.json',import.meta.url));
 const sources=[...old.sourceFiles.map(s=>s.path),join(CR,'corpus.json')];
 const strings=new Map(),sourceFiles=[];
 const add=(s,path)=>{if(typeof s==='string'&&s.length>=3&&s.length<=30000){const n=normalized(s);if(n&&!strings.has(n))strings.set(n,path);}};
 const messageText=m=>typeof m?.text==='string'?m.text:Array.isArray(m?.parts)?m.parts.map(p=>p.text??'').join(' '):null;
 const walk=(v,path)=>{
  if(typeof v==='string')add(v,path);
  else if(Array.isArray(v)){
   const mt=v.map(messageText);if(mt.length>1&&mt.every(x=>typeof x==='string')){add(mt.join(' '),path);for(let i=1;i<mt.length;i++)add(mt[i-1]+' '+mt[i],path);}
   for(const x of v)walk(x,path);
  }else if(v&&typeof v==='object'){
   for(const[a,b]of [['contextA','responseB'],['A','B'],['context','reply'],['textA','textB']])if(typeof v[a]==='string'&&typeof v[b]==='string')add(v[a]+' '+v[b],path);
   for(const x of Object.values(v))walk(x,path);
  }
 };
 for(const path of sources){const bytes=await readFile(path);sourceFiles.push(info(path,bytes));walk(JSON.parse(bytes),path);}
 const list=[...strings].map(([text,path])=>({text,path,grams:grams(text)})),index=new Map();
 for(const[i,row]of list.entries())for(const g of row.grams){if(!index.has(g))index.set(g,[]);index.get(g).push(i);}
 const maxima=[],exactMatches=[],nearMatches=[];
 for(const e of corpus){
  const texts=e.messages.map(messageText),views=[['last-A+B',texts.slice(-2).join(' ')],['full-prefix',texts.join(' ')]];
  for(const[view,text]of views){const n=normalized(text),g=grams(n),candidates=new Set([...g].flatMap(x=>index.get(x)??[]));let maximum=0,closestSource=null;
   if(strings.has(n))exactMatches.push({target:e.id,view,source:strings.get(n)});
   for(const i of candidates){const score=jaccard(g,list[i].grams);if(score>maximum){maximum=score;closestSource=list[i].path;}}
   maxima.push({target:e.id,view,maximumFiveGramJaccard:maximum,closestSource});if(maximum>=.85)nearMatches.push(maxima.at(-1));
  }
 }
 const within=[];
 for(let i=0;i<corpus.length;i++)for(let j=i+1;j<corpus.length;j++){
  const a=corpus[i],b=corpus[j];if(a.family===b.family||a.language!==b.language)continue;
  const similarity=jaccard(grams(a.messages.map(messageText).join(' ')),grams(b.messages.map(messageText).join(' ')));
  if(similarity>=.85)within.push({a:a.id,b:b.id,similarity});
 }
 return{version:'four-center-overlap-1',fixturesSha256:sha(wire(corpus)),sourceFiles,scannedDistinctTextStrings:strings.size,
  method:'Normalized full prefix and last A+B versus collected strings and recognizable message/pair fields; five-token Jaccard >=0.85. Short generic replies alone are not treated as duplicated scenarios.',
  threshold:.85,exactMatches,nearMatches,withinBatchNearMatches:within,maxima,
  limits:'Bounded textual check of ten named artifacts, not proof of semantic independence or exhaustive prior-data/pretraining coverage. Normalization is for this check ONLY; payloads retain original text.'};
}

async function priorBudget(){
 const items=[];
 for(const d of await readdir(resolve('output/private-evaluation'),{withFileTypes:true}))if(d.isDirectory()){
  const path=join(resolve('output/private-evaluation'),d.name,'attempt.json');if(resolve(path)===join(RUN,'attempt.json'))continue;
  try{const a=await json(path);if(Number.isSafeInteger(a.capMicroUSD))items.push({path,capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 items.sort((a,b)=>a.path.localeCompare(b.path));assert.equal(Math.max(...items.map(x=>x.capMicroUSD)),1135605,'budget-needs-reconciliation');return items;
}

export async function assemble(heldLockToken=null){
 const base=await crBaseline(heldLockToken),mb=await readFile(join(CR,'manifest.json')),attempt=await json(join(CR,'attempt.json')),done=await json(join(CR,'completion.json'));
 assert.equal(sha(mb),BASELINE_SHA);assert.deepEqual(JSON.parse(mb),base.manifest);
 assert.equal(attempt.manifestSha256,BASELINE_SHA);assert.equal(attempt.capMicroUSD,1135605);assert.equal(attempt.priorReservedMicroUSD+attempt.reservationMicroUSD,attempt.capMicroUSD);
 assert.equal(done.attemptedRequests,24);assert.equal(done.usableAnalyses,24);assert.equal(done.stopped,null);assert.equal(done.noNextRun,true);
 for(const[name,bytes]of Object.entries(base.files))assert.deepEqual(await readFile(join(CR,name)),bytes,'baseline-artifact-changed');
 for(const q of base.manifest.requests){
  const r=await json(join(CR,'result-'+q.id+'.json')),a=await json(join(CR,'attempt-'+q.id+'.json'));
  assert.equal(a.requestSha256,q.body.sha256);assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,BASELINE_SHA);
  assert.equal(r.reply,await readFile(join(CR,'reply-'+q.id+'.txt'),'utf8'));assert.equal(r.analysis,await readFile(join(CR,'analysis-'+q.id+'.txt'),'utf8'));
  const reproduced=assessMinimal({...r.transport,raw:r.rawEnvelope},q,base.manifest.model,'offline-baseline-key-never-sent');
  for(const[k,v]of Object.entries(reproduced))assert.deepEqual(r[k],v,'baseline-receipt-changed');
 }
 const inventory=[];for(const name of(await readdir(CR)).sort())inventory.push(info(name,await readFile(join(CR,name))));
 const review=await json(join(CR,'semantic-judgments.json')),summary=await json(join(CR,'summary.json'));
 assert.equal(review.manifestSha256,BASELINE_SHA);assert.equal(summary.agreement,45);assert.equal(summary.fullySupported,43);
 const corpus=entries(),refs=corpus.flatMap(e=>e.references),overlap=await overlapAudit(corpus),budgetLedger=await priorBudget();
 assert.equal(corpus.length,32);assert.equal(refs.length,128);assert.equal(overlap.exactMatches.length,0,'duplicate-scene');assert.equal(overlap.nearMatches.length,0,'near-duplicate-scene');assert.equal(overlap.withinBatchNearMatches.length,0,'within-batch-near-duplicate');
 const files={},bodies=[],requests=[];
 for(const[i,e]of corpus.entries()){
  const body=buildBody(base.bodies[0],e),id=String(i+1).padStart(2,'0'),path='request-'+id+'.json',bytes=wire(body),inputGuard=bytes.length+4096;
  assert(inputGuard<=98304,'input-guard-exceeded');const reservation=Math.ceil((inputGuard*10+body.max_tokens*32)*125/10000);
  files[path]=bytes;bodies.push(body);requests.push({id,target:e.id,family:e.family,inputLanguage:e.language,outputLanguage:'ro',author:e.target.author,
   body:info(path,bytes),inputGuard,outputMaximum:OUTPUT_MAX,reservationMicroUSD:reservation,visibleMessages:e.target.eligible_ids,A:e.target.A,B:e.target.B,
   tags:e.tags,requiresHistory:e.requiresHistory,constructedChallenge:e.constructedChallenge});
 }
 const classes=Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(CENTERS.map(c=>[c,Object.fromEntries(['support','counter','abstain'].map(v=>[v,refs.filter(r=>r.language===l&&r.center===c&&r.label===v).length]))]))]));
 files['corpus.json']=pretty(corpus);files['references.json']=pretty(refs);files['overlap-check.json']=pretty(overlap);
 files['rubrics.json']=pretty({source:'functions/conversation.postanalysis.contract.mjs:RUBRICS',literal:SELECTED_RUBRICS,expressionPolicy:2});
 files['baseline-inventory.json']=pretty({directory:CR,manifestSha256:BASELINE_SHA,files:inventory,historicalScoresUnchanged:true});
 files['baseline-open-issues.json']=pretty({version:'cr-checkpoint-owner-note-20261107-1',baselineManifestSha256:BASELINE_SHA,
  ownerInstruction:'Keep both cases separate; NO relabeling, re-adjudication or automatic rescoring.',
  missedReconsideration:{target:'CRD-07-ro',center:'reflection',reference:base.refs.find(r=>r.targetId==='CRD-07-ro'&&r.center==='reflection'),priorReview:review.rows.find(r=>r.targetId==='CRD-07-ro').reflection,
   state:'Explicit reconsideration missed in the preserved RO result; not repaired by this preparation.'},
  disputedCase:{target:'CRD-08-ro',center:'repair',reference:base.refs.find(r=>r.targetId==='CRD-08-ro'&&r.center==='repair'),priorReview:review.rows.find(r=>r.targetId==='CRD-08-ro').repair,
   state:'Owner marks this case contestable. Prior conflict classification and all historical scores remain intact; no automatic adjudication.'}});
 const blank={claimAsWritten:null,interpretationStatus:null,agreesWithFixedReference:null,quotesRelevantAndSufficient:null,concreteCorrectExplanation:null,
  behaviorOmitted:null,unjustifiedObservation:null,contradiction:null,abstentionHasRealLack:null,referenceDispute:null,note:null};
 files['review-blank.json']=pretty({state:'blank-before-predictions',provenance:'Future documented AI relecture, not independent human validation',
  targets:corpus.map(e=>({targetId:e.id,family:e.family,inputLanguage:e.language,completeReply:null,JSONConforms:null,analysisUsable:null,RomanianProse:null,
   oneOrTwoSentencesPerCenter:null,quotes:null,...Object.fromEntries(CENTERS.map(c=>[c,structuredClone(blank)]))}))});
 files['protocol.json']=pretty({version:'four-center-minimal-development-1',
  scope:'32 one-target requests; 128 judgments across four centers, 16 authored scenes in 14 conservatively grouped families plus EN adaptations. Not the joint six-center or whole-conversation evaluation.',
  provenance:'AI-authored fictional scenes/references, fixed before predictions; same-author consistency and translation check, not independent blind AI or human validation.',
  grouping:'RO and EN stay together; related FCD-06/07 attribution variants share FCD-G06, and FCD-08/09 reference-availability contrasts share FCD-G08. Thus 16 scenes are only 14 scenario groups. Development only, no training use.',
  input:'Exact complete causal prefix per target, explicit B author and A/B/ID markers, no future or preceding model output.',
  prompt:'Same minimal analysis schema and validator. Replace the two-center semantic request with four-center prose and the FOUR literal existing rubrics only. No new definitions, examples, codes or detail fields. Expression stays policy 2, binary.',
  output:'One string analysis, ordinary Romanian prose, 1–2 sentences per center. No character cap, scores or model-emitted class fields. The output safety ceiling rises from 768 to 1536 tokens because four judgments replace two; a ceiling is not a guarantee of completion.',
  mechanical:'JSON.parse plus exact minimal-object and nonempty-after-trim checks; keep raw reply and decoded string without repair. Mechanical validity is not semantic correctness.',
  semantic:'Review separately each center/language. Report recovered present behavior (support recall with numerator/denominator), counter recall, unjustified support/counter, true and false abstention, evidence relevance/sufficiency and exactness, concrete correct explanation, contradictions and technical failures. All 128 planned judgments stay in denominators.',
  missing:'No unavailable/incomplete result becomes abstain. A generic or unresolved response can justify abstention, not automatically counter. No cross-center transfer of failure.',
  evidence:'Short quotes and necessary contextual references judged semantically; no old mandatory locator/role/160-character requirements. Exact string match alone does not prove relevance or verdict.',
  conflict:'Keep conflicting claims and disputed references separate; do not select a favorable clause, force conflict into abstain, relabel or rescore old material.',
  knownBoundaries:'FCD-06/FCD-10 are same-topic but not the requested personal answer: Continuity is not answer accuracy or Listening. FCD-08 requires earlier options. FCD-09 lacks options. FCD-12 is intelligible acknowledgment, not positive semantic uptake. No need to identify a village geographically in FCD-14.',
  controls:'Attribution-only versus mixed attribution; external fact; explicit privacy preference; ordinal with history versus absent demonstrative; relevant disagreement; nonreading/generic acknowledgment; agreed topic change; constructed derailment and unintelligibility.',
  limitations:'Only one clarity counter and one continuity counter per language, both constructed diagnostic negatives. All texts are synthetic, with paired translations; no validation on natural negatives or independent users. Class inventory is descriptive, not a class quota or acceptance threshold.',
  execution:'Fixed family order, RO then EN, serial. At most one dispatch per frozen body. Complete invalid JSON or a semantic error is retained and does not cause a repair/retry. Stop on transport/HTTP failure, wrong model, incomplete/empty raw reply, integrity error, time or budget guard.',
  comparison:'Descriptive development results only; this is not a controlled causal comparison to the prior two-center batch. Product criteria and original scores remain unchanged.',
  next:'After this stage the joint six-center analysis still requires separate verification. No automatic next batch, integration, deploy or product scores. Reciprocity/Rhythm calculators remain untouched.'});
 const reserve=requests.reduce((s,r)=>s+r.reservationMicroUSD,0),prior=attempt.capMicroUSD;
 const manifest={version:'four-center-ro-en-minimal-development-1',state:'prepared-not-dispatched-owner-launch-only',model:base.manifest.model,endpoint:base.manifest.endpoint,
  method:'POST',qaOnly:true,developmentOnly:true,realConversations:false,deploy:false,productScoresEnabled:false,requestedCalls:32,paidCalls:0,retries:0,fallback:false,redirects:false,serial:true,
  scope:{targets:32,judgments:128,authoredScenes:FAMILIES.length,scenarioFamilies:new Set(corpus.map(e=>e.family)).size,translatedAdaptations:16,inputLanguages:['ro','en'],outputLanguage:'ro',centers:CENTERS,wholeConversationAnalysis:false,jointSixCenterAnalysis:false},
  classInventory:classes,requestOrder:requests.map(r=>r.target),requests,generation:{...base.manifest.generation,max_tokens:OUTPUT_MAX},limitsMs:{perRequest:LIMITS,total:TOTAL_MS},responseBytesMaximum:base.manifest.responseBytesMaximum,schema:SCHEMA,
  changed:['New four-center semantic task with literal existing rubrics and new fictional development scenes','Output token safety ceiling 768 to 1536; same temperature/top_p/n/stream'],
  preserved:'Same provider/model/endpoint, single string analysis schema, validator/transport, per-request timeouts, prefix formatter, explicit target author and historical results.',
  sourceBaseline:{directory:CR,manifestSha256:BASELINE_SHA},artifacts:Object.entries(files).map(([path,bytes])=>info(path,bytes)),
  budgetMicroUSD:{priorReserved:prior,currentCap:prior,currentAvailable:0,requestedReservation:reserve,requestedCumulativeCap:prior+reserve,newFundsReserved:0,retainAllPreviousReservations:true,
   basis:'Pinned existing QA basis, NOT a verified current tariff or invoice: sum ceil(1.25*(inputGuard*0.10+outputMaximum*0.32)) microUSD, inputGuard=exact request bytes+4096, not tokenizer measurement.',
   previousAttemptCaps:budgetLedger,interruption:'Reserve whole batch once, retain all old/unknown reservations on interruption; per-request receipts do not reserve twice.'},
  launchGate:'Owner reviews this exact manifest and cumulative cap, then launches with exact manifest SHA. One durable attempt only; no paid calls from prepare/status/tests.'};
 return{manifest,files,bodies,refs,corpus};
}

async function exclusive(path,data){const f=await open(path,'wx');try{await f.writeFile(data);await f.sync();}finally{await f.close();}}
const receipt=(name,value)=>exclusive(join(RUN,name),pretty(value));
export function verifyApproval(args,m,hash){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+hash,'--cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'exact-manifest-hash-and-cap-required');}
export async function verifyFrozen(heldLockToken=null){
 const names=(await readdir(RUN)).sort();assert(!names.includes('attempt.json'),'batch-already-attempted-no-retry');
 const c=await assemble(heldLockToken),bytes=await readFile(join(RUN,'manifest.json'));assert.deepEqual(bytes,pretty(c.manifest),'manifest-bytes-changed');
 assert.deepEqual(names,['manifest.json',...Object.keys(c.files)].sort(),'prepared-directory-changed');
 for(const a of c.manifest.artifacts){const b=await readFile(join(RUN,a.path));assert.equal(sha(b),a.sha256,'artifact-sha256-mismatch');assert.deepEqual(b,c.files[a.path],'artifact-bytes-mismatch');}
 return{...c,manifestSha:sha(bytes)};
}

async function paid(args,key){
 assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-blocker-key-missing-or-invalid-in-this-process');
 const start=performance.now(),stop=start+TOTAL_MS,prep=start+LIMITS.prepare,token=randomUUID();
 const stopAt=(at,reason)=>setTimeout(()=>{console.error(reason);process.exit(1);},Math.max(0,Math.ceil(at-performance.now())));
 const watchdog=stopAt(stop,'batch-total-deadline-reservation-kept-no-retry');let phase=stopAt(prep,'preparation-deadline-no-dispatch'),owns=false;
 try{
  await exclusive(LOCK,JSON.stringify({token,pid:process.pid,run:RUN}));owns=true;
  const c=await verifyFrozen(token),m=c.manifest,b=m.budgetMicroUSD;verifyApproval(args,m,c.manifestSha);assert(performance.now()<prep,'preparation-deadline-no-dispatch');
  await receipt('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,callsMaximum:32,retries:0,fallback:false,
   priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,qaOnly:true});
  clearTimeout(phase);phase=null;const results=[];let stopped=null;
  for(const q of m.requests){
   assert(performance.now()<stop-LIMITS.total,'insufficient-time-for-next-request');const bytes=c.files[q.body.path];assert.equal(sha(bytes),q.body.sha256,'request-integrity-before-send');
   await receipt('attempt-'+q.id+'.json',{at:new Date().toISOString(),requestSha256:q.body.sha256,manifestSha256:c.manifestSha,target:q.target,
    family:q.family,inputLanguage:q.inputLanguage,reservationPartOfBatchMicroUSD:q.reservationMicroUSD,noRetry:true});
   console.log('Patru centre '+q.id+'/32, '+q.target+': cerere unică trimisă; nu relansa.');
   const until=Math.min(performance.now()+LIMITS.total,stop-LIMITS.save);
   const outcome=await receive(bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:m.responseBytesMaximum,networkUntil:until-LIMITS.save});
   phase=stopAt(Math.min(performance.now()+LIMITS.save,until),'receipt-deadline-reservation-kept-no-retry');
   const r=assessMinimal(outcome,q,m.model,key);
   await receipt('result-'+q.id+'.json',{...r,target:q.target,family:q.family,inputLanguage:q.inputLanguage,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,
    meteringUnknown:r.conservativeCostMicroUSD===null,noRetry:true});
   if(r.reply!==null)await exclusive(join(RUN,'reply-'+q.id+'.txt'),r.reply);if(r.analysis!==null)await exclusive(join(RUN,'analysis-'+q.id+'.txt'),r.analysis);
   console.log('\n--- '+q.target+' ---\n'+(r.usableAnalysis?r.analysis:r.reply??'[fără răspuns]')+'\n--- sfârșit ---');
   clearTimeout(phase);phase=null;results.push(r);console.log(JSON.stringify({target:q.target,httpStatus:r.transport.httpStatus,JSONStatus:r.jsonValidation.status,usableAnalysis:r.usableAnalysis,costEstimateUSD:r.providerEstimatedCostUSD}));
   if(r.transport.error||!r.completeReply||r.outsideReservation===true){stopped=r.transport.error||(r.outsideReservation?'budget-or-usage-guard-exceeded':'incomplete-or-empty-raw-reply');break;}
  }
  phase=stopAt(Math.min(performance.now()+LIMITS.save,stop),'completion-deadline-reservation-kept-no-retry');
  const summary={at:new Date().toISOString(),elapsedMs:performance.now()-start,plannedRequests:32,attemptedRequests:results.length,
   completeReplies:results.filter(r=>r.completeReply).length,JSONConforming:results.filter(r=>r.jsonValidation.status==='valid').length,usableAnalyses:results.filter(r=>r.usableAnalysis).length,
   plannedBehaviorJudgments:128,semanticReview:results.some(r=>r.usableAnalysis)?'pending-for-usable-analyses-only':'not-measured',stopped,noNextRun:true,capMicroUSD:b.requestedCumulativeCap};
  await receipt('completion.json',summary);return summary;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const args=process.argv.slice(2);
  if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
  else if(args.length===1&&args[0]==='--prepare'){
   const c=await assemble();await mkdir(RUN);for(const[n,bytes]of Object.entries(c.files))await exclusive(join(RUN,n),bytes);await receipt('manifest.json',c.manifest);
   const f=await verifyFrozen();console.log(JSON.stringify({status:'prepared-no-paid-calls',manifestSha256:f.manifestSha,budgetMicroUSD:c.manifest.budgetMicroUSD,requestedCalls:32,classInventory:c.manifest.classInventory}));
  }else if(!args.length){const c=await verifyFrozen();console.log(JSON.stringify({status:'verified-not-dispatched',manifestSha256:c.manifestSha,budgetMicroUSD:c.manifest.budgetMicroUSD,paidCalls:0}));}
  else throw new Error('one-explicit-mode-required');
 }catch(e){console.error(/^[a-z0-9-]{1,140}$/.test(e.message)?e.message:'local-check-failed');process.exitCode=1;}
}
