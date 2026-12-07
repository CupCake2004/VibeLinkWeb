// Server-side product semantic analysis service (dependency-injected for tests).
// Privacy: the decrypted messages arrive in the request, are sent to the model provider with
// pseudonymous authors (P1/P2) and are NEVER written to Firestore or logs. Only counts are stored.
import {createHash,randomBytes} from 'node:crypto';
import {analyzePlanned,buildSource,planProductCalls,LIMITS,ENGINE_VERSION} from './analysis.mjs';
import {reserveForCall} from './deepinfra.mjs';
import {smokeFixtureDigest,smokePlanDigest,validSmokeWindow} from './smoke.mjs';
export {RESERVE_PER_CALL_MICROUSD} from './deepinfra.mjs';

export const CONTROL='semantic_analysis_rollout/v1';
export const CONSENT_POLICY='ai-semantic-v2'; // The notice now discloses temporary delivery of personal counts.
export const consentPath=uid=>`users/${uid}/private/aiSemanticAnalysis`;
const RESTRICTED=new Set(['deactivated','pending_deletion','processing_deletion']);

export class SemanticError extends Error{constructor(code,reason){super(reason);this.code=code;this.reason=reason;}}
const fail=(code,reason)=>{throw new SemanticError(code,reason);};
const hash=x=>createHash('sha256').update(x).digest('hex');
const day=ms=>new Date(ms).toISOString().slice(0,10);
export const SHARED_SEMANTIC_PROTOCOL='semantic-shared-v1';
const hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/u.test(value);
export const ATTESTATION_WINDOW_MS=2*60*60_000;
export const RESULT_TTL_MS=24*60*60_000;
const publicKey=(roomId)=>hash(roomId+'\0'+ENGINE_VERSION);
const resultPath=(uid,roomId)=>`users/${uid}/semanticJobs/${publicKey(roomId)}`;
const roomJobPath=roomId=>'semantic_analysis_room_jobs/'+hash(roomId+'\0'+SHARED_SEMANTIC_PROTOCOL);
// /users is writable by its owner under existing rules; only the backend's
// private room job can authenticate a stored result returned by this callable.
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?
 Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const resultDigest=result=>hash(JSON.stringify(stable(result)));

// Digest commits to exact text, sender slot, stable relay order and the room.
// Browser constructs the same positional representation from its encrypted vault.
export function sharedTranscriptDigest(roomId,messages){
 return hash(JSON.stringify([SHARED_SEMANTIC_PROTOCOL,roomId,
  messages.map(m=>[m.id,m.slot,m.relayAtMs,m.text])]));
}

function canonicalMessages(messages,count){
 if(!Array.isArray(messages)||messages.length!==count)fail('failed-precondition','message-count-mismatch');
 let last=null,total=0;
 const seen=new Set(),slots=new Set();
 for(const m of messages){
  if(!m||Object.keys(m).sort().join()!=='id,relayAtMs,slot,text'||!hex(m.id)||seen.has(m.id)||
     ![0,1].includes(m.slot)||typeof m.text!=='string'||!m.text.trim()||m.text.length>LIMITS.maxTextChars||
     !Number.isSafeInteger(m.relayAtMs)||m.relayAtMs<1||
     (last&&(m.relayAtMs<last.relayAtMs||(m.relayAtMs===last.relayAtMs&&m.id<=last.id))))
   fail('invalid-argument','invalid-shared-transcript');
  total+=m.text.length;last=m;seen.add(m.id);slots.add(m.slot);
 }
 if(total>LIMITS.maxTotalChars||slots.size!==2)fail('invalid-argument','invalid-shared-transcript');
 return messages;
}

export function validateRequest(data){
 if(!data||typeof data!=='object')fail('invalid-argument','invalid-request');
 if(typeof data.roomId!=='string'||!/^[A-Za-z0-9_-]{8,128}$/u.test(data.roomId))fail('invalid-argument','invalid-room');
 const m=data.messages;
 if(!Array.isArray(m)||m.length<2||m.length>LIMITS.maxMessages)fail('invalid-argument','invalid-message-count');
 let total=0,last=0;
 for(const x of m){
  if(!x||Object.keys(x).sort().join(',')!=='author,sentAtMs,text'||!['self','other'].includes(x.author)||typeof x.text!=='string'||
   !x.text.trim()||x.text.length>LIMITS.maxTextChars||!Number.isSafeInteger(x.sentAtMs)||x.sentAtMs<1||x.sentAtMs<last)fail('invalid-argument','invalid-message');
  total+=x.text.length;last=x.sentAtMs;
 }
 if(total>LIMITS.maxTotalChars)fail('invalid-argument','conversation-too-long');
 if(!m.some(x=>x.author==='self'))fail('invalid-argument','no-own-messages');
 return {roomId:data.roomId,messages:m.map(x=>({author:x.author,text:x.text,sentAtMs:x.sentAtMs}))};
}

export const STALE_CLAIM_MS=45000;
export const SMOKE_STOP_AFTER=3;
export function createSemanticService({db,send,now=Date.now,analyze=analyzePlanned,deadlineMs=420000}){
 const doc=p=>db.doc(p);
 function account(request){
  const auth=request.auth,uid=auth?.uid;
  if(!uid)fail('unauthenticated','sign-in-required');
  if(!request.app)fail('unauthenticated','app-check-required');
  const provider=auth.token?.firebase?.sign_in_provider;
  if(auth.token?.email_verified!==true||typeof provider!=='string'||provider==='anonymous')fail('permission-denied','verified-account-required');
  return uid;
 }
 // Own consent only: get or set. The partner's choice is never returned.
 async function consent(request){
  const uid=account(request),d=request.data??{};
  if(!['get','set'].includes(d.mode)||(d.mode==='set'&&typeof d.enabled!=='boolean')||Object.keys(d).some(k=>!['mode','enabled','policy'].includes(k)))
   fail('invalid-argument','invalid-consent-request');
  if(d.mode==='set'&&d.enabled&&d.policy!==CONSENT_POLICY)fail('failed-precondition','consent-notice-update-required');
  const control=(await doc(CONTROL).get()).data(),available=control?.schemaVersion===1&&control.enabled===true;
  const ref=doc(consentPath(uid));
  if(d.mode==='set'){
   if(!available)fail('failed-precondition','semantic-analysis-disabled');
   if(RESTRICTED.has((await doc('user_account_lifecycle/'+uid).get()).data()?.status))fail('permission-denied','account-inactive');
   await db.runTransaction(async tx=>{tx.set(ref,{policy:CONSENT_POLICY,enabled:d.enabled,updatedAtMs:now()});});
   return {available,enabled:d.enabled,policy:CONSENT_POLICY};
  }
  const c=(await ref.get()).data();
  return {available,enabled:c?.policy===CONSENT_POLICY&&c.enabled===true,policy:CONSENT_POLICY,
   reconsentRequired:c?.enabled===true&&c.policy==='ai-semantic-v1'};
 }
 async function admit(tx,uid,roomId){
  const control=(await tx.get(doc(CONTROL))).data();
  if(control?.schemaVersion!==1||control.enabled!==true)fail('failed-precondition','semantic-analysis-disabled');
  const budgetCap=control.dailyBudgetMicroUSD,perUser=control.perUserDailyRooms;
  if(!Number.isSafeInteger(budgetCap)||budgetCap<1||!Number.isSafeInteger(perUser)||perUser<1)fail('failed-precondition','semantic-analysis-misconfigured');
  const room=(await tx.get(doc('conversation_sessions/'+roomId))).data();
  if(!room||!Array.isArray(room.participants)||room.participants.length!==2||!room.participants.includes(uid)||new Set(room.participants).size!==2)
   fail('permission-denied','not-participant');
  if(room.productEncrypted!==true||room.encryptionMode!=='e2ee-v1')fail('failed-precondition','room-not-product');
  if(room.status!=='ended'||!Number.isSafeInteger(room.endedAtMs)||room.endedAtMs<1)
   fail('failed-precondition','room-not-ended');
  if(!Number.isSafeInteger(room.messageCount)||room.messageCount<2||room.messageCount>LIMITS.maxMessages||
     room.messageCount!==room.encryptedMessageCount)fail('failed-precondition','message-count-mismatch');
  const participants=[...room.participants].sort();
  const smoke=control.qaSmoke;
  if(smoke!==undefined&&(!validSmokeWindow(smoke,now())||!participants.every((p,i)=>p===smoke.uids[i])))
   fail('failed-precondition','semantic-qa-window-restricted');
  for(const p of room.participants){
   const c=(await tx.get(doc(consentPath(p)))).data();
   // Neutral reason for the partner: their choice is not disclosed.
   if(c?.policy!==CONSENT_POLICY||c.enabled!==true)fail('failed-precondition',p===uid?'own-consent-required':'consent-missing');
   if(RESTRICTED.has((await tx.get(doc('user_account_lifecycle/'+p))).data()?.status))
    fail('failed-precondition',p===uid?'account-inactive':'consent-missing');
  }
  return {budgetCap,perUser,participants,slot:participants.indexOf(uid),count:room.messageCount,smoke,
   attestationDeadline:room.endedAtMs+ATTESTATION_WINDOW_MS};
 }
 async function handle(request){
  const uid=account(request),d=request.data??{},{roomId,op}=d;
  if(d.protocol!==SHARED_SEMANTIC_PROTOCOL)fail('failed-precondition','client-update-required');
  const fields={attest:'count,digest,op,protocol,roomId',claim:'op,protocol,roomId',
   status:'op,protocol,roomId',submit:'claim,messages,op,protocol,roomId',ack:'op,protocol,roomId'};
  if(typeof roomId!=='string'||!/^[A-Za-z0-9_-]{8,128}$/u.test(roomId)||!Object.hasOwn(fields,op)||
     Object.keys(d).sort().join()!==fields[op])fail('invalid-argument','invalid-request');
  if(op==='attest'&&(!hex(d.digest)||!Number.isSafeInteger(d.count)))fail('invalid-argument','invalid-attestation');
  if(op==='submit'&&!hex(d.claim))fail('invalid-argument','invalid-claim');
  const jobRef=doc(roomJobPath(roomId)),ownRef=doc(resultPath(uid,roomId));
  const started=now(),date=day(started),budgetRef=doc('semantic_analysis_budget/'+date);
  const claim=op==='claim'?randomBytes(32).toString('hex'):null;
  const prepared=await db.runTransaction(async tx=>{
   const {slot,count,participants,budgetCap,perUser,attestationDeadline,smoke}=await admit(tx,uid,roomId);
   // An upload right that was never used (no text sent: the job is not 'running') expires after
   // STALE_CLAIM_MS, so either participant still holding the transcript can send it.
   const stored=(await tx.get(jobRef)).data(),own=(await tx.get(ownRef)).data();
   const job=stored?.status==='claimed'&&Array.isArray(stored.digests)&&Number.isSafeInteger(stored.claimedAtMs)&&
    started-stored.claimedAtMs>=STALE_CLAIM_MS?{status:'ready',digests:stored.digests,expiresAtMs:stored.expiresAtMs}:stored;
   const ownResult=job?.status==='completed'&&started<job.resultExpiresAtMs&&job.resultDigests?.[slot]&&own?.status==='completed'&&
    own.result&&resultDigest(own.result)===job.resultDigests[slot]?own.result:null;
   if(op==='ack'){
    if(ownResult){
     const resultDigests=[...job.resultDigests];resultDigests[slot]=null;
     tx.set(jobRef,{...job,resultDigests});
     tx.set(ownRef,{status:'delivered',engine:ENGINE_VERSION,expiresAt:new Date(job.resultExpiresAtMs)});
    }
    return {state:'acknowledged'};
   }
   if(ownResult)return {state:'completed',result:ownResult};
   if(started>=attestationDeadline&&(!job||['waiting','ready','claimed'].includes(job.status))){
    if(job)tx.set(jobRef,{status:'expired'});
    return {state:'expired'};
   }
   if(job?.status==='completed'&&started>=job.resultExpiresAtMs)return {state:'expired'};
   if(op==='status')return {state:job?.status==='completed'?'unavailable':job?.status??'waiting'};
   if(op==='attest'||op==='claim'){
    // Refuse to reprocess a room touched by the retired per-account protocol.
    if(!job&&(own||(await tx.get(doc(resultPath(participants[1-slot],roomId)))).data()))
     return {state:'unavailable'};
    if(job&&!['waiting','ready'].includes(job.status))return {state:job.status};
    if(job&&started>=job.expiresAtMs){tx.set(jobRef,{status:'expired'});return {state:'expired'};}
    const expiresAtMs=job?.expiresAtMs??attestationDeadline;
    if(op==='attest'){
     if(d.count!==count)fail('failed-precondition','message-count-mismatch');
     const digests=job?[...job.digests]:[null,null];
     if(digests[slot]&&digests[slot]!==d.digest)fail('failed-precondition','attestation-conflict');
     digests[slot]=d.digest;
     const state=digests.includes(null)?'waiting':digests[0]===digests[1]?'ready':'mismatch';
     tx.set(jobRef,state==='mismatch'?{status:state}:{status:state,digests,expiresAtMs});
     return {state};
    }
    if(job?.status!=='ready')return {state:'waiting'};
    tx.set(jobRef,{status:'claimed',claimant:slot,claimHash:hash(claim),digest:job.digests[0],digests:job.digests,claimedAtMs:started,expiresAtMs});
    return {state:'upload',claim};
   }
   if(job?.status!=='claimed'||job.claimant!==slot||job.claimHash!==hash(d.claim)||started>=job.expiresAtMs)
    fail('failed-precondition','upload-not-claimed');
   const messages=canonicalMessages(d.messages,count);
   if(sharedTranscriptDigest(roomId,messages)!==job.digest)fail('failed-precondition','transcript-digest-mismatch');
   const {source,owner}=buildSource(messages.map(m=>({author:m.slot===0?'self':'other',text:m.text.trim(),sentAtMs:m.relayAtMs})));
   const aliases=[owner,source.participants.find(p=>p!==owner)],planned=planProductCalls(source);
   const reserve=planned.calls.reduce((sum,c)=>sum+reserveForCall(c.body),0);
   let slotRef=null,slotPath=null;
   if(smoke){
    const digest=smokeFixtureDigest(messages),slot=smoke.fixtures[digest];
    if(!slot||slot.calls!==planned.calls.length||slot.reserveMicroUSD!==reserve||slot.planDigest!==smokePlanDigest(planned.calls))
     fail('failed-precondition','semantic-qa-transcript-not-approved');
    slotPath='semantic_analysis_smoke_runs/'+smoke.runId+'/fixtures/'+digest;slotRef=doc(slotPath);
    if((await tx.get(slotRef)).data())fail('already-exists','semantic-qa-fixture-already-used');
   }
   const budget=(await tx.get(budgetRef)).data()??{reservedMicroUSD:0,spentMicroUSD:0};
   const usageRefs=participants.map(p=>doc('semantic_analysis_usage/'+hash(p).slice(0,40)+'_'+date));
   const usage=await Promise.all(usageRefs.map(async ref=>(await tx.get(ref)).data()?.rooms??0));
   if(!reserve){tx.set(jobRef,{status:'unavailable'});return {state:'unavailable'};}
   if(usage.some(n=>n>=perUser)||budget.reservedMicroUSD+budget.spentMicroUSD+reserve>budgetCap){
    tx.set(jobRef,{status:'limit'});
    return {state:'limit'};
   }
   tx.set(budgetRef,{reservedMicroUSD:budget.reservedMicroUSD+reserve,spentMicroUSD:budget.spentMicroUSD});
   usageRefs.forEach((ref,i)=>tx.set(ref,{rooms:usage[i]+1,date,expiresAt:new Date(started+3*86400000)}));
   if(slotRef)tx.set(slotRef,{roomId,startedAtMs:started,calls:planned.calls.length,reserveMicroUSD:reserve});
   // Consume upload authorization before dispatch. No takeover after an ambiguous failure.
   tx.set(jobRef,{status:'running',startedAtMs:started});
   return {run:{source,aliases,planned,reserve,participants,slot,slotPath}};
  });
  if(!prepared.run)return prepared;
  const {source,aliases,planned,reserve,participants,slot,slotPath}=prepared.run;
  // QA smoke only: fewer parallel calls, stop sending after 3 consecutive failures, keep a
  // text-free receipt per call (status, HTTP code, finish reason, cost). Production is unchanged.
  const receipts=slotPath?[]:null;
  const options=slotPath?{concurrency:4,stopAfterConsecutiveFailures:SMOKE_STOP_AFTER,onCall:row=>receipts.push(row)}:{};
  let analysis=null;
  try{analysis=await analyze({source,planned,send,deadlineMs:started+deadlineMs,now,...options});}catch{/* terminal, never resend */}
  const spent=analysis?Math.max(analysis.costMicroUSD,0)+analysis.unknownReservedMicroUSD:reserve;
  return db.runTransaction(async tx=>{
   const budget=(await tx.get(budgetRef)).data()??{reservedMicroUSD:reserve,spentMicroUSD:0};
   let allowed=true;
   try{await admit(tx,uid,roomId);}catch(error){if(!(error instanceof SemanticError))throw error;allowed=false;}
   const results=aliases.map(alias=>{
    const own=analysis?.byOwner?.[alias];
    return allowed&&own&&own.failures<own.calls?{version:1,engine:ENGINE_VERSION,...own}:null;
   });
   tx.set(budgetRef,{reservedMicroUSD:Math.max(0,budget.reservedMicroUSD-reserve),spentMicroUSD:budget.spentMicroUSD+spent});
   const completedAtMs=now(),resultExpiresAtMs=completedAtMs+RESULT_TTL_MS;
   tx.set(jobRef,{status:results.some(Boolean)?'completed':'unavailable',completedAtMs,resultExpiresAtMs,
    resultDigests:results.map(result=>result?resultDigest(result):null)});
   if(slotPath){
    const rows=[...receipts].sort((a,b)=>a.index-b.index),count=o=>rows.filter(r=>r.outcome===o).length;
    rows.forEach(r=>tx.set(doc(slotPath+'/calls/'+String(r.index).padStart(4,'0')),r));
    tx.set(doc(slotPath),{completedAtMs:now(),planned:planned.calls.length,receipts:rows.length,ok:count('ok'),failed:count('failed'),
     notSent:rows.length-count('ok')-count('failed'),stoppedEarly:analysis?.stoppedEarly===true,analysisCompleted:Boolean(analysis),
     costMicroUSD:analysis?Math.max(analysis.costMicroUSD,0):null,unknownCostCalls:analysis?.unknownCost??null,
     chargedToBudgetMicroUSD:spent},{merge:true});
   }
   results.forEach((result,i)=>{if(result)tx.set(doc(resultPath(participants[i],roomId)),
    {status:'completed',engine:ENGINE_VERSION,result,expiresAt:new Date(resultExpiresAtMs)});});
   return results[slot]?{state:'completed',result:results[slot]}:{state:'unavailable'};
  });
 }
 return {handle,consent};
}
