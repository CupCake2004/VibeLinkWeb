import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {getToken} from './structural-cloud-ops.mjs';
import {createStructuralCloudServer} from './structural-cloud-serve.mjs';
import {RECIPROCITY_QA_MODE} from '../../../../frontend/app/structural-cloud-qa.mjs';

const root=fileURLToPath(new URL('../../../../',import.meta.url));
const dir=join(root,'output','private-evaluation');
const earlier=join(dir,'structural-qa-online-1','activation.json');
const local=join(dir,'reciprocity-qa-online-1'), journal=join(local,'activation.json');
const example=JSON.parse(await readFile(new URL('./structural-cloud-config.example.json',import.meta.url),'utf8'));
const {projectId:project,appId,messagingSenderId}=example.firebase;
assert.equal(project,'vibelink-structural-qa-7c92');
const pair=example.accounts.map(({uid})=>uid);
const [p1,p2]=pair;
const database=`projects/${project}/databases/(default)/documents`;
const fsUrl='https://firestore.googleapis.com/v1/'+database;
const listUsers=`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:batchGet?maxResults=3&fields=users(localId%2CemailVerified%2Cdisabled)%2CnextPageToken`;
const changeUser=`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:update?fields=localId`;
const getSdk=`https://firebase.googleapis.com/v1beta1/projects/${project}/webApps/${appId}/config`;
const getCheck=`https://firebaseappcheck.googleapis.com/v1/projects/${messagingSenderId}/apps/${appId}/recaptchaEnterpriseConfig`;
const getFn=`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/us-central1/functions/getConversationReciprocityPageV1`;
const rulesBase='https://firebaserules.googleapis.com/v1/';
const getRelease=rulesBase+`projects/${project}/releases/cloud.firestore`;
const v2=pair.map(uid=>'conversation_v2_pilots/'+uid), e2ee=pair.map(uid=>'conversation_e2ee_pilots/'+uid);
const control='conversation_analytics_rollout/v1_reciprocity', pilot='conversation_reciprocity_pilots/'+p1;
const controlPaths=[control,pilot], forbiddenPilot='conversation_reciprocity_pilots/'+p2;
const paths=[...v2,...e2ee,...controlPaths,forbiddenPilot];
const writable=new Set([...v2,...controlPaths].map(path=>database+'/'+path));
const histories=pair.map(uid=>fsUrl+`/conversation_memberships/${uid}/analysis_sources?pageSize=10&mask.fieldPaths=uid&mask.fieldPaths=roomId&mask.fieldPaths=status&mask.fieldPaths=endedAtMs&mask.fieldPaths=messageCount`);

const sval=(row,key)=>row?.fields?.[key]?.stringValue;
const bval=(row,key)=>row?.fields?.[key]?.booleanValue;
const ival=(row,key)=>Number(row?.fields?.[key]?.integerValue);
const field=(key,value)=>({[key]:typeof value==='boolean'?{booleanValue:value}:
  typeof value==='number'?{integerValue:String(value)}:{stringValue:value}});
const encode=data=>Object.assign({},...Object.entries(data).map(([key,value])=>field(key,value)));
const update=(path,fields,prior)=>({update:{name:database+'/'+path,fields},
  currentDocument:prior?{updateTime:prior.updateTime}:{exists:false}});
const profiles=async api=>{
  const users=await api(listUsers);
  assert(!users.nextPageToken&&users.users?.length===2&&pair.every(uid=>
    users.users.some(user=>user.localId===uid&&user.emailVerified===true)),'unexpected-qa-pair');
  return pair.map(uid=>users.users.find(user=>user.localId===uid));
};
const documents=async api=>Object.fromEntries(await Promise.all(paths.map(async path=>
  [path,await api(fsUrl+'/'+path)])));
const setDisabled=(api,localId,disableUser,now=Date.now())=>api(changeUser,{
  localId,disableUser,...(disableUser?{validSince:String(Math.floor(now/1000))}:{})
});
const commit=(api,writes)=>writes.length ? api(fsUrl+':commit',{writes}) : Promise.resolve();

export function cloudTransport(tokenForRequest,request=fetch){
 return async(url,body)=>{
  const knownDoc=paths.some(path=>url===fsUrl+'/'+path);
  if(body===undefined){
   const isRuleset=url.startsWith(rulesBase+`projects/${project}/rulesets/`)&&
     /^[a-zA-Z0-9-]+$/.test(url.split('/').at(-1));
   assert(knownDoc||[listUsers,getSdk,getCheck,getFn,getRelease,...histories].includes(url)||isRuleset,'url-outside-qa-scope');
  }else if(url===changeUser){
   assert(pair.includes(body.localId)&&typeof body.disableUser==='boolean'&&
     Object.keys(body).every(key=>['localId','disableUser','validSince'].includes(key))&&
     (!Object.hasOwn(body,'validSince')||(body.disableUser&&/^\d+$/.test(body.validSince))), 'auth-write-outside-qa-scope');
  }else{
   assert(url===fsUrl+':commit'&&body.writes?.every(write=>writable.has(write.update?.name)),'firestore-write-outside-qa-scope');
  }
  const res=await request(url,{method:body===undefined?'GET':'POST',redirect:'error',
    signal:AbortSignal.timeout(15_000),headers:{Authorization:'Bearer '+await tokenForRequest(),'Content-Type':'application/json'},
    ...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(knownDoc&&body===undefined&&res.status===404)return null;
  if(!res.ok)throw Error('reciprocity-qa-http-'+res.status);
  return res.json();
 };
}

export function activatePlan(doc,receipt){
 const fieldsFor=(path,uid)=>({...doc[path].fields,...encode({uid,enabled:true,expiresAtMs:receipt.expiresAtMs,
   reciprocityRolloutId:receipt.rolloutId})});
 assert(doc[control]===null&&doc[pilot]===null&&doc[forbiddenPilot]===null,'unexpected-reciprocity-state');
 for(const [i,uid] of pair.entries())for(const path of [v2[i],e2ee[i]])
   assert(sval(doc[path],'uid')===uid&&sval(doc[path],'trialId')===receipt.originalTrialId&&
     ival(doc[path],'schemaVersion')===1&&bval(doc[path],'enabled')===false,'old-structural-grants-not-closed');
 return [
  ...v2.map((path,i)=>update(path,fieldsFor(path,pair[i]),doc[path])),
  update(control,encode({schemaVersion:1,enabled:true,rolloutId:receipt.rolloutId}),null),
  update(pilot,encode({schemaVersion:1,uid:p1,enabled:true,rolloutId:receipt.rolloutId,expiresAtMs:receipt.expiresAtMs}),null),
 ];
}

export function closePlan(doc,receipt,onlyPilot=false){
 const changes=[];
 for(const path of onlyPilot?[pilot]:controlPaths){
  const row=doc[path];if(!row){if(onlyPilot)throw Error('pilot-grant-not-found');continue;}
  assert(sval(row,'rolloutId')===receipt.rolloutId&&(path!==pilot||sval(row,'uid')===p1),'foreign-reciprocity-pilot');
  if(bval(row,'enabled')!==false)changes.push(update(path,{...row.fields,...field('enabled',false)},row));
 }
 if(!onlyPilot)for(const path of v2){
  const row=doc[path], prior=receipt.baseline[path];
  if(isDeepStrictEqual(row?.fields,prior))continue;
  assert(row&&sval(row,'reciprocityRolloutId')===receipt.rolloutId&&
    isDeepStrictEqual({...prior,...encode({enabled:true,expiresAtMs:receipt.expiresAtMs,
      reciprocityRolloutId:receipt.rolloutId})},row.fields),'v2-grant-changed-do-not-overwrite');
  changes.push(update(path,prior,row));
 }
 return changes;
}

async function preflight(api,old){
 const [doc,owners,sdk,check,fn,release,...history]=await Promise.all([
  documents(api),profiles(api),api(getSdk),api(getCheck),api(getFn),api(getRelease),...histories.map(url=>api(url))]);
 assert(owners.every(user=>user.disabled===true),'qa-accounts-already-active');
 assert(fn.state==='ACTIVE'&&fn.buildConfig?.runtime==='nodejs22'&&fn.serviceConfig?.maxInstanceCount===1&&
   fn.serviceConfig?.timeoutSeconds===15&&!fn.serviceConfig.secretEnvironmentVariables?.length,'wrong-cloud-function');
 assert(/^projects\/[a-z0-9-]+\/rulesets\/[a-zA-Z0-9-]+$/.test(release.rulesetName),'invalid-rules-release');
 const source=(await api(rulesBase+`projects/${project}/rulesets/`+release.rulesetName.split('/').at(-1))).source;
 assert(source.files.length===1&&createHash('sha256').update(source.files[0].content).digest('hex')===
   '10125f1ba3e52cdfe2fc61fc672de57721d0b70faa38338224bc3aa4635b0188','qa-rules-changed');
 const rooms=history.map((response,i)=>{
  assert(!response.nextPageToken&&response.documents.length===3,'not-three-existing-rooms');
  return response.documents.map(row=>{
   const id=row.name.split('/').at(-1),end=ival(row,'endedAtMs');
   assert(sval(row,'uid')===pair[i]&&sval(row,'roomId')===id&&sval(row,'status')==='ended'&&Number.isSafeInteger(end),'invalid-receipt');
   return {id,end,count:ival(row,'messageCount')};
  }).sort((a,b)=>a.end-b.end||(a.id<b.id?-1:1));
 });
 assert.deepEqual(rooms[0],rooms[1]);assert.deepEqual(rooms[0].map(x=>x.count),[6,5,8]);
 const startsAtMs=Date.now(), expiresAtMs=startsAtMs+30*60_000;
 const receipt={project,rolloutId:'reciprocity-qa-'+randomUUID(),originalTrialId:old.trialId,startsAtMs,expiresAtMs,
  baseline:Object.fromEntries(v2.map(path=>[path,doc[path]?.fields]))};
 const config={...example,mode:RECIPROCITY_QA_MODE,trialId:old.trialId,startsAtMs,expiresAtMs,
  firebase:{...example.firebase,...sdk},appCheckSiteKey:check.siteKey};
 return {receipt,config,writes:activatePlan(doc,receipt)};
}

async function finish(api,receipt){
 const doc=await documents(api);
 const changes=closePlan(doc,receipt);
 const cleanup=await Promise.allSettled([commit(api,changes),...pair.map(uid=>setDisabled(api,uid,true))]);
 const [current,owners]=await Promise.all([documents(api),profiles(api)]);
 assert(cleanup.every(step=>step.status==='fulfilled')&&owners.every(user=>user.disabled===true)&&
   controlPaths.every(path=>!current[path]||bval(current[path],'enabled')===false)&&
   v2.every(path=>isDeepStrictEqual(current[path]?.fields,receipt.baseline[path]))&&
   e2ee.every(path=>bval(current[path],'enabled')===false)&&!current[forbiddenPilot],'cleanup-not-confirmed');
 console.log(JSON.stringify({state:'closed',accountsDisabled:2,v2Restored:2,e2eeDisabled:2,modelCalls:0}));
}

async function start(api,old){
 const {receipt,config,writes}=await preflight(api,old);
 const {server,appUrl}=createStructuralCloudServer(config);
 let pending=true, touched=false, aborted=false, timer, notify;
 const stop=new Promise(resolve=>{notify=resolve;});
 const onStop=()=>{aborted=true;notify();};
 const listener=createServer((req,res)=>{if(pending||aborted){res.statusCode=503;res.end('QA not active');}else server(req,res);});
 process.on('SIGINT',onStop);process.on('SIGTERM',onStop);
 if(process.platform==='win32')process.on('SIGBREAK',onStop);
 try {
  listener.listen(5542,'127.0.0.1');await once(listener,'listening');
  await mkdir(local,{recursive:true});
  await writeFile(journal,JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
  if(aborted)return;
  touched=true;
  await commit(api,writes);
  for(const uid of pair)await setDisabled(api,uid,false);
  const [doc,owners]=await Promise.all([documents(api),profiles(api)]);
  assert(owners.every(user=>user.disabled!==true)&&[...v2,...controlPaths].every(path=>bval(doc[path],'enabled')===true)&&
    [...v2,pilot].every(path=>ival(doc[path],'expiresAtMs')===receipt.expiresAtMs)&&
    controlPaths.every(path=>sval(doc[path],'rolloutId')===receipt.rolloutId)&&
    e2ee.every(path=>bval(doc[path],'enabled')===false)&&!doc[forbiddenPilot],'qa-activation-not-confirmed');
  if(aborted||Date.now()>=receipt.expiresAtMs)return;
  pending=false;
  console.log(JSON.stringify({state:'active',url:'http://127.0.0.1:5542'+appUrl,
    expiresAtBucharest:new Date(receipt.expiresAtMs).toLocaleString('ro-RO',{timeZone:'Europe/Bucharest'}),
    pilot:'P1',baseline:'P2',passwordsUnchanged:true,modelCalls:0}));
  timer=setTimeout(onStop,Math.max(0,receipt.expiresAtMs-Date.now()));
  await stop;
 }finally{
  clearTimeout(timer);
  if(listener.listening)await new Promise(resolve=>listener.close(resolve));
  try{if(touched)await finish(api,receipt);}
  finally{
   process.removeListener('SIGINT',onStop);process.removeListener('SIGTERM',onStop);
   if(process.platform==='win32')process.removeListener('SIGBREAK',onStop);
  }
 }
}

async function main(action){
 assert(['start','revoke-p1','stop','status'].includes(action),'unsupported-reciprocity-qa-action');
 const old=JSON.parse(await readFile(earlier,'utf8'));
 assert.equal(old.project,project);
 assert(/^[a-f0-9-]{36}$/.test(old.trialId),'invalid-original-trial-id');
 const api=cloudTransport(await getToken());
 if(action==='start')return start(api,old);
 const receipt=JSON.parse(await readFile(journal,'utf8'));
 assert(receipt.project===project&&receipt.originalTrialId===old.trialId&&
   /^reciprocity-qa-[a-f0-9-]{36}$/.test(receipt.rolloutId),'invalid-reciprocity-journal');
 if(action==='stop')return finish(api,receipt);
 const doc=await documents(api);
 if(action==='revoke-p1'){
  await commit(api,closePlan(doc,receipt,true));
  const p=await api(fsUrl+'/'+pilot);
  assert(bval(p,'enabled')===false&&sval(p,'rolloutId')===receipt.rolloutId,'p1-revocation-not-confirmed');
  console.log(JSON.stringify({state:'p1-revoked',sharedGateUnchanged:true,authUnchanged:true}));return;
 }
 const owners=await profiles(api);
 console.log(JSON.stringify({state:'observed',accountsDisabled:owners.map(u=>u.disabled===true),
  controlEnabled:bval(doc[control],'enabled')===true,p1PilotEnabled:bval(doc[pilot],'enabled')===true,
  p2HasPilot:!!doc[forbiddenPilot],v2Enabled:v2.map(path=>bval(doc[path],'enabled')===true),
  e2eeEnabled:e2ee.map(path=>bval(doc[path],'enabled')===true),expired:Date.now()>=receipt.expiresAtMs}));
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main(process.argv[2]).catch(error=>{
 console.error(/^[a-z][a-z0-9-]{1,120}$/.test(error?.message||'')?error.message:'reciprocity-qa-operation-failed');
 process.exitCode=1;
});
