// Derived offline register: annotate existing judgments, never relabel or rescore them.
import {RUBRICS} from '../../../functions/conversation.postanalysis.contract.mjs';
import assert from 'node:assert/strict';
export const CENTERS=['clarity','continuity','listening','expression'];
const mixed=new Set(['FCD-06-ro/continuity','FCD-09-en/clarity','FCD-16-ro/expression']);
const wrongAxis=new Set(['FCD-10-en/clarity','FCD-12-ro/clarity','FCD-12-en/clarity','FCD-15-ro/clarity']);
const epistemic=new Set(['FCD-03-ro/clarity','FCD-13-ro/clarity','FCD-13-en/clarity']);
export function explanationKind(key,cell){
 if(mixed.has(key))return'mixtă/neconcludentă; nu contradicție logică demonstrată';
 if(wrongAxis.has(key))return'criteriu greșit, nu simplă formulare generică';
 if(epistemic.has(key))return'afirmație despre înțelegere nesusținută de text';
 if(key==='FCD-07-ro/clarity')return'inferență afectivă nesusținută; nu dovadă că emoția reală ar fi falsă';
 if(key==='FCD-13-ro/continuity')return'factual greșită privind subiectul intervenției A';
 if(key==='FCD-08-en/listening')return'compatibilă, dar parțial generică: nu identifică activitatea/titlul ales';
 if(cell.concreteCorrectExplanation)return'compatibilă cu textul și criteriul, chiar dacă are o introducere generică';
 return'concluzie/explicație nejustificată după referința fixată; nu doar stil generic';
}
export function buildDiagnostic(corpus,baseline,current,receipts){
 const rows=[];
 for(const row of current.rows){
  const source=corpus.find(e=>e.id===row.targetId),old=baseline.rows.find(e=>e.targetId===row.targetId),receipt=receipts.find(r=>r.target===row.targetId);
  assert(source&&old&&receipt,'missing-historical-row');
  assert.deepEqual(source.messages.map(m=>m.id),source.target.eligible_ids);
  assert.deepEqual(source.target.B,[source.messages.at(-1).id]);
  assert.equal(source.messages.at(-1).author,source.target.author);
  assert.equal(row.analysis,receipt.analysis,'saved-review-analysis-changed');
  for(const center of CENTERS){
   const b=old.cells[center],v=row.cells[center],key=row.targetId+'/'+center;
   const start=row.analysis.indexOf(v.claimAsWritten),end=start+v.claimAsWritten.length;
   assert(start>=0,'saved-claim-not-in-raw-analysis');
   const ownQuotes=receipt.citationAudit.occurrences.filter(q=>q.analysisStartUTF16>=start&&q.analysisStartUTF16<end);
   const issues=[];
   if(!v.agreesWithFixedReference)issues.push(v.interpretedLabelForComparison===null?'verdict neconcludent':'verdict neconform cu referința');
   if(!v.concreteCorrectExplanation)issues.push('explicație');
   if(v.interpretedLabelForComparison&&v.interpretedLabelForComparison!=='abstain'&&!v.literalEvidenceConditionMet)issues.push('dovadă citată din B absentă/neexactă');
   if(ownQuotes.some(q=>!q.exact))issues.push('citat neexact în explicația centrului');
   if(v.referenceBoundaryForDiscussion)issues.push('referință de graniță');
   const regressions={conclusion:b.agreesWithFixedReference&&!v.agreesWithFixedReference,explanation:b.semanticallySupportedConclusionAndExplanation&&!v.semanticallySupportedConclusionAndExplanation,
    withCitation:b.fullySupportedIncludingCitations&&!v.fullySupportedIncludingCitations};
   const persistent=!b.fullySupportedIncludingCitations&&!v.fullySupportedIncludingCitations;
   rows.push({targetId:row.targetId,center,language:row.inputLanguage,authorB:source.target.author,
    B:source.messages.filter(m=>source.target.B.includes(m.id)),A:source.messages.filter(m=>source.target.A.includes(m.id)),
    history:source.messages.filter(m=>!source.target.A.includes(m.id)&&!source.target.B.includes(m.id)),
    rubric:RUBRICS.find(r=>r.startsWith(center+':')||r.startsWith(center+' (')),
    reference:v.reference,referenceUnchanged:true,baselineClaim:b.claimAsWritten,candidateClaim:v.claimAsWritten,
    baselineJudgment:b,candidateJudgment:v,issues,regressions,persistentError:persistent,
    needsIndividualProblemEntry:persistent||Object.values(regressions).some(Boolean)||ownQuotes.some(q=>!q.exact),
    explanationKind:explanationKind(key,v),ownQuoteAudit:ownQuotes,
    context:{eligiblePrefixVerified:true,futureExposure:false,note:row.targetId.startsWith('FCD-09')?'Referent indisponibil în sursă, nu omis la extragere.':row.targetId.startsWith('FCD-08')?'Istoricul este disponibil; faptul că nu numește filmul limitează dovada utilizării lui, fără reetichetare.':'Nu este demonstrată o pierdere a contextului prin extragere.'},
    certainty:v.referenceBoundaryForDiscussion?'contestabilă: referință operațională, nu gold uman':mixed.has(key)?'contestabilă/neconcludentă: interpretarea prozei emise':
     issues.length?'problemă susținută textual pe rubrica operațională; adevărul stărilor interne nu este cunoscut':'fără eroare demonstrată în relectura existentă',
    provenLogicalContradiction:false,provenance:'Derived annotation of frozen same-author AI reviews; not new independent validation or historical rescoring'});
  }
 }
 return{version:'evidence-first-error-register-1',comparedCells:128,rows,
  definition:'All 128 cells retained, not corrections only. Individual problem entries cover every current regression or persistent compound failure; generic-compatible wording, factual errors, unsupported inferences and mixed wording are distinct. No reference edits.',
  uncertainty:'Certainty means support for the diagnostic in the supplied text under the current operational rubric, not validated truth about a person. Mixed wording is not automatically a proven contradiction.'};
}
