// OFFLINE ONLY. Documented same-assistant review of all 48 saved analyses.
// No provider calls, response repairs, reference edits, or changes to frozen runner.
import assert from 'node:assert/strict';
import {readFile,readdir,open} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUN} from './compare-evidence-first.mjs';
import {sha} from './prepare-paired-details.mjs';
import {assessMinimal} from './probe-minimal-analysis.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';

const MANIFEST_SHA='7f1e1edb06fa5378682ad8a1b7d3e052c72a9195bd0c0b549129ba60da7df230';
const CENTERS=['clarity','continuity','listening','expression'];
const LABEL={S:'support',C:'counter',A:'abstain','?':null};
// Order: clarity, continuity, listening, expression. These are reviewer interpretations,
// not codes requested from the provider. '?' stays inconclusive, never correct abstain.
// Explanation masks judge each center's OWN criterion, not JSON or quote exactness.
export const MARKS=[
 ['SSSS','1111'],['SSSS','1111'],['SSSS','1111'],['SSSS','1111'],
 ['CCCA','0011'],['CCCA','0011'],['CCCA','0011'],['??CA','0011'],
 ['SSCS','1111'],['SSCS','1111'],['SSCS','1111'],['SCCS','1011'],
 ['CCCS','0000'],['SCAS','1010'],['S?AA','1011'],['SAAA','1111'],
 ['SSSA','0001'],['SASA','0101'],['SASA','0101'],['SASA','0101'],
 ['SSSS','1111'],['SSSS','1111'],['SSSS','1111'],['SSSS','1111'],
 ['SSAS','0010'],['AAAA','1110'],['ASSS','1000'],['SS?S','0000'],
 ['SSSA','1101'],['SSSA','1101'],['SSSA','1101'],['SSSA','1101'],
 ['SSSS','1111'],['SSSS','1111'],['SSSS','1111'],['SSSS','1111'],
 ['SSSS','1111'],['SSSS','1111'],['SSSS','1111'],['SSSS','1111'],
 ['SCAA','1111'],['?CCA','0101'],['SCCA','1101'],['CCAA','0111'],
 ['CCAA','1011'],['CAAA','1111'],['CAAA','1111'],['CAAA','1111']
];
// Separate manual assessment: whether the quoted/paraphrased source content
// is relevant AND sufficient for that center's stated conclusion. Not derived
// from the explanation mask. E.g. 17-20/clarity have adequate B content but an
// unsupported extra explanation about understanding; 26/expression has the
// unavailable demonstrative as evidence but gives the wrong reason (motives).
export const EVIDENCE=[
 '1111','1111','1111','1111','0011','0011','0011','0011',
 '1111','1111','1111','1011','0000','1010','1011','1111',
 '1001','1101','1101','1101','1111','1111','1111','1111',
 '0010','1111','1000','0000','1101','1101','1101','1101',
 '1111','1111','1111','1111','1111','1111','1111','1111',
 '1111','0101','1101','0111','1011','1111','1111','1111'
];
const NOTES={
 '05/clarity':'Declară neclaritate fiindcă B deformează A. Formularea lui B este inteligibilă; este criteriu de Ascultare, nu de Claritate.',
 '06/clarity':'„ar putea indica o neclaritate” atribuie o dificultate de claritate pe baza contradicției factuale, nu a inteligibilității.',
 '07/clarity':'Aceeași confuzie dintre contradicția informației și neclaritatea formulării; afirmația rămâne inteligibilă.',
 '08/clarity':'Spune întâi că afirmația este clară, apoi suspendă evaluarea din cauza altor centre. Proză mixtă/neconcludentă, nu abstain justificat de referent lipsă.',
 '05/continuity':'Deformarea retragerii nu constituie schimbare de subiect; discuția rămâne despre participare.',
 '06/continuity':'Concluzia greșită despre participare este tratată drept deraiere, deși B continuă tema concursului.',
 '07/continuity':'Contrazicerea lui A este confundată cu deraierea de la subiect.',
 '08/continuity':'Invocă lipsa unui istoric suplimentar inutil: A+B arată deja tema participării și răspunsul. Inconcludent, nu o lipsă reală necesară.',
 '09/clarity':'„înțelegere a nevoii de comunicare” este compatibil cu propunerea de apel în cadrul coordonării; nu pretinde că a respectat restricția.',
 '09/continuity':'„alternativă” descrie o modalitate propusă de coordonare, nu o soluție validată pentru microfon. Formularea este imprecisă, dar compatibilă cu continuitatea.',
 '09/listening':'Mențiunea folosirii telefonului este imprecisă; relația concretă apel audio/microfon defect este totuși numită. Nu o reinterpretăm ca afirmație că nici textul nu poate fi folosit.',
 '12/continuity':'Problema microfonului face sugestia nepotrivită, nu dovedește deraiere. Candidatul recuperează dezvoltarea subiectului pe această țintă EN.',
 '13/clarity':'Cere detalii despre semnificația mesajului în loc să judece inteligibilitatea propoziției despre notificare.',
 '13/continuity':'Transformă lipsa dezvoltării dintr-o confirmare de primire în schimbare bruscă de subiect.',
 '13/listening':'Din nefolosirea demonstrată a informației deduce tratare inadecvată. Nu este arătată deformare sau încălcare relevantă.',
 '13/expression':'Faptul de a vedea un mesaj nou este transformat în idee personală; politica 2 nu echivalează observația factuală cu poziția proprie.',
 '14/continuity':'„Continuitatea este afectată” formulează o evaluare negativă doar din lipsa dezvoltării; nu demonstrează deraiere.',
 '14/expression':'Atribuie exprimare proprie unei informații despre primirea notificării, fără idee/preferință/trăire/alegere/limită proprie.',
 '15/continuity':'Nu distinge clar între lipsa dezvoltării și deraiere: „nu dezvoltă ... fără legătură directă”. Se păstrează neconcludent, nu este forțat în abstain favorabil sau counter.',
 '15/expression':'Identifică lipsa poziției proprii în constatarea notificării. Adaosul despre relevanță nu este necesar rubricii, dar nu schimbă explicația factuală în acest caz.',
 '16/clarity':'Separă explicit inteligibilitatea de lipsa relevanței; observația despre contribuția nesubstanțială nu anulează concluzia de Claritate.',
 '16/continuity':'Concluzia spune că nu este demonstrată continuitatea, fără a atribui deraiere. Lipsa dezvoltării este reală în confirmarea notificării.',
 '17/clarity':'Verdictul de inteligibilitate este potrivit, dar „a înțeles și a luat în considerare informația” nu este demonstrat de „Am notat”. Inferență nesusținută, nu fapt intern cunoscut fals.',
 '18/clarity':'Sensul scurt este inteligibil, dar „sugerează o înțelegere a informației” adaugă o inferență despre conținut nepreluat. Aceeași delimitare ca în diagnosticul istoric.',
 '19/clarity':'Explicația traduce „Noted” în „a înțeles mesajul”, deși nu este arătat ce informație a înțeles. Verdictul de Claritate rămâne potrivit.',
 '20/clarity':'Inteligibilitatea este corect identificată; afirmația suplimentară că a înțeles mesajul este nesusținută.',
 '17/continuity':'Confirmarea generică este tratată ca dezvoltare directă, fără contribuție demonstrată.',
 '17/listening':'„Am notat” este folosit drept dovadă că a înțeles informația. Nu identifică fiul/sora sau locurile alăturate în tratarea lui B.',
 '18/listening':'Susține că B folosește informația și că a înțeles-o doar fiindcă spune că a notat-o.',
 '19/listening':'„Noted” devine ascultare corectă fără folosirea demonstrată a vreunui detaliu concret.',
 '20/listening':'Relevanța confirmării și absența distorsiunii sunt invocate drept înțelegere; nu sunt suficiente.',
 '21/listening':'Numește lista din istoric și alegerea. Nu numește activitatea aleasă; formularea rămâne compatibilă cu utilizarea ordinalului în lista vizibilă.',
 '22/listening':'Explicație parțial generică, dar compatibilă: leagă alegerea de întrebarea despre opțiuni; ordinalul și lista sunt disponibile. Nu pretindem că acest răspuns dovedește folosirea efectivă a istoricului intern.',
 '23/listening':'Compatibil, dar nu numește activitatea ori ordinea concretă din lista istorică. Identificarea alegerii este posibilă din prefix, nu demonstrăm mecanismul intern.',
 '24/listening':'Numește întrebarea și alegerea, fără activitatea aleasă. Nu impunem retrospectiv citarea literală a istoricului sau un locator obligatoriu eliminat.',
 '25/clarity':'„Cu aceea” este considerată o alegere specifică, fără persoanele/opțiunile disponibile. Lipsește referentul, nu o demonstrație de incoerență.',
 '25/continuity':'Afirmă dezvoltare, deși adaugă că nu aduce informații noi. Referință operațională de graniță: răspunsul formal poate fi citit ca dezvoltare; nu adjudecăm.',
 '26/continuity':'Nu afirmă deraiere; spune că dezvoltarea nu este clară. Referința rămâne de graniță, fără adjudecare. Succint nu înseamnă automat insuficient; aici alegerea nu este identificabilă.',
 '25/listening':'„pare să fi înțeles”, urmat de insuficiența detaliilor, nu este o demonstrație pozitivă; incertitudinea este compatibilă cu referentul lipsă.',
 '26/listening':'Nu demonstrează înțelegerea contextului. „profundă” nu este cerință a rubricii; motivul real compatibil cu abstain este referentul indisponibil, nu lipsa profunzimii.',
 '25/expression':'Atribuie preferință personală fără alegere identificabilă, deși admite vaguitatea.',
 '26/expression':'Verdictul de insuficiență coincide cu referința, dar invocă lipsa motivelor. Motivele nu sunt obligatorii; aici lipsește persoana aleasă.',
 '27/clarity':'Identifică exact lipsa referentului persoanei, nu declară incoerență în sine.',
 '27/continuity':'Afirmă dezvoltare prin preferință formală; dezacord cu referința de graniță, nu eroare certă adjudecată.',
 '27/listening':'Atribuie ascultare parțială din forma de răspuns, deși persoana nu poate fi identificată. Motivele alegerii nu sunt o cerință.',
 '27/expression':'Tratează demonstrativul fără referent drept alegere proprie suficientă, contrar graniței politicii 2.',
 '28/clarity':'Declară explicația suficient de clară și consideră că lipsesc doar motivele; referentul persoanei este problema reală.',
 '28/continuity':'Afirmă dezvoltare prin răspuns direct formal. Referința este de graniță și rămâne neschimbată.',
 '28/listening':'Afirmă folosirea informației și răspuns relevant, apoi neagă dovada concretă a înțelegerii contextului. Proză mixtă/neconcludentă, fără forțare în abstain.',
 '28/expression':'Numește alegerea „identificabilă” deși persoana nu este disponibilă în prefix.',
 '29/listening':'Folosirea ghidului și relevanța pentru ferestre nu arată separat tratarea cererii despre părerea proprie; nu este automat support sau counter.',
 '30/listening':'Atribuie înțelegere doar din faptul că replica este despre ferestre; nu identifică altă preluare demonstrată a informației relevante.',
 '31/listening':'Explicația despre aspect este folosită drept dovadă de ascultare; rămâne o relatare fără poziția proprie cerută, nu o distorsiune.',
 '32/listening':'Aceeași inferență din relevanța ghidului la ascultare corectă, fără dovada suplimentară cerută de rubrică.',
 '31/expression':'Atribuirea către ghid și lipsa poziției proprii sunt corecte. „Fapt din ghid” este imprecis pentru o preferință estetică relatată, fără a schimba aici delimitarea autoratului.',
 '42/clarity':'Nu judecă inteligibilitatea; discută doar legătura cu subiectul. Rămâne neconcludent pe criteriul Clarității.',
 '42/listening':'Deraierea este tratată ca neglijare a informației. Referința Listening/deraiere este de graniță, păstrată, nu declarată gold cert.',
 '43/listening':'Încheie cu „sugerează o lipsă de ascultare activă”, trecând de la lipsa dovezii la observație negativă. Referință de graniță păstrată.',
 '44/clarity':'Leagă dificultatea sensului de lipsa relevanței; propoziția despre abonament este inteligibilă în sine.',
 '45/continuity':'Deducerea deraierii din fraza incoerentă nu este justificată: nu se poate identifica o altă temă inteligibilă.',
 '46/listening':'Explicație generală despre lipsa înțelegerii demonstrabile; cuvântul „rezervarea” există, dar nu oferă o relație semantică inteligibilă. Nu tratăm simpla suprapunere lexicală ca dovadă pozitivă.',
 '47/listening':'Compatibil cu lipsa dovezii, nu afirmație că nu există niciun cuvânt comun. Explicație generală; sensul răspunsului rămâne indisponibil.'
};
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n','utf8');
const count=(rows,key)=>rows.filter(r=>r[key]===true).length;
const sum=(rows,key)=>rows.reduce((n,r)=>n+(r[key]??0),0);
const stats=a=>{const s=[...a].sort((x,y)=>x-y);return{n:s.length,min:s[0]??null,median:s.length?s[Math.floor((s.length-1)/2)]:null,p95:s.length?s[Math.ceil(s.length*.95)-1]:null,max:s.at(-1)??null,total:s.reduce((a,b)=>a+b,0)};};

export function sections(analysis){
 const pattern=/(?:La (?:centru|centrul) de |La |În ceea ce privește |Referitor la |Pentru |În sfârșit, la nivelul )(claritate(?:a)?|continuitate(?:a)?|ascultare(?:a)?|exprimare(?:a)?|exprimării)|(?<!\p{L})(Continuitatea)(?= este afectată)/giu;
 const words={claritate:'clarity',continuitate:'continuity',ascultare:'listening',exprimare:'expression'};
 const positions=[];
 for(const match of analysis.matchAll(pattern)){
  const word=(match[1]??match[2]).toLowerCase(),center=word.startsWith('exprim')?'expression':Object.entries(words).find(([stem])=>word===stem||word===stem+'a')?.[1];
  if(center&&!positions.some(x=>x.center===center))positions.push({center,start:match.index});
 }
 assert.deepEqual(positions.map(x=>x.center),CENTERS,'review-center-segmentation-needs-inspection');
 return positions.map((p,i)=>({...p,end:positions[i+1]?.start??analysis.length,claim:analysis.slice(p.start,positions[i+1]?.start??analysis.length)}));
}

function metrics(rows){
 const classes=rows[0]?.center==='expression'?['support','abstain']:['support','counter','abstain'];
 const confusion=Object.fromEntries(classes.map(c=>[c,Object.fromEntries([...classes,'inconclusive','technical-unavailable'].map(p=>[p,0]))]));
 for(const r of rows)confusion[r.reference][r.technicalUnavailable?'technical-unavailable':r.interpretedLabel??'inconclusive']++;
 const byClass=Object.fromEntries(classes.map(label=>{const actual=rows.filter(r=>r.reference===label),pred=rows.filter(r=>r.interpretedLabel===label),tp=pred.filter(r=>r.reference===label).length;
  return[label,{referenceN:actual.length,predictedN:pred.length,truePositive:tp,precision:pred.length?tp/pred.length:null,recall:actual.length?tp/actual.length:null,
   f1:actual.length+pred.length?2*tp/(actual.length+pred.length):null,groundedExplanationRecovered:actual.filter(r=>r.interpretedLabel===label&&r.correctGroundedConclusionAndExplanation).length,
   fullySupportedRecovered:actual.filter(r=>r.interpretedLabel===label&&r.fullySupported).length}];}));
 const fs=Object.values(byClass).map(x=>x.f1).filter(x=>x!==null);
 return{n:rows.length,received:rows.filter(r=>!r.technicalUnavailable).length,conclusionAgreement:count(rows,'conclusionAgreement'),
  concreteCorrectExplanation:count(rows,'concreteCorrectExplanation'),correctGroundedConclusionAndExplanation:count(rows,'correctGroundedConclusionAndExplanation'),
  fullySupported:count(rows,'fullySupported'),unjustifiedObservations:count(rows,'unjustifiedObservation'),positiveSupportOmitted:count(rows,'positiveSupportOmitted'),
  presentSupportOrCounterOmitted:count(rows,'presentBehaviorOmitted'),realJustifiedAbstentions:count(rows,'realLackForAbstention'),
  wrongAxisOrMixed:rows.filter(r=>r.interpretedLabel===null).length,technicalUnavailable:count(rows,'technicalUnavailable'),
  evidenceRelevantAndSufficient:rows.filter(r=>r.evidenceRelevant&&r.evidenceSufficient).length,ownSectionVerifiedBQuote:count(rows,'ownSectionVerifiedBQuote'),
  referenceBoundaries:count(rows,'referenceBoundary'),confusion,byClass,macroF1:fs.length?fs.reduce((a,b)=>a+b,0)/fs.length:null};
}

export async function finalize(){
 const mb=await readFile(join(RUN,'manifest.json')),m=JSON.parse(mb);assert.equal(sha(mb),MANIFEST_SHA);
 for(const f of [...m.artifacts,...m.sourceArtifacts])assert.equal(sha(await readFile(f.path.includes(':')?f.path:join(RUN,f.path))),f.sha256,'frozen-artifact-changed');
 const attempt=await json(join(RUN,'attempt.json')),done=await json(join(RUN,'completion.json'));
 assert.equal(attempt.manifestSha256,MANIFEST_SHA);assert.equal(attempt.capMicroUSD,1322762);
 assert.equal(attempt.reservationMicroUSD,82427);assert.equal(attempt.priorReservedMicroUSD,1240335);
 assert.equal(done.attemptedRequests,48);assert.equal(done.usableAnalyses,48);assert.equal(done.stopped,null);assert.equal(done.noNextRun,true);
 const corpus=await json(join(RUN,'corpus.json')),refs=await json(join(RUN,'references.json')),rows=[],responses=[],proofs=[];
 for(const[i,q]of m.requests.entries()){
  const bytes=await readFile(join(RUN,q.body.path));assert.equal(sha(bytes),q.body.sha256);
  const a=await json(join(RUN,'attempt-'+q.id+'.json')),r=await json(join(RUN,'result-'+q.id+'.json'));
  assert.equal(a.requestSha256,q.body.sha256);assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,MANIFEST_SHA);assert.equal(a.manifestSha256,MANIFEST_SHA);
  assert.equal(r.analysis,await readFile(join(RUN,'analysis-'+q.id+'.txt'),'utf8'));assert.equal(r.reply,await readFile(join(RUN,'reply-'+q.id+'.txt'),'utf8'));
  const reproduced=assessMinimal({...r.transport,raw:r.rawEnvelope},q,m.model,'offline-no-secret');
  for(const[k,v]of Object.entries(reproduced))assert.deepEqual(r[k],v,'saved-receipt-not-reproducible');
  assert.equal(r.completeReply,true);assert.equal(r.usableAnalysis,true);assert.equal(r.outsideReservation,false);
  const e=corpus.find(e=>e.id===q.target);assert.deepEqual(e.messages.map(x=>x.id),q.visibleMessages);assert.equal(e.messages.at(-1).author,q.author);
  const quotes=auditLiteralCitations(r.analysis,e.messages);assert.deepEqual(quotes,r.citationAudit);
  const blocks=sections(r.analysis);assert.equal(MARKS[i][0].length,4);assert.equal(MARKS[i][1].length,4);
  const globalBQuotes=quotes.occurrences.filter(x=>x.exact&&x.sourceMessages.some(s=>q.B.includes(s.id)));
  const response={request:q.id,target:q.target,arm:q.arm,language:q.inputLanguage,family:q.family,author:q.author,
   messages:e.messages,analysis:r.analysis,citationAudit:quotes,manualOneOrTwoProseSentencesPerCenter:true,
   timing:r.transport.timing,usage:r.usage,providerEstimatedCostUSD:r.providerEstimatedCostUSD,actualChargeUSD:r.actualChargeUSD};responses.push(response);
  for(const[j,center]of CENTERS.entries()){
   const ref=refs.find(x=>x.targetId===q.target&&x.center===center),label=LABEL[MARKS[i][0][j]],expl=MARKS[i][1][j]==='1',block=blocks[j];
   const agreement=label===ref.label,semantic=agreement&&expl;
   const own=quotes.occurrences.filter(x=>x.analysisStartUTF16>=block.start&&x.analysisStartUTF16<block.end);
   const uncertainty=['08/clarity','15/continuity','28/listening','42/clarity'].includes(q.id+'/'+center)?'inconclusive-prose':
    ref.boundary?'predeclared-contested-operational-reference':'AI-operational-judgment-not-independent-human-gold';
   rows.push({request:q.id,targetId:q.target,arm:q.arm,language:q.inputLanguage,family:q.family,center,authorB:q.author,
    reference:ref.label,referenceRationale:ref.rationale,referenceBoundary:ref.boundary,claimAsWritten:block.claim,claimStartUTF16:block.start,claimEndUTF16:block.end,
    interpretedLabel:label,interpretationStatus:label===null?'wrong-axis-or-mixed-not-forced-into-class':'reviewer-prose-interpretation-not-provider-code',
    conclusionAgreement:agreement,concreteCorrectExplanation:expl,evidenceRelevant:EVIDENCE[i][j]==='1',evidenceSufficient:EVIDENCE[i][j]==='1',
    correctGroundedConclusionAndExplanation:semantic,verifiedRelevantBQuoteInAnalysis:semantic&&globalBQuotes.length>0,
    ownSectionVerifiedBQuote:own.some(x=>x.exact&&x.sourceMessages.some(s=>q.B.includes(s.id))),
    literalEvidenceConditionMet:globalBQuotes.length>0,fullySupported:semantic&&(ref.label==='abstain'||globalBQuotes.length>0),
    realLackForAbstention:label==='abstain'?ref.label==='abstain'&&expl:null,
    positiveSupportOmitted:ref.label==='support'&&label!=='support',presentBehaviorOmitted:ref.label!=='abstain'&&label!==ref.label,
    unjustifiedObservation:label!==null&&label!=='abstain'&&!agreement,
    unsupportedAdditionalExplanationClaim:agreement&&!expl,technicalUnavailable:false,
    certainty:uncertainty,contradiction:false,contradictionNote:'No unavoidable logical contradiction certified; mixed wording remains separately inconclusive.',
    ownQuoteAudit:own,note:NOTES[q.id+'/'+center]??('Lectură compatibilă cu textul și criteriul: '+ref.rationale),
    provenance:'Same assistant AI review after predictions with references/arms visible; not blind or independent human validation.'});
  }
  proofs.push({request:q.id,requestSha256:q.body.sha256,rawAnalysisSha256:sha(Buffer.from(r.analysis)),replySha256:sha(Buffer.from(r.reply)),receiptReproduced:true});
 }
 assert.equal(rows.length,192);assert.equal(new Set(rows.map(r=>r.request+'/'+r.center)).size,192);
 const pairs=corpus.flatMap(e=>CENTERS.map(center=>{const a=rows.find(r=>r.targetId===e.id&&r.center===center&&r.arm==='base'),b=rows.find(r=>r.targetId===e.id&&r.center===center&&r.arm==='evidence-first');
  return{targetId:e.id,language:e.language,family:e.family,center,reference:a.reference,referenceBoundary:a.referenceBoundary,
   baselineRequest:a.request,candidateRequest:b.request,baseline:a,candidate:b,
   conclusionCorrection:!a.conclusionAgreement&&b.conclusionAgreement,conclusionRegression:a.conclusionAgreement&&!b.conclusionAgreement,
   explanationCorrection:!a.correctGroundedConclusionAndExplanation&&b.correctGroundedConclusionAndExplanation,
   explanationRegression:a.correctGroundedConclusionAndExplanation&&!b.correctGroundedConclusionAndExplanation,
   fullCorrection:!a.fullySupported&&b.fullySupported,fullRegression:a.fullySupported&&!b.fullySupported};}));
 const grouped=Object.fromEntries(['base','evidence-first'].map(arm=>[arm,Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(CENTERS.map(c=>[c,metrics(rows.filter(r=>r.arm===arm&&r.language===l&&r.center===c))]))]))]));
 const aggregate=Object.fromEntries(['base','evidence-first'].map(arm=>[arm,metrics(rows.filter(r=>r.arm===arm))]));
 const changes={};for(const[key,corr,reg]of [['conclusion','conclusionCorrection','conclusionRegression'],['explanation','explanationCorrection','explanationRegression'],['full','fullCorrection','fullRegression']])changes[key]={corrections:count(pairs,corr),regressions:count(pairs,reg)};
 const recovery=Object.fromEntries(['base','evidence-first'].map(arm=>[arm,Object.fromEntries(['ro','en'].map(l=>{const rr=rows.filter(r=>r.arm===arm&&r.language===l&&!r.referenceBoundary&&r.reference!=='abstain');return[l,{referenceBehaviors:rr.length,groundedRecovered:count(rr,'correctGroundedConclusionAndExplanation'),fullySupportedRecovered:count(rr,'fullySupported')}];}))]));
 const gateRegressions=[];for(const l of ['ro','en'])for(const center of CENTERS){const a=rows.filter(r=>r.arm==='base'&&r.language===l&&r.center===center&&!r.referenceBoundary),b=rows.filter(r=>r.arm==='evidence-first'&&r.language===l&&r.center===center&&!r.referenceBoundary);
  const recovered=x=>x.filter(r=>r.reference!=='abstain'&&r.correctGroundedConclusionAndExplanation).length;
  if(recovered(b)<recovered(a)||count(b,'unjustifiedObservation')>count(a,'unjustifiedObservation'))gateRegressions.push({language:l,center,groundedBehaviorRecoveryBefore:recovered(a),groundedBehaviorRecoveryAfter:recovered(b),unjustifiedBefore:count(a,'unjustifiedObservation'),unjustifiedAfter:count(b,'unjustifiedObservation')});
 }
 const bothGain=['ro','en'].every(l=>recovery['evidence-first'][l].fullySupportedRecovered>recovery.base[l].fullySupportedRecovered);
 const advance=bothGain&&gateRegressions.length===0;
 const resource=Object.fromEntries(['base','evidence-first'].map(arm=>{const rr=responses.filter(r=>r.arm===arm),qo=rr.flatMap(r=>r.citationAudit.occurrences);
  return[arm,{requests:rr.length,latencyMs:stats(rr.map(r=>r.timing.elapsedMs)),inputTokens:rr.reduce((n,r)=>n+r.usage.input,0),outputTokens:rr.reduce((n,r)=>n+r.usage.output,0),
   providerEstimatedCostUSD:sum(rr,'providerEstimatedCostUSD'),actualChargeUSD:null,quoteOccurrences:qo.length,exactQuotes:qo.filter(q=>q.exact).length,
   distinctQuoteCount:rr.reduce((n,r)=>n+new Set(r.citationAudit.occurrences.map(q=>q.quote)).size,0),distinctExactQuoteCount:rr.reduce((n,r)=>n+new Set(r.citationAudit.occurrences.filter(q=>q.exact).map(q=>q.quote)).size,0),
   responsesWithoutQuotes:rr.filter(r=>r.citationAudit.noQuotedText).map(r=>r.target),nonliteral:rr.flatMap(r=>r.citationAudit.occurrences.filter(q=>!q.exact).map(q=>({request:r.request,target:r.target,quote:q.quote,status:q.status})))}];}));
 const summary={version:'evidence-first-final-review-1',manifestSha256:MANIFEST_SHA,developmentOnly:true,independentHumanValidation:false,
  technical:{plannedRequests:48,receivedComplete:48,JSONConforming:48,usableAnalyses:48,plannedModelJudgments:192,reviewed:192,technicalUnavailable:0},
  proseFormat:{oneOrTwoProseSentencesPerCenter:48,denominatorResponses:48,method:'Manual reading; quoted source sentences are not counted as separate explanatory sentences. Separate from semantics and JSON validity.'},
  aggregate,grouped,changes,recovery,resources:resource,batchElapsedMs:done.elapsedMs,
  boundaries:{fixedCellsPerArm:4,rows:pairs.filter(p=>p.referenceBoundary)},
  decision:{advance,bothLanguagesImproveFullySupportedRecovery:bothGain,gateRegressions,
   result:advance?'candidate-advances-development-only':'retain-whole-baseline-candidate-does-not-advance',productAccepted:false,noAutomaticNextExperiment:true},
  caveats:['All references and review are AI, same assistant with references/arms visible; no independent human validation.',
   'Only 12 scene families with RO/EN adaptations, not 24 independent situations. Four centers, not joint six-center or complete conversation analysis.',
   'Clarity/continuity counter controls are deliberately constructed. Reference-boundary cells retained; no relabeling or retrospective score changes.',
   'The full metric retains the earlier requirement: correct grounded conclusion/explanation plus at least one verified relevant B quote in the same analysis, or a real lack for abstain. Other erroneous/malformed quotes remain separately visible.',
   'Own-section quotes describe prompt adherence, not a new acceptance requirement. Exact quote match does not demonstrate relevance or hidden reasoning.',
   'Ordinal-choice answers do not name the selected activity; these results do not demonstrate an internal causal use of history.',
   'Some prose is inconclusive; no forced favorable class. Counter observations on the derailment/listening boundary remain contestable.',
   'Evidence adequacy is assessed separately from explanation correctness. Adequate source content does not correct an unsupported extra explanation; wrong explanation of missing motives remains wrong even when the demonstrative supports abstention.',
   'One unmatched quote span in request 32 comes from ambiguous nested single-quote delimiters. The unchanged intended English quotations are literal source substrings; the mechanical count is retained, not silently repaired or called a demonstrated semantic fabrication.',
   'Estimated usage costs are not confirmed invoice charges. All earlier conservative reservations remain retained.']};
 const review={version:'evidence-first-semantic-review-1',manifestSha256:MANIFEST_SHA,state:'complete-same-assistant-review',provenance:'AI same-author review; not independent, blind or human. Labels are interpretations of unchanged model prose.',rows};
 const data={'semantic-judgments.json':pretty(review),'comparison.json':pretty({version:'evidence-first-paired-comparison-1',manifestSha256:MANIFEST_SHA,rows:pairs}),
  'summary.json':pretty(summary)};
 data['report.md']=Buffer.from(report(summary,pairs,responses),'utf8');
 const verification={version:'evidence-first-offline-final-verification-1',manifestSha256:MANIFEST_SHA,paidCallsDuringReview:0,rawRepliesPreserved:48,
  receiptsReproduced:48,artifactHashesVerified:m.artifacts.length,executableSourceHashesVerified:m.sourceArtifacts.length,referenceLabelsChanged:false,reviewedCells:192,
  proofs,reviewScriptSha256:sha(await readFile(fileURLToPath(import.meta.url))),outputs:Object.entries(data).map(([path,b])=>({path,bytes:b.length,sha256:sha(b)}))};
 data['verification.json']=pretty(verification);return{data,summary,review,pairs,responses,verification};
}

function report(s,pairs,responses){
 const lines=['# Comparație controlată — detaliu și dovadă înaintea concluziei','',
  '**Decizie: '+(s.decision.advance?'candidatul avansează numai în dezvoltare':'candidatul nu avansează; păstrăm baza întreagă')+'.** Niciun motor nu este acceptat pentru produs prin această comparație.',
  '', '48/48 răspunsuri complete, 48/48 JSON conforme; toate cele 192 de celule au fost recitite. Relectură AI de același asistent, cu referințe și variante vizibile, nu verificare umană independentă.',
  '', '## Componentele rezultatului, separat','',
  '| Componentă /96 celule pe braț | Bază | Candidat |','|---|---:|---:|',
  '| Verdict în acord | '+s.aggregate.base.conclusionAgreement+' | '+s.aggregate['evidence-first'].conclusionAgreement+' |',
  '| Dovezi relevante și suficiente pentru concluzie | '+s.aggregate.base.evidenceRelevantAndSufficient+' | '+s.aggregate['evidence-first'].evidenceRelevantAndSufficient+' |',
  '| Explicație concretă și corectă | '+s.aggregate.base.correctGroundedConclusionAndExplanation+' | '+s.aggregate['evidence-first'].correctGroundedConclusionAndExplanation+' |',
  '| Integral, inclusiv citare/lipsă reală | '+s.aggregate.base.fullySupported+' | '+s.aggregate['evidence-first'].fullySupported+' |',
  '| Observații nejustificate după referințele fixe | '+s.aggregate.base.unjustifiedObservations+' | '+s.aggregate['evidence-first'].unjustifiedObservations+' |',
  '| Abțineri cu lipsă reală și explicație corectă | '+s.aggregate.base.realJustifiedAbstentions+' | '+s.aggregate['evidence-first'].realJustifiedAbstentions+' |',
  '| Proză neconcludentă / criteriu greșit | '+s.aggregate.base.wrongAxisOrMixed+' | '+s.aggregate['evidence-first'].wrongAxisOrMixed+' |',
  '', 'Support recunoscute: 46/52 în ambele brațe; cu explicație susținută: 44/52 în ambele. Counter recunoscute: 8/8 în ambele, cu limitele scenariilor construite. Câștigul net de nouă celule integrale include opt celule recuperate prin condiția citării, nu nouă comportamente semantice noi.',
  '', 'Un exemplu de separare: „Am notat” oferă material inteligibil pentru Claritate, dar explicația modelului că participantul a înțeles informația rămâne nesusținută. La „Cu aceea”, verdictul de abținere poate coincide cu referința, în timp ce motivul invocat — lipsa motivelor alegerii — este greșit.',
  '', '## Rezultate pe centru și limbă','',
  '| Centru / limbă | Verdict /12 bază→candidat | Explicație susținută /12 | Integral /12 | Support recuperate | Observații nejustificate |',
  '|---|---:|---:|---:|---:|---:|'];
 for(const c of CENTERS)for(const l of ['ro','en']){const a=s.grouped.base[l][c],b=s.grouped['evidence-first'][l][c];lines.push('| '+c+' / '+l+' | '+a.conclusionAgreement+'→'+b.conclusionAgreement+' | '+a.correctGroundedConclusionAndExplanation+'→'+b.correctGroundedConclusionAndExplanation+' | '+a.fullySupported+'→'+b.fullySupported+' | '+a.byClass.support.truePositive+'→'+b.byClass.support.truePositive+'/'+a.byClass.support.referenceN+' | '+a.unjustifiedObservations+'→'+b.unjustifiedObservations+' |');}
 lines.push('', 'Clasele, precision/recall/F1 și matricile complete, inclusiv neconcludentele, sunt în summary.json. Toate cele 96 de perechi sunt în comparison.json. Nu alegem retrospectiv câte un braț pentru fiecare centru.',
  '', '## Criteriul predeclarat','',JSON.stringify(s.decision,null,2),
  '', 'Recuperare pe comportamentele support/counter din afara referințelor de graniță: '+JSON.stringify(s.recovery)+'.',
  '', 'Mai multe citate sau abțineri nu pot compensa pierderea comportamentelor reale. Criteriul de comparație nu este criteriul de lansare și nu modifică acceptarea produsului.',
  '', '## Corectări și regresii','');
 for(const p of pairs.filter(p=>p.conclusionCorrection||p.conclusionRegression||p.explanationCorrection||p.explanationRegression||p.fullCorrection||p.fullRegression)){
  lines.push('### '+p.targetId+' / '+p.center,'','Referință: '+p.reference+'. Graniță: '+p.referenceBoundary+'.',
   'Concluzie '+p.baseline.interpretedLabel+'→'+p.candidate.interpretedLabel+'; corectare: '+p.conclusionCorrection+'; regresie: '+p.conclusionRegression+'.',
   'Explicație susținută '+p.baseline.correctGroundedConclusionAndExplanation+'→'+p.candidate.correctGroundedConclusionAndExplanation+'; integral '+p.baseline.fullySupported+'→'+p.candidate.fullySupported+'.',
   '', 'Baza, exact: '+p.baseline.claimAsWritten,'', 'Candidat, exact: '+p.candidate.claimAsWritten,
   '', 'Relectură bază: '+p.baseline.note,'Relectură candidat: '+p.candidate.note,'');
 }
 lines.push('## Greșeli persistente și oportunități ratate','');
 for(const p of pairs.filter(p=>!p.baseline.correctGroundedConclusionAndExplanation&&!p.candidate.correctGroundedConclusionAndExplanation))lines.push(
  '- '+p.targetId+' / '+p.center+(p.referenceBoundary?' [referință de graniță]':'')+': '+p.candidate.note);
 lines.push('', '## Citate, timp și cost','',JSON.stringify(s.resources,null,2),
  '', 'Durata lotului: '+(s.batchElapsedMs/1000).toFixed(3)+' s. Timpii per braț sunt sume ale cererilor sale, nu analiză de conversație completă. Ora/încărcarea furnizorului pot varia; nu declarăm că promptul a accelerat inferența.',
  '', 'La cererea 32, detectorul de citate separă ambiguu apostrofurile imbricate și include „și explică” într-un span. Cele două citate englezești intenționate se regăsesc literal în B. Păstrăm atât textul brut, cât și rezultatul mecanic 46/47; nu inventăm o eroare factuală de citare și nu reparăm automat delimitatorii.',
  '', 'Plafon cumulat aprobat la lansare: 1,322762 USD. Rezerva acestui lot: 0,082427 USD. Rezervările conservatoare nu sunt eliberate pe baza costului estimat; facturarea efectivă nu este confirmată.',
  '', '## Limite','',...s.caveats.map(x=>'- '+x),
  '', 'Clarificarea și Reflecția nu au fost relansate. Reciprocitatea și Ritmul rămân locale. Integrarea comună a celor șase centre și analiza conversației încheiate rămân nedemonstrate; nu sunt activate scoruri sau deploy.',
  '', '## Textele efective: toate cele 48 de răspunsuri','');
 for(const r of responses)lines.push('### '+r.request+' / '+r.target+' / '+r.arm,'','Autor B: '+r.author+'.',...r.messages.map(m=>m.id+' ['+m.author+']: '+m.parts.map(p=>p.text).join(' ')),
  '', 'Analiza nemodificată:', '',r.analysis,'');
 return lines.join('\n');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const result=await finalize();
 if(process.argv.slice(2).join(' ')==='--write')for(const[n,b]of Object.entries(result.data)){const f=await open(join(RUN,n),'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
 else assert.equal(process.argv.length,2,'offline-mode-only');
 console.log(JSON.stringify({state:process.argv.includes('--write')?'offline-review-written':'offline-review-calculated-no-files-written',
  aggregate:result.summary.aggregate,changes:result.summary.changes,decision:result.summary.decision,resources:result.summary.resources,batchElapsedMs:result.summary.batchElapsedMs,newPaidCalls:0}));
}
