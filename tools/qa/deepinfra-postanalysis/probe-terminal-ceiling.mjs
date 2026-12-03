// One owner-launched output-ceiling diagnostic. Prepare/status/review are strictly offline.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir,mkdir,open,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha,LOCK} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {assessMinimal,SCHEMA} from './probe-minimal-analysis.mjs';
import {INSTRUCTION,CENTERS,adaptVotes,calculateModelSubset,decodeTerminalReceipt} from './terminal-verdict-contract.mjs';
import {reviewTemplate} from './terminal-verdict-report.mjs';
import {splitSixV2} from './full-eight-parser-v2.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {inspectOutput} from './terminal-output-diagnostic.mjs';
const SELF=fileURLToPath(import.meta.url),ROOT=resolve('output/private-evaluation');
export const OLD=join(ROOT,'2026-11-11-postanalysis-terminal-verdicts-1');
export const RUN=join(ROOT,'2026-11-12-postanalysis-terminal-ceiling-1');
export const OLD_SHA='26139dce8677db7670bb9f6747d035ef3c88079c858e45296350c22d027e8841';
export const CURRENT_CAP=2039898,LIMITS=Object.freeze({prepare:10000,headers:360000,body:30000,save:10000,total:410000});
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n'),json=async p=>JSON.parse(await readFile(p,'utf8'));
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)}),keyTarget='NEW-RO-02:t6';
export async function inspectExecuted(){
 const sources=new Map(),load=async p=>{const b=await readFile(p);sources.set(p,info(p,b));return b;};
 const mb=await load(join(OLD,'manifest.json'));assert.equal(sha(mb),OLD_SHA);const m=JSON.parse(mb);
 for(const x of [...m.artifacts.map(a=>({...a,path:join(OLD,a.path)})),...m.sources])assert.equal(sha(await load(x.path)),x.sha256,'frozen-source-changed');
 const q=m.requests[0],bodyBytes=await load(join(OLD,q.body.path)),body=JSON.parse(bodyBytes),rb=await load(join(OLD,'result-01.json')),r=JSON.parse(rb),ab=await load(join(OLD,'attempt.json')),a=JSON.parse(ab),done=JSON.parse(await load(join(OLD,'completion.json'))),reply=await load(join(OLD,'reply-01.txt'));
 assert.equal(sha(rb),'f9bd5d4268122e3b93a3a3cc810cd6e347fbd187a53be20de388614258f97b7c');assert.equal(sha(reply),'33217e859dd00035c8798fa07d4e84e9237c612a44bac557b4c043fb17c74403');
 assert.equal(sha(bodyBytes),q.body.sha256);assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,OLD_SHA);assert.equal(a.manifestSha256,OLD_SHA);assert.equal(a.capMicroUSD,CURRENT_CAP);
 assert.deepEqual(bodyBytes,Buffer.from(JSON.stringify(body)));assert.equal(m.endpoint,'https://api.deepinfra.com/v1/openai/chat/completions');assert.equal(body.model,'meta-llama/Llama-3.3-70B-Instruct-Turbo');
 assert.deepEqual(body.messages.map(x=>x.role),['system','user']);assert.equal(body.max_tokens,2304);assert.equal(body.response_format.json_schema.strict,true);assert.deepEqual(body.response_format.json_schema.schema,SCHEMA);
 const envelope=JSON.parse(r.rawEnvelope);assert.equal(envelope.model,body.model);assert.equal(envelope.choices[0].message.content,r.reply);assert.deepEqual(Buffer.from(r.reply),reply);
 assert.equal(r.target,keyTarget);assert.equal(r.participant,'P1');assert.equal(r.finishReason,'length');assert.equal(r.usage.output,2304);assert.equal(r.transport.error,null);assert.equal(r.transport.httpStatus,200);assert.equal(r.transport.stage,'body-complete');assert.equal(done.attempted,1);
 const names=await readdir(OLD);assert.deepEqual(names.filter(n=>/^attempt-\d+\.json$/u.test(n)),['attempt-01.json']);assert.deepEqual(names.filter(n=>/^result-\d+\.json$/u.test(n)),['result-01.json']);
 const target=JSON.parse(await load(join(OLD,'targets.json'))).find(t=>t.key===keyTarget);assert.equal(target.author,'P1');assert.deepEqual(target.A,['m5']);assert.deepEqual(target.B,['m6']);assert.deepEqual(target.eligible_ids,['m0','m1','m2','m3','m4','m5','m6']);
 assert(body.messages[1].content.includes('Autorul contribuției B: P1'));for(const id of target.eligible_ids)assert(body.messages[1].content.includes('['+id+' | '));assert(!body.messages[1].content.includes('[m7 |'));
 const originalBytes=await load(join(q.historical.sourceDirectory,'request-'+q.historical.request+'.json')),original=JSON.parse(originalBytes);assert.equal(sha(originalBytes),q.historical.bodySha256);
 const reverse=structuredClone(body);assert(body.messages[0].content.endsWith(INSTRUCTION));assert.equal(body.messages[0].content.split(INSTRUCTION).length,2);reverse.messages[0].content=reverse.messages[0].content.slice(0,-INSTRUCTION.length);assert.deepEqual(reverse,original);
 const quotes=[
  'Plasează explicația în câmpul analysis al unui singur obiect JSON, fără text în afara obiectului.',
  'Serializare terminală CENTER_VERDICTS_V1 — singura excepție la cerința „fără coduri de verdict”:',
  'După proză, în același string analysis, încheie cu un singur bloc de verdicte.',
  'Nu scrie text după bloc.',
  'Această excepție privește numai serializarea blocului terminal, nu rubricile sau regulile prozei.'
 ];assert(quotes.every(s=>body.messages[0].content.includes(s)));
 const diagnostic={version:'terminal-executed-request-diagnostic-1',sourceManifestSha256:OLD_SHA,sourceRequest:q.id,sourceBodySha256:q.body.sha256,
  sourceHistoricalBaseRequest:q.historical,requestMetadata:{model:body.model,endpoint:m.endpoint,generation:Object.fromEntries(['temperature','top_p','n','stream','max_tokens'].map(k=>[k,body[k]])),response_format:body.response_format,messageRoles:body.messages.map(x=>x.role),
   target:keyTarget,author:'P1',A:target.A,B:target.B,prefixIds:target.eligible_ids,futureMessages:0},
  integrity:{allOldArtifactsAndSourcesMatched:true,bodyReceiptManifestHashesMatch:true,savedReplyEqualsEnvelopeContent:true,originalBytesReproduceExactly:true},
  exactBaseDifference:{changedPath:'/messages/0/content',operation:'append',addition:INSTRUCTION,baseBodySha256:sha(originalBytes),executedBodySha256:sha(bodyBytes),allOtherValuesIdentical:true},
  output:inspectOutput(r.reply),
  endingInstructions:{literalSystemPassages:quotes,literalUserPassages:['Numește centrul în proză, fără coduri de verdict, scoruri sau procente.','Scrie totul în stringul analysis, fără alte câmpuri.'],
   terminalInstructionOccurrences:1,rootSchemaHasOnlyAnalysis:true,innerBlockEnforcedBySchema:false,
   conclusion:'No concrete corrective format contradiction identified. No-code prose rules coexist with an explicit higher-priority SYSTEM exception for the terminal block inside analysis. No instruction requires text outside the JSON object. The no-text-after-block rule is scoped to that analysis string, not to removing JSON closing syntax.',
   noProviderOrModelInternalCauseDemonstrated:true},
  stop:{httpBodyComplete:true,generationComplete:false,finishReason:r.finishReason,outputLimitReached:true,timeout:false,transportError:null,unattemptedRequests:11,
   distinction:'length explains final cessation, not the initiation of repetitive whitespace.'},
  facts:['Exact requested model returned HTTP 200, body complete, no transport error.','The analysis string closed at UTF-16 offset 1411; repetitive whitespace begins at 1412 outside it, while root object remains open.','Neither terminal delimiter occurred; 2304 output tokens reached the requested ceiling.'],
  hypotheses:['Failure to follow the terminal instruction, or interaction of generation and structured decoding, are possible but not established by these artifacts.','A larger ceiling could allow closure, or merely produce more whitespace; neither outcome is guaranteed.'],
  unknowns:['Token-by-token trajectory, whitespace token count, logits, decoder/grammar internals, queue/generation time split, and causality of the repetitive continuation.'],
  historicalTestSetup:'18 historical whole-conversation preparation tests were blocked after this reservation by shared-budget-needs-reconciliation (old pinned cap 1993821 vs current 2039898). Budget guard unchanged; not a generation cause.'};
 assert(diagnostic.endingInstructions.literalUserPassages.every(x=>body.messages[1].content.includes(x)));
 return{m,q,r,a,done,target,body,bodyBytes,diagnostic,sources,load};
}
async function ledger(held,load){
 try{const l=await json(LOCK);assert(held&&l.token===held,'another-qa-run-is-active');}catch(e){if(e.code!=='ENOENT')throw e;}
 const caps=[];for(const d of (await readdir(ROOT,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name)))if(d.isDirectory()&&join(ROOT,d.name)!==RUN){const p=join(ROOT,d.name,'attempt.json');try{const b=await load(p),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))caps.push({...info(p,b),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}}
 assert.equal(Math.max(...caps.map(x=>x.capMicroUSD)),CURRENT_CAP,'current-ledger-needs-reconciliation');return caps;
}
export function raisedBody(executed){assert.equal(executed.max_tokens,2304);const body=structuredClone(executed);body.max_tokens=8192;return body;}
export async function assemble(held=null){
 const s=await inspectExecuted(),caps=await ledger(held,s.load),files={};
 const compatibility=JSON.parse(await s.load(fileURLToPath(new URL('./terminal-ceiling-compatibility.json',import.meta.url))));assert.deepEqual(compatibility.transportProposal.totalMs,LIMITS.total);
 const body=raisedBody(s.body),back=structuredClone(body);back.max_tokens=2304;assert.deepEqual(back,s.body);const b=Buffer.from(JSON.stringify(body)),guard=b.length+4096,reserve=Math.ceil((guard*10+body.max_tokens*32)*125/10000);assert(guard+body.max_tokens<98304);
 const q={...s.q,arm:'terminal-ceiling-8192',body:info('request-01.json',b),inputGuard:guard,outputMaximum:8192,reservationMicroUSD:reserve};delete q.outputPlanning;
 const targets=[s.target],references=JSON.parse(await s.load(join(OLD,'references.json'))).filter(r=>r.targetKey===keyTarget),baselineCells=JSON.parse(await s.load(join(OLD,'baseline-cells.json'))).filter(r=>r.target===keyTarget),bindings=[{key:keyTarget,request:'01',requestSha256:q.body.sha256,conversationId:s.target.conversationId,turnId:s.target.id,author:s.target.author,language:s.target.language}];
 assert.equal(references.length,6);assert.equal(baselineCells.length,6);
 const put=(name,x)=>files[name]=pretty(x);
 files['request-01.json']=b;files['executed-request-2304.json']=s.bodyBytes;put('executed-messages.json',s.body.messages);put('diagnostic-offline.json',s.diagnostic);put('compatibility.json',compatibility);
 put('targets.json',targets);put('references.json',references);put('baseline-cells.json',baselineCells);put('bindings.json',bindings);put('review-blank.json',reviewTemplate(targets,references));
 put('request-diff.json',{previousExecutedBodySha256:s.q.body.sha256,newBodySha256:q.body.sha256,onlyPayloadChange:{jsonPointer:'/max_tokens',before:2304,after:8192},promptChanged:false,schemaChanged:false,allOtherPayloadValuesIdentical:true,
  administrativeTransportChange:{before:s.m.limitsMs.perRequest,after:LIMITS,reason:compatibility.transportProposal.rationale},effect:'Only generation ceiling changes in the semantic request; changed observation deadline affects availability and prevents single-cause claims about timing.'});
 const protocol={scope:'One same inspected RO target NEW-RO-02:t6, author P1, prefix m0..m6, six centers/six planned cells. No EN/counter generalization or product acceptance.',
  hypothesis:'With exactly the same prompt/schema/prefix/sampling, will output ceiling 8192 permit complete minimal JSON and a valid six-verdict terminal block? It may instead extend whitespace. No assumed repair.',
  dispatch:'One durable attempt, no retry, resume, fallback, continuation or automatic limit changes. All old reservations retained; 11 unattempted old requests are not new authorization.',
  mechanics:'Measure provider HTTP envelope/body vs generation stop; JSON validity, usable analysis, terminal block validity and six explicit votes. Preserve raw envelope/reply/decoded analysis. No stripping, closing braces, vote inference or repair.',
  review:'If usable complete output exists, reread all six cells separately for terminal-vs-own-prose consistency, contradictions, fixed-reference agreement, explanation, sufficient relevant evidence/quotes and real abstention lack. AI review with explicit provenance, not independent human validation. Original five agreed/fully-supported cells out of six remain historical, not regenerated.',
  reporting:'Automatic JSON/terminal/statistics and fixed-reference agreement are saved immediately; semantics stays pending until the prepared six-cell review is completed. Same executable --report <completed-review.json> writes an offline derived final report. Invalid/incomplete result ends with semantics not measured, not a failed accuracy score.',
  conclusion:'Success shows only observed completion and basic consistency on this known RO case. Semantic quality remains distinct from formatting; no new prompt/model/batch/integration is started.',
  noPromotion:true};put('protocol.json',protocol);
 files['diagnostic-offline.md']=Buffer.from(diagnosticMarkdown(s.diagnostic));
 for(const n of ['probe-terminal-ceiling.mjs','terminal-output-diagnostic.mjs','terminal-ceiling-compatibility.json','test-terminal-ceiling.mjs'])await s.load(fileURLToPath(new URL('./'+n,import.meta.url)));
 const manifest={version:'terminal-ceiling-single-8192-1',state:'prepared-not-approved-not-dispatched',qaOnly:true,developmentOnly:true,paidCalls:0,realConversations:false,deploy:false,productScoresEnabled:false,
  model:body.model,endpoint:s.m.endpoint,method:'POST',generation:{temperature:body.temperature,top_p:body.top_p,n:body.n,stream:body.stream,max_tokens:body.max_tokens},schema:body.response_format,
  scope:{targets:1,language:'ro',plannedSemanticCells:6,author:'P1',target:keyTarget,prefixMessageIds:s.target.eligible_ids,historyMessages:5,completeConversation:false,baseReexecutions:0},
  requests:[q],requestedCalls:1,retries:0,fallback:false,redirects:false,limitsMs:LIMITS,responseBytesMaximum:s.m.responseBytesMaximum,
  compatibility:'Documentary plausibility, exact model-specific 8192 acceptance not previously observed; see compatibility.json. No paid compatibility preflight.',
  budgetMicroUSD:{priorReserved:CURRENT_CAP,currentApprovedCap:CURRENT_CAP,unallocatedWithinApprovedCap:0,requestedReservation:reserve,requestedCumulativeCap:CURRENT_CAP+reserve,newApprovalRequired:true,previousAttempts:caps,
   retainUnattemptedOldReservations:true,basis:'ceil(1.25*(inputGuard*0.10+8192*0.32)) microUSD; inputGuard=exact wire bytes+4096, conservative byte guard not tokenizer measurement. Standard published rates checked 2026-11-12; actual invoice unknown.'},
  sources:[...s.sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),artifacts:Object.entries(files).map(([p,x])=>info(p,x)),
  evaluationPrepared:{automatic:'completion.json, result-01.json, reply-01.txt, analysis-01.txt when available, automatic-summary.json, model-votes.json, model-only-indicators.json, report-automatic.md',semanticReview:'review-blank.json; complete as derived AI review data after output; --report <completed-review.json> has no network path.'}};
 return{manifest,files,targets,references,baselineCells,bindings,diagnostic:s.diagnostic};
}
export function diagnosticMarkdown(d){const w=d.output.terminalWhitespace,p=d.output.partialStructure;return[
 '# Diagnosticul offline al cererii terminale 01','',
 'Artefactele originale sunt intacte. Inspecție sintactică, fără punctaj semantic, completarea JSON-ului sau recuperarea voturilor.','',
 '## Cererea executată','',JSON.stringify(d.requestMetadata,null,2),'',
 'Hashuri și egalitatea exactă cu message.content: '+JSON.stringify(d.integrity)+'. Ordinea reală system → user este salvată integral în executed-messages.json. Diferența față de baza istorică este exclusiv adăugirea de mai jos la system; întregul user și ceilalți parametri sunt identici.','',d.exactBaseDifference.addition,'',
 '## Ieșirea și starea sintactică','',
 `Text: ${d.output.bytes} bytes / ${d.output.utf16Units} unități UTF-16. Secvența finală începe la offset UTF-16 ${w.utf16Offset}, byte ${w.utf8ByteOffset} (offseturi de la zero), linia ${w.line}, coloana ${w.column}; lungime ${w.utf16Length}.`,
 'Caractere din secvența finală: '+JSON.stringify(w.types)+'. Nu deducem numărul de tokenuri de whitespace.','',
 'Fragment literal imediat anterior, inclusiv ghilimeaua închizătoare:','', '```text',d.output.literalBeforeWhitespace.text,'```','',
 'Eroare nativă Node '+d.output.parse.error.runtime+': `'+d.output.parse.error.message+'`.','',
 'Scannerul respectă ghilimelele și escape-urile JSON. Starea la începutul secvenței este `'+d.output.syntaxAtWhitespaceStart.classification+'`: stringul analysis s-a închis, obiectul rădăcină așteaptă virgulă ori acoladă. Nu este o secvență din interiorul stringului.','',
 'Structura apărută: '+JSON.stringify(p)+'. Numele centrelor sunt numai apariții literale, nu delimitări validate sau verdicte recuperate.','',
 '## Instrucțiunile de încheiere','',...d.endingInstructions.literalSystemPassages.map(s=>'> '+s),'',...d.endingInstructions.literalUserPassages.map(s=>'> '+s),'',d.endingInstructions.conclusion,'',
 'Schema cu un singur string și strict nu impune blocul terminal în conținutul stringului și nu demonstrează că o generare cu finish_reason length trebuie să fie închisă. Nu am găsit o contradicție concretă reparabilă, deci nu modificăm promptul.','',
 '## Fapte demonstrate','',...d.facts.map(s=>'- '+s),'','## Ipoteze nedemonstrate','',...d.hypotheses.map(s=>'- '+s),'','## Necunoscute','',...d.unknowns.map(s=>'- '+s),'',
 'Motivul opririi: HTTP 200 / body-complete fără timeout, finish_reason length la plafonul de 2304; celelalte 11 cereri nu au fost trimise. Acest motiv nu explică de ce a început continuarea cu whitespace.','',
 'Problema istorică de setup, separat: '+d.historicalTestSetup,'',
 '## Proba propusă','',
 'O singură cerere pe aceeași țintă. Numai /max_tokens se schimbă 2304 → 8192. Promptul, schema, rubricile, samplingul și prefixul rămân identice. Compatibilitatea documentară și limita confirmării pentru modelul exact sunt în compatibility.json.','',
 'Propunem separat transport prepare 10 s / headere 360 s / body 30 s / salvare 10 s / total 410 s. Nu este o accelerare și nu garantează finalizarea. Nu continuăm răspunsul vechi și nu relansăm automat cele 12 cereri.',''
 ].join('\n');}
export function evaluateSingle(c,results,review=null){
 const votes=adaptVotes(c.bindings,results),indicators=calculateModelSubset(votes),r=results[0]??null,parsed=r?decodeTerminalReceipt(r):null,prose=parsed?.status==='valid'?parsed.prose.text:r?.usableAnalysis?r.analysis:null;
 const sections=splitSixV2(prose,c.targets[0].prefix),citations=auditLiteralCitations(prose,c.targets[0].prefix);
 const rows=votes.map(v=>({vote:v,reference:c.references.find(x=>x.id===v.id),historicalBase:c.baselineCells.find(x=>x.id===v.id),
  referenceAgreement:v.voteAvailable?v.terminalLabel===c.references.find(x=>x.id===v.id).label:null,section:sections.sections[v.center],prose,semantic:null}));
 if(review){assert.equal(review.version,'terminal-verdict-semantic-review-1');assert(typeof review.provenance==='string'&&review.provenance.trim());assert.equal(review.rows.length,6);assert.equal(new Set(review.rows.map(x=>x.id)).size,6);
  for(const row of rows){const j=review.rows.find(x=>x.id===row.vote.id);assert(j);assert.equal(j.target,keyTarget);assert.equal(j.center,row.vote.center);assert.equal(j.referenceDisputed,Boolean(row.reference.referenceBoundary));if(prose===null)continue;
   assert(['agrees','disagrees','generic-insufficient','not-evaluable-no-terminal'].includes(j.terminalVsProse));
   assert.equal(j.terminalVsProse==='not-evaluable-no-terminal',!row.vote.voteAvailable);
   for(const k of ['proseContradictory','explanationSupported','evidenceRelevant','evidenceSufficient','languageCorrect','verifiedRelevantBQuoteInProse','unjustifiedObservation','supportBehaviorOmitted','counterBehaviorOmitted'])assert.equal(typeof j[k],'boolean','incomplete-semantic-review');
   assert(Array.isArray(j.sourceSpans)&&j.sourceSpans.length>0);for(const s of j.sourceSpans){assert(Number.isInteger(s.start)&&Number.isInteger(s.end)&&s.start>=0&&s.end>s.start&&s.end<=prose.length);assert.equal(prose.slice(s.start,s.end),s.text,'review-source-span-changed');}
   assert(Array.isArray(j.relevantMessageIds)&&j.relevantMessageIds.every(id=>c.targets[0].eligible_ids.includes(id)),'review-cites-future-or-foreign-message');assert(typeof j.note==='string'&&j.note.trim());
   if(j.verifiedRelevantBQuoteInProse)assert(citations.occurrences.some(q=>q.exact&&q.sourceMessages.some(m=>c.targets[0].B.includes(m.id))),'review-claims-nonexistent-exact-B-quote');
   if(row.vote.terminalLabel==='abstain')assert.equal(typeof j.realLackForAbstain,'boolean');
   const reason=row.vote.terminalLabel==='abstain'?j.realLackForAbstain===true:['support','counter'].includes(row.vote.terminalLabel);
   row.semantic={...j,fullySupported:row.referenceAgreement===true&&j.terminalVsProse==='agrees'&&!j.proseContradictory&&j.explanationSupported&&j.evidenceRelevant&&j.evidenceSufficient&&j.languageCorrect&&!j.unjustifiedObservation&&reason&&(row.vote.terminalLabel==='abstain'||j.verifiedRelevantBQuoteInProse),provenance:review.provenance,notIndependentHumanValidation:true};
  }
 }
 const count=f=>rows.filter(f).length,usable=Boolean(r?.usableAnalysis),reviewed=Boolean(review)&&usable&&rows.every(x=>x.semantic),available=count(x=>x.vote.voteAvailable);
 const mechanics={plannedRequests:1,attempted:results.length,received:results.filter(x=>x.rawEnvelope!==null).length,complete:results.filter(x=>x.completeReply).length,jsonValid:results.filter(x=>x.jsonValidation.status==='valid').length,usableAnalysis:usable,
  validBlocks:parsed?.status==='valid'?1:0,plannedCells:6,availableVotes:available,unavailable:6-available,invalidBlock:parsed?.status==='invalid'?parsed.errors:null};
 const sem=reviewed?{reviewed:6,internalAgreement:count(x=>x.semantic.terminalVsProse==='agrees'),internalDisagreement:count(x=>x.semantic.terminalVsProse==='disagrees'),genericInsufficient:count(x=>x.semantic.terminalVsProse==='generic-insufficient'),proseContradictions:count(x=>x.semantic.proseContradictory),
  explanationSupported:count(x=>x.semantic.explanationSupported),evidenceSufficient:count(x=>x.semantic.evidenceSufficient&&x.semantic.evidenceRelevant),languageCorrect:count(x=>x.semantic.languageCorrect),fullySupported:count(x=>x.semantic.fullySupported),unjustified:count(x=>x.semantic.unjustifiedObservation),missedSupport:count(x=>x.semantic.supportBehaviorOmitted),missedCounter:count(x=>x.semantic.counterBehaviorOmitted),
  fullCorrections:rows.filter(x=>x.semantic.fullySupported&&!x.historicalBase.fullySupported).map(x=>x.vote.id),fullRegressions:rows.filter(x=>!x.semantic.fullySupported&&x.historicalBase.fullySupported).map(x=>x.vote.id)}:null;
 return{mechanics,referenceAgreement:available?count(x=>x.referenceAgreement===true):null,historicalBase:{agreement:count(x=>x.historicalBase.conclusionAgreement),fullySupported:count(x=>x.historicalBase.fullySupported),planned:6,notRerun:true},semantic:sem,
  status:!usable?'closed-no-usable-analysis-semantics-not-measured':!reviewed?'offline-semantic-review-pending':'offline-semantic-review-complete-no-automatic-promotion',
  mechanicsPass:mechanics.complete===1&&mechanics.validBlocks===1&&available===6,internalConsistencyPassed:reviewed?sem.internalAgreement===6&&!sem.proseContradictions:null,
  modelVotes:votes,modelOnlyIndicators:indicators,rows,citations,
  resources:r?{transport:r.transport,usage:r.usage,providerEstimatedCostUSD:r.providerEstimatedCostUSD,actualInvoiceUSD:null}:null,
  rawOutputDiagnostic:typeof r?.reply==='string'?inspectOutput(r.reply):null,
  conclusionScope:'Same known RO target only. Higher ceiling is not demonstrated repair, generalization or product acceptance. No subsequent call or automatic increase authorized.'};
}
export function reportMarkdown(x){return['# Proba unică de plafon 8192 — rezultat QA','',
 'NEW-RO-02:t6 / P1; o cerere și șase celule planificate. Corpul diferă de încercarea incompletă numai prin max_tokens. Baza și calculatorul v2 sunt nemodificate.','',
 '## Mecanică','',JSON.stringify(x.mechanics,null,2),'',
 '## Verdict, dovezi și explicații','',
 x.referenceAgreement===null?'Acordul semantic este nemăsurat; zero voturi disponibile nu înseamnă 0% corectitudine.':`Verdicte în acord cu referința: ${x.referenceAgreement}/6; disponibilitate ${x.mechanics.availableVotes}/6.`,
 x.semantic?JSON.stringify(x.semantic,null,2):'Consecvența cu proza, relevanța/suficiența dovezilor și explicațiile nu sunt deduse automat din format. '+x.status+'.','',
 'Repere istorice pe această țintă, fără regenerare: '+JSON.stringify(x.historicalBase)+'.','',
 '## Resurse','',JSON.stringify(x.resources,null,2),'',
 '## Stare','',x.status+'. '+x.conclusionScope,'',
 'Nicio reparație JSON, eliminare a spațiilor, completare de citate sau deducere de voturi din textul incomplet. Fără retry/fallback/creștere automată, integrare, deploy sau scoruri.',''].join('\n');}
export async function executeOne(c,key,{send=receive,saveAttempt,saveResult,deadline=performance.now()+LIMITS.total}={}){
 const q=c.manifest.requests[0],bytes=c.files[q.body.path];assert.equal(c.manifest.requests.length,1);assert.equal(sha(bytes),q.body.sha256,'request-hash-before-dispatch');assert(performance.now()<deadline-LIMITS.save,'deadline-no-dispatch');
 await saveAttempt(q);let out=await send(bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:c.manifest.responseBytesMaximum,networkUntil:deadline-LIMITS.save});
 if(!out.error&&out.raw){let x;try{x=JSON.parse(out.raw);}catch{}if(x&&![x.usage?.prompt_tokens,x.usage?.completion_tokens].every(n=>Number.isSafeInteger(n)&&n>=0))out={...out,error:'usage-missing-reserve-retained'};}
 const r=assessMinimal(out,q,c.manifest.model,key),record={...r,request:'01',target:q.target,participant:q.author,conversationId:q.conversationId,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,noRetry:true};record.terminal=decodeTerminalReceipt(record);await saveResult(record);return record;
}
async function exclusive(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const save=(n,x)=>exclusive(join(RUN,n),pretty(x));
export function approval(args,c){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+c.manifestSha,'--approved-cap-micro-usd='+c.manifest.budgetMicroUSD.requestedCumulativeCap],'new-exact-manifest-and-budget-approval-required');}
export async function frozen(held=null){assert(!(await readdir(RUN)).includes('attempt.json'),'attempt-consumed-no-retry');const c=await assemble(held),mb=await readFile(join(RUN,'manifest.json'));assert.deepEqual(mb,pretty(c.manifest),'manifest-changed');for(const [p,b]of Object.entries(c.files))assert.deepEqual(await readFile(join(RUN,p)),b,'artifact-changed');return{...c,manifestSha:sha(mb)};}
async function paid(args,key){assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/u.test(key),'setup-key-missing-or-invalid');const start=performance.now(),deadline=start+LIMITS.total,token=randomUUID();let owns=false,phase;
 const timer=(ms,why)=>setTimeout(()=>{console.error(why);process.exit(1);},Math.max(0,Math.ceil(ms))),watchdog=timer(LIMITS.total,'total-deadline-no-retry-reserve-retained');
 try{phase=timer(LIMITS.prepare,'preparation-deadline-no-dispatch');await exclusive(LOCK,pretty({token,pid:process.pid,run:RUN}));owns=true;console.log('Verific manifestul, corpul și noul plafon; nicio cerere trimisă încă.');const c=await frozen(token);approval(args,c);assert(performance.now()-start<LIMITS.prepare,'preparation-deadline-no-dispatch');const b=c.manifest.budgetMicroUSD;
  await save('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,callsMaximum:1,retries:0,fallback:false});clearTimeout(phase);phase=null;
  const r=await executeOne(c,key,{deadline,saveAttempt:async q=>{await save('attempt-01.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,requestSha256:q.body.sha256,request:'01',target:keyTarget,noRetry:true});console.log('01/01 — NEW-RO-02:t6; aștept maximum 360 s până la headere. Nu relansa.');},
   saveResult:async r=>{phase=timer(Math.min(LIMITS.save,deadline-performance.now()),'saving-deadline-no-retry');await save('result-01.json',r);if(r.reply!==null)await exclusive(join(RUN,'reply-01.txt'),r.reply);if(r.analysis!==null)await exclusive(join(RUN,'analysis-01.txt'),r.analysis);}});
  const x=evaluateSingle(c,[r]);await save('automatic-summary.json',{...x,modelVotes:undefined,modelOnlyIndicators:undefined,rows:undefined});await save('automatic-cells.json',x.rows);await save('model-votes.json',x.modelVotes);await save('model-only-indicators.json',x.modelOnlyIndicators);await exclusive(join(RUN,'report-automatic.md'),reportMarkdown(x));
  const done={attempted:1,complete:r.completeReply,finishReason:r.finishReason,transportError:r.transport.error,mechanics:x.mechanics,semanticStatus:x.status,elapsedMs:performance.now()-start,providerEstimatedCostUSD:r.providerEstimatedCostUSD,actualInvoiceUSD:null,noNextRun:true};await save('completion.json',done);return done;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}}
async function finalReport(path){const mb=await readFile(join(RUN,'manifest.json')),manifest=JSON.parse(mb),manifestSha=sha(mb),a=await json(join(RUN,'attempt.json'));assert.equal(a.manifestSha256,manifestSha);assert.equal(a.capMicroUSD,manifest.budgetMicroUSD.requestedCumulativeCap);
 const files={};for(const s of manifest.sources)assert.equal(sha(await readFile(s.path)),s.sha256);for(const f of manifest.artifacts){files[f.path]=await readFile(join(RUN,f.path));assert.equal(sha(files[f.path]),f.sha256);}
 const get=n=>JSON.parse(files[n]),c={manifest,manifestSha,files,targets:get('targets.json'),references:get('references.json'),baselineCells:get('baseline-cells.json'),bindings:get('bindings.json')},r=await json(join(RUN,'result-01.json'));assert.equal(r.manifestSha256,manifestSha);assert.equal(r.requestSha256,manifest.requests[0].body.sha256);
 const x=evaluateSingle(c,[r],await json(resolve(path))),dir=join(RUN,'offline-report-1');await mkdir(dir);await exclusive(join(dir,'summary.json'),pretty(x));await exclusive(join(dir,'report.md'),reportMarkdown(x));return{state:x.status,directory:dir,newPaidCalls:0};}
const status=c=>({state:'prepared-not-dispatched',manifestSha256:c.manifestSha,requestedCalls:1,paidCalls:0,plannedCells:6,priorReserved:c.manifest.budgetMicroUSD.priorReserved,newReservation:c.manifest.budgetMicroUSD.requestedReservation,requestedCumulativeCap:c.manifest.budgetMicroUSD.requestedCumulativeCap});
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{const args=process.argv.slice(2);
 if(args.length===1&&args[0]==='--prepare'){const c=await assemble();await mkdir(RUN);for(const [p,b]of Object.entries(c.files))await exclusive(join(RUN,p),b);await save('manifest.json',c.manifest);console.log(JSON.stringify(status(await frozen())));}
 else if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(args[0]==='--report'&&args.length===2)console.log(JSON.stringify(await finalReport(args[1])));
 else if(!args.length){const names=await readdir(RUN);console.log(JSON.stringify(names.includes('attempt.json')?{state:'attempt-consumed-no-retry',completion:names.includes('completion.json')?await json(join(RUN,'completion.json')):null}:status(await frozen())));}
 else throw Error('one-explicit-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,140}$/u.test(e.message)?e.message:'offline-verification-failed');process.exitCode=1;}}
