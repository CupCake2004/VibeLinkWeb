// QA/local lifecycle adapter. Transport, authorization and persistence are injected; no cloud SDK/key.
import {organizeDirect} from './results.mjs';
import {DIRECT_VAULT_VERSION} from '../../crypto/postanalysis-direct-vault.prepared.mjs';
export function createDirectLocalFlow({owner,isCurrent,prepare,execute,store,finishTranscript,onState=()=>{}}){
 let generation=0,active=null;const state=s=>onState(s);
 function detach(){generation++;state('detached');}
 return {detach,async cancel(){generation++;active?.controller.abort();if(active)await execute.cancel(active.roomId);state('cancelled');},async revoke(roomId,revision){generation++;active?.controller.abort();const outcomes=await Promise.allSettled([execute.revoke(roomId),store.revokePostanalysis(roomId,revision)]);state(outcomes.every(x=>x.status==='fulfilled')?'revoked':'revocation-partial');return outcomes.map(x=>x.status);},
  async run({source,roomId,consentRevision}){
   if(active||!isCurrent()||source.status!=='ended'||source.mode!=='fictional-replay')throw new Error('direct-flow-not-ready');
   const token=++generation,controller=new AbortController();active={controller,roomId};const current=()=>generation===token&&isCurrent();let snapshot=structuredClone(source);
   try{state('preparing');const plan=await prepare(snapshot);if(!current())throw new Error('direct-owner-changed');const saved=await store.getPostanalysis(roomId);if(saved){if(saved.directResult?.owner!==owner||saved.directResult?.revision!==source.revision||saved.directResult?.snapshotDigest!==plan.source.snapshotDigest)throw new Error('direct-saved-result-stale');state('saved');return saved.directResult;}
    state('closing-transcript');await finishTranscript(roomId);if(!current())throw new Error('direct-owner-changed');
    const reserved=await store.reserveAnalysis(roomId,consentRevision,plan.source.snapshotDigest);state(reserved?'processing':'recovering');
    const responses=reserved?await execute.run(plan,{signal:controller.signal}):await execute.receive(plan);if(!current())throw new Error('direct-owner-changed');const view=organizeDirect(plan,responses,owner);
    const record={version:DIRECT_VAULT_VERSION,status:'candidate-only',consentRevision,productScoresEnabled:false,directResult:view};
    await store.allowPostanalysis(roomId,consentRevision);await store.savePostanalysis(roomId,record,current);if(!current())throw new Error('direct-owner-changed');state(view.coverage.parsedSections===view.coverage.plannedSections?'saved':'saved-partial');return view;
   }catch(e){state(controller.signal.aborted?'cancelled':'unavailable');throw e;}finally{snapshot=null;active=null;}
  }
 };
}
