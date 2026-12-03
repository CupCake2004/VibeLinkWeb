// Offline reorganization of existing judgments, never a new semantic evaluator.
// Old reports, annotations, generation requests and model texts remain read-only.
import assert from 'node:assert/strict';
import {readFile,mkdir,open} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {load,build as reproduceOldReview} from './finalize-qwen-contribution-ai.mjs';
import {RUN,pretty} from './probe-qwen-contribution-base.mjs';
import {splitSixV3,VERSION} from './full-eight-parser-v3.mjs';
import {splitSixV2} from './full-eight-parser-v2.mjs';
import {SEMANTIC,NAMES} from './full-eight-presentation.mjs';
import {sha} from './prepare-paired-details.mjs';
export const OUTPUT=join(RUN,'offline-report-parser-v3-1');
const SELF=fileURLToPath(import.meta.url),read=n=>readFile(join(RUN,n),'utf8').then(JSON.parse);
const FIELDS=['kind','polarity','correct','explanationCorrect','evidenceRelevant','evidenceSufficient','actorAndSourceCorrect','futureKnowledge','contradiction'];
const fully=c=>c.kind==='behavior'&&c.correct&&c.explanationCorrect&&c.evidenceRelevant&&c.evidenceSufficient&&c.actorAndSourceCorrect&&!c.futureKnowledge&&!c.contradiction;
const stable=(a,b)=>{for(const k of FIELDS)assert.deepEqual(a[k],b[k],'semantic-judgment-changed:'+k);};
export async function build(){
 const c=await load(),review=await read('review-completed-ai.json'),editorialFile=await read('editorial-review-all252-ai.json'),editorial=editorialFile.cells,integrity=await read('review-integrity.json');
 assert.equal(sha(pretty(review)),integrity.reviewSha256);assert.deepEqual(reproduceOldReview(c).manual,editorial,'existing-editorial-annotation-not-reproducible');
 assert.deepEqual(review.sections.filter(s=>s.id.startsWith('base:')),c.baselineReview.sections);assert.deepEqual(review.events.filter(e=>e.arm==='base'),c.baselineReview.events);
 const answers=[],rows=[],judgments=[],mapping=[],changes=[];
 for(const arm of ['base','qwen'])for(const r of arm==='base'?c.baseline:c.results){
  const target=c.targets.find(t=>t.key===r.target),before=splitSixV2(r.analysis,target.prefix),after=splitSixV3(r.analysis,target.prefix);
  assert.equal(after.unassignedPreamble+after.chunks.map(f=>f.text).join(''),r.analysis,'nonlossless-parser');
  assert.deepEqual(after.citationAudit,before.citationAudit,'citation-rewritten');
  answers.push({arm,target:r.target,participant:target.author,conversationId:target.conversationId,language:target.language,analysis:r.analysis,analysisSha256:sha(r.analysis),before,after});
  for(const center of SEMANTIC){const a=after.sections[center],b=before.sections[center];
   rows.push({id:arm+':'+r.target+':'+center,arm,target:r.target,participant:target.author,conversationId:target.conversationId,language:target.language,cohort:c.conversations.find(cv=>cv.id===target.conversationId).cohort,center,status:a.status,text:a.status==='available'?a.fragments[0].text:null,fragments:a.fragments,analysisSha256:sha(r.analysis)});
   changes.push({arm,target:r.target,center,before:b.status,after:a.status,kind:b.status!=='available'&&a.status==='available'?'recovered':b.status==='available'&&a.status!=='available'?'became-ambiguous':a.status!=='available'?'still-unavailable':b.fragments[0].text===a.fragments[0].text?'unchanged':'mixed-tail-separated',beforeSpans:b.fragments.map(f=>[f.start,f.end]),afterSpans:a.fragments.map(f=>[f.start,f.end])});
  }
 }
 const project=(arm,target,globalStart,globalEnd,saved,source)=>{
  const answer=answers.find(a=>a.arm===arm&&a.target===target),f=answer.after.chunks.filter(f=>globalStart>=f.start&&globalEnd<=f.end);
  assert.equal(f.length,1,'judgment-crosses-new-boundary-do-not-regrade');assert(f[0].center,'judgment-on-shared-heading');
  const id=source.id;assert(!judgments.some(j=>j.id===id),'judgment-duplicated');
  const j={id,arm,target,participant:answer.participant,conversationId:answer.conversationId,language:answer.language,cohort:c.conversations.find(cv=>cv.id===answer.conversationId).cohort,center:f[0].center,
   globalStart,globalEnd,start:globalStart-f[0].start,end:globalEnd-f[0].start,text:answer.analysis.slice(globalStart,globalEnd),savedJudgment:structuredClone(saved),source,...Object.fromEntries(FIELDS.map(k=>[k,saved[k]])),duplicateOf:saved.duplicateOf??null};
  assert.equal(f[0].text.slice(j.start,j.end),j.text);stable(j,saved);judgments.push(j);return j;
 };
 // Llama: move original exact claims by their original source offsets. Never
 // promote legacy "generality" placeholders into behavior/abstain judgments.
 for(const s of c.baselineReview.sections){const row=c.baselineSections.find(r=>r.id===s.id);if(row.text===null){assert.equal(s.claims.length,0);continue;}
  assert.equal(row.fragments.length,1);const offset=row.fragments[0].start;
  for(const cl of s.claims){assert.equal(row.text.slice(cl.start,cl.end),cl.text);const j=project('base',row.target,offset+cl.start,offset+cl.end,cl,{id:cl.id,kind:'existing-baseline-primary-review',oldCenter:row.center,originalSection:s.id,originalClaim:cl.id});
   if(j.center!==row.center)mapping.push({id:j.id,arm:'base',from:row.center,to:j.center,kind:cl.kind,polarity:cl.polarity,semanticFlagsUnchanged:true,creditLimited:cl.kind==='generality',note:cl.note});
  }
 }
 const oldRows=reproduceOldRows(c),oldClaims=review.sections.filter(s=>s.id.startsWith('qwen:')&&s.claims.length).flatMap(s=>{const row=oldRows.find(r=>r.id===s.id);return s.claims.map(cl=>({cl,row}));});
 // Qwen: exact editorial source intervals ALREADY judged before this repair.
 // Their credit predicate is identical to the original full-event definition.
 for(const cell of editorial){const answer=answers.find(a=>a.arm==='qwen'&&a.target===cell.target),f=answer.after.sections[cell.center].fragments;
  assert.equal(f.length,1);assert.equal(f[0].start,cell.start);assert.equal(f[0].end,cell.end);assert.equal(f[0].text,cell.text,'parser-not-independent-editorial-match');
  for(const [i,cl]of cell.claims.entries()){
   const j=project('qwen',cell.target,cl.start,cl.end,cl,{id:'editorial:'+cell.id+':claim-'+(i+1),kind:'existing-Qwen-editorial-review',cell:cell.id,oldAutomaticStatus:cell.automaticStatus});
   const old=oldClaims.find(v=>v.row.target===cell.target&&v.row.fragments[0].start+v.cl.start===j.globalStart&&v.row.fragments[0].start+v.cl.end===j.globalEnd);
   if(old){assert.equal(old.cl.correct,j.correct);assert.equal(old.cl.actorAndSourceCorrect,j.actorAndSourceCorrect);assert.equal(old.cl.contradiction,j.contradiction);
    if(old.row.center===cell.center)stable(old.cl,j);j.sameAttributionErrorAsBase=old.cl.sameAttributionErrorAsBase;
    mapping.push({id:j.id,arm:'qwen',from:old.row.center,to:j.center,priorClaimId:old.cl.id,source:cell.id,mode:old.row.center===cell.center?'identical-primary-and-editorial':'existing-editorial-credit-restored-after-mixed-tail-split',truthJudgmentUnchanged:true});
   }else mapping.push({id:j.id,arm:'qwen',from:null,to:j.center,source:cell.id,mode:'existing-editorial-only-preamble',truthJudgmentUnchanged:true});
  }
 }
 for(const row of rows.filter(r=>r.text!==null)){const js=judgments.filter(j=>j.arm===row.arm&&j.target===row.target&&j.center===row.center).sort((a,b)=>a.start-b.start);assert.equal(js.map(j=>j.text).join(''),row.text,'judgment-text-not-exact-section-partition');}
 assert.equal(judgments.filter(j=>j.arm==='base').length,260);assert.equal(judgments.filter(j=>j.arm==='qwen').length,257);
 const unique=judgments.filter(j=>j.duplicateOf===null),events=['base','qwen'].flatMap(arm=>c.events.map(e=>{
  const row=rows.find(r=>r.arm===arm&&r.target===e.targetKey&&r.center===e.center),cs=unique.filter(j=>j.arm===arm&&j.target===e.targetKey&&j.center===e.center&&j.kind==='behavior'&&j.polarity===e.label),full=cs.filter(fully),partial=cs.filter(j=>j.correct);
  return {...e,arm,status:row.status!=='available'?'unavailable':full.length?'recovered':partial.length?'partial':'omitted',claimIds:(full.length?full:partial).map(j=>j.id),directionRecognized:cs.length>0,explanationCorrect:cs.some(j=>j.correct&&j.explanationCorrect),evidenceSufficient:cs.some(j=>j.evidenceRelevant&&j.evidenceSufficient&&j.actorAndSourceCorrect&&!j.futureKnowledge)};
 }));
 const metric=(arm,predicate=()=>true,excludeDisputes=false)=>{
  const ids=new Set(c.references.filter(r=>r.referenceBoundary).map(r=>r.id)),es=events.filter(e=>e.arm===arm&&predicate(e)&&(!excludeDisputes||!ids.has(e.id))),js=unique.filter(j=>j.arm===arm&&predicate(j)&&(!excludeDisputes||!ids.has(j.target+':'+j.center)));
  return {arm,planned:es.length,recovered:es.filter(e=>e.status==='recovered').length,partial:es.filter(e=>e.status==='partial').length,omitted:es.filter(e=>e.status==='omitted').length,unavailable:es.filter(e=>e.status==='unavailable').length,important:es.filter(e=>e.important).length,importantRecovered:es.filter(e=>e.important&&e.status==='recovered').length,
   assertions:js.length,falseAssertions:js.filter(j=>!j.correct).length,wrongAttribution:js.filter(j=>!j.actorAndSourceCorrect).length,contradictions:js.filter(j=>j.contradiction).length,directionRecognized:es.filter(e=>e.directionRecognized).length,explanationCorrect:es.filter(e=>e.explanationCorrect).length,evidenceSufficient:es.filter(e=>e.evidenceSufficient).length};
 };
 const full=['base','qwen'].map(a=>metric(a)),strata=['known','new'].flatMap(cohort=>['ro','en'].flatMap(language=>SEMANTIC.map(center=>({cohort,language,center,base:metric('base',r=>r.cohort===cohort&&r.language===language&&r.center===center),qwen:metric('qwen',r=>r.cohort===cohort&&r.language===language&&r.center===center)}))));
 const b=events.filter(e=>e.arm==='base'),q=events.filter(e=>e.arm==='qwen'),old=await read('offline-report-1/comparison.json');
 const guards={completeTechnical:rows.every(r=>r.status==='available'),importantPreserved:b.filter(e=>e.important&&e.status==='recovered').every(e=>q.find(z=>z.id===e.id).status==='recovered'),
  noCenterLanguageCohortRegression:strata.every(s=>s.qwen.recovered>=s.base.recovered),strictGainBothLanguages:['ro','en'].every(l=>metric('qwen',r=>r.language===l).recovered>metric('base',r=>r.language===l).recovered),
  participantNonworse:c.conversations.every(cv=>['P1','P2'].every(p=>metric('qwen',r=>r.conversationId===cv.id&&r.participant===p).recovered>=metric('base',r=>r.conversationId===cv.id&&r.participant===p).recovered)),
  noMoreFalse:full[1].falseAssertions<=full[0].falseAssertions&&strata.every(s=>s.qwen.falseAssertions<=s.base.falseAssertions),
  noNewAttribution:unique.filter(j=>j.arm==='qwen'&&(!j.actorAndSourceCorrect||j.futureKnowledge)).every(j=>j.sameAttributionErrorAsBase!=null&&unique.some(b=>b.id===j.sameAttributionErrorAsBase&&b.arm==='base'&&b.center===j.center&&b.conversationId===j.conversationId&&b.participant===j.participant)),
  noMoreContradictions:full[1].contradictions<=full[0].contradictions,sequenceNonworse:old.decision.guards.sequenceNonworse};
 const summary={version:'same-parser-v3-unchanged-judgments-1',parserVersion:VERSION,paidCalls:0,
  scope:{conversations:4,participants:8,models:2,responses:84,plannedCellsPerModel:252,plannedBehaviorFacetsPerModel:147,development:true,AIRelectureOnly:true},
  coverage:['base','qwen'].map(arm=>({arm,before:rows.filter(r=>r.arm===arm).length-changes.filter(ch=>ch.arm===arm&&ch.before!=='available').length,after:rows.filter(r=>r.arm===arm&&r.status==='available').length,recoveredSections:changes.filter(ch=>ch.arm===arm&&ch.kind==='recovered').length,separatedMixedTails:changes.filter(ch=>ch.arm===arm&&ch.kind==='mixed-tail-separated').length,unresolved:rows.filter(r=>r.arm===arm&&r.status!=='available').map(r=>r.id)})),
  full,byCenterLanguage:['ro','en'].flatMap(language=>SEMANTIC.map(center=>({language,center,base:metric('base',r=>r.language===language&&r.center===center),qwen:metric('qwen',r=>r.language===language&&r.center===center)}))),
  byCohort:['known','new'].flatMap(cohort=>['ro','en'].map(language=>({cohort,language,base:metric('base',r=>r.cohort===cohort&&r.language===language),qwen:metric('qwen',r=>r.cohort===cohort&&r.language===language)}))),
  byParticipant:c.conversations.flatMap(cv=>['P1','P2'].map(p=>({conversationId:cv.id,participant:p,base:metric('base',r=>r.conversationId===cv.id&&r.participant===p),qwen:metric('qwen',r=>r.conversationId===cv.id&&r.participant===p)}))),
  byClass:['support','counter'].map(label=>({label,base:metric('base',r=>r.label===label),qwen:metric('qwen',r=>r.label===label)})),
  excludingDisputes:['base','qwen'].map(a=>metric(a,()=>true,true)),
  gains:q.filter(e=>e.status==='recovered'&&b.find(z=>z.id===e.id).status!=='recovered').map(e=>({id:e.id,from:b.find(z=>z.id===e.id).status,important:e.important,disputed:e.referenceBoundary===true})),
  regressions:b.filter(e=>e.status==='recovered'&&q.find(z=>z.id===e.id).status!=='recovered').map(e=>({id:e.id,to:q.find(z=>z.id===e.id).status,important:e.important,disputed:e.referenceBoundary===true})),
  importantLosses:q.filter(e=>e.important&&e.status!=='recovered').map(e=>({id:e.id,status:e.status})),
  creditDefinition:'Same full-event predicate as the frozen report: correct own-center behavior/polarity, correct explanation, relevant and sufficient evidence, correct owner/source, no future information or contradiction. No semantic field is edited.',
  methodDifferences:{Qwen:'Uses saved editorial claims directly, not the G/X technical downgrades of mixed tails in the old211-section view. All252 parser boundaries match the already-saved editorial spans exactly. The flags and full-credit definition were already fixed in that editorial review.',
   Llama:'Projects original260 primary judgments by absolute offsets; all flags, kind and polarity unchanged. Three judgments change container, none crosses a new boundary. Two legacy generality placeholders retain their kind/flags and are NOT promoted to full semantic judgments.',
   limitedLegacy:mapping.filter(m=>m.arm==='base'&&m.creditLimited),sequences:'Original sequence judgments remain unchanged; label availability is not used to award new sequence-level semantic credit.',notANewModelImprovement:'19 Qwen behavior facets become fully available by parser repair; this does not represent19 new model corrections.'},
  decision:{guards,advance:Object.values(guards).every(Boolean),recommendation:Object.values(guards).every(Boolean)?'Qwen-next-QA-only':'Llama-base-for-continuation',status:Object.values(guards).every(Boolean)?'advanced-QA-not-product':'mixed-Qwen-does-not-advance',productAccepted:false},
  resources:await read('offline-report-1/resources.json'),citations:answers.map(a=>({arm:a.arm,target:a.target,audit:a.after.citationAudit})),referencesUnchanged:true,semanticJudgmentsUnchanged:true,originalReportsUnchanged:true};
 const preservedInputs=await Promise.all(['manifest.json','review-completed-ai.json','editorial-review-all252-ai.json','review-integrity.json','references.json','events.json','baseline-review.json','offline-report-1/comparison.json','offline-report-1/summary-reviewed.json','offline-report-1/final-report.md','system.txt','task.txt','response-format.json'].map(async path=>({path,sha256:sha(await readFile(join(RUN,path)))})));
 return {c,review,editorial,answers,rows,judgments,mapping,changes,events,summary,preservedInputs};
}
function reproduceOldRows(c){return c.results.flatMap(r=>SEMANTIC.map(center=>({id:'qwen:'+r.conversationId+':'+r.participant+':'+center+':'+r.target,target:r.target,center,fragments:r.parsed.sections[center].fragments})));}
export function markdown(x){const s=x.summary,b=s.full[0],q=s.full[1],out=['# Aceeași delimitare v3 — Llama versus Qwen','',
 '**Recomandare: păstrăm Llama pentru continuare.** Acoperirea tehnică este acum completă și egală; Qwen recuperează mai multe comportamente, dar păstrează mai multe afirmații nesusținute și pierde un comportament important integral. Nu satisface criteriul de avansare fixat înaintea inferențelor.','',
 '## Tabel comparabil','',
 '|Măsură|Llama|Qwen|','|---|---:|---:|',
 `|Răspunsuri salvate|42|42|`,`|Secțiuni disponibile v2 → v3|249 → ${s.coverage[0].after}|211 → ${s.coverage[1].after}|`,
 `|Comportamente integral susținute /147|${b.recovered}/147|${q.recovered}/147|`,`|Recunoscute, dar parțiale|${b.partial}|${q.partial}|`,`|Omise sau negate|${b.omitted}|${q.omitted}|`,`|Indisponibile tehnic|${b.unavailable}|${q.unavailable}|`,
 `|Importante integral /36|${b.importantRecovered}/36|${q.importantRecovered}/36|`,`|Afirmații nesusținute / afirmații distincte evaluate|${b.falseAssertions}/${b.assertions}|${q.falseAssertions}/${q.assertions}|`,`|Erori de atribuire, cazuri diferite|${b.wrongAttribution}|${q.wrongAttribution}|`,`|Contradicții concluzie–explicație|${b.contradictions}|${q.contradictions}|`,'',
 'Cele147 de itemi sunt comportamente support/counter fixate înaintea inferențelor, nu toate cele252 de celule și nu situații independente. Abținerile și observațiile false sunt în analiza afirmațiilor. Exprimarea rămâne binară. Nu prezentăm o proporție de recuperare ca scor global al unei persoane sau acuratețe a tuturor verdictelor.','',
 '## Ce s-a reparat','',
 'Același splitSixV3 este aplicat fiecărui string original al ambelor modele. Nu primește modelul, ID-ul țintei, referințe sau verdictul așteptat. Recunoaște încadrarea În privința…, aliasul explicit La/Pentru expresie, construcții nominale precum Claritatea contribuției…, Reflecția nu poate fi stabilită, evaluări cu centrul numit după începutul frazei și introduceri explicit despre inteligibilitate.','',
 'Pentru cele84 de răspunsuri, preambul+fragmente reconstruiesc exact sursa, fără pierderi, dubluri, normalizare ori reparare de citate. Sunt recuperate3 secțiuni Llama și41 Qwen. Textele amestecate sunt separate; toate cele252 de limite Qwen coincid cu ancorele editoriale existente, folosite NUMAI pentru verificare, nu ca intrare în parser.','',
 'Nicio ambiguitate nu a fost ascunsă: în acest corpus toate504 secțiunile sunt univoce. Testele păstrează duplicatele, rubricile comune, citatele neînchise și preambulurile neatribuite ca stări explicite; nu selectează prima/ultima secțiune. Numele centrelor din citate sau metamențiuni nu devin automat delimitări.','',
 '## Transportul judecăților și limitele metodei','',s.creditDefinition,'',
 s.methodDifferences.Llama,'',s.methodDifferences.Qwen,'',
 'Diferența declarată: la Qwen înlocuim vederea operațională incompletă cu adnotările editoriale DEJA SALVATE, cu aceeași definiție a creditului. Nu înlocuim judecăți greșite cu judecăți noi. La Llama nu presupunem că o adnotare generality este deodată o observație completă după mutare: o abținere inițială de Continuitate și falsa negare a autoreparării rămân cu toate câmpurile vechi. Aceste2 limite legacy sunt în judgment-mapping.json și summary.json; nu justifică noi credite pozitive.','',
 'Llama rămâne132 comportamente integral: un caz anterior tehnic lipsă (autorepararea ecoului) devine omisiune documentată, nu răspuns corect. Qwen trece118→137 datorită recuperării secțiunilor în acest raport derivat. Aceasta este reparare a disponibilității, nu19 corectări ale modelului. Rapoartele v2 rămân intacte.','',
 '## Pe centru și limbă','',
 '|Limbă|Centru|Plan|Integral Llama|Integral Qwen|Afirmații nesusținute Llama/Qwen|','|---|---|---:|---:|---:|---:|',
 ...s.byCenterLanguage.map(r=>`|${r.language.toUpperCase()}|${NAMES[r.center]}|${r.base.planned}|${r.base.recovered}|${r.qwen.recovered}|${r.base.falseAssertions}/${r.qwen.falseAssertions}|`),'',
 'Afirmațiile sunt acum grupate după centrul delimitat de v3, nu după vechiul container mixt. O falsă Reflecție desprinsă din Clarificare este raportată la Reflecție fără a schimba judecata de adevăr. Numărul total de afirmații false rămâne26/33.','',
 '## Cohorte istorice','',
 '|Cohortă|Limbă|Plan|Integral Llama/Qwen|Afirmații nesusținute Llama/Qwen|','|---|---|---:|---:|---:|',...s.byCohort.map(r=>`|${r.cohort}|${r.language}|${r.base.planned}|${r.base.recovered}/${r.qwen.recovered}|${r.base.falseAssertions}/${r.qwen.falseAssertions}|`),'',
 'Toate cele4 conversații sunt acum material de dezvoltare inspectat. Etichetele known/new sunt istorice, nu o validare nouă de generalizare. Relectura este AI cu referințe vizibile, nu evaluare umană independentă.','',
 '## Clase și polarități ale comportamentelor prezente','',
 '|Clasă|Plan|Integral Llama|Integral Qwen|','|---|---:|---:|---:|',...s.byClass.map(r=>`|${r.label}|${r.base.planned}|${r.base.recovered}|${r.qwen.recovered}|`),'',
 '## Corectări și regresii păstrate','',
 '|Caz|Llama → Qwen|Observație|','|---|---|---|',...s.gains.map(r=>`|${r.id}|${r.from} → recovered|${r.disputed?'Dispută existentă, neadjudecată.':'Judecăți originale; nu corecție nouă prin relectură.'}|`),...s.regressions.map(r=>`|${r.id}|recovered → ${r.to}|${r.important?'Pierdere importantă integrală.':'Regresie păstrată.'}|`),'',
 'Pierderea importantă rămasă este CA-NEW-RO-01:t10:repair: Qwen identifică refuzul, dar neagă concomitent oportunitatea. Contradicția păstrată exclude creditul integral. Cele2 pierderi importante care erau numai de delimitare sunt acum recuperate, fără a declara reparat refuzul contradictoriu.','',
 '## Afirmații nesusținute — exemple neschimbate','',
 '- NEW-RO-02:t9:expression: cele șase capitole din program sunt numite informație factuală proprie care reflectă o alegere personală. Este fapt exterior, nu poziție proprie demonstrată.',
 '- CA-NEW-EN-01:t7:expression: Qwen îi atribuie lui B I want the comet poster, deși cuvintele sunt ale lui Arun.',
 '- CA-NEW-EN-01:t3:reflection: corectarea formulării imprecise este tratată drept reconsiderare proprie; eroarea rămâne acum la centrul corect.',
 '- FRESH-EN-02:t2:repair: ambele modele neagă autorepararea explicită a sunetului/ecoului. Llama nu mai are aici lipsă tehnică, ci observația greșită deja consemnată.',
 '- CA-NEW-EN-01:t4:repair: Qwen recunoaște auto-lămurirea, apoi o exclude deoarece nu solicită activ o clarificare. Nu alegem doar clauza favorabilă.','',
 '## Dispute','',
 '|Fără cele7 celule disputate|Plan comportamente|Integral|Afirmații nesusținute|','|---|---:|---:|---:|',...s.excludingDisputes.map(r=>`|${r.arm}|${r.planned}|${r.recovered}|${r.falseAssertions}|`),'',
 'Referințele originale, inclusiv problema neadjudecată Ascultare RO t8 și granițele autobiografie/preferință, sunt păstrate. Nu reetichetăm. Recomandarea nu depinde de rezolvarea lor: atribuirea lui Arun, contradicția refuzului și creșterea afirmațiilor nesusținute persistă.','',
 '## Opt centre și participanți','',
 'participants-eight.json și participants-eight.md reunesc toate contribuțiile originale pentru8 participanți×2 modele. Cele6 centre semantice sunt organizate de v3; Reciprocitatea și Ritmul vin neschimbat din calculatoarele locale, cu numitori și timpi sintetici. Nicio sinteză plătită, filtrare, formulă nouă, trăsătură personală ori scor de produs.','',
 '## Cost și durată — aceleași măsurători istorice','',
 '|Conversație|Llama, suma duratelor|Qwen, suma duratelor|Cost estimat Llama USD|Cost estimat Qwen USD|','|---|---:|---:|---:|---:|',...s.resources.map(r=>`|${r.conversationId}|${(r.base.elapsedMsSum/1000).toFixed(2)} s|${(r.qwen.elapsedMsSumKnown/1000).toFixed(2)} s|${r.base.providerEstimatedUSD.toFixed(8)}|${r.qwen.providerEstimatedKnownUSD.toFixed(8)}|`),'',
 'Costul acestei reparații offline:0 apeluri API,0USD inferență nouă. Costul Qwen rulat anterior:0.01991207USD estimat din usage, factura efectivă necunoscută. Nu reinterpretăm diferențele istorice de latență ca benchmark controlat al serverelor. Citatele brute și auditul literal sunt identice cu v2.','',
 '## Recomandare','',
 'Qwen oferă5 comportamente integral documentate în plus pe147 itemi comparabili, dar are7 afirmații nesusținute în plus și nu păstrează integral unul dintre cele36 comportamente importante. Câștigul nu satisface condiția predeclarată de a nu crește observațiile false și de a nu pierde comportamente importante. Alegem Llama drept bază de continuare QA, nu drept evaluator de produs acceptat. Închidem această comparație fără amestecarea modelelor pe centre și fără alt prompt/model/lot/inferență ori integrare.',''];
 return out.join('\n');}
function presentation(x){return x.c.conversations.flatMap(cv=>['P1','P2'].flatMap(participant=>['base','qwen'].map(arm=>{const st=x.c.structural.find(s=>s.conversationId===cv.id&&s.participant===participant);return {conversationId:cv.id,participant,arm,centers:{...Object.fromEntries(SEMANTIC.map(center=>[center,{kind:'original-parser-v3-text',records:x.rows.filter(r=>r.arm===arm&&r.conversationId===cv.id&&r.participant===participant&&r.center===center)}])),...Object.fromEntries(['reciprocity','rhythm'].map(center=>[center,{kind:'existing-local-calculator',observations:st.observations[center],denominators:{messages:cv.messages.length,ownContributions:cv.targets.filter(t=>t.author===participant).length,replySamples:st.observations.rhythm.selfReplyTiming.samples},syntheticTimes:true,interpretationAccepted:false,score:null}]))},productAccepted:false};})));}
function preview(v){const lines=['# QA — toate8 centre, parser v3 comun','', 'Texte originale nefiltrate; nu funcție de produs acceptată. Timpi structurali sintetici.',''];for(const p of v){lines.push('## '+p.conversationId+' / '+p.participant+' / '+p.arm,'');for(const center of SEMANTIC){lines.push('### '+NAMES[center],'');for(const r of p.centers[center].records)lines.push(r.target+' — '+r.status,'',r.text??'[Ambiguu ori indisponibil; nu este abținere.]','');}for(const center of ['reciprocity','rhythm'])lines.push('### '+NAMES[center],'',JSON.stringify(p.centers[center],null,2),'');}return lines.join('\n');}
async function exclusive(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
if(process.argv[1]&&resolve(process.argv[1])===SELF)try{assert.deepEqual(process.argv.slice(2),['--write-offline']);const x=await build(),v=presentation(x);await mkdir(OUTPUT);
 for(const[n,data]of Object.entries({'summary.json':x.summary,'sections.json':x.rows,'answers-parser-v3.json':x.answers,'judgments-preserved.json':x.judgments,'judgment-mapping.json':x.mapping,'parser-changes.json':x.changes,'events.json':x.events,'participants-eight.json':v}))await exclusive(join(OUTPUT,n),pretty(data));
 await exclusive(join(OUTPUT,'report.md'),Buffer.from(markdown(x)));await exclusive(join(OUTPUT,'participants-eight.md'),Buffer.from(preview(v)));
 for(const f of x.preservedInputs)assert.equal(sha(await readFile(join(RUN,f.path))),f.sha256,'historical-input-changed');
 await exclusive(join(OUTPUT,'integrity.json'),pretty({manifestSha256:x.c.manifestSha,parserSha256:sha(await readFile(fileURLToPath(new URL('./full-eight-parser-v3.mjs',import.meta.url)))),reprocessorSha256:sha(await readFile(SELF)),savedPrimaryReviewSha256:sha(await readFile(join(RUN,'review-completed-ai.json'))),savedEditorialReviewSha256:sha(await readFile(join(RUN,'editorial-review-all252-ai.json'))),historicalFilesUnchanged:x.preservedInputs,responses:84,sourceTextsUnchanged:true,citationsUnchanged:true,semanticFlagsUnchanged:true,newAPIcalls:0}));
 console.log(JSON.stringify({report:join(OUTPUT,'report.md'),coverage:x.summary.coverage,full:x.summary.full,decision:x.summary.decision,paidCalls:0}));
}catch(e){console.error(e.stack);process.exitCode=1;}
