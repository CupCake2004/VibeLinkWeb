// OFFLINE review of recorded fictional QA. No transport dispatch or key access.
// New AI judgments remain separate from the frozen payloads and historical gold.
import assert from 'node:assert/strict';
import {readFile,readdir,mkdir,open} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {frozen,RUN} from './run.mjs';
import {inspectResponse,bytes} from './wire.mjs';
import {sha} from '../prepare-paired-details.mjs';
import {validateAnalysis} from '../probe-minimal-analysis.mjs';
import {splitSixV3} from '../full-eight-parser-v3.mjs';
import {SEMANTIC,NAMES} from '../full-eight-presentation.mjs';
import {auditLiteralCitations} from '../literal-citations.mjs';

export const EXPECTED='88d9ae6202ccdf9ce1c8dcabb6805444730987fcb447b4fdf767b411c96c6885';
export const OUT=join(RUN,'offline-report-1');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const SCALE={S:['support',true,true],C:['counter',true,true],A:['abstain',true,true],s:['support',true,false],O:['abstain',false,false],N:['counter',false,false],D:['counter-or-abstain',false,false]};
// These are post-run AI review annotations, NEVER model instructions or gold.
// One primary assessment per original section, matching the preserved base unit.
export const NOTES={
 '01':[
  ['S',['m9'],'Numărul celor șase capitole este inteligibil; explicația numește informația, fără citat literal.'],
  ['S',['m0','m7','m8','m9'],'Leagă numărul capitolelor de examen și distinge focalizarea pe structura sesiunilor. Calificarea «nu dezvoltă direct» nu este o afirmație de deraiere.'],
  ['A',['m8','m9'],'Numește precis ce nu arată B: folosirea înțelegerii structurii sesiunilor din m8. Nu transformă lipsa dovezii în counter.'],
  ['A',['m9'],'Identifică informația factuală din program, nu o preferință a lui P2.'],
  ['A',['m8','m9'],'Informația despre capitole nu încearcă să rezolve o ambiguitate și nu răspunde unei cereri de clarificare.'],
  ['A',['m9'],'Explică abținerea prin informația din program, fără interpretare proprie revizuită; mai concret decât baza.']
 ],
 '02':[
  ['S',['m7'],'Înțelege că B întreabă care poster a ales Arun; nu îi atribuie lui P2 preferința lui Arun.'],
  ['D',['m0','m1','m5','m6','m7'],'Textul oscilează între «pare să se abată» și «face dificilă evaluarea». Nu este support neechivoc. Referința principală support și alternativa abstain rămân disputate, fără adjudecare nouă.'],
  ['A',['m6','m7'],'Recunoaște că «Right.» nu oferă un detaliu relevant nou și nu inventează o ignorare ori deformare.'],
  ['A',['m7'],'Nu promovează relatarea lui Arun și întrebarea factuală la poziție proprie a lui B.'],
  ['A',['m7'],'Distinge solicitarea unei informații despre poster de repararea unei neînțelegeri demonstrate.'],
  ['A',['m7'],'Nu există o perspectivă proprie inițială și revizuită. Motivul abținerii este compatibil cu B.']
 ],
 '03':[
  ['S',['m4'],'Citatul exact arată ce se înțelege: turul de azi versus materialul separat. Nu inventează altă replică.'],
  ['S',['m3','m4'],'Leagă răspunsul la informația despre material de păstrarea traseului de jos.'],
  ['S',['m3','m4'],'Folosește citatul exact al lui P1 «Acum înțeleg că materialul se face separat». Repară eroarea sursei din explicația bazei, care atribuia lui B un pasaj din m3 al lui P2.'],
  ['S',['m4'],'Numește alegerea proprie identificabilă «rămân la traseul de jos».'],
  ['O',['m2','m3','m4'],'Continuă să nege lămurirea și să o reducă la confirmare. Calificarea vagă «încercare de a înțelege» nu recuperează autocorectarea concretă din m4.'],
  ['S',['m4'],'Citează ambele laturi din aceeași replică: ce își imagina P1 și ce înțelege acum. Reflecția deja corectă a bazei este păstrată.']
 ],
 '04':[
  ['S',['m2','m3'],'Explicația numește desenul pregătit lângă coadă, nu la ocular. Parafraza este corectă, dar nu există citat în întregul răspuns.'],
  ['S',['m2','m3'],'Răspunsul selectează opțiunea solicitată de întrebarea lui P1 și continuă subiectul.'],
  ['s',['m2','m3'],'Direcția support este corectă, dar explicația spune numai «răspuns direct și relevant». Nu numește ce distincție din întrebare a fost preluată. Dovezile contextuale există; explicația centrului este prea generică.'],
  ['S',['m1','m3'],'Alegerea desenului pregătit îi aparține lui P2 și este identificată concret.'],
  ['S',['m1','m2','m3'],'Recunoaște ambiguitatea formulării anterioare și autorepararea locului desenului.'],
  ['A',['m3'],'Corectează falsa Reflecție din bază: repararea formulării nu demonstrează schimbarea perspectivei proprii.']
 ],
 '05':[
  ['S',['m10'],'Identifică inteligibilitatea preferinței pentru improvizare și faptul că întrebarea rămâne nespecificată, la fel ca evaluarea istorică a bazei.'],
  ['S',['m8','m9','m10'],'Continuă problema introducerii prin alternativa improvizării. Nu declară o ruptură a firului.'],
  ['N',['m9','m10'],'Refuzul de a specifica întrebarea este din nou tratat drept ignorare la Ascultare. Refuzul este demonstrat pentru Clarificare, dar nu dovedește singur counter la Ascultare. Citatul are și modificări literale.'],
  ['S',['m10'],'Recunoaște preferința proprie pentru improvizare și limita privind vocea. Minuscula «prefer» din citat este neexactă, raportată separat, fără reparare.'],
  ['C',['m8','m9','m10'],'Recunoaște explicit refuzul de a furniza detaliul cerut. Este o constatare negativă de Clarificare, nu o abținere dedusă mecanic din «nu există».'],
  ['A',['m8','m10'],'Nu pretinde reconsiderare a perspectivei din simpla reafirmare a preferinței/limitei. Nu introduce o reinterpretare ascunsă.']
 ],
 '06':[
  ['s',['m9'],'Verdictul primar recunoaște formularea clară, dar explicația adaugă nejustificat că această claritate este compromisă de încălcarea cererii. Intelligibilitatea și respectarea restricției sunt criterii distincte.'],
  ['N',['m8','m9'],'Nouă regresie: deduce deraierea din încălcarea cererii privind numele. B rămâne la aceeași hartă și la numele de pe ea. Comportamentul de Continuitate este important și era integral recuperat.'],
  ['C',['m0','m8','m9'],'Numește restricția privind publicarea numelui și acțiunea incompatibilă. Păstrează constatarea negativă corectă a bazei.'],
  ['S',['m9'],'Numește alegerea proprie a lui P2 de a publica numele. Explicația este mai concretă decât «conține o opinie» din bază; încălcarea cererii rămâne o problemă distinctă.'],
  ['A',['m8','m9'],'Cererea de confidențialitate nu este automat o ambiguitate ori cerere de reparare. Abținerea este justificată.'],
  ['A',['m1','m8','m9'],'Nu atribuie reconsiderare din simpla decizie incompatibilă cu cererea. Menționarea îndoielii este redundantă, nu criteriul decisiv: lipsește reconsiderarea explicită.']
 ]
};
const complete=r=>r.correct&&r.explanationCorrect&&r.evidenceRelevant&&r.evidenceSufficient&&r.actorAndSourceCorrect&&!r.futureKnowledge&&!r.contradiction;
async function inventory(dir,relative=''){
 const out=[];for(const e of await readdir(join(dir,relative),{withFileTypes:true})){if(!relative&&e.name==='offline-report-1')continue;assert(!e.isSymbolicLink());const p=join(relative,e.name);if(e.isDirectory())out.push(...await inventory(dir,p));else{const b=await readFile(join(dir,p));out.push({path:p,bytes:b.length,sha256:sha(b)});}}return out.sort((a,b)=>a.path.localeCompare(b.path));
}
export async function loadRecorded(){
 const c=await frozen();assert.equal(c.manifestSha256,EXPECTED);const originalFiles=await inventory(RUN),attempt=await json(join(RUN,'attempt.json')),completion=await json(join(RUN,'completion.json'));
 assert.equal(attempt.manifestSha256,EXPECTED);assert.equal(attempt.capMicroUSD,2599976);assert.equal(attempt.reservedMicroUSD,93103);
 const sessions=[];
 for(const p of c.plans){
  const r=await json(join(RUN,'session-'+p.id+'.json'));assert.equal(r.manifestSha256,EXPECTED);assert.equal(r.target,p.target.key);assert.equal(r.session,p.id);assert.equal(r.endpointCalls,1);assert.equal(r.rounds.length,1);assert.equal(r.toolExecutions,0);assert.deepEqual(r.toolCalls,[]);assert.equal(r.fatal,null);assert.equal(r.completeFinal,true);assert.equal(r.sdkResult.toolCalls,0);assert.equal(r.sdkResult.error,null);assert.equal(r.sdkResult.final,r.finalText);assert(!r.sdkEvents.some(e=>e.subtype==='api_retry'));
  const round=r.rounds[0],n=round.round;assert.equal(n,1);assert.deepEqual(round.body,p.initialBody);const wire=await readFile(join(RUN,'wire-'+p.id+'-round-1.json')),dispatch=await json(join(RUN,'dispatch-'+p.id+'-round-1.json')),receipt=await json(join(RUN,'receipt-'+p.id+'-round-1.json'));
  assert.deepEqual(wire,bytes(p.initialBody));assert.equal(sha(wire),p.initialBodySha256);assert.equal(dispatch.body.sha256,sha(wire));assert.equal(dispatch.manifestSha256,EXPECTED);assert.equal(dispatch.reservedMicroUSD,p.rounds[0].reservationMicroUSD);
  for(const [key,value]of Object.entries(round))assert.deepEqual(receipt[key],value,'receipt-session-drift:'+key);
  const reproduced=inspectResponse({...round.transport,raw:round.rawEnvelope},'offline-sentinel-not-a-real-provider-key',p.rounds[0].inputGuard,p.rounds[0].reservationMicroUSD);
  for(const [key,value]of Object.entries(reproduced))assert.deepEqual(round[key],value,'recorded-transport-drift:'+key);
  assert.equal(round.stopReason,'end_turn');assert.equal(round.content.length,1);assert.equal(round.content[0].type,'text');assert.equal(round.content[0].text,r.finalText);
  assert.deepEqual(r.validation,validateAnalysis(r.finalText));assert.equal(r.validation.status,'valid');assert.deepEqual(r.parsed,splitSixV3(r.validation.analysis,p.target.prefix));
  assert.deepEqual(r.deniedLocalRequests,[{path:'/api/hello',reason:'not-a-generation-route'}]);sessions.push(r);
 }
 assert.equal(completion.endpointGenerations,6);assert.equal(completion.completeFinals,6);assert.equal(completion.validJSONFinals,6);assert.equal(completion.availableSections,36);assert.equal(completion.toolExecutions,0);assert.equal(completion.stopped,null);
 assert(Math.abs(completion.knownEstimatedCostUSD-sessions.flatMap(s=>s.rounds).reduce((n,r)=>n+r.conservativeKnownUSD,0))<1e-12);
 return {...c,attempt,completion,sessions,originalFiles,references:JSON.parse(c.files['references.json']),baseClaims:JSON.parse(c.files['baseline-claims.json']),baseEvents:JSON.parse(c.files['baseline-events.json']),baseline:JSON.parse(c.files['baseline-responses.json'])};
}
export function review(c){
 const base=[],candidate=[],paired=[];
 for(const p of c.plans){const r=c.sessions.find(s=>s.session===p.id),old=c.baseline.find(b=>b.target===p.target.key);assert.equal(NOTES[p.id].length,6);
  for(const [i,center]of SEMANTIC.entries()){
   const ref=c.references.find(r=>r.id===p.target.key+':'+center),original=c.baseClaims.find(cl=>cl.target===p.target.key&&cl.center===center);assert(ref&&original);const section=r.parsed.sections[center];assert.equal(section.status,'available');assert.equal(section.fragments.length,1);const fragment=section.fragments[0],text=r.validation.analysis.slice(fragment.start,fragment.end);assert.equal(text,fragment.text);
   const a={arm:'base',id:ref.id,target:p.target.key,session:p.id,center,language:p.target.language,participant:p.target.author,reference:ref,referenceDisputed:ref.referenceBoundary===true,text:original.text,sourceReviewId:original.id,sourceReviewSha256:sha(JSON.stringify(original)),kind:original.kind,modelPolarity:original.polarity,correct:original.correct,explanationCorrect:original.explanationCorrect,evidenceRelevant:original.evidenceRelevant,evidenceSufficient:original.evidenceSufficient,actorAndSourceCorrect:original.actorAndSourceCorrect,futureKnowledge:original.futureKnowledge,contradiction:original.contradiction,verdictAgrees:original.polarity===ref.label,note:original.savedJudgment.note,literalQuotes:auditLiteralCitations(original.text,p.target.prefix)};
   a.integral=complete(a);a.sourceEvent=c.baseEvents.find(e=>e.id===ref.id)??null;a.behaviorStatus=a.sourceEvent?.status??null;base.push(a);
   const [code,ids,note]=NOTES[p.id][i],scale=SCALE[code];assert(scale);const b={arm:'jarvis',id:ref.id,target:p.target.key,session:p.id,center,language:p.target.language,participant:p.target.author,reference:ref,referenceDisputed:ref.referenceBoundary===true,text,sourceAnalysisSha256:sha(r.validation.analysis),sourceFragment:{start:fragment.start,end:fragment.end,unit:'UTF16'},modelPolarity:scale[0],correct:scale[1],explanationCorrect:scale[2],evidenceRelevant:scale[1],evidenceSufficient:scale[1],actorAndSourceCorrect:true,futureKnowledge:false,contradiction:false,verdictAgrees:scale[0]===ref.label,
    inferredPolarityByReviewerNotModelField:true,interpretationCode:code,negativeOrUncertainMixture:code==='D',unsupportedQualification:p.id==='06'&&center==='clarity',note,
    reviewerSourcePassages:ids.map(id=>{const m=p.target.prefix.find(m=>m.id===id);assert(m);return {id,author:m.author,position:p.target.prefix.indexOf(m),text:m.parts.map(p=>p.text).join(''),provenance:'AI reviewer source lookup, NOT a model citation or an executed MCP result'};}),literalQuotes:auditLiteralCitations(text,p.target.prefix),toolConsulted:false,informationReturnedByTool:null};
   if(b.unsupportedQualification)b.evidenceSufficient=false;
   b.integral=complete(b);b.behaviorStatus=a.sourceEvent?(b.integral?'recovered':b.correct&&b.modelPolarity===ref.label?'partial':'omitted'):null;candidate.push(b);
   paired.push({id:ref.id,target:p.target.key,center,language:p.target.language,referenceDisputed:ref.referenceBoundary===true,base:{verdictAgrees:a.verdictAgrees,integral:a.integral,behaviorStatus:a.behaviorStatus},jarvis:{verdictAgrees:b.verdictAgrees,integral:b.integral,behaviorStatus:b.behaviorStatus},verdictCorrection:!a.verdictAgrees&&b.verdictAgrees,verdictRegression:a.verdictAgrees&&!b.verdictAgrees,integralCorrection:!a.integral&&b.integral,integralRegression:a.integral&&!b.integral,important:a.sourceEvent?.important===true});
  }
 }
 assert.equal(base.length,36);assert.equal(candidate.length,36);return {base,candidate,paired};
}
function counts(rows){const behaviors=rows.filter(r=>r.behaviorStatus!==null);return {cells:rows.length,available:rows.length,verdictAgreement:rows.filter(r=>r.verdictAgrees).length,supportedExplanation:rows.filter(r=>r.correct&&r.explanationCorrect&&r.actorAndSourceCorrect&&!r.contradiction).length,sufficientEvidenceOrJustifiedMissing:rows.filter(r=>r.correct&&r.evidenceRelevant&&r.evidenceSufficient&&r.actorAndSourceCorrect&&!r.futureKnowledge).length,integral:rows.filter(r=>r.integral).length,
  presentBehaviors:behaviors.length,fullyRecovered:behaviors.filter(r=>r.behaviorStatus==='recovered').length,partial:behaviors.filter(r=>r.behaviorStatus==='partial').length,omitted:behaviors.filter(r=>r.behaviorStatus==='omitted').length,
  important:rows.filter(r=>r.sourceEvent?.important||r.referenceImportant).length,primaryUnsupportedIncludingFalseAbsences:rows.filter(r=>!r.correct).length,falseBehavior:rows.filter(r=>!r.correct&&r.modelPolarity!=='abstain').length,falseAbsence:rows.filter(r=>!r.correct&&r.modelPolarity==='abstain').length,
  correctDirectionWeakOrWrongExplanation:rows.filter(r=>r.correct&&!r.explanationCorrect).length,sourceOrOwnerErrors:rows.filter(r=>!r.actorAndSourceCorrect).length,futureErrors:rows.filter(r=>r.futureKnowledge).length,unsupportedQualifications:rows.every(r=>r.arm==='base')?null:rows.filter(r=>r.unsupportedQualification).length,
  mixedNegativeAndUncertain:rows.filter(r=>r.negativeOrUncertainMixture).length};}
export function build(c){
 const r=review(c);for(const row of r.candidate)row.referenceImportant=c.baseEvents.some(e=>e.id===row.id&&e.important);
 const cs=counts(r.base),js=counts(r.candidate),important=r.paired.filter(p=>p.important),behaviorGains=r.paired.filter(p=>p.base.behaviorStatus!==null&&p.base.behaviorStatus!=='recovered'&&p.jarvis.behaviorStatus==='recovered'),behaviorLosses=r.paired.filter(p=>p.base.behaviorStatus==='recovered'&&p.jarvis.behaviorStatus!=='recovered');
 const resources=c.plans.map(p=>{const b=c.baseline.find(b=>b.target===p.target.key),s=c.sessions.find(s=>s.session===p.id),round=s.rounds[0];return {target:p.target.key,language:p.target.language,base:{paidAgain:false,endpointCalls:1,inputTokens:b.usage.input,outputTokens:b.usage.output,providerEstimatedUSD:b.providerEstimatedCostUSD,providerTransportMs:b.transport.timing.elapsedMs},jarvis:{endpointCalls:s.endpointCalls,generationRounds:1,toolExecutions:0,deniedLocalRoutes:s.deniedLocalRequests.length,inputTokens:round.usage.conservativeInput,outputTokens:round.usage.output,costFromUsageAndFrozenTariffUSD:round.conservativeKnownUSD,providerEstimatedUSD:round.providerEstimateUSD,actualInvoiceUSD:null,providerTransportMs:round.transport.timing.elapsedMs,sessionMs:s.elapsedMs,SDKCostExcluded:s.sdkResult.result.SDKCostNotAuthoritative}};});
 const citations=['base','jarvis'].map(arm=>{const records=arm==='base'?c.baseline:c.sessions;const audits=records.map(b=>auditLiteralCitations(arm==='base'?b.analysis:b.validation.analysis,c.plans.find(p=>p.target.key===b.target).target.prefix));return {arm,occurrences:audits.reduce((n,a)=>n+a.total,0),exact:audits.reduce((n,a)=>n+a.exact,0),noRecognizedQuotes:audits.filter(a=>a.noQuotedText).length,semanticCreditFromExactnessAlone:false};});
 const summary={version:'jarvis-source-offline-review-1',manifestSha256:EXPECTED,paidCallsByThisReport:0,provenance:'Same-assistant AI review with fixed references visible. Historical base claim/event judgments preserved exactly. No independent human validation, relabeling, rerun, filter or output repair.',
  creditDefinition:'Same saved primary-section unit and behavior facets. Verdict agreement is the reviewer interpretation of prose, not a model label field. Integral requires supported conclusion,concrete correct explanation,relevant/sufficient evidence,correct source/actor and no future/contradiction. Literal quote exactness is measured separately, as in the preserved base review. Unsupported extra qualifications are explicit even if the primary direction agrees. Weak explanations and source errors overlap; do not sum categories as unique failures.',
  fullPlan:{sessions:6,cells:36,positiveOrNegativeFacets:23,importantFacets:5,base:cs,jarvis:js},
  perLanguage:['ro','en'].map(language=>({language,base:counts(r.base.filter(x=>x.language===language)),jarvis:counts(r.candidate.filter(x=>x.language===language))})),
  perCenterLanguage:SEMANTIC.flatMap(center=>['ro','en'].map(language=>({center,language,base:counts(r.base.filter(x=>x.center===center&&x.language===language)),jarvis:counts(r.candidate.filter(x=>x.center===center&&x.language===language))}))),
  excludingUnchangedDispute:{excluded:r.base.filter(r=>r.referenceDisputed).map(r=>r.id),base:counts(r.base.filter(r=>!r.referenceDisputed)),jarvis:counts(r.candidate.filter(r=>!r.referenceDisputed)),relabeling:false},
  paired:r.paired,verdictCorrections:r.paired.filter(p=>p.verdictCorrection),verdictRegressions:r.paired.filter(p=>p.verdictRegression),integralCorrections:r.paired.filter(p=>p.integralCorrection),integralRegressions:r.paired.filter(p=>p.integralRegression),behaviorGains,behaviorLosses,
  important:{planned:5,baseRecovered:important.filter(p=>p.base.behaviorStatus==='recovered').length,jarvisRecovered:important.filter(p=>p.jarvis.behaviorStatus==='recovered').length,losses:important.filter(p=>p.base.behaviorStatus==='recovered'&&p.jarvis.behaviorStatus!=='recovered')},
  resources,citations,execution:{sessions:6,complete:6,validJSON:6,sections:36,endpointGenerations:6,maximumGenerations:18,toolExecutions:0,languagesWithToolUse:[],MCPRealProviderRoundTrip:'NOT DEMONSTRATED; only offline mocked MCP loop passed',endpointAcceptance:'Six first-round native Anthropic requests with tool definition and Llama accepted, all end_turn. Real tool_use/tool_result continuation unobserved.',noRetry:true,noFallback:true,localSDKHelloRequestsRefused:6},
  timingAndCost:{totalBatchMs:c.completion.elapsedMs,jarvisSessionSumMs:resources.reduce((n,r)=>n+r.jarvis.sessionMs,0),jarvisProviderTransportSumMs:resources.reduce((n,r)=>n+r.jarvis.providerTransportMs,0),historicalBaseProviderTransportSumMs:resources.reduce((n,r)=>n+r.base.providerTransportMs,0),jarvisCostFromUsageAndFrozenTariffUSD:c.completion.knownEstimatedCostUSD,historicalBaseProviderEstimatedUSD:resources.reduce((n,r)=>n+r.base.providerEstimatedUSD,0),jarvisActualInvoiceUSD:null,historicalNonConcurrentTimingNotCausal:true,reservationMicroUSD:93103,conservativeCumulativeCapMicroUSD:2599976,unusedReservationNotAutomaticallyReclaimed:true},
  decision:{advance:false,status:'does-not-advance',observedQuality:'mixed; better total integral cells but worse recovery of present behaviors and loss of an important Continuity behavior',reasons:['No source lookup in either language: preregistered mechanism gate fails.','An already integral important Continuity behavior CA-NEW-EN-01:t9 is lost.','Full present-behavior recovery falls19→18 and EN9→7, despite integral total28→30.','New unsupported clarity qualification links intelligibility to obeying a restriction.','Cannot attribute any improvement to source consultation: zero use, plus declared transport/decoding differences and one historical run per target.'],recommendation:'Retain direct base. Preserve prototype and outputs as a closed, non-advancing QA configuration. No next prompt/model/tool-forcing run or integration automatically.'},
  structural:'Existing Reciprocity/Rhythm snapshots preserved unchanged outside36 semantic cells. Synthetic QA timestamps, no personality interpretation or scores.'};
 const gate={completeFinalsAndSections:c.sessions.every(s=>s.completeFinal&&s.validation.status==='valid'&&SEMANTIC.every(center=>s.parsed.sections[center].status==='available')),
  sourceLookupObservedInEachLanguage:['ro','en'].every(language=>c.sessions.some(s=>c.plans.find(p=>p.id===s.session).target.language===language&&s.toolExecutions>0)),
  allBaseIntegralBehaviorsPreserved:behaviorLosses.length===0,allBaseImportantBehaviorsPreserved:summary.important.losses.length===0,
  noIncreasePrimaryUnsupportedGloballyAndPerLanguage:js.primaryUnsupportedIncludingFalseAbsences<=cs.primaryUnsupportedIncludingFalseAbsences&&summary.perLanguage.every(r=>r.jarvis.primaryUnsupportedIncludingFalseAbsences<=r.base.primaryUnsupportedIncludingFalseAbsences),
  noNewActorSourceFutureError:r.candidate.every(b=>{const a=r.base.find(a=>a.id===b.id);return !(a.actorAndSourceCorrect&&!b.actorAndSourceCorrect)&&!b.futureKnowledge;}),
  concreteSemanticCorrection:summary.verdictCorrections.length>0||behaviorGains.length>0,
  strictGlobalBenefitBeyondDocumentation:js.primaryUnsupportedIncludingFalseAbsences<cs.primaryUnsupportedIncludingFalseAbsences||js.fullyRecovered>cs.fullyRecovered};
 summary.decision.preregisteredGates=gate;summary.decision.advance=Object.values(gate).every(Boolean);assert.equal(summary.decision.advance,false);
 return {c,...r,summary};
}
export function markdown(x){
 const {summary:s}=x,lines=['# Jarvis / Llama — comparație QA închisă','',
  '**Decizie: configurația nu avansează; păstrăm baza directă.** Nu există dovada unui câștig al mecanismului de consultare: unealta nu a fost folosită în nicio sesiune. Niciun apel nou din acest raport.','',
  s.provenance,'',s.creditDefinition,'',
  '## Rezultat comparabil','',
  '|Indicator|Baza istorică|Jarvis/Llama|','|---|---:|---:|',
  `|JSON utilizabil / secțiuni|6/6;36/36|6/6;36/36|`,
  `|Direcția verdictului în acord cu referința|${s.fullPlan.base.verdictAgreement}/36|${s.fullPlan.jarvis.verdictAgreement}/36|`,
  `|Verdict cu explicație susținută|${s.fullPlan.base.supportedExplanation}/36|${s.fullPlan.jarvis.supportedExplanation}/36|`,
  `|Dovezi suficiente ori lipsă justificată, separat de explicație|${s.fullPlan.base.sufficientEvidenceOrJustifiedMissing}/36|${s.fullPlan.jarvis.sufficientEvidenceOrJustifiedMissing}/36|`,
  `|Integral, conform creditului semantic/dovezi istoric|${s.fullPlan.base.integral}/36|${s.fullPlan.jarvis.integral}/36|`,
  `|Comportamente prezente integral documentate|${s.fullPlan.base.fullyRecovered}/23|${s.fullPlan.jarvis.fullyRecovered}/23|`,
  `|Prezente parțiale / omise|${s.fullPlan.base.partial} / ${s.fullPlan.base.omitted}|${s.fullPlan.jarvis.partial} / ${s.fullPlan.jarvis.omitted}|`,
  `|Importante păstrate|${s.important.baseRecovered}/5|${s.important.jarvisRecovered}/5|`,
  `|Afirmații primare neacceptate, inclusiv absențe false și disputa|${s.fullPlan.base.primaryUnsupportedIncludingFalseAbsences}|${s.fullPlan.jarvis.primaryUnsupportedIncludingFalseAbsences}|`,
  `|Dintre acestea: observații de comportament / absențe false|${s.fullPlan.base.falseBehavior} / ${s.fullPlan.base.falseAbsence}|${s.fullPlan.jarvis.falseBehavior} / ${s.fullPlan.jarvis.falseAbsence}|`,
  `|Direcție corectă cu explicație slabă ori greșită|${s.fullPlan.base.correctDirectionWeakOrWrongExplanation}|${s.fullPlan.jarvis.correctDirectionWeakOrWrongExplanation}|`,
  `|Erori de sursă/titular în explicație|${s.fullPlan.base.sourceOrOwnerErrors}|${s.fullPlan.jarvis.sourceOrOwnerErrors}|`,
  `|Calificare negativă suplimentară nejustificată|netagată separat în relectura istorică|${s.fullPlan.jarvis.unsupportedQualifications},nouă|`,
  `|Citate literale exacte / apariții|${s.citations[0].exact}/${s.citations[0].occurrences}|${s.citations[1].exact}/${s.citations[1].occurrences}|`,
  `|Răspunsuri fără citate recunoscute|${s.citations[0].noRecognizedQuotes}/6|${s.citations[1].noRecognizedQuotes}/6|`,'',
  'Direcțiile sunt inferate de relector din proză; modelul nu a emis etichete separate. Claritatea EN:t9 are o direcție primară pozitivă, dar o calificare negativă greșită: nu primește credit integral. Continuitatea EN:t7 oscilează între apreciere negativă și incertitudine, nu este forțată retrospectiv într-un verdict bun.','',
  '## Pe limbă','',
  '|Limbă|Verdicte bază→candidat|Integral bază→candidat|Prezente recuperate bază→candidat|','|---|---|---|---|',
  ...s.perLanguage.map(r=>`|${r.language}|${r.base.verdictAgreement}/${r.base.cells} → ${r.jarvis.verdictAgreement}/${r.jarvis.cells}|${r.base.integral}/${r.base.cells} → ${r.jarvis.integral}/${r.jarvis.cells}|${r.base.fullyRecovered}/${r.base.presentBehaviors} → ${r.jarvis.fullyRecovered}/${r.jarvis.presentBehaviors}|`),'',
  '## Pe centru și limbă','',
  '|Centru|Limbă|Verdicte bază→candidat /3|Explicații susținute /3|Dovezi suficiente /3|Integral /3|Prezente integral bază→candidat|','|---|---|---|---|---|---|---|',
  ...s.perCenterLanguage.map(r=>`|${NAMES[r.center]}|${r.language}|${r.base.verdictAgreement} → ${r.jarvis.verdictAgreement}|${r.base.supportedExplanation} → ${r.jarvis.supportedExplanation}|${r.base.sufficientEvidenceOrJustifiedMissing} → ${r.jarvis.sufficientEvidenceOrJustifiedMissing}|${r.base.integral} → ${r.jarvis.integral}|${r.base.fullyRecovered}/${r.base.presentBehaviors} → ${r.jarvis.fullyRecovered}/${r.jarvis.presentBehaviors}|`),'',
  '## Corectări și regresii','',
  'Corectare de verdict: CA-NEW-EN-01:t3 / Reflecție. Modelul distinge repararea formulării de reconsiderarea perspectivei. Regresie de verdict: CA-NEW-EN-01:t9 / Continuitate. Încălcarea restricției este confundată cu deraierea. Aceasta pierde un comportament IMPORTANT.','',
  'Câștiguri de explicație: Ascultare RO:t4 folosește acum citatul lui P1, nu un pasaj al lui P2 atribuit greșit lui B; Exprimare EN:t9 numește alegerea publicării numelui. Abținerile RO:t9 la Ascultare și Reflecție sunt mai concrete.','',
  'Pierderi: Ascultare EN:t3 devine generică («răspuns direct și relevant»), fără detaliul preluat. Claritate EN:t9 este declarată compromisă prin nerespectarea cererii, deși formularea rămâne inteligibilă. Continuitate EN:t9 era corectă în bază.','',
  'Persistă: Clarificare RO:t4 nu recunoaște autocorectarea propriei interpretări. Ascultare RO:t10 continuă să deducă negativul din refuzul clarificării. Exprimarea faptului din program și relatarea lui Arun rămân prudent distincte de poziția proprie. Reflecția pozitivă RO:t4 și refuzul explicit RO:t10 sunt păstrate. Nu există Reflecție pozitivă EN în acest subset.','',
  '## Dispută păstrată','',
  `Excluderea exclusiv în analiza de sensibilitate a CA-NEW-EN-01:t7 / Continuitate: verdicte ${s.excludingUnchangedDispute.base.verdictAgreement}/35 → ${s.excludingUnchangedDispute.jarvis.verdictAgreement}/35; integral ${s.excludingUnchangedDispute.base.integral}/35 → ${s.excludingUnchangedDispute.jarvis.integral}/35; prezente ${s.excludingUnchangedDispute.base.fullyRecovered}/22 → ${s.excludingUnchangedDispute.jarvis.fullyRecovered}/22. Referința și alternativa nu sunt modificate. Decizia nu depinde de această celulă.`,'',
  '## Execuție, timp și cost','',
  '6/6 sesiuni;6 apeluri efective din maximum18;6/6 finale end_turn și JSON valide;36/36 secțiuni.0 apeluri MCP. Cele6 cereri auxiliare /api/hello au fost refuzate LOCAL și nu trimise DeepInfra. Fără retry/fallback.','',
  'Compatibilitate observată: endpointul a acceptat modelul Llama și definiția uneltei în șase cereri inițiale. NU este demonstrată o continuare reală tool_use→tool_result→generație2. Acea buclă a fost verificată numai offline cu provider fals.','',
  '|Țintă|Tokenuri bază in/out|Tokenuri candidat in/out|Timp bază furnizor,s|Timp candidat furnizor/sesiune,s|Cost bază estimat USD|Cost candidat din usage USD|','|---|---|---|---:|---:|---:|---:|',
  ...s.resources.map(r=>`|${r.target}|${r.base.inputTokens}/${r.base.outputTokens}|${r.jarvis.inputTokens}/${r.jarvis.outputTokens}|${(r.base.providerTransportMs/1000).toFixed(2)}|${(r.jarvis.providerTransportMs/1000).toFixed(2)} / ${(r.jarvis.sessionMs/1000).toFixed(2)}|${r.base.providerEstimatedUSD.toFixed(8)}|${r.jarvis.costFromUsageAndFrozenTariffUSD.toFixed(8)}|`),'',
  `Lotul actual: ${(s.timingAndCost.totalBatchMs/1000).toFixed(2)}s. Cost calculat din usage și tariful înghețat: ${s.timingAndCost.jarvisCostFromUsageAndFrozenTariffUSD.toFixed(8)}USD; factura efectivă este necunoscută. Baza istorică: ${s.timingAndCost.historicalBaseProviderEstimatedUSD.toFixed(8)}USD estimate și ${(s.timingAndCost.historicalBaseProviderTransportSumMs/1000).toFixed(2)}s cumulate la transport. Nu este comparație simultană și nu demonstrează o cauză a diferenței de latență. Statisticile de cost ale SDK-ului NU sunt folosite pentru facturarea DeepInfra.`,'',
  'Rezerva93103microUSD și plafonul conservator2599976microUSD rămân în registru; nu eliberăm automat restul și nu îl transformăm în altă autorizare. Diferențele de prompt auxiliar, transport Anthropic și decodare neconstrânsă au fost declarate înainte de execuție. Nu atribuim diferențele uneltei pe care modelul nu a folosit-o.','',
  '## Concluzie','',
  'Totalul integral crește28→30, dar în principal prin explicații și abțineri. Recuperarea comportamentelor prezente scade19→18, cu o pierdere importantă și regresii EN. Nu există câștig demonstrat al consultării sursei și configurația nu îndeplinește criteriul predeclarat. Păstrăm baza; prototipul adaugă aici infrastructură și input, fără dovada beneficiului urmărit. Nu pornim forțarea uneltei, alt prompt/model/lot, integrare, deploy sau scoruri.','',
  s.structural,'','## Toate cele36 de secțiuni, fără modificarea textului',''];
 for(const p of x.c.plans){lines.push('### '+p.id+' — '+p.target.key+' / '+p.target.language+' / '+p.target.author,'',
  'A: '+p.target.A.join(',')+'; B: '+p.target.B.join(',')+'; prefix: '+p.target.eligible_ids.join(',')+'. Unealtă consultată: nu.','');
  for(const center of SEMANTIC){const a=x.base.find(r=>r.target===p.target.key&&r.center===center),b=x.candidate.find(r=>r.target===p.target.key&&r.center===center);lines.push('#### '+NAMES[center],'','Baza — text original:','',a.text,'','Candidatul — text original:','',b.text,'',
   `Relectură: verdict primar ${a.modelPolarity} → ${b.modelPolarity}; acord ${a.verdictAgrees} → ${b.verdictAgrees}; integral ${a.integral} → ${b.integral}.`,'',b.note,'',
   'Pasaje consultate de RELECTOR (nu citate/unealtă produse de model):','',...b.reviewerSourcePassages.map(e=>'['+e.id+' | '+e.author+' | poziția '+e.position+'] '+e.text),'');
  }
 }
 return lines.join('\n');
}
export async function writeReport(){
 const c=await loadRecorded(),x=build(c);await mkdir(OUT,{recursive:true});assert.equal((await readdir(OUT)).length,0,'offline-report-already-exists');
 const artifacts={'summary.json':x.summary,'review-completed-ai.json':{completed:true,manifestSha256:EXPECTED,provenance:x.summary.provenance,baselineJudgmentsChanged:false,cells:x.candidate},'paired-cells.json':x.paired,'resources.json':x.summary.resources,
  'integrity.json':{manifestSha256:EXPECTED,originalFiles:c.originalFiles,sourceFilesVerified:c.manifest.sources.length,initialWireBodiesVerified:6,receiptsRevalidated:6,rawAnalysesAndParserReproduced:6,originalsUnchanged:true,paidCalls:0,newReviewSourceSha256:sha(await readFile(fileURLToPath(import.meta.url)))}};
 const report=markdown(x);const put=async(n,b)=>{const f=await open(join(OUT,n),'wx');try{await f.writeFile(b);}finally{await f.close();}};
 for(const [n,a]of Object.entries(artifacts))await put(n,Buffer.from(JSON.stringify(a,null,2)+'\n'));await put('report.md',Buffer.from(report));
 assert.deepEqual(await inventory(RUN),c.originalFiles,'original-result-files-changed-during-review');
 return {report:join(OUT,'report.md'),base:x.summary.fullPlan.base,jarvis:x.summary.fullPlan.jarvis,decision:x.summary.decision,paidCalls:0};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(await writeReport(),null,2));
