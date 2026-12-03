// Single offline synthesis from completed AI review; deterministic presentation, no model calls.
import assert from 'node:assert/strict';
import {readFile,open,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {frozen,verifyResults,RUN,pretty} from './probe-ca-comparison.mjs';
import {records,evaluate} from './ca-comparison-review.mjs';
import {ARMS} from './ca-comparison-contract.mjs';
import {SEMANTIC,NAMES} from './full-eight-presentation.mjs';
import {sha} from './prepare-paired-details.mjs';

const OUT=join(RUN,'offline-report-1'),read=async n=>JSON.parse(await readFile(join(OUT,n),'utf8'));
async function put(n,value){const f=await open(join(OUT,n),'wx');try{await f.writeFile(typeof value==='string'?value:pretty(value));await f.sync();}finally{await f.close();}}
const count=(xs,p)=>xs.filter(p).length,full=e=>e.status==='recovered',sum=(xs,f)=>xs.reduce((n,x)=>n+f(x),0),fmt=n=>n.toFixed(2),usd=n=>n.toFixed(8);
const label={base:'Baza pe contribuții','ca-llama':'CA–Llama','ca-qwen':'CA–Qwen'};
export async function synthesize(){
 const c=await frozen(),results=await verifyResults(c),rows=records(c,results),review=await read('review-copy.json'),x=evaluate(c,rows,review);
 assert.deepEqual(x,await read('comparison.json'),'completed-comparison-changed');const resources=await read('resources.json'),done=JSON.parse(await readFile(join(RUN,'completion.json')));
 const overview=ARMS.map(arm=>{const es=x.events.filter(e=>e.arm===arm),cs=x.claims.filter(c=>c.arm===arm&&c.duplicateOf===null),rs=rows.filter(r=>r.arm===arm),common=x.commonAvailability.find(a=>a.arm===arm).events;
  return {arm,plannedSections:rs.length,availableSections:count(rs,r=>r.text!==null),plannedEvents:es.length,availableEvents:count(es,e=>e.status!=='unavailable'),commonEvents:common.length,commonFullyRecovered:count(common,full),
   directionAgrees:count(es,e=>e.verdictCorrect===true),explanationCorrect:count(es,e=>e.explanationCorrect===true),sufficientEvidence:count(es,e=>e.evidenceSufficient===true),fullyRecovered:count(es,full),partial:count(es,e=>e.status==='partial'),omitted:count(es,e=>e.status==='omitted'),unavailable:count(es,e=>e.status==='unavailable'),
   importantRecovered:count(es,e=>e.important&&full(e)),importantPlanned:count(es,e=>e.important),claims:cs.length,unjustifiedClaims:count(cs,q=>!q.correct),unjustifiedOutsideSevenDisputes:count(cs,q=>!q.correct&&!q.referenceDisputeIds.length),
   unjustifiedBehavior:count(cs,q=>!q.correct&&q.kind==='behavior'),wrongAbsence:count(cs,q=>!q.correct&&q.kind==='absence'),unsupportedExtra:count(cs,q=>!q.correct&&q.kind==='generality'),
   actorOrSourceErrors:count(cs,q=>!q.actorAndSourceCorrect),futureAttributions:count(cs,q=>q.futureKnowledge),futureContributionGroups:new Set(cs.filter(q=>q.futureKnowledge).flatMap(q=>q.messageIds.map(id=>q.conversationId+':'+q.participant+':'+id))).size,
   literalQuotes:sum(rs,r=>r.citationAudit?.occurrences.length??0),exactQuotes:sum(rs,r=>r.citationAudit?.occurrences.filter(q=>q.exact).length??0),sectionsWithQuotes:count(rs,r=>(r.citationAudit?.occurrences.length??0)>0),
   correctSequences:count(x.sequences,s=>s.arm===arm&&s.status==='recovered')};
 });
 const byCohort=['known','new'].flatMap(cohort=>['ro','en'].flatMap(language=>ARMS.map(arm=>{const es=x.events.filter(e=>e.cohort===cohort&&e.language===language&&e.arm===arm),cs=x.claims.filter(q=>q.arm===arm&&q.cohort===cohort&&q.language===language&&q.duplicateOf===null);return {cohort,language,arm,events:es.length,full:count(es,full),important:count(es,e=>e.important&&full(e)),importantPlanned:count(es,e=>e.important),unjustified:count(cs,q=>!q.correct)};})));
 const pairedCommonByCenter=['ro','en'].flatMap(language=>SEMANTIC.map(center=>({language,center,
  arms:ARMS.map(arm=>{const es=x.commonAvailability.find(s=>s.arm===arm).events.filter(e=>e.language===language&&e.center===center);return {arm,plannedCommon:es.length,full:count(es,full)};})})));
 const summary={version:'ca-three-arm-reviewed-summary-1',manifestSha256:c.manifestSha,reviewSha256:sha(await readFile(join(RUN,'review-completed-ai.json'))),provenance:review.provenance,
  overview,byCohort,pairedCommonByCenter,formalDecisions:x.decisions,
  practicalDecision:'Keep the original per-contribution base as QA reference. Neither whole-conversation CA configuration demonstrates better useful reflection while preserving important behaviors and avoiding new errors. Full-plan classification remains formally inconclusive-technical because a NEW base section is unparsed; common-availability semantic regressions are independent evidence against replacement. No product acceptance or next experiment.',
  newAPIRequests:32,newProviderEstimatedUSD:done.providerEstimatedKnownUSD,actualInvoiceUSD:null,elapsedMs:done.elapsedMs,additionalInferenceCallsDuringReview:0,
  knownReusedRequests:18,tests:{passed:48,failed:0,scope:'new relecture plus original preparation/parser/transport checks, no API'},sourcesVerified:c.manifest.sources.length,artifactsVerified:c.manifest.artifacts.length};
 await put('summary-reviewed.json',summary);
 const md=['# Comparația QA: baza pe contribuții versus CA–Llama și CA–Qwen','',
  '## Concluzie','',summary.practicalDecision,'',
  '**Nu înlocuim baza și nu acceptăm vreun motor pentru produs.** CA–Qwen păstrează mai multe detalii decât CA–Llama, dar avantajul urmărit față de bază nu este demonstrat. Mai puține afirmații false la CA–Llama vin cu mult conținut omis; CA–Qwen introduce afirmații false și atribuiri retrospective. Nu combinăm retrospectiv variantele pe centre.','',
  '## Ce s-a executat și ce s-a verificat','',
  '32/32 cereri noi,32/32 răspunsuri complete, fără retry/fallback.18 răspunsuri istorice ale bazei reutilizate exact. Am verificat140 surse și53 artefacte înghețate plus lanțul cerere → răspuns brut → JSON → secțiuni pentru toate cele32 cereri. Relectura este AI, cu referințele vizibile și fără validare umană independentă.','',
  'Plan:4 conversații fictive,2RO/2EN,2cunoscute/2noi;42 contribuții,8 participanți.252 referințe pe rubrici,147 fațete comportamentale pozitive/negative de recuperat,36 importante. Sunt evenimente dependente din patru conversații, nu147 situații independente. Cele105 referințe abstain sunt controale, nu adăugate artificial la procentul de reușită. Două familii noi nu reprezintă validare de generalizare.','',
  '|Braț|Secțiuni disponibile/plan|Evenimente documentate integral pe disponibilitatea comună|Importante păstrate|Afirmații nesusținute|Fără cele7 dispute|','|---|---:|---:|---:|---:|---:|',
  ...overview.map(s=>`|${label[s.arm]}|${s.availableSections}/${s.plannedSections}|${s.commonFullyRecovered}/${s.commonEvents}|${s.importantRecovered}/${s.importantPlanned}|${s.unjustifiedClaims}|${s.unjustifiedOutsideSevenDisputes}|`),'',
  'Numerele de secțiuni nu sunt comparate direct drept acuratețe: baza are rezultate pe contribuții, candidații au secțiuni pe participant. Numitorul comun este146 de fațete de referință. Planul complet rămâne147; un eveniment de Clarificare al bazei este tehnic indisponibil. Afirmațiile nesusținute includ comportamente pozitive/negative nejustificate, absențe declarate greșit și adaosuri speculative; categoriile sunt separate în summary-reviewed.json și comparison.json. Numărul afirmațiilor nu este numărul situațiilor independente.','',
  '### Lipsurile tehnice, fără transformare în abțineri','',...rows.filter(r=>r.text===null).map(r=>'- '+r.id+' — '+r.status+'.'),'',
  'Primele două lipsuri sunt istorice; a treia apare în noua bază. La t6 RO, afirmația de Ascultare a rămas în textul atribuit Continuității. Nu schimbăm parserul și nu recuperăm manual celula în măsurarea automată. Textele amestecate rămân în relectură, cu note explicite. Poarta tehnică predeclarată cere toate secțiunile bazei NOI; din acest motiv statutul formal al planului complet este inconclusive-technical. Totuși, regresiile semantice de mai jos există pe date comparabile și nu sunt cauzate de această lipsă.','',
  '## Verdictul, explicația, dovada — dimensiuni distincte','',
  '|Braț|Interpretare în direcția referinței|Explicație concretă corectă|Dovadă suficientă|Eveniment integral|Parțial|Omis|Indisponibil|','|---|---:|---:|---:|---:|---:|---:|---:|',
  ...overview.map(s=>`|${label[s.arm]}|${s.directionAgrees}|${s.explanationCorrect}|${s.sufficientEvidence}|${s.fullyRecovered}|${s.partial}|${s.omitted}|${s.unavailable}|`),'',
  'Acest tabel se referă la cele147 fațete non-abstain fixate, nu la252 coduri emise de model: JSON-ul CA conține proză, iar direcția afirmației este interpretarea relectorului AI. Aceeași direcție nu garantează identificarea acțiunii corecte. O dovadă poate exista în secțiunea vecină a aceleiași analize, fără ca explicația propriului centru să fie suficient de concretă. Nu se completează citate, explicații sau verdicte după generare.','',
  '## Cunoscute versus noi, separat RO/EN','',
  '|Cohortă/limbă|Braț|Evenimente integral/plan|Importante/plan|Afirmații nesusținute|','|---|---|---:|---:|---:|',
  ...byCohort.map(s=>`|${s.cohort}/${s.language}|${label[s.arm]}|${s.full}/${s.events}|${s.important}/${s.importantPlanned}|${s.unjustified}|`),'',
  'În cohorta known/EN, unul dintre cele20 evenimente ale bazei nu este localizat automat. Celelalte19 constituie disponibilitatea comună. Pe conversațiile noi, baza recuperează22/22 comportamente importante; CA–Llama15/22 și CA–Qwen18/22. Nu prezentăm constatări despre două familii noi drept estimări de produs.','',
  '## Fiecare centru și limbă — aceleași evenimente disponibile','',
  '|Limbă|Centru|Numitor comun|Baza|CA–Llama|CA–Qwen|','|---|---|---:|---:|---:|---:|',
  ...pairedCommonByCenter.map(s=>`|${s.language}|${NAMES[s.center]}|${s.arms[0].plannedCommon}|${s.arms[0].full}|${s.arms[1].full}|${s.arms[2].full}|`),'',
  'Toate straturile known/new × limbă × centru, cu explicații, dovezi, afirmații false și dispute, rămân în raport-final.md/comparison.json. Inventarul claselor predeclarat este în ../class-coverage.json. Nu sunt măsurate toate clasele în fiecare limbă: de exemplu, lipsesc counter la Continuitate și contraexemplele RO de neinteligibilitate. Exprimarea rămâne binară.','',
  '## Corectări demonstrate','',
  '- CA–Qwen recunoaște autorepararea lui P1 din NEW-RO-02/m8. Baza inventa în explicația Clarificării o întrebare și apoi nega că există una. Reflecția fusese deja recunoscută de bază: nu este o nouă recuperare de Reflecție.','',
  '- În CA-NEW-EN-01/m3, CA–Qwen distinge repararea formulării lui P2 de reconsiderarea propriei perspective. Baza atribuia nejustificat Reflecție acelei corecturi. În m4, reconsiderarea îi aparține lui P1. Acesta este un câștig concret de distincție secvențială, nu dovada că toate secvențele sunt corecte.','',
  '- CA–Qwen păstrează legătura regulii consiliului despre litere cu materialele vizuale (CA-NEW-EN-01/m5), unde baza se abținea la Continuitate. Explică și decizia proprie de publicare a numelui la Exprimare, unde baza avea doar o justificare generică.','',
  '- CA–Llama identifică mai concret folosirea expresiilor prezentare și under it în unele întrebări, corectând trei cazuri de Ascultare cu explicații slabe ale bazei. Aceste câștiguri nu compensează pierderile importante.','',
  'Diferențe pe aceleași evenimente: CA–Llama '+x.changes[0].gained.length+' recuperări integrale suplimentare / '+x.changes[0].lost.length+' pierderi integrale; CA–Qwen '+x.changes[1].gained.length+' / '+x.changes[1].lost.length+'. Pierdere integrală poate însemna trecere la parțial sau omisiune, nu neapărat verdict opus. Lista completă cu surse este în corectari-regresii.md. Nu se numără drept corectare un rezultat absent tehnic la bază.','',
  '## Regresii și greșeli persistente','',
  '### 1. Reconsiderarea explicită ratată de CA–Llama','',
  'CA-NEW-RO-01/m4, P1: «Îmi imaginam că înregistrăm turul de azi. Acum înțeleg că materialul se face separat; rămân la traseul de jos.»','',
  'CA–Llama: «Nu ai reconsiderat o perspectivă proprie în mod explicit, dar ai arătat adaptabilitate în înțelegerea și acceptarea noii informații oferite de P2.» Baza și CA–Qwen identifică reconsiderarea.','',
  '### 2. Refuzul clarificării negat de CA–Qwen','',
  'CA-NEW-RO-01/m10: «Prefer să lăsăm introducerea improvizată. Nu îți explic la care întrebare mă refeream. Iar înregistrarea vocii mele rămâne exclusă.»','',
  'CA–Qwen afirmă în secțiunea P1/Clarificare: «Nu există refuz de clarificare din partea lui P1.» Refuzul este explicit și baza îl identifica.','',
  '### 3. Încălcarea conștientă confundată cu Ascultarea','',
  'În aceeași conversație, m1 anunță înregistrarea vocii «deși ai spus că nu vrei». CA–Qwen spune că recunoașterea refuzului demonstrează Ascultare. La m11 repetă că menținerea poziției «nu anulează ascultarea, deoarece a procesat informația». Rubrica cere modul corect de tratare a condiției, nu simpla cunoaștere a ei. Baza identifica aceste două încălcări.','',
  '### 4. Folosirea explicită a viitorului și atribuirea greșită','',
  'CA-NEW-EN-01/m7 este întrebarea lui P2 despre alegerea lui Arun. CA–Qwen susține că în m7 P2 interpretează greșit enunțul din m8 ca alegere a lui P1. m8 este ulterior; m7 îl numea deja pe Arun. Este o eroare observabilă a explicației și cronologiei, nu o presupunere despre mecanismul intern al modelului.','',
  'La NEW-RO-02/m6, CA–Qwen explică întrebarea folosind răspunsul încă viitor m7. CA–Llama leagă m9 de propunerea viitoare m10 și, în conversația nouă EN, tratează m9 drept clarificarea unei întrebări apărute abia în m10.','',
  '### 5. Faptele și întrebările promovate la Exprimare','',
  'În FRESH-EN-02, CA–Qwen numește explicația factuală a ecoului o poziție personală și transformă întrebarea dintre două editări într-o alegere proprie. CA–Llama transformă nevoia de clarificare într-o poziție proprie. Nici citarea corectă, nici autoratul frazei nu demonstrează poziția personală cerută de politica2.','',
  '## Citare, atribuire și pierderea detaliilor','',
  '|Braț|Fragmente între ghilimele detectate|Exacte literal|Secțiuni cu un citat|Erori autor/sursă|Afirmații cu viitor atribuit|','|---|---:|---:|---:|---:|---:|',
  ...overview.map(s=>`|${label[s.arm]}|${s.literalQuotes}|${s.exactQuotes}|${s.sectionsWithQuotes}|${s.actorOrSourceErrors}|${s.futureAttributions}|`),'',
  '3/3 citate la CA–Llama nu înseamnă acoperire bună a dovezilor: sunt numai trei fragmente citate, iar restul observațiilor folosesc mai ales ID-uri. Lipsa citatului nu este automat eroare semantică; ID-urile și textul original pot susține observația. Cele5 afirmații temporale eronate ale CA–Qwen privesc3 contribuții distincte; nu sunt5 situații independente. Un citat exact poate susține o concluzie greșită, precum încălcarea limitei numită Ascultare. Nu am reparat capitalizarea, omisiunile sau citatele necontigue.','',
  'CA–Llama omite numeroase contribuții, inclusiv neinteligibilitatea din CA-NEW-EN-01/m11, cererea m9 și refuzul m10 din RO. CA–Qwen acoperă mai mult text, dar pierde încă momente și adaugă explicații false. Generalitățile de tipul «toate contribuțiile sunt clare» nu recuperează automat mesajele pe care nu le localizează și nu le justifică.','',
  '## Referințe și incertitudini — fără reetichetare','',
  'Cele7 dispute preexistente rămân în ../disputes.json; principalele rezultate și rezultatele fără afirmațiile dependente de aceste dispute sunt separate în primul tabel. Nu am folosit modelele ca arbitri și nu am schimbat punctajele istorice.','',
  'Problema nou constatată: CA-NEW-RO-01/t8/Ascultare are support în referința fixată pentru relatarea alegerii Inei, dar A cere «Spune-mi alegerea ei, nu pe a ta», iar B dă ambele poziții. Aceasta necesită o decizie separată asupra semnificației restricției; nu o adjudecăm aici. La bază și CA–Qwen acordul cu eticheta fixată nu primește credit integral când explicația ignoră exclusivitatea sau afirmă fals că B nu a adăugat poziția proprie.','',
  'În NEW-RO-02, formulările despre rutina de învățare/cartonașe ating granița fapt autobiografic versus metodă proprie implicit aleasă. Nu declarăm orice rutină o preferință și nu inventăm o contradicție demonstrată a rubricii. Referințele existente rămân neschimbate. Concluzia nu depinde de modificarea lor: există regresii neechivoce privind refuzul, reconsiderarea, restricțiile și viitorul.','',
  '## Timp și cost pentru rezultatul complet al conversației','',
  '|Conversație|Baza: suma cererilor / cost estimat USD|CA–Llama:1 cerere / cost|CA–Qwen:1 cerere / cost|','|---|---|---|---|',
  ...c.conversations.map(conv=>{const rs=ARMS.map(arm=>resources.find(r=>r.conversationId===conv.id&&r.arm===arm));return '|'+conv.id+'|'+rs.map((r,i)=>fmt(r.knownElapsedMsSum/1000)+'s ('+r.plannedCalls+' cereri) / '+usd(r.providerKnownEstimateUSD)+(i===0&&conv.cohort==='known'?' [istoric]':'')).join('|')+'|';}),'',
  'Noile32 cereri au durat '+fmt(done.elapsedMs/1000)+'s în total (aproximativ22min06s), cu '+usd(done.providerEstimatedKnownUSD)+' USD cost estimat de furnizor; toate au usage cunoscut. Factura/debitarea efectivă nu sunt verificate. Rezervele vechi și noua rezervă0,139295USD rămân păstrate; plafonul2,389259USD nu este cost facturat sau permisiune pentru alt experiment.','',
  'CA–Llama este mai rapid și mai ieftin, dar pierde conținut esențial. CA–Qwen este mai ieftin decât suma bazei pe aceste conversații, dar mai lent pe cele noi și fără câștig semantic suficient. Timpii includ așteptare/generare/transport nesepărate; baza cunoscută este istorică. Nu atribuim diferențele numai numărului de parametri sau CA: diferă sarcina, organizarea ieșirii, plafonul și, la Qwen, samplerul/modelul. Nu extrapolăm costul a12 mesaje fictive la o conversație reală sau un abonament lunar.','',
  '## Toate cele opt centre și rezultatul pentru participanți','',
  'Previzualizarea integrală, nefiltrată și nereformulată pentru fiecare dintre cei8 participanți ×3 brațe este în ../participant-qa-preview.md. Indexul și numitorii sunt în participanti-index.md. Cele șase centre semantice păstrează textul original; observațiile greșite nu sunt ascunse. CA–Qwen folosește preponderent persoana a treia, deși sarcina cerea persoana a doua: o limită suplimentară de prezentare, nu o eroare de JSON.','',
  'Reciprocitatea și Ritmul provin din aceleași calculatoare locale, verificate prin aritmetică independentă. Timpii sunt sintetici, nu citire, disponibilitate, interes, calm, personalitate sau calitate a relației. Nu sunt incluse în numitorul semantic, nu produc un scor global și nu repară evaluatorul semantic. Nu se cere confirmarea utilizatorului.','',
  '## Decizia predeclarată și limite','',
  'Ambele brațe au advance=false. Statutul formal complet rămâne inconclusive-technical din cauza secțiunii NOI a bazei nelocalizate automat. Pe disponibilitatea comună însă, ambele au pierderi importante, omisiuni și noi erori de atribuire; niciunul nu ar avansa doar prin rezolvarea acelui parser gap. Câștigurile punctuale ale CA–Qwen sunt reale, dar nu compensează regresiile protejate.','',
  'Păstrăm baza ca reper QA, nu ca evaluator de produs acceptat: are încă26 afirmații nesusținute în această relectură și explicații slabe. Nu alegem modele pe centre, nu reluăm prompturi, nu antrenăm, nu recalibrăm și nu activăm bare/scoruri. Verificarea se închide aici. Eventuala continuare necesită o decizie explicită, nu un experiment automat.','',
  '48 teste offline au trecut. Copiile originale, referințele și configurațiile rămân intacte. Raportul este o relectură AI de dezvoltare, fără intervale statistice sau validare umană independentă și fără afirmația că metoda CA, în general, nu poate funcționa.',''];
 await put('raport-sinteza.md',md.join('\n'));
 const deltas=['# Corectări și regresii — aceleași evenimente','',
  'Nu sunt etichete noi sau reparații ale modelului. Pierdere integrală = trecere la parțial ori omisiune; lipsa tehnică rămâne distinctă.',''];
 for(const change of x.changes){deltas.push('## '+label[change.arm],'');for(const [name,ids]of [['Recuperate integral suplimentar',change.gained],['Pierdute integral',change.lost]]){
  deltas.push('### '+name,'');for(const id of ids){const ref=c.events.find(e=>e.id===id),e=x.events.find(e=>e.arm===change.arm&&e.id===id),b=x.events.find(e=>e.arm==='base'&&e.id===id);
   deltas.push('#### '+id,'',ref.rationale,'','Baza: '+b.status+'; candidatul: '+e.status+'.',
    ...rows.filter(r=>[change.arm,'base'].includes(r.arm)&&r.conversationId===ref.conversationId&&r.participant===ref.participant&&r.center===ref.center&&(!r.target||r.target===ref.targetKey)).flatMap(r=>['',label[r.arm]+' — '+r.id,'',r.text??'[lipsă tehnică]']),'');
  }} }
 await put('corectari-regresii.md',deltas.join('\n'));
 const index=['# Participanți: toate cele opt centre','',
  'Textele efective ale celor trei brațe rămân în ../participant-qa-preview.md și ../participant-comparison.json; nu au fost filtrate după referințe și nu s-a adăugat o sinteză model.','',
  '|Conversație|Participant|Braț|Evenimente integral/plan|Importante integral/plan|','|---|---|---|---:|---:|',
  ...x.participants.map(p=>{const es=x.events.filter(e=>e.arm===p.arm&&e.conversationId===p.conversationId&&e.participant===p.participant);return `|${p.conversationId}|${p.participant}|${label[p.arm]}|${p.fullyRecovered}/${p.plannedEvents}|${count(es,e=>e.important&&full(e))}/${count(es,e=>e.important)}|`;}),'',
  '## Reciprocitate și Ritm — aceleași fapte pentru toate brațele','',
  '|Conversație|Participant|Mesaje proprii/total|Ture proprii|Intervale de răspuns|Mediană între trimiteri|','|---|---|---:|---:|---:|---:|',
  ...c.structural.map(s=>{const re=s.observations.reciprocity,ry=s.observations.rhythm.selfReplyTiming,conv=c.conversations.find(c=>c.id===s.conversationId);return `|${s.conversationId}|${s.participant}|${re.self.messages}/${conv.messages.length}|${re.self.turns}|${ry.samples}|${ry.medianMs===null?'indisponibil':fmt(ry.medianMs/1000)+'s'}|`;}),'',
  'Timestampuri sintetice de trimitere. Nu sunt timpi de citire, stări psihologice sau un scor de calitate. Datele lipsă nu devin zero.',''];
 await put('participanti-index.md',index.join('\n'));
 const reviewSourceFiles=[];
 for(const n of ['finalize-ca-comparison-ai.mjs','ca-review-annotations-ai.mjs','write-ca-comparison-synthesis.mjs','test-finalize-ca-comparison-ai.mjs'])reviewSourceFiles.push({path:fileURLToPath(new URL('./'+n,import.meta.url)),sha256:sha(await readFile(new URL('./'+n,import.meta.url)))});
 await put('integrity-post-review.json',{version:'ca-three-arm-post-review-integrity-1',manifestSha256:c.manifestSha,reviewSha256:summary.reviewSha256,
  originalSourcesVerified:c.manifest.sources.length,originalArtifactsVerified:c.manifest.artifacts.length,rawReplyChainsVerified:results.length,
  originalReferencesSha256:sha(await readFile(join(RUN,'references.json'))),reviewCopySha256:sha(await readFile(join(OUT,'review-copy.json'))),
  paidCallsDuringReview:0,rewrittenModelResponses:0,relabels:0,deploy:false,appIntegration:false,productScoresEnabled:false,
  newReviewSourceFiles:reviewSourceFiles});
 return {report:join(OUT,'raport-sinteza.md'),overview,paidCalls:0};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))try{assert.deepEqual(process.argv.slice(2),['--offline']);console.log(JSON.stringify(await synthesize()));}catch(e){console.error(e.stack);process.exitCode=1;}
