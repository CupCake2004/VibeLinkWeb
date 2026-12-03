// Execute offline statistics v2 only. No paid/API mode and no product integration.
import assert from 'node:assert/strict';
import {readFile,mkdir,open} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {OUT as PARENT,loadOriginals} from './simulate-participant-indicators.mjs';
import {simulate as simulateRaw,percentage} from './participant-indicator-qa.mjs';
import {simulateUncertainty,betaUniform,wilson95,VERSION,PRIOR,Z95,CONFIDENCE} from './participant-indicator-uncertainty-qa.mjs';
import {NAMES} from './full-eight-presentation.mjs';

const SELF=fileURLToPath(import.meta.url);
export const OUT=resolve('output/private-evaluation/2026-11-11-postanalysis-participant-indicators-2');
const hash=b=>createHash('sha256').update(b).digest('hex'),pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
export const TOLERANCES={integerCounts:'exact',publishedFourDecimalApproximationsPP:.0001,independentFormulaCrosscheckPP:1e-10,kappaCrosscheck:1e-12,
 note:'Full IEEE-754 double values retained in JSON; rounding is presentation only. Difference-effect classification uses exact integer cross-products, not a tuned epsilon.'};
export async function loadInputs(){
 const c=await loadOriginals(),inventory=new Map(c.sourceInventory.map(x=>[x.path,x]));
 const load=async path=>{const b=await readFile(path);inventory.set(path,{path,bytes:b.length,sha256:hash(b)});return b;};
 const proof=JSON.parse(await load(join(PARENT,'verification.json')));assert.equal(proof.version,'participant-center-indicator-simulation-1');
 for(const s of proof.sources)assert.equal(hash(await readFile(s.path)),s.sha256,'v1-original-source-changed');
 for(const a of proof.outputs)assert.equal(hash(await load(join(PARENT,a.path))),a.sha256,'v1-derived-artifact-changed');
 const parentCells=JSON.parse(await readFile(join(PARENT,'celule-provenienta.json'))),parentRaw=JSON.parse(await readFile(join(PARENT,'indicators.json'))),structural=JSON.parse(await readFile(join(PARENT,'structural.json')));
 assert.deepEqual(c.cells,parentCells,'v2-does-not-use-the-same-v1-cells');assert.deepEqual(simulateRaw(c.cells),parentRaw,'v1-raw-result-not-reproduced');assert.deepEqual(c.structures,structural,'structural-values-or-units-changed');
 for(const n of ['participant-indicator-uncertainty-qa.mjs','simulate-participant-indicator-uncertainty.mjs','test-participant-indicator-uncertainty.mjs'])await load(fileURLToPath(new URL('./'+n,import.meta.url)));
 return{...c,parentRaw,structural,parentProofSha256:inventory.get(join(PARENT,'verification.json')).sha256,
  v2InputInventory:[...inventory.values()].sort((a,b)=>a.path.localeCompare(b.path))};
}
export function analyze(c){
 const results={primary:simulateUncertainty(c.cells),withoutDisputes:simulateUncertainty(c.cells,{excludeDisputed:true}),
  completeConversations:simulateUncertainty(c.cells,{completeConversationsOnly:true}),completeWithoutDisputes:simulateUncertainty(c.cells,{excludeDisputed:true,completeConversationsOnly:true})};
 const originalByKey=new Map(c.parentRaw.groups.map(g=>[[g.lot,g.conversationId,g.participant,g.center].join('|'),g]));
 for(const g of results.primary.groups){
  const old=originalByKey.get([g.lot,g.conversationId,g.participant,g.center].join('|'));assert(old);
  assert.deepEqual(g.referenceCounts,old.referenceCounts);assert.deepEqual(g.modelCounts,old.modelCounts);assert.deepEqual(g.contributions,old.contributions);
  assert.equal(g.reference.percentage,old.reference.percentage);assert.equal(g.model.percentage,old.model.percentage);assert.equal(g.signedDifferencePP,old.signedDifferencePP);
  if(g.center==='expression')assert(!('betaUniform'in g.reference)&&!('wilson95'in g.model));
 }
 return results;
}
const fmt=x=>x===null?'null':Number.isInteger(x)?String(x):x.toFixed(6);
const votes=x=>`${x.support}/${x.counter}/${x.abstain}/${x.inconclusive}`;
const bounds=x=>x.intervalPercent?`[${fmt(x.lowerPercent)}, ${fmt(x.upperPercent)}]`:'null';
const key=g=>`${g.lot} / ${g.conversationId} / ${g.participant} / ${NAMES[g.center]}`;
function participantTable(result){
 const lines=['# Tabel complet — indicator brut și netezit','',
  'Simulare pe etichete interpretate în relectura QA, nu extragere automată rezolvată. Numărările sunt reale; priorul Beta(1,1) nu este dovadă. Numitorul observațional nu include priorul. Δ este model minus referință, în puncte procentuale.','',
  '| Lot | Conversație | Participant | Centru | Plan/măsurat/parser | S/C/A/I ref | S/C/A/I model | n ref/model | Brut ref/model | Δ brut pp | Beta ref/model | Δ Beta pp | Efect asupra abs Δ | Disputate măsurate |',
  '|---|---|---|---|---|---|---|---|---|---:|---|---:|---|---:|'];
 for(const g of result.numeric)lines.push(`| ${g.lot} | ${g.conversationId} | ${g.participant} | ${NAMES[g.center]} | ${g.planned}/${g.measured}/${g.automaticParserAvailableMeasured} | ${votes(g.referenceCounts)} | ${votes(g.modelCounts)} | ${g.reference.denominator}/${g.model.denominator} | ${fmt(g.reference.percentage)}/${fmt(g.model.percentage)} | ${fmt(g.rawSignedDifferencePP)} | ${fmt(g.reference.betaUniform.percentage)}/${fmt(g.model.betaUniform.percentage)} | ${fmt(g.smoothedSignedDifferencePP)} | ${g.differenceEffect} | ${g.disputedMeasured} |`);
 lines.push('','## Wilson nominal 95% — exclusiv numărări brute','',
  '| Lot | Conversație | Participant | Centru | n ref/model | Interval ref % | Lățime ref pp | Interval model % | Lățime model pp |',
  '|---|---|---|---|---|---|---:|---|---:|');
 for(const g of result.numeric)lines.push(`| ${g.lot} | ${g.conversationId} | ${g.participant} | ${NAMES[g.center]} | ${g.reference.denominator}/${g.model.denominator} | ${bounds(g.reference.wilson95)} | ${fmt(g.reference.wilson95.widthPP)} | ${bounds(g.model.wilson95)} | ${fmt(g.model.wilson95.widthPP)} |`);
 lines.push('','## Exprimare — contribuții cu poziție proprie, fără procent/netezire/Wilson','',
  '| Lot | Conversație | Participant | Planificate | Măsurate | Poziții proprii ref/model | Abțineri ref/model | Neconcludente model | Contradictorii model |',
  '|---|---|---|---:|---:|---|---|---:|---:|');
 for(const g of result.expression)lines.push(`| ${g.lot} | ${g.conversationId} | ${g.participant} | ${g.planned} | ${g.measured} | ${fmt(g.reference.identifiedOwnContributions)}/${fmt(g.model.identifiedOwnContributions)} | ${g.referenceCounts.abstain}/${g.modelCounts.abstain} | ${g.modelCounts.inconclusive} | ${g.modelCounts.contradictory} |`);
 lines.push('','A=abținere; I=neconcludent, incluzând subtipul contradictoriu. Counter reprezintă comportament contrar rubricii, nu eroare a modelului. Pentru n=0, brutul, procentul netezit disponibil și intervalul sunt null; parametrii priorului rămân matematic definiți, dar nu sunt concluzie despre participant.','');
 return lines.join('\n');
}
function kappaReport(results){
 const lines=['# Acord nominal cu referințele QA','',
  'Cohen kappa nominal neponderat. Nu media coeficienții. Referințele sunt AI, nu adevăr certificat sau evaluări umane independente. Rânduri=referință; coloane=interpretarea QA a prozei modelului. Neconcludent este categorie distinctă de abstain; contradicțiile sunt subtip separat.',''];
 for(const k of results.primary.kappas){
  lines.push(`## ${k.lot} / ${NAMES[k.center]} / ${k.language?.toUpperCase()??'RO+EN'}`,'',
   `Planificate: ${k.planned}; excluse disputate: ${k.excludedDisputed}; măsurate: ${k.measuredPairs}; nemăsurate: ${k.unmeasured}. Parser disponibil: ${k.automaticParserAvailableMeasured}; interpretări QA fără secțiune localizată automat: ${k.automaticParserUnavailableMeasured}.`,'',
   `Acord brut: ${fmt(k.observedAgreementPercent)}%; p_o=${fmt(k.observedAgreement)}; p_e=${fmt(k.expectedAgreement)}; kappa=${fmt(k.kappa)}. Motiv pentru null: ${k.undefinedReason??'nu se aplică'}. Neconcludente: ${k.measuredInconclusive}; dintre ele contradictorii: ${k.measuredContradictory}.`,'',
   '| Referință / Model | '+k.labels.join(' | ')+' | Total ref |','|---|'+k.labels.map(()=>'---:').join('|')+'|---:|');
  k.labels.forEach((l,i)=>lines.push('| '+l+' | '+k.matrix[i].join(' | ')+' | '+k.referenceDistribution[l]+' |'));
  lines.push('| Total model | '+k.labels.map(l=>k.modelDistribution[l]).join(' | ')+' | '+k.measuredPairs+' |','');
 }
 lines.push('Matricile pentru cele trei diagnostice sunt în diagnostics.json; rezultatul principal nu este modificat. Când p_e=1, kappa este nedefinit: nu îl înlocuim cu 1 sau 0 chiar dacă acordul observat este 100%.','');return lines.join('\n');
}
function report(c,results){
 const p=results.primary,totals=p.aggregates.filter(a=>a.center===null&&a.language===null);
 const a=p.numeric.find(g=>g.conversationId==='FRESH-EN-03'&&g.participant==='P1'&&g.center==='listening');
 const b=p.numeric.find(g=>g.conversationId==='FRESH-RO-01'&&g.participant==='P1'&&g.center==='listening');
 const lines=['# Indicatori QA v2 — Beta(1,1), Wilson 95% și Cohen kappa','',
  'Execuție exclusiv offline. Baza, proza, referințele, interpretările AI, disputele și rezultatele v1 sunt păstrate. Nu există inferențe noi, schimbare de prompt/model, verificator, buget nou, integrare, deploy sau scoruri activate.','',
  '## Surse și calcul păstrat','',
  ...c.lots.map(l=>`- ${l.lot}: ${l.planned} celule planificate; ${l.measuredCells} măsurate; ${l.unmeasuredCells} nemăsurate. Numai base; ${l.measuredInconclusiveInterpretations} neconcludente, dintre care ${l.measuredContradictoryInterpretations} contradictorii.`),'',
  'Reproducerea integrală a participant-center-indicator-simulation-1 și verificarea hashurilor preced calculul v2. Fiecare pereche referință/model folosește aceleași celule măsurate, inclusiv etichetele greșite și cazurile cu explicații ori dovezi slabe. Parserul rămâne separat de existența interpretării QA.','',
  '## Formule și interpretare','',
  '- Brut: 100×S/(S+C), fără schimbare. S/C sunt observații reale și se raportează separat de A/I/nemăsurat.',
  '- Prior unic fix Beta(1,1); posterior Beta(S+1,C+1); media netezită 100×(S+1)/(S+C+2). Parametrii priorului nu sunt contribuții sau dovezi noi.',
  '- Dacă S+C=0, brutul și valoarea netezită disponibilă sunt null, nu 50%. Posteriorul este numai priorul. Lipsa celulelor măsurate eligibile are motiv distinct.',
  '- Wilson nominal 95%, z='+Z95+', calculat numai din S și C brute. Sunt păstrate capetele, lățimea și n. Nu este intervalul credibil al posteriorului Beta și nu se folosește limita inferioară ca scor.',
  '- Wilson presupune un model binomial; turele pot fi dependente. Nu include automat eroarea semantică Llama și nu este probabilitatea că analiza persoanei este corectă.',
  '- Exprimare: numai numărări și acordul etichetelor. Reciprocitate/Ritm: fapte locale și unități nemodificate, fără competențe.','',
  '## Diferența referință/model, pe aceleași perechi comparabile','',
  '| Lot | Combinații | Perechi în medii | Numai ref/model | Niciuna | Media abs Δ brut pp | Media abs Δ Beta pp | Micșorate | Mărite | Egale |',
  '|---|---:|---:|---|---:|---:|---:|---:|---:|---:|',
  ...totals.map(t=>`| ${t.lot} | ${t.participantCenterCombinations} | ${t.comparablePairsForMeans} | ${t.referenceOnly}/${t.modelOnly} | ${t.neitherDefined} | ${fmt(t.meanRawAbsoluteDifferencePP)} | ${fmt(t.meanSmoothedAbsoluteDifferencePP)} | ${t.reduced} | ${t.increased} | ${t.unchanged} |`),'',
  'Media este neponderată, calculată doar unde ambele valori există; celelalte cazuri nu sunt completate sau tratate ca zero. Efectul micșorat/mărit/egal compară distanța absolută în mod exact pe fracții. O distanță mai mică nu este o corectare semantică.','',
  `Caz obligatoriu: ${key(a)}. Referință S/C/A/I=${votes(a.referenceCounts)}; model=${votes(a.modelCounts)}. Brut: ${fmt(a.reference.percentage)} versus ${fmt(a.model.percentage)}, Δ=${fmt(a.rawSignedDifferencePP)} pp. Beta: ${fmt(a.reference.betaUniform.percentage)} versus ${fmt(a.model.betaUniform.percentage)}, Δ=${fmt(a.smoothedSignedDifferencePP)} pp. Counterul rămâne etichetat greșit support; nicio etichetă nu a fost reparată.`,'',
  `Caz cu brut egal: ${key(b)}. Brut ${fmt(b.reference.percentage)}/${fmt(b.model.percentage)}, dar numărători ${votes(b.referenceCounts)} versus ${votes(b.modelCounts)} și n=${b.reference.denominator}/${b.model.denominator}. Beta ${fmt(b.reference.betaUniform.percentage)}/${fmt(b.model.betaUniform.percentage)}; diferența devine ${fmt(b.smoothedAbsoluteDifferencePP)} pp. Netezirea poate crea o diferență între rate brute egale, prin influența diferită a priorului.`,'',
  '### Separat pe centru și lot','',
  '| Lot | Centru | Perechi comparabile | Numai ref/model | Niciuna | Media abs brut pp | Media abs Beta pp | Micșorate/mărite/egale |',
  '|---|---|---:|---|---:|---:|---:|---|',
  ...p.aggregates.filter(a=>a.center!==null&&a.language===null).map(a=>`| ${a.lot} | ${NAMES[a.center]} | ${a.comparablePairsForMeans} | ${a.referenceOnly}/${a.modelOnly} | ${a.neitherDefined} | ${fmt(a.meanRawAbsoluteDifferencePP)} | ${fmt(a.meanSmoothedAbsoluteDifferencePP)} | ${a.reduced}/${a.increased}/${a.unchanged} |`),'',
  '### Separat pe centru și limbă','',
  '| Lot | Limbă | Centru | Perechi comparabile | Numai ref/model | Niciuna | Media abs brut pp | Media abs Beta pp | Micșorate/mărite/egale |',
  '|---|---|---|---:|---|---:|---:|---:|---|',
  ...p.aggregates.filter(a=>a.center!==null&&a.language!==null).map(a=>`| ${a.lot} | ${a.language.toUpperCase()} | ${NAMES[a.center]} | ${a.comparablePairsForMeans} | ${a.referenceOnly}/${a.modelOnly} | ${a.neitherDefined} | ${fmt(a.meanRawAbsoluteDifferencePP)} | ${fmt(a.meanSmoothedAbsoluteDifferencePP)} | ${a.reduced}/${a.increased}/${a.unchanged} |`),'',
  'Toate cazurile de diferență micșorată, mărită sau păstrată, cu numărători și intervale, sunt în comparison-raw-smoothed.json; nu sunt selectate numai cele favorabile.','',
  '## Diagnostice păstrate separat','',
  '| Diagnostic | Lot | Combinații | Perechi în medii | Numai ref/model | Niciuna | Media abs brut pp | Media abs Beta pp |',
  '|---|---|---:|---:|---|---:|---:|---:|'];
 for(const [name,r]of Object.entries(results))for(const a of r.aggregates.filter(a=>a.center===null&&a.language===null))lines.push(`| ${name} | ${a.lot} | ${a.participantCenterCombinations} | ${a.comparablePairsForMeans} | ${a.referenceOnly}/${a.modelOnly} | ${a.neitherDefined} | ${fmt(a.meanRawAbsoluteDifferencePP)} | ${fmt(a.meanSmoothedAbsoluteDifferencePP)} |`);
 lines.push('',
  'Fără dispute exclude simetric aceleași celule. Numai conversații complet măsurate elimină întreaga FRESH-EN-04; parserul incomplet sau o interpretare neconcludentă nu se confundă cu lipsa tehnică a răspunsului. Niciun diagnostic nu rescrie principalul.','',
  '## Cohen kappa nominal, neponderat','',
  'Matrice: rânduri=referință QA, coloane=interpretare QA a prozei modelului. Neconcludent este o categorie nominală distinctă; referința are zero cazuri în acea categorie. Contradictoriu este păstrat ca subtip al neconcludentului. Nemăsuratele sunt excluse din matrice și numărate separat. Exprimarea folosește support/abstain/inconclusive, nu introduce counter.','',
  '| Lot | Centru | Limbă | Măsurate/planificate | Acord brut % | p_e | Kappa | Neconcludente / contradictorii | Parser indisponibil măsurat |',
  '|---|---|---|---|---:|---:|---:|---|---:|',
  ...p.kappas.map(k=>`| ${k.lot} | ${NAMES[k.center]} | ${k.language?.toUpperCase()??'RO+EN'} | ${k.measuredPairs}/${k.planned} | ${fmt(k.observedAgreementPercent)} | ${fmt(k.expectedAgreement)} | ${fmt(k.kappa)} | ${k.measuredInconclusive}/${k.measuredContradictory} | ${k.automaticParserUnavailableMeasured} |`),'',
  'Nu există o medie a coeficienților și nici calificative de acceptare. Dacă p_e=1, kappa=null cu motiv, nu 1 sau 0. Un acord brut mare poate coexista cu kappa mic/nedefinit din cauza distribuțiilor concentrate; distribuțiile și matricile complete sunt în label-agreement.md și matrices-kappa.json. Kappa descrie acordul cu aceste referințe AI, nu adevărul sau independența lor.','',
  '## Verificări numerice și limite','',
  'Verificările independente folosesc integrarea densității Beta pentru cazuri mici, rădăcinile ecuației pătratice pentru Wilson și o implementare directă separată a acordului/chance agreement pentru kappa. Toleranțe: '+JSON.stringify(TOLERANCES)+'.','',
  '| S | C | Brut % | Beta(1,1) % | Wilson 95% | Lățime pp |',
  '|---:|---:|---:|---:|---|---:|',
  ...[[1,0],[2,0],[10,0],[2,1],[0,0],[0,2]].map(([s,c])=>{const w=wilson95(s,c);return`| ${s} | ${c} | ${fmt(percentage(s,c).percentage)} | ${fmt(betaUniform(s,c).percentage)} | ${bounds(w)} | ${fmt(w.widthPP)} |`;}),'',
  'Un 100% brut cu o singură observație are Beta 66,6667% și Wilson aproximativ 20,6549–100%; cu zece observații are Beta 91,6667% și Wilson aproximativ 72,2467–100%. Aceasta diferențiază baza informațională, nu dovedește competența sau corectitudinea etichetelor.','',
  'Beneficiul demonstrat este un calcul care face vizibilă influența priorului și puținătatea observațiilor. Limita rămâne decisivă: netezirea nu detectează sau repară atribuiri, clarificări ori reconsiderări clasificate greșit; Wilson nu modelează automat dependența conversațională sau eroarea evaluatorului. Nu sunt implementate alte modele de măsurare, niveluri, texte de produs sau praguri de ascundere/acceptare.','',
  'Concluzie: prototipul statistic v2 este calculabil și verificabil offline, dar nu autorizează bare sau scoruri în aplicație. Automatizarea verdictelor și validarea semantică/de produs rămân cerințe separate.','');
 return lines.join('\n');
}
async function exclusive(path,b){const f=await open(path,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
export async function writeOffline(c,results){
 const comparison=results.primary.numeric.map(g=>({lot:g.lot,conversationId:g.conversationId,participant:g.participant,center:g.center,language:g.language,
  planned:g.planned,measured:g.measured,referenceCounts:g.referenceCounts,modelCounts:g.modelCounts,reference:g.reference,model:g.model,
  rawSignedDifferencePP:g.rawSignedDifferencePP,rawAbsoluteDifferencePP:g.rawAbsoluteDifferencePP,smoothedSignedDifferencePP:g.smoothedSignedDifferencePP,
  smoothedAbsoluteDifferencePP:g.smoothedAbsoluteDifferencePP,effect:g.differenceEffect,rawEqualDifferentCounts:g.samePercentageDifferentCounts,
  rawEqualDifferentLabels:g.samePercentageDifferentLabels,computability:g.computability,contributionIds:g.contributions.map(c=>c.id)}));
 const files={'source-inventory.json':pretty({version:VERSION,parentDirectory:PARENT,parentProofSha256:c.parentProofSha256,lots:c.lots,sources:c.v2InputInventory,
   tolerance:TOLERANCES,prior:PRIOR,wilson:{level:CONFIDENCE,z:Z95,rawCountsOnly:true},paidCalls:0,newSemanticExtractor:false}),
  'indicators.json':pretty(results.primary),'diagnostics.json':pretty({...results,primary:undefined}),'comparison-raw-smoothed.json':pretty(comparison),
  'matrices-kappa.json':pretty(results.primary.kappas),'structural.json':pretty(c.structural),'table-participant-center.md':Buffer.from(participantTable(results.primary)),
  'numeric-checks.json':pretty({kind:'arithmetic fixtures only, not new semantic data or participant observations',tolerances:TOLERANCES,
   cases:[[1,0],[2,0],[10,0],[2,1],[0,0],[0,2]].map(([support,counter])=>({support,counter,raw:percentage(support,counter),betaUniform:betaUniform(support,counter),wilson95:wilson95(support,counter)}))}),
  'label-agreement.md':Buffer.from(kappaReport(results)),'report.md':Buffer.from(report(c,results))};
 const proof={version:VERSION,parentProofSha256:c.parentProofSha256,paidCalls:0,inferenceCalls:0,originalsAndV1ResultsUnchanged:true,labelsChanged:0,sources:c.v2InputInventory,
  outputs:Object.entries(files).map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}))};files['verification.json']=pretty(proof);
 await mkdir(OUT);for(const [path,b]of Object.entries(files))await exclusive(join(OUT,path),b);
 return{state:'offline-v2-complete',directory:OUT,participantCenterIndicators:results.primary.numeric.length,expressionCountGroups:results.primary.expression.length,
  kappaScopes:results.primary.kappas.length,lots:results.primary.aggregates.filter(a=>a.language===null&&a.center===null),paidCalls:0,productScoresEnabled:false};
}
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{assert.deepEqual(process.argv.slice(2),['--write'],'only-offline-write-mode-is-supported');const c=await loadInputs();console.log(JSON.stringify(await writeOffline(c,analyze(c))));}catch(e){console.error(e.message);process.exitCode=1;}}
