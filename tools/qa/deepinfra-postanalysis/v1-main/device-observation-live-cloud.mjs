import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {getToken} from './structural-cloud-ops.mjs';
import {makeInvokerAdmin,hasPublicInvoker,policyFingerprint} from './verified-observations-invoker-lease.mjs';
import {PROJECT,APP_ID,accounts,TRIAL,OLD_CONTROL,RULES_SHA,WINDOW_MS,functions,PRIOR_CHAT_TRIAL,PRIOR_CHAT_EXPIRY} from './device-observation-live-scenario.mjs';
const require=createRequire(new URL('../../../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app'), {getAuth}=require('firebase-admin/auth');
const database='projects/'+PROJECT+'/databases/(default)/documents', base='https://firestore.googleapis.com/v1/'+database;
const grants=accounts.flatMap(({uid})=>['v2','e2ee'].map(kind=>({uid,path:`conversation_${kind}_pilots/${uid}`})));
const idShape=/^[A-Za-z0-9_-]{8,128}$/u;
const need=(value,code)=>{if(!value)throw Object.assign(Error(code),{code});};
const unwrap=v=>'integerValue' in v?Number(v.integerValue):'arrayValue' in v?(v.arrayValue.values??[]).map(unwrap):
  'mapValue' in v?Object.fromEntries(Object.entries(v.mapValue.fields??{}).map(([k,x])=>[k,unwrap(x)])):
  (v.stringValue??v.booleanValue??null);
const fieldMap=fields=>Object.fromEntries(Object.entries(fields??{}).map(([k,v])=>[k,unwrap(v)]));
const exact=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>b[k]===v);
function validDisabled(v,i){
 return Object.keys(v??{}).sort().join()==='enabled,expiresAtMs,schemaVersion,trialId,uid'&&
  v.schemaVersion===1&&v.uid===grants[i].uid&&v.enabled===false&&v.expiresAtMs===PRIOR_CHAT_EXPIRY&&
  v.trialId===PRIOR_CHAT_TRIAL;
}
function temporary(uid,expiresAtMs){return {uid,schemaVersion:1,enabled:true,trialId:TRIAL,expiresAtMs};}
export function deviceGrantWrites(previous,current,expiresAtMs,cleanup=false){
 need(Number.isSafeInteger(expiresAtMs)&&Array.isArray(previous)&&previous.length===grants.length&&
  previous.every(validDisabled)&&Array.isArray(current)&&current.length===grants.length,'device-qa-grant-receipt-invalid');
 return grants.flatMap(({path,uid},i)=>{
  const actual=current[i], old=previous[i], intended=temporary(uid,expiresAtMs);
  if(cleanup&&exact(actual?.value,old))return [];
  need(typeof actual?.updateTime==='string'&&(cleanup?exact(actual.value,intended):exact(actual.value,old)),
   'device-qa-grant-drift');
  const values=cleanup?old:intended;
  const fields=Object.fromEntries(Object.entries(values).map(([k,v])=>[k,typeof v==='boolean'?{booleanValue:v}:
   typeof v==='number'?{integerValue:String(v)}:{stringValue:v}]));
  return [{update:{name:database+'/'+path,fields},currentDocument:{updateTime:actual.updateTime}}];
 });
}
export async function connectDeviceLiveCloud(){
 need(!process.env.FIRESTORE_EMULATOR_HOST&&!process.env.FIREBASE_AUTH_EMULATOR_HOST,'unexpected-emulator-environment');
 const tokenFor=await getToken(), app=initializeApp({projectId:PROJECT,credential:{getAccessToken:async()=>({
  access_token:await tokenFor(),expires_in:300,
 })}},'device-observation-live-qa'),auth=getAuth(app);
 const wire=async(url,body)=>{
  const r=await fetch(url,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(12000),
   headers:{Authorization:'Bearer '+await tokenFor(),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  if(!body&&r.status===404)return null;
  need(r.ok,'device-qa-cloud-http-'+r.status);
  return r.json();
 };
 const query=(fields=[])=>fields.map(x=>'mask.fieldPaths='+x).join('&');
 const get=async(path,fields)=>{
  need(/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(path),'unsafe-firestore-path');
  const doc=await wire(base+'/'+path+(fields?'?'+query(fields):''));
  return doc?{updateTime:doc.updateTime,value:fieldMap(doc.fields)}:null;
 };
 const count=async path=>{
  const doc=await wire(base+'/'+path+'?pageSize=20&mask.fieldPaths=metadata_only_qa');
  need(doc&&!doc.nextPageToken,'device-qa-inventory-limit');
  return doc.documents?.length??0;
 };
 const getGrants=()=>Promise.all(grants.map(({path})=>get(path)));
 const assertEndpointClosed=async()=>{
  const [old,policy]=await Promise.all([get(OLD_CONTROL,['enabled']),makeInvokerAdmin({tokenFor}).getPolicy()]);
  need(old?.value.enabled===false&&!hasPublicInvoker(policy)&&
   policyFingerprint(policy)==='be773cd0b602239274822eecdf30a5955c13d89510ff813898d4933224cdb25d','old-observation-endpoint-not-closed');
  return true;
 };
 const preflight=async()=>{
  const metadata=`https://cloudfunctions.googleapis.com/v2/projects/${PROJECT}/locations/us-central1/functions/`;
  const [owners,prev,release,sdk,attestation,closed,members,devices]=await Promise.all([
   auth.listUsers(5),getGrants(),wire('https://firebaserules.googleapis.com/v1/projects/'+PROJECT+'/releases/cloud.firestore'),
   wire(`https://firebase.googleapis.com/v1beta1/projects/${PROJECT}/webApps/${APP_ID}/config`),
   wire(`https://firebaseappcheck.googleapis.com/v1/projects/825874147388/apps/${APP_ID}/recaptchaEnterpriseConfig`),
   assertEndpointClosed(),Promise.all(accounts.map(({uid})=>get('conversation_memberships/'+uid,['status']))),
   Promise.all(accounts.map(({uid})=>get('conversation_e2ee_accounts/'+uid+'/devices/1',['registered','enabled']))),
  ]);
  need(owners.users.length===4&&!owners.pageToken&&owners.users.every(u=>u.disabled===true)&&
   accounts.every(a=>owners.users.some(u=>u.uid===a.uid&&u.email===a.email&&u.emailVerified===true)),'device-qa-auth-roster-drift');
  need(prev.every((r,i)=>r?.updateTime&&validDisabled(r.value,i))&&members.every(m=>m?.value.status==='ended'),
   'device-qa-grants-or-membership-not-closed');
  need(devices.every(d=>d?.value.registered===true&&d.value.enabled===true),'structural-qa-devices-not-ready');
  need(new RegExp('^projects/'+PROJECT+'/rulesets/[a-zA-Z0-9-]+$').test(release?.rulesetName??''),'device-qa-unknown-ruleset');
  const rules=await wire('https://firebaserules.googleapis.com/v1/'+release.rulesetName);
  need(rules?.source?.files?.length===1&&createHash('sha256').update(rules.source.files[0].content).digest('hex')===RULES_SHA,
   'device-qa-rules-drift');
  const listed=await Promise.all(functions.map(name=>wire(metadata+name+'?fields=state')));
  need(listed.every(r=>r?.state==='ACTIVE')&&sdk?.projectId===PROJECT&&sdk.appId===APP_ID&&attestation?.siteKey,
   'device-qa-client-or-functions-not-ready');
  const {projectId,appId,apiKey,authDomain,messagingSenderId,storageBucket}=sdk;
  return {firebase:{projectId,appId,apiKey,authDomain,messagingSenderId,storageBucket},siteKey:attestation.siteKey,
   previous:prev.map(r=>r.value),evidence:{project:PROJECT,rulesSha256:RULES_SHA,functionsActive:listed.length,
    accountCount:owners.users.length,syntheticAccountsDisabled:2,disabledGrants:4,previousMembershipsEnded:true,existingDevicesEnabled:2,
    oldEndpointClosed:closed}};
 };
 const activateGrants=async(before,expiresAtMs)=>{
  const writes=deviceGrantWrites(before,await getGrants(),expiresAtMs);
  await wire(base+':commit',{writes});
  need((await getGrants()).every(({value},i)=>exact(value,temporary(grants[i].uid,expiresAtMs))),'device-qa-grants-not-confirmed');
 };
 const enable=async(role,password)=>{
  const target=accounts.find(a=>a.role===role);
  need(target&&typeof password==='string'&&/^[a-zA-Z0-9_-]{24,64}$/.test(password),'device-qa-account-scope');
  const before=await auth.getUser(target.uid);
  need(before.disabled&&before.email===target.email&&before.emailVerified,'device-qa-identity-drift');
  const current=await auth.updateUser(target.uid,{password,disabled:false});
  need(current.disabled===false&&current.uid===target.uid,'device-qa-account-not-enabled');
  return {email:target.email,password};
 };
 const close=async receipt=>{
  need(receipt?.project===PROJECT&&receipt.trial===TRIAL&&receipt.expiresAtMs-receipt.startsAtMs===WINDOW_MS,
   'device-qa-cleanup-receipt-invalid');
  const databaseRollback=(async()=>{
   const writes=deviceGrantWrites(receipt.previous,await getGrants(),receipt.expiresAtMs,true);
   if(writes.length)await wire(base+':commit',{writes});
   return (await getGrants()).every(({value},i)=>exact(value,receipt.previous[i]));
  })();
  const identityRollbacks=accounts.map(async a=>{
   const user=await auth.getUser(a.uid);
   need(user.email===a.email&&user.emailVerified,'device-qa-account-drift');
   if(!user.disabled)await auth.updateUser(a.uid,{disabled:true});
   const checkedAfter=Date.now()-7000;
   await auth.revokeRefreshTokens(a.uid);
   const checked=await auth.getUser(a.uid);
   return checked.disabled&&Date.parse(checked.tokensValidAfterTime)>=checkedAfter;
  });
  const done=await Promise.allSettled([databaseRollback,...identityRollbacks,assertEndpointClosed()]);
  const flags=done.map(r=>r.status==='fulfilled'&&r.value===true);
  return {confirmed:flags.every(Boolean),grantsRestored:flags[0],accountsAndSessionsRevoked:flags.slice(1,3),oldEndpointClosed:flags[3]};
 };
 const room=async(roomId,config,status)=>{
  need(idShape.test(roomId),'device-qa-invalid-room');
  const path='conversation_sessions/'+roomId;
  const r=(await get(path,['participants','status','mode','encryptionMode','startedAtMs','endedAtMs','messageCount','encryptedMessageCount','contentRevision']))?.value;
  need(r?.status===status&&r.mode==='anonymous'&&r.encryptionMode==='e2ee-v1'&&r.participants?.length===2&&
   accounts.every(x=>r.participants.includes(x.uid))&&r.startedAtMs>=config.startsAtMs&&r.startedAtMs<config.expiresAtMs,
   'device-qa-room-mismatch');
  if(status==='active'){need(r.messageCount===0,'device-qa-room-already-used');return true;}
  need(Number.isSafeInteger(r.endedAtMs)&&r.endedAtMs>=r.startedAtMs&&r.endedAtMs<config.expiresAtMs&&
   r.messageCount===2&&r.encryptedMessageCount===2&&r.contentRevision===2,'device-qa-encrypted-count-not-two');
  const [event,plaintext,mailbox,operations,...receipts]=await Promise.all([
   get(path+'/events/session_ended',['type']),count(path+'/messages'),count(path+'/e2ee_envelopes'),count(path+'/e2ee_send_operations'),
   ...accounts.map(({uid})=>get('conversation_memberships/'+uid+'/analysis_sources/'+roomId,['uid','status','messageCount','contentRevision'])),
  ]);
  need(event?.value.type==='session_ended'&&plaintext===0&&mailbox===0&&operations===2&&
   receipts.every((x,i)=>x?.value.uid===accounts[i].uid&&x.value.status==='ended'&&x.value.messageCount===2&&x.value.contentRevision===2),
   'device-qa-server-retention-unconfirmed');
  return {ended:true,encryptedMessageCount:2,plaintextDocuments:plaintext,remainingEnvelopes:mailbox,sendOperations:operations,receipts:2};
 };
 return {preflight,activateGrants,enable,close,room,dispose:()=>deleteApp(app)};
}
