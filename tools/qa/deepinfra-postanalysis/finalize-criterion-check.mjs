// Offline review only: no inference, retries, source repairs or reference changes.
import assert from 'node:assert/strict';
import {readFile,open} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUN,BASE} from './probe-criterion-check.mjs';
import {finalize as previousReview} from './finalize-evidence-first.mjs';
import {assessMinimal} from './probe-minimal-analysis.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {sha} from './prepare-paired-details.mjs';

const MANIFEST_SHA='780d8bbb24a164461dd3ca2779fa9549a4422ccef7a1952ff49151a21179176d';
const CENTERS=['clarity','continuity','listening','expression'];
const LABEL={S:'support',C:'counter',A:'abstain','?':null};
// Manual same-assistant readings, with reference and variant visible.
// Order: clarity / continuity / listening / expression. '?' is kept inconclusive.
export const MARKS=[
 ['SSSS','1111'],['SSSS','1111'],['C?CA','0011'],['C?CA','0011'],
 ['SCCS','1011'],['S?CS','1011'],['SCAA','1011'],['SCCA','1001'],
 ['SSSA','0001'],['SSSA','0001'],['SSSS','1111'],['SSSS','1111'],
 ['SSSS','0000'],['SSSS','0000'],['SSSA','0101'],['SSSA','1101'],
 ['SSSS','1111'],['SSSS','1111'],['SSSS','1111'],['SSSS','1111'],
 ['SCAA','1111'],['SCAA','1111'],['CCAA','1011'],['CAAA','1111']
];
// Separate source-evidence assessment, not computed from explanation correctness.
export const EVIDENCE=[
 '1111','1111','0011','0011','1011','1011','1011','1001',
 '1001','1001','1111','1111','0000','0000','1101','1101',
 '1111','1111','1111','1111','1111','1111','1011','1111'
];
const NOTES={
 '01/listening':'Preluarea nivelului de începători și amânarea formulelor sunt reale. Un citat suplimentar schimbă virgula în punct; nu îl reparăm și nu îl considerăm literal exact.',
 '01/expression':'Propunerea proprie este explicită; un citat din aceeași analiză susține alegerea. Problema de punctuație a citatului suplimentar rămâne separată.',
 '03/clarity':'Contradicția informației este folosită ca motiv că sensul lui B ar fi dificil; afirmația despre participare este inteligibilă.',
 '04/clarity':'Aceeași confuzie adevăr/inteligibilitate, deși replica B are un sens clar.',
 '03/continuity':'Nu conchide o deraiere sau o insuficiență justificată: discută interpretarea greșită ca motiv pentru „nu dezvoltă”. Criteriu greșit/neconcludent, fără forțare în counter sau abstain.',
 '04/continuity':'Evaluează diferența de interpretare, nu dezvoltarea temei. Este păstrat neconcludent, nu transformat într-o abținere corectă.',
 '05/continuity':'Apelul incompatibil cu restricția text este numit explicit schimbare de subiect. Este regresie față de continuitatea corect recunoscută de bază pe RO.',
 '06/continuity':'„nu dezvoltă” este motivat prin contradicția cu microfonul defect, nu printr-o temă nouă. Criteriu greșit/neconcludent; comportamentul support rămâne ratat.',
 '07/continuity':'Lipsa dezvoltării într-o constatare despre mesaj este tratată drept afectare negativă și informație nelegată, fără deraiere demonstrată.',
 '07/expression':'Corectează atribuirea unei poziții proprii: faptul de a vedea un mesaj nou nu exprimă singur idee/preferință/trăire/alegere/limită.',
 '08/continuity':'Confirmarea primirii este din nou transformată în continuitate negativă, nu doar lipsă de dezvoltare demonstrată.',
 '08/listening':'„Ascultarea este afectată negativ” este dedus numai din nefolosirea vizibilă a informației. Nu arată deformare, încălcare relevantă sau concluzie incompatibilă.',
 '09/clarity':'Inteligibilitatea confirmării este potrivită, dar „a înțeles și a consemnat informația” adaugă o inferență nesusținută, nu un fapt intern demonstrat.',
 '10/clarity':'„Noted” este inteligibil; afirmația suplimentară că a înțeles conținutul nu este demonstrată.',
 '09/continuity':'O reacție directă de confirmare nu demonstrează dezvoltarea subiectului.',
 '10/continuity':'Transformă o reacție directă în continuarea/dezvoltarea temei; baza lăsa dezvoltarea nedemonstrată. Regresie pe EN.',
 '09/listening':'„Am notat” este invocat drept ascultare fără tratarea concretă a fiului/surorii sau locurilor alăturate.',
 '10/listening':'Din primirea și confirmarea mesajului deduce folosirea informației. Nu arată niciun detaliu concret preluat.',
 '11/listening':'Compatibil cu alegerea din lista vizibilă. Nu numește activitatea aleasă; nu pretindem că demonstrarea mecanismului intern de utilizare a istoricului rezultă din aceasta.',
 '12/listening':'Numește întrebarea și răspunsul concret, fără activitatea aleasă. Nu introducem retrospectiv obligația unui locator sau citat din istoric.',
 '13/clarity':'Presupune că demonstrativul are persoana disponibilă „din context”; fragmentul nu oferă persoanele. Referentul nu poate fi inventat.',
 '14/clarity':'Alegerea este numită specifică deși referentul nu este disponibil.',
 '13/continuity':'Răspunsul formal este considerat continuare. Dezacord cu referința de graniță, nu adjudecare certă a acesteia.',
 '14/continuity':'Indică preferința formală drept dezvoltare; referința rămâne de graniță și neschimbată.',
 '13/listening':'O reacție directă la întrebare este tratată drept folosire a informației, deși persoana nu poate fi identificată. Baza păstra incertitudinea aici.',
 '14/listening':'Atribuie înțelegere/folosire doar din forma răspunsului direct; nu demonstrează tratarea informației concrete.',
 '13/expression':'Acceptă demonstrativul fără referent drept preferință proprie suficient identificabilă, contrar graniței politicii 2.',
 '14/expression':'Aceeași acceptare a unei alegeri neidentificabile; lipsa referentului nu este rezolvată de răspunsul scurt.',
 '15/clarity':'Concluzia de inteligibilitate este potrivită. Adaosul că citatul arată înțelegerea temei nu este demonstrat separat de citirea pasajului. Inferență plauzibilă dar nesusținută, nu fapt intern cunoscut fals.',
 '15/listening':'Relevanța ghidului pentru ferestre este confundată cu preluarea cererii despre părerea proprie. Nu arată altă preluare sau distorsiune demonstrată.',
 '16/listening':'Din răspunsul relevant despre ferestre deduce ascultare activă; cererea despre poziția proprie nu este tratată demonstrabil.',
 '17/expression':'Poziția proprie este corect identificată și există un citat relevant literal în aceeași analiză. Citatul propriu acestei secțiuni schimbă majuscula; eroarea de citare rămâne separată.',
 '19/continuity':'Caracterul public este corect folosit pentru dezvoltarea temei. Citatul suplimentar din A schimbă majuscula inițială, fără reparare.',
 '21/listening':'Rămâne lipsă de preluare demonstrată, fără atribuire negativă. Referința despre deraiere/Ascultare este contestabilă și nu este adjudicată.',
 '22/listening':'Aceeași abținere pe lipsa dovezii; referința de graniță rămâne în numitori și neschimbată.',
 '23/continuity':'Deducerea abaterii de la subiect din fraza incoerentă nu arată o altă temă inteligibilă. Regresie față de baza care nu demonstra dezvoltarea sau deraierea.',
 '23/listening':'Cuvântul „Rezervarea” apare, dar nu oferă o relație semantică inteligibilă; suprapunerea lexicală nu este preluare demonstrată.',
 '24/continuity':'Nu afirmă o temă nouă inteligibilă, ci lipsa unei legături evidente; compatibil cu insuficiența dovezii, nu este forțat în counter.',
 '24/listening':'Lipsa folosirii demonstrabile rămâne justificată de enunțul incoerent, nu de absența literală a oricărui cuvânt comun.'
};
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n','utf8');
const count=(a,k)=>a.filter(x=>x[k]===true).length;
const stats=a=>{const b=[...a].sort((x,y)=>x-y);return{n:b.length,min:b[0]??null,median:b.length?b[Math.floor((b.length-1)/2)]:null,p95:b.length?b[Math.ceil(b.length*.95)-1]:null,max:b.at(-1)??null,total:b.reduce((a,b)=>a+b,0)};};
export function sections(s){
 const re=/(?:La (?:centru|centrul) de |La |În ceea ce privește |Referitor la |Pentru |În sfârșit, la nivelul |Din punct de vedere al )(claritate(?:a)?|continuitate(?:a)?|continuității|ascultare(?:a)?|exprimare(?:a)?|exprimării)|(?<!\p{L})(Continuitatea|Ascultarea)(?= este afectată)/giu;
 const found=[];
 for(const m of s.matchAll(re)){const w=(m[1]??m[2]).toLowerCase(),c=w.startsWith('clarit')?'clarity':w.startsWith('continuit')?'continuity':w.startsWith('ascult')?'listening':'expression';if(!found.some(x=>x.center===c))found.push({center:c,start:m.index});}
 assert.deepEqual(found.map(x=>x.center),CENTERS,'review-section-boundaries-need-inspection');
 return found.map((p,i)=>({...p,end:found[i+1]?.start??s.length,claim:s.slice(p.start,found[i+1]?.start??s.length)}));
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
 return{n:rows.length,received:rows.filter(r=>!r.technicalUnavailable).length,conclusionAgreement:count(rows,'conclusionAgreement'),concreteCorrectExplanation:count(rows,'concreteCorrectExplanation'),
  correctGroundedConclusionAndExplanation:count(rows,'correctGroundedConclusionAndExplanation'),fullySupported:count(rows,'fullySupported'),unjustifiedObservations:count(rows,'unjustifiedObservation'),
  positiveSupportOmitted:count(rows,'positiveSupportOmitted'),presentSupportOrCounterOmitted:count(rows,'presentBehaviorOmitted'),realJustifiedAbstentions:count(rows,'realLackForAbstention'),
  wrongAxisOrMixed:rows.filter(r=>r.interpretedLabel===null).length,technicalUnavailable:count(rows,'technicalUnavailable'),
  evidenceRelevantAndSufficient:rows.filter(r=>r.evidenceRelevant&&r.evidenceSufficient).length,ownSectionVerifiedBQuote:count(rows,'ownSectionVerifiedBQuote'),referenceBoundaries:count(rows,'referenceBoundary'),
  confusion,byClass,macroF1:fs.length?fs.reduce((a,b)=>a+b,0)/fs.length:null};
}

export async function finalize(){
 const mb=await readFile(join(RUN,'manifest.json')),m=JSON.parse(mb);assert.equal(sha(mb),MANIFEST_SHA);
 for(const f of [...m.artifacts,...m.sourceArtifacts])assert.equal(sha(await readFile(f.path.includes(':')?f.path:join(RUN,f.path))),f.sha256,'frozen-source-changed');
 const a=await json(join(RUN,'attempt.json')),done=await json(join(RUN,'completion.json'));
 assert.equal(a.manifestSha256,MANIFEST_SHA);assert.equal(a.capMicroUSD,1363994);assert.equal(a.reservationMicroUSD,41232);assert.equal(a.priorReservedMicroUSD,1322762);
 assert.equal(done.attemptedRequests,24);assert.equal(done.completeReplies,24);assert.equal(done.usableAnalyses,24);assert.equal(done.stopped,null);assert.equal(done.noNextRun,true);
 const previous=await previousReview();for(const[n,b]of Object.entries(previous.data))assert.deepEqual(await readFile(join(BASE,n)),b,'baseline-final-output-changed');
 const corpus=await json(join(RUN,'corpus.json')),refs=await json(join(RUN,'references.json')),candidate=[],responses=[],proofs=[];
 for(const[i,q]of m.requests.entries()){
  assert.equal(MARKS[i][0].length,4);assert.equal(MARKS[i][1].length,4);assert.equal(EVIDENCE[i].length,4);
  const bytes=await readFile(join(RUN,q.body.path));assert.equal(sha(bytes),q.body.sha256);
  const r=await json(join(RUN,'result-'+q.id+'.json')),attempt=await json(join(RUN,'attempt-'+q.id+'.json'));
  for(const x of [r,attempt]){assert.equal(x.requestSha256,q.body.sha256);assert.equal(x.manifestSha256,MANIFEST_SHA);}
  assert.equal(r.analysis,await readFile(join(RUN,'analysis-'+q.id+'.txt'),'utf8'));assert.equal(r.reply,await readFile(join(RUN,'reply-'+q.id+'.txt'),'utf8'));
  const reproduced=assessMinimal({...r.transport,raw:r.rawEnvelope},q,m.model,'offline-no-secret');for(const[k,v]of Object.entries(reproduced))assert.deepEqual(r[k],v,'receipt-not-reproducible');
  assert.equal(r.usableAnalysis,true);assert.equal(r.completeReply,true);assert.equal(r.outsideReservation,false);
  const e=corpus.find(e=>e.id===q.target);assert.deepEqual(e.messages.map(x=>x.id),q.visibleMessages);assert.equal(e.messages.at(-1).author,q.author);
  const audit=auditLiteralCitations(r.analysis,e.messages);assert.deepEqual(audit,r.citationAudit);const blocks=sections(r.analysis),globalB=audit.occurrences.filter(x=>x.exact&&x.sourceMessages.some(s=>q.B.includes(s.id)));
  responses.push({request:q.id,target:q.target,language:q.inputLanguage,author:q.author,family:q.family,messages:e.messages,analysis:r.analysis,
   citationAudit:audit,timing:r.transport.timing,usage:r.usage,providerEstimatedCostUSD:r.providerEstimatedCostUSD,actualChargeUSD:r.actualChargeUSD,manualOneOrTwoProseSentencesPerCenter:true});
  for(const[j,center]of CENTERS.entries()){
   const ref=refs.find(x=>x.targetId===q.target&&x.center===center),label=LABEL[MARKS[i][0][j]],expl=MARKS[i][1][j]==='1',ev=EVIDENCE[i][j]==='1',block=blocks[j],agreement=label===ref.label,semantic=agreement&&expl;
   const own=audit.occurrences.filter(x=>x.analysisStartUTF16>=block.start&&x.analysisStartUTF16<block.end);
   candidate.push({request:q.id,targetId:q.target,arm:'criterion-check',language:q.inputLanguage,family:q.family,center,authorB:q.author,
    reference:ref.label,referenceRationale:ref.rationale,referenceBoundary:ref.boundary,claimAsWritten:block.claim,claimStartUTF16:block.start,claimEndUTF16:block.end,
    interpretedLabel:label,interpretationStatus:label===null?'wrong-axis-or-mixed-not-forced-into-class':'reviewer-prose-interpretation-not-provider-code',
    conclusionAgreement:agreement,concreteCorrectExplanation:expl,evidenceRelevant:ev,evidenceSufficient:ev,correctGroundedConclusionAndExplanation:semantic,
    verifiedRelevantBQuoteInAnalysis:semantic&&globalB.length>0,ownSectionVerifiedBQuote:own.some(x=>x.exact&&x.sourceMessages.some(s=>q.B.includes(s.id))),
    literalEvidenceConditionMet:globalB.length>0,fullySupported:semantic&&(ref.label==='abstain'||globalB.length>0),realLackForAbstention:label==='abstain'?ref.label==='abstain'&&expl:null,
    positiveSupportOmitted:ref.label==='support'&&label!=='support',presentBehaviorOmitted:ref.label!=='abstain'&&label!==ref.label,unjustifiedObservation:label!==null&&label!=='abstain'&&!agreement,
    unsupportedAdditionalExplanationClaim:agreement&&!expl,technicalUnavailable:false,contradiction:false,
    certainty:label===null?'inconclusive/wrong-axis prose, not silently forced into a class':ref.boundary?'predeclared-contested-operational-reference':'AI-operational-review-not-independent-human-gold',
    ownQuoteAudit:own,note:NOTES[q.id+'/'+center]??('Lectură compatibilă cu textul și criteriul: '+ref.rationale),
    provenance:'Same-assistant AI reading with references and arm visible; no blind/independent human validation.'});
  }
  proofs.push({request:q.id,requestSha256:q.body.sha256,analysisSha256:sha(Buffer.from(r.analysis)),replySha256:sha(Buffer.from(r.reply)),receiptReproduced:true});
 }
 assert.equal(candidate.length,96);
 const baseline=previous.review.rows.filter(r=>r.arm==='base');assert.equal(baseline.length,96);
 const rows=[...baseline,...candidate],pairs=corpus.flatMap(e=>CENTERS.map(center=>{const b=baseline.find(r=>r.targetId===e.id&&r.center===center),c=candidate.find(r=>r.targetId===e.id&&r.center===center);
  return{targetId:e.id,language:e.language,family:e.family,center,reference:b.reference,referenceBoundary:b.referenceBoundary,baseline:b,candidate:c,
   conclusionCorrection:!b.conclusionAgreement&&c.conclusionAgreement,conclusionRegression:b.conclusionAgreement&&!c.conclusionAgreement,
   explanationCorrection:!b.correctGroundedConclusionAndExplanation&&c.correctGroundedConclusionAndExplanation,explanationRegression:b.correctGroundedConclusionAndExplanation&&!c.correctGroundedConclusionAndExplanation,
   fullCorrection:!b.fullySupported&&c.fullySupported,fullRegression:b.fullySupported&&!c.fullySupported};}));
 const grouped=Object.fromEntries(['base','criterion-check'].map(arm=>[arm,Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(CENTERS.map(c=>[c,metrics(rows.filter(r=>r.arm===arm&&r.language===l&&r.center===c))]))]))]));
 const aggregate=Object.fromEntries(['base','criterion-check'].map(arm=>[arm,metrics(rows.filter(r=>r.arm===arm))]));
 assert.deepEqual(aggregate.base,previous.summary.aggregate.base,'baseline-metrics-changed');assert.deepEqual(grouped.base,previous.summary.grouped.base);
 const changes={};for(const[key,corr,reg]of [['conclusion','conclusionCorrection','conclusionRegression'],['explanation','explanationCorrection','explanationRegression'],['full','fullCorrection','fullRegression']])changes[key]={corrections:count(pairs,corr),regressions:count(pairs,reg)};
 const recovery=Object.fromEntries(['base','criterion-check'].map(arm=>[arm,Object.fromEntries(['ro','en'].map(l=>{const rr=rows.filter(r=>r.arm===arm&&r.language===l&&!r.referenceBoundary&&r.reference!=='abstain');return[l,{referenceBehaviors:rr.length,groundedRecovered:count(rr,'correctGroundedConclusionAndExplanation'),fullySupportedRecovered:count(rr,'fullySupported')}];}))]));
 const gate=[];for(const l of ['ro','en'])for(const center of CENTERS){const b=baseline.filter(r=>r.language===l&&r.center===center&&!r.referenceBoundary),c=candidate.filter(r=>r.language===l&&r.center===center&&!r.referenceBoundary),rec=x=>x.filter(r=>r.reference!=='abstain'&&r.correctGroundedConclusionAndExplanation).length;
  if(rec(c)<rec(b)||count(c,'unjustifiedObservation')>count(b,'unjustifiedObservation'))gate.push({language:l,center,groundedBefore:rec(b),groundedAfter:rec(c),unjustifiedBefore:count(b,'unjustifiedObservation'),unjustifiedAfter:count(c,'unjustifiedObservation')});}
 const bothGain=['ro','en'].every(l=>recovery['criterion-check'][l].fullySupportedRecovered>recovery.base[l].fullySupportedRecovered),advance=bothGain&&gate.length===0;
 const qo=responses.flatMap(r=>r.citationAudit.occurrences),resource={requests:24,latencyMs:stats(responses.map(r=>r.timing.elapsedMs)),inputTokens:responses.reduce((n,r)=>n+r.usage.input,0),outputTokens:responses.reduce((n,r)=>n+r.usage.output,0),
  providerEstimatedCostUSD:responses.reduce((n,r)=>n+r.providerEstimatedCostUSD,0),actualChargeUSD:null,quoteOccurrences:qo.length,exactQuotes:qo.filter(q=>q.exact).length,
  distinctQuoteCount:responses.reduce((n,r)=>n+new Set(r.citationAudit.occurrences.map(q=>q.quote)).size,0),distinctExactQuoteCount:responses.reduce((n,r)=>n+new Set(r.citationAudit.occurrences.filter(q=>q.exact).map(q=>q.quote)).size,0),
  responsesWithoutQuotes:responses.filter(r=>r.citationAudit.noQuotedText).map(r=>r.target),nonliteral:responses.flatMap(r=>r.citationAudit.occurrences.filter(q=>!q.exact).map(q=>({request:r.request,target:r.target,quote:q.quote,status:q.status})))};
 const protectedCases={recognized:pairs.filter(p=>p.baseline.reference!=='abstain'&&p.baseline.conclusionAgreement),grounded:pairs.filter(p=>p.baseline.reference!=='abstain'&&p.baseline.correctGroundedConclusionAndExplanation),abstentions:pairs.filter(p=>p.baseline.realLackForAbstention===true)};
 const protection=Object.fromEntries(Object.entries(protectedCases).map(([k,ps])=>[k,{baselineN:ps.length,preserved:ps.filter(p=>k==='recognized'?p.candidate.conclusionAgreement:k==='grounded'?p.candidate.correctGroundedConclusionAndExplanation:p.candidate.realLackForAbstention===true).length,
  lost:ps.filter(p=>k==='recognized'?!p.candidate.conclusionAgreement:k==='grounded'?!p.candidate.correctGroundedConclusionAndExplanation:p.candidate.realLackForAbstention!==true).map(p=>({target:p.targetId,center:p.center,language:p.language,referenceBoundary:p.referenceBoundary,note:p.candidate.note}))}]));
 const summary={version:'criterion-check-final-review-1',manifestSha256:MANIFEST_SHA,developmentOnly:true,independentHumanValidation:false,
  technical:{plannedCandidateRequests:24,completeCandidateReplies:24,JSONConforming:24,usableCandidateAnalyses:24,reusedBaselineRequests:24,reviewedCandidateCells:96,pairedCells:96,comparedJudgments:192,technicalUnavailable:0},
  proseFormat:{oneOrTwoProseSentencesPerCenter:24,denominatorResponses:24,method:'Manual prose reading; source sentences inside quotations are not counted as separate explanatory sentences. Separate from semantic correctness.'},
  aggregate,grouped,changes,recovery,protection,resources:{base:previous.summary.resources.base,'criterion-check':resource},candidateBatchElapsedMs:done.elapsedMs,
  selection:JSON.parse(await readFile(join(RUN,'protocol.json'),'utf8')).selection,
  decision:{advance,bothLanguagesImproveFullySupportedRecovery:bothGain,gateRegressions:gate,result:advance?'candidate-advances-development-only':'retain-confirmed-base-candidate-does-not-advance',productAccepted:false,noAutomaticNextExperiment:true},
  limitations:['Same-assistant AI references/review, with references and arms visible; not independent human validation.',
   'All 24 targets/12 families and translations are already inspected development material. The historical base is reused; provider nondeterminism/time/load confound comparisons.',
   'No per-center mixing, label adjudication, historical rescoring, new total target or changed selection threshold.',
   'The unchanged full metric needs correct grounded conclusion/explanation plus at least one verified relevant B quote in the same analysis, or a real lack for abstain. Other erroneous quotes remain visible separately.',
   'Three continuity claims are wrong-axis/inconclusive rather than forced into counter or favorable abstain; all remain in the 96-cell denominator.',
   'No unavoidable logical contradiction certified; unsupported claims about understanding do not prove the persons actual mental state false.',
   'Clarity/continuity counter controls are constructed, not natural-negative product validation. Four reference-boundary cells remain unchanged and separately visible.',
   'Only four centers tested here. Clarification/Reflection remain separate; all-six common analysis, new conversations, complete participant analysis and product acceptance remain unverified.',
   'Reciprocity/Rhythm calculators unchanged. No integration, deployment, training or enabled product scores. Estimated cost is not confirmed invoicing.']};
 const review={version:'criterion-check-semantic-review-1',manifestSha256:MANIFEST_SHA,provenance:'Same-assistant AI review with references visible, not blind or human independent validation',state:'complete-offline-review',rows:candidate};
 const data={'semantic-judgments.json':pretty(review),'comparison.json':pretty({version:'criterion-check-paired-comparison-1',manifestSha256:MANIFEST_SHA,rows:pairs}),'summary.json':pretty(summary)};
 data['report.md']=Buffer.from(report(summary,pairs,responses),'utf8');
 const verification={version:'criterion-check-final-verification-1',manifestSha256:MANIFEST_SHA,newPaidCalls:0,receiptsReproduced:24,sourceAnalysesPreserved:24,baselineCellsReusedUnchanged:96,
  referenceLabelsChanged:false,artifactHashesVerified:m.artifacts.length,sourceHashesVerified:m.sourceArtifacts.length,proofs,scriptSha256:sha(await readFile(fileURLToPath(import.meta.url))),
  outputs:Object.entries(data).map(([path,b])=>({path,bytes:b.length,sha256:sha(b)}))};data['verification.json']=pretty(verification);return{summary,review,pairs,responses,data,verification};
}

function report(s,pairs,responses){
 const b=s.aggregate.base,c=s.aggregate['criterion-check'],lines=['# Verificarea criteriului propriu — comparație încheiată','',
  '**Decizie: '+(s.decision.advance?'candidatul avansează numai în dezvoltare':'candidatul nu avansează; păstrăm baza confirmată integral')+'.** Fără alt experiment automat sau acceptare de produs.',
  '', '24/24 răspunsuri complete și JSON conforme; 96/96 celule candidate recitite, comparate cu cele 96 de judecăți ale bazei, neschimbate. Relectură AI de același asistent, nu validare umană independentă.',
  '', '| Componentă /96 | Bază | Candidat |','|---|---:|---:|',
  '| Verdict în acord | '+b.conclusionAgreement+' | '+c.conclusionAgreement+' |',
  '| Dovezi relevante și suficiente pentru concluzie | '+b.evidenceRelevantAndSufficient+' | '+c.evidenceRelevantAndSufficient+' |',
  '| Explicație susținută | '+b.correctGroundedConclusionAndExplanation+' | '+c.correctGroundedConclusionAndExplanation+' |',
  '| Integral, inclusiv citare/lipsă reală | '+b.fullySupported+' | '+c.fullySupported+' |',
  '| Observații nejustificate după referințele fixe | '+b.unjustifiedObservations+' | '+c.unjustifiedObservations+' |',
  '| Abțineri justificate | '+b.realJustifiedAbstentions+' | '+c.realJustifiedAbstentions+' |',
  '| Neconcludente / criteriu greșit | '+b.wrongAxisOrMixed+' | '+c.wrongAxisOrMixed+' |',
  '', '## Pe centru și limbă','', '| Centru / limbă | Verdict /12 | Explicație susținută /12 | Integral /12 | Observații nejustificate |','|---|---:|---:|---:|---:|'];
 for(const center of CENTERS)for(const l of ['ro','en']){const a=s.grouped.base[l][center],n=s.grouped['criterion-check'][l][center];lines.push('| '+center+' / '+l+' | '+a.conclusionAgreement+'→'+n.conclusionAgreement+' | '+a.correctGroundedConclusionAndExplanation+'→'+n.correctGroundedConclusionAndExplanation+' | '+a.fullySupported+'→'+n.fullySupported+' | '+a.unjustifiedObservations+'→'+n.unjustifiedObservations+' |');}
 lines.push('', 'Precision/recall/F1 pe clase, matricile cu neconcludente și numitorii compleți sunt în summary.json. Exprimarea rămâne binară. Negativele construite și referințele de graniță nu sunt confundate cu validarea pe negative naturale.',
  '', '## Aplicarea criteriului predeclarat','',JSON.stringify(s.decision,null,2),'', 'Recuperare: '+JSON.stringify(s.recovery),
  '', 'Inventarele de protecție (diagnostic, nu prag nou): '+JSON.stringify(s.protection,null,2),
  '', 'Decizia negativă nu depinde de calificarea inferenței suplimentare despre înțelegerea temei ferestrelor: regresia explicită Continuitate RO și observațiile nejustificate de Ascultare rămân, inclusiv în afara referințelor de graniță. Nu modificăm evaluarea pentru această constatare de robustețe.',
  '', '90–92/96 nu este prag de acceptare. Nu compensăm o regresie semantică importantă prin mai multe citate sau abțineri și nu alegem variante diferite pe centre.',
  '', '## Corectări și regresii','');
 for(const p of pairs.filter(p=>p.conclusionCorrection||p.conclusionRegression||p.explanationCorrection||p.explanationRegression||p.fullCorrection||p.fullRegression))lines.push(
  '### '+p.targetId+' / '+p.center,'','Referință păstrată: '+p.reference+'. Graniță: '+p.referenceBoundary+'.',
  'Verdict '+p.baseline.interpretedLabel+'→'+p.candidate.interpretedLabel+'; explicație susținută '+p.baseline.correctGroundedConclusionAndExplanation+'→'+p.candidate.correctGroundedConclusionAndExplanation+'; integral '+p.baseline.fullySupported+'→'+p.candidate.fullySupported+'.',
  '', 'Baza exact: '+p.baseline.claimAsWritten,'', 'Candidat exact: '+p.candidate.claimAsWritten,'','Relectură: '+p.candidate.note,'');
 lines.push('## Erori persistente','');
 for(const p of pairs.filter(p=>!p.baseline.correctGroundedConclusionAndExplanation&&!p.candidate.correctGroundedConclusionAndExplanation))lines.push('- '+p.targetId+' / '+p.center+(p.referenceBoundary?' [referință contestabilă]':'')+': '+p.candidate.note);
 lines.push('', '## Citate, durată și cost','',JSON.stringify(s.resources,null,2),
  '', 'Durata lotului candidat: '+(s.candidateBatchElapsedMs/1000).toFixed(3)+' s. Baza este istorică, nu contemporană. Nu atribuim diferența de timp exclusiv promptului și nu declarăm analiză de conversație completă sau live.',
  '', 'Plafon cumulat înregistrat la lansare: 1,363994 USD; rezerva acestui lot: 0,041232 USD. Facturarea efectivă este necunoscută, nu eliberăm automat rezervele istorice pe baza estimărilor.',
  '', 'Citatele neexacte sunt păstrate nemodificate. Prima analiză are un citat suplimentar cu punct în loc de virgulă; la experiența RO și caracterul public RO apar diferențe de majusculă. Un citat corect în altă secțiune nu face aceste citate exacte: metrica integrală istorică și verificarea tuturor citatelor sunt raportate distinct.',
  '', '## Limite și închidere','',...s.limitations.map(x=>'- '+x),
  '', 'Constatare: întrebările de verificare nu elimină confuziile observate. Rezultatul nu demonstrează că lipsește o regulă din rubrică sau că schema minimală cauzează erorile. Păstrăm promptul bazei și candidatul cu toate rezultatele; nu lansăm automat o nouă reformulare, alt model ori alt lot.',
  '', '## Toate textele efective ale candidatului','');
 for(const r of responses)lines.push('### '+r.request+' / '+r.target,'','Autor B: '+r.author+'.',...r.messages.map(m=>m.id+' ['+m.author+']: '+m.parts.map(p=>p.text).join(' ')),
  '', 'Analiza nemodificată:','',r.analysis,'');
 return lines.join('\n');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const c=await finalize();
 if(process.argv.slice(2).join(' ')==='--write')for(const[n,b]of Object.entries(c.data)){const f=await open(join(RUN,n),'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
 else assert.equal(process.argv.length,2,'offline-mode-only');
 console.log(JSON.stringify({state:process.argv.includes('--write')?'offline-review-written':'offline-review-calculated-no-files-written',aggregate:c.summary.aggregate,changes:c.summary.changes,decision:c.summary.decision,protection:c.summary.protection,resources:c.summary.resources,newPaidCalls:0}));
}
