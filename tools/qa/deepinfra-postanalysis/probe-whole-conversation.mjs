// Fictional QA preparation/status is offline. Only an exact, owner-approved CLI dispatches.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {LOCK,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {SCHEMA,assessMinimal} from './probe-minimal-analysis.mjs';
import {splitSixV2,VERSION as PARSER} from './full-eight-parser-v2.mjs';
import {SEMANTIC,NAMES} from './full-eight-presentation.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {SELECTION,OPENING,SCOPE,TASK,RULE,importantSpecs,CONTROL_SPECS,SEQUENCES} from './whole-conversation-protocol.mjs';

const ROOT=resolve('output/private-evaluation'),SELF=fileURLToPath(import.meta.url);
export const RUN=join(ROOT,'2026-11-11-postanalysis-whole-conversation-1');
export const PRIOR_CAP=1993821,OUTPUT_MAX=6144;
export const LIMITS={prepare:10000,headers:360000,body:30000,save:10000,total:410000};
const TOTAL=4*LIMITS.total+20000,MAX_BYTES=1048576;
const MODEL='meta-llama/Llama-3.3-70B-Instruct-Turbo',ENDPOINT='https://api.deepinfra.com/v1/openai/chat/completions';
const HASHES={
 '2026-11-08-postanalysis-full-eight-1':'bf72c28a2065bb1a95756112a5a67254aa1f3e540086dfdccb1ed3eaae05505f',
 '2026-11-09-postanalysis-fresh-paired-eight-1':'18f3b6cf3d029ba66901e8b267e01c4c5a440145972ca0ae4db8605598791674'
};
const json=async p=>JSON.parse(await readFile(p,'utf8')),pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
export function candidateSystem(base){
 const lines=base.split('\n');
 assert(lines[0].startsWith('Analizezi textul unei conversații fictive.'));
 assert(lines[1].startsWith('Evaluează contribuția autorului B, nu personalitatea.'));
 return [OPENING,SCOPE,...lines.slice(2)].join('\n');
}
export function wholeInput(c){
 return 'Conversație fictivă încheiată, integrală: '+c.id+'\nParticipanți: P1, P2. Ordinea este cea de mai jos. '+
 'Pentru o intervenție B, A este intervenția precedentă a interlocutorului; contribuția inițială nu are A.\n<conversatie>\n'+
 c.messages.map((m,i)=>'['+m.id+' | '+c.targets[i].id+' | autor '+m.author+' | A: '+(i?c.messages[i-1].id:'absentă')+']\n'+m.parts.map(p=>'['+p.id+'] '+p.text).join('\n')).join('\n\n')+
 '\n</conversatie>\n\n'+TASK;
}
export function splitParticipants(analysis,messages){
 if(typeof analysis!=='string')return{status:'technical-unavailable',participants:{},unassignedText:null};
 const citations=auditLiteralCitations(analysis,messages),re=/^Participant (P[12]):[ \t]*\r?$/gmu;
 const headings=[...analysis.matchAll(re)].filter(m=>!citations.occurrences.some(q=>m.index>=q.analysisStartUTF16&&m.index<q.analysisEndUTF16));
 const participants={};
 for(const p of ['P1','P2']){
  const own=headings.filter(h=>h[1]===p);
  if(own.length!==1){participants[p]={status:own.length?'ambiguous-duplicate-participant':'participant-not-delimited',sections:null};continue;}
  const h=own[0],start=h.index+h[0].length,end=headings.find(x=>x.index>h.index)?.index??analysis.length;
  const parsed=splitSixV2(analysis.slice(start,end),messages);
  participants[p]={status:parsed.status,start,end,text:analysis.slice(start,end),sections:parsed.sections,diagnostics:parsed.diagnostics};
 }
 const preamble=analysis.slice(0,headings[0]?.index??analysis.length);
 return{status:['P1','P2'].every(p=>participants[p].status==='all-six-delimited')&&!preamble.trim()?'all-twelve-delimited':'attribution-incomplete-or-ambiguous',
  participants,unassignedText:preamble,citationAudit:citations,sourceOffsets:'Participant offsets absolute UTF-16; center offsets relative to its participant block. Text is never rewritten.',semanticCorrectness:'not-inferred'};
}
export function previewSection(section){
 if(section?.status!=='available')return{status:'unavailable-not-abstain',text:null};
 const text=section.fragments[0].text,h=[...text.matchAll(/^Dovezi:[^\S\n]*/gmu)];
 if(h.length!==1)return{status:'evidence-line-not-unambiguously-separated',text:null};
 return{status:'available-unreviewed-model-text',text:text.slice(0,h[0].index),evidenceText:text.slice(h[0].index)};
}
async function ledger(held){
 try{const x=await json(LOCK);assert(held&&x.token===held,'qa-lock-in-use');}catch(e){if(e.code!=='ENOENT')throw e;}
 const caps=[];
 for(const d of (await readdir(ROOT,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name)))if(d.isDirectory()&&join(ROOT,d.name)!==RUN){
  const p=join(ROOT,d.name,'attempt.json');try{const b=await readFile(p),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))caps.push({...info(p,b),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 assert.equal(Math.max(...caps.map(x=>x.capMicroUSD)),PRIOR_CAP,'shared-budget-needs-reconciliation');return caps;
}
export async function assemble(held=null){
 const caps=await ledger(held),sources=new Map(),files={},conversations=[],references=[],structural=[],baseline=[],reviews=[],baselines=[];
 const load=async p=>{const b=await readFile(p);sources.set(p,info(p,b));return b;};
 const obj=async(d,n)=>JSON.parse(await load(join(d,n)));let template,oldTask;
 for(const s of SELECTION){
  const dir=join(ROOT,s.run),mb=await load(join(dir,'manifest.json'));assert.equal(sha(mb),HASHES[s.run]);const m=JSON.parse(mb);
  const frozenObj=async n=>{const b=await load(join(dir,n)),a=m.artifacts.find(x=>x.path===n);assert(a,'historical-artifact-not-pinned');assert.equal(sha(b),a.sha256,'historical-artifact-changed');return JSON.parse(b);};
  const c=(await frozenObj('conversations.json')).find(c=>c.id===s.id);assert(c?.closed);conversations.push(c);
  references.push(...(await frozenObj('references.json')).filter(r=>r.conversationId===s.id));
  structural.push(...(await frozenObj(s.run.includes('fresh-paired')?'structural.json':'structural-facts.json')).filter(r=>r.conversationId===s.id));
  const rev=await obj(dir,s.run.includes('fresh-paired')?'offline-review-v1/comparison.json':'semantic-judgments.json');
  reviews.push(...(Array.isArray(rev)?rev.filter(r=>r.conversationId===s.id).map(r=>r.base):rev.rows.filter(r=>r.conversationId===s.id)));
  const qs=m.requests.filter(q=>q.conversationId===s.id&&(!q.arm||q.arm==='base')).sort((a,b)=>a.ordinal-b.ordinal);
  assert.equal(qs.length,c.messages.length,'baseline-contributions-missing');assert.equal(new Set(qs.map(q=>q.ordinal)).size,qs.length);
  for(const q of qs){
   const b=await load(join(dir,q.body.path));assert.equal(sha(b),q.body.sha256);const body=JSON.parse(b),r=await obj(dir,'result-'+q.id+'.json');
   assert(r.completeReply&&r.usableAnalysis,'baseline-not-complete');assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,HASHES[s.run]);
   assert.deepEqual(JSON.parse(r.reply),{analysis:r.analysis},'historical-json-decoding-mismatch');
   assert.equal((await load(join(dir,'analysis-'+q.id+'.txt'))).toString('utf8'),r.analysis,'historical-analysis-text-changed');
   assert.equal((await load(join(dir,'reply-'+q.id+'.txt'))).toString('utf8'),r.reply,'historical-raw-reply-changed');
   assert.equal(body.model,MODEL);assert.equal(m.endpoint,ENDPOINT);assert.deepEqual(body.response_format.json_schema.schema,SCHEMA);
   if(!template){template=body;oldTask=(await load(join(dir,'task.txt'))).toString('utf8');}
   const {messages,...rest}=body,{messages:unused,...original}=template;assert.deepEqual(rest,original,'historical-configuration-not-identical');
   assert.equal(messages[0].content,template.messages[0].content);assert(messages[1].content.endsWith(oldTask));
   const prefix=c.messages.slice(0,q.ordinal+1),parsed=splitSixV2(r.analysis,prefix);
   baseline.push({conversationId:c.id,language:c.language,participant:q.author,target:q.target,ordinal:q.ordinal,sourceDirectory:dir,request:q.id,
    requestSha256:q.body.sha256,analysisSha256:sha(Buffer.from(r.analysis)),analysis:r.analysis,parsed,transport:r.transport,usage:r.usage,providerEstimatedCostUSD:r.providerEstimatedCostUSD});
  }
  baselines.push({conversationId:c.id,sourceManifestSha256:HASHES[s.run],contributions:qs.length,baseReruns:0});
 }
 assert.equal(conversations.flatMap(c=>c.messages).length,36);assert.equal(references.length,216);assert.equal(reviews.length,216);assert.equal(structural.length,8);
 const important=importantSpecs().map(s=>({...s,references:s.referenceIds.map(id=>{const r=references.find(r=>r.id===id);assert(r);assert.equal(r.author,s.participant);return r;})}));
 const controls=CONTROL_SPECS.map(([conversationId,participant,center,turn,expected])=>{const r=references.find(r=>r.id===conversationId+':t'+turn+':'+center);assert(r&&r.label==='abstain');return{conversationId,participant,center,expected,reference:r};});
 const requests=[],system=candidateSystem(template.messages[0].content);
 for(const c of conversations){
  const id=String(requests.length+1).padStart(2,'0'),body={...template,max_tokens:OUTPUT_MAX,messages:[{role:'system',content:system},{role:'user',content:wholeInput(c)}]},b=Buffer.from(JSON.stringify(body));
  const path='request-'+id+'.json',inputGuard=b.length+4096;assert(inputGuard+OUTPUT_MAX<=98304,'full-conversation-does-not-fit-no-truncation');files[path]=b;
  requests.push({id,conversationId:c.id,inputLanguage:c.language,participants:['P1','P2'],body:info(path,b),inputGuard,outputMaximum:OUTPUT_MAX,
   reservationMicroUSD:Math.ceil((inputGuard*10+OUTPUT_MAX*32)*125/10000),visibleMessages:c.messages.map(m=>m.id),messages:c.messages.length,completeTranscript:true});
 }
 files['base-system.txt']=Buffer.from(template.messages[0].content);files['candidate-system.txt']=Buffer.from(system);
 files['base-task.txt']=Buffer.from(oldTask);files['candidate-task.txt']=Buffer.from(TASK);
 files['prompt-diff.json']=pretty({system:{replaceFirstTwoLines:{before:template.messages[0].content.split('\n').slice(0,2),after:[OPENING,SCOPE]},remainingLines:'byte-identical; includes all six rubrics and existing delimitations'},userTask:{before:oldTask,after:TASK},
  input:'Replace one A+B prefix with the complete original ordered transcript, authors, message/part/turn IDs and previous-message mapping. No references, previous predictions or timestamps.',generation:{onlyChange:{max_tokens:{before:template.max_tokens,after:OUTPUT_MAX}},unchanged:['model','temperature','top_p','n','stream','response_format']}});
 files['conversations.json']=pretty(conversations);files['references.json']=pretty(references);files['historical-reviews.json']=pretty(reviews);files['structural.json']=pretty(structural);
 files['baseline-per-turn.json']=pretty(baseline);files['important-behaviors.json']=pretty(important);files['negative-controls.json']=pretty(controls);files['sequence-reference.json']=pretty(SEQUENCES);files['protocol.json']=pretty(RULE);
 files['clarity-coverage-checklist.json']=pretty(references.filter(r=>r.center==='clarity'));
 files['review-blank.json']=pretty({provenance:'AI development review; not independent human validation',state:'blank-before-candidate-predictions',
  important:important.map(x=>({id:x.id,base:{recovered:null,explanationCorrect:null,evidenceSufficient:null,locator:null,note:null},candidate:{recovered:null,explanationCorrect:null,evidenceSufficient:null,locator:null,note:null}})),
  sequences:SEQUENCES.map(s=>({conversationId:s.conversationId,baseCorrectEvolution:null,candidateCorrectEvolution:null,missingSteps:null,wrongAttribution:null,note:null})),
  participantCenters:conversations.flatMap(c=>['P1','P2'].flatMap(p=>SEMANTIC.map(center=>({conversationId:c.id,participant:p,center,baseClaims:null,candidateClaims:null,claims:[],technicalGap:null,summary:null})))),
  claimFields:['verbatim','sourceOffsets','participant','center','contributionOrSequence','correctConcreteObservation','interpretedLabel','explanationCorrect','relevantEvidence','sufficientEvidence','exactQuotes','wrongOwner','futureKnowledge','duplicateOf','unsupportedGenerality','referenceDispute','note'],
  note:'Enumerate ALL atomic claims for both arms, not only inventory matches. Review fields start null, never auto-filled from nonempty output. All historical review judgments stay in separate unchanged snapshot.'});
 const measurements=conversations.map((c,i)=>{const q=requests[i],old=baseline.filter(b=>b.conversationId===c.id),usage=old.map(x=>x.usage?.output).filter(Number.isFinite);
  let envelope='';for(const p of ['P1','P2']){envelope+='Participant '+p+':\n';for(const center of SEMANTIC){const fs=old.filter(x=>x.participant===p).flatMap(x=>x.parsed.sections[center].status==='available'?x.parsed.sections[center].fragments:[]).sort((a,b)=>Buffer.byteLength(b.text)-Buffer.byteLength(a.text));assert(fs.length);envelope+=fs[0].text+'\n';}}
  const observedTwelveSectionEnvelopeBytes=Buffer.byteLength(JSON.stringify({analysis:envelope})),plannedByteAllowance=Math.ceil(observedTwelveSectionEnvelopeBytes*1.5)+512;
  assert(plannedByteAllowance<=OUTPUT_MAX,'output-planning-envelope-exceeds-cap');
  return{conversationId:c.id,turns:c.messages.length,characters:c.messages.reduce((s,m)=>s+m.parts.map(p=>p.text).join('').length,0),requestBytes:q.body.bytes,inputTokenGuard:q.inputGuard,
   outputMaximum:OUTPUT_MAX,combinedGuard:q.inputGuard+OUTPUT_MAX,historicalOutputTokensSum:usage.reduce((s,n)=>s+n,0),historicalOutputTokensMean:usage.reduce((s,n)=>s+n,0)/usage.length,
   planningEnvelope:{participantCenterSections:12,method:'For sizing only, select the longest existing automatically delimited section per participant/center, concatenate all 12, measure its JSON UTF-8 bytes. Not a new baseline or semantic selection.',observedTwelveSectionEnvelopeBytes,extraProseFactor:1.5,reservedSerializationAndHeadings:512,plannedByteAllowance},
   guarantee:false,tokenizerMeasurement:false,note:'6144 output tokens permits the measured 12-section prose envelope plus 50% and 512 bytes using the existing conservative byte-based planning convention, NOT actual tokenization or a guarantee of finishing. No per-center character cap is sent. Full-turn outputs are longer and are not simply concatenated for this candidate. Length/timeout is incomplete, no automatic split or paid repair.'};});
 files['size-measurement.json']=pretty(measurements);
 for(const n of ['probe-whole-conversation.mjs','whole-conversation-protocol.mjs','test-whole-conversation.mjs','full-eight-parser-v2.mjs','full-eight-presentation.mjs','literal-citations.mjs',
  'probe-minimal-analysis.mjs','probe-free-explanation.mjs','probe-transport-continuation.mjs','prepare-paired-details.mjs']){const b=await load(fileURLToPath(new URL('./'+n,import.meta.url)));if(n==='full-eight-parser-v2.mjs')assert.equal(sha(b),'acf4f04888fe04695cd914f814a7c2e9b4678615fd10b2e86e4a8a709ff6149b','parser-v2-changed');}
 const reservation=requests.reduce((s,q)=>s+q.reservationMicroUSD,0);
 const manifest={version:'whole-conversation-versus-saved-turns-1',state:'prepared-owner-approval-required',qaOnly:true,developmentOnly:true,realConversations:false,deploy:false,productScoresEnabled:false,
  model:MODEL,endpoint:ENDPOINT,method:'POST',generation:{temperature:template.temperature,top_p:template.top_p,n:template.n,stream:template.stream,max_tokens:OUTPUT_MAX},schema:template.response_format,
  scope:{conversations:4,participants:8,messages:36,historicalTurnReferenceCells:216,historicalAutomaticallyDelimitedSections:baseline.reduce((s,b)=>s+SEMANTIC.filter(c=>b.parsed.sections[c].status==='available').length,0),
   historicalParserGaps:baseline.flatMap(b=>SEMANTIC.filter(c=>b.parsed.sections[c].status!=='available').map(c=>({target:b.target,center:c,status:b.parsed.sections[c].status}))),
   candidateParticipantCenterSections:48,structuralCenters:2,structuralInSemanticDenominator:false,importantBehaviors:important.length,controls:controls.length,sequences:SEQUENCES.length},
  selection:SELECTION,baseline:baselines,parser:{inner:PARSER,participantWrapper:'exact-line-participant-headers-1',semanticInference:false},
  requestedCalls:4,paidCalls:0,serial:true,retries:0,fallback:false,redirects:false,order:SELECTION.map(s=>s.id),limitsMs:{perRequest:LIMITS,total:TOTAL},responseBytesMaximum:MAX_BYTES,requests,
  sources:[...sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),artifacts:Object.entries(files).map(([p,b])=>info(p,b)),
  budgetMicroUSD:{priorReserved:PRIOR_CAP,currentApprovedCap:PRIOR_CAP,currentAvailable:0,requestedReservation:reservation,requestedCumulativeCap:PRIOR_CAP+reservation,retainAllReservations:true,previousAttemptCaps:caps,
   basis:'Pinned existing QA rate basis, not a current price/invoice: ceil(1.25*(inputGuard*0.10+outputMaximum*0.32)) microUSD per request; inputGuard=serialized bytes+4096, not measured tokens. Entire new reservation retained on interruption; known usage/cost recorded separately.'}};
 const report=['# Pregătire: conversație integrală versus baza pe ture','',
  'Stare: offline, zero apeluri noi; patru cereri se pot porni numai de proprietar cu hashul și plafonul exact. Nicio integrare, sinteză API suplimentară, înlocuire automată a bazei sau activare de scoruri.','',
  ...SELECTION.map(s=>'- '+s.id+' — '+s.topic+'.'),'',
  '36 contribuții originale; 8 participanți; 216 referințe istorice păstrate, 214 secțiuni delimitate automat. Cele 2 lipsuri tehnice ale parserului sunt în manifest, nu sunt abțineri. Candidatul are 48 secțiuni participant/centru, nu 216 verdicturi obligatorii. Reciprocitatea și Ritmul sunt aceleași observații locale pentru ambele variante; timestampurile sunt sintetice.','',
  'Selecția este cunoscută și de dezvoltare. Relatarea unei preferințe a altcuiva apare explicit în conversația EN despre haine, amestecată cu o poziție proprie; nu pretindem acoperire completă RO/EN a fiecărui contrast. Șapte referințe de graniță rămân neschimbate și se raportează separat.','',
  '## Modificarea exactă','',
  'prompt-diff.json păstrează textul înainte/după. Se înlocuiesc numai primele două linii de scop ale systemului și sarcina finală din user; restul systemului, toate rubricile și schema minimală sunt identice. Intrarea devine conversația integrală. Temperatura 0, top_p 1, n 1, stream false rămân; max_tokens crește explicit 2304 → 6144 pentru ambii participanți.','',
  '## Referințe și criterii fixate','',
  '27 comportamente importante cu surse, 6 controale pentru afirmații nejustificate, 4 secvențe de evoluție și o listă suplimentară cu toate cele 36 contribuții pentru Claritate. Nu trimitem niciunul dintre aceste răspunsuri modelului. Referințele și relecturile sunt AI, nu validare umană independentă.','',
  RULE.matching,'',RULE.advance,'',RULE.evidence,'',RULE.presentation,'',
  'În raport se numără separat toate afirmațiile atomice, constatările concrete corecte, omisiunile inventarului, atribuirea greșită, explicațiile de evoluție, repetițiile și generalitățile nesusținute, per centru/limbă/participant. Nu deducem procente sau bare de produs. Nu folosim lungimea redusă drept succes.','',
  '## Dimensiune și buget','',
  ...measurements.map(x=>'- '+x.conversationId+': '+x.requestBytes+' bytes cerere; guard input '+x.inputTokenGuard+'; maximum output '+OUTPUT_MAX+'; înveliș istoric 12 secțiuni '+x.planningEnvelope.observedTwelveSectionEnvelopeBytes+' bytes; plan output cu marjă '+x.planningEnvelope.plannedByteAllowance+' bytes.'),'',
  'Guardurile sunt estimări conservatoare pe bytes, nu tokenizare reală. Nu se scurtează conversațiile. Un răspuns terminat la limită sau expirat rămâne incomplet; nu se reia și nu se împarte automat.','',
  'Rezervă suplimentară: '+(reservation/1e6).toFixed(6)+' USD. Plafon conservator anterior: '+(PRIOR_CAP/1e6).toFixed(6)+' USD. Plafon nou necesar: '+((PRIOR_CAP+reservation)/1e6).toFixed(6)+' USD. Tariful de calcul este reperul QA deja folosit, nu o factură sau un preț actual verificat; rezervele vechi nu se eliberează.','',
  '10 s pregătire; 360 s așteptare headere; 30 s recepție body; 10 s salvare; maximum 410 s per cerere. Lot serial de maximum 27 min 40 s, nu estimare de latență. Eroarea completă de format păstrează costul și continuă; eroarea de transport/schema endpoint/autentificare, rezultat incomplet, usage necunoscut sau depășire de guard oprește lotul fără retry.','',
  'După rulare: participant-qa-comparison.md păstrează baza originală și candidatul cu dovezi; participant-preview.md arată numai paragrafele candidatului și faptele structurale. O previzualizare scurtă a bazei fără citatele integrate nu se fabrică prin tăierea afirmațiilor. Această asimetrie de prezentare se raportează explicit. Relectura semantică rămâne necesară; fișa ei are câmpurile necompletate.',''];
 files['preparation.md']=Buffer.from(report.join('\n'));
 manifest.artifacts=Object.entries(files).map(([p,b])=>info(p,b));
 return{manifest,files,conversations,structural,baseline,important};
}
async function exclusive(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const save=(name,x)=>exclusive(join(RUN,name),pretty(x));
export function approval(args,m,h){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+h,'--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'exact-manifest-and-cap-required');}
export async function frozen(held=null){
 const names=await readdir(RUN);assert(!names.includes('attempt.json'),'already-attempted-no-retry');const c=await assemble(held),mb=await readFile(join(RUN,'manifest.json'));
 assert.deepEqual(mb,pretty(c.manifest),'manifest-changed');assert.deepEqual(names.sort(),['manifest.json',...Object.keys(c.files)].sort(),'prepared-artifacts-changed');
 for(const [p,b]of Object.entries(c.files))assert.deepEqual(await readFile(join(RUN,p)),b,'artifact-changed');return{...c,manifestSha:sha(mb)};
}
export async function execute(c,key,{send,saveAttempt,saveResult,deadline}){
 const results=[];let stopped=null;
 for(const q of c.manifest.requests){
  if(performance.now()+LIMITS.total>deadline){stopped='insufficient-time-before-next-dispatch';break;}
  const b=c.files[q.body.path];assert.equal(sha(b),q.body.sha256,'request-integrity-before-send');await saveAttempt(q);
  const until=performance.now()+LIMITS.total;
  const outcome=await send(b,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:MAX_BYTES,networkUntil:until-LIMITS.save});
  const r=assessMinimal(outcome,q,MODEL,key),conv=c.conversations.find(x=>x.id===q.conversationId);
  const record={...r,request:q.id,conversationId:q.conversationId,inputLanguage:q.inputLanguage,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,
   parsed:splitParticipants(r.usableAnalysis?r.analysis:null,conv.messages),noRetry:true};
  await saveResult(record,until);results.push(record);
  if(r.transport.error||!r.completeReply||r.outsideReservation===true||!r.usage){stopped=r.transport.error??(!r.usage?'unknown-usage-reserve-retained':r.outsideReservation?'budget-guard-exceeded':'incomplete-reply');break;}
 }
 return{results,stopped};
}
export function presentations(c,results){
 const participants=[];
 for(const conv of c.conversations)for(const p of ['P1','P2']){
  const r=results.find(r=>r.conversationId===conv.id),old=c.baseline.filter(x=>x.conversationId===conv.id&&x.participant===p),s=c.structural.find(x=>x.conversationId===conv.id&&x.participant===p);
  const centers=Object.fromEntries(SEMANTIC.map(center=>[center,{base:old.map(x=>({target:x.target,analysisSha256:x.analysisSha256,sourceDirectory:x.sourceDirectory,request:x.request,...x.parsed.sections[center]})),
   candidate:r?.parsed.participants[p]?.sections?.[center]??{status:'technical-unavailable',fragments:[]},candidatePreview:previewSection(r?.parsed.participants[p]?.sections?.[center])}]));
  for(const center of ['reciprocity','rhythm'])centers[center]={kind:'same-local-structural-facts-both-arms',observations:s.observations[center],provenance:s.provenance,
   denominator:{messages:conv.messages.length,ownTurns:conv.targets.filter(t=>t.author===p).length,ownReplySamples:s.observations.rhythm.selfReplyTiming.samples},syntheticTimes:true,interpretationAccepted:false,score:null};
  participants.push({conversationId:conv.id,language:conv.language,participant:p,centers});
 }
 return{version:'whole-conversation-versus-turns-presentation-1',participants,extraSynthesisCalls:0,semanticReview:'pending-not-inferred',productAccepted:false};
}
function markdown(view,{qa=false}={}){
 const lines=[qa?'# Comparație QA — toate textele și dovezile':'# Previzualizare diagnostică a candidatului — opt centre','',qa?
 'Baza este reunită fără rescriere. Paragrafele și dovezile candidatului rămân integrale. Secțiunile nelocalizate se verifică separat în textul brut; nu sunt abțineri.':
 'Nu este rezultat de produs acceptat. Paragrafe originale, fără linia separată Dovezi; acestea rămân în raportul QA. Baza originală nu separa citatele de text, deci nu fabricăm o nouă sinteză a ei pentru această previzualizare.',''];
 for(const p of view.participants){lines.push('## '+p.conversationId+' — '+p.participant,'');for(const center of SEMANTIC){const x=p.centers[center];lines.push('### '+NAMES[center],'');
   if(qa){lines.push('Baza pe ture:','');for(const o of x.base)lines.push(o.status==='available'?o.fragments[0].text:'[secțiune indisponibilă tehnic; textul brut rămâne în baseline-per-turn.json]','');lines.push('Candidatul pe conversație:','');}
   lines.push(qa?(x.candidate.status==='available'?x.candidate.fragments[0].text:'[secțiune indisponibilă]'):(x.candidatePreview.text??'[previzualizare indisponibilă tehnic, nu abținere]'),'');}
  const re=p.centers.reciprocity.observations,ry=p.centers.rhythm.observations;
  lines.push('### Reciprocitate','',`Ai trimis ${re.self.messages} din ${re.self.messages+re.partner.messages} mesaje, în ${re.self.turns} ture; interlocutorul a avut ${re.partner.turns} ture.`,'',
   '### Ritm','',`Timpul median dintre mesajul interlocutorului și răspunsul tău a fost ${ry.selfReplyTiming.medianMs/1000} secunde, din ${ry.selfReplyTiming.samples} intervale eligibile.`,'',
   'Timpii sunt sintetici în acest exemplu QA. Nu indică citirea, disponibilitatea, personalitatea sau un scor de calitate.','');
 }
 return lines.join('\n');
}
async function paid(args,key){
 assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-key-missing-or-invalid');
 const start=performance.now(),deadline=start+TOTAL,token=randomUUID();let owns=false,phase;
 const watchdog=setTimeout(()=>{console.error('batch-deadline-no-retry-reserve-retained');process.exit(1);},TOTAL);
 const timer=ms=>setTimeout(()=>{console.error('local-phase-timeout-no-retry');process.exit(1);},ms);
 try{
  phase=timer(LIMITS.prepare);await exclusive(LOCK,pretty({token,pid:process.pid,run:RUN}));owns=true;
  console.log('Verific hashurile și bugetul; niciun apel trimis încă.');const c=await frozen(token),m=c.manifest,b=m.budgetMicroUSD;approval(args,m,c.manifestSha);
  assert(performance.now()-start<LIMITS.prepare,'preparation-timeout-no-dispatch');await save('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,priorReservedMicroUSD:b.priorReserved,
   reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,callsMaximum:4,retries:0,fallback:false});clearTimeout(phase);phase=null;
  const run=await execute(c,key,{send:receive,deadline:deadline-10000,saveAttempt:async q=>{await save('attempt-'+q.id+'.json',{request:q.id,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,at:new Date().toISOString(),noRetry:true});console.log(q.id+'/04 — '+q.conversationId+'; cerere unică, nu relansa.');},
   saveResult:async(r,until)=>{phase=timer(Math.max(0,Math.min(LIMITS.save,until-performance.now())));await save('result-'+r.request+'.json',r);if(r.reply!==null)await exclusive(join(RUN,'reply-'+r.request+'.txt'),r.reply);if(r.analysis!==null)await exclusive(join(RUN,'analysis-'+r.request+'.txt'),r.analysis);clearTimeout(phase);phase=null;}});
  phase=timer(10000);const view=presentations(c,run.results);await save('participant-comparison.json',view);await exclusive(join(RUN,'participant-preview.md'),markdown(view));await exclusive(join(RUN,'participant-qa-comparison.md'),markdown(view,{qa:true}));
  const done={planned:4,attempted:run.results.length,complete:run.results.filter(r=>r.completeReply).length,jsonValid:run.results.filter(r=>r.usableAnalysis).length,
   candidateSections:run.results.reduce((n,r)=>n+['P1','P2'].reduce((s,p)=>s+SEMANTIC.filter(c=>r.parsed.participants[p]?.sections?.[c]?.status==='available').length,0),0),plannedCandidateSections:48,
   stopped:run.stopped,elapsedMs:performance.now()-start,providerEstimatedKnownUSD:run.results.reduce((s,r)=>s+(r.providerEstimatedCostUSD??0),0),unknownCost:run.results.filter(r=>r.providerEstimatedCostUSD===null).map(r=>r.request),actualInvoiceUSD:null,
   semanticReview:'pending-offline; no semantic success inferred',noNextRun:true};await save('completion.json',done);return done;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}
const status=c=>({state:'prepared-not-dispatched',manifestSha256:c.manifestSha,requests:4,paidCalls:0,scope:c.manifest.scope,budgetMicroUSD:c.manifest.budgetMicroUSD});
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{
 const args=process.argv.slice(2);
 if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(args.length===1&&args[0]==='--prepare'){const c=await assemble();await mkdir(RUN);for(const [p,b]of Object.entries(c.files))await exclusive(join(RUN,p),b);await save('manifest.json',c.manifest);console.log(JSON.stringify({state:'prepared-not-dispatched',sha256:sha(pretty(c.manifest)),reserve:c.manifest.budgetMicroUSD.requestedReservation,cap:c.manifest.budgetMicroUSD.requestedCumulativeCap}));}
 else if(!args.length){const c=await frozen();const s=status(c);s.budgetMicroUSD={priorReserved:s.budgetMicroUSD.priorReserved,requestedReservation:s.budgetMicroUSD.requestedReservation,requestedCumulativeCap:s.budgetMicroUSD.requestedCumulativeCap};console.log(JSON.stringify(s));}
 else throw Error('one-explicit-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,140}$/.test(e.message)?e.message:'local-check-failed');process.exitCode=1;}}
