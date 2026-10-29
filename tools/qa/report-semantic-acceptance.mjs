// Presentation of the EXISTING typed acceptance evaluator, not a second gate.
// Input is the text-free output of buildContextualHoldout after human lock.
import {evaluateTypedContextualOutput} from './evaluate-contextual-output.mjs';
const centers=['expression','continuity','clarity','repair','reflection','listening'];
export function reportSemanticAcceptance(rows,{expectedIds,technicalFailures=[]}={}){
 if(!Array.isArray(expectedIds)||new Set(expectedIds).size!==expectedIds.length||
  !Array.isArray(technicalFailures)||technicalFailures.length||rows.length!==expectedIds.length||
  rows.some(r=>!expectedIds.includes(r.id)))throw TypeError('incomplete-acceptance-run-no-silent-technical-abstentions');
 const gate=evaluateTypedContextualOutput(rows);
 const byCenter=Object.fromEntries(centers.map(center=>[center,Object.fromEntries(['ro','en'].map(language=>{
  const cases=rows.filter(r=>r.dimension===center&&r.language===language),n=cases.length;
  const decision=cases.filter(r=>r.prediction.label!=='abstain'),correct=decision.filter(r=>r.prediction.label===r.gold.label).length;
  const ambiguous=cases.filter(r=>r.gold.label==='abstain'),abstentions=cases.filter(r=>r.prediction.label==='abstain');
  const labels=center==='expression'?['support','abstain']:['support','counter','abstain'];
  const confusion=Object.fromEntries(labels.map(g=>[g,Object.fromEntries(labels.map(p=>[p,cases.filter(r=>r.gold.label===g&&r.prediction.label===p).length]))]));
  return [language,{cases:n,distinctConversationGroups:new Set(cases.map(r=>r.gold.annotation?.conversationGroupId)).size,
   correctDecisions:correct,wrongDecisions:decision.length-correct,abstentions:abstentions.length,
   justifiedAbstentions:abstentions.filter(r=>r.gold.label==='abstain').length,
   evaluableMissedByAbstention:abstentions.filter(r=>r.gold.label!=='abstain').length,
   humanAbstentions:ambiguous.length,technicalFailures:0,decisionCoverage:n?decision.length/n:null,
   conditionalDecisionAccuracy:decision.length?correct/decision.length:null,confusion,
   existingGate:gate.byLanguage[language].centers[center]}];
 }))]));
 return {gate,byCenter,productScoresEnabled:false,
  interpretation:'Correct/wrong decisions exclude abstentions. Abstentions on human-evaluable cases are reported separately, not hidden. Label quality and decision coverage are distinct. Family/translation variants are correlated.'};
}
