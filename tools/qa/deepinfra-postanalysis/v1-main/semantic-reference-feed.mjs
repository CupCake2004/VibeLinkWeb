// Isolated emulator source. These are frozen, previously inspected AI references,
// not generated replies and not independent, product-approved judgments.
import {prepareDirect} from '../../../../functions/postanalysis-direct/plan.mjs';
import {inspectSemanticRoom,OBSERVATION_VERSION} from '../../../../frontend/analysis/indicators/semantic-observations.mjs';

export function referenceSemanticRoom({roomId,owner,participant,fixture,references}){
  const plan=prepareDirect(fixture);
  const targets=new Map(plan.targets.filter(t=>t.author===participant).map(t=>[t.id,t]));
  const observations=references.filter(r=>r.conversationId===fixture.id&&r.author===participant).map(r=>{
    const t=targets.get(r.targetId);
    if(!t||t.key!==r.targetKey||r.eligibleIds.join('\0')!==t.eligibleIds.join('\0'))throw Error('qa-reference-prefix-mismatch');
    const evidence=new Map();
    if(!r.referenceBoundary&&r.label!=='abstain')for(const {id,author} of r.evidence){
      if(evidence.has(id)&&evidence.get(id).author!==author)throw Error('qa-reference-conflicting-author');
      evidence.set(id,{messageId:id,author,role:t.B.includes(id)?'b':t.A.includes(id)?'a':'history'});
    }
    // Do not backfill missing source roles, infer A₀ from abstentions or use
    // disputed labels as votes. These derived QA rows never alter the archive.
    return {center:r.center,owner,contributionId:r.targetId,verdict:r.referenceBoundary?'inconclusive':r.label,
      abstainReason:null,sources:[...evidence.values()],justification:r.referenceBoundary?r.boundaryReason:r.rationale};
  });
  const batch={version:OBSERVATION_VERSION,conversationId:roomId,owner,revision:plan.source.revision,
    snapshotDigest:plan.source.snapshotDigest,observations};
  // Only this fixture adapter supplies the known QA review, never the model or client.
  return inspectSemanticRoom({roomId,owner,participant,plan},batch,{confirmMeaning:()=>true});
}
