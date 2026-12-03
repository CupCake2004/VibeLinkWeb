import {createDirectAppClient} from '../main-app/client.mjs';
import {directPilotRequested,directQaOwner} from './gate.mjs';
export function pilotRoomSource({room,roomId,messages}){
 if(!room?.participants||room.participants.length!==2||room.encryptionMode!=='e2ee-v1'||!messages.length)throw Error('pilot-source-ineligible');
 const roles=Object.fromEntries(room.participants.map((uid,i)=>[uid,'P'+(i+1)]));
 const source={mode:'fictional-replay',status:'ended',id:roomId,revision:1,language:'unknown',participants:['P1','P2'],messages:messages.map((m,i)=>{
  if(!roles[m.senderUid])throw Error('pilot-source-author');
  return{id:m.id,author:roles[m.senderUid],parts:[{id:'part_'+i,text:m.body}],confirmed:true,kind:'text',position:i,revision:1,sentAtMs:m.sentAtMs};
 })};
 return{...room,revision:1,roles,sourceTemplate:source,messageBindings:source.messages.map(m=>({storageId:m.id,author:m.author,original:m}))};
}
export function createPilotDirectClient({uid,contentStore,invoke,isCurrent,onChange,checkpointRequired=false,clock=Date.now}){
 if(!directPilotRequested()||!directQaOwner(uid))throw Error('pilot-client-not-selected');
 let direct=null,pending=null,binding=null,stopped=false,attempted=false,captureGeneration=0,checkpointExpiresAtMs=null;
 const state=value=>{if(!stopped&&isCurrent())onChange(value);};
 const current=()=>!stopped&&isCurrent();
 const checkpoint=()=>contentStore.directApp.pilotCheckpoint;
 const makeDirect=role=>createDirectAppClient({uid,role,contentStore,invoke,isCurrent:current,onState:state,statusPollLimit:1,refreshProcessing:true});
 async function clearCompletedCheckpoint(){if(!checkpoint())return;const b=await contentStore.directApp.session();if(!current()||b?.roomId!==binding?.roomId)return;if(['processing','partial','complete','unavailable','cancelled'].includes(b.state))attempted=true;if(['complete','cancelled'].includes(b.state)){await checkpoint().clear(b.roomId);pending=null;checkpointExpiresAtMs=null;}}
 const checkBinding=b=>{if(b?.audience!==uid||!['P1','P2'].includes(b.role)||b.revision!==1||b.fixtureId!==b.roomId||typeof b.roomId!=='string'||!/^[A-Za-z0-9_-]{8,128}$/.test(b.roomId)||typeof b.snapshotDigest!=='string'||!/^[a-f0-9]{64}$/.test(b.snapshotDigest))throw Error('pilot-consent-binding-invalid');return b;};
 return{
  async restoreConsent(){
   if(!current())return null;if(pending)return binding;
   const generation=captureGeneration,b=await contentStore.directApp.session();
   if(!current()||generation!==captureGeneration||pending)return null;
   if(!b)return null;
   checkBinding(b);binding=Object.freeze({...b});
   if(b.state==='cancelled'){attempted=true;state({state:'cancelled'});return null;}
   if(checkpointRequired){
    if(!checkpoint())throw Error('pilot-checkpoint-storage-missing');
    const saved=await checkpoint().load(binding,current);
    if(!current()||generation!==captureGeneration||pending)return null;
    if(saved?.captured){
     if(b.state==='complete'){await checkpoint().clear(b.roomId);attempted=true;state({state:'complete',binding});return binding;}
     pending=saved.captured;checkpointExpiresAtMs=saved.expiresAtMs;attempted=saved.attempted||['processing','partial','complete','unavailable'].includes(b.state);direct=makeDirect(b.role);
     state({state:attempted?'processing':'awaiting-consent',reason:attempted?'pilot-checkpoint-already-started':'pilot-checkpoint-restored',binding,recovered:true,checkpointExpiresAtMs});return binding;
    }
    if(saved?.expired){attempted=true;state({state:'unavailable',reason:'pilot-checkpoint-expired',binding,recovered:true});return binding;}
    if(saved?.revoked){attempted=true;state({state:'cancelled',binding});return null;}
   }
   // Only account-bound metadata returns. The deleted transcript is NOT reconstructed,
   // consent is NOT sent, and a receiver without the RAM snapshot cannot start a job.
   state({state:'awaiting-consent',reason:'pilot-consent-binding-restored',binding,recovered:true});
   return binding;
  },
  async capture({room,roomId}){
   ++captureGeneration;direct?.detach();attempted=false;pending=null;binding=null;checkpointExpiresAtMs=null;
   const adapted=pilotRoomSource({room,roomId,messages:await contentStore.list(roomId)}),role=adapted.roles[uid];
   direct=makeDirect(role);
   const captured=await direct.capture({room:adapted,roomId});
   if(checkpointRequired){if(!checkpoint())throw Error('pilot-checkpoint-storage-missing');const saved=await checkpoint().save(captured,current);checkpointExpiresAtMs=saved.expiresAtMs;}
   if(!current())throw Error('direct-owner-changed');pending=captured;binding=pending.binding;return pending;
  },
  async submit(captured){if(!current())return;checkBinding(captured.binding);pending=captured;state({state:'awaiting-consent',reason:checkpointRequired?'pilot-checkpoint-captured':undefined,binding:captured.binding});},
  failCapture:reason=>state({state:'unavailable',reason}),
  async grant(){if(!binding||binding.state==='cancelled'||!current())throw Error('pilot-no-snapshot');const approved=checkBinding(binding),setup=await invoke({action:'setup',roomId:approved.roomId});if(!current()||binding!==approved)return null;if(!setup.ready){state({state:'unavailable',reason:setup.reason||'pilot-setup-incomplete'});return setup;}
   const spki=await contentStore.directApp.deliveryKey(approved.roomId);if(!current()||binding!==approved)return null;return invoke({action:'consent',roomId:approved.roomId,policy:setup.policy,approvalId:setup.approvalId,digest:approved.snapshotDigest,spki,fictional:true,external:true});
  },
  mayStart:()=>Boolean(pending&&!attempted&&current()&&(checkpointExpiresAtMs===null||checkpointExpiresAtMs>clock())),
  async start(){
   if(!pending||!current()||attempted)throw Error('pilot-no-snapshot');
   if(checkpointRequired){const saved=await checkpoint().load(binding,current);if(!current())return null;if(!saved?.captured||saved.expired||saved.revoked){pending=null;throw Error('pilot-checkpoint-unavailable');}if(saved.attempted){attempted=true;throw Error('pilot-checkpoint-already-started');}pending=saved.captured;checkpointExpiresAtMs=saved.expiresAtMs;}
   const ready=await invoke({action:'ready',roomId:binding.roomId});if(!current())return null;if(!ready.ready)throw Error(ready.reason||(ready.ready===false?'pilot-room-not-ended':'pilot-readiness-unavailable'));
   attempted=true;const captured=pending;pending=null;const r=await direct.submit(captured);await clearCompletedCheckpoint();return r;
  },
  async recover(){const b=await contentStore.directApp.session();if(!b||!current())return null;if(!direct){binding=checkBinding(b);direct=makeDirect(b.role);}const r=await direct.recover();await clearCompletedCheckpoint();return r;},
  async expireCheckpoint(){if(!checkpointRequired||!checkpoint())return;const r=await checkpoint().purge();if(r.expired||checkpointExpiresAtMs!==null&&checkpointExpiresAtMs<=clock()){pending=null;checkpointExpiresAtMs=null;state({state:'unavailable',reason:'pilot-checkpoint-expired'});}},
  async erase(){pending=null;attempted=true;const b=binding||await contentStore.directApp.session();if(!b)return;if(!direct){binding=checkBinding(b);direct=makeDirect(b.role);}try{return await direct.erase();}finally{await checkpoint()?.clear(b.roomId);checkpointExpiresAtMs=null;}},
  detach(){stopped=true;++captureGeneration;pending=null;binding=null;direct?.detach();},
 };
}
