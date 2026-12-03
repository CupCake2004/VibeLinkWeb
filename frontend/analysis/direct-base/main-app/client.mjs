import {fingerprint} from '../browser-demo/controller.mjs';
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
export function createDirectAppClient({uid,role,contentStore,invoke,isCurrent,onState,statusPollLimit=80,refreshProcessing=false}){
 const store=contentStore.directApp;let stopped=false;
 const emit=(state,reason=null)=>{if(isCurrent()&&!stopped)onState({state,reason});};
 async function accept(binding,r){
  if(!isCurrent()||stopped)return null;emit(r.state,r.reason);
  if(r.envelope){try{const v=await store.accept(binding.roomId,r.envelope,()=>isCurrent()&&!stopped,binding);if(!isCurrent()||stopped)return null;await store.remember({...binding,state:r.state},()=>isCurrent()&&!stopped);emit(r.state,r.reason);return v;}catch(e){if(!isCurrent()||stopped)return null;throw e;}}
  return null;
 }
 return{
  failCapture:reason=>emit('unavailable',reason),
  async capture({room,roomId}){
   if(!isCurrent()||stopped)throw Error('direct-account-changed');
   const messages=await contentStore.list(roomId),source=structuredClone(room.sourceTemplate),map=room.messageBindings;
   if(messages.length!==map.length)throw Error('direct-snapshot-message-count');
   const physical=new Map(messages.map(m=>[m.id,m]));
   source.messages=map.map(binding=>{const m=physical.get(binding.storageId);if(!m||binding.author!==binding.original.author||m.senderUid!==room.participants.find(p=>room.roles[p]===binding.author))throw Error('direct-snapshot-author');return{...binding.original,parts:binding.original.parts.length===1?[{id:binding.original.parts[0].id,text:m.body}]:binding.original.parts,sentAtMs:m.sentAtMs};});
   // Verify all text parts, including multi-part contributions, against encrypted content.
   for(const b of map)if(source.messages.find(m=>m.id===b.original.id).parts.map(p=>p.text).join('')!==physical.get(b.storageId).body)throw Error('direct-snapshot-parts');
   const binding={roomId,fixtureId:source.id,revision:room.revision,audience:uid,role,snapshotDigest:await fingerprint(source),state:'pending'};
   await store.remember(binding,()=>isCurrent()&&!stopped);return freeze({source,binding});
  },
  async submit(captured){
   const {source,binding}=captured;if(!isCurrent()||stopped)return;
   emit('pending');const spki=await store.deliveryKey(binding.roomId);await invoke({action:'key',roomId:binding.roomId,spki});
   const reserved=await store.reserve(binding.roomId);emit('processing');
   const initial=await invoke(reserved?{action:'analyse',roomId:binding.roomId,revision:binding.revision,source}:{action:'status',roomId:binding.roomId});
   await accept(binding,initial);return this.recover();
  },
  async recover(){
   const binding=await store.session();if(!binding||stopped||!isCurrent())return null;
   const saved=await store.get(binding.roomId);if(stopped||!isCurrent())return null;if(saved&&(!refreshProcessing||binding.state!=='processing')){const c=saved.directResult.coverage;emit(c.receivedContributions===c.plannedContributions&&c.parsedSections===c.plannedSections?'complete':'partial');return saved;}
   if(binding.state==='cancelled'){emit('cancelled');return null;}
   const spki=await store.deliveryKey(binding.roomId);await invoke({action:'key',roomId:binding.roomId,spki});
   // Status polling is not generation retry. Never creates or resubmits a job.
   for(let i=0;i<statusPollLimit&&!stopped&&isCurrent();i++){
    const r=await invoke({action:'status',roomId:binding.roomId});const v=await accept(binding,r);if(v||['partial','complete','unavailable','cancelled','pending'].includes(r.state))return v;
    await new Promise(resolve=>setTimeout(resolve,150));
   }if(statusPollLimit>1)emit('unavailable','local-status-timeout');return null;
  },
  async erase(){
   const b=await store.session();if(!b)return;stopped=true;
   const outcomes=await Promise.allSettled([invoke({action:'revoke',roomId:b.roomId}),store.revoke(b.roomId),contentStore.clearRoom(b.roomId),contentStore.deleteRoomFacts(b.roomId)]);
   await store.remember({...b,state:'cancelled'});if(isCurrent())onState({state:'cancelled',reason:outcomes.some(o=>o.status==='rejected')?'deletion-partial':null});return outcomes;
  },
  async cancel(){const b=await store.session();stopped=true;if(b){await Promise.allSettled([invoke({action:'cancel',roomId:b.roomId}),store.revoke(b.roomId)]);}if(isCurrent())onState({state:'cancelled'});},
  detach(){stopped=true;},
  async inspect(){const b=await store.session();return b?{...await store.inspect(b.roomId),messages:(await contentStore.list(b.roomId)).length,factsPresent:Boolean(await contentStore.getFacts(b.roomId))}:null;}
 };
}
