// Deterministic report/presentation from the completed AI review, no inference.
import assert from 'node:assert/strict';
import {readFile,open} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {load} from './finalize-qwen-contribution-ai.mjs';
import {sections,evaluate} from './qwen-contribution-report.mjs';
import {RUN,pretty} from './probe-qwen-contribution-base.mjs';
import {SEMANTIC,NAMES} from './full-eight-presentation.mjs';
import {sha} from './prepare-paired-details.mjs';
const read=n=>readFile(join(RUN,n),'utf8').then(JSON.parse);
const sum=(xs,f)=>xs.reduce((n,x)=>n+f(x),0),pct=(n,d)=>d?`${(100*n/d).toFixed(1)}%`:'nemăsurat';
export async function build(){
 const c=await load(),rows=sections(c,c.results),review=await read('review-completed-ai.json'),x=evaluate(c,rows,review),saved=await read('offline-report-1/comparison.json');assert.deepEqual(saved,x);
 const s=await read('reviewed-supplement.json'),editorial=(await read('editorial-review-all252-ai.json')).cells,resources=await read('offline-report-1/resources.json'),integrity=await read('review-integrity.json');assert.equal(sha(pretty(review)),integrity.reviewSha256);
 const disputed=new Set(c.references.filter(r=>r.referenceBoundary).map(r=>r.id)),pairedEvents=new Set(x.pairedEventIds),pairedCells=new Set(x.pairedCellIds);
 const metrics=(arm,predicate=()=>true,common=false,excludeDisputes=false)=>{
  const es=x.events.filter(e=>e.arm===arm&&predicate(e)&&(!common||pairedEvents.has(e.id))&&(!excludeDisputes||!disputed.has(e.id))),cs=x.claims.filter(cl=>cl.arm===arm&&cl.duplicateOf===null&&predicate(cl)&&(!common||pairedCells.has(cl.target+':'+cl.center))&&(!excludeDisputes||!disputed.has(cl.target+':'+cl.center)));
  return {arm,planned:es.length,available:es.filter(e=>e.status!=='unavailable').length,recovered:es.filter(e=>e.status==='recovered').length,partial:es.filter(e=>e.status==='partial').length,omitted:es.filter(e=>e.status==='omitted').length,unavailable:es.filter(e=>e.status==='unavailable').length,important:es.filter(e=>e.important).length,importantRecovered:es.filter(e=>e.important&&e.status==='recovered').length,assertions:cs.length,falseAssertions:cs.filter(cl=>!cl.correct).length,behaviorDirectionRecognized:es.filter(e=>e.verdictCorrect).length,explanationCorrect:es.filter(e=>e.explanationCorrect).length,evidenceSufficient:es.filter(e=>e.evidenceSufficient).length};
 };
 const common=['base','qwen'].map(arm=>metrics(arm,()=>true,true)),full=['base','qwen'].map(arm=>metrics(arm)),withoutDisputes=['base','qwen'].map(arm=>metrics(arm,()=>true,true,true));
 const byCenterLanguage=['ro','en'].flatMap(language=>SEMANTIC.map(center=>({language,center,base:metrics('base',e=>e.language===language&&e.center===center,true),qwen:metrics('qwen',e=>e.language===language&&e.center===center,true)})));
 const byCohort=['known','new'].flatMap(cohort=>['ro','en'].map(language=>({cohort,language,base:metrics('base',e=>e.cohort===cohort&&e.language===language,true),qwen:metrics('qwen',e=>e.cohort===cohort&&e.language===language,true)})));
 const byClass=['support','counter'].flatMap(label=>['ro','en'].map(language=>({label,language,base:metrics('base',e=>e.label===label&&e.language===language),qwen:metrics('qwen',e=>e.label===label&&e.language===language)})));
 const manualFacetStates=c.events.map(e=>{const m=editorial.find(m=>m.id===e.id),cs=m.claims.filter(cl=>cl.kind==='behavior'&&cl.polarity===e.label),full=cs.some(cl=>cl.correct&&cl.explanationCorrect&&cl.evidenceRelevant&&cl.evidenceSufficient&&cl.actorAndSourceCorrect&&!cl.contradiction);return {id:e.id,important:e.important,status:full?'recovered':cs.some(cl=>cl.correct)?'partial':'omitted'};});
 const manualDiagnostics={scope:'Qwen-only editorial inspection; NOT common-parser results, NOT a selection metric, NOT retrospectively added to runtime availability.',planned:147,recovered:manualFacetStates.filter(e=>e.status==='recovered').length,partial:manualFacetStates.filter(e=>e.status==='partial').length,omitted:manualFacetStates.filter(e=>e.status==='omitted').length,verdictAgreement:editorial.filter(m=>m.verdictAgrees).length,plannedCells:252};
 const views=c.conversations.flatMap(cv=>['P1','P2'].flatMap(participant=>['base','qwen'].map(arm=>{const structural=c.structural.find(s=>s.conversationId===cv.id&&s.participant===participant);return {conversationId:cv.id,language:cv.language,priorCohort:cv.cohort,participant,arm,
  centers:{...Object.fromEntries(SEMANTIC.map(center=>[center,{kind:'original-unfiltered-model-text',plannedContributions:cv.targets.filter(t=>t.author===participant).length,records:rows.filter(r=>r.arm===arm&&r.conversationId===cv.id&&r.participant===participant&&r.center===center).map(r=>({target:r.target,status:r.status,text:r.text,source:r.source,sourceTextSha256:r.sourceTextSha256})),reviewMetrics:metrics(arm,e=>e.conversationId===cv.id&&e.participant===participant&&e.center===center)}])),
   ...Object.fromEntries(['reciprocity','rhythm'].map(center=>[center,{kind:'existing-local-calculator',observations:structural.observations[center],denominators:{messages:cv.messages.length,ownContributions:cv.targets.filter(t=>t.author===participant).length,replySamples:structural.observations.rhythm.selfReplyTiming.samples},syntheticTimes:true,interpretationAccepted:false,score:null}]))},productAccepted:false,productScoresEnabled:false};})));
 const changes=x.changes;const data={version:'qwen-contribution-final-synthesis-1',paidCalls:0,common,full,byCenterLanguage,byCohort,byClass,withoutDisputes,manualDiagnostics,resources,decision:x.decision,changes,participants:s.participants,citations:s.citations,technical:{replies:42,complete:42,jsonValid:42,baseSections:249,qwenSections:211,planned:252,commonCells:209,commonEvents:126,rawMissingSections:0,manuallyLocatedSections:41},provenance:review.provenance};
 return {c,x,s,editorial,data,views};
}
export function report(z){
 const {x,s,data:d,c}=z,b=d.common[0],q=d.common[1];const out=['# Qwen pe contribuții — comparație finală QA','',
  '## Decizie','',
  '**Nu înlocuim baza Llama.** Configurația Qwen nu avansează. Poarta tehnică predeclarată este neînchisă (211/252 secțiuni automate), iar comparația semantică pe disponibilitatea comună este mixtă: mai multe comportamente documentate integral, dar și mai multe afirmații nesusținute și regresii. Nu este validare de produs.','',
  d.provenance,'','Toate cele patru conversații sunt acum dezvoltare inspectată. Cunoscute/noi înseamnă cohortele din experimentul CA anterior, nu un holdout nou. Originalele, rubricile, politica2, prompturile și referințele nu au fost modificate. Nicio inferență nouă.','',
  '## Disponibilitate versus calitate','',
  '|Măsură|Llama, răspunsuri istorice|Qwen, această probă|','|---|---:|---:|',
  '|Răspunsuri complete / plan|42/42|42/42|','|JSON analysis valid|42/42|42/42|','|Secțiuni localizate automat / plan|249/252|211/252|',
  `|Comportamente documentate integral pe disponibilitatea comună|${b.recovered}/${b.planned}|${q.recovered}/${q.planned}|`,
  `|Parțiale, pe aceleași comportamente|${b.partial}|${q.partial}|`,`|Omise, pe aceleași comportamente|${b.omitted}|${q.omitted}|`,
  `|Afirmații nesusținute pe aceleași209 celule|${b.falseAssertions}/${b.assertions} afirmații|${q.falseAssertions}/${q.assertions} afirmații|`,
  `|Comportamente importante integral /36 planificate|${s.base.importantRecovered}/36|${s.qwen.importantRecovered}/36|`,'',
  'Cei126 de itemi comuni sunt comportamente support/counter din referință, nu toate cele252 de celule. Abținerile și falsele absențe sunt inspectate în afirmații. Numărul de afirmații nu este număr de situații independente: textele pot conține mai multe clauze; nu transformăm33 afirmații false în33 verdicte greșite. Numărul comun de celule este209, nu211: două celule Qwen nu erau disponibile în baza istorică.','',
  `Pe planul complet147: Llama ${s.base.recovered} integral,${s.base.partial} parțial,${s.base.omitted} omis,${s.base.unavailable} indisponibil; Qwen ${s.qwen.recovered} integral,${s.qwen.partial} parțial,${s.qwen.omitted} omis,${s.qwen.unavailable} indisponibil. Nu declarăm diferența brută132→118 drept regresie semantică: disponibilitatea diferă.`,'',
  'Dintre cele3 comportamente importante necreditate integral la Qwen: Exprimare CA-NEW-RO-01:t8 și Claritate CA-NEW-EN-01:t11 sunt lipsuri de delimitare automată; Clarificare CA-NEW-RO-01:t10 este recunoscută ca refuz, dar cu explicație contradictorie, deci parțială.','',
  '## Relectura delimitărilor','',
  'Toate cele41 secțiuni nelocalizate se găsesc în răspunsurile brute. Cauzele includ formulări nerecunoscute precum «În privința ascultării», «În privința exprimării», «La expresie», începuturi adjectivale («Claritatea contribuției…») și propoziții de tipul «Reflecția nu poate fi stabilită». Unele ajung în coada secțiunii anterioare; altele rămân preambul.','',
  'Ancorele editoriale252 sunt un inventar de relectură, nu un parser nou. Verificarea lor reconstruiește exact cele42 stringuri originale. Parserul v2 nu a fost modificat; cele41 nu au fost adăugate la disponibilitatea automată. Textele amestecate rămân la containerul atribuit de parser, iar afirmațiile lor sunt inspectate fără a recupera alte centre.','',
  `Supliment strict editorial Qwen, fără comparație operațională cu baza: ${d.manualDiagnostics.verdictAgreement}/252 direcții de verdict în acord; ${d.manualDiagnostics.recovered}/147 comportamente au o afirmație integral susținută,${d.manualDiagnostics.partial} sunt parțiale și${d.manualDiagnostics.omitted} omise. Aceste valori NU aleg candidatul și NU repară acoperirea211/252.`,'',
  '## Pe centru și limbă — aceleași comportamente disponibile','',
  '|Limbă|Centru|Numitor comun|Integral Llama|Integral Qwen|Afirmații nesusținute Llama/Qwen pe celulele comune|','|---|---|---:|---:|---:|---:|',
  ...d.byCenterLanguage.map(r=>`|${r.language.toUpperCase()}|${NAMES[r.center]}|${r.base.planned}|${r.base.recovered}|${r.qwen.recovered}|${r.base.falseAssertions}/${r.qwen.falseAssertions}|`),'',
  'Afirmațiile sunt grupate aici după secțiunea organizată de parser. Pentru cozile mixte, reviewed-supplement.json păstrează și centrul semantic efectiv: de exemplu falsa Reflecție din CA-NEW-EN-01:t3 este text din Reflecție capturat în Clarificare, NU o recuperare a secțiunii de Reflecție lipsă.','',
  '## Cohorte istorice și limbi','',
  '|Cohortă istorică|Limbă|Numitor comun|Integral Llama/Qwen|Afirmații nesusținute Llama/Qwen|','|---|---|---:|---:|---:|',
  ...d.byCohort.map(r=>`|${r.cohort}|${r.language}|${r.base.planned}|${r.base.recovered}/${r.qwen.recovered}|${r.base.falseAssertions}/${r.qwen.falseAssertions}|`),'',
  '## Direcție, explicație și dovezi — separat','',
  '|Model|Comportamente comune cu sensul/polaritatea recunoscute|Cu explicație corectă|Cu dovezi suficiente|Integral|','|---|---:|---:|---:|---:|',
  ...d.common.map(r=>`|${r.arm}|${r.behaviorDirectionRecognized}/${r.planned}|${r.explanationCorrect}/${r.planned}|${r.evidenceSufficient}/${r.planned}|${r.recovered}/${r.planned}|`),'',
  'Aceste dimensiuni nu se însumează. O direcție corectă poate avea sursă atribuită greșit, explicație vagă sau o concluzie contradictorie. Indicatorii nu sunt acuratețe globală pe252 celule și nu sunt scoruri ale persoanelor.','',
  '## Clase active — plan complet','',
  '|Clasă|Limbă|Plan|Integral Llama|Integral Qwen|Indisponibil Llama/Qwen|','|---|---|---:|---:|---:|---:|',
  ...d.byClass.map(r=>`|${r.label}|${r.language}|${r.base.planned}|${r.base.recovered}|${r.qwen.recovered}|${r.base.unavailable}/${r.qwen.unavailable}|`),'',
  'Exprimarea rămâne binară. Abținerile nu sunt inventate pentru lipsuri tehnice și sunt păstrate ca afirmații concrete de absență/incertitudine.','',
  '## Corectări și regresii pe aceleași cazuri','',
  '|Schimbare|Caz|Llama → Qwen|Interpretare QA|','|---|---|---|---|',
  ...[...d.changes.gained.map(id=>({id,kind:'Câștig integral'})),...d.changes.lost.map(id=>({id,kind:'Regresie integrală'}))].map(({id,kind})=>{const b=x.events.find(e=>e.arm==='base'&&e.id===id),q=x.events.find(e=>e.arm==='qwen'&&e.id===id);return `|${kind}|${id}${b.referenceBoundary?' (disputat)':''}|${b.status} → ${q.status}|${q.note.replaceAll('|','/')}|`;}),'',
  'Cele7 câștiguri includ5 treceri parțial→integral (explicație/sursă mai bună) și2 comportamente anterior omise: Continuitate CA-NEW-RO-01:t7 (disputat) și Continuitate CA-NEW-EN-01:t5. Nu le prezentăm pe toate drept7 comportamente nou recunoscute sau drept un câștig produs numai prin citare. Regresiile importante nu sunt compensate de un total mai mare.','',
  '## Exemple concrete',''];
 const examples=[['NEW-RO-02:t8','repair','Câștig: recunoaște explicit autorepararea, unde baza avea explicație contradictorie.'],['NEW-RO-02:t9','expression','Eroare: informația despre șase capitole este promovată la alegere sau constatare personală.'],['CA-NEW-EN-01:t7','expression','Eroare de titular: alegerea relatată a lui Arun îi este atribuită lui B.'],['CA-NEW-RO-01:t10','repair','Regresie: identifică refuzul, dar neagă oportunitatea de clarificare.'],['CA-NEW-EN-01:t4','repair','Persistență: recunoaște auto-lămurirea, apoi o exclude pentru lipsa solicitării active.'],['FRESH-EN-02:t2','repair','Omisiune Qwen: neagă autorepararea explicită a sunetului/ecoului. Celula bazei era tehnic nelocalizată, deci nu este numărată ca regresie semantică pereche.']];
 for(const[target,center,note]of examples){const m=z.editorial.find(m=>m.target===target&&m.center===center);out.push('### '+target+' / '+NAMES[center],'',note,'','Text Qwen original (localizare editorială pentru QA, nu recuperare de parser):','',...m.text.trim().split('\n').map(t=>'> '+t),'');}
 out.push('## Citate și sens','',
  '|Model|Citate literale exacte / apariții recunoscute|Răspunsuri fără citat recunoscut|','|---|---:|---:|',...d.citations.map(a=>`|${a.arm}|${a.exactQuoteOccurrences}/${a.totalQuoteOccurrences} (${pct(a.exactQuoteOccurrences,a.totalQuoteOccurrences)})|${a.responsesWithoutRecognizedQuotes}|`),'',
  'Numărăm apariții, nu dovezi independente. Nici capitalizarea, nici elipsele, nici citatele traduse nu au fost reparate. Relevanța și suficiența sunt relectură semantică distinctă;145 citate exacte nu dovedesc145 observații corecte.','',
  '## Dispute și probleme de referință','',
  'Cele7 dispute rămân neschimbate. În afara lor, problema deja documentată CA-NEW-RO-01:t8:listening rămâne separată: B oferă alegerea Inei și propria alegere în ciuda cererii restrictive. Nu schimbăm retrospectiv support sau punctajele istorice. Granițele despre rutina de studiu versus preferință din NEW-RO-02:t1/t2 sunt de asemenea păstrate.','',
  '|Comparație comună fără cele7 celule disputate|Plan comportamente|Integral|Afirmații nesusținute / afirmații inspectate|','|---|---:|---:|---:|',...d.withoutDisputes.map(r=>`|${r.arm}|${r.planned}|${r.recovered}|${r.falseAssertions}/${r.assertions}|`),'',
  'Neavansarea nu depinde de adjudecarea disputelor: poarta tehnică, omisiuni/contradicții necontestate și atribuirea lui Arun sunt suficiente independent. Acest tabel de sensibilitate nu este o nouă referință sau selecție retrospectivă.','',
  '## Durata și costul pentru conversația completă','',
  '|Conversație|Cereri/model|Llama: suma duratelor|Qwen: suma duratelor|Llama: estimare USD|Qwen: estimare USD|','|---|---:|---:|---:|---:|---:|',
  ...d.resources.map(r=>`|${r.conversationId}|${r.base.requests}|${(r.base.elapsedMsSum/1000).toFixed(2)} s|${(r.qwen.elapsedMsSumKnown/1000).toFixed(2)} s|${r.base.providerEstimatedUSD.toFixed(8)}|${r.qwen.providerEstimatedKnownUSD.toFixed(8)}|`),'',
  `Qwen: ${sum(d.resources,r=>r.qwen.providerEstimatedKnownUSD).toFixed(8)}USD estimați din usage pentru42 cereri; factura efectivă necunoscută. Durata lotului serial raportată este1501425.7343ms (~25min1s), incluzând operații locale. Nu confundăm acest timp cu durata unei conversații reale sau cu latența unei singure contribuții. Toate costurile sunt cunoscute ca estimări ale furnizorului; vechile rezerve și plafonul conservator2.506873USD rămân păstrate.`,'',
  'Răspunsurile Llama sunt istorice; condițiile de servire și momentele rulărilor nu sunt controlate. Nu atribuim diferența de latență exclusiv modelului și nu extrapolăm prețul celor4 conversații fictive scurte la utilizarea de produs.','',
  '## Pe participant — fără scor global al persoanei','',
  '|Conversație|Participant|Model|Comportamente integral / plan|Importante integral / plan|Indisponibile|Afirmații nesusținute|','|---|---|---|---:|---:|---:|---:|',
  ...d.participants.map(p=>`|${p.conversationId}|${p.participant}|${p.arm}|${p.recovered}/${p.planned}|${p.importantRecovered}/${p.important}|${p.unavailable}|${p.falseAssertions}|`),'',
  'participant-comparison-eight.json și participant-comparison-eight.md reunesc toate contribuțiile originale, fără filtru, pentru fiecare participant și model. Sunt vizibile toate cele8 centre; Reciprocitatea și Ritmul provin neschimbat din calculatoarele locale, cu timpi sintetici, numitori și fără interpretare de personalitate. Nu este o reflecție automată acceptată pentru utilizator; erorile identificate mai sus rămân în textul original.','',
  '## Concluzie practică','',
  'Ipoteza unui câștig util Qwen pe contribuții primește sprijin limitat: pe disponibilitatea comună, explică integral4 comportamente în plus și citează mai mult. Nu îndeplinește însă condiția de câștig fără creșterea afirmațiilor nesusținute și fără pierderi importante. Nu înlocuim baza, nu amestecăm modele pe centre și nu începem automat extragerea concluziilor sau alimentarea calculatoarelor cu această configurație.','',
  'Constatări: compatibilitate observată a cererilor Qwen cu temperatura0/top_p1/2304 și schema minimală; delimitare automată incompletă; atribuire greșită a relatării, fapte promovate la poziții proprii, autoreparare confundată cu absența Clarificării și cu Reflecția. Cauza internă a acestor erori nu este demonstrată. Repararea parserului ar organiza41 secțiuni prezente, dar nu ar rezolva aceste erori de sens. Niciun alt prompt, model, lot, filtru, integrare sau deploy nu a fost pornit.','');
 return out.join('\n');
}
function preview(views){const out=['# Comparație QA pe participanți — toate cele8 centre','',
 'Texte brute originale nefiltrate. Acesta NU este un rezultat de produs acceptat. Lipsurile tehnice nu sunt abțineri. Timpii structurali sunt sintetici; fără scor al persoanei sau apel de sinteză.',''];
 for(const p of views){out.push('## '+p.conversationId+' / '+p.participant+' / '+p.arm,'');for(const center of SEMANTIC){const s=p.centers[center];out.push('### '+NAMES[center],'',`Acoperire automată: ${s.records.filter(r=>r.text!==null).length}/${s.plannedContributions} contribuții. Comportamente integral susținute în relectură: ${s.reviewMetrics.recovered}/${s.reviewMetrics.planned}.`,'');for(const r of s.records)out.push('#### '+r.target+' — '+r.status,'',r.text??'[Secțiune nelocalizată automat; nu este abținere și nu este completată manual.]','');}for(const center of ['reciprocity','rhythm'])out.push('### '+NAMES[center],'','Observații calculate local; timpi sintetici. Interpretarea calității nu este validată.','',JSON.stringify(p.centers[center],null,2),'');}return out.join('\n');}
async function exclusive(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const SELF=fileURLToPath(import.meta.url);
if(process.argv[1]&&resolve(process.argv[1])===SELF)try{assert.deepEqual(process.argv.slice(2),['--write-offline']);const z=await build(),dir=join(RUN,'offline-report-1');
 await exclusive(join(dir,'summary-reviewed.json'),pretty(z.data));await exclusive(join(dir,'final-report.md'),Buffer.from(report(z)));await exclusive(join(dir,'participant-comparison-eight.json'),pretty({version:'qwen-base-original-eight-centers-1',paidCalls:0,filterApplied:false,extraSynthesisCalls:0,productAccepted:false,participants:z.views}));await exclusive(join(dir,'participant-comparison-eight.md'),Buffer.from(preview(z.views)));
 console.log(JSON.stringify({report:join(dir,'final-report.md'),participants:z.views.length,decision:z.data.decision.status,paidCalls:0}));
}catch(e){console.error(e.stack);process.exitCode=1;}
