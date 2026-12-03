// Product lifecycle adapter wired to real browser storage, with an injected fictional transport.
import {createDirectLocalFlow} from '../flow.prepared.mjs';
import {PROFILE} from '../profile.mjs';
export async function fingerprint(source){
 const payload={profile:PROFILE.version,id:source.id,revision:source.revision,language:source.language,participants:source.participants,messages:source.messages};
 return sha(JSON.stringify(payload));
}
export async function sha(text){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(n=>n.toString(16).padStart(2,'0')).join('');}
export function assertPersonal(view,owner,fixture){
 if(view.owner!==owner||view.conversationId!==fixture||view.productScoresEnabled!==false||view.globalScore!==null||view.analyses.some(a=>a.author!==owner))throw Error('demo-personal-binding-denied');
 for(const c of Object.values(view.centers))if(c.records?.some(r=>r.author!==owner))throw Error('demo-personal-binding-denied');
 return view;
}
export function createDemoController({owner,store,transport,isCurrent,onState=()=>{}}){
 let flow=null,active=false;
 const guard=()=>{if(!isCurrent())throw Error('demo-account-changed');};
 async function getSession(){guard();const s=await store.getSession();guard();if(s&&s.owner!==owner)throw Error('demo-session-binding');return s;}
 function makeFlow(session){return createDirectLocalFlow({owner,isCurrent,store,onState,
  prepare:async source=>{
   const plan=await transport.prepare(session);
   if(plan.source.snapshotDigest!==await fingerprint(source)||plan.source.id!==session.fixtureId)throw Error('demo-snapshot-mismatch');
   for(const q of plan.requests)if(q.requestSha256!==await sha(JSON.stringify(q.body)))throw Error('demo-request-hash-mismatch');
   return plan;
  },
  execute:{run:(plan)=>transport.replay(session,plan,'run'),receive:(plan)=>transport.replay(session,plan,'receive'),
   cancel:()=>transport.stop(session,'cancel'),revoke:()=>transport.stop(session,'revoke')},
  finishTranscript:room=>store.finishTranscript(room)});}
 return {
  async restore(){const session=await getSession();const record=session&&session.status!=='deleted'?await store.getPostanalysis(session.roomId):null;guard();return{session,view:record?assertPersonal(record.directResult,owner,session.fixtureId):null};},
  async start(fixtureId,scenario='normal'){
   if(active)throw Error('demo-busy');guard();const source=await transport.fixture(fixtureId);guard();
   return store.start(source,scenario);
  },
  async end(){
   if(active)throw Error('demo-busy');active=true;
   try{const session=await getSession();if(!session||session.status==='deleted')throw Error('demo-no-active-session');
    let source=await store.getTranscript(session.roomId);
    // A closed-page recovery uses only fixed public QA fiction; it never starts a second job.
    if(!source)source=await transport.fixture(session.fixtureId);
    guard();await store.saveSession({...session,status:'ended'});flow=makeFlow(session);
    const view=assertPersonal(await flow.run({source,roomId:session.roomId,consentRevision:session.revision}),owner,session.fixtureId);
    guard();await store.saveSession({...session,status:'saved'});return view;
   }finally{active=false;}
  },
  async erase(){
   const session=await getSession();if(!session)return [];
   // Attempt both paths even when server revocation fails. Clearing current DOM is the caller's first step.
   flow?.detach();const outcomes=await Promise.allSettled([transport.stop(session,'revoke'),store.deleteLocal(session)]);
   onState(outcomes.every(r=>r.status==='fulfilled')?'revoked':'revocation-partial');return outcomes.map(r=>r.status);
  },
  async transcript(){const s=await getSession();return s?.status==='active'?store.getTranscript(s.roomId):null;},
  async inspect(){const s=await getSession();return store.inspect(s);},
  detach(){flow?.detach();},async cancel(){await flow?.cancel();}
 };
}
