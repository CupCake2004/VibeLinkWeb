// QA-only call site. No key, automatic retry, scoring or cloud transcript retention.
export const POSTANALYSIS_VERSION='postanalysis-flow-2',EXTERNAL_POLICY='postanalysis-external-consent-2',CALLABLE_TIMEOUT_MS=200000;
export async function digestPostanalysisSnapshot(roomId,messages,webCrypto=globalThis.crypto){
 const ordered=[...messages].sort((a,b)=>a.sentAtMs-b.sentAtMs||(a.id<b.id?-1:a.id>b.id?1:0));
 const body=JSON.stringify({version:POSTANALYSIS_VERSION,roomId,messages:ordered.map(m=>({id:m.id,author:m.author,text:m.text,sentAtMs:m.sentAtMs}))});
 return Array.from(new Uint8Array(await webCrypto.subtle.digest('SHA-256',new TextEncoder().encode(body))),b=>b.toString(16).padStart(2,'0')).join('');
}
export function createPreparedPostanalysisClient({uid,invoke,vault,isCurrent=()=>false,eventTarget=globalThis,onState=()=>{}}){
 let active=null,generation=0;
 const call=async data=>(await invoke({...data,policy:EXTERNAL_POLICY})).data;
 const state=code=>onState(code);
 const detach=()=>{generation++;if(active){active.reason='detached';active.snapshot=null;}state('detached');};
 async function cancel(roomId=active?.roomId){generation++;if(active){active.reason='cancelled';active.snapshot=null;}if(roomId)await call({action:'cancel',roomId});state('cancelled');}
 async function accept(roomId,response,current,messages=null){
  if(response?.status!=='completed')return response;
  const record=await vault.openPostanalysisDelivery(roomId,response.envelope,response.consentRevision),digest=await vault.getPostanalysisSnapshot(roomId);
  if(!current()||record.audience!==uid||record.version!==POSTANALYSIS_VERSION||record.snapshotDigest!==digest||record.status!=='candidate-only'||record.consentRevision!==response.consentRevision||record.productScoresEnabled!==false||record.analysis?.status!=='complete'||!['P1','P2'].includes(record.participantRoles?.[uid])||record.analysis.cells.some(c=>c.author!==record.participantRoles[uid]))throw new Error('postanalysis-response-not-bound');
  if(messages){const ordered=[...messages].sort((a,b)=>a.sentAtMs-b.sentAtMs||(a.id<b.id?-1:a.id>b.id?1:0));
   if(JSON.stringify(record.sourceBinding)!==JSON.stringify(ordered.map(m=>m.id)))throw new Error('postanalysis-source-binding-mismatch');
   for(const cell of record.analysis.cells)for(const e of cell.value?.evidence||[]){const index=Number(/^m(\d{4})$/.exec(e.id)?.[1]),m=ordered[index];if(!m||record.participantRoles[m.author]!==e.author||Array.from(m.text).slice(e.start,e.end).join('')!==e.quote)throw new Error('postanalysis-evidence-binding-mismatch');}
  }
  await vault.allowPostanalysis(roomId,record.consentRevision);await vault.savePostanalysis(roomId,record,current);state('saved');return record;
 }
 return{
  async consent(roomId,enabled,messages){if(!isCurrent())throw new Error('postanalysis-owner-changed');
   if(!enabled)return call({action:'consent',roomId,enabled:false});
   const snapshotDigest=await digestPostanalysisSnapshot(roomId,messages),deliveryKey=await vault.postanalysisDeliveryKey(roomId);
   const r=await call({action:'consent',roomId,enabled:true,snapshotDigest,deliveryKey});await vault.rememberPostanalysisSnapshot(roomId,snapshotDigest);return r;
  },
  async revoke(roomId,revision){generation++;if(active){active.reason='revoked';active.snapshot=null;}
   // Neither cleanup may prevent the other from being attempted.
   const [server,local]=await Promise.allSettled([call({action:'consent',roomId,enabled:false}),vault.revokePostanalysis(roomId,revision)]);
   state(server.status==='fulfilled'&&local.status==='fulfilled'?'revoked':'revocation-partial');return{server:server.status,local:local.status};
  },
  cancel,detach,
  async receive(roomId){const token=generation;if(!isCurrent())throw new Error('postanalysis-owner-changed');state('receiving');return accept(roomId,await call({action:'status',roomId}),()=>generation===token&&isCurrent());},
  async run({roomId,ended,consentRevision,messages,language}){
   if(active||!isCurrent()||ended!==true)throw new Error('postanalysis-not-ready');
   const token=++generation,ctx={roomId,snapshot:structuredClone(messages),reason:null};active=ctx;const current=()=>generation===token&&isCurrent();let timer;eventTarget.addEventListener?.('pagehide',detach);
   try{if(await vault.getPostanalysis(roomId))throw new Error('postanalysis-already-saved');state('processing');
    const r=await Promise.race([call({action:'analyse',roomId,consentRevision,messages:ctx.snapshot,language}),new Promise((_,reject)=>{timer=setTimeout(()=>{detach();reject(new Error('postanalysis-client-timeout-cost-unknown'));},CALLABLE_TIMEOUT_MS);})]);
    return await accept(roomId,r,current,ctx.snapshot);
   }finally{clearTimeout(timer);eventTarget.removeEventListener?.('pagehide',detach);ctx.snapshot=null;
    try{if(['cancelled','revoked'].includes(ctx.reason))await vault.revokePostanalysis(roomId,consentRevision);}
    finally{active=null;}
   }
  }
 };
}
