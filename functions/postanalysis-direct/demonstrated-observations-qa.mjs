// Transcript-only proof projection for fictional emulator rooms. No provider,
// model result, observation vote or excerpt is added to the persisted summary.
import {prepareDirect} from './plan.mjs';
import {verifyFactResponse,VERSION} from '../postanalysis-adaptive/attributed-facts-qa.mjs';
import {DEMONSTRATED_V1,readDemonstratedSummary} from '../../frontend/analysis/indicators/demonstrated-observations-v1.mjs';

const unclaimed={verdict:'inconclusive',abstainReason:'none',relation:'unestablished',facts:[]};
const independentQuery=JSON.stringify({version:VERSION,observations:{clarity:unclaimed,listening:unclaimed,expression:unclaimed,repair:unclaimed}});
export function summarizeDemonstratedFixture({fixture,roomId,owner,participant,snapshotDigest}){
 const plan=prepareDirect(fixture);
 if(plan.source.snapshotDigest!==snapshotDigest||!plan.source.participants.includes(participant))return null;
 const codes=new Set();
 for(const target of plan.targets){
  if(target.author!==participant)continue;
  const proved=new Set(verifyFactResponse(plan,target,independentQuery).flatMap(row=>{
   const p=row.proof;
   if(!p?.relation)return [];
   const targetFact=p.facts.find(f=>f.role==='target');
   if(targetFact?.author!==participant||!target.B.includes(targetFact.messageId))return [];
   return [p.relation];
  }));
  if(proved.has('states-own-choice'))codes.add(proved.has('uses-offered-choice')?'offered-choice':'own-choice');
  if(proved.has('resolves-asked-meaning'))codes.add('clarified-meaning');
  if(proved.has('clear-receipt'))codes.add('receipt-only');
 }
 return readDemonstratedSummary({version:DEMONSTRATED_V1,roomId,owner,codes:[...codes]},{roomId,owner});
}
