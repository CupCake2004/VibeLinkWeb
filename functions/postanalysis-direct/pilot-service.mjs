// QA accounts only. Closed without a complete, separately approved server policy.
// Firestore receives metadata, metering and encrypted delivery, never the transcript/prose.
import {createHash} from 'node:crypto';
import {prepareDirect,bindDirectResponse} from './plan.mjs';
import {PROFILE} from './profile.mjs';
import {organizeDirect} from './runtime/frontend/analysis/direct-base/results.mjs';
import {sealPersonal} from './relay.mjs';
import {checkPilotPolicy,pilotReserve,POLICY,VERSION,QA_UIDS} from './pilot-policy.mjs';
import {sendDirectPilot} from './pilot-transport.mjs';
import {canDispatch,requestJournal,stopUnsent,progressOf,safeAfterRevoke,FINALIZE_RESERVE_MS} from './pilot-journal.mjs';
const reason=e=>/^[a-z0-9-]+$/.test(e?.message)?e.message:'pilot-unavailable';
export function createDirectPilotService({db,getSecret,requireParticipant,accountAllowed,pilotAllowed,requireCurrentE2eeAuth,now=Date.now,send=sendDirectPilot}) {
 const configRef=db.doc('postanalysis_direct_control/qa'),budgetRef=db.doc('postanalysis_control/qa_budget');
 const jobRef=room=>db.doc('postanalysis_direct_jobs/'+createHash('sha256').update(room+'\0'+VERSION).digest('hex'));
 const consentRef=room=>db.doc('postanalysis_direct_consents/'+room);
 const get=(ref,tx)=>tx?tx.get(ref):ref.get();
 async function roomAccess(uid,id,authTime,tx) {
  if(!QA_UIDS.includes(uid)||!Number.isSafeInteger(authTime)||authTime<1)throw Error('pilot-qa-account-required');
  const room=(await get(db.doc('conversation_sessions/'+id),tx)).data();requireParticipant(room,uid);
  if(room.participants.length!==2||new Set(room.participants).size!==2||room.participants.some(u=>!QA_UIDS.includes(u))||room.encryptionMode!=='e2ee-v1')throw Error('pilot-room-ineligible');
  return room;
 }
 async function access(uid,id,authTime,ended=false,tx) {
  const room=await roomAccess(uid,id,authTime,tx);if(ended&&room.status!=='ended')throw Error('pilot-room-not-ended');
  let expires=Infinity;
  for(const p of room.participants) {
   if(!accountAllowed((await get(db.doc('user_account_lifecycle/'+p),tx)).data()))throw Error('pilot-account-inactive');
   for(const collection of ['conversation_v2_pilots','conversation_e2ee_pilots']) {
    const grant=(await get(db.doc(collection+'/'+p),tx)).data();if(!pilotAllowed(grant,p,now()))throw Error('pilot-grant-unavailable');expires=Math.min(expires,grant.expiresAtMs);
   }
  }
  requireCurrentE2eeAuth((await get(db.doc('conversation_e2ee_accounts/'+uid+'/devices/1'),tx)).data(),authTime);
  return{room,expires};
 }
 async function policy(tx) {
  const c=(await get(configRef,tx)).data(),check=checkPilotPolicy(c);
  if(!check.ready)return{ready:false,missing:check.missing};
  if(c.approvalExpiresAtMs<=now())return{ready:false,missing:['approvalExpired']};return{ready:true,c};
 }
 async function samePolicy(c,tx) {
  const p=await policy(tx);if(!p.ready||JSON.stringify(p.c)!==JSON.stringify(c))throw Error('pilot-policy-changed');
 }
 async function bilateral(id,room,c,digest,tx) {
  if(typeof digest!=='string'||!/^[a-f0-9]{64}$/.test(digest))throw Error('pilot-bilateral-consent-required');
  const s=(await get(consentRef(id),tx)).data();
  for(const u of room.participants) {
   const g=s?.grants?.[u];
   if(s?.policy!==POLICY||s.profile!==PROFILE.version||s.approvalId!==c.approvalId||g?.fictional!==true||g.external!==true||g.digest!==digest||typeof g.spki!=='string'||!g.spki||!Number.isSafeInteger(g.expiresAtMs)||g.expiresAtMs<=now()||!Number.isSafeInteger(g.authTimeSec)||g.authTimeSec<1)throw Error('pilot-bilateral-consent-required');
   requireCurrentE2eeAuth((await get(db.doc('conversation_e2ee_accounts/'+u+'/devices/1'),tx)).data(),g.authTimeSec);
  }return s;
 }
 function watch(id,room,ctrl) {
  const paths=[configRef.path,consentRef(id).path];
  for(const u of room.participants)paths.push('user_account_lifecycle/'+u,'conversation_v2_pilots/'+u,'conversation_e2ee_pilots/'+u,'conversation_e2ee_accounts/'+u+'/devices/1');
  let remaining=paths.length,resolve;const ready=new Promise(r=>{resolve=r;}),abort=()=>resolve();ctrl.signal.addEventListener('abort',abort,{once:true});
  const stops=paths.map(path=>{let initial=true,previous;return db.doc(path).onSnapshot(s=>{const value=JSON.stringify(s.data());if(initial){initial=false;if(--remaining===0)resolve();}else if(value!==previous)ctrl.abort('pilot-access-changed');previous=value;},()=>ctrl.abort('pilot-watch-unavailable'));});
  return{ready,stop(){ctrl.signal.removeEventListener('abort',abort);stops.forEach(f=>f());}};
 }
 return{async handle(request) {
  const startedAtMs=now();
  const uid=request.auth?.uid,authTime=request.auth?.token?.auth_time,d=request.data||{},id=d.roomId;
  if(!request.app)throw Error('pilot-app-check-required');if(typeof id!=='string'||!/^[A-Za-z0-9_-]{8,128}$/.test(id))throw Error('pilot-room-invalid');
  const ref=jobRef(id);
  // Revocation remains possible after policy/grant expiry. It never returns content.
  if(['revoke','cancel'].includes(d.action)) {
   await db.runTransaction(async tx=>{
    await roomAccess(uid,id,authTime,tx);const old=(await tx.get(ref)).data(),cr=consentRef(id);
    // Keep only the anti-duplicate tombstone and accounting, not snapshot fingerprints or delivery keys.
    const kept={};for(const k of ['version','profile','reservedMicroUSD','approvalId','expiresAtMs','metering','knownCostMicroUSD','costUnknown','dispatched','startedAtMs','accountedOverrunMicroUSD'])if(old?.[k]!==undefined)kept[k]=old[k];
    if(old?.requestProgress)kept.requestProgress=safeAfterRevoke(stopUnsent(old.requestProgress,'not-sent-cancelled'));
    tx.set(ref,{...kept,state:'cancelled',cancelled:true,envelopes:null});tx.set(cr,{revoked:true,grants:{}});
   });return{state:'cancelled'};
  }
  const {room,expires}=await access(uid,id,authTime),p=await policy();
  if(!p.ready)return{state:'unavailable',reason:'pilot-setup-incomplete',missing:p.missing};
  const c=p.c;if(c.roomId!==id)throw Error('pilot-room-not-approved');
  if(d.action==='setup')return{state:'pending',ready:true,approvalId:c.approvalId,policy:POLICY,limits:{maxContributions:c.maxContributions,runCapMicroUSD:c.runCapMicroUSD,totalTimeoutMs:c.totalTimeoutMs,consentLifetimeMs:c.consentLifetimeMs,deliveryLifetimeMs:c.deliveryLifetimeMs}};
  if(d.action==='ready'){const own=(await consentRef(id).get()).data()?.grants?.[uid];await bilateral(id,room,c,own?.digest);return{ready:room.status==='ended',state:'pending'};}
  if(d.action==='consent') {
   if(d.policy!==POLICY||d.fictional!==true||d.external!==true||d.approvalId!==c.approvalId||!/^[a-f0-9]{64}$/.test(d.digest)||typeof d.spki!=='string')throw Error('pilot-explicit-consent-required');
   sealPersonal({},id,uid,d.spki);
   await db.runTransaction(async tx=>{await samePolicy(c,tx);const a=await access(uid,id,authTime,false,tx),cr=consentRef(id),old=(await tx.get(cr)).data();tx.set(cr,{policy:POLICY,profile:PROFILE.version,approvalId:c.approvalId,grants:{...old?.grants,[uid]:{digest:d.digest,spki:d.spki,fictional:true,external:true,authTimeSec:authTime,appCheckAppId:request.app.appId||null,expiresAtMs:Math.min(now()+c.consentLifetimeMs,a.expires,c.approvalExpiresAtMs)}}});});return{state:'pending',authVerified:true,appCheckVerified:true,uid,appId:request.app.appId||null,profile:PROFILE.version,digest:d.digest};
  }
  const job=(await ref.get()).data();
  if(d.action==='status') {
   if(!job)return{state:'pending'};if(job.cancelled)return{state:'cancelled'};await bilateral(id,room,c,job.digest);
   if(job.expiresAtMs<=now()&&job.state==='processing'){
    // A dead process cannot tell us whether an enrolled request reached the provider.
    // Preserve its unknown cost/reservation and the last durably encrypted partial view.
    const expired=await db.runTransaction(async tx=>{const old=(await tx.get(ref)).data();if(old.cancelled||old.state!=='processing')return old;const next={...old,state:old.envelopes?'partial':'unavailable',reason:'pilot-interrupted-no-auto-retry',requestProgress:stopUnsent(old.requestProgress||[],'not-sent-job-interrupted')};tx.set(ref,next);return next;});
    return{state:expired.state,reason:expired.reason,envelope:expired.cancelled||expired.deliveryExpiresAtMs<=now()?null:expired.envelopes?.[uid]||null,metering:expired.metering||[],progress:progressOf(expired.requestProgress),costUnknown:expired.costUnknown};
   }
   if(job.deliveryExpiresAtMs&&job.deliveryExpiresAtMs<=now())return{state:'unavailable',reason:'pilot-delivery-expired'};
   return{state:job.state,reason:job.reason||null,envelope:job.envelopes?.[uid]||null,metering:job.metering||null,progress:progressOf(job.requestProgress),costUnknown:job.costUnknown};
  }
  if(d.action==='key'){const cons=(await consentRef(id).get()).data();if(cons?.grants?.[uid]?.spki!==d.spki)throw Error('pilot-consent-key-mismatch');return{state:'pending'};}
  if(d.action!=='analyse'||room.status!=='ended')throw Error('pilot-room-not-ended');
  if(!d.source||d.source.id!==id||d.source.revision!==1||!Array.isArray(d.source.messages)||!d.source.messages.length||d.source.messages.length>c.maxMessages||d.source.participants?.join(',')!=='P1,P2')throw Error('pilot-source-invalid');
  const plan=prepareDirect(d.source),digest=plan.source.snapshotDigest,cons=await bilateral(id,room,c,digest),reserved=pilotReserve(plan,c);
  const deadline=Math.min(startedAtMs+c.totalTimeoutMs,expires,c.approvalExpiresAtMs,...room.participants.map(u=>cons.grants[u].expiresAtMs));
  const accepted=await db.runTransaction(async tx=>{
   await samePolicy(c,tx);const a=await access(uid,id,authTime,true,tx);await bilateral(id,a.room,c,digest,tx);
   const old=(await tx.get(ref)).data(),b=(await tx.get(budgetRef)).data();
   if(old){if(old.digest&&old.digest!==digest)throw Error('pilot-source-conflict');return{accepted:false,state:old.cancelled?'cancelled':old.state};}
   if(b?.capMicroUSD!==c.cumulativeCapMicroUSD||!Number.isSafeInteger(b.reservedMicroUSD)||b.reservedMicroUSD<c.historicalFloorMicroUSD||b.reservedMicroUSD+reserved>c.cumulativeCapMicroUSD)throw Error('pilot-shared-budget-unavailable');
   if(!canDispatch(deadline,now(),c.providerTimeoutMs))throw Error('pilot-deadline-before-dispatch');
   tx.set(budgetRef,{...b,reservedMicroUSD:b.reservedMicroUSD+reserved});tx.set(ref,{version:VERSION,profile:PROFILE.version,digest,state:'processing',reservedMicroUSD:reserved,expiresAtMs:deadline,startedAtMs,approvalId:c.approvalId,requestHashes:plan.requests.map(q=>q.requestSha256),requestProgress:requestJournal(plan,c),cancelled:false,knownCostMicroUSD:0,costUnknown:false,dispatched:0});return{accepted:true};
  });
  if(!accepted.accepted)return{state:accepted.state,reason:'use-status-no-retry'};
  const ctrl=new AbortController(),watched=watch(id,room,ctrl),cancelStop=ref.onSnapshot(s=>{if(s.data()?.cancelled)ctrl.abort('pilot-user-cancelled');},()=>ctrl.abort('pilot-watch-unavailable')),rows=[],metering=[],rawReplies=[];
  let records=requestJournal(plan,c),failure=null,dispatched=0;
  const timer=setTimeout(()=>ctrl.abort('pilot-job-deadline'),Math.max(1,deadline-now()-FINALIZE_RESERVE_MS));
  async function persist(final=false){
   const usable=rows.filter(r=>r.status==='received').length,knownCost=metering.reduce((n,m)=>n+m.costMicroUSD,0);
   let envelopes=null,deliveryFailure=null;
   const bound=plan.requests.map((q,index)=>rows.find(r=>r.target===q.target)||{...bindDirectResponse(q,null),reason:records[index].reason});
   if(!['pilot-user-cancelled','pilot-access-changed'].includes(ctrl.signal.reason))try{envelopes=Object.fromEntries(room.participants.map((participant,index)=>[participant,sealPersonal({audience:participant,roomId:id,revision:1,role:'P'+(index+1),snapshotDigest:digest,directResult:organizeDirect(plan,bound,'P'+(index+1)),qaRawReplies:rawReplies.filter(r=>r.author==='P'+(index+1))},id,participant,cons.grants[participant].spki)]));if(Buffer.byteLength(JSON.stringify(envelopes))>800000)throw Error('pilot-encrypted-delivery-too-large');}catch(e){envelopes=null;deliveryFailure=reason(e);}
   return db.runTransaction(async tx=>{
    const old=(await tx.get(ref)).data(),b=(await tx.get(budgetRef)).data(),currentConfig=(await tx.get(configRef)).data();
    if(envelopes&&!old.cancelled)try{await samePolicy(c,tx);const a=await access(uid,id,authTime,true,tx);await bilateral(id,a.room,c,digest,tx);}catch(e){deliveryFailure=reason(e);envelopes=null;}
    const overrun=Math.max(0,knownCost-reserved),extra=Math.max(0,overrun-(old.accountedOverrunMicroUSD||0));
    if(extra){tx.set(budgetRef,{...b,reservedMicroUSD:b.reservedMicroUSD+extra});tx.set(configRef,{...currentConfig,enabled:false});}
    const cancelled=old.cancelled||['pilot-user-cancelled','pilot-access-changed'].includes(ctrl.signal.reason);
    const state=cancelled?'cancelled':deliveryFailure?'unavailable':!final?'processing':records.every(r=>r.state==='complete')?'complete':usable?'partial':'unavailable';
    const next={...old,state,cancelled,envelopes:cancelled?null:envelopes||old.envelopes||null,reason:deliveryFailure||failure,metering:[...metering],knownCostMicroUSD:knownCost,costUnknown:records.some(r=>r.costStatus==='unknown'),dispatched,requestProgress:cancelled?safeAfterRevoke(records):records.map(r=>({...r})),accountedOverrunMicroUSD:overrun,updatedAtMs:now(),deliveryExpiresAtMs:now()+c.deliveryLifetimeMs};
    if(cancelled){delete next.digest;delete next.requestHashes;}
    tx.set(ref,next);return{state,envelope:deliveryFailure?null:next.envelopes?.[uid]||null,reason:next.reason,metering:next.metering,costUnknown:next.costUnknown,progress:progressOf(next.requestProgress)};
   });
  }
  try {
   await watched.ready;if(ctrl.signal.aborted)throw Error(ctrl.signal.reason);const key=getSecret();if(!key)throw Error('pilot-secret-unavailable');
   for(const [index,q]of plan.requests.entries()) {
    if(ctrl.signal.aborted)throw Error(ctrl.signal.reason);
    if(!canDispatch(deadline,now(),c.providerTimeoutMs))throw Error('not-sent-job-deadline');
    // The durable uncertainty marker commits BEFORE the only possible transport invocation.
    const enrolled=await db.runTransaction(async tx=>{
     await samePolicy(c,tx);await access(uid,id,authTime,true,tx);await bilateral(id,room,c,digest,tx);const old=(await tx.get(ref)).data();
     if(old.cancelled)throw Error('pilot-user-cancelled');if(!canDispatch(deadline,now(),c.providerTimeoutMs))return null;
     const record={...records[index],state:'dispatch-uncertain',reason:'transport-outcome-not-yet-durable',costStatus:'unknown',attemptStartedAtMs:now(),timeoutMs:c.providerTimeoutMs};
     tx.set(ref,{...old,requestProgress:records.map((r,i)=>({...((i===index)?record:r)})),costUnknown:true,updatedAtMs:now()});return record;
    });
    if(!enrolled)throw Error('not-sent-job-deadline');
    records[index]=enrolled;
    if(ctrl.signal.aborted||!canDispatch(deadline,now(),c.providerTimeoutMs)){records[index]={...records[index],state:'not-sent',reason:'not-sent-after-checkpoint',costStatus:'not-incurred'};throw Error(ctrl.signal.reason||'not-sent-job-deadline');}
    try {
     dispatched++;const r=await send(q,key,{signal:ctrl.signal,timeoutMs:c.providerTimeoutMs,deadlineMs:deadline,now,prices:c});rows.push(r.bound);if(r.metering)metering.push({...r.metering,target:q.target});if(typeof r.rawEnvelope==='string')rawReplies.push({target:q.target,author:q.author,rawEnvelope:r.rawEnvelope});
     records[index]={...records[index],state:r.bound.status==='received'?'complete':'invalid-response',reason:r.bound.reason||null,costStatus:r.costUnknown||!r.metering?'unknown':'known',metering:r.metering||null,transport:r.transport||null,completedAtMs:now()};
    }catch(e){if(e.dispatchStarted===false)dispatched--;if(e.metering)metering.push({...e.metering,target:q.target});if(typeof e.rawEnvelope==='string')rawReplies.push({target:q.target,author:q.author,rawEnvelope:e.rawEnvelope});records[index]={...records[index],state:e.dispatchStarted===false?'not-sent':e.responseInvalid?'invalid-response':'technical-failure',reason:reason(e),costStatus:e.metering?'known':e.dispatchStarted===false?'not-incurred':'unknown',metering:e.metering||null,transport:e.transport||null,completedAtMs:now()};await persist();throw e;}
    const checkpoint=await persist();if(['unavailable','cancelled'].includes(checkpoint.state))throw Error(checkpoint.reason||'pilot-user-cancelled');
    // Missing usage or an exceeded bound is systemic for metering; retain reservation and stop.
    if(records[index].costStatus==='unknown')throw Error('pilot-usage-unknown');
    if(metering.at(-1).costMicroUSD>Math.ceil(c.reserveFactor*(q.inputGuard*c.inputUSDPerMillion+PROFILE.settings.max_tokens*c.outputUSDPerMillion)))throw Error('pilot-cost-outside-reservation');
   }
  }catch(e){failure=reason(e);}finally{clearTimeout(timer);watched.stop();cancelStop();}
  records=stopUnsent(records,failure||'not-sent-job-stopped');
  return persist(true);
 }};
}
