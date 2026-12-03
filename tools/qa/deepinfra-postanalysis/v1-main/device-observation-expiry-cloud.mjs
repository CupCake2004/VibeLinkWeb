import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {getToken} from './structural-cloud-ops.mjs';
import {hasPublicInvoker,makeInvokerAdmin,policyFingerprint} from './verified-observations-invoker-lease.mjs';
import {PROJECT,APP_ID,accounts,cloudOrigin,OLD_CONTROL,RULES_SHA,TRIAL,
 PRIOR_CHAT_TRIAL,PRIOR_CHAT_EXPIRY,WINDOW_MS} from './device-observation-live-scenario.mjs';

const require=createRequire(new URL('../../../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app'),{getAuth}=require('firebase-admin/auth');
const ref='projects/'+PROJECT+'/databases/(default)/documents';
const base='https://firestore.googleapis.com/v1/'+ref;
const uids=accounts.map(a=>a.uid), P1=accounts[0];
const paths=accounts.flatMap(({uid})=>['v2','e2ee'].map(kind=>'conversation_'+kind+'_pilots/'+uid));
const oldGrant=uid=>({schemaVersion:1,uid,enabled:false,trialId:PRIOR_CHAT_TRIAL,expiresAtMs:PRIOR_CHAT_EXPIRY});
const baseline=accounts.flatMap(({uid})=>[oldGrant(uid),oldGrant(uid)]);
export const RESUME_URL=cloudOrigin+'/resumeConversationV2';
export const LEASE_MS=5*60_000, SETTLEMENT='device-observation-expiry-only-1';
const enabled=expiresAtMs=>({...oldGrant(P1.uid),enabled:true,trialId:SETTLEMENT,expiresAtMs});
const idPattern=/^[A-Za-z0-9_-]{8,128}$/;
const equal=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>b[k]===v);
export const need=(value,code)=>{if(!value)throw Object.assign(Error(code),{code});};
const fields=['status','mode','encryptionMode','participants','startedAtMs','endsAtMs','endedAtMs','endReason',
 'messageCount','encryptedMessageCount','contentRevision'];
const eventPath=id=>'conversation_sessions/'+id+'/events/session_ended';
const receiptPath=(uid,id)=>'conversation_memberships/'+uid+'/analysis_sources/'+id;

export function selectExpiredRoom({prior,members,room,now=Date.now()}){
 const id=members?.[0]?.roomId;
 need(idPattern.test(id??'')&&members?.length===2&&members.every(m=>m?.roomId===id&&m.status===room?.status)&&
  ['active','ended'].includes(room?.status),'expiry-membership-mismatch');
 need(prior?.project===PROJECT&&prior.trial===TRIAL&&prior.expiresAtMs-prior.startsAtMs===WINDOW_MS&&
  room.mode==='anonymous'&&room.encryptionMode==='e2ee-v1'&&room.participants?.length===2&&uids.every(uid=>room.participants.includes(uid))&&
  room.startedAtMs>=prior.startsAtMs&&room.startedAtMs<prior.expiresAtMs&&
  Number.isSafeInteger(room.endsAtMs)&&room.endsAtMs>room.startedAtMs&&room.endsAtMs<=now&&room.endsAtMs<=prior.expiresAtMs&&
  room.messageCount===2&&room.encryptedMessageCount===2&&room.contentRevision===2,
  'expiry-room-outside-closed-trial');
 return {id,expiresAtMs:room.endsAtMs,status:room.status,contentRevision:room.contentRevision};
}

export function verifySettlement(target,room,members,event,receipts){
 return members?.length===2&&members.every(m=>m?.roomId===target.id&&m.status==='ended')&&
  room?.status==='ended'&&room.endReason==='expired'&&room.endedAtMs===target.expiresAtMs&&
  room.contentRevision===target.contentRevision&&room.messageCount===2&&room.encryptedMessageCount===2&&
  room.encryptionMode==='e2ee-v1'&&room.participants?.length===2&&uids.every(uid=>room.participants.includes(uid))&&
  event?.type==='session_ended'&&event.endedAtMs===target.expiresAtMs&&event.endReason==='expired'&&
  receipts?.length===2&&receipts.every((r,i)=>r?.uid===uids[i]&&r.status==='ended'&&r.endedAtMs===target.expiresAtMs&&
   r.messageCount===2&&r.contentRevision===target.contentRevision);
}

const unwrap=v=>'integerValue'in v?Number(v.integerValue):'arrayValue'in v?(v.arrayValue.values??[]).map(unwrap):
 v.stringValue??v.booleanValue??null;
export async function connectExpiryCloud(){
 need(!process.env.FIRESTORE_EMULATOR_HOST&&!process.env.FIREBASE_AUTH_EMULATOR_HOST,'unexpected-emulator-environment');
 const tokenFor=await getToken();
 const app=initializeApp({projectId:PROJECT,credential:{getAccessToken:async()=>({access_token:await tokenFor(),expires_in:300})}},SETTLEMENT);
 const auth=getAuth(app);
 const wire=async(url,body)=>{
  const response=await fetch(url,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(12000),
   headers:{Authorization:'Bearer '+await tokenFor(),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  if(!body&&response.status===404)return null;
  need(response.ok,'expiry-qa-http-'+response.status);return response.json();
 };
 const get=async(path,keys=[])=>{
  need(/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/i.test(path),'expiry-qa-invalid-doc');
  const qs=new URLSearchParams(keys.map(key=>['mask.fieldPaths',key]));
  const doc=await wire(base+'/'+path+(keys.length?'?'+qs:''));
  return doc?{updateTime:doc.updateTime,value:Object.fromEntries(Object.entries(doc.fields??{}).map(([k,v])=>[k,unwrap(v)]))}:null;
 };
 const grants=()=>Promise.all(paths.map(path=>get(path)));
 const members=()=>Promise.all(uids.map(uid=>get('conversation_memberships/'+uid,['roomId','status']).then(r=>r?.value)));
 const verify=async target=>{
  const [room,participants,event,...receipts]=await Promise.all([
   get('conversation_sessions/'+target.id,fields),members(),get(eventPath(target.id),['type','endedAtMs','endReason']),
   ...uids.map(uid=>get(receiptPath(uid,target.id),['uid','status','endedAtMs','messageCount','contentRevision'])),
  ]);
  return verifySettlement(target,room?.value,participants,event?.value,receipts.map(r=>r?.value))===true;
 };
 const verifyOldEndpoint=async()=>{
  const [control,policy]=await Promise.all([get(OLD_CONTROL,['enabled']),makeInvokerAdmin({tokenFor}).getPolicy()]);
  need(control?.value.enabled===false&&!hasPublicInvoker(policy)&&
   policyFingerprint(policy)==='be773cd0b602239274822eecdf30a5955c13d89510ff813898d4933224cdb25d','old-observation-endpoint-not-closed');
 };
 const preflight=async prior=>{
  const [gr,all,rows,release,fn,web,check]=await Promise.all([
   grants(),auth.listUsers(5),members(),wire('https://firebaserules.googleapis.com/v1/projects/'+PROJECT+'/releases/cloud.firestore'),
   wire('https://cloudfunctions.googleapis.com/v2/projects/'+PROJECT+'/locations/us-central1/functions/resumeConversationV2?fields=state,url'),
   wire('https://firebase.googleapis.com/v1beta1/projects/'+PROJECT+'/webApps/'+APP_ID+'/config'),
   wire('https://firebaseappcheck.googleapis.com/v1/projects/825874147388/apps/'+APP_ID+'/recaptchaEnterpriseConfig'),
   verifyOldEndpoint(),
  ]);
  need(gr.every((row,i)=>equal(row?.value,baseline[i])),'expiry-qa-grant-drift');
  need(all.users.length===4&&!all.pageToken&&all.users.every(u=>u.disabled===true)&&
   accounts.every(a=>all.users.some(u=>u.uid===a.uid&&u.email===a.email&&u.emailVerified===true)),'expiry-qa-roster-drift');
  need(new RegExp('^projects/'+PROJECT+'/rulesets/[a-zA-Z0-9-]+$').test(release?.rulesetName??''),'expiry-qa-rules-drift');
  const rules=await wire('https://firebaserules.googleapis.com/v1/'+release.rulesetName);
  need(rules?.source?.files?.length===1&&createHash('sha256').update(rules.source.files[0].content).digest('hex')===RULES_SHA,
   'expiry-qa-rules-drift');
  need(fn?.state==='ACTIVE'&&fn.url===RESUME_URL&&web?.projectId===PROJECT&&web.appId===APP_ID&&
   typeof check?.siteKey==='string'&&check.siteKey.length>0,'expiry-qa-target-not-ready');
  need(idPattern.test(rows[0]?.roomId??''),'expiry-qa-missing-bound-room');
  const room=(await get('conversation_sessions/'+rows[0].roomId,fields))?.value;
  const target=selectExpiredRoom({prior,members:rows,room});
  if(target.status==='ended')need(await verify(target),'expiry-terminal-proof-missing');
  else{
   const terminal=await Promise.all([get(eventPath(target.id),['type']),...uids.map(uid=>get(receiptPath(uid,target.id),['status']))]);
   need(terminal.every(x=>x===null),'expiry-active-room-has-terminal-data');
  }
  const {projectId,appId,apiKey,authDomain,messagingSenderId,storageBucket}=web;
  return {target,firebase:{projectId,appId,apiKey,authDomain,messagingSenderId,storageBucket},siteKey:check.siteKey};
 };
 // Both directions are one CAS for the existing, exact P1 V2 document.
 const replaceGrant=async(previous,next)=>{
  need(typeof previous?.updateTime==='string','expiry-qa-grant-missing');
  const value=Object.fromEntries(Object.entries(next).map(([k,v])=>[k,typeof v==='number'?{integerValue:String(v)}:
   typeof v==='boolean'?{booleanValue:v}:{stringValue:v}]));
  await wire(base+':commit',{writes:[{update:{name:ref+'/'+paths[0],fields:value},currentDocument:{updateTime:previous.updateTime}}]});
 };
 const activate=async({prior,target,expiresAtMs},password)=>{
  need(Date.now()+25000<expiresAtMs,'expiry-qa-window-too-short');
  const [r,m,gr,u]=await Promise.all([get('conversation_sessions/'+target.id,fields),members(),grants(),auth.getUser(P1.uid)]);
  const current=selectExpiredRoom({prior,members:m,room:r?.value});
  need(current.id===target.id&&current.expiresAtMs===target.expiresAtMs&&current.status==='active','expiry-qa-room-changed-before-call');
  need(gr.every((row,i)=>equal(row?.value,baseline[i]))&&u.disabled&&u.email===P1.email&&u.emailVerified,
   'expiry-qa-access-drift');
  await replaceGrant(gr[0],enabled(expiresAtMs));
  need(Date.now()+15000<expiresAtMs,'expiry-qa-window-too-short');
  const opened=await auth.updateUser(P1.uid,{password,disabled:false});
  need(opened.uid===P1.uid&&!opened.disabled,'expiry-qa-account-not-enabled');
  return {email:P1.email,password};
 };
 const close=async({expiresAtMs})=>{
  // The user is disabled even if restoring the grant encounters drift.
  const [grant,account,endpoint]=await Promise.allSettled([
   (async()=>{
    const [row]=await grants();
    if(!equal(row?.value,baseline[0])){
     need(equal(row?.value,enabled(expiresAtMs)),'expiry-qa-cleanup-grant-drift');
     await replaceGrant(row,baseline[0]);
    }
    return (await grants()).every((r,i)=>equal(r?.value,baseline[i]));
   })(),
   (async()=>{
    const u=await auth.getUser(P1.uid);need(u.email===P1.email&&u.emailVerified,'expiry-qa-account-drift');
    if(!u.disabled)await auth.updateUser(P1.uid,{disabled:true});
    const after=Date.now()-7000;
    await auth.revokeRefreshTokens(P1.uid);
    const current=await auth.getUser(P1.uid);
    const peer=await auth.getUser(accounts[1].uid);
    return current.disabled&&peer.disabled&&Date.parse(current.tokensValidAfterTime)>=after;
   })(),
   verifyOldEndpoint().then(()=>true),
  ]);
  const flag=x=>x.status==='fulfilled'&&x.value===true;
  return {confirmed:[grant,account,endpoint].every(flag),grantsRestored:flag(grant),
   p1DisabledAndRevoked:flag(account),oldEndpointClosed:flag(endpoint)};
 };
 return {preflight,verify,activate,close,dispose:()=>deleteApp(app)};
}
