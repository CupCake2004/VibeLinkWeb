// Prepared offline evaluation. References/AI rereading are separate from parser/model-only calculator.
import assert from 'node:assert/strict';
import {adaptVotes,calculateModelSubset,CENTERS,decodeTerminalReceipt} from './terminal-verdict-contract.mjs';
import {splitSixV2} from './full-eight-parser-v2.mjs';
import {NAMES} from './full-eight-presentation.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {kappaFromMatrix} from './participant-indicator-uncertainty-qa.mjs';

export function reviewTemplate(targets,refs){
 return{version:'terminal-verdict-semantic-review-1',provenance:'To be filled after execution: AI rereading, references visible; not independent human validation',rows:targets.flatMap(t=>CENTERS.map(center=>({id:t.key+':'+center,
  target:t.key,center,referenceDisputed:refs.find(r=>r.id===t.key+':'+center).referenceBoundary,
  terminalVsProse:null,proseContradictory:null,explanationSupported:null,evidenceRelevant:null,evidenceSufficient:null,languageCorrect:null,
  verifiedRelevantBQuoteInProse:null,realLackForAbstain:null,unjustifiedObservation:null,supportBehaviorOmitted:null,counterBehaviorOmitted:null,
  sourceSpans:null,relevantMessageIds:null,note:null}))) };
}
export function evaluate(c,results,review=null){
 // The model-only adapter/calculator take bindings/receipts, never c.references or QA review.
 const votes=adaptVotes(c.bindings,results),modelIndicators=calculateModelSubset(votes);
 const refs=new Map(c.references.map(r=>[r.id,r])),base=new Map(c.baselineCells.map(r=>[r.id,r]));
 const referenceVotes=votes.map(v=>{const ref=refs.get(v.id);assert(ref);return{...v,terminalLabel:v.voteAvailable?ref.label:null,
  provenance:{referenceId:ref.id,sourceReferenceFile:ref.sourceReferenceFile,labelOrigin:'Fixed QA reference supplied only in this OFFLINE comparison; not model output.'}};});
 const referenceIndicators=calculateModelSubset(referenceVotes).map(g=>({...g,referencesUsed:true,labelSource:'offline-fixed-QA-reference'}));
 const rows=votes.map(v=>{
  const target=c.targets.find(t=>t.key===v.provenance.targetKey),receipt=results.find(r=>r.request===v.provenance.request),r=refs.get(v.id),b=base.get(v.id);
  const parsed=receipt?decodeTerminalReceipt(receipt):null,prose=parsed?.status==='valid'?parsed.prose.text:receipt?.usableAnalysis?receipt.analysis:null;
  const sections=splitSixV2(prose,target.prefix),section=sections.sections[v.center];
  const legacyLabel=b.interpretedLabel===null?'inconclusive':b.interpretedLabel;
  return{...v,reference:r.label,referenceDisputed:Boolean(r.referenceBoundary),referenceAlternative:r.alternative??null,
   referenceAgreement:v.voteAvailable?v.terminalLabel===r.label:null,historicalBase:{...b,comparisonLabel:legacyLabel},
   automaticProseSectionStatus:section.status,automaticProseFragments:section.fragments,prose,eligiblePrefix:target.prefix,
   proseQuoteAudit:auditLiteralCitations(prose,target.prefix),targetBIds:target.B,
   labelCorrection:v.voteAvailable&&!b.conclusionAgreement&&v.terminalLabel===r.label,labelRegression:v.voteAvailable&&b.conclusionAgreement&&v.terminalLabel!==r.label,
   representationDifference:'Candidate explicit token vs historical AI interpretation of prose; no claim of contemporaneous provider control.',semantic:null};
 });
 if(review){
  assert.equal(review.version,'terminal-verdict-semantic-review-1');assert(typeof review.provenance==='string'&&review.provenance.trim());assert.equal(review.rows.length,72);assert.equal(new Set(review.rows.map(x=>x.id)).size,72);
  for(const row of rows){const j=review.rows.find(j=>j.id===row.id);assert(j,'missing-review-cell');assert.equal(j.target,row.provenance.targetKey);assert.equal(j.center,row.center);assert.equal(j.referenceDisputed,row.referenceDisputed);
   if(row.prose===null){assert(j.note===null||typeof j.note==='string');continue;}
   assert(['agrees','disagrees','generic-insufficient','not-evaluable-no-terminal'].includes(j.terminalVsProse));
   for(const field of ['proseContradictory','explanationSupported','evidenceRelevant','evidenceSufficient','languageCorrect','verifiedRelevantBQuoteInProse','unjustifiedObservation','supportBehaviorOmitted','counterBehaviorOmitted'])assert.equal(typeof j[field],'boolean','semantic-review-not-complete');
   assert(typeof j.note==='string'&&j.note.trim());assert(Array.isArray(j.sourceSpans)&&j.sourceSpans.length>0);assert(Array.isArray(j.relevantMessageIds));
   assert(j.relevantMessageIds.every(id=>row.eligiblePrefix.some(m=>m.id===id)),'review-cites-future-or-foreign-message');
   if(j.verifiedRelevantBQuoteInProse)assert(row.proseQuoteAudit.occurrences.some(q=>q.exact&&q.sourceMessages.some(m=>row.targetBIds.includes(m.id))),'review-claims-nonexistent-exact-B-quote');
   for(const span of j.sourceSpans){assert(Number.isInteger(span.start)&&Number.isInteger(span.end)&&span.start>=0&&span.end>span.start&&span.end<=row.prose.length);assert.equal(row.prose.slice(span.start,span.end),span.text,'review-text-not-exact');}
   if(!row.voteAvailable)assert.equal(j.terminalVsProse,'not-evaluable-no-terminal');else assert.notEqual(j.terminalVsProse,'not-evaluable-no-terminal');
   if(row.terminalLabel==='abstain')assert.equal(typeof j.realLackForAbstain,'boolean');
   const verdictCorrect=row.referenceAgreement===true,reasonCorrect=row.terminalLabel==='abstain'?j.realLackForAbstain===true:row.terminalLabel==='support'||row.terminalLabel==='counter';
   const full=verdictCorrect&&j.terminalVsProse==='agrees'&&!j.proseContradictory&&j.explanationSupported&&j.evidenceRelevant&&j.evidenceSufficient&&j.languageCorrect&&!j.unjustifiedObservation&&reasonCorrect&&
    (row.terminalLabel==='abstain'||j.verifiedRelevantBQuoteInProse);
   row.semantic={...j,fullySupported:Boolean(full),reviewProvenance:review.provenance,notIndependentHumanValidation:true};
  }
 }
 const statistics=modelIndicators.map(m=>{
  const r=referenceIndicators.find(r=>r.conversationId===m.conversationId&&r.participant===m.participant&&r.center===m.center);assert(r);
  if(m.center==='expression')return{conversationId:m.conversationId,participant:m.participant,center:m.center,scope:m.scope,model:m,reference:r,ownCountDifference:m.identifiedOwnContributions===null?null:m.identifiedOwnContributions-r.identifiedOwnContributions};
  const diff=(a,b)=>a===null||b===null?null:a-b;
  return{conversationId:m.conversationId,participant:m.participant,center:m.center,scope:m.scope,model:m,reference:r,
   rawSignedDifferencePP:diff(m.raw.percentage,r.raw.percentage),smoothedSignedDifferencePP:diff(m.betaUniform.percentage,r.betaUniform.percentage)};
 });
 const tally=rs=>({planned:rs.length,providerCompleteCells:rs.filter(r=>r.providerComplete).length,jsonUsableCells:rs.filter(r=>r.jsonUsable).length,
  invalidBlockCells:rs.filter(r=>r.terminalBlockStatus==='invalid').length,technicalUnavailableCells:rs.filter(r=>r.terminalBlockStatus==='technical-unavailable').length,
  availableVotes:rs.filter(r=>r.voteAvailable).length,inconclusive:rs.filter(r=>r.voteAvailable&&r.terminalLabel==='inconclusive').length,
  abstain:rs.filter(r=>r.voteAvailable&&r.terminalLabel==='abstain').length,referenceAgreement:rs.filter(r=>r.referenceAgreement===true).length,
  unavailable:rs.filter(r=>!r.voteAvailable).length,historicalReferenceAgreement:rs.filter(r=>r.historicalBase.conclusionAgreement).length,
  labelCorrections:rs.filter(r=>r.labelCorrection).map(r=>r.id),labelRegressions:rs.filter(r=>r.labelRegression).map(r=>r.id),
  automaticProseSections:rs.filter(r=>r.automaticProseSectionStatus==='available').length,
  semanticReview:review?{reviewed:rs.filter(r=>r.semantic).length,internalAgreement:rs.filter(r=>r.semantic?.terminalVsProse==='agrees').length,
   internalDisagreement:rs.filter(r=>r.semantic?.terminalVsProse==='disagrees').length,genericInsufficient:rs.filter(r=>r.semantic?.terminalVsProse==='generic-insufficient').length,
   proseContradictions:rs.filter(r=>r.semantic?.proseContradictory).length,explanationSupported:rs.filter(r=>r.semantic?.explanationSupported).length,
   unjustifiedObservations:rs.filter(r=>r.semantic?.unjustifiedObservation).length,missedSupport:rs.filter(r=>r.semantic?.supportBehaviorOmitted).length,missedCounter:rs.filter(r=>r.semantic?.counterBehaviorOmitted).length,
   fullySupported:rs.filter(r=>r.semantic?.fullySupported).length,historicalFullySupported:rs.filter(r=>r.historicalBase.fullySupported).length}:null});
 const grouped=[];for(const language of ['ro','en'])for(const center of CENTERS)grouped.push({language,center,...tally(rows.filter(r=>r.language===language&&r.center===center))});
 const labelAgreement=[];for(const center of CENTERS)for(const language of [null,'ro','en']){
  const planned=rows.filter(r=>r.center===center&&(!language||r.language===language)),available=planned.filter(r=>r.voteAvailable),labels=center==='expression'?['support','abstain','inconclusive']:['support','counter','abstain','inconclusive'];
  const matrix=labels.map(()=>labels.map(()=>0));for(const r of available)matrix[labels.indexOf(r.reference)][labels.indexOf(r.terminalLabel)]++;
  labelAgreement.push({...kappaFromMatrix(labels,matrix),center,language,planned:planned.length,unavailable:planned.length-available.length,
   matrixAxes:{rows:'fixed-QA-reference-offline-only',columns:'explicit-terminal-model-verdict'},notProseConsistencyOrSemanticValidation:true});
 }
 const mechanics={plannedResponses:12,attempted:results.length,received:results.filter(r=>r.rawEnvelope!==null&&r.rawEnvelope!==undefined).length,
  complete:results.filter(r=>r.completeReply).length,jsonValid:results.filter(r=>r.jsonValidation.status==='valid').length,jsonUsable:results.filter(r=>r.usableAnalysis).length,
  validBlocks:results.filter(r=>decodeTerminalReceipt(r).status==='valid').length,plannedCells:72,availableVotes:votes.filter(v=>v.voteAvailable).length,
  technicalUnavailableResponses:results.filter(r=>!r.completeReply||!r.usableAnalysis).map(r=>r.request),invalidBlocks:results.filter(r=>r.usableAnalysis&&decodeTerminalReceipt(r).status==='invalid').map(r=>({request:r.request,errors:decodeTerminalReceipt(r).errors}))};
 const qualityComplete=Boolean(review)&&rows.some(r=>r.prose!==null)&&rows.filter(r=>r.prose!==null).every(r=>r.semantic!==null),mechanicsPass=mechanics.validBlocks===12&&mechanics.availableVotes===72;
 const decision=!qualityComplete?{advance:null,status:'semantic-review-pending',mechanicsPass}: {
  mechanicsPass,advance:mechanicsPass&&grouped.every(g=>g.referenceAgreement>=g.historicalReferenceAgreement&&g.semanticReview.fullySupported>=g.semanticReview.historicalFullySupported)&&
   !rows.some(r=>r.semantic?.terminalVsProse==='disagrees'||r.semantic?.terminalVsProse==='generic-insufficient'||r.semantic?.unjustifiedObservation&&!r.historicalBase.unjustifiedObservation||r.historicalBase.fullySupported&&!r.semantic?.fullySupported),
  status:'diagnostic-decision-requires-explicit-owner-review',noAutomaticPromotion:true};
 return{mechanics,overall:tally(rows),grouped,labelAgreement,undisputed:tally(rows.filter(r=>!r.referenceDisputed)),decision,rows,
  modelVotes:votes,modelOnlyIndicators:modelIndicators,offlineReferenceIndicators:referenceIndicators,statistics,
  resources:c.bindings.map(b=>{const r=results.find(r=>r.request===b.request),old=c.historicalReplies?.find(r=>r.key===b.key);return{target:b.key,request:b.request,
   candidateElapsedMs:r?.transport?.timing?.elapsedMs??null,candidateUsage:r?.usage??null,candidateProviderEstimatedCostUSD:r?.providerEstimatedCostUSD??null,
   historicalBaseElapsedMs:old?.transport?.timing?.elapsedMs??null,historicalBaseUsage:old?.usage??null,historicalBaseProviderEstimateUSD:old?.providerEstimatedCostUSD??null,
   note:'Historical base vs current candidate, not a contemporaneous latency benchmark; invoice unverified.'};}),
  cost:{knownProviderEstimateUSD:results.reduce((s,r)=>s+(r.providerEstimatedCostUSD??0),0),unknown:results.filter(r=>r.providerEstimatedCostUSD===null).map(r=>r.request),actualInvoiceUSD:null},
  scope:'Selected contribution subset, not complete conversation or general participant assessment.',paidCallsByReport:0};
}
export function reportMarkdown(x){
 const lines=['# Bloc terminal → calculator v2 — diagnostic QA','',
  'Numitor planificat: 12 răspunsuri și 72 de celule. Baza istorică nu a fost relansată. Clasele candidatului sunt explicite; cele istorice sunt interpretări AI ale prozei. Timpul furnizorului nu este controlat între perioade.','',
  '## Mecanică','',JSON.stringify(x.mechanics,null,2),'',
  'Parserul nu validează sensul prozei, relevanța dovezii sau corectitudinea clasei. Un bloc valid inconclusive este diferit de invalid/incomplet și de abstain.','',
  '## Acord cu referința și diferențe față de istoricul bazei','',
  '| Limbă | Centru | Planificate | Voturi disponibile | În acord ref | Baza istorică în acord | Inconclusive | Corectări / regresii de etichetă |',
  '|---|---|---:|---:|---:|---:|---:|---|',
  ...x.grouped.map(g=>`| ${g.language.toUpperCase()} | ${NAMES[g.center]} | ${g.planned} | ${g.availableVotes} | ${g.referenceAgreement} | ${g.historicalReferenceAgreement} | ${g.inconclusive} | ${g.labelCorrections.length}/${g.labelRegressions.length} |`),'',
  'Disputele rămân în principal; diagnosticul separat fără dispute este inclus în summary.json. Corectarea unei etichete nu este automat explicație sau dovadă corectă.','',
  '## Consecvență și calitate semantică','',
  x.overall.semanticReview?JSON.stringify(x.overall.semanticReview,null,2):'Relectura semantică este în așteptare. Nu atribuim automat acord proză/verdict, explicații corecte sau dovezi suficiente din formatul valid.','',
  '## Indicatori calculați automat — numai subsetul testat','',
  'Modelul este calculat fără referințe și fără relectură. Referința se calculează separat doar offline, pe aceleași celule cu voturi mecanic disponibile. Prior Beta(1,1), Wilson 95% și numărătorile folosesc implementarea v2 existentă, nemodificată.','',
  '| Conversație | Participant | Centru | Valide/plan subset | S/C/A/I model | Brut model | Beta model | Brut ref | Beta ref |',
  '|---|---|---|---|---|---:|---:|---:|---:|'];
 const f=v=>v===null?'null':Number.isInteger(v)?String(v):v.toFixed(6);
 for(const p of x.statistics){const m=p.model,r=p.reference,vs=m.counts;lines.push(`| ${p.conversationId} | ${p.participant} | ${NAMES[p.center]} | ${m.validVotes}/${m.plannedSubsetContributions} | ${vs.support}/${vs.counter}/${vs.abstain}/${vs.inconclusive} | ${p.center==='expression'?'număr '+f(m.identifiedOwnContributions):f(m.raw.percentage)} | ${p.center==='expression'?'nu se aplică':f(m.betaUniform.percentage)} | ${p.center==='expression'?'număr '+f(r.identifiedOwnContributions):f(r.raw.percentage)} | ${p.center==='expression'?'nu se aplică':f(r.betaUniform.percentage)} |`);}
 lines.push('','Intervalele Wilson, numitorii și proveniența fiecărui vot sunt păstrate în JSON. Nu sunt scoruri validate ale persoanei. Nu se publică bare sau concluzii pentru întreaga conversație dintr-un subset.','',
  '## Resurse observate','',JSON.stringify({cost:x.cost,requests:x.resources},null,2),'',
  '## Decizie','',JSON.stringify(x.decision,null,2),'','Fără retry, integrare, deploy sau următor experiment automat.','');return lines.join('\n');
}
