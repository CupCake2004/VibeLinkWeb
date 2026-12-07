'use strict';
const {createHash}=require('node:crypto');
const {requireUid,requireId,requireParticipant,accountAllowed,fail}=require('./conversation.logic');
const {requireCurrentE2eeAuth}=require('./conversation.e2ee.authorization');
const {pilotAllowed}=require('./conversation.pilot');
const transport=require('./conversation.postanalysis.transport-v2');
const {VERSION,publicKey,snapshotDigest,sealDelivery}=require('./conversation.postanalysis.delivery');
const POLICY='postanalysis-external-consent-2',HISTORICAL_RESERVE=1004051,CAP=1010000;
function createPostanalysisService({db,getSecret,now=Date.now,send=transport.send,makePlan=transport.plan,historicalReserve=HISTORICAL_RESERVE,startedAtMs=null}){
 // Dependency-injected historical fixtures are server-side tests, never request fields.
 if(!Number.isSafeInteger(historicalReserve)||historicalReserve<0||historicalReserve>CAP)throw new Error('invalid-budget-floor');
 const ref=p=>db.doc(p),configRef=ref('postanalysis_control/config'),budgetRef=ref('postanalysis_control/qa_budget');
 const jobRef=id=>ref('postanalysis_jobs/'+createHash('sha256').update(id+'\0'+VERSION).digest('hex'));
 async function access(tx,uid,id,authTime,ended=true){
  const room=(await tx.get(ref('conversation_sessions/'+id))).data();requireParticipant(room,uid);
  if(room.productEncrypted===true)fail('permission-denied','product-analysis-is-device-only');
  if(room.participants.length!==2||new Set(room.participants).size!==2||room.encryptionMode!=='e2ee-v1'||(ended?room.status!=='ended':!['active','ended'].includes(room.status)))fail('failed-precondition','postanalysis-room-not-ended-e2ee');
  let authorizationExpiresAtMs=Infinity;
  for(const who of room.participants){
   if(!accountAllowed((await tx.get(ref('user_account_lifecycle/'+who))).data()))fail('permission-denied','account-inactive');
   for(const collection of ['conversation_v2_pilots','conversation_e2ee_pilots']){const pilot=(await tx.get(ref(collection+'/'+who))).data();if(!pilotAllowed(pilot,who,now()))fail('permission-denied','pilot-expired');authorizationExpiresAtMs=Math.min(authorizationExpiresAtMs,pilot.expiresAtMs);}
  }
  requireCurrentE2eeAuth((await tx.get(ref('conversation_e2ee_accounts/'+uid+'/devices/1'))).data(),authTime);return{...room,authorizationExpiresAtMs};
 }
 async function consent(tx,id,room){
  const c=(await tx.get(ref('postanalysis_consents/'+id))).data();
  if(c?.policy!==POLICY||!Number.isSafeInteger(c.revision)||c.revision<1||!room.participants.every(u=>c.grants?.[u]?.enabled===true&&Number.isSafeInteger(c.grants[u].expiresAtMs)&&c.grants[u].expiresAtMs>now()&&c.grants[u].expiresAtMs<=now()+1800000&&Number.isSafeInteger(c.grants[u].authTimeSec)&&c.grants[u].authTimeSec>0))fail('permission-denied','external-analysis-consent-required');
  const grants=room.participants.map(u=>c.grants[u]);
  try{grants.forEach(g=>publicKey(g.deliveryKey));}catch{fail('permission-denied','invalid-delivery-key');}
  if(!/^[a-f0-9]{64}$/.test(grants[0].snapshotDigest)||grants.some(g=>g.snapshotDigest!==grants[0].snapshotDigest))fail('failed-precondition','snapshot-not-corroborated');
  for(const uid of room.participants)requireCurrentE2eeAuth((await tx.get(ref('conversation_e2ee_accounts/'+uid+'/devices/1'))).data(),c.grants[uid].authTimeSec);
  return c;
 }
 function gate(config){if(config?.enabled!==true||config.allowRealTranscripts!==true||config.policy!==POLICY)fail('failed-precondition','postanalysis-disabled');}
 async function authorized(tx,uid,id,authTime,revision){
  const room=await access(tx,uid,id,authTime),c=await consent(tx,id,room);gate((await tx.get(configRef)).data());
  if(c.revision!==revision)fail('cancelled','analysis-revoked');return{room,c};
 }
 // Real Firestore listeners replace thirteen document reads every second.
 function watch(paths,ctrl){
  const stops=[],seen=new Map();let resolve,reject;const ready=new Promise((a,b)=>{resolve=a;reject=b;});
  const aborted=()=>reject(new Error('analysis-revoked'));ctrl.signal.addEventListener('abort',aborted,{once:true});
  for(const path of paths){const doc=ref(path);if(typeof doc.onSnapshot!=='function')fail('failed-precondition','revocation-watch-unavailable');
   stops.push(doc.onSnapshot(s=>{const value=JSON.stringify(s.data());if(seen.has(path)&&seen.get(path)!==value)ctrl.abort();seen.set(path,value);if(seen.size===paths.length)resolve();},()=>ctrl.abort()));}
  return{ready,stop:()=>{ctrl.signal.removeEventListener('abort',aborted);stops.forEach(stop=>stop());}};
 }
 return{async handle(request){
  const started=startedAtMs??now(),uid=requireUid(request.auth?.uid),authTime=request.auth?.token?.auth_time;
  if(!request.app)fail('unauthenticated','app-check-required');if(!Number.isSafeInteger(authTime)||authTime<1)fail('unauthenticated','auth-time-required');
  const data=request.data||{},id=requireId(data.roomId),jref=jobRef(id),cref=ref('postanalysis_consents/'+id);
  if(data.action==='consent')return db.runTransaction(async tx=>{
   const room=await access(tx,uid,id,authTime,false),old=(await tx.get(cref)).data(),job=(await tx.get(jref)).data();
   if(data.policy!==POLICY||typeof data.enabled!=='boolean')fail('invalid-argument','invalid-consent');
   if(data.enabled){if(!/^[a-f0-9]{64}$/.test(data.snapshotDigest))fail('invalid-argument','invalid-snapshot-digest');try{publicKey(data.deliveryKey);}catch{fail('invalid-argument','invalid-delivery-key');}}
   if(old&&old.policy===POLICY&&(!Number.isSafeInteger(old.revision)||old.revision>=Number.MAX_SAFE_INTEGER))fail('failed-precondition','invalid-consent-state');
   const revision=(old?.policy===POLICY?old.revision:0)+1,grants=old?.policy===POLICY?{...old.grants}:{};
   grants[uid]=data.enabled?{enabled:true,authTimeSec:authTime,expiresAtMs:now()+1800000,snapshotDigest:data.snapshotDigest,deliveryKey:data.deliveryKey}:{enabled:false,authTimeSec:authTime};
   tx.set(cref,{policy:POLICY,revision,grants});
   if(!data.enabled)tx.set(jref,{...(job||{uid,roomId:id,version:VERSION,participants:room.participants,reservedMicroUSD:0}),status:'revoked',cancelled:true,envelope:null});
   return{revision,enabled:data.enabled};
  });
  if(data.action==='cancel')return db.runTransaction(async tx=>{
   const room=await access(tx,uid,id,authTime,false),job=(await tx.get(jref)).data();
   // A tombstone exists even when cancellation wins the race with reservation.
   tx.set(jref,{...(job||{uid,roomId:id,version:VERSION,participants:room.participants,reservedMicroUSD:0}),cancelled:true,status:'cancelled',envelope:null});return{cancelled:true};
  });
  if(data.action==='status')return db.runTransaction(async tx=>{
   const room=await access(tx,uid,id,authTime),c=await consent(tx,id,room),job=(await tx.get(jref)).data();gate((await tx.get(configRef)).data());
   if(!job)return{version:VERSION,status:'not-started',consentRevision:c.revision};
   if(job.cancelled||job.consentRevision!==c.revision)return{version:VERSION,status:'cancelled'};
   if(job.status==='completed'&&job.deliveryExpiresAtMs>now())return{version:VERSION,status:'completed',consentRevision:c.revision,envelope:job.envelope.recipients[uid],metering:job.metering};
   return{version:VERSION,status:job.status==='reserved'&&job.expiresAtMs<=now()?'interrupted-cost-unknown':job.status,metering:job.metering||null};
  });
  if(data.action!=='analyse'||data.policy!==POLICY||!Number.isSafeInteger(data.consentRevision))fail('invalid-argument','invalid-analysis-command');
  const initial=await db.runTransaction(tx=>authorized(tx,uid,id,authTime,data.consentRevision));
  if(!Array.isArray(data.messages)||data.messages.length<2||data.messages.length>64||!['ro','en','mixed'].includes(data.language))fail('invalid-argument','invalid-analysis-input');
  const seen=new Set();for(const m of data.messages){
   if(!m||Object.keys(m).sort().join(',')!=='author,id,sentAtMs,text')fail('invalid-argument','invalid-message-fields');requireId(m.id);
   if(seen.has(m.id))fail('invalid-argument','duplicate-message-id');seen.add(m.id);
   if(!initial.room.participants.includes(m.author)||typeof m.text!=='string'||!m.text.trim()||m.text.length>4000||!Number.isSafeInteger(m.sentAtMs)||m.sentAtMs<1)fail('invalid-argument','invalid-message-content');
  }
  const digest=snapshotDigest(id,data.messages);if(digest!==initial.c.grants[uid].snapshotDigest)fail('permission-denied','snapshot-content-mismatch');
  const ordered=[...data.messages].sort((a,b)=>a.sentAtMs-b.sentAtMs||(a.id<b.id?-1:a.id>b.id?1:0)),role=new Map(initial.room.participants.map((u,i)=>[u,'P'+(i+1)]));
  const p=await makePlan({schemaVersion:1,id:'conversation',owner:role.get(uid),language:data.language,messages:ordered.map((m,i)=>({...m,id:'m'+String(i).padStart(4,'0'),author:role.get(m.author)}))});
  const secret=getSecret();if(!secret)fail('failed-precondition','deepinfra-secret-not-configured');
  const expiresAtMs=started+150000; // Includes authorization/planning; not 150s extra after reservation.
  await db.runTransaction(async tx=>{
   const {room,c}=await authorized(tx,uid,id,authTime,data.consentRevision),job=(await tx.get(jref)).data(),b=(await tx.get(budgetRef)).data();
   if(job)fail(job.cancelled?'cancelled':'already-exists',job.cancelled?'analysis-cancelled-before-start':'analysis-already-attempted-use-status');
   if(c.grants[uid].snapshotDigest!==digest||JSON.stringify(room.participants)!==JSON.stringify(initial.room.participants))fail('cancelled','snapshot-or-room-changed');
   if(expiresAtMs-now()<20000)fail('deadline-exceeded','analysis-deadline-before-start');
   if(b?.capMicroUSD!==CAP||!Number.isSafeInteger(p.reservedMicroUSD)||p.reservedMicroUSD<1||!Number.isSafeInteger(b.reservedMicroUSD)||b.reservedMicroUSD<historicalReserve||b.reservedMicroUSD+p.reservedMicroUSD>CAP)fail('resource-exhausted','analysis-budget-unavailable');
   tx.set(budgetRef,{...b,reservedMicroUSD:b.reservedMicroUSD+p.reservedMicroUSD});
   tx.set(jref,{uid,roomId:id,version:VERSION,participants:room.participants,consentRevision:c.revision,status:'reserved',cancelled:false,expiresAtMs,reservedMicroUSD:p.reservedMicroUSD});
  });
  const ctrl=new AbortController(),paths=['conversation_sessions/'+id,'postanalysis_consents/'+id,'postanalysis_control/config','postanalysis_jobs/'+jref.path.split('/').at(-1),...initial.room.participants.flatMap(u=>['user_account_lifecycle/'+u,'conversation_v2_pilots/'+u,'conversation_e2ee_pilots/'+u,'conversation_e2ee_accounts/'+u+'/devices/1'])];
  let stop=()=>{},metering=null;const deadline=setTimeout(()=>ctrl.abort(),Math.max(1,expiresAtMs-now()-10000));
  try{
   const watched=watch(paths,ctrl);stop=watched.stop;await watched.ready;
   await db.runTransaction(async tx=>{await authorized(tx,uid,id,authTime,data.consentRevision);const j=(await tx.get(jref)).data();if(j.cancelled)fail('cancelled','analysis-revoked');});
   const authorizationExpiry=Math.min(initial.room.authorizationExpiresAtMs,...initial.room.participants.map(u=>initial.c.grants[u].expiresAtMs));
   const result=await send(p,secret,{signal:ctrl.signal,timeoutMs:Math.min(120000,expiresAtMs-now()-15000,authorizationExpiry-now())});
   metering={usage:result.usage||null,costMicroUSD:result.costMicroUSD??null,timing:result.timing||null};
   if(ctrl.signal.aborted)fail('cancelled','analysis-revoked');
   const record={version:VERSION,status:'candidate-only',consentRevision:data.consentRevision,snapshotDigest:digest,sourceBinding:ordered.map(m=>m.id),participantRoles:Object.fromEntries(role),analysis:result.decoded,transport:metering,productScoresEnabled:false};
   const envelope=sealDelivery(record,id,data.consentRevision,Object.fromEntries(initial.room.participants.map(u=>[u,initial.c.grants[u].deliveryKey])));
   stop();stop=()=>{}; // Our completion write must not be mistaken for a revocation.
   await db.runTransaction(async tx=>{
    const {room}=await authorized(tx,uid,id,authTime,data.consentRevision),j=(await tx.get(jref)).data();
    if(ctrl.signal.aborted||j.cancelled||now()>=expiresAtMs||JSON.stringify(room.participants)!==JSON.stringify(initial.room.participants))fail('cancelled','analysis-revoked');
    tx.set(jref,{...j,status:'completed',metering,envelope,deliveryExpiresAtMs:now()+86400000});
   });
   return{version:VERSION,status:'completed',consentRevision:data.consentRevision,envelope:envelope.recipients[uid],metering};
  }catch(e){
   metering=e.metering||metering;
   await db.runTransaction(async tx=>{const j=(await tx.get(jref)).data(),b=(await tx.get(budgetRef)).data(),config=(await tx.get(configRef)).data();
    if(j){const extra=Math.max(0,(metering?.costMicroUSD||0)-j.reservedMicroUSD);
     if(extra){tx.set(budgetRef,{...b,reservedMicroUSD:b.reservedMicroUSD+extra});tx.set(configRef,{...config,enabled:false});}
     tx.set(jref,{...j,status:j.cancelled?j.status:'unavailable',envelope:null,metering:metering||null,costUnknown:metering?.costMicroUSD==null});}});throw e;
  }finally{clearTimeout(deadline);stop();}
 }};
}
module.exports={POLICY,VERSION,createPostanalysisService};
