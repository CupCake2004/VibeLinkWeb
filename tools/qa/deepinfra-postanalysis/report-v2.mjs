import {CENTERS,VERSION} from './contract-v2.mjs';
import {reportSemanticAcceptance} from '../report-semantic-acceptance.mjs';
const fraction=(a,b)=>b?a/b:null;
export function referenceMetrics(rows,center){
 const labels=center==='expression'?['support','abstain']:['support','counter','abstain'];
 const matrix=Object.fromEntries(labels.map(g=>[g,Object.fromEntries([...labels,'invalid_or_unavailable'].map(p=>[p,0]))]));
 const raw=structuredClone(matrix);let valid=0,readable=0,correct=0,wrong=0,abstain=0,justified=0,missed=0,rawMatches=0;
 for(const row of rows){
  const p=row.prediction,g=row.reference.label,label=p?.value?.label;
  const usable=row.complete&&p?.valid;
  matrix[g][usable?label:'invalid_or_unavailable']++;
  raw[g][labels.includes(label)?label:'invalid_or_unavailable']++;
  if(labels.includes(label)){readable++;if(label===g)rawMatches++;}
  if(!usable)continue;valid++;
  if(label==='abstain'){abstain++;if(g==='abstain')justified++;else missed++;}
  else if(label===g)correct++;else wrong++;
 }
 const byClass=Object.fromEntries(labels.map(label=>{
  const tp=matrix[label][label],fp=labels.filter(g=>g!==label).reduce((s,g)=>s+matrix[g][label],0);
  const fn=Object.values(matrix[label]).reduce((s,n)=>s+n,0)-tp;
  const precision=fraction(tp,tp+fp),recall=fraction(tp,tp+fn);
  return[label,{cases:tp+fn,precision,recall,f1:2*tp+fp+fn?2*tp/(2*tp+fp+fn):0}];
 }));
 return{plannedReferenceCells:rows.length,validReferenceCenters:valid,invalidOrUnavailable:rows.length-valid,
  readableLabels:readable,rawLabelMatches:rawMatches,rawLabelAccuracyOnReadable:fraction(rawMatches,readable),
  correctDecisions:correct,wrongDecisions:wrong,abstentions:abstain,justifiedAbstentions:justified,
  evaluableMissedByAbstention:missed,contractValidCorrectLabels:correct+justified,
  contractValidLabelAccuracyAllPlanned:fraction(correct+justified,rows.length),
  decisionCoverageAllPlanned:fraction(correct+wrong,rows.length),byClass,
  macroF1:labels.every(l=>byClass[l].cases)?labels.reduce((s,l)=>s+byClass[l].f1,0)/labels.length:null,
  confusion:matrix,rawLabelConfusionDiagnostic:raw,
  note:'invalid_or_unavailable is an outcome bucket, not a semantic class. Raw matches never make an invalid result usable. Invalid outcomes are retained as false negatives in the full-denominator class metrics.'};
}
function timings(values){
 const a=values.filter(Number.isFinite).sort((x,y)=>x-y),at=q=>a.length?a[Math.ceil(q*a.length)-1]:null;
 return{n:a.length,p50:at(.5),p95:at(.95),min:a[0]??null,max:a.at(-1)??null};
}
export function makeReport({fixtures,references,attempts,results,budget,stopReason=null}){
 const resultById=new Map(results.map(r=>[r.id,r])),referenceById=new Map(references.map(r=>[r.id,r]));
 const rows=fixtures.map(f=>{
  const result=resultById.get(f.id),reference=referenceById.get(f.id);
  return{fixture:f,result,reference,complete:result?.provider?.status==='complete',
   prediction:result?.validation?.centers?.[reference.dimension]??null};
 });
 const cells=rows.flatMap(row=>CENTERS.map(center=>({row,center,p:row.result?.validation?.centers?.[center]})));
 const byCenter=Object.fromEntries(CENTERS.map(center=>[center,Object.fromEntries(['ro','en'].map(language=>{
  const own=cells.filter(x=>x.center===center&&x.row.fixture.payload.language===language);
  const scored=rows.filter(r=>r.reference.dimension===center&&r.reference.language===language);
  const valid=own.filter(x=>x.row.complete&&x.p?.valid),quotes=own.flatMap(x=>{
   const evidence=x.p?.value?.evidence;
   return Array.isArray(evidence)?evidence.map(q=>({q,payload:x.row.fixture.payload})):[];
  });
  return[language,{plannedJudgments:own.length,presentJudgments:own.filter(x=>x.p?.present).length,
   completePresentJudgments:own.filter(x=>x.row.complete&&x.p?.present).length,
   contractValidCenters:valid.length,invalidOrUnavailable:own.length-valid.length,
   fullWindowValid:own.filter(x=>x.row.complete&&x.row.result?.validation?.valid).length,
   decisions:valid.filter(x=>x.p.value.label!=='abstain').length,
   abstentions:valid.filter(x=>x.p.value.label==='abstain').length,
   errors:own.flatMap(x=>x.p?.errors??[]),
   quotes:{supplied:quotes.length,exactVisible:quotes.filter(({q,payload})=>typeof q?.quote==='string'&&q.quote.trim()&&payload.messages.some(m=>m.id===q.id&&m.text.includes(q.quote))).length,
    semanticAdequacy:null,note:'Exact substrings/IDs are mechanical checks, not semantic proof.'},
   fixedReference:referenceMetrics(scored,center),
   cohorts:Object.fromEntries(['main','challenge'].map(cohort=>[cohort,referenceMetrics(scored.filter(r=>r.reference.cohort===cohort),center)]))}];
 }))]));
 const validRows=rows.filter(r=>r.complete&&r.prediction?.valid).map(r=>({id:r.fixture.id,language:r.reference.language,
  dimension:r.reference.dimension,eligibleEvidenceIds:r.reference.eligibleEvidenceIds,
  gold:{label:r.reference.label,evidenceIds:r.reference.evidenceIds,annotation:{conversationGroupId:r.reference.conversationGroupId,adjudicated:false,annotatorIds:[],split:'development'}},
  prediction:{label:r.prediction.value.label,evidenceIds:[...new Set(r.prediction.value.evidence.map(q=>q.id))],modelVersion:VERSION}}));
 const received=results.filter(r=>r.provider),complete=received.filter(r=>r.provider.status==='complete');
 return{version:VERSION,qaOnly:true,productScoresEnabled:false,stopReason,
  windows:{planned:fixtures.length,attempted:attempts.length,received:received.length,complete:complete.length,
   contractValid:complete.filter(r=>r.validation?.valid).length,
   completeInvalid:complete.filter(r=>!r.validation?.valid).length,incomplete:received.length-complete.length,
   technicalFailureResults:results.length-received.length,attemptsWithoutResult:attempts.length-results.length,
   notAttempted:fixtures.length-attempts.length},
  judgments:{planned:fixtures.length*CENTERS.length,present:cells.filter(c=>c.p?.present).length,
   completePresent:cells.filter(c=>c.row.complete&&c.p?.present).length,
   contractValid:cells.filter(c=>c.row.complete&&c.p?.valid).length,
   fixedReferences:references.length,withoutFixedReference:fixtures.length*CENTERS.length-references.length},
  byCenter,budget,
  latencyMs:{completeResponse:timings(complete.map(r=>r.provider.timing.completeMs)),
   headers:timings(received.map(r=>r.provider.timing.headersMs)),firstContent:null,
   note:'Nonstreaming; headers are not first generated content. Short fragments only, not live throughput or full-session latency.'},
  currentKnownCostUSD:received.reduce((s,r)=>s+r.provider.costUSD,0),
  conditionalExistingReport:validRows.length?reportSemanticAcceptance(validRows,{expectedIds:validRows.map(r=>r.id)}):null,
  semanticEvidenceCorrectness:null,explanationCorrectness:null,
  reviewStatus:'pending-documented-review-not-independent-human-validation',
  referenceCases:rows.map(r=>({id:r.fixture.id,center:r.reference.dimension,language:r.reference.language,cohort:r.reference.cohort,
   referenceLabel:r.reference.label,referenceRationale:r.reference.rationale,complete:r.complete,
   contractValid:r.prediction?.valid??false,prediction:r.prediction?.value??null,errors:r.prediction?.errors??[],
   messages:r.fixture.payload.messages,resultFile:r.result?'result-'+r.fixture.id+'.json':null})),
  limitations:['34 short fictional development fragments, 21 correlated families; not natural prevalence.',
   'Only 34 fixed reference cells; no accuracy claim for the other 170 judgments.',
   'Per-center validity does not imply whole-window validity. Exact quotes do not establish semantic relevance.',
   'Invalid/incomplete/technical outcomes are not converted into correct abstentions.',
   'Existing product criteria unchanged; no independent product validation or application integration.'],
  structural:{calculatorUnchanged:true,timestampsAvailable:false,qualityInterpretationAccepted:false}};
}
