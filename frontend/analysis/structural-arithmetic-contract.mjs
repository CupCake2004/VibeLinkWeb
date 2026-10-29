// A factual reception is not a quality interpretation or an Analytics formula.
import {STRUCTURAL_OBSERVATION_VERSION,STRUCTURAL_ACTIVE_GAP_MS} from './structural-observations.mjs';
export const STRUCTURAL_ARITHMETIC_REPORT='structural-arithmetic-reception-1';
export const STRUCTURAL_ARITHMETIC_CASES=Object.freeze(['empty','missing','one-sided','bursts','simultaneous',
 'active-gap-boundary','even-quantiles','odd-quantiles','duplicate-room','conflicting-room','opposite-roles','version-isolation','privacy']);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const equalKeys=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
export function structuralArithmeticReportStatus(report,binding){
 const invalid=()=>({status:'unavailable',reason:'arithmetic-report-incompatible'});
 if(binding?.kind!=='structural'||report?.schemaVersion!==1||report.kind!==STRUCTURAL_ARITHMETIC_REPORT||
  report.center!==binding.center||report.configurationDigest!==binding.configurationDigest||report.policyDigest!==binding.policy.digest||
  report.algorithmVersion!==STRUCTURAL_OBSERVATION_VERSION||report.activeGapMs!==STRUCTURAL_ACTIVE_GAP_MS||
  report.timingBasis!=='message-send-times-not-reading-or-availability'||
  report.interpretationAccepted!==false||report.analyticsAccepted!==false||report.productScoresEnabled!==false||
  report.reference?.version!=='structural-arithmetic-reference-1'||report.reference.independentImplementation!==true||!hash(report.reference.sourceSha256)||
  !equalKeys(report.sourceDigests,['calculator','producer','statistics'])||!Object.values(report.sourceDigests).every(hash))return invalid();
 const cases=report.arithmetic?.cases;
 if(!Array.isArray(cases)||new Set(cases.map(c=>c.id)).size!==cases.length||
  cases.some(c=>!equalKeys(c,['id','passed'])||!STRUCTURAL_ARITHMETIC_CASES.includes(c.id)||typeof c.passed!=='boolean')||
  STRUCTURAL_ARITHMETIC_CASES.some(id=>!cases.some(c=>c.id===id))||!hash(report.arithmetic.evidenceSha256))return invalid();
 if(cases.some(c=>!c.passed))return{status:'not-accepted',reason:'arithmetic-check-failed'};
 const live=report.liveFlow;
 if(live===null)return{status:'verified-arithmetic',reason:'arithmetic-live-flow-pending'};
 if(!equalKeys(live,['kind','evidenceSha256','checks'])||live.kind!=='real-app-structural-qa-1'||!hash(live.evidenceSha256)||
  !equalKeys(live.checks,['realApplication','realSendTimestamps','unmodifiedTimestamps','bothRolesObserved','burstObserved',
   'independentComparison','encryptedFinalization','transcriptUnavailable','analyticsReciprocity','analyticsRhythm'])||
  Object.values(live.checks).some(v=>typeof v!=='boolean'))return invalid();
 if(Object.values(live.checks).some(v=>!v))return{status:'verified-arithmetic',reason:'arithmetic-live-flow-incomplete'};
 return{status:'accepted',reason:null,scope:'factual-arithmetic-and-observed-qa-flow-only'};
}
