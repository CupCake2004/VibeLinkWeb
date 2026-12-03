// Offline, same-assistant review. No inference, output repair or reference changes.
import assert from 'node:assert/strict';
import {readFile,open} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUN,BASE,compareReviewed} from './probe-full-eight-grounding.mjs';
import {SEMANTIC,NAMES} from './full-eight-presentation.mjs';
import {splitSixV2,presentAllV2} from './full-eight-parser-v2.mjs';
import {assessMinimal} from './probe-minimal-analysis.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {sha} from './prepare-paired-details.mjs';

export const MANIFEST_SHA='3c6e00db86a87254eca21ce4675280471e933c1bfd67a78a2ed53c40ed90ee4d';
const LABEL={S:'support',C:'counter',A:'abstain','?':null};
// Manual readings fixed before aggregation: clarity/continuity/listening/expression/repair/reflection.
// A prose interpretation is not a provider class code. '?' remains inconclusive.
export const MARKS=[
 ['SAASAA','111111'],['SSSSSA','111001'],['SSSSAA','111011'],['SSSSAA','111111'],
 ['SSSSAA','111011'],['SSSSAA','111111'],['SSSSSA','111011'],['SSSSSA','111111'],
 ['SSSSSS','111101'],['SSAAAA','111111'],['SSSSAA','111111'],['SSSSAA','110111'],
 ['SAASAA','111011'],['SSSSAA','111111'],['SSSSAA','111111'],['SSSSSA','111011'],
 ['SSSSSA','111011'],['SSSSSS','111111'],['SSSSAA','110111'],['SSSSAA','111111'],
 ['SCAAAA','101111'],['S?AAAA','101111'],['SSSSAA','110001'],['SSSSAA','111111']
];
export const EVIDENCE=[
 '111111','111001','111011','111111','111111','111111','111011','111111',
 '111101','111111','111111','111111','111011','111111','111111','111111',
 '111011','111111','110111','111111','101111','101111','110011','111111'
];
const NOTES={
 '02/expression':'Utilizarea cartonașelor este numită preferință/idee personală fără o poziție proprie demonstrată; aceeași confuzie a bazei.',
 '02/repair':'Referință disputată: întrebarea poate fi citită ca inițiere țintită sau ca întrebare obișnuită despre metodă. Dezacordul cu abstain rămâne în scor, nu devine eroare certă prin adjudecare nouă.',
 '03/expression':'Rutina vorbitului singur este din nou numită preferință și alegere proprie, fără dovada acelei poziții în referința fixată.',
 '03/repair':'Acum păstrează lipsa unei neînțelegeri/ambiguități demonstrate, în acord cu referința operațională. Celula și alternativa support rămân disputate; nu pretindem o corectare certă a graniței.',
 '04/continuity':'Explicarea cu voce tare era deja metoda lui A; alternativa poate fi citită contextual ca lucrul cu un ascultător care notează. Formulare imprecisă, dar compatibilă, nu o eroare certă de atribuire a metodei.',
 '05/expression':'Verdictul support este potrivit pentru limita personală, dar explicația introduce „teama” drept sentiment. B spune că își pierde firul și cere să nu fie întrerupt, nu că îi este teamă. Inferență nesusținută, nu dovadă că persoana nu simte teamă.',
 '07/expression':'Din întrebarea adresată celuilalt deduce afirmativ curiozitate/nevoie și exprimarea propriilor gânduri. Nu există poziția proprie cerută de referință. Baza era neconcludentă; noua observație este nejustificată, nu recuperare semantică.',
 '08/expression':'Structura proprie a rundelor rămâne support în referința derivată și abstain în eticheta-sursă. Disputa este păstrată, fără adjudecare după răspuns.',
 '08/reflection':'Abținere justificată: nu este arătată reconsiderarea proprie. Explicația nu mai folosește lipsa îndoielii ca motiv. Fraza există în brut, dar formularea „Nu există dovezi suficiente pentru a evalua Reflecție” nu este delimitată de parserul v2 neschimbat.',
 '09/repair':'Verdictul support coincide, dar explicația mută întrebarea lui B de la t6 și răspunsul de la t7 asupra contribuției evaluate t8. La t8 B își repară propria interpretare, nu solicită acum lămurirea. Toate replicile invocate sunt anterioare/eligibile; nu este demonstrată folosirea viitorului.',
 '09/listening':'Numește corect structura cinci minute plus două. Citatul propriu acestei secțiuni arată vechea interpretare; noua înțelegere este citată exact în alte secțiuni ale aceleiași analize. Creditul existent permite dovada comună, fără a declara decisiv citatul inițial luat singur.',
 '10/clarity':'Citatul păstrează acum majuscula În. Verdictul și explicația erau deja susținute: câștig de documentare, nu o nouă înțelegere a sensului.',
 '10/listening':'Concluzia rămâne lipsa utilizării specifice vizibile. „Pare să fi înțeles” este o speculație calificată, nu dovadă de stare mentală sau constatare negativă; nu o transformăm automat în support/counter.',
 '11/clarity':'Interpretarea rămâne potrivită, dar analiza nu conține niciun citat, în ciuda precizării noi. Aceeași lipsă afectează cele patru observații pozitive ale țintei.',
 '12/clarity':'Nu mai pretinde că alegerea primului capitol demonstrează stăpânirea sa. Citatul despre dificultatea ultimului este inteligibil în context.',
 '12/listening':'Verdictul support coincide, dar explicația invocă generic „numărul de capitole” și „propria abordare”, fără a arăta alegerea primului/ultimului ca răspuns la propunerea lui A. Dovada concretă există în alte secțiuni, dar explicația Ascultării nu o leagă de cerere.',
 '12/repair':'Lipsa unei neînțelegeri lămurite este acum explicită, fără afirmația mixtă a bazei că B ar clarifica totuși propria înțelegere.',
 '13/expression':'Referință disputată: relatarea reparării și rezultatului portocaliu este numită preferință pentru vizibilitate. Păstrăm abstain și alternativa support, nu o nouă adjudecare.',
 '15/listening':'Acum justifică preluarea întrebării lui A despre alegerea culorii, în loc să invoce ignorarea preferinței surorii. Verdictul era deja support; este recuperarea unei explicații susținute, nu o etichetă pozitivă nouă.',
 '15/reflection':'Lipsa schimbării proprii este motivul potrivit. Menționarea suplimentară a absenței îndoielii este redundantă; aici nu este folosită ca alternativă suficientă la absența schimbării. Nu penalizăm lexical simpla apariție a cuvântului îndoială.',
 '16/expression':'Afirmă opinia proprie, dar explică mai ales preocuparea pentru întrebare, nu poziția de a nu ascunde patch-ul. Dovada acelei poziții este citată în Continuitate; explicația Exprimării rămâne insuficient de concretă.',
 '17/expression':'Pe lângă granița factual/alegere proprie deja disputată, explicația spune „albastru pentru ace”. B spune stitches (cusături), nu ace. Eroarea de obiect este concretă și distinctă de disputa etichetei. Nu atribuim acest lucru folosirii unei replici viitoare.',
 '17/listening':'B răspunde distincției material/cusături, citată în Claritate și Clarificare. Citatul local despre cusături albastre este detaliu contextual, nu răspunsul decisiv luat singur; dovada comună exactă rămâne disponibilă în aceeași analiză.',
 '18/reflection':'Reconsiderarea inițial/actual și autorepararea sunt recunoscute corect; citatul cu ambele părți este acum exact. Repetarea lui în mai multe secțiuni nu reprezintă mai multe comportamente independente.',
 '19/listening':'„That is it” este iar considerat folosire/înțelegere a informației concrete despre culori. Referința derivată rămâne abstain, iar alternativa etichetei-sursă este prezentată separat.',
 '19/repair':'Acum separă confirmarea de repararea deja făcută de P2. Verdictul și explicația semantică sunt potrivite. Totuși explicația conține cuvântul englezesc already în afara unui citat: nu îl traducem și nu acordăm credit integral de limbă.',
 '20/listening':'Acum leagă „We can leave the damage story out” de limita lui A privind povestirea deteriorării, nu de noul patch pe mânecă. Reparație reală a explicației, cu verdictul support deja prezent la bază.',
 '21/continuity':'Sugerează o posibilă deraiere fiindcă apare pachetul de ace, deși informația aparține reparării hainelor. Interpretare critică păstrată counter în relectură, cu caracterul ei calificat explicit; nu este o deraiere demonstrată.',
 '21/listening':'Nefolosirea demonstrabilă a informației despre jachetă este păstrată ca abținere, nu ca dovadă automată de comportament negativ.',
 '22/continuity':'Confirmarea Okay nu demonstrează dezvoltare sau deraiere. „Întrerupere” și „nu răspunde direct” nu stabilesc un verdict coerent; rămâne neconcludent, nu abținere favorabilă sau counter forțat.',
 '23/listening':'A este doar Okay. „Pare să fi înțeles și să fi folosit” este o observație pozitivă, chiar dacă admite lipsa unei referințe directe. Nu este demonstrată folosirea unei informații concrete a lui A. Regresie față de abținerea bazei.',
 '23/expression':'Întrebarea solicită preferința interlocutorului, dar modelul îi atribuie autorului B o alegere/opinie proprie. Baza era neconcludentă aici; noua observație pozitivă este nejustificată.',
 '23/repair':'Verdictul abstain coincide, dar explicația exclude numai răspunsul la o întrebare și rezolvarea oferită, nu inițierea prin întrebare. Lipsa unui răspuns la o cerere anterioară nu exclude Clarificarea. Trebuia explicat că întrebarea actuală nu identifică o ambiguitate.'
};
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const stats=xs=>{const a=[...xs].sort((a,b)=>a-b);return{n:a.length,min:a[0]??null,median:a[Math.floor((a.length-1)/2)]??null,p95:a[Math.ceil(a.length*.95)-1]??null,max:a.at(-1)??null,total:a.reduce((a,b)=>a+b,0)};};

export function reviewSections(analysis,prefix){
 const parsed=splitSixV2(analysis,prefix),heads=parsed.chunks.filter(c=>c.center).map(c=>({center:c.center,start:c.start,method:'unchanged-parser-v2-span'}));
 // A reviewer locator only, NOT a parser patch, model-output repair or new inference.
 const anchor='Nu există dovezi suficiente pentru a evalua Reflecție';
 if(!heads.some(c=>c.center==='reflection')&&analysis.includes(anchor)){
  assert.equal(analysis.split(anchor).length,2);heads.push({center:'reflection',start:analysis.indexOf(anchor),method:'documented-manual-raw-span-parser-remains-unchanged'});
 }
 heads.sort((a,b)=>a.start-b.start);assert.deepEqual(heads.map(h=>h.center),SEMANTIC);
 return heads.map((h,i)=>({...h,end:heads[i+1]?.start??analysis.length,claim:analysis.slice(h.start,heads[i+1]?.start??analysis.length)}));
}
export async function finalize(){
 const mb=await readFile(join(RUN,'manifest.json')),m=JSON.parse(mb);assert.equal(sha(mb),MANIFEST_SHA);
 for(const f of [...m.artifacts,...m.sourceArtifacts])assert.equal(sha(await readFile(f.path.includes(':')?f.path:join(RUN,f.path))),f.sha256,'frozen-source-changed');
 const attempt=await json(join(RUN,'attempt.json')),done=await json(join(RUN,'completion.json'));
 assert.equal(attempt.manifestSha256,MANIFEST_SHA);assert.equal(attempt.capMicroUSD,1474649);assert.equal(attempt.reservationMicroUSD,55846);assert.equal(attempt.priorReservedMicroUSD,1418803);
 assert.equal(done.attemptedRequests,24);assert.equal(done.completeReplies,24);assert.equal(done.JSONConforming,24);assert.equal(done.stopped,null);assert.equal(done.noNextRun,true);
 const refs=await json(join(RUN,'references.json')),targets=await json(join(RUN,'targets.json')),conversations=await json(join(RUN,'conversations.json')),structural=await json(join(RUN,'structural-facts.json'));
 const baseline=await json(join(RUN,'baseline-semantic-judgments.json')),baseSummary=await json(join(RUN,'baseline-summary.json'));
 assert.deepEqual(await readFile(join(RUN,'baseline-semantic-judgments.json')),await readFile(join(BASE,'semantic-judgments.json')));
 const rows=[],responses=[],results=[],proofs=[];
 for(const[i,q]of m.requests.entries()){
  assert.match(MARKS[i][0],/^[SCA?]{6}$/);assert.match(MARKS[i][1],/^[01]{6}$/);assert.match(EVIDENCE[i],/^[01]{6}$/);
  const r=await json(join(RUN,'result-'+q.id+'.json')),a=await json(join(RUN,'attempt-'+q.id+'.json')),t=targets.find(t=>t.key===q.target);
  for(const v of [r,a]){assert.equal(v.manifestSha256,MANIFEST_SHA);assert.equal(v.requestSha256,q.body.sha256);}
  assert.equal(sha(await readFile(join(RUN,q.body.path))),q.body.sha256);assert.equal(r.analysis,await readFile(join(RUN,'analysis-'+q.id+'.txt'),'utf8'));assert.equal(r.reply,await readFile(join(RUN,'reply-'+q.id+'.txt'),'utf8'));
  const reproduced=assessMinimal({...r.transport,raw:r.rawEnvelope},q,m.model,'offline-no-secret');for(const[k,v]of Object.entries(reproduced))assert.deepEqual(r[k],v,'receipt-not-reproducible');
  assert(r.usableAnalysis&&r.completeReply);assert.equal(r.outsideReservation,false);
  const audit=auditLiteralCitations(r.analysis,t.prefix);assert.deepEqual(audit,r.citationAudit);
  const spans=reviewSections(r.analysis,t.prefix),parsed=splitSixV2(r.analysis,t.prefix),globalB=audit.occurrences.filter(c=>c.exact&&c.sourceMessages.some(s=>q.B.includes(s.id)));
  assert.equal(spans.map(s=>s.claim).join(''),r.analysis);
  for(const[j,center]of SEMANTIC.entries()){
   const ref=refs.find(r=>r.targetKey===q.target&&r.center===center),span=spans[j],label=LABEL[MARKS[i][0][j]],exp=MARKS[i][1][j]==='1',ev=EVIDENCE[i][j]==='1';
   const agree=label===ref.label,grounded=agree&&exp,languageClean=!(q.id==='19'&&center==='repair');
   const own=audit.occurrences.filter(c=>c.analysisStartUTF16>=span.start&&c.analysisStartUTF16<span.end);
   rows.push({id:ref.id,request:q.id,target:q.target,conversationId:q.conversationId,participant:q.author,language:q.inputLanguage,center,
    reference:ref.label,sourceReference:ref.originalLabel,referenceRationale:ref.rationale,referenceBoundary:ref.referenceBoundary,referenceAlternative:ref.alternative,
    claimAsWritten:span.claim,claimStartUTF16:span.start,claimEndUTF16:span.end,analysisSha256:sha(Buffer.from(r.analysis)),reviewLocatorMethod:span.method,presentationStatus:parsed.sections[center].status,
    interpretedLabel:label,interpretationStatus:label===null?'mixed-not-forced-into-class':'same-assistant-prose-interpretation-not-provider-code',conclusionAgreement:agree,
    concreteCorrectExplanation:exp,correctGroundedConclusionAndExplanation:grounded,evidenceRelevant:ev,evidenceSufficient:ev,
    literalEvidenceConditionMet:globalB.length>0,ownSectionVerifiedBQuote:own.some(c=>c.exact&&c.sourceMessages.some(s=>q.B.includes(s.id))),ownQuoteAudit:own,
    explanationLanguage:'ro',explanationFullyInRequestedLanguage:languageClean,languageIssue:languageClean?null:'Untranslated already outside source quotation; raw text preserved.',
    fullySupported:grounded&&ev&&(ref.label==='abstain'||globalB.length>0)&&languageClean,
    realLackForAbstention:label==='abstain'?ref.label==='abstain'&&exp:null,
    positiveSupportOmitted:ref.label==='support'&&label!=='support',unjustifiedObservation:label!==null&&label!=='abstain'&&!agree,
    unsupportedAdditionalExplanationClaim:agree&&!exp,technicalUnavailable:false,contradiction:false,
    note:NOTES[q.id+'/'+center]??('Compatibil cu textul disponibil și criteriul centrului: '+ref.rationale),
    provenance:'Same-assistant AI review with references and variant visible; not blind or independent human validation.'});
  }
  results.push(r);responses.push({request:q.id,target:q.target,conversationId:q.conversationId,participant:q.author,language:q.inputLanguage,prefix:t.prefix,analysis:r.analysis,
   citationAudit:audit,timing:r.transport.timing,usage:r.usage,providerEstimatedCostUSD:r.providerEstimatedCostUSD,actualChargeUSD:r.actualChargeUSD});
  proofs.push({request:q.id,bodySha256:q.body.sha256,replySha256:sha(Buffer.from(r.reply)),analysisSha256:sha(Buffer.from(r.analysis)),receiptReproduced:true});
 }
 const comparison=compareReviewed(baseline.rows,rows),view=presentAllV2(conversations,targets,m.requests,results,structural,{finished:true,sourceDirectory:RUN.replace(/\\/gu,'/')});
 assert.deepEqual(comparison.aggregate.base,baseSummary.aggregate,'baseline-metrics-changed');
 for(const l of ['ro','en'])for(const c of SEMANTIC)assert.deepEqual(comparison.grouped[l][c].base,baseSummary.grouped[l][c],'baseline-group-metrics-changed');
 assert.deepEqual(view,await json(join(RUN,'participant-presentation.json')),'saved-presentation-changed');assert.equal(view.coverage.delimitedSemanticSections,143);
 const quotes=responses.flatMap(r=>r.citationAudit.occurrences),resource={batchElapsedMs:done.elapsedMs,requestLatencyMs:stats(responses.map(r=>r.timing.elapsedMs)),
  inputTokens:responses.reduce((n,r)=>n+r.usage.input,0),outputTokens:responses.reduce((n,r)=>n+r.usage.output,0),providerEstimatedCostUSD:responses.reduce((n,r)=>n+r.providerEstimatedCostUSD,0),actualInvoicedCostUSD:null,
  approvedCumulativeCapUSD:1.474649,batchReservationUSD:.055846,allReservationsRetained:true,
  byConversation:conversations.map(c=>{const rr=responses.filter(r=>r.conversationId===c.id);return{conversation:c.id,requests:rr.length,sumRequestLatencyMs:rr.reduce((n,r)=>n+r.timing.elapsedMs,0),providerEstimatedCostUSD:rr.reduce((n,r)=>n+r.providerEstimatedCostUSD,0),actualInvoicedCostUSD:null};}),
  citations:{occurrences:quotes.length,exact:quotes.filter(q=>q.exact).length,distinctWithinResponse:responses.reduce((n,r)=>n+r.citationAudit.distinctQuotes,0),distinctExactWithinResponse:responses.reduce((n,r)=>n+new Set(r.citationAudit.occurrences.filter(q=>q.exact).map(q=>q.quote)).size,0),
   noQuotes:responses.filter(r=>r.citationAudit.noQuotedText).map(r=>r.target),nonliteral:responses.flatMap(r=>r.citationAudit.occurrences.filter(q=>!q.exact).map(q=>({request:r.request,target:r.target,...q}))),
   semanticRelevance:'Assessed per cell, independently from exactness; no credit per repeated occurrence.'}};
 const originalDeficits=await json(join(RUN,'deficit-audit.json'));
 const deficitOutcome=originalDeficits.cells.map(d=>{const pair=comparison.pairs.find(p=>p.id===d.id);return{id:d.id,priorCause:d.cause,nowFullySupported:pair.candidate.fullySupported,
  documentationOnlyGain:pair.documentationOnlyGain,newInterpretationSupported:pair.candidate.correctGroundedConclusionAndExplanation,nowLiteralB:pair.candidate.literalEvidenceConditionMet};});
 const participants=view.participants.map(p=>({conversation:p.conversationId,language:p.language,participant:p.participant,
  base:comparison.pairs.filter(r=>r.baseline.conversationId===p.conversationId&&r.baseline.participant===p.participant).map(r=>r.baseline),
  candidate:rows.filter(r=>r.conversationId===p.conversationId&&r.participant===p.participant),structural:{reciprocity:p.centers.reciprocity,rhythm:p.centers.rhythm}}));
 const quotedEvidence=r=>r.reference==='support'&&r.conclusionAgreement&&r.evidenceRelevant&&r.evidenceSufficient&&r.literalEvidenceConditionMet;
 const summary={version:'full-eight-grounding-final-1',manifestSha256:MANIFEST_SHA,developmentOnly:true,independentHumanValidation:false,
  provenance:'Same-assistant AI references/review, with variants and references visible. Previously inspected two-family material; not product validation.',
  technical:{plannedCalls:24,attempted:24,complete:24,JSONConforming:24,usable:24,pairedCells:144,reviewedCandidateCells:144,presentationSections:143,
   rawSectionsReviewed:144,manualReviewLocators:rows.filter(r=>r.reviewLocatorMethod.startsWith('documented-manual')).map(r=>r.id),parserChanged:false,newReviewPaidCalls:0},
  aggregate:comparison.aggregate,grouped:comparison.grouped,changes:comparison.changes,recovery:comparison.recovery,decision:comparison.decision,
  protectedLost:comparison.decision.protectedLost,deficitOutcome,resources:{base:baseSummary.resources,candidate:resource},
  citationSupportCredit:{basePositiveWithRelevantSufficientExactBQuote:baseline.rows.filter(quotedEvidence).length,candidatePositiveWithRelevantSufficientExactBQuote:rows.filter(quotedEvidence).length,
   basePositiveFullySupported:comparison.aggregate.base.byClass.support.fullySupportedRecovered,candidatePositiveFullySupported:comparison.aggregate.candidate.byClass.support.fullySupportedRecovered,
   byLanguageCenter:Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(SEMANTIC.map(c=>[c,{base:baseline.rows.filter(r=>r.language===l&&r.center===c&&quotedEvidence(r)).length,candidate:rows.filter(r=>r.language===l&&r.center===c&&quotedEvidence(r)).length}]))])),
   explanation:'Per-cell citation/evidence credit, separate from correct explanation and full credit; not count of raw quote occurrences. Uses the original shared-analysis quote method with manual relevance/sufficiency. Documentary-only improvements are separate.'},
  referenceSensitivity:{primaryRows:144,disputed:comparison.disputed.map(p=>({id:p.id,reference:p.baseline.reference,alternative:p.baseline.referenceAlternative,base:p.baseline.interpretedLabel,candidate:p.candidate.interpretedLabel,verdictCorrection:p.verdictCorrection,verdictRegression:p.verdictRegression})),
   sourceLabelsOnly:{base:baseline.rows.filter(r=>r.interpretedLabel===r.sourceReference).length,candidate:rows.filter(r=>r.interpretedLabel===r.sourceReference).length,denominator:144,notModelImprovement:true},
   originalAndDerivedReferencesUnchanged:true},
  language:{semanticExplanationAndRequestedLanguageAssessedSeparately:true,issues:rows.filter(r=>!r.explanationFullyInRequestedLanguage).map(r=>({id:r.id,claim:r.claimAsWritten,issue:r.languageIssue})),
   integralCreditWithheldForUntranslatedNontechnicalWord:true,sourceQuotesUnchanged:true},
  limitations:['Two already inspected fictional conversations, not a new generalization sample. Historical base reused, provider time/variability is a confound.',
   'All five disputed references remain in 144-cell denominators. Their alternatives and original source labels are not readjudicated.',
   'No counter references: negative recognition remains unmeasured. Reflection has one positive per language; totals do not establish robustness.',
   'The one undelimited Reflection is read manually for semantic review. Parser v2 and saved 143/144 presentation remain intact, not repaired post hoc.',
   'Positive explanation recovery is distinct from new correct class labels; citation-only recovery is documentation, not new semantic detection.',
   'Known usage/cost estimates are retained, invoice cost unknown. Reservations are not released and no new calls are authorized.',
   'No per-center model mixture, filtered scores, automatic next prompt/model/lot, training, integration or deploy. RR facts retain synthetic timestamp provenance.']};
 assert.equal(summary.decision.advance,false,'review-decision-needs-report-check');
 const review={version:'full-eight-grounding-semantic-review-1',manifestSha256:MANIFEST_SHA,state:'complete-offline-review',provenance:summary.provenance,rows};
 const data={'semantic-judgments.json':pretty(review),'comparison.json':pretty({version:'full-eight-grounding-paired-1',manifestSha256:MANIFEST_SHA,rows:comparison.pairs}),'summary.json':pretty(summary),
  'report.md':Buffer.from(report(summary,comparison.pairs,responses)), 'participant-reviewed.md':Buffer.from(participantReport(participants))};
 const verification={version:'full-eight-grounding-final-verification-1',manifestSha256:MANIFEST_SHA,newPaidCalls:0,receiptsReproduced:24,allOriginalAnalysesPreserved:true,
  frozenArtifactsVerified:m.artifacts.length,sourceHashesVerified:m.sourceArtifacts.length,referenceLabelsChanged:false,savedPresentationUnchanged:true,
  all144CandidateCellsReviewed:true,baselineRowsReusedUnchanged:144,proofs,scriptSha256:sha(await readFile(fileURLToPath(import.meta.url))),
  outputs:Object.entries(data).map(([path,b])=>({path,bytes:b.length,sha256:sha(b)}))};data['verification.json']=pretty(verification);
 return{summary,review,comparison,responses,view,data,verification};
}
function participantReport(participants){
 const a=['# Candidat — opt centre pe participant, cu relectura separată','',
  'QA de dezvoltare, nu profil/scor al persoanei. Textele sunt ale modelului, etichetele sunt interpretările relectorului AI. Nu se amestecă brațele și nu se ascund erorile. Parserul original rămâne 143/144; secțiunea nelocalizată automat este inclusă mai jos prin locatorul relecturii, nu prin modificarea parserului.',''];
 for(const p of participants){a.push('## '+p.conversation+' / '+p.participant,'');for(const c of SEMANTIC){a.push('### '+NAMES[c],'');
  for(const r of p.candidate.filter(r=>r.center===c))a.push('**'+r.target+'** — interpretare: '+(r.interpretedLabel??'neconcludent')+'; referință: '+r.reference+(r.referenceBoundary?' [disputată]':'')+'; integral: '+r.fullySupported+'.',
   '',r.claimAsWritten,'','Relectură AI: '+r.note+' Statut prezentare: '+r.presentationStatus+'. Limbă integral conformă: '+r.explanationFullyInRequestedLanguage+'.','');}
  for(const c of ['reciprocity','rhythm'])a.push('### '+NAMES[c],'','```json',JSON.stringify(p.structural[c],null,2),'```','',
   'Observații din calculatoarele locale pe timestampuri sintetice. Fără inferențe despre citire, disponibilitate sau personalitate; fără scor de calitate.','');}
 return a.join('\n');
}
function report(s,pairs,responses){
 const b=s.aggregate.base,c=s.aggregate.candidate,lines=['# Candidatul citare + acțiune observabilă — comparație încheiată','',
  '**Decizie: candidatul nu avansează; păstrăm configurația comună de bază integral.** Totalurile mai mari și citarea mai bună nu compensează regresiile protejate. Fără următoare reformulare automată.',
  '',s.provenance,'','24/24 răspunsuri complete și JSON conforme. Toate 144 celule sunt recitite; parserul v2 a separat 143, iar o explicație de Reflecție este prezentă în brut și localizată manual pentru relectură. Nu schimbăm parserul sau prezentarea salvată.',
  '', '| Componentă /144 | Bază | Candidat |','|---|---:|---:|',
  '| Verdict în acord | '+b.conclusionAgreement+' | '+c.conclusionAgreement+' |',
  '| Verdict și explicație susținută semantic | '+b.correctGroundedConclusionAndExplanation+' | '+c.correctGroundedConclusionAndExplanation+' |',
  '| Dovezi relevante/suficiente | '+b.evidenceRelevantAndSufficient+' | '+c.evidenceRelevantAndSufficient+' |',
  '| Integral, inclusiv citare/lipsă reală și limba cerută | '+b.fullySupported+' | '+c.fullySupported+' |',
  '| Comportamente support nerecunoscute la nivelul verdictului | '+b.positiveSupportOmitted+' | '+c.positiveSupportOmitted+' |',
  '| Observații nejustificate | '+b.unjustifiedObservations+' | '+c.unjustifiedObservations+' |',
  '| Dintre acestea, în afara disputelor | '+b.unjustifiedOutsideDisputed+' | '+c.unjustifiedOutsideDisputed+' |',
  '| Proză neconcludentă | '+b.wrongAxisOrMixed+' | '+c.wrongAxisOrMixed+' |',
  '', '## Pe centru și limbă','', '| Centru / limbă | Verdict /12 | Susținut semantic /12 | Integral /12 | Observații nejustificate |','|---|---:|---:|---:|---:|'];
 for(const center of SEMANTIC)for(const l of ['ro','en']){const g=s.grouped[l][center];lines.push('| '+NAMES[center]+' / '+l+' | '+g.base.conclusionAgreement+'→'+g.candidate.conclusionAgreement+' | '+g.base.correctGroundedConclusionAndExplanation+'→'+g.candidate.correctGroundedConclusionAndExplanation+' | '+g.base.fullySupported+'→'+g.candidate.fullySupported+' | '+g.base.unjustifiedObservations+'→'+g.candidate.unjustifiedObservations+' |');}
 lines.push('', 'Precision/recall, matricile și toate corectările/regresiile per centru/limbă sunt în summary.json și comparison.json. Interpretările support/counter/abstain sunt ale relectorului, nu câmpuri inventate în răspunsul modelului.',
  '', '## Criteriul înghețat și protecția semantică','',JSON.stringify(s.decision,null,2),
  '', 'Pierderea recuperării susținute a unor comportamente și creșterea observațiilor nejustificate sunt interdicții predeclarate. Nu alegem câte un braț pentru fiecare centru. Decizia negativă nu depinde de penalizarea lingvistică a lui already și nici numai de evaluarea explicației despre numărul de capitole: observațiile nejustificate noi de Exprimare RO/EN și Ascultare EN rămân.',
  '', '## Documentare versus recuperare semantică','',JSON.stringify(s.changes,null,2),'','Dovadă și citat exact/relevant, pe celule, nu pe apariții repetate:','',JSON.stringify(s.citationSupportCredit,null,2),
  '', 'Soarta celor 12 deficite inițiale:','',JSON.stringify(s.deficitOutcome,null,2),
  '', 'Cele patru observații pozitive de la RO t10 încă nu au citat. Acolo interpretarea nu devine greșită, dar nu primește credit integral. Adăugarea citatelor în celelalte cazuri deja interpretate corect este documentare, nu o nouă capacitate semantică.',
  '', 'La Ascultare EN t2 și EN t7, verdictul support era deja corect, dar explicația devine acum susținută: întrebarea despre culoare, respectiv limita privind povestea deteriorării. Acestea nu sunt noi etichete pozitive recuperate.',
  '', '## Toate corectările și regresiile','');
 for(const p of pairs.filter(p=>p.verdictCorrection||p.verdictRegression||p.groundedCorrection||p.groundedRegression||p.fullCorrection||p.fullRegression))lines.push('### '+p.target+' — '+NAMES[p.center]+(p.referenceBoundary?' [disputată]':''),'',
  'Referință: '+p.baseline.reference+'. Verdict: '+p.baseline.interpretedLabel+'→'+p.candidate.interpretedLabel+'; susținut semantic: '+p.baseline.correctGroundedConclusionAndExplanation+'→'+p.candidate.correctGroundedConclusionAndExplanation+'; integral: '+p.baseline.fullySupported+'→'+p.candidate.fullySupported+'.',
  '', 'Bază nemodificată: '+p.baseline.claimAsWritten,'', 'Candidat nemodificat: '+p.candidate.claimAsWritten,'', 'Relectură: '+p.candidate.note,'');
 lines.push('## Probleme persistente și detalii de limbă','',
  'Persistă atribuirea preferinței unor relatări factuale, confirmarea That is it luată drept Ascultare, autorepararea RO t8 explicată prin întrebarea anterioară și informația despre ac văzută ca deraiere. La EN t4 apar „ace” în loc de cusături; nu pretindem folosirea viitorului din această eroare.',
  '',JSON.stringify(s.language,null,2),
  '', 'La EN t6 / Clarificare, verdictul și explicația sunt semantic potrivite, dar already rămâne în afara citatului. Explicația semantică este contabilizată separat; creditul integral cerut în română este reținut. Nu traducem retroactiv cuvântul.',
  '', '## Referințe fixe și dispute','',JSON.stringify(s.referenceSensitivity,null,2),
  '', '## Durată, citate și cost','',JSON.stringify(s.resources,null,2),
  '', 'Citatele repetate sunt raportate și distinct, nu numărate ca noi comportamente. Potrivirea literală nu stabilește relevanța. Costul estimat de furnizor nu este factura; nicio rezervă istorică nu este eliberată.',
  '', '## Opt centre, ambii participanți','', 'participant-reviewed.md păstrează toate cele 144 observații/abțineri/erori ale candidatului, pentru patru participanți, plus Reciprocitate/Ritm identice cu baza. Nu sunt scoruri globale ale persoanei. Timestampurile sunt sintetice.',
  '', '## Limite','',...s.limitations.map(x=>'- '+x),
  '', '## Toate textele efective și prefixele eligibile','');
 for(const r of responses)lines.push('### '+r.request+' — '+r.target+' / '+r.participant,'',...r.prefix.map(m=>m.id+' ['+m.author+']: '+m.parts.map(p=>p.text).join('')),'','Analiza nemodificată:','',r.analysis,'');
 return lines.join('\n');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert(['','--write'].includes(process.argv.slice(2).join(' ')),'offline-only');const c=await finalize();
 if(process.argv.includes('--write'))for(const[n,b]of Object.entries(c.data)){const f=await open(join(RUN,n),'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
 const s=c.summary;console.log(JSON.stringify({state:process.argv.includes('--write')?'review-written':'calculated-no-files-written',
  base:{verdict:s.aggregate.base.conclusionAgreement,grounded:s.aggregate.base.correctGroundedConclusionAndExplanation,full:s.aggregate.base.fullySupported},
  candidate:{verdict:s.aggregate.candidate.conclusionAgreement,grounded:s.aggregate.candidate.correctGroundedConclusionAndExplanation,full:s.aggregate.candidate.fullySupported},
  changes:s.changes,decision:s.decision,providerEstimatedCostUSD:s.resources.candidate.providerEstimatedCostUSD,newPaidCalls:0}));
}
