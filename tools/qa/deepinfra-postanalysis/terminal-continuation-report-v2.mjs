// Combined 12-target report. Model-only path is independent of references and QA review.
import assert from 'node:assert/strict';
import {sha} from './prepare-paired-details.mjs';
import {CENTERS,calculateModelSubset} from './terminal-verdict-contract.mjs';
import {adaptVotesV2,decodeTerminalReceiptV2} from './terminal-verdict-parser-v2.mjs';
import {splitSixV2} from './full-eight-parser-v2.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';

export const FIELDS=['labelFromProse','terminalVsProse','proseContradictory','explanationSupported','evidenceRelevant','evidenceSufficient','languageCorrect','verifiedRelevantBQuoteInProse','realLackForAbstain','unjustifiedObservation','supportBehaviorOmitted','counterBehaviorOmitted','sourceSpans','relevantMessageIds','note','sourceAnalysisSha256','sourceProseSha256','reviewOrigin'];
export function reviewTemplate(targets,references,reusedReview,reusedReceipt,reusedReviewSource){
 const parsed=decodeTerminalReceiptV2(reusedReceipt);assert.equal(parsed.status,'valid');
 return{version:'terminal-continuation-semantic-review-1',provenance:'AI rereading with fixed references visible; not independent human validation. Six t6 entries are reused unchanged in substance; the other 66 must be judged only after receiving replies.',
  rows:targets.flatMap(t=>CENTERS.map(center=>{const id=t.key+':'+center,ref=references.find(r=>r.id===id),j=reusedReview.rows.find(r=>r.id===id),row={id,target:t.key,center,referenceDisputed:Boolean(ref.referenceBoundary),...Object.fromEntries(FIELDS.map(k=>[k,null]))};
   if(j){for(const k of FIELDS.filter(k=>Object.hasOwn(j,k)))row[k]=structuredClone(j[k]);row.labelFromProse=j.manualLabel;row.terminalVsProse=j.manualTerminalVsProse;
    row.sourceAnalysisSha256=sha(reusedReceipt.analysis);row.sourceProseSha256=sha(parsed.prose.text);row.reviewOrigin={kind:'reused-existing-AI-review',...reusedReviewSource,semanticReadjudication:false,
     note:'Only the earlier manual code/prose comparison is now bound to mechanically accepted v2 tokens. Original not-evaluable-no-terminal metadata is unchanged in its source file.'};}
   return row;}))};
}
export function modelOnly(bindings,receipts){const votes=adaptVotesV2(bindings,receipts);return{votes,indicators:calculateModelSubset(votes),referencesRead:false,reviewRead:false,semanticFiltering:false};}
export function evaluate(c,newReceipts,review=null){
 assert(newReceipts.every(r=>r.request!=='01'),'reused-target-dispatched-or-counted-twice');
 const receipts=[c.reusedReceipt,...newReceipts],model=modelOnly(c.bindings,receipts); // No references/review inputs.
 const rows=model.votes.map(v=>{const r=receipts.find(r=>r.request===v.provenance.request),target=c.targets.find(t=>t.key===v.provenance.targetKey),ref=c.references.find(r=>r.id===v.id),base=c.baselineCells.find(r=>r.id===v.id);
  assert(target&&ref&&base);const p=r?decodeTerminalReceiptV2(r):null,prose=p?.status==='valid'?p.prose.text:r?.usableAnalysis?r.analysis:null,sections=splitSixV2(prose,target.prefix);
  return{...v,sourceKind:v.provenance.request==='01'?'existing-complete-8192-reused':'new-request',reference:ref.label,referenceDisputed:Boolean(ref.referenceBoundary),referenceAlternative:ref.alternative??null,
   referenceAgreement:v.voteAvailable?v.terminalLabel===ref.label:null,historicalBase:base,prose,sourceAnalysisSha256:r?.usableAnalysis?sha(r.analysis):null,sourceProseSha256:prose!==null?sha(prose):null,
   eligiblePrefix:target.prefix,targetBIds:target.B,proseQuoteAudit:auditLiteralCitations(prose,target.prefix),automaticProseSection:sections.sections[v.center],semantic:null};});
 if(review){assert.equal(review.version,'terminal-continuation-semantic-review-1');assert.equal(review.rows.length,72);assert.equal(new Set(review.rows.map(x=>x.id)).size,72);assert(typeof review.provenance==='string'&&review.provenance.trim());
  for(const row of rows){const j=review.rows.find(j=>j.id===row.id);assert(j);assert.equal(j.target,row.provenance.targetKey);assert.equal(j.center,row.center);assert.equal(j.referenceDisputed,row.referenceDisputed);
   if(row.sourceKind==='existing-complete-8192-reused'){const seed=c.seedReview.rows.find(x=>x.id===row.id);for(const f of FIELDS)assert.deepEqual(j[f],seed[f],'reused-review-substance-changed');}
   if(row.prose===null)continue;
   assert(['support','counter','abstain','inconclusive'].includes(j.labelFromProse));assert(!(row.center==='expression'&&j.labelFromProse==='counter'));
   assert(['agrees','disagrees','generic-insufficient','not-evaluable-no-terminal'].includes(j.terminalVsProse));assert.equal(j.terminalVsProse==='not-evaluable-no-terminal',!row.voteAvailable);
   if(j.terminalVsProse==='agrees')assert.equal(j.labelFromProse,row.terminalLabel,'review-label-and-agreement-disagree');
   if(j.terminalVsProse==='disagrees')assert.notEqual(j.labelFromProse,row.terminalLabel,'review-disagreement-has-identical-labels');
   for(const f of ['proseContradictory','explanationSupported','evidenceRelevant','evidenceSufficient','languageCorrect','verifiedRelevantBQuoteInProse','unjustifiedObservation','supportBehaviorOmitted','counterBehaviorOmitted'])assert.equal(typeof j[f],'boolean','incomplete-semantic-review');
   assert.equal(j.sourceAnalysisSha256,row.sourceAnalysisSha256);assert.equal(j.sourceProseSha256,row.sourceProseSha256);assert(typeof j.note==='string'&&j.note.trim());assert(j.reviewOrigin&&typeof j.reviewOrigin.kind==='string');
   assert(Array.isArray(j.sourceSpans)&&j.sourceSpans.length>0);for(const s of j.sourceSpans){assert(Number.isInteger(s.start)&&Number.isInteger(s.end)&&s.start>=0&&s.end>s.start&&s.end<=row.prose.length);assert.equal(row.prose.slice(s.start,s.end),s.text,'review-source-text-not-exact');}
   assert(Array.isArray(j.relevantMessageIds)&&j.relevantMessageIds.every(id=>row.eligiblePrefix.some(m=>m.id===id)),'review-cites-future-or-foreign-message');
   if(j.verifiedRelevantBQuoteInProse)assert(row.proseQuoteAudit.occurrences.some(q=>q.exact&&q.sourceMessages.some(m=>row.targetBIds.includes(m.id))),'review-claims-nonexistent-exact-B-quote');
   if(row.terminalLabel==='abstain')assert.equal(typeof j.realLackForAbstain,'boolean');
   const reason=row.terminalLabel==='abstain'?j.realLackForAbstain===true:['support','counter'].includes(row.terminalLabel);
   row.semantic={...j,fullySupported:row.referenceAgreement===true&&j.terminalVsProse==='agrees'&&!j.proseContradictory&&j.explanationSupported&&j.evidenceRelevant&&j.evidenceSufficient&&j.languageCorrect&&!j.unjustifiedObservation&&reason&&(row.terminalLabel==='abstain'||j.verifiedRelevantBQuoteInProse),
    provenance:review.provenance,notIndependentHumanValidation:true};
  }
 }
 for(const row of rows){const base=row.historicalBase,j=row.semantic;row.changes={
  labelCorrection:row.voteAvailable&&!base.conclusionAgreement&&row.referenceAgreement===true,labelRegression:row.voteAvailable&&base.conclusionAgreement&&row.referenceAgreement===false,
  explanationCorrection:j?j.explanationSupported&&!base.concreteCorrectExplanation:null,explanationRegression:j?!j.explanationSupported&&base.concreteCorrectExplanation:null,
  fullCorrection:j&&row.voteAvailable?j.fullySupported&&!base.fullySupported:null,fullRegression:j&&row.voteAvailable?!j.fullySupported&&base.fullySupported:null,
  technicalLossOfHistoricallySupported:!row.voteAvailable&&base.fullySupported};}
 const tally=rs=>{const measured=rs.filter(r=>r.voteAvailable),js=rs.filter(r=>r.semantic),n=f=>rs.filter(f).length;return{planned:rs.length,available:measured.length,unavailable:rs.length-measured.length,
  providerCompleteCells:n(r=>r.providerComplete),jsonUsableCells:n(r=>r.jsonUsable),invalidBlockCells:n(r=>r.terminalBlockStatus==='invalid'),referenceAgreement:measured.length?n(r=>r.referenceAgreement===true):null,
  referenceAgreementOfAvailable:measured.length?n(r=>r.referenceAgreement===true)/measured.length:null,historicalReferenceAgreement:n(r=>r.historicalBase.conclusionAgreement),historicalFullySupported:n(r=>r.historicalBase.fullySupported),
  counts:Object.fromEntries(['support','counter','abstain','inconclusive'].map(l=>[l,n(r=>r.voteAvailable&&r.terminalLabel===l)])),
  automaticProseSections:n(r=>r.automaticProseSection.status==='available'),semantic:review?{reviewed:js.length,interpretationsFromProse:Object.fromEntries(['support','counter','abstain','inconclusive'].map(l=>[l,n(r=>r.semantic?.labelFromProse===l)])),
   internalAgreement:n(r=>r.semantic?.terminalVsProse==='agrees'),internalDisagreement:n(r=>r.semantic?.terminalVsProse==='disagrees'),genericInsufficient:n(r=>r.semantic?.terminalVsProse==='generic-insufficient'),notEvaluableTerminal:n(r=>r.semantic?.terminalVsProse==='not-evaluable-no-terminal'),
   proseContradictions:n(r=>r.semantic?.proseContradictory),supportedExplanations:n(r=>r.semantic?.explanationSupported),sufficientRelevantEvidence:n(r=>r.semantic?.evidenceRelevant&&r.semantic?.evidenceSufficient),fullySupported:n(r=>r.semantic?.fullySupported),
   unjustified:n(r=>r.semantic?.unjustifiedObservation),missedSupport:n(r=>r.semantic?.supportBehaviorOmitted),missedCounter:n(r=>r.semantic?.counterBehaviorOmitted)}:null,
  changes:Object.fromEntries(['labelCorrection','labelRegression','explanationCorrection','explanationRegression','fullCorrection','fullRegression','technicalLossOfHistoricallySupported'].map(k=>[k,rs.filter(r=>r.changes[k]===true).map(r=>r.id)]))};};
 const grouped=['ro','en'].flatMap(language=>CENTERS.map(center=>({language,center,...tally(rows.filter(r=>r.language===language&&r.center===center))})));
 const refVotes=model.votes.map(v=>({...v,terminalLabel:v.voteAvailable?c.references.find(r=>r.id===v.id).label:null,provenance:{id:v.id,labelOrigin:'Fixed QA reference for OFFLINE same-availability comparison only.'}}));
 const refIndicators=calculateModelSubset(refVotes).map(x=>({...x,referencesUsed:true}));
 const statistics=model.indicators.map(m=>{const r=refIndicators.find(r=>r.conversationId===m.conversationId&&r.participant===m.participant&&r.center===m.center),diff=(a,b)=>a===null||b===null?null:a-b;
  return{conversationId:m.conversationId,participant:m.participant,language:m.language,center:m.center,scope:'selected-contribution-subset-only',model:m,reference:r,
   differences:m.center==='expression'?{ownCount:diff(m.identifiedOwnContributions,r.identifiedOwnContributions)}:{rawPP:diff(m.raw.percentage,r.raw.percentage),betaPP:diff(m.betaUniform.percentage,r.betaUniform.percentage)}};});
 const count=rs=>({received:rs.filter(r=>r.rawEnvelope!==null).length,complete:rs.filter(r=>r.completeReply).length,incomplete:rs.filter(r=>!r.completeReply).length,
  jsonValid:rs.filter(r=>r.jsonValidation.status==='valid').length,usable:rs.filter(r=>r.usableAnalysis).length,validBlocks:rs.filter(r=>decodeTerminalReceiptV2(r).status==='valid').length});
 const mechanics={plannedTargets:12,plannedNewRequests:11,reusedExistingResponses:1,attemptedNewRequests:newReceipts.length,unattemptedNewRequests:c.manifest.requests.filter(q=>!newReceipts.some(r=>r.request===q.id)).map(q=>({request:q.id,target:q.target})),
  new:count(newReceipts),combined:count(receipts),plannedCells:72,availableVotes:model.votes.filter(v=>v.voteAvailable).length,
  rejections:receipts.filter(r=>decodeTerminalReceiptV2(r).status!=='valid').map(r=>{const p=decodeTerminalReceiptV2(r);return{request:r.request,target:r.target,sourceKind:r.request==='01'?'reused':'new',status:p.status,errors:p.errors??null,reason:p.reason??null,transportError:r.transport.error,finishReason:r.finishReason};})};
 const completeReview=Boolean(review)&&rows.filter(r=>r.prose!==null).every(r=>r.semantic!==null),pathPass=mechanics.combined.complete===12&&mechanics.combined.usable===12&&mechanics.combined.validBlocks===12&&mechanics.availableVotes===72;
 const comparisonToInitialCriteria=completeReview?pathPass&&grouped.every(g=>(g.referenceAgreement??0)>=g.historicalReferenceAgreement&&g.semantic.fullySupported>=g.historicalFullySupported)&&
  !rows.some(r=>r.semantic?.terminalVsProse==='disagrees'||r.semantic?.terminalVsProse==='generic-insufficient'||r.semantic?.unjustifiedObservation&&!r.historicalBase.unjustifiedObservation||r.historicalBase.fullySupported&&!r.semantic?.fullySupported):null;
 return{mechanics,overall:tally(rows),grouped,undisputed:tally(rows.filter(r=>!r.referenceDisputed)),rows,modelVotes:model.votes,modelOnlyIndicators:model.indicators,offlineReferenceIndicators:refIndicators,statistics,
  conclusion:{automaticPathPass:pathPass,internalConsistency:completeReview?{agrees:rows.filter(r=>r.semantic?.terminalVsProse==='agrees').length,disagrees:rows.filter(r=>r.semantic?.terminalVsProse==='disagrees').length,insufficient:rows.filter(r=>r.semantic?.terminalVsProse==='generic-insufficient').length}:null,
   semanticReviewComplete:completeReview,semanticReviewScope:'All available prose only; unreceived/invalid outputs remain unavailable, not reviewed correct abstentions.',semanticReviewedCells:rows.filter(r=>r.semantic).length,
   comparisonToUnchangedInitialCriteria:comparisonToInitialCriteria,noAutomaticProductAcceptance:true,noNextRun:true},
  resources:{newRequests:newReceipts.map(r=>({request:r.request,target:r.target,elapsedMs:r.transport.timing?.elapsedMs??null,usage:r.usage,providerEstimateUSD:r.providerEstimatedCostUSD})),
   knownNewProviderEstimateUSD:newReceipts.reduce((s,r)=>s+(r.providerEstimatedCostUSD??0),0),unknownNewCosts:newReceipts.filter(r=>r.providerEstimatedCostUSD===null).map(r=>r.request),actualInvoiceUSD:null,
   reusedReceipt:{source:c.manifest.reusedResponse,elapsedMs:c.reusedReceipt.transport.timing.elapsedMs,usage:c.reusedReceipt.usage,providerEstimateUSD:c.reusedReceipt.providerEstimatedCostUSD,newCharge:false}},
  note:'Inspected development subset. Explicit candidate labels vs historical AI interpretations; provider variation over time uncontrolled. Mechanical acceptance, prose consistency and semantic quality are distinct.'};
}
export function reportMarkdown(x){const lines=['# Continuarea selecției terminale — raport QA reunit','',
 '12 ținte / 72 celule: un răspuns 8192 existent reutilizat și maximum 11 cereri noi. Baza istorică și încercarea incompletă nu sunt relansate sau numărate suplimentar.','',
 '## Traseul automat','',JSON.stringify(x.mechanics,null,2),'',
 '## Centre și limbi','',
 '| Limbă | Centru | Disponibile/plan | Acord ref | Baza în acord | Relectate | Explicații susținute | Integral susținute | False | Omise S/C |',
 '|---|---|---:|---:|---:|---:|---:|---:|---:|---|',
 ...x.grouped.map(g=>`| ${g.language} | ${g.center} | ${g.available}/${g.planned} | ${g.referenceAgreement??'nemăsurat'} | ${g.historicalReferenceAgreement} | ${g.semantic?.reviewed??'în așteptare'} | ${g.semantic?.supportedExplanations??'în așteptare'} | ${g.semantic?.fullySupported??'în așteptare'} | ${g.semantic?.unjustified??'în așteptare'} | ${g.semantic?g.semantic.missedSupport+'/'+g.semantic.missedCounter:'în așteptare'} |`),'',
 'Tabelul complet pe celule separă verdictul explicit, interpretarea prozei la relectură, coerența, referința, explicația și dovezile. Disputele rămân în principal; summary include separat diagnosticul fără dispute. Lipsurile tehnice nu sunt abstain sau inconclusive.','',
 '## Corectări și regresii pe aceleași celule','',JSON.stringify(x.overall.changes,null,2),'',
 'Pierderea tehnică este separată de regresia unei concluzii măsurate. Un cod corect nu înseamnă explicație sau dovadă suficientă. Rezultatele și punctajele istorice nu sunt rescrise.','',
 '## Indicatorii subsetului','',
 '| Conversație | Participant | Centru | Voturi/plan subset | S/C/A/I | Brut | Beta(1,1) | Wilson 95% | Brut/Beta referință |',
 '|---|---|---|---|---|---:|---:|---|---|'];
 const f=v=>v===null?'indisponibil':v.toFixed(6);
 for(const p of x.statistics){const m=p.model,r=p.reference,n=m.counts,ex=m.center==='expression';lines.push(`| ${m.conversationId} | ${m.participant} | ${m.center} | ${m.validVotes}/${m.plannedSubsetContributions} | ${n.support}/${n.counter}/${n.abstain}/${n.inconclusive} | ${ex?'număr '+m.identifiedOwnContributions:f(m.raw.percentage)} | ${ex?'nu se aplică':f(m.betaUniform.percentage)} | ${ex?'nu se aplică':m.wilson95.intervalPercent?.map(f).join(' – ')??'indisponibil'} | ${ex?'număr '+r.identifiedOwnContributions:f(r.raw.percentage)+' / '+f(r.betaUniform.percentage)} |`);}
 lines.push('','Toate voturile mecanic acceptate intră în calcul, inclusiv cele semantic greșite. Referințele sunt folosite numai ulterior, offline, pe exact aceleași celule disponibile. Subsetul nu este conversația completă și nu măsoară capacitatea generală a participantului.','',
 '## Consecvență și calitate','',JSON.stringify(x.overall.semantic,null,2),'',JSON.stringify(x.conclusion,null,2),'',
 '## Resurse','',JSON.stringify(x.resources,null,2),'',
 'Costul răspunsului reutilizat nu este o taxă nouă. Intervalele istorice și cele noi nu constituie un benchmark temporal controlat sau debit live.','',x.note,'',
 'Fără retry, fallback, integrare, deploy sau scoruri activate. Niciun următor experiment automat.','');return lines.join('\n');}
