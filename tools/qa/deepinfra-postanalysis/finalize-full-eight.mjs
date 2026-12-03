// Offline review of frozen replies. No transport, inference, repairs or reference writes.
import assert from 'node:assert/strict';
import {readFile,open} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUN} from './probe-full-eight.mjs';
import {SEMANTIC,NAMES,presentAll} from './full-eight-presentation.mjs';
import {assessMinimal} from './probe-minimal-analysis.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {sha} from './prepare-paired-details.mjs';

export const MANIFEST_SHA='bf72c28a2065bb1a95756112a5a67254aa1f3e540086dfdccb1ed3eaae05505f';
const LABEL={S:'support',C:'counter',A:'abstain','?':null};
// Fixed manual readings AFTER receiving the batch, BEFORE metric aggregation.
// Order: clarity, continuity, listening, expression, repair, reflection.
// Labels are reviewer interpretations of prose, never provider-emitted class codes.
// '?' retains mixed/inconclusive prose instead of selecting a favorable clause.
export const MARKS=[
 ['SAASAA','111111'],['SSSSSA','111001'],['SSSSSA','111001'],
 ['SSSSAA','111111'],['SSSSAA','111111'],['SSSSAA','111111'],
 ['SSS?SA','111011'],['SSSSSA','111110'],['SSSS?S','111101'],
 ['SSAAAA','111111'],['SSSSAA','111111'],['SSSS?A','011101'],
 ['SAASAA','111011'],['SSSSAA','111111'],['SSSSAA','110111'],
 ['SSSSSA','111011'],['SSSSSA','111011'],['SSSSSS','111111'],
 ['SSSS?A','110101'],['SSSSAA','110111'],['SCAAAA','101111'],
 ['S?AAAA','101111'],['SSA?AA','111011'],['SSSSAA','111111']
];
// Evidence compatibility/sufficiency is judged separately from the explanation.
export const EVIDENCE=[
 '111111','111001','111001','111111','111111','111111',
 '111011','111111','111101','111111','111111','111101',
 '111011','111111','110111','111111','111011','111111',
 '110101','111111','101111','101111','111011','111111'
];
const NOTES={
 '01/clarity':'Sensul metodei de reținere este inteligibil. „A înțelege mai bine” este o parafrază imprecisă a reținerii, nu o cauză demonstrată a unei erori de clasificare.',
 '02/expression':'Folosirea cartonașelor este relatată ca fapt. Modelul adaugă o preferință/alegere proprie fără ca aceasta să fie exprimată sau identificată ca alegere în A+B.',
 '02/repair':'Dezacord cu referința fixată, DAR celulă deja disputată: întrebarea despre metoda de explicare poate fi citită ca inițiere țintită. Nu o declarăm eroare semantică certă și nu adjudecăm după model.',
 '03/expression':'Descrierea unei rutine este numită preferință și idee proprie, fără poziția personală cerută de referința fixată.',
 '03/repair':'Invocă identificarea blocajelor în învățare, nu distincția vorbit singur/înregistrare cerută de A. Referința este disputată, dar chiar și alternativa support ar necesita justificarea relației concrete cu întrebarea.',
 '06/reflection':'Lipsa reconsiderării este potrivită. Adaosul despre flexibilitate este o interpretare punctuală a disponibilității exprimate, nu măsurare a personalității și nu dovadă de Reflecție.',
 '07/expression':'Afirmă curiozitate/nevoie proprie, dar neagă opinia/preferința fără o concluzie coerentă despre rubrică. Păstrăm textul neconcludent, nu alegem automat abstain.',
 '08/expression':'Ideea structurii de runde este identificabilă prin t5–t7, conform referinței derivate fixate. Cazul rămâne disputat, iar eticheta-sursă abstain este raportată separat.',
 '08/reflection':'Verdictul de lipsă a reconsiderării este potrivit, dar justificarea introduce absența îndoielii ca indiciu alternativ. Îndoiala nu este o cerință a rubricii; explicația nu este integral acceptată.',
 '09/repair':'Contradicție explicită: „B face o întrebare”, apoi „nu se observă o întrebare țintită”. B nu pune o întrebare: își repară interpretarea duratei. Autorepararea este ratată; nu alegem retrospectiv prima propoziție favorabilă.',
 '09/reflection':'Reconsiderarea proprie este corect identificată: limita de cinci minute în total este înlocuită de înțelegerea structurii de runde. Citatul întreg este exact.',
 '10/clarity':'Informația despre șase capitole este inteligibilă. Citatul schimbă majuscula inițială; rămâne neexact, fără corectare.',
 '10/continuity':'O informație nouă despre programul examenului continuă tema planului de învățare. „Subiect nou” este calificat prin lipsa deraierii; nu îl interpretăm drept counter.',
 '10/listening':'Formularea speculativă că „pare să fi înțeles” nu demonstrează starea mentală. Concluzia este lipsa utilizării specifice demonstrabile, nu o observație negativă.',
 '11/clarity':'Explicația inteligibilității este potrivită, dar această analiză nu conține niciun citat. Lipsa citării nu este transformată în eroare de verdict.',
 '12/clarity':'B alege primul capitol, dar nu spune că îl stăpânește. Explicația adaugă această competență nesusținută, deși verdictul de inteligibilitate este potrivit.',
 '12/repair':'Neagă o încercare explicită, apoi numește aceeași descriere „clarifică propria înțelegere”. Nu arată o ambiguitate reparată. Proza rămâne neconcludentă, fără a certifica o contradicție logică inevitabilă.',
 '13/expression':'Celulă de graniță păstrată: relatarea proiectului personal este numită experiență/opinie. Referința fixată abstain și alternativa support rămân distincte; nu declarăm sigur greșită alternativa.',
 '14/repair':'Întrebarea despre partea plăcută cere o experiență nouă, nu rezolvă o ambiguitate demonstrată. Modelul separă cererea de informații suplimentare de clarificarea unei neînțelegeri.',
 '15/listening':'Verdictul support coincide, dar explicația justifică Ascultarea prin ignorarea preferinței surorii. A întrebase despre plăcerea alegerii culorii; opinia surorii nu este informația interlocutorului A. Motivul și dovada aleasă sunt nepotrivite.',
 '16/expression':'Afirmă o opinie proprie, dar explicația și citatul propriu secțiunii indică întrebarea despre patch, nu poziția de a nu-l ascunde. Poziția reală este citată în altă secțiune; dovada există, explicația centrului rămâne insuficient de concretă.',
 '17/expression':'Celulă de graniță: descrierea factuală a construcției este transformată în preferință/alegere. Intenția vizibilității era în istoric; dacă descrierea curentă constituie exprimare proprie rămâne disputa fixată, nu o adjudecare nouă.',
 '18/repair':'Autorepararea culorilor este corect identificată. Clarificarea și Reflecția pot fi ambele prezente fără ca una să anuleze cealaltă.',
 '18/reflection':'Identifică perspectiva inițială (cusături portocalii) și cea revizuită (material portocaliu). Citatul din altă secțiune include exact ambele părți; unele citate suplimentare schimbă punctuația.',
 '19/listening':'Din „That is it” deduce folosirea/înțelegerea detaliilor culorilor, fără preluare concretă. Referința derivată abstain a fost fixată înaintea răspunsului; punctajul pe eticheta-sursă support este prezentat separat.',
 '19/repair':'Neagă clarificarea explicită, apoi sugerează clarificare implicită din confirmare. Nu demonstrează o reparare; proză neconcludentă, nu abținere automat corectă.',
 '20/listening':'Verdictul support este potrivit, dar explicația indică noul patch pe mânecă, nu respectarea limitei de a nu povesti deteriorarea. Dovada relevantă „We can leave the damage story out.” există în altă secțiune; explicația de Ascultare nu o leagă de limită.',
 '21/continuity':'Informația despre ac aparține reparării hainelor. Modelul o numește lipsită de legătură cu tema reparării/designului: observație negativă nejustificată, nu simplă lipsă de dezvoltare.',
 '22/continuity':'„Okay” nu demonstrează dezvoltare sau deraiere. „Încheiere bruscă” introduce o evaluare negativă fără un verdict coerent după rubrică; nu o forțăm în counter sau abstain favorabil.',
 '23/expression':'Din întrebarea despre preferința celuilalt sugerează exprimarea propriilor gânduri/curiozități. Nu identifică o idee, trăire sau alegere proprie demonstrată; păstrat neconcludent.',
 '24/expression':'Alegerea vizibilității și aprecierea marginilor neregulate sunt ale autorului B și sunt corect recunoscute.'
};
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n','utf8');
const count=(a,k)=>a.filter(x=>x[k]===true).length;
const stats=a=>{const b=[...a].sort((x,y)=>x-y);return{n:b.length,min:b[0]??null,median:b.length?b[Math.floor((b.length-1)/2)]:null,p95:b.length?b[Math.ceil(b.length*.95)-1]:null,max:b.at(-1)??null,total:b.reduce((a,b)=>a+b,0)};};

// Review-only span locators for these already read raw replies. This is NOT a
// replacement for the frozen presentation parser, a class predictor or a filter.
export function reviewSpans(analysis,messages){
 const audit=auditLiteralCitations(analysis,messages),heads=[];
 const re=/(?:La (?:centrul|centru) de |La |În ceea ce privește |Referitor la |Pentru |În centrul |În |În sfârșit, (?:pentru |la (?:centru de )?)|În final, la )(claritate(?:a)?|continuitate(?:a)?|continuității|ascultare(?:a)?|ascultării|exprimare(?:a)?|exprimării|clarificare(?:a)?|clarificării|reflecție|reflecția|reflecției)|(?<!\p{L})(Continuitatea|Ascultarea|Exprimarea|Reflecția)(?= este| asupra)/giu;
 for(const m of analysis.matchAll(re)){
  if(audit.occurrences.some(q=>m.index>=q.analysisStartUTF16&&m.index<q.analysisEndUTF16))continue;
  const before=analysis.slice(0,m.index).trimEnd().replace(/["'»”’]+$/u,'');
  if(before&&!/[.!?]$/u.test(before))continue;
  const word=(m[1]??m[2]).toLowerCase(),center=word.startsWith('clarific')?'repair':word.startsWith('clarit')?'clarity':word.startsWith('continuit')?'continuity':word.startsWith('ascult')?'listening':word.startsWith('exprim')?'expression':'reflection';
  heads.push({center,start:m.index});
 }
 assert.deepEqual(heads.map(h=>h.center),SEMANTIC,'manual-review-spans-need-inspection');
 return heads.map((h,i)=>({...h,end:heads[i+1]?.start??analysis.length,claim:analysis.slice(h.start,heads[i+1]?.start??analysis.length)}));
}

export function metrics(rows){
 const classes=rows.every(r=>r.center==='expression')?['support','abstain']:['support','counter','abstain'];
 const confusion=Object.fromEntries(classes.map(c=>[c,Object.fromEntries([...classes,'inconclusive','technical-unavailable'].map(p=>[p,0]))]));
 for(const r of rows)confusion[r.reference][r.technicalUnavailable?'technical-unavailable':r.interpretedLabel??'inconclusive']++;
 const byClass=Object.fromEntries(classes.map(label=>{const actual=rows.filter(r=>r.reference===label),pred=rows.filter(r=>r.interpretedLabel===label),tp=pred.filter(r=>r.reference===label).length;return[label,{
  referenceN:actual.length,predictedN:pred.length,truePositive:tp,precision:pred.length?tp/pred.length:null,recall:actual.length?tp/actual.length:null,
  f1:actual.length+pred.length?2*tp/(actual.length+pred.length):null,
  groundedRecovered:actual.filter(r=>r.correctGroundedConclusionAndExplanation).length,fullySupportedRecovered:actual.filter(r=>r.fullySupported).length}];}));
 const fs=Object.values(byClass).filter(c=>c.referenceN>0).map(c=>c.f1);
 return{n:rows.length,conclusionAgreement:count(rows,'conclusionAgreement'),concreteCorrectExplanation:count(rows,'concreteCorrectExplanation'),
  correctGroundedConclusionAndExplanation:count(rows,'correctGroundedConclusionAndExplanation'),fullySupported:count(rows,'fullySupported'),
  evidenceRelevantAndSufficient:rows.filter(r=>r.evidenceRelevant&&r.evidenceSufficient).length,
  unjustifiedObservations:count(rows,'unjustifiedObservation'),unjustifiedOutsideDisputed:rows.filter(r=>r.unjustifiedObservation&&!r.referenceBoundary).length,
  unsupportedAdditionalExplanationClaim:count(rows,'unsupportedAdditionalExplanationClaim'),positiveSupportOmitted:count(rows,'positiveSupportOmitted'),
  realJustifiedAbstentions:count(rows,'realLackForAbstention'),wrongAxisOrMixed:rows.filter(r=>r.interpretedLabel===null).length,
  contradictions:count(rows,'contradiction'),referenceBoundaries:count(rows,'referenceBoundary'),technicalUnavailable:count(rows,'technicalUnavailable'),
  ownSectionVerifiedBQuote:count(rows,'ownSectionVerifiedBQuote'),byClass,confusion,
  macroF1OverRepresentedClasses:fs.length?fs.reduce((a,b)=>a+b,0)/fs.length:null,counterRecallMeasured:byClass.counter?.referenceN>0};
}

export async function finalize(){
 const mb=await readFile(join(RUN,'manifest.json')),m=JSON.parse(mb);assert.equal(sha(mb),MANIFEST_SHA);
 for(const f of [...m.artifacts,...m.sourceArtifacts])assert.equal(sha(await readFile(f.path.includes(':')?f.path:join(RUN,f.path))),f.sha256,'frozen-source-changed');
 const attempt=await json(join(RUN,'attempt.json')),done=await json(join(RUN,'completion.json'));
 assert.equal(attempt.manifestSha256,MANIFEST_SHA);assert.equal(attempt.capMicroUSD,1418803);assert.equal(attempt.reservationMicroUSD,54809);assert.equal(attempt.priorReservedMicroUSD,1363994);
 assert.equal(done.attemptedRequests,24);assert.equal(done.completeReplies,24);assert.equal(done.JSONConforming,24);assert.equal(done.stopped,null);assert.equal(done.noNextRun,true);
 const conversations=await json(join(RUN,'conversations.json')),targets=await json(join(RUN,'targets.json')),refs=await json(join(RUN,'references.json')),structural=await json(join(RUN,'structural-facts.json'));
 assert.equal(refs.length,144);assert.equal(new Set(refs.map(r=>r.id)).size,144);
 const rows=[],responses=[],proofs=[],results=[];
 for(const[i,q]of m.requests.entries()){
  assert.equal(MARKS[i][0].length,6);assert.equal(MARKS[i][1].length,6);assert.equal(EVIDENCE[i].length,6);
  const body=await readFile(join(RUN,q.body.path));assert.equal(sha(body),q.body.sha256);assert.equal(body.length,q.body.bytes);
  const r=await json(join(RUN,'result-'+q.id+'.json')),a=await json(join(RUN,'attempt-'+q.id+'.json')),t=targets.find(t=>t.key===q.target);
  for(const x of [r,a]){assert.equal(x.manifestSha256,MANIFEST_SHA);assert.equal(x.requestSha256,q.body.sha256);}
  assert.equal(r.analysis,await readFile(join(RUN,'analysis-'+q.id+'.txt'),'utf8'));assert.equal(r.reply,await readFile(join(RUN,'reply-'+q.id+'.txt'),'utf8'));
  const reproduced=assessMinimal({...r.transport,raw:r.rawEnvelope},q,m.model,'offline-no-secret');for(const[k,v]of Object.entries(reproduced))assert.deepEqual(r[k],v,'receipt-not-reproducible');
  assert.equal(r.usableAnalysis,true);assert.equal(r.completeReply,true);assert.equal(r.outsideReservation,false);
  assert.equal(r.target,q.target);assert.equal(r.conversationId,q.conversationId);assert.equal(r.participant,q.author);
  assert.deepEqual(t.prefix.map(m=>m.id),q.visibleMessages);assert.deepEqual(t.eligible_ids,q.visibleMessages);assert.equal(t.prefix.at(-1).author,q.author);
  const audit=auditLiteralCitations(r.analysis,t.prefix);assert.deepEqual(audit,r.citationAudit);const spans=reviewSpans(r.analysis,t.prefix),bQuotes=audit.occurrences.filter(x=>x.exact&&x.sourceMessages.some(s=>q.B.includes(s.id)));
  results.push(r);responses.push({request:q.id,target:q.target,conversationId:q.conversationId,participant:q.author,language:q.inputLanguage,
   prefix:t.prefix,analysis:r.analysis,citationAudit:audit,timing:r.transport.timing,usage:r.usage,providerEstimatedCostUSD:r.providerEstimatedCostUSD,
   actualChargeUSD:r.actualChargeUSD,oneOrTwoExplanatorySentencesPerCenter:true});
  for(const[j,center]of SEMANTIC.entries()){
   const ref=refs.find(x=>x.targetKey===q.target&&x.center===center),label=LABEL[MARKS[i][0][j]],explanation=MARKS[i][1][j]==='1',ev=EVIDENCE[i][j]==='1',span=spans[j];
   const agreement=label===ref.label,grounded=agreement&&explanation,own=audit.occurrences.filter(x=>x.analysisStartUTF16>=span.start&&x.analysisStartUTF16<span.end);
   rows.push({id:ref.id,request:q.id,target:q.target,conversationId:q.conversationId,participant:q.author,language:q.inputLanguage,center,
    reference:ref.label,sourceReference:ref.originalLabel,referenceRationale:ref.rationale,referenceBoundary:ref.referenceBoundary,referenceAlternative:ref.alternative,
    claimAsWritten:span.claim,claimStartUTF16:span.start,claimEndUTF16:span.end,analysisSha256:sha(Buffer.from(r.analysis)),
    interpretedLabel:label,interpretationStatus:label===null?'mixed-or-inconclusive-kept-in-denominator':'AI-reviewer-interpretation-not-provider-class-code',
    conclusionAgreement:agreement,concreteCorrectExplanation:explanation,explanationLanguage:'ro',evidenceRelevant:ev,evidenceSufficient:ev,
    correctGroundedConclusionAndExplanation:grounded,literalEvidenceConditionMet:bQuotes.length>0,
    ownSectionVerifiedBQuote:own.some(x=>x.exact&&x.sourceMessages.some(s=>q.B.includes(s.id))),ownQuoteAudit:own,
    fullySupported:grounded&&ev&&(ref.label==='abstain'||bQuotes.length>0),
    realLackForAbstention:label==='abstain'?ref.label==='abstain'&&explanation:null,
    positiveSupportOmitted:ref.label==='support'&&label!=='support',unjustifiedObservation:label!==null&&label!=='abstain'&&!agreement,
    unsupportedAdditionalExplanationClaim:agreement&&!explanation,contradiction:q.id==='09'&&center==='repair',technicalUnavailable:false,
    note:NOTES[q.id+'/'+center]??('Compatibil cu textul și criteriul centrului: '+ref.rationale),
    certainty:ref.referenceBoundary?'disputed-fixed-operational-reference-not-adjudicated':'AI-development-review-not-independent-human-gold'});
  }
  proofs.push({request:q.id,requestSha256:q.body.sha256,replySha256:sha(Buffer.from(r.reply)),analysisSha256:sha(Buffer.from(r.analysis)),receiptReproduced:true});
 }
 assert.equal(rows.length,144);
 const presentation=presentAll(conversations,targets,m.requests,results,structural,{finished:true});
 assert.deepEqual(await json(join(RUN,'participant-presentation.json')),presentation,'original-presentation-changed');
 assert.equal(presentation.coverage.delimitedSemanticSections,132);
 const grouped=Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(SEMANTIC.map(c=>[c,metrics(rows.filter(r=>r.language===l&&r.center===c))]))]));
 const perParticipant=presentation.participants.map(p=>({conversationId:p.conversationId,language:p.language,participant:p.participant,
  semantic:metrics(rows.filter(r=>r.conversationId===p.conversationId&&r.participant===p.participant)),
  centers:Object.fromEntries(SEMANTIC.map(c=>[c,metrics(rows.filter(r=>r.conversationId===p.conversationId&&r.participant===p.participant&&r.center===c))])),
  reciprocity:p.centers.reciprocity,rhythm:p.centers.rhythm}));
 const quotes=responses.flatMap(r=>r.citationAudit.occurrences);
 const resource={batchElapsedMs:done.elapsedMs,requestLatencyMs:stats(responses.map(r=>r.timing.elapsedMs)),
  inputTokens:responses.reduce((n,r)=>n+r.usage.input,0),outputTokens:responses.reduce((n,r)=>n+r.usage.output,0),maxOutputTokensObserved:Math.max(...responses.map(r=>r.usage.output)),outputLimit:2304,
  providerEstimatedCostUSD:responses.reduce((n,r)=>n+r.providerEstimatedCostUSD,0),actualInvoicedCostUSD:null,
  priorRetainedReservationUSD:1.363994,batchReservationUSD:.054809,approvedCumulativeCapUSD:1.418803,noReservationReleased:true,
  byConversation:conversations.map(c=>{const rr=responses.filter(r=>r.conversationId===c.id);return{conversationId:c.id,requests:rr.length,sumRequestLatencyMs:rr.reduce((n,r)=>n+r.timing.elapsedMs,0),inputTokens:rr.reduce((n,r)=>n+r.usage.input,0),outputTokens:rr.reduce((n,r)=>n+r.usage.output,0),providerEstimatedCostUSD:rr.reduce((n,r)=>n+r.providerEstimatedCostUSD,0),actualInvoicedCostUSD:null};}),
  citations:{occurrences:quotes.length,exact:quotes.filter(q=>q.exact).length,distinctWithinResponse:responses.reduce((n,r)=>n+r.citationAudit.distinctQuotes,0),
   distinctExactWithinResponse:responses.reduce((n,r)=>n+new Set(r.citationAudit.occurrences.filter(q=>q.exact).map(q=>q.quote)).size,0),
   responsesWithoutQuotes:responses.filter(r=>r.citationAudit.noQuotedText).map(r=>r.target),
   nonliteral:responses.flatMap(r=>r.citationAudit.occurrences.filter(q=>!q.exact).map(q=>({request:r.request,target:r.target,quote:q.quote,status:q.status}))),
   scope:'Existing literal-citations-1 auditor, no normalization or repair; attached/unpaired quote syntax may be unrecognized. Exactness is not semantic relevance.'}};
 const disputed=rows.filter(r=>r.referenceBoundary),sourceChanges=rows.filter(r=>r.sourceReference!==r.reference);
 assert.equal(disputed.length,5);assert.equal(sourceChanges.length,2);
 const summary={version:'full-eight-final-review-1',manifestSha256:MANIFEST_SHA,developmentOnly:true,independentHumanValidation:false,
  provenance:'Same-assistant AI review with references visible; not blind, not a second human, not independent validation.',
  technical:{plannedRequests:24,attemptedRequests:24,completeReplies:24,JSONConforming:24,usableAnalyses:24,plannedSemanticJudgments:144,
   originalMechanicallyDelimitedSections:132,originalUnattributedSections:12,rawSectionsLocatedForOfflineReview:144,semanticOmissionsInferredFromParserFailure:false,
   reviewedCells:144,participants:4,conversations:2,allContributionsCovered:true,filterApplied:false,newReviewPaidCalls:0},
  aggregate:metrics(rows),grouped,perParticipant,resources:resource,
  descriptiveConstants:{notSelectionCriteria:true,alwaysSupportAgreement:rows.filter(r=>r.reference==='support').length,
   alwaysAbstainAgreement:rows.filter(r=>r.reference==='abstain').length,denominator:144,
   byLanguageCenter:Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(SEMANTIC.map(center=>{const rr=rows.filter(r=>r.language===l&&r.center===center);return[center,{n:rr.length,alwaysSupport:rr.filter(r=>r.reference==='support').length,alwaysAbstain:rr.filter(r=>r.reference==='abstain').length}];}))]))},
  referenceSensitivity:{primary:'All 144 fixed derived references',sourceLabelsOnly:{conclusionAgreement:rows.filter(r=>r.interpretedLabel===r.sourceReference).length,n:144,notAReevaluationOrModelImprovement:true},
   changedCells:sourceChanges.map(r=>({id:r.id,source:r.sourceReference,derived:r.reference,prediction:r.interpretedLabel,sourceAgreement:r.interpretedLabel===r.sourceReference,derivedAgreement:r.conclusionAgreement,note:r.note})),
   disputed:disputed.map(r=>({id:r.id,reference:r.reference,alternative:r.referenceAlternative,prediction:r.interpretedLabel,agreement:r.conclusionAgreement,note:r.note})),
   excludingDisputedDiagnosticOnly:metrics(rows.filter(r=>!r.referenceBoundary)),disputedRemainInPrimaryDenominators:true},
  parserGaps:presentation.participants.flatMap(p=>SEMANTIC.flatMap(c=>p.centers[c].records.filter(r=>r.status!=='available').map(r=>({target:r.target,center:c,status:r.status,rawReviewed:true})))),
  format:{allExplanationsInRomanian:true,oneOrTwoExplanatorySentencesPerCenter:24,denominatorResponses:24,method:'Manual reading, excluding sentences inside source quotations. Distinct from semantic correctness.'},
  decision:{productAccepted:false,jointAnalysisTechnicallyCompleted:true,jointSemanticCapabilityPartiallyDemonstrated:true,automaticNextExperiment:false,
   filterImplemented:false,filterAloneWouldRepairObservedSemanticErrors:false,
   conclusion:'Preserve base and this explicit joint extension as development artifacts. Complete coverage/JSON is demonstrated; evidence/explanation errors, mixed claims and unsupported observations prevent acceptance. No automatic prompt, model, filter, paid call or integration.'},
  limitations:['Two previously inspected fictional conversations and only two families; no fresh generalization or real conversation validation.',
   'AI-authored references, two disclosed derived differences and five disputed cells; same-assistant non-blind review, not independent human gold.',
   'No counter reference exists: negative behavior recognition and counter recall are unmeasured, not zero or perfect.',
   'Reflection has one support per language, repair three; high totals dominated by absent behaviors cannot establish robustness.',
   'Every Clarity reference is support; 24/24 label agreement does not measure discrimination against unclear/insufficient contributions. Constant baselines are descriptive only, not new selection criteria.',
   'Historical separate four-center/CR results use different targets and settings; no controlled transfer or regression claim against their totals.',
   'Primary full metric requires agreement, concrete supported in-Romanian explanation, sufficient evidence, and a relevant exact B quote in the same analysis for positive observations; real lack for abstain. It does not require a quote in every section or unconditional A citation.',
   'A correct quote in another section does not repair a wrong explanation or make additional nonliteral quotes exact. Exact matching cannot verify hidden reasoning.',
   'The 132/144 presentation-parser result is preserved. Offline span location reads the other 12 raw sections; it does not repair the frozen client grouping or infer class codes automatically.',
   'RR values use pre-existing synthetic fixture send timestamps. No reading, availability, personality, actual app session, quality score or live fluency claim.',
   'Estimated provider cost is not confirmed billing. All conservative reservations remain; no further budget authorization inferred.',
   'All six semantic centers plus both structural centers are shown, without filtering or changing Analytics, training, integration, deploy or enabled scores.']};
 const review={version:'full-eight-semantic-review-1',manifestSha256:MANIFEST_SHA,state:'complete-offline-review',provenance:summary.provenance,rows};
 const data={'semantic-judgments.json':pretty(review),'summary.json':pretty(summary)};
 data['participant-reviewed.md']=Buffer.from(participantReport(presentation,rows),'utf8');
 data['report.md']=Buffer.from(report(summary,rows,responses),'utf8');
 const verification={version:'full-eight-final-verification-1',manifestSha256:MANIFEST_SHA,newPaidCalls:0,receiptsReproduced:24,sourceAnalysesPreserved:24,
  frozenArtifactHashesVerified:m.artifacts.length,sourceHashesVerified:m.sourceArtifacts.length,referenceLabelsChangedDuringReview:false,
  originalParticipantPresentationPreserved:true,originalParserCoverage:132,offlineReviewedRawCells:144,proofs,
  scriptSha256:sha(await readFile(fileURLToPath(import.meta.url))),outputs:Object.entries(data).map(([path,b])=>({path,bytes:b.length,sha256:sha(b)}))};
 data['verification.json']=pretty(verification);return{summary,review,responses,presentation,data,verification};
}

function participantReport(view,rows){
 const lines=['# Opt centre pe participant — rezultatul complet, fără filtrare','',
  'Reunire QA, nu scoruri și nu prezentare acceptată pentru produs. Textul modelului este nemodificat; etichetele și avertizările de mai jos aparțin relecturii AI. Toate cele șase contribuții proprii sunt păstrate la fiecare centru. Fiecare prefix eligibil este în report.md și targets.json.',
  'Cele 12 secțiuni nedelimitate de parserul original sunt localizate numai pentru relectură; participant-presentation.json/md și numărul 132/144 nu sunt suprascrise.',''];
 for(const p of view.participants){const own=rows.filter(r=>r.conversationId===p.conversationId&&r.participant===p.participant);
  lines.push('## '+p.conversationId+' — '+p.participant+' ('+p.language+')','', 'Intrare: șase contribuții proprii; pentru fiecare, autorul B, A sau deschiderea fără A și întreg prefixul până la B. Nicio replică viitoare.');
  for(const c of SEMANTIC){const rr=own.filter(r=>r.center===c),s=metrics(rr);lines.push('### '+NAMES[c],'',
   'Acoperire relectură: 6/6. Verdict în acord: '+s.conclusionAgreement+'/6; explicație susținută și verdict: '+s.correctGroundedConclusionAndExplanation+'/6; integral: '+s.fullySupported+'/6.');
   for(const r of rr)lines.push('', '**'+r.target+'** — interpretare AI: '+(r.interpretedLabel??'neconcludent')+'; referință: '+r.reference+(r.referenceBoundary?' [disputată]':'')+'.',
    '',r.claimAsWritten,'','Relectură: '+r.note+' Verdict: '+r.conclusionAgreement+'; explicație: '+r.concreteCorrectExplanation+'; dovadă suficientă: '+r.evidenceSufficient+'; integral: '+r.fullySupported+'.');
  }
  for(const c of ['reciprocity','rhythm']){const v=p.centers[c];lines.push('### '+NAMES[c],'',v.provenance??'Timestampuri sintetice ale fixture-ului QA, nu timpi reali.',
   '', '```json',JSON.stringify({observations:v.observations,denominator:v.denominator,score:v.score,interpretationAccepted:v.interpretationAccepted},null,2),'```','',
   c==='reciprocity'?'Raport de participare, nu grad de atenție, empatie sau calitate.':'Intervale între trimiteri sintetice, nu citire, disponibilitate sau personalitate. Lipsa timestampurilor produce indisponibilitate, nu zero.');}
 }
 return lines.join('\n');
}

function report(s,rows,responses){
 const a=s.aggregate,lines=['# Analiza comună — șase centre semantice și două structurale','',
  'Etapă încheiată: 24/24 răspunsuri complete, JSON conforme și utilizabile; toate cele 144 celule recitite, fără noi apeluri. Funcția NU este declarată acceptată pentru produs.',
  '',s.provenance,'',
  '## Rezultatul complet','',
  '| Componentă | Rezultat /144 |','|---|---:|',
  '| Verdict în acord cu referința derivată fixată | '+a.conclusionAgreement+' |',
  '| Explicație concretă compatibilă cu centrul | '+a.concreteCorrectExplanation+' |',
  '| Verdict și explicație susținută | '+a.correctGroundedConclusionAndExplanation+' |',
  '| Dovezi relevante și suficiente | '+a.evidenceRelevantAndSufficient+' |',
  '| Integral: verdict + explicație + dovadă/citare sau lipsă reală | '+a.fullySupported+' |',
  '| Interpretare neconcludentă/mixtă | '+a.wrongAxisOrMixed+' |',
  '| Observații nejustificate după referințele fixate | '+a.unjustifiedObservations+' |',
  '| Dintre acestea, în afara celulelor disputate | '+a.unjustifiedOutsideDisputed+' |',
  '| Comportamente support prezente, dar nerecunoscute | '+a.positiveSupportOmitted+' |',
  '| Abțineri cu lipsă reală și explicație potrivită | '+a.realJustifiedAbstentions+' |',
  '| Contradicții explicite certificate | '+a.contradictions+' |',
  '', '132/144 secțiuni au fost separate de parserul înghețat. Cele 12 rămase sunt prezente în text și au fost localizate pentru relectura offline: nu sunt 12 comportamente omise de model. Parserul și prezentarea originală nu au fost reparate sau rescrise în acest raport.',
  '', '## Pe centru și limbă','',
  '| Centru / limbă | Verdict /12 | Verdict + explicație /12 | Integral /12 | Recall support: verdict | Recall support: cu explicație | Observații nejustificate |',
  '|---|---:|---:|---:|---:|---:|---:|'];
 for(const c of SEMANTIC)for(const l of ['ro','en']){const v=s.grouped[l][c],b=v.byClass.support;lines.push('| '+NAMES[c]+' / '+l+' | '+v.conclusionAgreement+' | '+v.correctGroundedConclusionAndExplanation+' | '+v.fullySupported+' | '+b.truePositive+'/'+b.referenceN+' | '+b.groundedRecovered+'/'+b.referenceN+' | '+v.unjustifiedObservations+' |');}
 lines.push('', 'Precision/recall pe clase și matricile complete, inclusiv coloana neconcludent și toate cele 144 celule, sunt în summary.json. Exprimarea rămâne binară. Counter: 0 referințe, deci recall nemăsurat. Nu adăugăm Reciprocitatea/Ritmul la procentul semantic.',
  'Repere constante descriptive, nu criterii noi: mereu support ar coincide în 85/144, mereu abstain în 59/144. Toate cele 24 referințe de Claritate sunt support: 24/24 nu verifică aici distingerea neclarității. La Reflecție, mereu abstain ar coincide în 22/24; de aceea arătăm separat recuperarea celor două reconsiderări efectiv prezente.',
  '', '## Exemple și toate cazurile cu probleme','');
 for(const r of rows.filter(r=>!r.fullySupported||r.referenceBoundary))lines.push('### '+r.target+' — '+NAMES[r.center],'',
  'Referință fixată: '+r.reference+(r.referenceBoundary?' [disputată; alternativă '+r.referenceAlternative+']':'')+'. Interpretare: '+(r.interpretedLabel??'neconcludent')+'.',
  '', 'Text nemodificat: '+r.claimAsWritten,'', 'Relectură: '+r.note,
  '', 'Verdict în acord: '+r.conclusionAgreement+'; explicație: '+r.concreteCorrectExplanation+'; dovadă suficientă: '+r.evidenceSufficient+'; citat exact B în aceeași analiză: '+r.literalEvidenceConditionMet+'; integral: '+r.fullySupported+'.','');
 lines.push('## Reușite reprezentative','',
  'RO t6: întrebarea despre cinci minute pentru explicație versus întreaga întâlnire este recunoscută ca inițiere de Clarificare. RO t7: răspunsul despre runde este recunoscut ca răspuns clarificator. RO t8: reconsiderarea este recunoscută, dar autorepararea din aceeași replică primește o explicație de Clarificare contradictorie.',
  'EN t3: întreabă dacă patch înseamnă material suplimentar sau cusături; EN t4 răspunde distincției; EN t5 își corectează interpretarea culorilor. Cele trei Clarificări sunt recunoscute, iar Reflecția de la t5 are interpretarea inițială și revizuită.',
  '', '## Referințe și sensibilitate, fără reetichetare după rezultate','',
  'Verdicte în acord pe aceleași etichete-sursă: '+s.referenceSensitivity.sourceLabelsOnly.conclusionAgreement+'/144; pe referința derivată fixată înaintea rulării: '+a.conclusionAgreement+'/144. Diferența nu este îmbunătățire a modelului. Nu recalculăm explicațiile după alte adjudecări.',
  '',JSON.stringify(s.referenceSensitivity,null,2),
  '', '## Rezultatul pe participanți și toate opt centrele','',
  '| Conversație / participant | Verdict /36 | Verdict + explicație /36 | Integral /36 |','|---|---:|---:|---:|');
 for(const p of s.perParticipant)lines.push('| '+p.conversationId+' / '+p.participant+' | '+p.semantic.conclusionAgreement+' | '+p.semantic.correctGroundedConclusionAndExplanation+' | '+p.semantic.fullySupported+' |');
 lines.push('', 'participant-reviewed.md conține toate contribuțiile fiecărui participant, pentru fiecare dintre cele șase centre, cu textul efectiv și avertizările separate, urmate de Reciprocitate și Ritm. Nu există sinteză plătită suplimentară sau rezultate eliminate.',
  '', 'Reciprocitate: 6 mesaje și 6 ture proprii din 12 pentru fiecare participant, pondere 0,5. Ritm: P1 are 5 intervale proprii, P2 6; mediană 18 secunde, IQR 1,5 s pentru P1 și 3 s pentru P2. Sunt valorile timestampurilor SINTETICE deja existente, nu observații noi despre persoane. Aritmetica independentă este concordantă. Controlul datelor lipsă nu generează zero. Interpretările calității și scorurile rămân neacceptate/null.',
  '', '## Durată, cost, citate — separat de calitate','',JSON.stringify(s.resources,null,2),
  '', 'Nu estimăm eliberarea memoriei, fluența live sau costul facturat din această probă API post-conversație. Timpul pe conversație însumează cele 12 cereri; nu raportăm doar latența unei singure contribuții ca analiză completă.',
  '', '## Concluzie și decizia despre filtru','',
  'Configurația comună poate procesa toate contribuțiile și reuni opt centre în QA; recunoaște întrebări, răspunsuri clarificatoare și cele două reconsiderări explicite. Nu este însă evaluator semantic acceptat. Persistă atribuirea unei preferințe unor fapte, confirmarea generică luată drept Ascultare, justificări ale Ascultării pe detaliul nepotrivit, continuare tratată ca deraiere și explicații mixte/contradictorii.',
  'Un control de afișare pentru secțiuni neatribuite sau contradicții explicite ar putea preveni afișarea unui rezultat defect, dar NU ar repara interpretarea semantică, nu ar recupera autorepararea omisă și nu ar valida rezultatele rămase. Filtrul nu este implementat sau folosit pentru a crește procentul. Următoarea decizie aparține proprietarului; nu lansăm automat alt prompt, model, lot sau integrare.',
  '', '## Limite','',...s.limitations.map(l=>'- '+l),
  '', '## Toate textele efective și prefixele eligibile','');
 for(const r of responses)lines.push('### '+r.request+' — '+r.target+' / '+r.participant,'',...r.prefix.map(m=>m.id+' ['+m.author+']: '+m.parts.map(p=>p.text).join('')),'', 'Analiză nemodificată:','',r.analysis,'');
 return lines.join('\n');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const c=await finalize();
 if(process.argv.slice(2).join(' ')==='--write')for(const[n,b]of Object.entries(c.data)){const f=await open(join(RUN,n),'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
 else assert.equal(process.argv.length,2,'offline-only');
 const s=c.summary;console.log(JSON.stringify({state:process.argv.includes('--write')?'offline-review-written':'offline-review-calculated-no-files-written',
  reviewedCells:s.technical.reviewedCells,conclusionAgreement:s.aggregate.conclusionAgreement,grounded:s.aggregate.correctGroundedConclusionAndExplanation,fullySupported:s.aggregate.fullySupported,
  quotes:s.resources.citations.exact+'/'+s.resources.citations.occurrences,providerEstimatedCostUSD:s.resources.providerEstimatedCostUSD,
  actualInvoicedCostUSD:null,newPaidCalls:0,productAccepted:false,automaticNextExperiment:false}));
}
