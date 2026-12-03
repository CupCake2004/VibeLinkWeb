// Offline comparison of existing replies only. Explicit AI annotations; no API, training or runtime filter.
import assert from 'node:assert/strict';
import {readFile,mkdir,open} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha} from './prepare-paired-details.mjs';
import {RUN} from './probe-whole-conversation.mjs';
import {SEMANTIC,NAMES} from './full-eight-presentation.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {CANDIDATE,IMPORTANT,SEQUENCE_REVIEW,BASE_EXTRA_CHECKS,REPETITION_REVIEW} from './review-whole-conversation-data.mjs';

const SELF=fileURLToPath(import.meta.url),EXPECTED='e2e0ea0d30110d70f955fa1e346adefec7ef025a16c391d701573b4166870581';
export const OUT=join(RUN,'offline-review-v1');
const json=async p=>JSON.parse(await readFile(p,'utf8')),pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const n=(xs,f)=>xs.filter(f).length;
export function sentenceAtoms(text,statuses,splits=[]){
 const sentences=[...new Intl.Segmenter('ro',{granularity:'sentence'}).segment(text)];assert.equal(sentences.length,statuses.length,'explicit-sentence-review-missing');
 const atoms=[];
 for(let i=0;i<sentences.length;i++){
  const s=sentences[i];let parts=[{start:0,end:s.segment.length,status:statuses[i]}];
  for(const split of splits.filter(x=>x.sentence===i)){
   const at=s.segment.indexOf(split.before);assert(at>0);assert.equal(s.segment.indexOf(split.before,at+1),-1);
   const p=parts.find(x=>at>x.start&&at<x.end);assert(p);const k=parts.indexOf(p);
   parts.splice(k,1,{start:p.start,end:at,status:split.classes[0]},{start:at,end:p.end,status:split.classes[1]});
  }
  for(const p of parts)atoms.push({sentence:i,start:s.index+p.start,end:s.index+p.end,text:s.segment.slice(p.start,p.end),status:p.status,
   contextRequired:true,definition:'Sentence/proposition partition, not an independently displayable snippet. The whole original section retains negations and qualifications.'});
 }
 assert.equal(atoms.map(a=>a.text).join(''),text);assert(atoms.every(a=>['S','W','G','F','A','X'].includes(a.status)));return atoms;
}
export async function readRun(){
 const mb=await readFile(join(RUN,'manifest.json'));assert.equal(sha(mb),EXPECTED);const m=JSON.parse(mb);
 const checks=[];
 for(const a of [...m.artifacts,...m.sources]){const p=resolve(RUN,a.path),b=await readFile(p);assert.equal(sha(b),a.sha256,'original-artifact-changed');checks.push({path:p,sha256:a.sha256});}
 const done=await json(join(RUN,'completion.json'));assert.equal(done.attempted,4);assert.equal(done.complete,4);assert.equal(done.candidateSections,48);assert.equal(done.stopped,null);
 const results=[];for(const q of m.requests){const r=await json(join(RUN,'result-'+q.id+'.json'));assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,EXPECTED);assert(r.completeReply&&r.usableAnalysis);assert.equal(r.finishReason,'stop');assert.deepEqual(JSON.parse(r.reply),{analysis:r.analysis});
  assert.equal(await readFile(join(RUN,'analysis-'+q.id+'.txt'),'utf8'),r.analysis);assert.equal(await readFile(join(RUN,'reply-'+q.id+'.txt'),'utf8'),r.reply);results.push(r);}
 const load=n=>json(join(RUN,n));
 return{m,done,results,checks,conversations:await load('conversations.json'),baseline:await load('baseline-per-turn.json'),historic:await load('historical-reviews.json'),important:await load('important-behaviors.json'),references:await load('references.json'),controls:await load('negative-controls.json'),structural:await load('structural.json'),presentation:await load('participant-comparison.json')};
}
const sourceText=m=>m.parts.map(p=>p.text).join('');
export function compare(c){
 const candidate=[];
 for(const [id,p,center,classes,sufficient,note,splits=[]]of CANDIDATE){
  const r=c.results.find(r=>r.request===String(id).padStart(2,'0')),conv=c.conversations.find(x=>x.id===r.conversationId);
  const pp=r.parsed.participants[p],sec=pp.sections[center];assert.equal(sec.status,'available');const f=sec.fragments[0],at=f.text.search(/^Dovezi:/mu);assert(at>=0);
  const paragraph=f.text.slice(0,at),evidenceText=f.text.slice(at),atoms=sentenceAtoms(paragraph,classes,splits);
  const locators=[...new Set(evidenceText.match(/\bm\d+(?:s\d+)?\b/gu)??[])].map(id=>{
   const m=conv.messages.find(m=>m.id===id||m.parts.some(p=>p.id===id));assert(m,'model-locator-not-in-original');const part=m.parts.find(p=>p.id===id);
   return{id,messageId:m.id,author:m.author,originalTextForQA:part?.text??sourceText(m),source:'deterministically-resolved-original; NOT text quoted by the model'};
  });
  const start=pp.start+f.start;assert.equal(r.analysis.slice(start,start+f.text.length),f.text);
  candidate.push({conversationId:r.conversationId,language:conv.language,participant:p,center,request:r.request,sourceAnalysisSha256:sha(Buffer.from(r.analysis)),start,end:start+f.text.length,
   originalSection:f.text,originalParagraph:paragraph,modelEvidenceLine:evidenceText,resolvedLocators:locators,atoms,note,evidenceSufficient:sufficient,
   allClaimsGrounded:atoms.every(x=>x.status==='S'||x.status==='A'),falseClaims:n(atoms,x=>x.status==='F'||x.status==='X'),weakClaims:n(atoms,x=>x.status==='W'),generalities:n(atoms,x=>x.status==='G'),
   exactQuotes:auditLiteralCitations(paragraph,conv.messages),evidenceLineExactQuotes:auditLiteralCitations(evidenceText,conv.messages),verdictClass:'not-forced-from-conversation-prose',reviewProvenance:'Same-assistant AI review; fixed QA references visible; not blind or independent human validation'});
 }
 assert.equal(candidate.length,48);assert.equal(new Set(candidate.map(x=>x.conversationId+x.participant+x.center)).size,48);
 const baseline=c.historic.map(h=>{const b=c.baseline.find(x=>x.target===h.target),text=h.claimAsWritten??h.analysisAsWritten;
  assert(b);assert(typeof text==='string');const start=b.analysis.indexOf(text);assert(start>=0,'historical-section-not-in-original');assert.equal(b.analysis.indexOf(text,start+1),-1);
  return{...h,sourceRecord:b.target,sourceAnalysisSha256:sha(Buffer.from(b.analysis)),automaticSectionStatus:b.parsed.sections[h.center].status,
   auditText:text,start,end:start+text.length,currentComparisonNote:'Historical primary section judgment retained; additional current claim checks are separate, not a rewrite of this score.'};});
 const extra=BASE_EXTRA_CHECKS.map(([id,text,status,note])=>{const h=baseline.find(x=>x.id===id);assert(h);const start=h.auditText.indexOf(text);assert(start>=0,'extra-claim-anchor-missing');return{id,text,status,note,startInSection:start,endInSection:start+text.length,sourceAnalysisSha256:h.sourceAnalysisSha256};});
 const events=c.important.map(e=>{
  const index=Number(e.id.match(/important-(\d+)$/u)[1])-1,[baseStatus,candidateStatus,note]=IMPORTANT[e.conversationId][index];
  const h=baseline.find(x=>e.referenceIds.includes(x.id)),bsec=candidate.find(x=>x.conversationId===e.conversationId&&x.participant===e.participant&&x.center===e.center);assert(h&&bsec);
  return{...e,language:h.language,base:{status:baseStatus,originalSection:h.auditText,historicalReview:h.note,automaticSectionStatus:h.automaticSectionStatus,sourceRecord:h.sourceRecord},
   candidate:{status:candidateStatus,originalSection:bsec.originalSection,sourceAnalysisSha256:bsec.sourceAnalysisSha256,start:bsec.start,end:bsec.end},note};
 });assert.equal(events.length,27);
 const strata=[];for(const language of ['ro','en'])for(const center of SEMANTIC){const es=events.filter(e=>e.language===language&&e.center===center),cs=candidate.filter(x=>x.language===language&&x.center===center),bs=baseline.filter(x=>x.language===language&&x.center===center);
  strata.push({language,center,importantPlanned:es.length,baseRecovered:n(es,e=>e.base.status==='R'),basePartial:n(es,e=>e.base.status==='P'),candidateRecovered:n(es,e=>e.candidate.status==='R'),candidatePartial:n(es,e=>e.candidate.status==='P'),candidateMissed:n(es,e=>e.candidate.status==='M'),
   historicalPrimaryRows:bs.length,historicalFalsePrimaryIncludingDisputes:n(bs,b=>b.unjustifiedObservation===true),historicalFalsePrimaryExcludingDisputes:n(bs,b=>b.unjustifiedObservation===true&&!b.referenceBoundary),
   candidateSections:cs.length,candidateAllGroundedSections:n(cs,x=>x.allClaimsGrounded),candidateEvidenceSufficientSections:n(cs,x=>x.evidenceSufficient),candidateFalseClaimClauses:cs.reduce((n,x)=>n+x.falseClaims,0),candidateWeakClauses:cs.reduce((n,x)=>n+x.weakClaims,0),candidateGeneralities:cs.reduce((n,x)=>n+x.generalities,0),
   caution:'Historical false counts are primary per-turn judgments; candidate false counts are proposition clauses. Different granularities, not a directly comparable error rate. Event recovery is paired on the SAME 27 fixed facets.'});
 }
 const controls=c.controls.map(x=>{
  const b=baseline.find(b=>b.id===x.reference.id),s=candidate.find(s=>s.conversationId===x.conversationId&&s.participant===x.participant&&s.center===x.center);
  const message='m'+x.reference.targetId.slice(1),explicitlyLocalized=s.resolvedLocators.some(l=>l.messageId===message);
  return{...x,baseInterpretedLabel:b.interpretedLabel,baseConclusionAgreement:b.conclusionAgreement,candidateMentionsControlMessage:explicitlyLocalized,
   candidateStatus:explicitlyLocalized?'reviewed-no-new-behavior-attributed-to-this-control':'not-signaled-not-an-explicit-abstention',
   note:'Do not reconstruct per-turn verdicts from a global statement. No false positive specifically tied to this fixed control was found; this does not imply that all other statements in the same participant-center paragraph are correct.'};
 });
 const clarity=c.references.filter(x=>x.center==='clarity').map(ref=>{
  const s=candidate.find(s=>s.conversationId===ref.conversationId&&s.participant===ref.author&&s.center==='clarity');
  const mid='m'+ref.targetId.slice(1),mentioned=s.resolvedLocators.some(l=>l.messageId===mid);return{reference:ref,modelLocalizesContribution:mentioned,
   semanticStatus:'not-automatically-inferred-from-ID-membership',candidateSection:s.originalSection,note:mentioned?'ID coverage only; intelligibility and explanation checked separately.':'Not individually localized in Clarity. Do not transfer a generic group statement to this contribution.'};
 });
 const participantSummaries=[];
 for(const conv of c.conversations)for(const p of ['P1','P2']){
  const es=events.filter(e=>e.conversationId===conv.id&&e.participant===p),cs=candidate.filter(s=>s.conversationId===conv.id&&s.participant===p);
  const saved=c.presentation.participants.find(x=>x.conversationId===conv.id&&x.participant===p);assert.equal(Object.keys(saved.centers).length,8);
  for(const k of ['reciprocity','rhythm'])assert.deepEqual(saved.centers[k].observations,c.structural.find(s=>s.conversationId===conv.id&&s.participant===p).observations[k]);
  participantSummaries.push({conversationId:conv.id,language:conv.language,participant:p,important:es.length,baseRecovered:n(es,e=>e.base.status==='R'),candidateRecovered:n(es,e=>e.candidate.status==='R'),candidatePartial:n(es,e=>e.candidate.status==='P'),candidateMissed:n(es,e=>e.candidate.status==='M'),
   missed:es.filter(e=>e.candidate.status==='M').map(e=>({id:e.id,expected:e.expected})),falseClaims:cs.flatMap(s=>s.atoms.filter(a=>['F','X'].includes(a.status)).map(a=>({center:s.center,text:a.text,context:s.originalParagraph,note:s.note}))),
   allEightCentersUnchanged:saved.centers});
 }
 const timing=c.m.requests.map(q=>{const r=c.results.find(r=>r.request===q.id),bs=c.baseline.filter(b=>b.conversationId===q.conversationId);
  const knownSum=(xs,get)=>{const values=xs.map(get).filter(Number.isFinite);return{known:values.length,unknown:xs.length-values.length,sumKnown:values.length?values.reduce((s,n)=>s+n,0):null};};
  return{conversationId:q.conversationId,baseRequests:bs.length,baseElapsedMs:knownSum(bs,b=>b.transport.timing?.elapsedMs),baseProviderEstimateUSD:knownSum(bs,b=>b.providerEstimatedCostUSD),
   candidateRequests:1,candidateElapsedMs:r.transport.timing.elapsedMs,candidateProviderEstimateUSD:r.providerEstimatedCostUSD,
   note:'Historical sequential per-turn provider times versus one current whole-conversation call; not a contemporaneous latency benchmark. Invoice remains unverified.'};
 });
 const sequences=SEQUENCE_REVIEW.map(([conversationId,base,candidate,note])=>({conversationId,base,candidate,note,basePresentation:'Steps available across original per-turn sections, not a new narrative or a synthesis call.',candidateImproves:false}));
 const repetitions=REPETITION_REVIEW.map(([conversationId,participant,centers,note])=>({conversationId,participant,centers,note,
  originalSections:centers.map(center=>candidate.find(s=>s.conversationId===conversationId&&s.participant===participant&&s.center===center).originalSection),
  kind:'AI-noted-cross-center-generic-repetition; not byte-identical duplication and not an automatic suppression rule',extraRecoveredEvents:0}));
 const total={important:events.length,baseRecovered:n(events,e=>e.base.status==='R'),basePartial:n(events,e=>e.base.status==='P'),candidateRecovered:n(events,e=>e.candidate.status==='R'),candidatePartial:n(events,e=>e.candidate.status==='P'),candidateMissed:n(events,e=>e.candidate.status==='M'),
  lostConcreteEvents:events.filter(e=>e.base.status==='R'&&e.candidate.status!=='R').map(e=>e.id),gainedConcreteEvents:events.filter(e=>e.base.status!=='R'&&e.candidate.status==='R').map(e=>e.id),
  candidateClaimClauses:candidate.reduce((s,r)=>s+r.atoms.length,0),candidateSupportedConcreteClauses:candidate.reduce((s,r)=>s+n(r.atoms,a=>a.status==='S'),0),candidateJustifiedAbsenceClauses:candidate.reduce((s,r)=>s+n(r.atoms,a=>a.status==='A'),0),
  candidateFalseClauses:candidate.reduce((s,r)=>s+r.falseClaims,0),candidateWeakClauses:candidate.reduce((s,r)=>s+r.weakClaims,0),candidateGeneralities:candidate.reduce((s,r)=>s+r.generalities,0),candidateSectionsAllGrounded:n(candidate,s=>s.allClaimsGrounded),
  candidateEvidenceSufficientSections:n(candidate,s=>s.evidenceSufficient),candidateSectionsWithLiteralQuoteInEvidenceLine:n(candidate,s=>s.evidenceLineExactQuotes.occurrences.length>0),
  candidateQuotedTermsInProse:candidate.reduce((s,r)=>s+r.exactQuotes.occurrences.length,0),candidateExactQuotedTermsInProse:candidate.reduce((s,r)=>s+n(r.exactQuotes.occurrences,q=>q.exact),0),
  historicalPrimaryJudgments:{planned:216,agreement:n(baseline,b=>b.conclusionAgreement),groundedExplanation:n(baseline,b=>b.correctGroundedConclusionAndExplanation),fullySupported:n(baseline,b=>b.fullySupported),unchanged:true,notDirectlyComparableToCandidate48:true},
  historicalParserGaps:baseline.filter(b=>b.automaticSectionStatus!=='available').map(b=>({id:b.id,status:b.automaticSectionStatus,reviewOnly:true})),
  wrongSpeakerObserved:0,futureKnowledgeErrorDemonstrated:0,notProofOfUniversalAttributionOrCausalReasoning:true};
 const decision={advance:false,status:'mixed-not-advanced',basis:'Predeclared protocol unchanged',gates:{technicalFourCompleteAnd48Sections:true,importantRecoveryNonWorseEveryCenterLanguage:strata.every(s=>s.candidateRecovered>=s.baseRecovered),
  noParticipantLosesRecoveredEvent:total.lostConcreteEvents.length===0,strictlyMoreCorrectEvolutionExplanationsInBothLanguages:false,
  noNewFalseClaims:'failed: new false absence of explicit reconsideration at FRESH-EN-02/P1; factual explanation promoted to own opinion at FRESH-EN-02/P2',
  usefulConcreteContentNonWorseEveryParticipant:'not established: the fixed concrete-event inventory decreases for all eight participants; raw sentence counts are not unique useful-content counts'},
  recommendation:'Keep the frozen per-turn base as the development reference. Preserve this whole-conversation candidate as a failed/mixed task control. Do not replace the base, combine centers, launch another prompt/model or integrate automatically.',
  limits:'Four known AI-authored fictional conversations; same-assistant review with references visible. No product acceptance, natural-data generalization or independent human validation. Historical primary counts and new proposition counts use different units and are not a new accuracy comparison.'};
 return{candidate,baseline,extra,events,strata,controls,clarity,participantSummaries,timing,sequences,repetitions,total,decision,
  boundaries:c.references.filter(x=>x.referenceBoundary).map(x=>({id:x.id,label:x.label,alternative:x.alternative,reason:x.boundaryReason,unchanged:true})),sourceIntegrity:{checkedOriginalArtifacts:c.checks.length,allMatched:true,manifestSha256:EXPECTED,originalOutputsAndScoresUnchanged:true}};
}
function report(c,x){
 const fmt=n=>Number.isFinite(n)?n.toFixed(6):'necunoscut';
 const lines=['# Comparație: baza pe ture versus analiza conversației încheiate','',
  '**Decizie: rezultat mixt; candidatul nu avansează. Baza rămâne reper de dezvoltare, nu evaluator acceptat pentru produs.**','',
  'Au fost recitite cele patru conversații, cele 36 de răspunsuri originale ale bazei și toate cele 48 de secțiuni ale candidatului. Relectura este făcută de același asistent AI, cu referințele QA vizibile; nu este validare umană independentă. Nu au fost efectuate alte apeluri API.','',
  '## Unitatea comparației','',
  'Candidatul este tehnic complet: 4/4 răspunsuri JSON, 48/48 secțiuni. Baza are 36/36 răspunsuri complete, 214/216 secțiuni separate automat. Cele două secțiuni nelocalizate au fost păstrate ca text brut și judecăți QA de evaluare, nu făcute disponibile automat în previzualizare.','',
  'Comparația pereche folosește exact cele 27 de comportamente importante fixate anterior. R = recuperare concretă a comportamentului și sensului; P = recunoaștere parțială/generică ori motiv nepotrivit; M = omis sau contrazis. Acestea sunt diagnostice ale recuperării, nu clase noi pentru rubrici. Nu cerem citate identice sau repetarea detaliilor nesemnificative. O afirmație generică nu acoperă mai multe evenimente distincte doar fiindcă enumeră mai multe ID-uri.','',
  `Baza: ${x.total.baseRecovered} recuperări concrete, ${x.total.basePartial} parțiale. Candidatul: ${x.total.candidateRecovered} concrete, ${x.total.candidatePartial} parțiale, ${x.total.candidateMissed} omise/contrazise. Nu sunt 27 situații independente și nu reprezintă acuratețea pe 216 judecăți.`,'',
  '| Limbă | Centru | Evenimente fixate | Baza concrete | Candidat concrete | Parțiale | Omise/contrazise |','|---|---|---:|---:|---:|---:|---:|',
  ...x.strata.map(s=>`| ${s.language.toUpperCase()} | ${NAMES[s.center]} | ${s.importantPlanned} | ${s.baseRecovered} | ${s.candidateRecovered} | ${s.candidatePartial} | ${s.candidateMissed} |`),'',
  'Un rând cu zero evenimente în inventarul principal nu înseamnă că centrul a trecut. Toate secțiunile au fost citite, toate afirmațiile candidatului sunt în candidate-claims.json, iar Claritatea are suplimentar lista tuturor celor 36 de contribuții.','',
   '## Afirmații, explicații și dovezi','',
  `Cele 48 de paragrafe ale candidatului au ${x.total.candidateClaimClauses} propoziții/clauze de afirmație după separarea explicită a propozițiilor mixte: ${x.total.candidateSupportedConcreteClauses} concrete susținute, ${x.total.candidateJustifiedAbsenceClauses} lipsuri justificate, ${x.total.candidateWeakClauses} compatibile dar slabe/generice, ${x.total.candidateGeneralities} generalități nesusținute și ${x.total.candidateFalseClauses} afirmații ori motive de abținere nejustificate/contrazise. Nu toate afirmațiile nejustificate sunt demonstrabil false: distingem inferența nesusținută de negarea reconsiderării explicit prezente. Calificările și negațiile rămân în textul integral asociat fiecărei clauze. Această granularitate nu este acuratețea modelului.`,'',
  `${x.total.candidateSectionsAllGrounded}/48 secțiuni au toate clauzele încadrate drept concrete susținute/lipsuri justificate. ${x.total.candidateEvidenceSufficientSections}/48 au suficiența dovezilor apreciată favorabil la nivelul secțiunii. Aceste numere sunt verificări distincte, nu se însumează.`,'',
  '| Limbă | Centru | Secțiuni candidat | Toate clauzele susținute | Dovezi suficiente | Clauze nejustificate/contrazise | Compatibile dar slabe | Generalități |',
  '|---|---|---:|---:|---:|---:|---:|---:|',
  ...x.strata.map(s=>`| ${s.language.toUpperCase()} | ${NAMES[s.center]} | ${s.candidateSections} | ${s.candidateAllGroundedSections} | ${s.candidateEvidenceSufficientSections} | ${s.candidateFalseClaimClauses} | ${s.candidateWeakClauses} | ${s.candidateGeneralities} |`),'',
  `Nicio linie Dovezi nu conține citatele scurte cerute: ${x.total.candidateSectionsWithLiteralQuoteInEvidenceLine}/48. ID-urile existente pot fi rezolvate determinist, dar aceasta nu repară citarea modelului și nu dovedește relevanța. În paragrafe există ${x.total.candidateQuotedTermsInProse} termeni între ghilimele (${x.total.candidateExactQuotedTermsInProse} potriviri exacte); nu sunt documentarea completă a constatărilor.`,'',
  'Istoricul bazei rămâne exact: '+JSON.stringify(x.total.historicalPrimaryJudgments)+'. Nu comparăm aceste judecăți pe ture cu 48 de rezumate ca și când ar avea același numitor. Afirmațiile suplimentare ale bazei sunt documentate separat, nu ascunse: de exemplu capitolul ales nu demonstrează că participantul îl stăpânește, iar ignorarea preferinței surorii nu justifică Ascultarea interlocutorului.','',
  '### Probleme concrete ale candidatului','',
  ...x.candidate.flatMap(s=>s.atoms.filter(a=>['F','X'].includes(a.status)).map(a=>`- ${s.conversationId} / ${s.participant} / ${NAMES[s.center]}: «${a.text.trim()}» — ${s.note}`)),'',
  'Nu am demonstrat o inversare P1↔P2 sau folosirea cauzală a unei replici viitoare. Au fost identificate atribuiri nejustificate ale unei poziții, unei limite sau unei stări, precum și negarea unei reconsiderări explicite. Zero erori de vorbitor observate aici nu este dovada că modelul nu poate greși atribuirea.','',
  '### Repetiții și amestec între centre','',
  ...x.repetitions.map(r=>'- '+r.conversationId+' / '+r.participant+': '+r.note),'',
  'Acestea sunt similarități semantice documentate, nu duplicate byte-identice. Nu le eliminăm din text și nu inventăm o regulă de filtrare. Numitorul principal al recuperării nu crește când aceeași frază generică apare la mai multe centre.','',
  '## Evoluția schimburilor','',
  ...x.sequences.map(s=>'- '+s.conversationId+': '+s.note),'',
  'Baza păstrează pașii prin reunirea secțiunilor pe ture; nu pretindem că era deja o narațiune scurtă integrată. Candidatul are un stil mai apropiat de produs, dar nu adaugă o explicație completă și mai bine susținută a vreuneia dintre cele patru secvențe.','',
  '## Ce rămâne pentru fiecare participant','',
  '| Conversație | Participant | Bază: concrete | Candidat: concrete | Parțiale | Omise/contrazise |','|---|---|---:|---:|---:|---:|',
  ...x.participantSummaries.map(p=>`| ${p.conversationId} | ${p.participant} | ${p.baseRecovered}/${p.important} | ${p.candidateRecovered}/${p.important} | ${p.candidatePartial} | ${p.candidateMissed} |`),'',
  'participant-review.md reproduce toate cele opt centre pentru fiecare participant, cu avertismentele QA separate; nu taie erorile sau paragrafele generice. Citatele/ID-urile și textul original sunt în candidate-claims.json și participant-qa-comparison.md. Reciprocitatea/Ritmul sunt aceleași fapte locale, cu timestampuri sintetice. Nu există bare, scor global al persoanei sau solicitare de confirmare.','',
  '## Controale, granițe și acoperire','',
  'Cele șase controale fixe nu sunt transformate în șase abțineri ale candidatului: majoritatea nu sunt semnalate/localizate. Absența unei observații nu este o abținere explicită corectă. Nu am găsit o atribuire falsă legată explicit de aceste șase mesaje; erorile din alte mesaje (de exemplu faptul despre ecou devenit opinie proprie) rămân în raport.','',
  'Cele șapte referințe de graniță rămân neschimbate și sunt în boundaries.json. Decizia nu depinde de ele: încălcarea solventului, limita divulgării, alegerea capitolului și reconsiderarea explicită a ecoului sunt cazuri necontestate. Nu reetichetăm pentru a îmbunătăți scorul.','',
  'Claritatea are 36 contribuții în lista suplimentară; simpla citare a ID-ului este numai acoperire de localizare, nu verdict semantic. Un paragraf despre o singură explicație nu acoperă automat toate contribuțiile persoanei. Cele 48 de secțiuni complete nu implică 36×6 observații corecte.','',
  '## Durată și cost pe conversație','',
  '| Conversație | Cereri bază | Bază: sumă secunde cunoscute | Candidat: secunde | Bază: cost estimat cunoscut USD | Candidat: cost estimat USD |',
  '|---|---:|---:|---:|---:|---:|',
  ...x.timing.map(t=>`| ${t.conversationId} | ${t.baseRequests} | ${fmt(t.baseElapsedMs.sumKnown===null?null:t.baseElapsedMs.sumKnown/1000)} | ${fmt(t.candidateElapsedMs/1000)} | ${fmt(t.baseProviderEstimateUSD.sumKnown)} | ${fmt(t.candidateProviderEstimateUSD)} |`),'',
  `Candidatul: ${(c.done.elapsedMs/1000).toFixed(3)} secunde pentru lot, cost estimat de furnizor ${c.done.providerEstimatedKnownUSD.toFixed(8)} USD. Costul facturat nu este verificat. Timpii bazei sunt istorici, nu o comparație simultană controlată. Rezervele bugetare existente nu se eliberează prin acest raport.`,'',
  '## Decizie practică','',
  'Păstrăm baza pe ture drept reper de dezvoltare. Candidatul integral nu avansează: lizibilitatea și numărul redus de cereri nu compensează pierderea momentelor importante, generalitățile și erorile semantice. Nu alegem retrospectiv câte un braț pe centru. Nu pornim alt prompt, model, lot, filtru sau integrare.','',
  'Constatare: pe aceste exemple, o cerere integrală pentru ambii participanți a comprimat prea mult conținutul distinct și a pierdut distincții deja recunoscute pe ture. Ipoteză, nu cauză demonstrată: sarcina de rezumare favorizează formulări globale. Următoarea decizie de arhitectură ar trebui să separe observațiile concrete de prezentarea lor scurtă, păstrând însă explicit blocajul semantic al bazei; reunirea ori un filtru mecanic nu îl rezolvă singure. Aceasta nu autorizează un nou experiment.',''];
 return lines.join('\n');
}
function participantReport(c,x){
 const lines=['# Reflecțiile candidatului și lectura QA — diagnostic','', 'Modelul nu este acceptat. Textul original de mai jos este păstrat, inclusiv erorile și generalitățile. Dovezile rămân separat în fișierele QA.',''];
 for(const p of c.presentation.participants){const sum=x.participantSummaries.find(s=>s.conversationId===p.conversationId&&s.participant===p.participant);lines.push('## '+p.conversationId+' — '+p.participant,'');
  for(const center of SEMANTIC){const r=x.candidate.find(s=>s.conversationId===p.conversationId&&s.participant===p.participant&&s.center===center);lines.push('### '+NAMES[center],'',r.originalParagraph,'','**Notă QA — nu face parte din reflecție:** '+r.note,'');}
  const rec=p.centers.reciprocity.observations,ry=p.centers.rhythm.observations;
  lines.push('### Reciprocitate','',`Ai trimis ${rec.self.messages} din ${rec.self.messages+rec.partner.messages} mesaje, în ${rec.self.turns} ture; interlocutorul a avut ${rec.partner.turns} ture.`,'',
   '### Ritm','',`Mediana intervalelor eligibile până la răspunsul tău: ${ry.selfReplyTiming.medianMs/1000} secunde, din ${ry.selfReplyTiming.samples} intervale. Timpi sintetici QA, nu citire sau disponibilitate.`,'',
   '**Bilanț QA al momentelor fixate:** bază '+sum.baseRecovered+'/'+sum.important+' concrete; candidat '+sum.candidateRecovered+'/'+sum.important+' concrete, '+sum.candidatePartial+' parțiale, '+sum.candidateMissed+' omise/contrazise.','');
 }
 return lines.join('\n');
}
async function exclusive(path,b){const f=await open(path,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
export async function writeReview(c,x){
 const files={'candidate-claims.json':pretty(x.candidate),'baseline-original-review.json':pretty(x.baseline),'baseline-additional-claims.json':pretty(x.extra),'important-comparison.json':pretty(x.events),
  'strata.json':pretty(x.strata),'controls.json':pretty(x.controls),'clarity-coverage.json':pretty(x.clarity),'participant-summary.json':pretty(x.participantSummaries),'timing-cost.json':pretty(x.timing),'sequences.json':pretty(x.sequences),'repetitions.json':pretty(x.repetitions),
  'boundaries.json':pretty(x.boundaries),'summary.json':pretty({totals:x.total,decision:x.decision,sourceIntegrity:x.sourceIntegrity,provenance:'Same-assistant AI development review; references and both arms visible. Not independent human validation.'}),
  'report.md':Buffer.from(report(c,x)),'participant-review.md':Buffer.from(participantReport(c,x))};
 const code=[SELF,fileURLToPath(new URL('./review-whole-conversation-data.mjs',import.meta.url))];
 const proof={version:'whole-conversation-review-1',manifestSha256:EXPECTED,originalSourcesUnchanged:true,paidCalls:0,extraSynthesisCalls:0,outputs:Object.entries(files).map(([path,b])=>({path,sha256:sha(b),bytes:b.length})),code:[]};
 for(const p of code)proof.code.push({path:p,sha256:sha(await readFile(p))});files['verification.json']=pretty(proof);
 await mkdir(OUT);for(const [p,b]of Object.entries(files))await exclusive(join(OUT,p),b);return{directory:OUT,totals:x.total,decision:x.decision};
}
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{assert.deepEqual(process.argv.slice(2),['--write'],'explicit-offline-write-required');const c=await readRun(),x=compare(c);console.log(JSON.stringify(await writeReview(c,x)));}catch(e){console.error(e.message);process.exitCode=1;}}
