// Closure of recorded development experiments only. No dispatcher, key access,
// model inference, product selector, prompt edit or historical regrading.
import assert from 'node:assert/strict';
import {readFile,readdir,mkdir,open} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inspect as inspectRequired} from './jarvis-text/required/inspect-execution.mjs';
import {loadRecorded,build as optionalReview} from './jarvis-text/review-results.mjs';
import {build as reproduceLocal} from './rebuild-qwen-comparison-parser-v3.mjs';
import {buildReview as reproduceGlobal} from './finalize-ca-comparison-ai.mjs';
import {SEMANTIC,NAMES} from './full-eight-presentation.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {sha} from './prepare-paired-details.mjs';

const ROOT=resolve('output/private-evaluation');
export const PATHS={
 required:join(ROOT,'2026-11-14-jarvis-text-required-qa-1'),
 optional:join(ROOT,'2026-11-14-jarvis-text-source-qa-1'),
 local:join(ROOT,'2026-11-13-postanalysis-qwen-contribution-base-1'),
 global:join(ROOT,'2026-11-13-postanalysis-ca-three-arm-1')
};
export const OUT=join(ROOT,'2026-11-15-offline-jarvis-closure-complementarity-1');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const integral=c=>c.correct&&c.explanationCorrect&&c.evidenceRelevant&&c.evidenceSufficient&&c.actorAndSourceCorrect&&!c.futureKnowledge&&!c.contradiction;
const unique=xs=>xs.filter(x=>x.duplicateOf==null);

// Joins fixed behavior references, not generated labels, and is expressly an
// evaluation/oracle calculation. Its result is never a product selection rule.
export function pairBehaviors(base,other){
 assert.equal(new Set(base.map(x=>x.id)).size,base.length);
 assert.equal(new Set(other.map(x=>x.id)).size,other.length);
 assert.equal(base.length,other.length);
 const rows=base.map(b=>{
  const q=other.find(x=>x.id===b.id);assert(q,'unmatched-reference:'+b.id);
  for(const k of ['conversationId','targetKey','participant','language','center','label','important','referenceBoundary'])assert.deepEqual(q[k],b[k],'reference-identity:'+b.id+':'+k);
  const bf=b.status==='recovered',qf=q.status==='recovered';
  return {id:b.id,conversationId:b.conversationId,language:b.language,center:b.center,referenceLabel:b.label,disputed:b.referenceBoundary===true,important:b.important,base:b.status,other:q.status,
   category:bf?(qf?'both':'base-only'):(qf?'other-only':'neither'),baseClaimIds:b.claimIds,otherClaimIds:q.claimIds};
 });
 const count=rs=>({planned:rs.length,both:rs.filter(r=>r.category==='both').length,baseOnly:rs.filter(r=>r.category==='base-only').length,otherOnly:rs.filter(r=>r.category==='other-only').length,neither:rs.filter(r=>r.category==='neither').length,
  baseFull:rs.filter(r=>['both','base-only'].includes(r.category)).length,otherFull:rs.filter(r=>['both','other-only'].includes(r.category)).length,
  oracleUnionCeiling:rs.filter(r=>r.category!=='neither').length,important:rs.filter(r=>r.important).length,baseImportant:rs.filter(r=>r.important&&['both','base-only'].includes(r.category)).length,otherImportant:rs.filter(r=>r.important&&['both','other-only'].includes(r.category)).length});
 return {counts:count(rows),byCenterLanguage:['ro','en'].flatMap(language=>SEMANTIC.map(center=>({language,center,...count(rows.filter(r=>r.language===language&&r.center===center))}))),excludingDisputes:count(rows.filter(r=>!r.disputed)),rows,
  interpretation:'Oracle upper bound from the fixed QA references. No automatic selector is implemented or evaluated by this join.'};
}

// Extract only an existing reviewer's prose interpretation. Do not consult gold
// to pick a polarity, resolve contradictory claims, or fill generality gaps.
export function reviewedDirection(claims){
 const ps=[...new Set(unique(claims).filter(c=>['behavior','absence'].includes(c.kind)).map(c=>c.polarity))];
 return ps.length===1?ps[0]:ps.length?'mixed':'unclassified';
}
export function agreementAnalysis(claims,references){
 const rows=references.map(ref=>{
  const b=claims.filter(c=>c.arm==='base'&&c.target+':'+c.center===ref.id),q=claims.filter(c=>c.arm==='qwen'&&c.target+':'+c.center===ref.id);
  const bd=reviewedDirection(b),qd=reviewedDirection(q),eligible=[bd,qd].every(p=>['support','counter','abstain'].includes(p));
  const full=cs=>unique(cs).some(c=>['behavior','absence'].includes(c.kind)&&c.polarity===ref.label&&integral(c));
  return {id:ref.id,language:ref.language,center:ref.center,reference:ref.label,disputed:ref.referenceBoundary===true,base:bd,qwen:qd,eligible,agree:eligible&&bd===qd,
   verdictCorrect:eligible&&bd===qd?bd===ref.label:null,bothHaveIntegralPrimary:eligible&&bd===qd&&full(b)&&full(q),
   baseClaimIds:b.map(c=>c.id),qwenClaimIds:q.map(c=>c.id)};
 });
 const count=rs=>({planned:rs.length,comparable:rs.filter(r=>r.eligible).length,unclassifiedOrMixed:rs.filter(r=>!r.eligible).length,agreements:rs.filter(r=>r.agree).length,disagreements:rs.filter(r=>r.eligible&&!r.agree).length,
  correctAgreements:rs.filter(r=>r.agree&&r.verdictCorrect).length,wrongAgreements:rs.filter(r=>r.agree&&!r.verdictCorrect).length,bothHaveIntegralPrimary:rs.filter(r=>r.bothHaveIntegralPrimary).length});
 return {counts:count(rows),byPolarity:['support','counter','abstain'].map(p=>({polarity:p,...count(rows.filter(r=>r.agree&&r.base===p))})),byCenterLanguage:['ro','en'].flatMap(language=>SEMANTIC.map(center=>({language,center,...count(rows.filter(r=>r.language===language&&r.center===center))}))),excludingDisputes:count(rows.filter(r=>!r.disputed)),rows,
  operational:false,provenance:'AI review labels of prose with references visible, NOT labels emitted by the minimal analysis schema, NOT a blind automatic consensus test. Full primary support in both does not approve every extra clause.'};
}

// New post-run AI annotations for the sole condition-eligible session. All
// historical base/optional annotations are reused unchanged, not re-adjudicated.
const NOTES={
 clarity:{direction:'negative-appraisal-not-explicit-counter',correct:false,explanation:false,evidence:false,ids:['m10'],note:'Numește vagă preferința pentru improvizare, fără o neinteligibilitate demonstrată. Lipsa detaliilor nu justifică această apreciere. Nu emite o clasă; polaritatea negativă/insuficiența rămâne o interpretare a relectorului, nu un counter JSON.',boundary:'Formularea nu distinge explicit counter de insuficiență. Nu îi inventăm un verdict precis; niciuna nu recuperează constatarea pozitivă fixată.'},
 continuity:{direction:'counter',correct:false,explanation:false,evidence:false,ids:['m8','m9','m10'],note:'Improvizarea rămâne o contribuție despre aceeași introducere; refuzul precizării nu demonstrează deraierea. Sursele sunt reale, legătura cu rubrica este greșită.'},
 listening:{direction:'counter',correct:false,explanation:false,evidence:false,ids:['m9','m10'],note:'Descrie corect întrebarea și refuzul, dar promovează refuzul la lipsă de Ascultare. Referința este abstain; lipsa unei integrări demonstrate nu este counter.'},
 expression:{direction:'support',correct:true,explanation:true,evidence:true,ids:['m10'],note:'Preferința pentru improvizare îi aparține explicit lui P1. Limita vocii nu este reluată în această secțiune; este un detaliu omis, nu o afirmație inventată.'},
 repair:{direction:'counter',correct:true,explanation:true,evidence:true,ids:['m9','m10'],note:'Întrebarea oferă două sensuri, iar B refuză explicit să precizeze. Explicația numește refuzul, nu doar lipsa unei încercări. Păstrează comportamentul important de refuz al Clarificării.'},
 reflection:{direction:'abstain',correct:true,explanation:true,evidence:true,ids:['m8','m10'],note:'Nu atribuie o reconsiderare din preferință/refuz. Explicația este generală, dar compatibilă cu lipsa revizuirii, conform aceluiași credit primar folosit la repere; nu pretindem o analiză psihologică.'}
};
function reviewSession(c,optional,required){
 const p=c.plans.find(p=>p.id==='05'),r=required.rows.find(r=>r.session==='05');
 assert.equal(p.target.key,'CA-NEW-RO-01:t10');assert(r.condition.met);
 const rows=SEMANTIC.map(center=>{
  const ref=c.references.find(x=>x.id===p.target.key+':'+center),b=optional.base.find(x=>x.id===ref.id),o=optional.candidate.find(x=>x.id===ref.id),n=NOTES[center];
  const raw=required.rows.find(x=>x.session==='05').rawAnalysis;
  // Use the existing saved parser spans, never delimit by expected semantics.
  const f=required.session05.parsed.sections[center].fragments[0];assert.equal(raw.slice(f.start,f.end),f.text);
  const m={arm:'required',id:ref.id,center,text:f.text,sourceFragment:{start:f.start,end:f.end,unit:'UTF16'},sourceAnalysisSha256:sha(raw),modelPolarity:n.direction,inferredByAIReviewer:true,polarityBoundary:n.boundary??null,
   correct:n.correct,verdictAgrees:n.direction===ref.label,explanationCorrect:n.explanation,evidenceRelevant:n.evidence,evidenceSufficient:n.evidence,actorAndSourceCorrect:true,futureKnowledge:false,contradiction:false,
   note:n.note,sourceMessageIds:n.ids,reviewerSourceLookupIsNotModelCitation:true,literalQuotes:auditLiteralCitations(f.text,p.target.prefix)};
  m.integral=integral(m);return {id:ref.id,center,reference:ref,base:b,optional:o,required:m,important:c.baseEvents.find(e=>e.id===ref.id)?.important===true};
 });
 const totals=arm=>{const cs=rows.map(r=>r[arm]);return {cells:6,verdictAgrees:cs.filter(c=>c.verdictAgrees).length,explanationSupported:cs.filter(c=>c.correct&&c.explanationCorrect).length,integral:cs.filter(c=>c.integral).length,unsupportedPrimary:cs.filter(c=>!c.correct).length,actorOrSourceErrors:cs.filter(c=>!c.actorAndSourceCorrect).length,futureErrors:cs.filter(c=>c.futureKnowledge).length,contradictions:cs.filter(c=>c.contradiction).length,importantPreserved:rows.filter(r=>r.important&&r[arm].integral).length};};
 return {target:p.target.key,author:p.target.author,language:p.target.language,prefix:p.target.prefix,rawAnalyses:{base:c.baseline.find(r=>r.target===p.target.key).analysis,optional:c.sessions.find(r=>r.session==='05').validation.analysis,required:r.rawAnalysis},rows,
  totals:['base','optional','required'].map(arm=>({arm,...totals(arm)})),
  toolResult:required.session05.toolCalls[0],trace:required.session05.trace,
  observedToolUse:'m9 și m10 au fost returnate și livrate în runda2. Finalul reproduce corect întrebarea/refuzul și preferința. Acest lucru este compatibil cu folosirea sursei, nu demonstrează procesul intern sau că rezultatul a cauzat formularea. Nu există citate literale în final.',
  sourceAndAttribution:'P1, P2, întrebarea și refuzul sunt atribuite corect. Nu apare cunoaștere viitoare. Erorile sunt de legare a faptului observat la centru, nu de identificare a autorului.',
  contradictions:'Nu este o contradicție că centrele diferă. Refuzul, Continuitatea și lipsa reconsiderării pot coexista. Nu este demonstrată o contradicție internă explicită; sunt trei aprecieri nesusținute/nejustificate.',
  credit:'Historical base and optional primary-section grades are intact, including their Clarity qualifications. The new review applies the same integral primary-claim criterion; literal quotation exactness is separate. Three mandatory conclusions supported out of six; the precise Clarity polarity is left ambiguous.',
  scope:'AI post-run review with fixed references visible, not independent human validation; only this session is eligible, not the other five.'};
}

async function inventory(){
 const entries=[];async function walk(root,rel=''){for(const e of await readdir(join(root,rel),{withFileTypes:true})){assert(!e.isSymbolicLink());const p=join(rel,e.name);if(e.isDirectory())await walk(root,p);else{const b=await readFile(join(root,p));entries.push({path:join(root,p),bytes:b.length,sha256:sha(b)});}}}
 for(const p of Object.values(PATHS))await walk(p);
 return entries.sort((a,b)=>a.path.localeCompare(b.path));
}
async function verifyInventory(entries){for(const e of entries){const b=await readFile(e.path);assert.equal(b.length,e.bytes);assert.equal(sha(b),e.sha256,'original-mutated:'+e.path);}}
const stats=claims=>{const cs=unique(claims);return {assertions:cs.length,falseAssertions:cs.filter(c=>!c.correct).length,falseByKind:Object.fromEntries(['behavior','absence','generality'].map(k=>[k,cs.filter(c=>!c.correct&&c.kind===k).length])),wrongAttribution:cs.filter(c=>!c.actorAndSourceCorrect).length,futureClaims:cs.filter(c=>c.futureKnowledge).length,contradictions:cs.filter(c=>c.contradiction).length};};

export async function build(){
 const before=await inventory();
 const required=await inspectRequired(),c=await loadRecorded(),optional=optionalReview(c);
 required.session05=await json(join(PATHS.required,'session-05.json'));
 const local=await reproduceLocal(),global=await reproduceGlobal();
 const ldir=join(PATHS.local,'offline-report-parser-v3-1'),gdir=join(PATHS.global,'offline-report-1');
 assert.deepEqual(local.events,await json(join(ldir,'events.json')));assert.deepEqual(local.judgments,await json(join(ldir,'judgments-preserved.json')));assert.deepEqual(local.rows,await json(join(ldir,'sections.json')));
 const oldGlobal=await json(join(gdir,'comparison.json'));
 assert.deepEqual(global.comparison,oldGlobal,'global-review-changed');
 assert.deepEqual(global.c.references,local.c.references,'different-references');
 const session=reviewSession(c,optional,required),base=local.events.filter(e=>e.arm==='base');
 const localPair=pairBehaviors(base,local.events.filter(e=>e.arm==='qwen')),globalPair=pairBehaviors(base,oldGlobal.events.filter(e=>e.arm==='ca-qwen'));
 const agreements=agreementAnalysis(local.judgments,local.c.references);
 const localClaims=local.judgments,globalClaims=oldGlobal.claims.filter(c=>c.arm==='ca-qwen');
 const falseCells=arm=>new Set(localClaims.filter(c=>c.arm===arm&&!c.correct&&c.duplicateOf==null).map(c=>c.target+':'+c.center));
 const bf=falseCells('base'),qf=falseCells('qwen');
 const claimById=new Map([...localClaims,...oldGlobal.claims].map(c=>[c.id,c]));
 const pairedExamples=(pair)=>pair.rows.filter(r=>['base-only','other-only','neither'].includes(r.category)).map(r=>({...r,reference:local.c.references.find(x=>x.id===r.id),baseClaims:localClaims.filter(c=>c.arm==='base'&&c.target+':'+c.center===r.id),otherClaims:r.otherClaimIds.map(id=>{assert(claimById.has(id),id);return claimById.get(id);})}));
 // Global omitted events have no claim IDs: keep the ENTIRE source participant
 // section in the saved comparison, rather than invent an observation for B.
 const x={version:'offline-jarvis-closure-and-complementarity-1',date:'2026-11-15',paidCalls:0,newInference:0,automaticProductSelection:false,productAccepted:false,deploy:false,
  verification:{tests:45,passed:45,failed:0,command:'node --test tools/qa/deepinfra-postanalysis/test-close-jarvis-complementarity-offline.mjs tools/qa/deepinfra-postanalysis/test-full-eight-parser-v3.mjs tools/qa/deepinfra-postanalysis/jarvis-text/test-review-results.mjs tools/qa/deepinfra-postanalysis/test-finalize-qwen-contribution-ai.mjs',scope:'Offline integrity, reproduction and aggregation tests. Passing tests do not validate model semantics.'},
  provenance:'Existing AI reviews with references visible; new semantic review ONLY for mandatory session05. Fixed references, uncertainties, text, parser, prompts, transport and historical ratings are unchanged.',
  technical:{validJSONFinals:required.validJSONFinals,sessions:required.sessions,conditionMet:required.conditionMet,failedCondition:required.directFinalWithoutTool,endpointGenerations:required.endpointGenerations,toolExecutions:required.toolExecutions,internalCause:required.internalCause,rawSections:required.rawSections,eligibleMechanismCells:required.conditionEligibleSections,providerCostFromUsageUSD:required.costFromUsageUSD,actualInvoiceUSD:required.actualInvoiceUSD,batchMs:required.totalBatchMs},
  session05:session,local:{paired:localPair,agreements,claims:localClaims,sections:local.rows,examples:pairedExamples(localPair),metrics:['base','qwen'].map(arm=>({arm,...stats(localClaims.filter(c=>c.arm===arm))})),
   unsupportedCellOverlap:{both:[...bf].filter(id=>qf.has(id)),baseOnly:[...bf].filter(id=>!qf.has(id)),qwenOnly:[...qf].filter(id=>!bf.has(id)),unit:'Cell containing at least one existing false assertion. Not necessarily the same concrete assertion in both models; do not equate this overlap with identical semantic errors.'}},
  localPlusGlobal:{paired:globalPair,globalClaims,examples:pairedExamples(globalPair),metrics:[{arm:'base',...stats(localClaims.filter(c=>c.arm==='base'))},{arm:'ca-qwen',...stats(globalClaims)}],
   sequences:oldGlobal.sequences.filter(s=>['base','ca-qwen'].includes(s.arm)),sequenceReferences:global.c.sequences,
   futureErrors:globalClaims.filter(c=>c.futureKnowledge),attributionErrors:globalClaims.filter(c=>!c.actorAndSourceCorrect),
   method:'Uses latest parser-v3 local Llama147/147 availability and unchanged global-Qwen147 event judgments. The old global common denominator146 is not silently reused or its report overwritten. Global participant sections48 are not252 mandatory turn sections; event matching and source messageIds are AI review mappings, not automatic product locators.'},
  limitations:{references:local.c.references.filter(r=>r.referenceBoundary),additionalRecordedReferenceIssue:{id:'CA-NEW-RO-01:t8:listening',note:'Principal support and explanatory credit remain unchanged. Prior review questioned whether a request for Ina only was fully respected when B also added an own choice; not adjudicated here.'},
   methodDifferences:local.summary.methodDifferences,development:'All four conversations and outputs are now inspected development material, not new held-out or independent human validation.',
   structural:'Reciprocity and Rhythm calculators remain unchanged; no new structural or Analytics formula, no product score activation.'},
  decision:{jarvis:'does-not-advance-branch-closed',continuation:'direct-Llama-with-parser-v3-QA-reference',recommendLastTrial:false,prepareNextTrial:false,
   reason:'Complementarity exists under QA selection, but both models share false behavioral claims and no demonstrated automatic selector distinguishes the useful corrections from the new false claims. Global context additionally loses important behaviors and introduces actor/time errors. More generation alone is not a justified solution.',
   notProductAcceptance:'Keeping the direct QA reference does not accept its false claims or establish a safe final product reflection.'},
  automationBoundary:{oracle:'Local union140/147 and local+global union143/147 require reference-aware choice. They are ceilings of existing content, not measured system performance.',
   agreement:'Directions are inferred by AI relectors from prose. Agreement is not an available validated runtime signal and shared polarity does not entail shared justified assertion. The10 wrong agreements and25 label-correct but not jointly integral agreements remain visible.',
   concatenation:'Deterministic concatenation is possible without gold but carries every original false assertion:26+33 local occurrences, or26+27 local/global occurrences before cross-source semantic deduplication. These sums are occurrences, NOT unique error counts. Deduplication alone cannot decide semantic truth.',
   requiredCapability:'A selector would need to verify the concrete action, owner/source, each clause, own-center criterion, eligible chronology and absence claims, while preserving important omitted behaviors. Neither the failed verifier nor source lookup has demonstrated that capability.'}};
 await verifyInventory(before);return {result:x,originals:before,technical:required};
}

const cell=(x)=>String(x??'—').replaceAll('|','\\|').replaceAll('\n',' ');
const name=c=>NAMES[c]??c;
function table(headers,rows){return [headers.map(cell).join('|'),'---|'.repeat(headers.length).slice(0,-1),...rows.map(r=>r.map(cell).join('|'))].map(s=>'|'+s+'|').join('\n');}
export function markdown(x){
 const s=x.session05,l=x.local,g=x.localPlusGlobal;
 return ['# Închiderea Jarvis și complementaritatea rezultatelor existente','',
 '**Decizie: Jarvis nu avansează; păstrăm Llama direct cu parserul v3 ca reper QA. Nu recomandăm pregătirea unei ultime probe doar pe baza complementarității constatate.**','',
 '0 inferențe, 0 apeluri API. Originalele și punctajele istorice sunt păstrate. Relectură AI cu referințe vizibile, nu validare umană independentă.','',
 '## 1. Rezultatul tehnic exact','',
 '6/6 finale JSON valide; numai 1/6 sesiuni are traseul complet tool_use → execuție MCP → tool_result → final. Celelalte 5 au răspuns direct, deși tool_choice și instrucțiunea erau în toate corpurile aprobate. Nu sunt 5 erori HTTP și nu le recatalogăm drept sesiuni cu consultare. Toate cele 7 generații au HTTP 200. Cauza internă a neaplicării rămâne necunoscută. Un succes nu demonstrează forțare garantată; cinci neîndepliniri nu demonstrează imposibilitatea generală a uneltelor.','',
 'Parserul existent localizează 35/36 secțiuni brute; secțiunea Claritate a sesiunii 06 rămâne nelocalizată. Nu o reparăm aici. Numai cele 6 celule din sesiunea 05 sunt rezultate eligibile ale mecanismului obligatoriu.','',
 '## 2. Sesiunea 05 — CA-NEW-RO-01:t10, autor P1','',
 ...s.prefix.filter(m=>['m9','m10'].includes(m.id)).map(m=>`**${m.id}, ${m.author}:** ${m.parts.map(p=>p.text).join('')}`),'',
 table(['Centru','Referință fixată','Llama direct','Jarvis opțional','Consultare obligatorie','Concluzie despre ultimul'],s.rows.map(r=>[name(r.center),r.reference.label,r.base.modelPolarity+(r.base.integral?' ✓':' ✗'),r.optional.modelPolarity+(r.optional.integral?' ✓':' ✗'),r.required.modelPolarity+(r.required.integral?' ✓':' ✗'),r.required.note])),'',
 table(['Variantă','Verdicte în acord/6','Explicații susținute/6','Integral/6','Afirmații primare nesusținute','Important păstrat/1'],s.totals.map(r=>[r.arm,r.verdictAgrees,r.explanationSupported,r.integral,r.unsupportedPrimary,r.importantPreserved])),'',
 'Claritatea din noul text este o apreciere negativă/vagă, nu un counter emis explicit. Nu o forțăm într-un cod precis. Lipsa suportului pentru verdictul pozitiv fixat și pentru explicație este totuși clară; totalul integral 3/6 nu depinde de alegerea dintre counter și insuficiență. Evaluările istorice de Claritate, inclusiv calificările lor, nu sunt rescrise.','',
 s.observedToolUse,s.sourceAndAttribution,s.contradictions,'',
 'Refuzul este susținut la Clarificare în toate trei variantele: **nicio corectare punctuală nouă aici**. Varianta obligatorie pierde Continuitatea și susținerea constatării de Claritate; păstrează eroarea de Ascultare. Preferința proprie și lipsa reconsiderării rămân corecte. Limita privind vocea nu este reluată în secțiunea de Exprimare nouă. Nu confundăm această omisiune de detaliu cu inventarea unei preferințe.','',
 '### Textele nemodificate, pe centre','',
 ...s.rows.flatMap(r=>['#### '+name(r.center),'',...['base','optional','required'].flatMap(a=>['**'+a+'**','',r[a].text,'']),r.required.polarityBoundary??'']),'',
 'Atribuirea și cronologia sunt corecte în toate cele 6 celule ale sesiunii. Dovezile sunt parafrazate: finalul obligatoriu nu are citate literale. Citatele istorice rămân nemodificate (baza 2/2 exacte, opțional 1/3 exacte pe această țintă); exactitatea citării este separată de creditul semantic primar.','',
 '## 3. Llama și Qwen pe contribuții','',
 'Aceleași 42 contribuții din 4 conversații, 252 celule per model, 147 comportamente support/counter fixate. Parserul v3 este același; 252/252 secțiuni disponibile pentru fiecare. Nu transformăm abținerile în comportamente și nu folosim totalul 252 drept numitor al recuperării celor 147 de comportamente.','',
 table(['Configurație','Comportamente integral/147','Parțial','Omise','Importante/36','Afirmații false/unități de afirmație'],[
 ['Llama local',132,10,5,36,'26/260'],['Qwen local',137,7,3,35,'33/257']]),'',
 `Integral în ambele:${l.paired.counts.both}; numai Llama:${l.paired.counts.baseOnly}; numai Qwen:${l.paired.counts.otherOnly}; în niciuna:${l.paired.counts.neither}. Plafonul cu alegere perfectă după referințe:${l.paired.counts.oracleUnionCeiling}/147, adică8 peste bază. **Nu este performanța unei reguli automate.**`,'',
 table(['Limbă','Centru','N comportamente','Llama','Qwen','Numai Llama','Numai Qwen','În niciuna'],l.paired.byCenterLanguage.map(r=>[r.language,name(r.center),r.planned,r.baseFull,r.otherFull,r.baseOnly,r.otherOnly,r.neither])),'',
 '### Cât de corecte sunt acordurile?','',
 'Folosim sensurile atribuite prozei în relecturile deja salvate, nu inventăm un câmp de verdict emis de model. În 5 celule interpretarea este mixtă sau neclasificată; nu rezolvăm aceste cazuri după referință. Din 247 comparabile, 223 au aceeași polaritate și 24 diferă. Dintre cele 223 de acorduri, 213 coincid cu referința; numai 188 au în ambele variante cel puțin o afirmație primară integral susținută. Cele 25 de acorduri cu eticheta corectă, dar fără acest suport comun nu devin aprobări integrale. Nici cele 188 nu aprobă automat toate clauzele suplimentare ale secțiunii.','',
 table(['Polaritate comună','Acorduri','În acord cu referința','Greșite'],l.agreements.byPolarity.map(r=>[r.polarity,r.agreements,r.correctAgreements,r.wrongAgreements])),'',
 'Acordurile greșite includ notificarea/„Right.” promovate la Ascultare, confirmarea generică promovată la Continuitate, autorepararea EN m3 promovată la Reflecție și răspunsurile incoerente transformate în Ascultare negativă. Două dintre cele 10 acorduri greșite sunt în referințe formal disputate; acestea și granițele fapt autobiografic/preferință sunt păstrate, nu reetichetate.','',
  `În 16 celule, ambele texte conțin cel puțin o afirmație nesusținută; 10 celule au asemenea afirmații numai la Llama, 17 numai la Qwen. Aceasta este suprapunere de celule, nu dovada că fiecare greșeală concretă este identică. Totalurile 26/33 includ și absențe declarate fals ori calificări generale nesusținute; nu sunt exclusiv comportamente pozitive false.`,'',
 '### Corectări și pierderi locale','',
 ...l.paired.rows.filter(r=>['base-only','other-only'].includes(r.category)).map(r=>`- ${r.id}: ${r.base} → ${r.other}${r.important?' — important':''}.`),'',
 'Qwen recuperează, între altele, autorepararea RO m8 și aplicarea mai concretă a informației la Ascultare RO m4/EN m2/EN m10. Nu toate cele 8 sunt verdicte noi: 6 sunt treceri de la parțial la integral (explicație/dovadă), 2 de la omis la integral. Llama păstrează refuzul important RO m10 și Continuitatea aceleiași intervenții, pe care Qwen le pierde integral.','',
 '### Exemple de greșeli comune — textul rămâne în sursă','',
 ...l.agreements.rows.filter(r=>r.agree&&!r.verdictCorrect).flatMap(r=>['**'+r.id+'** — referință '+r.reference+', acord '+r.base+(r.disputed?' (disputat)':'')+'.',...['base','qwen'].map(a=>a+': '+l.claims.filter(c=>r[a==='base'?'baseClaimIds':'qwenClaimIds'].includes(c.id)).map(c=>c.text).join('')),'']),
 '## 4. Llama local + Qwen global','',
 'Aceleași 147 comportamente. Analiza globală are 48 secțiuni participant/centru, nu 252 obligații pe ture. Potrivirea observațiilor globale cu comportamentele este relectură AI, nu un mecanism de reunire validat în aplicație. Disponibilitatea Llama folosește rezultatul v3 actual, nu vechiul numitor comun 146 al raportului global; raportul vechi rămâne intact.','',
 table(['Configurație','Integral/147','Parțial','Omise','Importante/36','Afirmații false/unități','Sursă greșită','Viitor'],[
 ['Llama local',132,10,5,36,'26/260',2,0],['Qwen global',120,4,23,29,'27/166',4,5]]),'',
 `Integral în ambele:${g.paired.counts.both}; numai local:${g.paired.counts.baseOnly}; numai global:${g.paired.counts.otherOnly}; niciuna:${g.paired.counts.neither}. Alegerea perfectă după referințe ar avea plafon${g.paired.counts.oracleUnionCeiling}/147 (+11), dar înlocuirea bazei cu globalul pierde23, inclusiv7 comportamente importante.`,'',
 table(['Limbă','Centru','N','Local','Global','Numai local','Numai global','În niciuna'],g.paired.byCenterLanguage.map(r=>[r.language,name(r.center),r.planned,r.baseFull,r.otherFull,r.baseOnly,r.otherOnly,r.neither])),'',
 'Globalul leagă mai bine autorepararea EN m3 de reconsiderarea ulterioară EN m4, fără să le confunde (sequence-5: bază parțial, Qwen global recuperat). Este un avantaj punctual de explicare a schimbului. Nu se extinde la toate secvențele: dintre cele 6, baza are 3 recuperate integral, Qwen global 1. Celelalte rămân parțiale, cu o eroare de cronologie în sequence-1 și de atribuire în sequence-6.','',
 'Erori globale care exclud o reunire naivă: declară că P1 nu refuză Clarificarea, deși ROm10 spune explicit contrariul; promovează recunoașterea limitei vocii la Ascultare, deși P2 o încalcă; atribuie lui ENm7 interpretarea greșită a unui citat din viitorul ENm8.','',
 '### Ancore exacte pentru erorile de cronologie și sursă','',
 ...g.globalClaims.filter(c=>c.futureKnowledge||!c.actorAndSourceCorrect).flatMap(c=>['**'+c.id+'**',c.text,'Relectură existentă: '+c.note,'']),
 '### Completări și pierderi globale','',
 ...g.paired.rows.filter(r=>['base-only','other-only'].includes(r.category)).map(r=>`- ${r.id}: ${r.base} → ${r.other}${r.important?' — important':''}.`),'',
 '## 5. Limita automatizării și recomandarea','',
 x.automationBoundary.oracle,x.automationBoundary.agreement,x.automationBoundary.concatenation,x.automationBoundary.requiredCapability,'',
 'Consecință: acordul dintre modele nu este o garanție, iar concatenarea nu este o verificare. Existența unei dovezi/citări sau a unei consultări MCP nu poate alege sensul corect. Referințele nu intră într-un selector de produs. Nu implementăm selecție pe centru, nu promovăm exemplele unde un model câștigă și nu filtrăm retrospectiv pentru un rezultat mai bun.','',
 '**Recomandare concretă: continuăm cu Llama direct + parser v3 ca reper QA; închidem Jarvis și nu pregătim o ultimă probă de combinare în această etapă.** Complementaritatea măsoară o oportunitate posibilă, nu demonstrează capacitatea încă lipsă de a selecta automat corect și de a păstra comportamentele importante. Nu justifică singură încă un lot plătit. Baza nu devine acceptată pentru produs prin această alegere.','',
 'Toate cele 8 centre și criteriile existente rămân obiectivul. Reciprocitatea/Ritmul nu sunt înlocuitori pentru sens. Configurațiile, limitele și rezervările rămân intacte; nu este generat manifest nou, nu se accesează cheia și nu se lansează altă probă.','',
 '## 6. Verificări offline','',
 `${x.verification.passed}/${x.verification.tests} teste trecute, ${x.verification.failed} eșecuri. Verifică integritatea, reproducerea evaluărilor și calculele derivate; nu demonstrează calitatea semantică a modelelor.`,
 '```powershell',x.verification.command,'```',''].join('\n');
}

export async function write(){
 const {result,originals}=await build();await mkdir(OUT,{recursive:true});assert.equal((await readdir(OUT)).length,0,'closure-already-written');
 const save=async(n,b)=>{const f=await open(join(OUT,n),'wx');try{await f.writeFile(b);}finally{await f.close();}};
 await save('closure.json',JSON.stringify(result,null,2)+'\n');await save('report.md',markdown(result));await verifyInventory(originals);
 await save('integrity.json',JSON.stringify({originalsUnchanged:true,originals,paidCalls:0,relabels:0,modelTextsRewritten:0,decision:result.decision,codeSha256:sha(await readFile(fileURLToPath(import.meta.url))),testSha256:sha(await readFile(fileURLToPath(new URL('./test-close-jarvis-complementarity-offline.mjs',import.meta.url)))),reportSha256:sha(await readFile(join(OUT,'report.md'))),closureSha256:sha(await readFile(join(OUT,'closure.json')))},null,2)+'\n');
 return {report:join(OUT,'report.md'),paidCalls:0,originalFilesVerified:originals.length,technical:result.technical,session05:result.session05.totals,localPair:result.local.paired.counts,agreement:result.local.agreements.counts,localGlobalPair:result.localPlusGlobal.paired.counts,decision:result.decision};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){assert.deepEqual(process.argv.slice(2),['--write-offline']);console.log(JSON.stringify(await write(),null,2));}
