// Offline presentation/report only. Never changes raw outputs, references or prompts.
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {RUN,verify} from './batch-v3.mjs';
import {CENTERS} from './contract-v3.mjs';
import {referenceMetrics} from './report-v2.mjs';
const read=async name=>JSON.parse(await readFile(join(RUN,name),'utf8'));
const title={clarity:'Claritate',continuity:'Continuitate',listening:'Ascultare',expression:'Exprimare',repair:'Clarificare',reflection:'Reflecție'};
const code={support:'S',counter:'C',abstain:'A'};
const number=x=>x===null?'—':Number(x).toFixed(3);
const plain=x=>String(x).replace(/[\\`*_{}\[\]<>()#|]/g,'\\$&');
export function compactParticipant(participant){
 const result={};
 for(const center of CENTERS){const source=participant[center],groups=new Map(),missing=new Map();
  for(const o of source.observations){const key=JSON.stringify([o.label,o.reason,o.reflection]);
   if(!groups.has(key))groups.set(key,{label:o.label,text:o.reflection,occurrences:[]});
   groups.get(key).occurrences.push({targetId:o.targetId,evidence:o.evidence});}
  for(const m of source.missing){const key=JSON.stringify([m.reason,m.text]);if(!missing.has(key))missing.set(key,{reason:m.reason,text:m.text,targets:[]});missing.get(key).targets.push(m.targetId);}
  result[center]={planned:source.planned,mechanicallyValid:source.mechanicallyValid,technicalUnavailable:source.technicalUnavailable,
   support:source.support,counter:source.counter,abstain:source.abstain,observations:[...groups.values()],missing:[...missing.values()],semanticAcceptance:false};
 }
 result.reciprocity=participant.reciprocity;result.rhythm=participant.rhythm;return result;
}
export function exampleMarkdown(row){
 const lines=['# Exemplu QA — '+row.id,'','PREVIZUALIZARE a rezultatului modelului, nu analiză acceptată pentru utilizatori. Textele greșite nu sunt corectate. Vezi relectura separată.',
  '', 'Legendă: S = Susține; C = Contrazice; A = Abținere. Sunt numărări ale rezultatelor, nu procente sau scoruri ale persoanei.',
  '',`Conversație: ${row.plannedMessages} mesaje; ${row.mechanicallyValidCells}/${row.plannedCells} judecăți valide mecanic.`,
  `Durată cereri: ${number(row.durationMs/1000)} s; cost cunoscut: ${row.knownCostUSD} USD.`];
 for(const [author,p]of Object.entries(row.presentation.participants)){
  const view=compactParticipant(p);lines.push('','## Participant '+author,'');
  for(const center of CENTERS){const c=view[center];lines.push('','### '+title[center],'',
   `Acoperire mecanică: ${c.mechanicallyValid}/${c.planned}; indisponibile tehnic: ${c.technicalUnavailable}; S=${c.support}, C=${c.counter??'neaplicabil'}, A=${c.abstain}.`);
   for(const o of c.observations){lines.push('',`- ${code[o.label]} — ${plain(o.text)}`);
    for(const occurrence of o.occurrences){lines.push(`  - ${plain(occurrence.targetId)}:`);for(const e of occurrence.evidence)lines.push(`    - ${plain(e.author)}, ${plain(e.id)}, [${e.start},${e.end}) code points: ${plain(JSON.stringify(e.quote))}`);}}
   for(const m of c.missing)lines.push('',`- Abținere (${m.targets.map(plain).join(', ')}; ${plain(m.reason)}): ${plain(m.text)}`);
  }
  const r=view.reciprocity.facts,t=view.rhythm.facts;lines.push('','### Reciprocitate','',
   `${r.self.messages}/${r.self.messages+r.partner.messages} mesaje; ${r.self.turns}/${r.self.turns+r.partner.turns} ture. Fapte, nu scor de echilibru sau personalitate.`,
   '','### Ritm','',`Intervale pozitive proprii: ${t.selfReplyTiming?.samples??0}; mediană: ${t.selfReplyTiming?.medianMs??'necunoscut'} ms.`,
   'Timestampuri SINTETICE ale corpusului QA; nu măsoară citirea, disponibilitatea sau comportamentul unor persoane reale.');
 }
 return lines.join('\n')+'\n';
}
export async function finalize(){
 const frozen=await verify(),report=await read('results.json'),names=await readdir(RUN);
 const complete=names.includes('completion.json'),reviews=await Promise.all(names.filter(n=>/^review-CTX3-.*\.json$/.test(n)).sort().map(read));
 const metrics={},labelOnlyMetrics={},reasonAgreement={};
 for(const center of CENTERS)for(const language of ['ro','en']){
  const rows=frozen.references.filter(r=>r.dimension===center&&r.language===language).map(reference=>{
   const p=report.cells.find(c=>c.conversationId===reference.conversationId&&c.targetId===reference.targetId&&c.center===center);
   return{reference,complete:p?.complete??false,prediction:p};});
  metrics[center+':'+language]=referenceMetrics(rows,center);
  const readable=rows.filter(r=>r.complete&&r.prediction?.value&&['support','counter','abstain'].includes(r.prediction.value.label));
  labelOnlyMetrics[center+':'+language]={...referenceMetrics(readable.map(r=>({...r,prediction:{...r.prediction,valid:true}})),center),
   planned:rows.length,unreadableOrIncomplete:rows.length-readable.length,
   diagnosticOnly:'Label component conditional on complete/readable output; ignoring mechanical status here does NOT validate or repair that output.'};
  const abstain=readable.filter(r=>r.reference.label==='abstain'&&r.prediction.value.label==='abstain');
  reasonAgreement[center+':'+language]={matchedAbstentionLabels:abstain.length,matchingReasonCodes:abstain.filter(r=>r.reference.reason===r.prediction.value.reason).length,
   note:'Agreement with AI reference reason, not automatic correctness of that reason or explanation.'};
 }
 const example=report.byConversation.find(c=>c.id==='CTX3-RO01');assert(example,'fixed-first-example');
 const result={version:report.version,complete,counts:report.counts,byCenterLanguage:metrics,labelOnlyMetrics,reasonAgreement,byCohort:report.metrics,budget:report.budget,
  conversations:report.byConversation.map(c=>({id:c.id,language:c.language,cohort:c.cohort,validCells:c.mechanicallyValidCells,plannedCells:c.plannedCells,
   completeAndValid:c.allCompleteAndValid,durationMs:c.durationMs,knownCostUSD:c.knownCostUSD,unknownCostAttempts:c.unknownCostAttempts})),
  reviews,exampleSelection:'First conversation in the frozen manifest, not best-performing case',
  referenceAgreementIsNotIndependentValidation:true,productAccepted:false,modelOutputsAndReferencesChanged:false};
 const sum=(rows,key)=>rows.reduce((n,r)=>n+(r[key]??0),0);
 const allMetrics=Object.values(metrics),readableMetrics=Object.values(labelOnlyMetrics);
 const lines=['# DeepInfra v3 — '+(complete?'raport de închidere':'PROGRES, lot neîncheiat'),'',
  'Model și protocol fixate. Concordanță cu referințe AI, nu validare umană independentă. Invalidele și lipsurile nu sunt transformate în abțineri corecte.',
  '',`Cereri: ${report.counts.attempted}/${report.counts.plannedRequests}; primite ${report.counts.received}; complete ${report.counts.complete}.`,
  `Judecăți valide mecanic: ${report.counts.mechanicallyValidJudgments}/${report.counts.plannedJudgments}.`,
  `Conversații integral valide: ${report.byConversation.filter(c=>c.allCompleteAndValid).length}/${report.byConversation.length}. Încheierea lotului nu înseamnă acceptarea rezultatelor.`,
  `Etichete coincidente: ${sum(readableMetrics,'rawLabelMatches')}/${sum(readableMetrics,'readableLabels')} citibile; valide și coincidente: ${sum(allMetrics,'contractValidCorrectLabels')}/${report.counts.plannedJudgments} planificate.`,
  '', '| Centru | Limbă | Etichete coincidente | Valide+coincidente | Macro-F1 | Recall S / C / A |', '| --- | --- | ---: | ---: | ---: | --- |'];
 for(const [key,m]of Object.entries(metrics)){const[c,l]=key.split(':');lines.push(`| ${title[c]} | ${l} | ${m.rawLabelMatches}/${m.plannedReferenceCells} | ${m.contractValidCorrectLabels}/${m.plannedReferenceCells} | ${number(m.macroF1)} | ${['support','counter','abstain'].map(k=>number(m.byClass[k]?.recall??null)).join(' / ')} |`);}
 lines.push('','Macro-F1 indisponibil când lipsește o clasă activă; eșantioanele corelate nu sunt observații independente.',
  '', '| Conversație | Valide / planificate | Durată s | Cost cunoscut USD |', '| --- | ---: | ---: | ---: |');
 for(const c of result.conversations)lines.push(`| ${c.id} | ${c.validCells}/${c.plannedCells} | ${number(c.durationMs/1000)} | ${c.unknownCostAttempts?String(c.knownCostUSD)+' cunoscut + cost necunoscut':c.knownCostUSD} |`);
 lines.push('',`Rezervă comună: ${report.budget.reservedUSD} USD / 1 USD. Cost cunoscut v1+v2+v3: ${report.budget.knownCostUSD} USD; încercări cu cost necunoscut: ${report.budget.unknownCostAttempts}.`,
  '', 'Relecturile sunt AI post-predicție, separat de referințele fixate. Cazurile contestate nu sunt reetichetate. Dovezile exacte nu demonstrează relevanța sau izolarea raționamentului de replicile ulterioare.',
  '', 'Exemplul complet este în participant-example.md. Nu există activare de scoruri, conversații reale, antrenare sau deploy.');
 lines.push('','## Decizii, abțineri și lipsuri','',
  'Tabelul următor folosește referințele AI neschimbate și numai celulele complete, mecanic valide. Corectitudinea dovezilor și a explicațiilor NU este dedusă din coincidența etichetelor.',
  '', '| Centru | S/C corecte | S/C greșite | Abțineri justificate | Oportunități ratate prin abținere | Invalide/lipsă |', '| --- | ---: | ---: | ---: | ---: | ---: |');
 for(const center of CENTERS){const ms=['ro','en'].map(l=>metrics[center+':'+l]);lines.push(`| ${title[center]} | ${sum(ms,'correctDecisions')} | ${sum(ms,'wrongDecisions')} | ${sum(ms,'justifiedAbstentions')} | ${sum(ms,'evaluableMissedByAbstention')} | ${sum(ms,'invalidOrUnavailable')} |`);}
 lines.push('','## Conversații principale și cazuri dificile','', '| Lot | Planificate | Valide | Etichete coincidente | Valide și coincidente |', '| --- | ---: | ---: | ---: | ---: |');
 for(const cohort of ['main','challenge']){const ms=Object.entries(report.metrics).filter(([k])=>k.endsWith(':'+cohort)).map(([,v])=>v);lines.push(`| ${cohort} | ${sum(ms,'plannedReferenceCells')} | ${sum(ms,'validReferenceCenters')} | ${sum(ms,'rawLabelMatches')} | ${sum(ms,'contractValidCorrectLabels')} |`);}
 lines.push('','## Relectură semantică documentată','',
  `${reviews.length} fișiere de relectură; ${sum(reviews,'reviewedCells')} celule recitite. Relectură AI post-predicție, nu evaluare umană independentă. Problemele dovezilor sunt documentate pe cazuri; nu există o estimare independentă a preciziei tuturor citatelor.`,
  '', 'Probleme concrete: întrebări/fapte atribuite Exprimării, cereri explicite ratate la Clarificare, reconsiderări proprii explicite ratate la Reflecție, lipsă de context transformată în counter și propagarea unei încălcări a restricției către Claritate/Continuitate.',
  '', 'Extrase din relectură (localizările și răspunsurile brute rămân în result-*.json):');
 for(const id of ['CTX3-RO01','CTX3-RO10','CTX3-EN12']){const review=reviews.find(r=>r.conversationId===id);for(const item of (review?.labelDisagreements??[]).slice(0,4))lines.push(`- ${id}, ${item.target}, ${title[item.center]}: ${plain(item.note)}`);}
 lines.push('','### Referințe contestate, păstrate neschimbate','',
  'Aceste dezacorduri nu sunt automat erori ale modelului. Nu excludem cazurile pentru a crește punctajul și nu transferăm răspunsurile modelului în referință.');
 for(const review of reviews)for(const d of review.referenceDisputes??[])lines.push(`- ${review.conversationId}, ${d.target}, ${title[d.center]}: referință ${d.fixedReference}; ${plain(d.note)}`);
 lines.push('','### Decizie și pasul justificat','',
  'Fezabilitatea tehnică a analizei după conversație este demonstrată numai pentru aceste intrări fictive de 10 ture: un apel per conversație, rezultate pe participanți și extragere exactă a dovezilor. Un timeout și erorile semantice împiedică acceptarea pentru produs.',
  '', 'Claritatea și Continuitatea au concordanță ridicată pe clasele reprezentate; nu au acoperirea tuturor claselor. Exprimarea, Clarificarea și Reflecția au erori neechivoce. Ascultarea recunoaște unele restricții, dar încă atribuie preluarea informației fără dovadă și confundă lipsa clarității cu un negativ.',
  '', 'Următorul pas recomandat este adjudecarea OFFLINE a celor 18 referințe contestate și a graniței privind inițierea clarificării, apoi decizia asupra contractului de produs în lumina erorilor neechivoce. Nu pornim alt lot, prompt, model sau antrenare automat.',
  '', 'Nu pretindem validare pe conversații reale de 15–30 minute, prevalență naturală, participanți multipli ori independența observațiilor. Reciprocitatea/Ritmul sunt calcule factuale pe timestampuri sintetice; interpretările de calitate rămân neacceptate.');
 await writeFile(join(RUN,'comparison.json'),JSON.stringify(result,null,2)+'\n');
 await writeFile(join(RUN,'report-v3.md'),lines.join('\n')+'\n');
 await writeFile(join(RUN,'participant-example.md'),exampleMarkdown(example));
 return result;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const r=await finalize();console.log(JSON.stringify({complete:r.complete,counts:r.counts,reviewFiles:r.reviews.length}));}
 catch(e){console.error(e.message);process.exitCode=1;}
}
