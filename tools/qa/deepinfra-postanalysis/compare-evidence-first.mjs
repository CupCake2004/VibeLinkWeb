// One frozen development comparison. Preparation/status/tests never call the provider.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {TASK,OUTPUT_MAX,overlapAudit} from './probe-four-centers.mjs';
import {RUN as BASE,DELIMITATIONS} from './probe-four-centers-delimited.mjs';
import {SCHEMA,assessMinimal} from './probe-minimal-analysis.mjs';
import {LOCK,LIMITS,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {CENTERS,entries} from './evidence-first-fixtures.mjs';
import {buildDiagnostic} from './evidence-first-diagnostic.mjs';
import {RUBRICS} from '../../../functions/conversation.postanalysis.contract.mjs';

export const RUN=resolve('output/private-evaluation/2026-11-08-postanalysis-evidence-first-comparison-1');
export const BASE_SHA='b96dc7398886af2aacfcb0010b1b2fab2364c4c82122924173a6661a2e8756c2';
export const CURRENT_CAP=1240335;
export const TOTAL_MS=48*LIMITS.total+20000;
export const OLD_SENTENCE='Susține observațiile prin citate scurte din prefixul inclus și explică relația cu A sau istoricul atunci când contează.';
export const NEW_SENTENCE='Pentru fiecare centru, pornește de la un detaliu observabil și un citat scurt exact din B; când contează relația, identifică informația concretă din A sau istoricul inclus și cum se raportează B la ea. Apoi explică ce rezultă după criteriul acelui centru. Dacă detaliul necesar lipsește, numește lipsa concretă, fără a inventa o dovadă.';
export const CANDIDATE_TASK=TASK.replace(OLD_SENTENCE,NEW_SENTENCE);
assert.notEqual(TASK,CANDIDATE_TASK);
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const wire=x=>Buffer.from(JSON.stringify(x),'utf8');
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n','utf8');
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
const SELF=fileURLToPath(import.meta.url);

export function buildBody(template,entry,arm){
 assert(['base','evidence-first'].includes(arm));
 const b=structuredClone(template),t=entry.target;
 assert.equal(b.messages.length,2);assert(b.messages[0].content.endsWith(DELIMITATIONS));
 assert.deepEqual(entry.messages.map(m=>m.id),t.eligible_ids);
 assert.equal(new Set(t.eligible_ids).size,t.eligible_ids.length);
 assert.deepEqual(t.B,[entry.messages.at(-1).id]);assert.deepEqual(t.A,[entry.messages.at(-2).id]);
 assert.equal(entry.messages.at(-1).author,t.author);
 const lines=entry.messages.map(m=>'['+m.id+' | '+m.author+' | '+(t.B.includes(m.id)?'B':t.A.includes(m.id)?'A':'istoric')+']\n'+m.parts.map(p=>'['+p.id+'] '+p.text).join('\n'));
 b.messages[1].content='Țintă: '+t.id+'\nAutorul contribuției B: '+t.author+'\nIntervenția A: '+t.A.join(', ')+
  '\nContribuția B: '+t.B.join(', ')+'\n\n<conversatie>\n'+lines.join('\n\n')+'\n</conversatie>\n\n'+(arm==='base'?TASK:CANDIDATE_TASK);
 assert.deepEqual({...b,messages:template.messages},template,'non-prompt-setting-changed');
 assert.deepEqual(b.response_format.json_schema.schema,SCHEMA);assert.equal(b.max_tokens,OUTPUT_MAX);
 return b;
}

async function ledger(){
 const list=[];
 for(const d of await readdir(resolve('output/private-evaluation'),{withFileTypes:true}))if(d.isDirectory()){
  const p=join(resolve('output/private-evaluation'),d.name,'attempt.json');if(p===join(RUN,'attempt.json'))continue;
  try{const b=await readFile(p),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))list.push({...info(p,b),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 list.sort((a,b)=>a.path.localeCompare(b.path));assert.equal(Math.max(...list.map(x=>x.capMicroUSD)),CURRENT_CAP,'budget-needs-reconciliation');return list;
}

// Additional bounded novelty check against the just-inspected FCD scenes.
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ')??'';
const words=s=>{const a=norm(s).split(' '),g=new Set();for(let i=0;i<=a.length-5;i++)g.add(a.slice(i,i+5).join(' '));return g;};
const sim=(a,b)=>{let n=0;for(const x of a)if(b.has(x))n++;return n/(a.size+b.size-n)||0;};
const text=e=>e.messages.map(m=>m.parts.map(p=>p.text).join(' '));
export function recentOverlap(corpus,old){
 const rows=[];
 for(const e of corpus)for(const view of ['last-A+B','full-prefix']){
  const a=text(e),s=(view==='last-A+B'?a.slice(-2):a).join(' ');let max=0,closest=null,exact=false;
  for(const b of old){const ts=text(b);for(const candidate of [ts.join(' '),ts.slice(-2).join(' '),...ts]){
   if(norm(s)===norm(candidate))exact=true;
   const v=sim(words(s),words(candidate));if(v>max){max=v;closest=b.id;}
  }}rows.push({target:e.id,view,exact,maximumFiveGramJaccard:max,closest});
 }
 return{threshold:.85,rows,exactMatches:rows.filter(x=>x.exact),nearMatches:rows.filter(x=>x.maximumFiveGramJaccard>=.85),
  limits:'Bounded textual check, not proof of semantic independence, unseen pretraining, or independent human validation.'};
}

async function existingDiagnostic(){
 const corpus=await json(join(BASE,'corpus.json')),current=await json(join(BASE,'semantic-judgments.json')),old=await json(join(BASE,'baseline-judgments.json'));
 const m=await json(join(BASE,'manifest.json')),receipts=await Promise.all(m.requests.map(q=>json(join(BASE,'result-'+q.id+'.json'))));
 const register=buildDiagnostic(corpus,old,current,receipts);
 const cr=resolve('output/private-evaluation/2026-11-05-postanalysis-cr-ro-en-1');
 const cc=await json(join(cr,'corpus.json')),review=await json(join(cr,'semantic-judgments.json'));
 const crRows=review.rows.flatMap(r=>['repair','reflection'].map(center=>({targetId:r.targetId,center,language:r.inputLanguage,
  authorB:cc.find(e=>e.id===r.targetId).target.author,messages:cc.find(e=>e.id===r.targetId).messages,
  rubric:RUBRICS.find(x=>x.startsWith(center+':')),claim:r[center].claimAsWritten,judgment:r[center],analysis:r.analysis,
  diagnosticType:r.targetId==='CRD-02-en'&&center==='reflection'?'factual greșită: neagă îndoiala explicită':
   r.targetId==='CRD-07-ro'&&center==='repair'?'verdict în acord, dar descrie o întrebare în locul reformulării efective':
   r.targetId==='CRD-07-ro'&&center==='reflection'?'reconsiderare proprie explicită omisă':
   r.targetId==='CRD-08-ro'&&center==='repair'?'proză mixtă și referință contestată de proprietar':
   r.targetId==='CRD-10-en'&&center==='repair'?'clarificare atribuită nejustificat unui refuz de reconsiderare':'fără eroare demonstrată în relectura existentă',
  ownerContested:r.targetId==='CRD-08-ro'&&center==='repair',historicalScoresUnchanged:true})));
 return{register,crRows};
}

function diagnosticReport(d){
 const lines=['# Diagnostic offline, fără reetichetare sau inferență nouă','',
  'Toate cele 128 de celule pereche sunt în diagnostic.json. Valorile sunt relecturile AI istorice, nu validare umană independentă. Originalele și punctajele rămân intacte.',
  '', 'Concluzii: 99→105/128; concluzie cu explicație susținută: 96→100; cu dovadă citată verificată sau lipsă reală: 77→92. Recuperarea support cu explicație corectă rămâne 67/80. Nu echivalăm câștigul agregat cu acceptarea motorului.',
  '', '## Regresii și erori persistente', ''];
 for(const r of d.register.rows.filter(x=>x.needsIndividualProblemEntry)){
  lines.push('### '+r.targetId+' / '+r.center,'','Autor B: '+r.authorB+'.',
   ...r.history.map(m=>'Istoric '+m.id+': '+m.parts.map(p=>p.text).join(' ')),
   ...r.A.map(m=>'A '+m.id+': '+m.parts.map(p=>p.text).join(' ')),
   ...r.B.map(m=>'B '+m.id+': '+m.parts.map(p=>p.text).join(' ')),
   '', 'Rubrica literală: '+r.rubric,'', 'Referință păstrată: '+r.reference+'.',
   '', 'Baza: '+r.baselineClaim,'', 'Candidatul delimitat, nemodificat: '+r.candidateClaim,
   '', 'Probleme: '+(r.issues.join('; ')||'regresie pe condiția compusă de dovezi')+'.',
   'Tipul explicației: '+r.explanationKind+'.', 'Certitudine: '+r.certainty+'.',
   'Regresii: '+JSON.stringify(r.regressions)+'. Persistentă: '+r.persistentError+'.',
   'Nota relecturii existente: '+r.candidateJudgment.note,'');
 }
 lines.push('## Clarificare și Reflecție: reutilizarea celor 48 de judecăți existente','',
  '45/48 concluzii în acord, 43/48 susținute integral după criteriul istoric. Nu refacem evaluarea și nu amestecăm metricile cu cele patru centre. Toate cele 48 sunt incluse în cr-diagnostic.json.',
  '', 'Delimitările existente permit întrebarea țintită, răspunsul dezambiguizant și autorepararea. Nu cer răspuns ulterior pentru inițiere. Reflecția cere schimbarea propriei perspective, nu acordul sau detalierea unei propuneri. Nu este demonstrată o contradicție nouă în aceste instrucțiuni.', '');
 for(const r of d.crRows.filter(r=>!r.judgment.fullySupportedBehavior||r.ownerContested))lines.push(
  '### '+r.targetId+' / '+r.center,'','Autor B: '+r.authorB+'.',...r.messages.map(m=>m.id+' ['+m.author+']: '+m.parts.map(p=>p.text).join(' ')),
  '', 'Rubrica literală: '+r.rubric,'Afirmație salvată: '+JSON.stringify(r.claim),'Explicație completă salvată: '+r.analysis,
  'Categorie diagnostică: '+r.diagnosticType,
  'Constatarea originală: '+r.judgment.note,
  'Contestat de proprietar: '+r.ownerContested+'. Nicio etichetă sau notă istorică nu este modificată.','');
 lines.push('## Concluzie și ipoteză unică','',
  'Repetarea delimitărilor nu a eliminat confuzia dintre încălcarea restricției și deraiere ori notificare și înțelegere. Nu este demonstrat că promptul explică toate erorile. Există și lipsuri/neexactități de citare, criterii greșite, afirmații factuale greșite și proză mixtă, care rămân distincte.',
  '', 'Unicul control propus schimbă ordinea explicației: detaliu observabil și citat din B, relația concretă cu A când contează, apoi concluzia centrului. Este o ipoteză despre ancorarea răspunsului, nu o demonstrație despre raționamentul intern și nu o remediere garantată. Nu adăugăm alte interdicții sau exemple cu răspunsuri așteptate.',
  '', 'Cele șase referințe FCD contestabile rămân vizibile în registru. O afirmație mixtă nu este declarată automat contradicție logică. O emoție inferată fără dovadă nu este declarată falsă în viața reală.',
  '', 'Reciprocitatea și Ritmul rămân cod local. Cele șase centre comune, reunirea pe participanți și conversațiile complete nu sunt verificate de acest control cu patru centre. Niciun scor de produs nu este activat.','');
 return Buffer.from(lines.join('\n'),'utf8');
}

export async function assemble(){
 const mb=await readFile(join(BASE,'manifest.json')),base=JSON.parse(mb);assert.equal(sha(mb),BASE_SHA);
 const ver=await json(join(BASE,'verification.json'));assert.equal(ver.manifestSha256,BASE_SHA);
 for(const f of [...base.artifacts,...ver.outputs])assert.equal(sha(await readFile(join(BASE,f.path))),f.sha256,'historical-artifact-changed');
 const done=await json(join(BASE,'completion.json'));assert.equal(done.usableAnalyses,32);assert.equal(done.stopped,null);
 const template=await json(join(BASE,base.requests[0].body.path));
 const corpus=entries(),refs=corpus.flatMap(e=>e.references),files={},requests=[],diff=[];
 const overlap=await overlapAudit(corpus),recent=recentOverlap(corpus,await json(join(BASE,'corpus.json')));
 assert.equal(overlap.exactMatches.length+overlap.nearMatches.length+overlap.withinBatchNearMatches.length+recent.exactMatches.length+recent.nearMatches.length,0,'new-scenes-overlap');
 for(const[i,e]of corpus.entries()){
  const arms=(Math.floor(i/2)+i%2)%2?['evidence-first','base']:['base','evidence-first'];
  const pair=Object.fromEntries(['base','evidence-first'].map(a=>[a,buildBody(template,e,a)]));
  assert.deepEqual(pair.base.messages[0],pair['evidence-first'].messages[0]);
  assert.deepEqual({...pair.base,messages:pair['evidence-first'].messages},pair['evidence-first']);
  assert.equal(pair.base.messages[1].content.slice(0,-TASK.length),pair['evidence-first'].messages[1].content.slice(0,-CANDIDATE_TASK.length));
  assert.equal(pair['evidence-first'].messages[1].content,pair.base.messages[1].content.slice(0,-TASK.length)+CANDIDATE_TASK);
  diff.push({target:e.id,changedPaths:['messages[1].content: terminal task sentence only'],systemAndPrefixIdentical:true,otherSettingsIdentical:true,
   before:TASK,after:CANDIDATE_TASK,baseBodySha256:sha(wire(pair.base)),candidateBodySha256:sha(wire(pair['evidence-first']))});
  for(const arm of arms){
   const id=String(requests.length+1).padStart(2,'0'),path='request-'+id+'.json',body=wire(pair[arm]),inputGuard=body.length+4096;
   assert(inputGuard<=98304);files[path]=body;
   requests.push({id,arm,target:e.id,family:e.family,inputLanguage:e.language,outputLanguage:'ro',author:e.target.author,
    body:info(path,body),inputGuard,outputMaximum:OUTPUT_MAX,reservationMicroUSD:Math.ceil((inputGuard*10+OUTPUT_MAX*32)*125/10000),
    visibleMessages:e.target.eligible_ids,A:e.target.A,B:e.target.B,requiresHistory:e.requiresHistory,constructedChallenge:e.constructedChallenge});
  }
 }
 const inventory=Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(CENTERS.map(c=>[c,Object.fromEntries(['support','counter','abstain'].map(v=>[v,refs.filter(r=>r.language===l&&r.center===c&&r.label===v).length]))]))]));
 const diagnostic=await existingDiagnostic();
 files['corpus.json']=pretty(corpus);files['references.json']=pretty(refs);files['rubrics.json']=await readFile(join(BASE,'rubrics.json'));
 files['overlap-check.json']=pretty({historical:overlap,recentInspectedFCD:recent,recentSource:info(join(BASE,'corpus.json'),await readFile(join(BASE,'corpus.json'))),
  manualScope:'New scenario texts, same intended behavioral contrasts. Bounded checks and same-author AI review do not establish independent human reference quality.'});
 files['request-diff.json']=pretty(diff);files['diagnostic.json']=pretty(diagnostic.register);files['cr-diagnostic.json']=pretty({provenance:'Reuse saved AI judgments, no rescoring',rows:diagnostic.crRows});
 files['diagnostic.md']=diagnosticReport(diagnostic);
 const blank={claimAsWritten:null,interpretedLabel:null,interpretationStatus:null,conclusionAgreement:null,concreteCorrectExplanation:null,
  evidenceRelevant:null,evidenceSufficient:null,verifiedRelevantBQuoteInAnalysis:null,realLackForAbstention:null,fullySupported:null,
  positiveBehaviorOmitted:null,unjustifiedObservation:null,contradiction:null,referenceDispute:null,technicalUnavailable:null,note:null};
 files['review-blank.json']=pretty({state:'blank-before-predictions',provenance:'Documented AI review, not independent human validation',
  rows:requests.map(q=>({request:q.id,target:q.target,arm:q.arm,inputLanguage:q.inputLanguage,analysis:null,citationAudit:null,cells:Object.fromEntries(CENTERS.map(c=>[c,structuredClone(blank)]))}))});
 files['protocol.json']=pretty({version:'four-center-evidence-first-controlled-comparison-1',frozenBeforePredictions:true,
  scope:'12 new fictional AI scene families, 24 RO/EN targets, 96 shared reference cells, 48 paired serial requests and 192 planned model judgments. Four centers only; six-center/common/conversation-level integration remains a later stage. Structural calculators unchanged.',
  baseline:'Whole saved delimited configuration, not a retrospective per-center mixture. Both arms rerun on the same NEW targets; historical FCD is diagnosis only.',
  intervention:'Replace one terminal task sentence only; observable detail/B quotation and relevant A/history relationship precede the rubric conclusion. One candidate, no examples or expected labels. No assumption about hidden reasoning or guaranteed improvement.',
  provenance:'Fictional AI-authored scenes and references, same-author consistency/translation check, not blind AI or independent human validation. RO/EN adaptations stay in each of 12 families; no training.',
  boundaries:refs.filter(r=>r.boundary).map(r=>({target:r.targetId,center:r.center,label:r.label,reason:r.rationale})),
  coverage:'Report class inventory per language. Clarity/continuity counter examples are deliberately constructed challenges, not evidence on natural negatives. Listening counter concerns misattribution/restriction. Expression is binary. Small counts and correlated translations preclude product validation.',
  order:'Adjacent arm pairs, counterbalanced by family and language. No previous response in input. Each target sees exactly its own causal prefix and explicit B author. Same system/model/schema/generation/limits in both arms.',
  review:'Read actual claims against the frozen rubric/prefix. Prose labels are reviewer interpretations, not required model fields. Wrong-axis/mixed/inconclusive/contradictory claims remain distinct; missing/incomplete/invalid JSON is technical unavailability, never correct abstention. Report generic-compatible, factual false, unsupported inference, and demonstrated contradiction separately.',
  metrics:'Per center and RO/EN: support/counter recovered over all represented behaviors and over received responses; unjustified observations; correct/concrete explanation; relevant/sufficient evidence; exact/distinct quotes and absence of quotes; justified abstention; corrections/regressions on each axis; technical failures. Fixed denominators include every planned cell. Same prior full metric: correct grounded conclusion plus verified relevant B quote within its analysis, or real justified lack for abstain. Additional erroneous quotes remain visible separately.',
  comparisons:'Paired new-vs-new only. Show all 96 paired reference cells, per-class precision/recall with unknown/inconclusive explicit, and constructed challenges and boundary cells separately without excluding them. No retrospective relabeling, score changes or per-center arm picking.',
  selection:'Development comparison rule, NOT a change to product criteria: advance only if fully supported behavior recovery increases overall in BOTH RO and EN on non-boundary cells, with no per-center/language drop in correct grounded support/counter recovery or increase in unjustified observations. Justified abstention/citation gains alone cannot compensate for lost real behaviors. Otherwise retain whole baseline; report mixed/inconclusive if results or disputed references do not establish a consistent gain. No external-result tuning.',
  execution:'One owner-approved full reservation, 48 serial maximum, no retry/fallback/reformulation. Complete but invalid JSON or semantic errors are retained and continue. Stop for HTTP/auth/schema/transport/incomplete response/wrong model/integrity/usage/time/budget error; unfinished planned cells stay visible.',
  resources:'Same 290 s per-request ceiling; 48*290 s +20 s batch ceiling is a safety maximum, NOT expected duration or evidence of live throughput. Report end-to-end paired times, usage-based estimated costs and unknown actual billing separately.',
  next:'After results one explicit keep/revert/not-solved decision. No automatic next model/prompt/lot, real conversations, integration, deployment or enabled product scores.'});
 const caps=await ledger(),reserve=requests.reduce((n,q)=>n+q.reservationMicroUSD,0);
 const sourceArtifacts=[];
 for(const p of [SELF,resolve('tools/qa/deepinfra-postanalysis/evidence-first-fixtures.mjs'),resolve('tools/qa/deepinfra-postanalysis/evidence-first-diagnostic.mjs'),
  resolve('tools/qa/deepinfra-postanalysis/probe-four-centers.mjs'),resolve('tools/qa/deepinfra-postanalysis/probe-four-centers-delimited.mjs'),
  resolve('tools/qa/deepinfra-postanalysis/probe-minimal-analysis.mjs'),resolve('tools/qa/deepinfra-postanalysis/probe-transport-continuation.mjs'),
  resolve('tools/qa/deepinfra-postanalysis/prepare-paired-details.mjs'),resolve('tools/qa/deepinfra-postanalysis/literal-citations.mjs'),resolve('functions/conversation.postanalysis.contract.mjs')])sourceArtifacts.push(info(p,await readFile(p)));
 const manifest={version:'four-center-evidence-first-comparison-1',state:'prepared-NOT-approved-NOT-dispatched',qaOnly:true,developmentOnly:true,
  model:base.model,endpoint:base.endpoint,method:'POST',requestedCalls:48,paidCalls:0,retries:0,fallback:false,redirects:false,serial:true,
  realConversations:false,deploy:false,productScoresEnabled:false,scope:{targets:24,families:12,sharedReferenceCells:96,plannedModelJudgments:192,centers:CENTERS,inputLanguages:['ro','en'],outputLanguage:'ro',wholeConversationAnalysis:false},
  requests,classInventory:inventory,generation:base.generation,schema:SCHEMA,limitsMs:{perRequest:LIMITS,total:TOTAL_MS},responseBytesMaximum:base.responseBytesMaximum,
  sourceBaseline:{directory:BASE,manifestSha256:BASE_SHA,productAccepted:false},sourceArtifacts,artifacts:Object.entries(files).map(([p,b])=>info(p,b)),
  budgetMicroUSD:{currentApprovedCap:CURRENT_CAP,priorReserved:CURRENT_CAP,currentAvailable:0,requestedReservation:reserve,requestedCumulativeCap:CURRENT_CAP+reserve,
   newReservationApproved:false,retainAllPreviousReservations:true,basis:base.budgetMicroUSD.basis,previousAttemptCaps:caps},
  launchGate:'Owner must explicitly approve the NEW cumulative cap in terminal; exact manifest hash and approved-cap flag required. Preparation/status/tests cannot authorize or dispatch paid inference.'};
 assert.equal(refs.length,96);assert.equal(requests.length,48);return{manifest,files,corpus,refs};
}

async function exclusive(path,data){const f=await open(path,'wx');try{await f.writeFile(data);await f.sync();}finally{await f.close();}}
const receipt=(name,x)=>exclusive(join(RUN,name),pretty(x));
export function verifyApproval(args,m,h){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+h,'--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'explicit-budget-and-manifest-approval-required');}
export async function verifyFrozen(){
 const names=(await readdir(RUN)).sort();assert(!names.includes('attempt.json'),'batch-already-attempted-no-retry');
 const c=await assemble(),mb=await readFile(join(RUN,'manifest.json'));assert.deepEqual(mb,pretty(c.manifest),'manifest-bytes-changed');
 assert.deepEqual(names,['manifest.json',...Object.keys(c.files)].sort(),'prepared-directory-changed');
 for(const a of c.manifest.artifacts)assert.deepEqual(await readFile(join(RUN,a.path)),c.files[a.path],'prepared-artifact-changed');
 return{...c,manifestSha:sha(mb)};
}
async function paid(args,key){
 assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-blocker-key-missing-or-invalid-in-this-process');
 const start=performance.now(),stop=start+TOTAL_MS,prep=start+LIMITS.prepare,token=randomUUID();
 const timer=(until,reason)=>setTimeout(()=>{console.error(reason);process.exit(1);},Math.max(0,Math.ceil(until-performance.now())));
 const watchdog=timer(stop,'batch-total-deadline-reservation-kept-no-retry');let phase=timer(prep,'preparation-deadline-no-dispatch'),owns=false;
 try{
  await exclusive(LOCK,JSON.stringify({token,pid:process.pid,run:RUN}));owns=true;
  const c=await verifyFrozen(),m=c.manifest,b=m.budgetMicroUSD;verifyApproval(args,m,c.manifestSha);assert(performance.now()<prep,'preparation-deadline-no-dispatch');
  await receipt('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,callsMaximum:48,retries:0,fallback:false,
   ownerApproval:'Explicit exact manifest and NEW cumulative cap CLI approval',priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap});
  clearTimeout(phase);phase=null;const results=[];let stopped=null;
  for(const q of m.requests){
   assert(performance.now()<stop-LIMITS.total,'insufficient-time-for-next-request');const bytes=c.files[q.body.path];assert.equal(sha(bytes),q.body.sha256,'request-integrity-before-send');
   await receipt('attempt-'+q.id+'.json',{at:new Date().toISOString(),requestSha256:q.body.sha256,manifestSha256:c.manifestSha,target:q.target,arm:q.arm,reservationPartOfBatchMicroUSD:q.reservationMicroUSD,noRetry:true});
   console.log(q.id+'/48 '+q.target+' / '+q.arm+': o singură cerere; nu relansa.');
   const until=Math.min(performance.now()+LIMITS.total,stop-LIMITS.save);
   const outcome=await receive(bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:m.responseBytesMaximum,networkUntil:until-LIMITS.save});
   phase=timer(Math.min(performance.now()+LIMITS.save,until),'receipt-deadline-reservation-kept-no-retry');
   const r=assessMinimal(outcome,q,m.model,key),e=c.corpus.find(e=>e.id===q.target),citationAudit=auditLiteralCitations(r.usableAnalysis?r.analysis:null,e.messages);
   await receipt('result-'+q.id+'.json',{...r,target:q.target,arm:q.arm,family:q.family,inputLanguage:q.inputLanguage,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,citationAudit,meteringUnknown:r.conservativeCostMicroUSD===null,noRetry:true});
   if(r.reply!==null)await exclusive(join(RUN,'reply-'+q.id+'.txt'),r.reply);if(r.analysis!==null)await exclusive(join(RUN,'analysis-'+q.id+'.txt'),r.analysis);
   clearTimeout(phase);phase=null;results.push(r);
   console.log(JSON.stringify({target:q.target,arm:q.arm,usableAnalysis:r.usableAnalysis,JSONStatus:r.jsonValidation.status,costEstimateUSD:r.providerEstimatedCostUSD}));
   if(r.transport.error||!r.completeReply||r.outsideReservation===true){stopped=r.transport.error||(r.outsideReservation?'budget-or-usage-guard-exceeded':'incomplete-or-empty-raw-reply');break;}
  }
  phase=timer(Math.min(performance.now()+LIMITS.save,stop),'completion-deadline-reservation-kept-no-retry');
  const out={at:new Date().toISOString(),elapsedMs:performance.now()-start,plannedRequests:48,attemptedRequests:results.length,completeReplies:results.filter(r=>r.completeReply).length,
   JSONConforming:results.filter(r=>r.jsonValidation.status==='valid').length,usableAnalyses:results.filter(r=>r.usableAnalysis).length,plannedBehaviorJudgments:192,
   semanticReview:'pending-not-automatically-scored',stopped,noNextRun:true,capMicroUSD:b.requestedCumulativeCap};
  await receipt('completion.json',out);return out;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}

if(process.argv[1]&&resolve(process.argv[1])===SELF){
 try{const args=process.argv.slice(2);
  if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
  else if(args.length===1&&args[0]==='--prepare'){
   const c=await assemble();await mkdir(RUN);for(const[n,b]of Object.entries(c.files))await exclusive(join(RUN,n),b);await receipt('manifest.json',c.manifest);
   const v=await verifyFrozen();console.log(JSON.stringify({status:'prepared-not-approved-no-paid-calls',manifestSha256:v.manifestSha,budgetMicroUSD:c.manifest.budgetMicroUSD,requests:48,judgments:192}));
  }else if(!args.length){const c=await verifyFrozen();console.log(JSON.stringify({status:'verified-not-dispatched',manifestSha256:c.manifestSha,budgetMicroUSD:c.manifest.budgetMicroUSD,paidCalls:0}));}
  else throw new Error('one-explicit-mode-required');
 }catch(e){console.error(/^[a-z0-9-]{1,140}$/.test(e.message)?e.message:'local-check-failed');process.exitCode=1;}
}
