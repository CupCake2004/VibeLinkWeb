// Offline numeric-impact simulation. No paid mode, API key, prompt edits, or application wiring.
import assert from 'node:assert/strict';
import {readFile,mkdir,open} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {SCHEMA} from './probe-minimal-analysis.mjs';
import {userText} from './probe-fresh-paired-eight.mjs';
import {splitSixV2,VERSION as PARSER} from './full-eight-parser-v2.mjs';
import {NAMES} from './full-eight-presentation.mjs';
import {referenceStructuralTrace,minimizeStructuralTrace,STRUCTURAL_REFERENCE_VERSION} from '../structural-arithmetic-reference.mjs';
import {VERSION,SEMANTIC,TERNARY,simulate} from './participant-indicator-qa.mjs';

const ROOT=resolve('output/private-evaluation'),SELF=fileURLToPath(import.meta.url);
export const OUT=join(ROOT,'2026-11-11-postanalysis-participant-indicators-1');
export const INPUTS=[
 {lot:'known',directory:'2026-11-08-postanalysis-full-eight-1',manifestSha256:'bf72c28a2065bb1a95756112a5a67254aa1f3e540086dfdccb1ed3eaae05505f',planned:144,measured:144,
  review:'semantic-judgments.json',structural:'structural-facts.json'},
 {lot:'fresh-base',directory:'2026-11-09-postanalysis-fresh-paired-eight-1',manifestSha256:'18f3b6cf3d029ba66901e8b267e01c4c5a440145972ca0ae4db8605598791674',planned:288,measured:276,
  review:'offline-review-v1/comparison.json',structural:'structural.json'}
];
const hash=b=>createHash('sha256').update(b).digest('hex'),pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
export async function loadOriginals(){
 const inventory=new Map(),cells=[],structures=[],lots=[];let configuration=null,task=null;
 const load=async p=>{const b=await readFile(p);inventory.set(p,{path:p,bytes:b.length,sha256:hash(b)});return b;};
 const obj=async p=>JSON.parse(await load(p));
 for(const input of INPUTS){
  const dir=join(ROOT,input.directory),mb=await load(join(dir,'manifest.json'));assert.equal(hash(mb),input.manifestSha256,'wrong-original-manifest');const m=JSON.parse(mb);
  assert.equal(m.model,'meta-llama/Llama-3.3-70B-Instruct-Turbo');assert.equal(m.endpoint,'https://api.deepinfra.com/v1/openai/chat/completions');
  const artifact=async name=>{const b=await load(join(dir,name)),a=m.artifacts.find(a=>a.path===name);assert(a,'source-not-pinned-by-original-manifest');assert.equal(hash(b),a.sha256,'original-frozen-artifact-changed');return JSON.parse(b);};
  const convs=await artifact('conversations.json'),targets=await artifact('targets.json'),refs=await artifact('references.json'),sts=await artifact(input.structural);
  const review=await obj(join(dir,input.review)),rows=input.lot==='known'?review.rows:review.map(r=>r.base);
  assert.equal(rows.length,input.planned);assert.equal(refs.length,input.planned);assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  const rm=new Map(rows.map(r=>[r.id,r])),refm=new Map(refs.map(r=>[r.id,r])),requests=m.requests.filter(q=>!q.arm||q.arm==='base');
  assert.equal(requests.length*6,input.planned);assert(requests.every(q=>!q.arm||q.arm==='base'));
  let freshProofs=null;if(input.lot==='known'){
   const proof=await obj(join(dir,'verification.json')),pin=proof.outputs.find(a=>a.path===input.review);assert(pin);assert.equal(inventory.get(join(dir,input.review)).sha256,pin.sha256,'historical-review-proof-mismatch');
  }else freshProofs=await obj(join(dir,'offline-review-v1/proofs.json'));
  const done=await obj(join(dir,'completion.json')),results=new Map();
  for(const q of requests){
   const bb=await load(join(dir,q.body.path));assert.equal(hash(bb),q.body.sha256);const body=JSON.parse(bb),t=targets.find(t=>t.key===q.target),conv=convs.find(c=>c.id===q.conversationId);assert(t&&conv);
   assert.equal(t.author,q.author);assert.equal(t.id,q.turnId);assert.equal(t.ordinal,q.ordinal);assert.equal(t.conversationId,conv.id);assert.equal(q.inputLanguage,conv.language);
   assert.deepEqual(t.prefix,conv.messages.slice(0,q.ordinal+1));assert.deepEqual(t.B,[t.prefix.at(-1).id]);assert.equal(t.prefix.at(-1).author,q.author);
   assert.deepEqual(t.A,q.ordinal?[t.prefix.at(-2).id]:[]);assert.deepEqual(q.A,t.A);assert.deepEqual(q.B,t.B);assert.deepEqual(q.visibleMessages,t.prefix.map(m=>m.id));
   const {messages,...generationAndSchema}=body;assert.deepEqual(body.response_format.json_schema.schema,SCHEMA);
   if(configuration===null){configuration={modelAndGenerationAndSchema:generationAndSchema,system:messages[0]};task=messages[1].content.split('</conversatie>\n\n')[1];assert(task);}
   assert.deepEqual({modelAndGenerationAndSchema:generationAndSchema,system:messages[0]},configuration,'base-configurations-differ');
   assert.equal(messages[1].content,userText(t,task),'eligible-prefix-or-task-changed');
   let result=null;try{result=await obj(join(dir,'result-'+q.id+'.json'));}catch(e){if(e.code!=='ENOENT')throw e;}
   if(result){assert.equal(result.requestSha256,q.body.sha256);assert.equal(result.manifestSha256,input.manifestSha256);assert.equal(result.target,q.target);assert.equal(result.participant,q.author);assert.equal(result.conversationId,conv.id);}
   const measured=Boolean(result?.completeReply&&result?.usableAnalysis),parsed=measured?splitSixV2(result.analysis,t.prefix):null;
   if(measured){assert.equal(await load(join(dir,'analysis-'+q.id+'.txt')).then(b=>b.toString('utf8')),result.analysis);assert.deepEqual(JSON.parse(result.reply),{analysis:result.analysis});
    if(freshProofs){const p=freshProofs.find(p=>p.request===q.id&&p.arm==='base');assert(p);assert.equal(p.requestSha256,q.body.sha256);assert.equal(p.analysisSha256,hash(Buffer.from(result.analysis)));assert.equal(p.replySha256,hash(Buffer.from(result.reply)));}}
   results.set(q.target,{measured,result,parsed});
   for(const center of SEMANTIC){
    const id=t.key+':'+center,h=rm.get(id),ref=refm.get(id);assert(h&&ref,'missing-original-cell');
    assert.equal(h.target,t.key);assert.equal(h.center,center);assert.equal(h.participant,q.author);assert.equal(h.language,conv.language);assert.equal(h.conversationId,conv.id);
    assert.equal(ref.targetKey,t.key);assert.equal(ref.targetId,t.id);assert.equal(ref.conversationId,conv.id);assert.equal(ref.language,conv.language);assert.equal(ref.author,q.author);assert.equal(ref.center,center);
    assert.equal(h.reference,ref.label);assert.equal(Boolean(h.referenceBoundary),Boolean(ref.referenceBoundary));assert.equal(h.referenceAlternative??null,ref.alternative??null);
    assert.equal(!h.technicalUnavailable,measured,'QA-and-receipt-measurement-disagree');if(input.lot==='fresh-base')assert.equal(h.arm,'base');
    const interpreted=h.interpretedLabel;assert(interpreted===null||['support','counter','abstain'].includes(interpreted));
    if(!measured)assert.equal(interpreted,null);if(h.contradiction)assert.equal(interpreted,null,'contradictory-original-has-a-coded-label');
    if(measured){const text=h.claimAsWritten??h.analysisAsWritten;assert(typeof text==='string'&&result.analysis.includes(text),'QA-interpretation-not-linked-to-original-prose');
     const qhash=h.analysisSha256??h.reviewLocator?.analysisSha256;assert.equal(qhash,hash(Buffer.from(result.analysis)),'review-linked-to-different-analysis');}
    cells.push({id,lot:input.lot,conversationId:conv.id,participant:q.author,language:conv.language,contribution:t.id,ordinal:t.ordinal,center,
     referenceLabel:ref.label,modelLabel:interpreted,measured,contradictory:Boolean(h.contradiction),disputed:Boolean(ref.referenceBoundary),referenceAlternative:ref.alternative??null,
     automaticParserAvailable:measured&&parsed.sections[center].status==='available',automaticParserStatus:measured?parsed.sections[center].status:result?'technical-unavailable':'not-attempted',
     QAInterpretationStatus:!measured?'not-measured':interpreted===null?h.contradiction?'contradictory':'inconclusive':'interpreted-label-available',
     measurementReason:measured?'complete-base-response-with-existing-QA-rereading':result?(result.transport?.error??'incomplete-or-invalid-base-response'):'request-not-attempted',
     provenance:{sourceDirectory:dir,manifestSha256:input.manifestSha256,arm:'base',request:q.id,requestPath:join(dir,q.body.path),requestSha256:q.body.sha256,
      resultPath:join(dir,'result-'+q.id+'.json'),resultPresent:result!==null,resultSha256:result?inventory.get(join(dir,'result-'+q.id+'.json')).sha256:null,analysisSha256:measured?hash(Buffer.from(result.analysis)):null,
      reviewPath:join(dir,input.review),reviewSha256:inventory.get(join(dir,input.review)).sha256,reviewCellId:h.id,reviewLocator:h.reviewLocator??(measured?{start:h.claimStartUTF16,end:h.claimEndUTF16,offsetUnit:'UTF-16-code-units'}:null),
      referencesPath:join(dir,'references.json'),referencesSha256:inventory.get(join(dir,'references.json')).sha256,referenceId:ref.id,
      labelOrigin:'Saved AI rereading of prose, NOT endpoint-emitted label. No new semantic extraction or adjudication.',independentHumanValidation:false},
     qualityNotAnEligibilityFilter:{conclusionAgreement:h.conclusionAgreement,concreteCorrectExplanation:h.concreteCorrectExplanation,evidenceSufficient:h.evidenceSufficient,note:h.note}});
   }
  }
  for(const conv of convs){
   const complete=conv.targets.every(t=>results.get(conv.id+':'+t.id)?.measured===true);
   for(const cell of cells.filter(c=>c.lot===input.lot&&c.conversationId===conv.id))cell.conversationCompletelyMeasured=complete;
   assert.equal(conv.timestampProvenance,'synthetic-send-times-not-real-session');for(const participant of ['P1','P2']){
    const s=sts.find(s=>s.conversationId===conv.id&&s.participant===participant);assert(s);
    const trace=minimizeStructuralTrace(conv.sourceMessages.map(m=>({id:m.id,senderUid:m.author,sentAtMs:m.sentAtMs})),participant);assert.deepEqual(trace,s.trace,'structural-trace-changed');
    const check=referenceStructuralTrace(trace);assert.deepEqual(check.reciprocity,s.observations.reciprocity);assert.deepEqual(check.rhythm,s.observations.rhythm);assert.equal(check.status,s.observations.status);
    assert.equal(s.observations.scores,null);assert.equal(s.interpretationAccepted,false);
    structures.push({lot:input.lot,conversationId:conv.id,language:conv.language,participant,sourcePath:join(dir,input.structural),sourceSha256:inventory.get(join(dir,input.structural)).sha256,
     plannedMessages:conv.messages.length,structurallyObservedMessages:trace.length,semanticConversationCompletelyMeasured:complete,
     timestampProvenance:conv.timestampProvenance,syntheticTimes:true,units:{messageCounts:'messages',turnCounts:'turns',shares:'ratio in [0,1], NOT a quality score',replyTiming:'milliseconds',timingSamples:'eligible cross-speaker send-time intervals'},
     original:s,independentArithmeticRechecked:true,independentCalculatorVersion:STRUCTURAL_REFERENCE_VERSION,productInterpretation:null});
   }
  }
  const subset=cells.filter(c=>c.lot===input.lot);assert.equal(subset.length,input.planned);assert.equal(subset.filter(c=>c.measured).length,input.measured);
  lots.push({...input,measuredCells:subset.filter(c=>c.measured).length,unmeasuredCells:subset.filter(c=>!c.measured).length,conversations:convs.length,participants:convs.length*2,
   plannedContributions:requests.length,measuredContributions:[...results.values()].filter(x=>x.measured).length,
   completelyMeasuredConversations:convs.filter(conv=>conv.targets.every(t=>results.get(conv.id+':'+t.id)?.measured)).map(c=>c.id),
   automaticParserAvailableCells:subset.filter(c=>c.automaticParserAvailable).length,disputedPlannedCells:subset.filter(c=>c.disputed).length,
   measuredInconclusiveInterpretations:subset.filter(c=>c.measured&&c.modelLabel===null).length,measuredContradictoryInterpretations:subset.filter(c=>c.measured&&c.contradictory).length,
   incompleteRunState:input.lot==='known'?done.stopped:done.stopped??done.arms?.base?.transport?.unattempted,sourceManifest:join(dir,'manifest.json')});
 }
 for(const name of ['participant-indicator-qa.mjs','simulate-participant-indicators.mjs','test-participant-indicator-qa.mjs','full-eight-parser-v2.mjs','probe-fresh-paired-eight.mjs','probe-minimal-analysis.mjs','../structural-arithmetic-reference.mjs'])await load(fileURLToPath(new URL('./'+name,import.meta.url)));
 assert.equal(inventory.get(fileURLToPath(new URL('./full-eight-parser-v2.mjs',import.meta.url))).sha256,'acf4f04888fe04695cd914f814a7c2e9b4678615fd10b2e86e4a8a709ff6149b');
 return{cells,structures,lots,configuration,task,sourceInventory:[...inventory.values()].sort((a,b)=>a.path.localeCompare(b.path)),parser:PARSER};
}

const fmt=x=>x===null?'null':Number.isInteger(x)?String(x):x.toFixed(6);
const votes=x=>`S=${x.support}; C=${x.counter}; A=${x.abstain}; I=${x.inconclusive} (contrad. ${x.contradictory})`;
function table(result){
 const lines=['# Tabel complet — participant și centru','',
  'Simulare QA pe interpretări AI salvate. S/C/A/I sunt numărări, nu etichete emise de API. Counter înseamnă comportament contrar rubricii, nu eroare a modelului. Procentele sunt condiționate de S+C; abținerile, neconcludentele și lipsurile tehnice rămân separate.','',
  '| Lot | Conversație | Participant | Centru | Planificate | Măsurate | Parser disponibil | Referință S/C/A/I | Model S/C/A/I | Numitor ref/model | P ref | P model | Δ model−ref (pp) | Abs Δ (pp) | Disputate măsurate |',
  '|---|---|---|---|---:|---:|---:|---|---|---|---:|---:|---:|---:|---:|'];
 for(const g of result.numeric)lines.push(`| ${g.lot} | ${g.conversationId} | ${g.participant} | ${NAMES[g.center]} | ${g.planned} | ${g.measured} | ${g.automaticParserAvailableMeasured} | ${votes(g.referenceCounts)} | ${votes(g.modelCounts)} | ${g.reference.denominator}/${g.model.denominator} | ${fmt(g.reference.percentage)} | ${fmt(g.model.percentage)} | ${fmt(g.signedDifferencePP)} | ${fmt(g.absoluteDifferencePP)} | ${g.disputedMeasured} |`);
 lines.push('','## Exprimare — număr de contribuții cu poziție proprie, fără scor','',
  '| Lot | Conversație | Participant | Planificate | Măsurate | Poziție proprie ref | Poziție proprie model | Abțineri ref/model | Neconcludente model | Parser disponibil | Disputate |',
  '|---|---|---|---:|---:|---:|---:|---|---:|---:|---:|');
 for(const g of result.expression)lines.push(`| ${g.lot} | ${g.conversationId} | ${g.participant} | ${g.planned} | ${g.measured} | ${fmt(g.reference.identifiedOwnContributions)} | ${fmt(g.model.identifiedOwnContributions)} | ${g.referenceCounts.abstain}/${g.modelCounts.abstain} | ${g.modelCounts.inconclusive} | ${g.automaticParserAvailableMeasured} | ${g.disputedMeasured} |`);
 lines.push('','Valorile null și motivele exacte sunt în indicators.json. Procentele identice pot avea numărări și etichete diferite; toate contribuțiile și traseele lor sunt în celule-provenienta.json.','');return lines.join('\n');
}
function report(c,results){
 const primary=results.primary,agg=primary.aggregates.filter(a=>a.center===null&&a.language===null),fresh=agg.find(a=>a.lot==='fresh-base');
 const la=primary.aggregates.find(a=>a.lot==='fresh-base'&&a.center==='listening'&&a.language===null);
 const amplified=results.withoutDisputes.numeric.filter(g=>{const old=primary.numeric.find(o=>o.lot===g.lot&&o.conversationId===g.conversationId&&o.participant===g.participant&&o.center===g.center);return g.absoluteDifferencePP!==null&&old.absoluteDifferencePP!==null&&g.absoluteDifferencePP>old.absoluteDifferencePP;});
 const special=(conv,p)=>primary.numeric.find(g=>g.conversationId===conv&&g.participant===p&&g.center==='listening');
 const en=special('FRESH-EN-03','P1'),ro=special('FRESH-RO-01','P1');
 const lines=['# Impactul erorilor asupra indicatorilor — prototip offline','',
  'Calcul realizat exclusiv din baza pe ture și relecturile QA existente. Fără inferențe noi, prompt nou, verificator semantic, integrare, bare sau scoruri activate. Interpretările sunt AI, nu verdicte explicite returnate de endpoint și nu validare umană independentă.','',
  '## Surse și identitate','',...c.lots.map(l=>`- ${l.lot}: ${l.directory}; ${l.planned} celule planificate, ${l.measuredCells} măsurate, ${l.unmeasuredCells} nemăsurate; ${l.conversations} conversații, ${l.participants} participanți; parser v2 disponibil în ${l.automaticParserAvailableCells} celule.`),'',
  'Modelul, system promptul, sarcina, schema minimală, parametrii și formatterul sunt identice între loturi. Fiecare request, autor, contribuție B, A, prefix fără viitor, centru, referință și interpretare QA a fost legat de sursă și hash. Brațul candidate nu intră în calcul. Contextul inițial al lotului este păstrat; nu reutilizăm numai subsetul de patru conversații al controlului integral.','',
  '## Formula și numitorii','',
  'Pentru Claritate, Continuitate, Ascultare, Clarificare și Reflecție: P = 100 × S / (S+C). Numărătorile și procentul se calculează separat pentru referințe și model, pe exact aceleași celule măsurate. Nu se elimină erorile, explicațiile slabe sau neconcludentele din populația măsurată. Numitorul formulei conține numai S+C, iar A și I sunt arătate separat. Nu există netezire, ponderi, penalizări sau niveluri.','',
  'Dacă S+C=0: percentage=null și motiv explicit. Dacă nu există celule măsurate eligibile: null cu motiv distinct. Un 0 calculat din zero support și cel puțin un counter este valid matematic și diferit de lipsa datelor. Δ = Pmodel − Pref, în puncte procentuale, numai când ambele există. Media este neponderată pe combinațiile participant–centru cu ambele valori definite.','',
  '## Rezultatul principal — cele cinci centre','',
  '| Lot | Combinații | Ambele definite | Identice | Diferite | Numai ref | Numai model | Niciuna | Perechi în medie | Media Δ pp | Media abs Δ pp | Max abs Δ pp |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  ...agg.map(a=>`| ${a.lot} | ${a.participantCenterCombinations} | ${a.bothDefined} | ${a.samePercentage} | ${a.differentPercentage} | ${a.referenceOnly} | ${a.modelOnly} | ${a.neitherDefined} | ${a.comparablePairsForMean} | ${fmt(a.meanSignedDifferencePP)} | ${fmt(a.meanAbsoluteDifferencePP)} | ${fmt(a.maxAbsoluteDifferencePP)} |`),'',
  `Reperele lotului nou se reproduc din surse: ${fresh.participantCenterCombinations} combinații; ${fresh.bothDefined} cu ambele procente, ${fresh.samePercentage} identice și ${fresh.differentPercentage} diferite; ${fresh.referenceOnly+fresh.modelOnly} cu una singură; ${fresh.neitherDefined} fără ambele. Media absolută este ${fmt(fresh.meanAbsoluteDifferencePP)} pp, la Ascultare ${fmt(la.meanAbsoluteDifferencePP)} pp, iar maximul ${fmt(fresh.maxAbsoluteDifferencePP)} pp. Aceste valori nu sunt introduse în formula sau selecția datelor.`,'',
  `Dintre cele ${fresh.samePercentage} procente identice ale lotului nou, ${fresh.samePercentageDifferentCounts} au numărări/etichete diferite. Pe lotul cunoscut sunt ${agg.find(a=>a.lot==='known').samePercentageDifferentCounts} asemenea combinații. Nu declarăm procentele egale drept clasificări corecte. În particular, o medie 0 pp la un centru nu rezolvă cazurile cu procent definit într-o singură variantă și nu validează comportamentul dacă numărătorile diferă.`,'',
  '### Separat pe centru, fără reunirea loturilor','',
  '| Lot | Centru | Combinații | Perechi în medie | Numai ref/model | Niciuna | Media abs Δ pp | Max abs Δ pp |',
  '|---|---|---:|---:|---|---:|---:|---:|',
  ...primary.aggregates.filter(a=>a.center!==null&&a.language===null).map(a=>`| ${a.lot} | ${NAMES[a.center]} | ${a.participantCenterCombinations} | ${a.comparablePairsForMean} | ${a.referenceOnly}/${a.modelOnly} | ${a.neitherDefined} | ${fmt(a.meanAbsoluteDifferencePP)} | ${fmt(a.maxAbsoluteDifferencePP)} |`),'',
  '### Separat pe centru și limbă','',
  '| Lot | Limbă | Centru | Combinații | Ambele | Numai ref/model | Niciuna | Media abs Δ pp | Max abs Δ pp |',
  '|---|---|---|---:|---:|---|---:|---:|---:|',
  ...primary.aggregates.filter(a=>a.center!==null&&a.language!==null).map(a=>`| ${a.lot} | ${a.language.toUpperCase()} | ${NAMES[a.center]} | ${a.participantCenterCombinations} | ${a.bothDefined} | ${a.referenceOnly}/${a.modelOnly} | ${a.neitherDefined} | ${fmt(a.meanAbsoluteDifferencePP)} | ${fmt(a.maxAbsoluteDifferencePP)} |`),'',
  '## Două cazuri care explică riscul','',
  `- ${en.conversationId} / ${en.participant} / Ascultare: referință ${votes(en.referenceCounts)} → ${fmt(en.reference.percentage)}; model ${votes(en.modelCounts)} → ${fmt(en.model.percentage)}; Δ=${fmt(en.signedDifferencePP)} pp. Counterul din referință devine support în interpretarea modelului.`,
  `- ${ro.conversationId} / ${ro.participant} / Ascultare: referință ${votes(ro.referenceCounts)} → ${fmt(ro.reference.percentage)}; model ${votes(ro.modelCounts)} → ${fmt(ro.model.percentage)}. Același procent, dar numitorul crește de la ${ro.reference.denominator} la ${ro.model.denominator}; o abținere a devenit support.`,'',
  'În tabelul principal și equal-percent-different-content.json sunt păstrate și procentele identice cu numărări diferite sau cu etichete diferite. Egalitatea procentului nu demonstrează clasificarea corectă. Două rezultate 100% bazate pe 1 versus 10 observații ar păstra numitori 1 și 10; nu sunt echivalente ca suport informațional.','',
  '## Diagnostice separate','',
  '| Diagnostic | Lot | Combinații | Măsurate în cele 5 centre | Excluse disputate | Ambele definite | Una singură | Niciuna | Media abs Δ pp |',
  '|---|---|---:|---:|---:|---:|---:|---:|---:|'];
 for(const [name,res]of Object.entries(results))for(const a of res.aggregates.filter(a=>a.center===null&&a.language===null))lines.push(`| ${name} | ${a.lot} | ${a.participantCenterCombinations} | ${a.measuredCells} | ${a.excludedDisputedCells} | ${a.bothDefined} | ${a.referenceOnly+a.modelOnly} | ${a.neitherDefined} | ${fmt(a.meanAbsoluteDifferencePP)} |`);
 lines.push('',
  'Fără disputate exclude aceeași celulă din ambele variante, fără reetichetare. Numai conversații complet măsurate elimină întreaga FRESH-EN-04, inclusiv cele 24 de celule ale sale care aveau răspuns; nu păstrează selectiv contribuțiile favorabile. Neconcludent/contradictoriu nu înseamnă nemăsurat și nu face o conversație incompletă tehnic. Rezultatul principal nu este rescris de diagnostice.','',
  'Excluderea disputelor nu garantează o diferență mai mică. Cazurile următoare sunt calculate din diagnosticul derivat, nu schimbări de predicție:',
  ...amplified.map(g=>`- ${g.conversationId}/${g.participant}/${NAMES[g.center]}: după excluderea simetrică a ${g.excludedDisputed} celule disputate, referință ${votes(g.referenceCounts)} → ${fmt(g.reference.percentage)}; model ${votes(g.modelCounts)} → ${fmt(g.model.percentage)}; diferență ${fmt(g.absoluteDifferencePP)} pp.`),'',
  '## Exprimare, Reciprocitate și Ritm','',
  'Exprimarea are numai support/abstain și raportează contribuțiile cu poziție proprie identificate versus contribuțiile măsurate, plus abținerile și neconcludentele. Nu aplicăm formula S/(S+C), nu publicăm o competență de 100%.','',
  'Reciprocitatea și Ritmul sunt preluate literal din cele 20 de înregistrări locale pe participant. Traseele au fost confruntate din nou cu calculatorul aritmetic independent existent; valorile coincid, unitățile rămân mesaje/ture, proporții și milisecunde. În structural.json există și proveniența timestampurilor sintetice. Acoperirea structurală poate fi completă chiar când inferența semantică lipsește; nu o confundăm cu acoperirea modelului. Nu interpretăm participarea egală sau răspunsurile rapide drept performanță bună.','',
  '## Concluzie','',
  'Putem calcula deja corect numărările, raportul condiționat de S+C, lipsurile, diferențele și sensibilitatea la dispută/completitudine. Putem măsura cum o clasificare greșită schimbă indicatorul sau cum rămâne ascunsă de același 100%.','',
  'Pentru automatizare lipsește încă transformarea validată a prozei modelului în verdicte cu identitate stabilă, tratarea sigură a interpretărilor neconcludente/contradictorii și justificarea de produs a indicatorului/numitorului. Erorile semantice ale bazei rămân; aritmetica, citatele și parserul nu le rezolvă. Referințele QA nu pot fi folosite în produs pentru a selecta sau corecta predicțiile. Procentele de aici nu sunt măsuri validate ale personalității ori capacității participantului.','');
 return lines.join('\n');
}
function structuralTable(structures){
 const lines=['# Reciprocitate și Ritm — valori locale păstrate','', 'Timestampuri sintetice QA. Fără scor, interpretare de performanță sau deducții despre citire/disponibilitate.',''];
 for(const s of structures){lines.push('## '+s.lot+' / '+s.conversationId+' / '+s.participant,'',
  `Mesaje structurale observate/planificate: ${s.structurallyObservedMessages}/${s.plannedMessages}. Conversație semantică complet măsurată: ${s.semanticConversationCompletelyMeasured}. Recalculare aritmetică independentă: da.`,'',
  '### Reciprocitate','',JSON.stringify(s.original.observations.reciprocity,null,2),'','### Ritm','',JSON.stringify(s.original.observations.rhythm,null,2),'','Unități: '+JSON.stringify(s.units),'');}return lines.join('\n');
}
async function exclusive(path,b){const f=await open(path,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
export async function runOffline(){
 const c=await loadOriginals(),results={primary:simulate(c.cells),withoutDisputes:simulate(c.cells,{excludeDisputed:true}),completeConversations:simulate(c.cells,{completeConversationsOnly:true}),
  completeWithoutDisputes:simulate(c.cells,{completeConversationsOnly:true,excludeDisputed:true})};
 const files={'source-inventory.json':pretty({version:VERSION,parser:c.parser,lots:c.lots,configuration:c.configuration,systemAndTaskIdentityVerified:true,paidCalls:0,sources:c.sourceInventory}),
  'celule-provenienta.json':pretty(c.cells),'indicators.json':pretty(results.primary),'diagnostics.json':pretty({...results,primary:undefined}),
  'structural.json':pretty(c.structures),'table-participant-center.md':Buffer.from(table(results.primary)),'table-structural.md':Buffer.from(structuralTable(c.structures)),
  'report.md':Buffer.from(report(c,results)),'equal-percent-different-content.json':pretty(results.primary.numeric.filter(g=>g.samePercentageDifferentCounts||g.samePercentageDifferentLabels))};
 const proof={version:VERSION,paidCalls:0,inferenceCalls:0,changedPrompts:0,newSemanticExtractor:false,originalsUnchanged:true,sources:c.sourceInventory,
  outputs:Object.entries(files).map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}))};files['verification.json']=pretty(proof);
 await mkdir(OUT);for(const [p,b]of Object.entries(files))await exclusive(join(OUT,p),b);
 return{state:'offline-simulation-complete',output:OUT,planned:c.cells.length,measured:c.cells.filter(r=>r.measured).length,
  lots:results.primary.aggregates.filter(a=>a.language===null&&a.center===null),paidCalls:0,productScoresEnabled:false};
}
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{assert.deepEqual(process.argv.slice(2),['--write'],'only-explicit-offline-write-is-supported');console.log(JSON.stringify(await runOffline()));}catch(e){console.error(e.message);process.exitCode=1;}}
