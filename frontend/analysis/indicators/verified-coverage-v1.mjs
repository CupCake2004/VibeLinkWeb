import {A0,SEMANTIC,calculateIndicators} from './calculator.mjs';
import {presentIndicator} from './presentation.mjs';

// The current QA coverage gate is not a product activation threshold.
export const V1_QA_MIN_COVERAGE=.60;
const UNVERIFIED=new Set(['technical-missing','technical-invalid','contradicted','insufficient-in-conversation',
 'proof-not-selected','not-evaluable-by-rules']);
const key=(center,id)=>JSON.stringify([center,id]);
const check=(ok,message)=>{if(!ok)throw TypeError(message);};

// Eligibility comes from a trusted transcript plan, not from returned rows.
// This projection accepts verifier results, never raw Qwen labels or prose.
export function calculateVerifiedCoverageV1({conversationId,owner,turns,eligibleByCenter,checks},
 {minCoverage=V1_QA_MIN_COVERAGE,indicatorConfig}={}){
 check(Number.isFinite(minCoverage)&&minCoverage>0&&minCoverage<=1,'invalid-verifier-coverage-threshold');
 const baseline={conversationId,owner,turns,contributions:[],observations:[]};
 const result=calculateIndicators(baseline,indicatorConfig),audit={};
 const eligible=new Map(SEMANTIC.map(center=>{
  const ids=eligibleByCenter?.[center];
  check(Array.isArray(ids)&&ids.every(x=>typeof x==='string'&&x.trim().length)&&new Set(ids).size===ids.length,'invalid-center-eligibility');
  return [center,new Set(ids)];
 }));
 check(Array.isArray(checks),'invalid-verifier-results');
 const indexed=new Map();
 for(const r of checks){
  const k=key(r?.center,r?.contributionId);
  check(r?.conversationId===conversationId&&r?.owner===owner&&eligible.get(r.center)?.has(r.contributionId)&&!indexed.has(k),'verifier-result-binding-mismatch');
  const confirmed=r.status==='confirmed';
  check(confirmed?['support','counter','abstain'].includes(r.verdict)&&!(r.center==='expression'&&r.verdict==='counter')&&
   (r.abstainReason==null||r.abstainReason===A0&&r.center==='expression'&&r.verdict==='abstain'):
   UNVERIFIED.has(r.status)&&r.verdict==null&&r.abstainReason==null,'invalid-verifier-result');
  indexed.set(k,r);
 }
 for(const [center,ids] of eligible){
  const contributions=[...ids],unverified=[],observations=[];
  let verified=0;
  for(const contributionId of contributions){
   const r=indexed.get(key(center,contributionId)),status=r?.status??'technical-missing';
   let outcome;
   if(status==='confirmed'){verified++;outcome=r.verdict;}
   else{
    outcome=status.startsWith('technical-')?status:'inconclusive';
    unverified.push({contributionId,status,reason:r?.reason??'no-result'});
   }
   observations.push({conversationId,owner,contributionId,center,outcome,abstainReason:r?.abstainReason??null});
  }
  const row=calculateIndicators({...baseline,turns:null,contributions,observations},indicatorConfig).centers[center];
  const coverage=ids.size?verified/ids.size:null,limited=coverage!==null&&coverage<minCoverage;
  audit[center]={eligible:ids.size,verified,coverage,minCoverage,
   observedAmongVerified:{observed:row.counts.support,verified,ratio:verified?row.counts.support/verified:null},
   conditionalFormulaDenominator:row.denominator,conditionalValues:row.values,counts:row.counts,unverified};
  // A legacy renderer also hides `incomplete`; QA-only values stay in audit,
  // so neither the card nor the Sinapsa node can show a conditional percentage here.
  result.centers[center]={...row,status:limited?'incomplete':row.status,available:verified,
   value:limited?null:row.value,values:limited?{raw:null,laplace:null,bayesian:null,wilson:null}:row.values,
   verifiedCoverage:{eligible:ids.size,verified,limited}};
 }
 return {result,audit};
}

export function presentVerifiedCoverageV1(row,lang='ro',formula='laplace'){
 const view=presentIndicator(row,lang,formula),coverage=row.verifiedCoverage;
 if(!coverage)return view;
 const {eligible,verified,limited}=coverage;
 if(limited)return {...view,description:lang==='en'?`Only ${verified} of ${eligible} eligible contributions could be verified. No indicator is shown.`:
  `Am putut verifica ${verified} din ${eligible} contribuții eligibile. Indicatorul nu se afișează.`};
 if(view.bar!==null&&verified<eligible) return {...view,note:lang==='en'?`Based only on the ${verified} of ${eligible} eligible contributions verified.`:
  `Calculat numai din cele ${verified} contribuții verificate din ${eligible} eligibile.`};
 return view;
}
