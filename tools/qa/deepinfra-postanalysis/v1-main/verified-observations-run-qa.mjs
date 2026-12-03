import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createStructuralCloudServer} from './structural-cloud-serve.mjs';
import {getToken} from './structural-cloud-ops.mjs';
import {demonstratedFixtures} from './demonstrated-fixtures.mjs';
import {APP_ID,CONTROL,PAIR,PROJECT,TRIAL} from './verified-observations-cloud-candidate.mjs';
import {exercise} from './verified-observations-run-browser.mjs';
import {createAttendedObservationTrial} from './verified-observations-attended.mjs';
import {deployedTarget,verifyDeployedObservations} from './verified-observations-deployed-proof.mjs';
import {confirmRerunCarryover,inspectRerunCarryover} from './verified-observations-rerun-history.mjs';
import {checkQaCors,enableInvoker,hasPublicInvoker,invokerMember,invokerRole,makeInvokerAdmin,policyFingerprint,restoreInvoker}
 from './verified-observations-invoker-lease.mjs';

const root=fileURLToPath(new URL('../../../../',import.meta.url));
const artifact=join(root,'output/private-evaluation/verified-observations-firebase-qa-standalone-01');
const invokerFinish=['--run-invoker-finish','--preflight-invoker-finish','--close-invoker-finish','--watchdog-invoker-finish'].includes(process.argv[2]);
const invokerRerun=invokerFinish||['--run-invoker-rerun','--preflight-invoker-rerun','--close-invoker-rerun','--watchdog-invoker-rerun'].includes(process.argv[2]);
const invokerProof=invokerRerun||['--run-invoker-proof','--preflight-invoker-proof','--close-invoker-proof','--watchdog-invoker-proof'].includes(process.argv[2]);
const reopenProof=['--reopen-resume-proof','--close-reopened-resume-proof'].includes(process.argv[2]);
const resumeProbe=invokerProof||reopenProof||['--run-resume-proof','--preflight-resume-proof','--close-resume-proof'].includes(process.argv[2]);
const codexPair=resumeProbe||['--attended-codex','--preflight-codex','--close-codex'].includes(process.argv[2]);
const attended=codexPair||['--attended','--preflight-attended','--close-attended'].includes(process.argv[2]);
const runDir=join(artifact,invokerFinish?'qa-run-8-invoker-finish':invokerRerun?'qa-run-7-invoker-rerun':invokerProof?'qa-run-6-invoker-proof':reopenProof?'qa-run-5-resume-proof':resumeProbe?'qa-run-4-resume-proof':codexPair?'qa-run-3-codex-pair':attended?'qa-run-2-attended':'qa-run-1');
const manifestSha='b093859624962bf801eb035ff5c88286888ebc84cc424dd19f2f3791d855e657';
const endpoint='getVerifiedConversationObservationsQaV1';
const mode='isolated-firebase-verified-observations-qa';
const identities=Object.entries(PAIR).map(([role,uid])=>({role,uid,email:`qa.observation.${role.toLowerCase()}@vibelink-structural-qa.example`}));
const old=['qa-structural-p1-7c92','qa-structural-p2-7c92'];
const sources=uid=>`conversation_memberships/${uid}/analysis_sources`;
const docs=Object.values(PAIR).flatMap(uid=>['v2','e2ee'].map(family=>({uid,path:`conversation_${family}_pilots/${uid}`})));
const fixtureIds=demonstratedFixtures().map(x=>x.source.id);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const req=createRequire(new URL('../../../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=req('firebase-admin/app');
const {getAuth}=req('firebase-admin/auth');
const knownError=e=>typeof e?.code==='string'&&/^[a-zA-Z0-9/_-]{1,100}$/.test(e.code)?e.code:null;
const assertStep=(condition,code)=>{if(!condition)throw Object.assign(Error(code),{code});};
const proof=async (name,value)=>writeFile(join(runDir,name),JSON.stringify(value,null,2)+'\n',{flag:'wx'});
const proofExists=async name=>readFile(join(runDir,name)).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});

const roomIdPattern=/^[a-zA-Z0-9_-]{8,128}$/;
const orderedBindings=(value,count)=>{
 const map=value?.physicalRoomIdsByFixture;
 if(!map||typeof map!=='object'||Array.isArray(map)||Object.keys(map).length!==count)return null;
 const ids=fixtureIds.slice(0,count).map(key=>map[key]);
 return ids.every(id=>typeof id==='string'&&roomIdPattern.test(id))&&new Set(ids).size===ids.length?ids:null;
};
const accessBody=(row,index)=>index===0?
 {schemaVersion:1,trialId:TRIAL,enabled:false,expiresAtMs:row.expiresAtMs,startsAtMs:row.startsAtMs,
  accountsByRole:PAIR,physicalRoomIdsByFixture:Object.fromEntries(fixtureIds.map(k=>[k,row.physicalRoomIdsByFixture[k]]))}:
 {schemaVersion:1,trialId:TRIAL,enabled:false,expiresAtMs:row.expiresAtMs,uid:docs[index-1].uid};
const validDisabled=(row,i)=>row?.schemaVersion===1&&row.trialId===TRIAL&&row.enabled===false&&
 Number.isSafeInteger(row.expiresAtMs)&&(i===0?Number.isSafeInteger(row.startsAtMs)&&row.startsAtMs<row.expiresAtMs&&
 orderedBindings(row,3)&&Object.keys(row.accountsByRole??{}).length===2&&Object.entries(PAIR).every(([r,u])=>row.accountsByRole?.[r]===u):
 row.uid===docs[i-1].uid);

async function photographOldRooms(db,ids,cutoff,counts=demonstratedFixtures().map(x=>x.source.messages.length)){
 const rows=await Promise.all(ids.map(async(id,i)=>{
  const [room,event,...receipts]=await Promise.all([
   db.get('conversation_sessions/'+id,['status','encryptionMode','participants','messageCount','contentRevision','endedAtMs']),
   db.get('conversation_sessions/'+id+'/events/session_ended',['type']),
   ...identities.map(({uid})=>db.get(sources(uid)+'/'+id,['uid','status','endedAtMs','messageCount','contentRevision'])),
  ]);
  const v=room?.value;
  assertStep(v?.status==='ended'&&v.encryptionMode==='e2ee-v1'&&v.participants?.length===2&&
   Object.values(PAIR).every(uid=>v.participants.includes(uid))&&v.messageCount===counts[i]&&
   Number.isSafeInteger(v.endedAtMs)&&v.endedAtMs<cutoff&&event?.value.type==='session_ended'&&receipts.every((r,j)=>
    r?.value.uid===identities[j].uid&&r.value.status==='ended'&&r.value.messageCount===v.messageCount&&
    r.value.contentRevision===v.contentRevision&&r.value.endedAtMs===v.endedAtMs),'prior-room-or-receipt-mismatch');
  return [room,event,...receipts].map(r=>[r.id,r.updateTime]);
 }));
 return sha(JSON.stringify(rows)); // No IDs, timestamps or room fields are copied to the result.
}

async function loadAdmin(){
 assertStep(!process.env.FIRESTORE_EMULATOR_HOST&&!process.env.FIREBASE_AUTH_EMULATOR_HOST,'unexpected-emulator-config');
 const tokenFor=await getToken();
 const app=initializeApp({projectId:PROJECT,credential:{getAccessToken:async()=>({access_token:await tokenFor(),expires_in:300})}},'verified-observations-cloud-qa');
 const auth=getAuth(app);
 async function metadata(url,{binary=false,maxBytes=0}={}){
  const r=await fetch(url,{method:'GET',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+await tokenFor()}});
  assertStep(r.ok,'cloud-inspection-http-'+r.status);
  if(!binary)return r.json();
  const size=Number(r.headers.get('content-length'));
  assertStep(size>0&&size<=maxBytes,'published-proof-download-size-unverified');
  const b=Buffer.from(await r.arrayBuffer());
  assertStep(b.length===size,'published-proof-download-size-mismatch');return b;
 }
 // Firestore Admin only accepts ADC/service-account credentials; use the
 // documented Firestore REST API with the already authorised CLI identity.
 // The write surface is restricted to the trial and four new grants.
 const database=`projects/${PROJECT}/databases/(default)/documents`;
 const base=`https://firestore.googleapis.com/v1/${database}`;
 const writable=new Set([CONTROL,...docs.map(d=>d.path)]);
 const fieldValue=value=>value===null?{nullValue:null}:typeof value==='string'?{stringValue:value}:
  typeof value==='boolean'?{booleanValue:value}:Number.isSafeInteger(value)?{integerValue:String(value)}:
  Array.isArray(value)?{arrayValue:{values:value.map(fieldValue)}}:{mapValue:{fields:encode(value)}};
 const encode=value=>Object.fromEntries(Object.entries(value).map(([k,v])=>[k,fieldValue(v)]));
 const unwrap=value=>'stringValue' in value?value.stringValue:'booleanValue' in value?value.booleanValue:
  'integerValue' in value?Number(value.integerValue):'arrayValue' in value?(value.arrayValue.values??[]).map(unwrap):
  'mapValue' in value?decode(value.mapValue.fields):null;
 const decode=fields=>Object.fromEntries(Object.entries(fields??{}).map(([k,v])=>[k,unwrap(v)]));
 const row=d=>({...d,id:d.name.split('/').at(-1),value:decode(d.fields)});
 const mask=(fields)=>fields.map(f=>'mask.fieldPaths='+encodeURIComponent(f)).join('&');
 async function fs(path,{fields=[],list=false,write}={}){
  assertStep(path===''&&write||/^(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+$/.test(path),'invalid-firestore-path');
  const url=write?base+':commit':`${base}/${path}?${[list?'pageSize=20':'',mask(fields)].filter(Boolean).join('&')}`;
  const r=await fetch(url,{method:write?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(12000),
   headers:{Authorization:'Bearer '+await tokenFor(),'Content-Type':'application/json'},...(write?{body:JSON.stringify(write)}:{})});
  if(!list&&!write&&r.status===404)return null;
  assertStep(r.ok,'firestore-http-'+r.status);
  const data=await r.json();
  if(write)return;
  if(!list)return row(data);
  assertStep(!data.nextPageToken,'inventory-page-limit');return (data.documents??[]).map(row);
 }
 const db={get:(path,fields)=>fs(path,{fields}),list:(path,fields)=>fs(path,{fields,list:true}),
  commit:changes=>fs('',{write:{writes:changes.map(({path,data,only,previous})=>{
   assertStep(writable.has(path)&&(!only||path===CONTROL&&only==='physicalRoomIdsByFixture'||only==='enabled'), 'firestore-write-outside-trial');
   assertStep(!only||previous?.updateTime,'firestore-update-without-precondition');
   return {update:{name:`${database}/${path}`,fields:encode(data)},...(only?{updateMask:{fieldPaths:[only]}}:{}),
    currentDocument:previous?{updateTime:previous.updateTime}:{exists:false}};
  })}})};
 return {db,auth,app,metadata,invoker:invokerProof?makeInvokerAdmin({tokenFor}):null};
}

async function preflight({db,auth,metadata,invoker},approved){
 const bytes=await readFile(join(artifact,'manifest.json'));
 assertStep(sha(bytes)===manifestSha,'manifest-hash-mismatch');
 const manifest=JSON.parse(bytes);assertStep(manifest.project===PROJECT&&manifest.exports.join()===endpoint,'unapproved-project-or-export');
 assertStep(manifest.archive?.name==='functions-only.tar.gz'&&sha(await readFile(join(artifact,manifest.archive.name)))===manifest.archive.sha256,
  'packaged-archive-hash-mismatch');
 const expectedRules=manifest.approvedExistingRulesSha256;
 assertStep(expectedRules==='78cc2d9684852bfd6e7b6bdc6fd99df14e8657eb97baa638b1b94fc0224aece5','unexpected-rules-anchor');
 const rulesBase=`https://firebaserules.googleapis.com/v1/projects/${PROJECT}`;
 const release=await metadata(rulesBase+'/releases/cloud.firestore');
 assertStep(new RegExp(`^projects/${PROJECT}/rulesets/[a-zA-Z0-9-]+$`).test(release.rulesetName),'unexpected-rules-release');
 const rules=await metadata(rulesBase+'/rulesets/'+release.rulesetName.split('/').at(-1));
 assertStep(rules.source?.files?.length===1&&sha(rules.source.files[0].content)===expectedRules,'published-rules-hash-mismatch');
 const base=`https://cloudfunctions.googleapis.com/v2/projects/${PROJECT}/locations/us-central1/functions/`;
 const required=[endpoint,'startConversationE2eePilot','getConversationAnalysisPageV2','resumeConversationV2','endConversationV2',
  'getConversationE2eeRecoveryStatePilot','registerConversationE2eeDevicePilot',
  'getConversationE2eePreKeyInventoryPilot','getConversationE2eeIdentityPilot','fetchConversationE2eePreKeyBundlePilot',
  'uploadConversationE2eePreKeysPilot','getConversationE2eeDevicesPilot','sendConversationE2eeEnvelopePilot','acknowledgeConversationE2eeEnvelopePilot'];
 const functions=await Promise.all(required.map(name=>metadata(base+name+'?fields=state,buildConfig.runtime,serviceConfig.maxInstanceCount,serviceConfig.timeoutSeconds')));
 assertStep(functions.every(f=>f.state==='ACTIVE')&&functions[0].buildConfig?.runtime==='nodejs22'&&
  functions[0].serviceConfig.maxInstanceCount===1&&functions[0].serviceConfig.timeoutSeconds===15,'cloud-functions-not-ready');
 let deployed=null,beforeSha256=null;
 if(invokerProof){
  deployed=await verifyDeployedObservations({get:metadata,standaloneManifest:manifest});
  assertStep(JSON.stringify(deployed)===JSON.stringify(approved.deployed),'qa-deployed-observation-proof-drift');
  const info=await metadata('https://run.googleapis.com/v2/'+deployedTarget.service+'?fields=ingress,invokerIamDisabled');
  const policy=await invoker.getPolicy();
  beforeSha256=policyFingerprint(policy);
  assertStep(info.ingress==='INGRESS_TRAFFIC_ALL'&&info.invokerIamDisabled!==true&&!hasPublicInvoker(policy)&&
   beforeSha256===approved.invoker.baselinePolicySha256&&typeof policy.etag==='string','qa-iam-policy-or-ingress-drift');
  const cors=await checkQaCors();
  assertStep(cors.http===403&&!cors.pass,'qa-iam-baseline-cors-not-blocked');
 }
 const listed=await auth.listUsers(5), prior=listed.users;
 assertStep(!listed.pageToken&&prior.length===(attended?4:2)&&old.every(uid=>prior.some(u=>u.uid===uid&&u.disabled&&u.emailVerified))&&
  (!attended||identities.every(a=>prior.some(u=>u.uid===a.uid&&u.email===a.email&&u.disabled&&u.emailVerified))), 'unexpected-qa-auth-roster');
 const [control,...grants]=await Promise.all([CONTROL,...docs.map(g=>g.path)].map(path=>db.get(path)));
 if(resumeProbe){
  if(reopenProof){
   const expired=JSON.parse(await readFile(join(artifact,'qa-run-4-resume-proof','result.json'),'utf8'));
   assertStep(expired.project===PROJECT&&expired.revocation?.confirmed===true&&expired.previousRoomsUnchanged===true&&
    expired.completedSlots?.length===0&&expired.browser?.stopReason==='two-profile-preflight-not-complete-in-5-minutes',
    'prior-resume-window-not-closed-before-room-creation');
  }
  const historical=JSON.parse(await readFile(join(artifact,'qa-run-3-codex-pair','emergency-close.json'),'utf8'));
  assertStep(historical.project===PROJECT&&historical.revocation?.confirmed===true&&historical.firestore?.rooms?.length===3&&
   historical.firestore.rooms.every(r=>r.roomStatus==='ended'),'resume-prior-attempt-not-confirmed-closed');
  assertStep([control,...grants].every((r,i)=>r?.updateTime&&validDisabled(r.value,i)),'resume-prior-access-not-closed');
 }else if(attended){
  const historical=JSON.parse(await readFile(join(artifact,codexPair?'qa-run-2-attended':'qa-run-1','result.json'),'utf8'));
  assertStep(historical.project===PROJECT&&historical.revocation?.confirmed===true&&historical.completedSlots?.length===0,
   'prior-attempt-not-confirmed-closed');
  const closed=r=>r?.updateTime&&r.value?.schemaVersion===1&&r.value.trialId===TRIAL&&r.value.enabled===false&&
   Number.isSafeInteger(r.value.expiresAtMs);
  assertStep(closed(control)&&control.value.accountsByRole?.P1===PAIR.P1&&control.value.accountsByRole?.P2===PAIR.P2&&
   control.value.physicalRoomIdsByFixture&&Object.keys(control.value.physicalRoomIdsByFixture).length===0&&
   grants.every((g,i)=>closed(g)&&g.value.uid===docs[i].uid),'prior-access-not-closed-or-room-bound');
 }else assertStep(!control&&grants.every(g=>!g),'access-already-initialized');
 const noHistory=await Promise.all(identities.map(({uid})=>db.list(sources(uid),invokerProof?['status','endedAtMs','messageCount']:['status'])));
 let priorRooms=null,priorFingerprint=null,priorWindowStartsAtMs=null,priorCounts=null,carryover=null;
 if(resumeProbe){
  priorRooms=orderedBindings(control.value,3);
  if(invokerProof){
   const last=join(artifact,'qa-run-5-resume-proof');
   const closed=JSON.parse(await readFile(join(last,'emergency-close.json'),'utf8'));
   const opened=JSON.parse(await readFile(join(last,'activation.json'),'utf8'));
   assertStep(closed.project===PROJECT&&closed.revocation?.confirmed&&closed.previousRoomsUnchanged&&
    closed.firestore?.rooms?.map(r=>r.confirmed).join()==='2,3'&&closed.firestore.rooms.every(r=>r.roomStatus==='ended')&&
    opened.project===PROJECT&&Number.isSafeInteger(opened.startsAtMs)&&Number.isSafeInteger(opened.expiresAtMs),
    'invoker-prior-window-not-confirmed');
   priorWindowStartsAtMs=opened.startsAtMs;
   const pairedWindow=(startsAtMs,expiresAtMs)=>noHistory.map(rows=>rows.filter(r=>r.value.status==='ended'&&
    r.value.endedAtMs>=startsAtMs&&r.value.endedAtMs<expiresAtMs).sort((a,b)=>a.value.endedAtMs-b.value.endedAtMs||a.id.localeCompare(b.id)));
   const hasPair=(recent,counts)=>recent.every(rows=>rows.length===counts.length&&rows.every((r,j)=>
    roomIdPattern.test(r.id)&&r.value.messageCount===counts[j]))&&recent[0].every((r,i)=>r.id===recent[1][i].id);
   const recent=pairedWindow(opened.startsAtMs,opened.expiresAtMs);
   if(!invokerRerun){
    assertStep(noHistory.every(rows=>rows.length===5&&rows.every(r=>r.value.status==='ended'))&&hasPair(recent,[2,3]),
     'invoker-unexpected-historical-receipts');
   }else assertStep(hasPair(recent,[2,3]),'rerun-unexpected-run-5-receipts');
   priorRooms=[...priorRooms,...recent[0].map(r=>r.id)];priorCounts=[2,3,2,2,3];
   if(invokerRerun){
    const previousPath=join(artifact,invokerFinish?'qa-run-7-invoker-rerun':'qa-run-6-invoker-proof');
    const [openedBytes,closedBytes]=await Promise.all(['activation.json','result.json'].map(name=>readFile(join(previousPath,name))));
    assertStep(sha(openedBytes)===approved.rerunFrom.activationSha256&&sha(closedBytes)===approved.rerunFrom.resultSha256,
     'rerun-previous-receipt-hash-mismatch');
    const previous=JSON.parse(openedBytes),previousReport=JSON.parse(closedBytes);
    assertStep(previous.project===PROJECT&&previous.clientManifestSha256===approved.rerunFrom.manifestSha256&&
     Number.isSafeInteger(previous.startsAtMs)&&
     previous.startsAtMs>opened.startsAtMs&&previous.expiresAtMs===previous.startsAtMs+3_600_000,'rerun-previous-receipt-scope-invalid');
    if(invokerFinish){
     const run6Bytes=await readFile(join(artifact,'qa-run-6-invoker-proof','activation.json'));
     assertStep(sha(run6Bytes)===approved.rerunFrom.run6ActivationSha256,'finish-run-6-receipt-hash-mismatch');
     const run6=JSON.parse(run6Bytes);
     const run6Rows=pairedWindow(run6.startsAtMs,previous.startsAtMs);
     assertStep(run6.project===PROJECT&&run6.priorRooms?.join()===priorRooms.join()&&hasPair(run6Rows,[2,3,2])&&
      previous.priorRooms?.join()===[...priorRooms,...run6Rows[0].slice(0,2).map(r=>r.id)].join()&&
      previousReport.priorC?.confirmed===true&&previousReport.priorC.excludedFromNewWindow===true&&
      previous.carryover?.id===run6Rows[0][2].id,'finish-unexpected-run-6-receipts');
     await confirmRerunCarryover({db,pair:PAIR,carryover:previous.carryover,startsAtMs:previous.startsAtMs});
     priorRooms.push(...run6Rows[0].map(r=>r.id));priorCounts.push(2,3,2);
    }else assertStep(previous.priorRooms?.join()===priorRooms.join(),'rerun-unexpected-previous-inventory');
    carryover=await inspectRerunCarryover({db,pair:PAIR,previous,previousReport});
    const latest=pairedWindow(previous.startsAtMs,previous.expiresAtMs).map(rows=>rows.filter(r=>r.id!==carryover.id));
    assertStep(hasPair(latest,[2,3]),invokerFinish?'finish-unexpected-run-7-receipts':'rerun-unexpected-run-6-receipts');
    priorRooms.push(...latest[0].map(r=>r.id));priorCounts.push(2,3);
    if(!carryover.needsSettlement){priorRooms.push(carryover.id);priorCounts.push(2);}
    assertStep(new Set(priorRooms).size===priorRooms.length&&noHistory.every(rows=>rows.length===priorRooms.length&&
     rows.every(r=>r.value.status==='ended'&&priorRooms.includes(r.id))),'rerun-unexpected-total-receipts');
   }
  }else{
   assertStep(noHistory.every(rows=>rows.length===3&&rows.every(r=>priorRooms.includes(r.id)&&r.value.status==='ended')),
    'resume-unexpected-prior-receipts');
  }
  priorFingerprint=await photographOldRooms(db,priorRooms,Date.now(),priorCounts??undefined);
 }else assertStep(noHistory.every(x=>x.length===0),'new-uid-has-history');
 const legacy=await Promise.all(old.map(uid=>db.list(sources(uid),['status','messageCount'])));
 const oldEligible=legacy.map(rows=>rows.filter(d=>d.value.status==='ended'&&d.value.messageCount>0).map(d=>d.id));
 assertStep(oldEligible.every(ids=>ids.length===3)&&oldEligible[0].every(id=>oldEligible[1].includes(id)),'legacy-history-unexpected');
 const sdkUrl=`https://firebase.googleapis.com/v1beta1/projects/${PROJECT}/webApps/${APP_ID}/config`;
 const checkUrl=`https://firebaseappcheck.googleapis.com/v1/projects/825874147388/apps/${APP_ID}/recaptchaEnterpriseConfig`;
 const {projectId,appId,authDomain,apiKey,storageBucket,messagingSenderId}=await metadata(sdkUrl);
 assertStep(projectId===PROJECT&&appId===APP_ID,'wrong-qa-web-app');
 const {siteKey}=await metadata(checkUrl);
 return {firebase:{projectId,appId,authDomain,apiKey,storageBucket,messagingSenderId},siteKey,
  rulesSha256:expectedRules,oldRoomId:oldEligible[0][0],previous:attended?[control,...grants]:[],priorRooms,priorFingerprint,priorCounts,
  priorWindowStartsAtMs,deployed,beforeSha256,carryover};
}

async function closeAccess({auth,db}, receipt){
 assertStep(receipt?.project===PROJECT&&receipt.trialId===TRIAL&&receipt.manifestSha256===manifestSha&&
  receipt.uids?.join()===Object.values(PAIR).join()&&Number.isSafeInteger(receipt.expiresAtMs),'bad-local-revocation-receipt');
 const refs=[CONTROL,...docs.map(g=>g.path)];
 if(resumeProbe)assertStep(receipt.previousAccess?.length===refs.length&&receipt.previousAccess.every(validDisabled)&&
  receipt.previousAccess.every(row=>row.expiresAtMs<receipt.expiresAtMs),'wrong-resume-rollback-receipt');
 const disableDocs=(async()=>{
  const records=await Promise.all(refs.map(path=>db.get(path)));
  const writes=[];
  for(let i=0;i<records.length;i++){
   const record=records[i], data=record?.value;
   if(!record){assertStep(!resumeProbe,'resume-rollback-record-missing');continue;}
   assertStep(data.trialId===TRIAL&&
    (i?data.uid===docs[i-1].uid:data.accountsByRole?.P1===PAIR.P1&&data.accountsByRole?.P2===PAIR.P2),'access-doc-changed-outside-run');
   if(resumeProbe){
    const expected=receipt.previousAccess[i];
    const alreadyRestored=validDisabled(data,i)&&data.expiresAtMs===expected.expiresAtMs&&
     (i>0||data.startsAtMs===expected.startsAtMs&&orderedBindings(data,3).join()===orderedBindings(expected,3).join());
    if(alreadyRestored)continue;
    assertStep(data.expiresAtMs===receipt.expiresAtMs,'resume-access-expiry-changed-outside-run');
    writes.push({path:refs[i],data:accessBody(expected,i),previous:record});continue;
   }
   if(attended&&data.enabled===false&&data.expiresAtMs===receipt.previousExpiries?.[i])continue;
   assertStep(data.expiresAtMs===receipt.expiresAtMs,'access-expiry-changed-outside-run');
   if(data.enabled!==false)writes.push({path:refs[i],data:{enabled:false},only:'enabled',previous:record});
  }
  if(writes.length)await db.commit(writes);
 })();
 const disableAuth=identities.map(async ({uid,email})=>{
  const user=await auth.getUser(uid).catch(e=>{if(e.code==='auth/user-not-found')return null;throw e;});
  if(!user)return {present:false,disabled:true,sessionsRevoked:true};
  assertStep(user.email===email,'synthetic-identity-changed');
  if(!user.disabled)await auth.updateUser(uid,{disabled:true});
  const revokeAfter=Math.floor(Date.now()/1000)*1000;
  await auth.revokeRefreshTokens(uid);
  const state=await auth.getUser(uid);
  return {present:true,disabled:state.disabled,sessionsRevoked:Date.parse(state.tokensValidAfterTime)>=revokeAfter-5000};
 });
 const [firestore,...owners]=await Promise.allSettled([disableDocs,...disableAuth]);
 const records=await Promise.all(refs.map(path=>db.get(path))).catch(()=>null);
 const allDisabled=records?.every(r=>!r||r.value.enabled===false)??false;
 const restored=!resumeProbe||Boolean(records?.every((r,i)=>validDisabled(r?.value,i)&&r.value.expiresAtMs===receipt.previousAccess[i].expiresAtMs&&
  (i>0||r.value.startsAtMs===receipt.previousAccess[0].startsAtMs&&orderedBindings(r.value,3).join()===orderedBindings(receipt.previousAccess[0],3).join())));
 return {confirmed:firestore.status==='fulfilled'&&allDisabled&&restored&&owners.every(x=>x.status==='fulfilled'&&x.value.disabled&&x.value.sessionsRevoked),
  ...(resumeProbe?{previousAccessRestored:restored}:{}),
  controlAndGrantsDisabled:allDisabled,auth:owners.map(x=>x.status==='fulfilled'?x.value:{error:knownError(x.reason)??'revoke-failed'})};
}

async function setupAccess({auth,db},cfg,credentials,previous){
 for(const account of credentials){
  assertStep(!stopRequested,'interrupted-before-auth-write');
  if(attended){
   const user=await auth.getUser(account.uid);
   assertStep(user.disabled&&user.email===account.email&&user.emailVerified,'synthetic-identity-changed');
   continue; // Do not change credentials until this role requests its one-time browser sign-in.
  }
  const user=await auth.createUser({uid:account.uid,email:account.email,password:account.password,emailVerified:true,disabled:true});
  assertStep(user.uid===account.uid&&user.disabled,'new-identity-not-initially-disabled');
 }
 const common={schemaVersion:1,trialId:TRIAL,enabled:true,expiresAtMs:cfg.expiresAtMs};
 const changes=[{path:CONTROL,data:{...common,startsAtMs:cfg.startsAtMs,accountsByRole:PAIR,physicalRoomIdsByFixture:{}}},
  ...docs.map(entry=>({path:entry.path,data:{...common,uid:entry.uid}}))];
 assertStep(!stopRequested,'interrupted-before-grant-write');
 await db.commit(changes.map((item,i)=>({...item,previous:previous?.[i]})));
 if(attended)return;
 for(const {uid} of credentials){assertStep(!stopRequested,'interrupted-before-enabling-auth');
  const confirmed=await auth.updateUser(uid,{disabled:false});assertStep(!confirmed.disabled,'account-not-active');}
}

function bindRoom(db,cfg,currentRooms){
 return async (index,roomId)=>{
  assertStep(!stopRequested,'interrupted-before-room-binding');
  assertStep(index===currentRooms.length&&index<fixtureIds.length&&/^[a-zA-Z0-9_-]{8,128}$/.test(roomId)&&!currentRooms.includes(roomId),'invalid-room-binding');
  {
   const [c,r]=await Promise.all([db.get(CONTROL),db.get(`conversation_sessions/${roomId}`,
    ['status','encryptionMode','participants','startedAtMs','messageCount'])]);const data=c?.value,value=r?.value;
   assertStep(data?.enabled===true&&data.trialId===TRIAL&&data.expiresAtMs===cfg.expiresAtMs&&Date.now()<data.expiresAtMs,'invalid-control-for-room');
   assertStep(value?.status==='active'&&value.encryptionMode==='e2ee-v1'&&value.participants?.length===2&&
    Object.values(PAIR).every(uid=>value.participants.includes(uid))&&value.startedAtMs>=cfg.startsAtMs&&value.startedAtMs<cfg.expiresAtMs&&
    value.messageCount===0,'room-not-fresh-or-pair-mismatch');
   const bindings=data.physicalRoomIdsByFixture;
   assertStep(Object.keys(bindings).length===index&&currentRooms.every((id,i)=>bindings[fixtureIds[i]]===id),'room-binding-state-mismatch');
   await db.commit([{path:CONTROL,data:{physicalRoomIdsByFixture:{...bindings,[fixtureIds[index]]:roomId}},
    only:'physicalRoomIdsByFixture',previous:c}]);
  }
  currentRooms.push(roomId);
 };
}

async function firestoreInventory(db,ids){
 const result=[];
 for(const [i,id] of ids.entries()){
  const room=`conversation_sessions/${id}`;
  // Only projections of fields that are known to be metadata. The value of
  // an envelope/ciphertext or a plaintext message is never read by this tool.
  const [meta,ended,p1,p2,plaintext,envelopes,operations]=await Promise.all([
   db.get(room,['status','encryptionMode','messageCount','contentRevision','endedAtMs']),
   db.get(room+'/events/session_ended',['type']),
   db.get(sources(PAIR.P1)+'/'+id,['status','messageCount','contentRevision']),
   db.get(sources(PAIR.P2)+'/'+id,['status','messageCount','contentRevision']),
   db.list(room+'/messages',['qa_metadata_only_no_bodies']),
   db.list(room+'/e2ee_envelopes',['expiresAtMs']),
   db.list(room+'/e2ee_send_operations',['expiresAtMs']),
  ]);
  const expired=s=>s.filter(d=>Number.isSafeInteger(d.value.expiresAtMs)&&d.value.expiresAtMs<=Date.now()).length;
  result.push({slot:'ABC'[i],roomStatus:meta?.value.status??null,encryptionMode:meta?.value.encryptionMode??null,
   confirmed:meta?.value.messageCount??null,endedEvent:ended?.value.type==='session_ended',receipts:[Number(Boolean(p1)),Number(Boolean(p2))],
   plaintextDocumentCount:plaintext.length,envelopeCount:envelopes.length,expiredEnvelopes:expired(envelopes),
   sendOperationCount:operations.length,expiredSendOperations:expired(operations)});
 }
 const history=await Promise.all(old.map(uid=>db.list(sources(uid),['status','messageCount'])));
 const former=history.map(rows=>rows.filter(d=>d.value.status==='ended'&&d.value.messageCount>0).length);
 return {rooms:result,oldEligibleReceiptCounts:former,method:'field-projected metadata and counts, no bodies'};
}

let admin,listener,browser,receipt,deadline,browserDeadline,manual,approved,phase='preflight',stopRequested=false;
const stop=()=>{stopRequested=true;manual?.abort();if(browser)void browser.close().catch(()=>{});};
process.on('SIGINT',stop);process.on('SIGTERM',stop);
const ids=[], evidence={project:PROJECT,modelCalls:0,completedSlots:[],phase:null,revocation:null};
async function checkResumeManifest(expectedHash){
 const bytes=await readFile(join(artifact,invokerFinish?'invoker-finish-manifest.json':invokerRerun?'invoker-rerun-manifest.json':invokerProof?'invoker-resume-proof-manifest.json':reopenProof?'resume-proof-reopen-manifest.json':'resume-proof-manifest.json'));
 assertStep(/^[a-f0-9]{64}$/.test(expectedHash??'')&&sha(bytes)===expectedHash,'resume-manifest-hash-mismatch');
 const plan=JSON.parse(bytes);
 assertStep(plan.project===PROJECT&&plan.priorStandaloneManifestSha256===manifestSha&&plan.observationEndpoint===endpoint&&
  plan.maxAccessMinutes===60&&plan.modelCalls===0&&plan.firebaseDeploy===false&&plan.rooms?.length===3&&
  plan.rooms.every((r,i)=>r.fixture===fixtureIds[i]&&r.slot==='ABC'[i])&&plan.returnProbe?.role==='P2'&&plan.returnProbe.slot==='B'&&
  Array.isArray(plan.pinnedFiles)&&plan.pinnedFiles.length>=16,'resume-manifest-scope-invalid');
 if(invokerProof){
  assertStep(plan.invoker?.service===deployedTarget.service&&plan.invoker.role===invokerRole&&plan.invoker.member===invokerMember&&
   plan.invoker.maxMinutes===60&&/^[a-f0-9]{64}$/.test(plan.invoker.baselinePolicySha256??'')&&
   plan.deployed?.authRequired===true&&plan.deployed.appCheckEnforced===true&&plan.deployed.roomEntitlementRequired===true,
   'invoker-manifest-scope-invalid');
 }
 if(invokerFinish){
  const former=await readFile(join(artifact,'invoker-rerun-manifest.json'));
  const {rerunFrom,approvalId,pinnedFiles,preservePrior,historicalRooms,scriptedTurns,...scope}=plan;
  const {approvalId:beforeId,pinnedFiles:before,preservePrior:oldPreserve,historicalRooms:oldRooms,rerunFrom:oldSource,...previousScope}=JSON.parse(former);
  const changes=new Set(['verified-observations-run-qa.mjs','verified-observations-attended.mjs','verified-observations-attended-client.mjs']);
  assertStep(approvalId==='verified-observations-single-service-invoker-3'&&sha(former)===rerunFrom?.manifestSha256&&
   /^[a-f0-9]{64}$/.test(rerunFrom.activationSha256??'')&&/^[a-f0-9]{64}$/.test(rerunFrom.resultSha256??'')&&
   rerunFrom.run6ActivationSha256===oldSource.activationSha256&&rerunFrom.maxPriorExpiryResumeCalls===1&&
   historicalRooms?.preserveEndedBeforeRerun===10&&scriptedTurns?.manualSend===true&&scriptedTurns?.exactTextAndRole===true&&
   JSON.stringify(scope)===JSON.stringify(previousScope)&&pinnedFiles.length===before.length+1&&
   pinnedFiles.at(-1).path==='tools/qa/deepinfra-postanalysis/v1-main/verified-observations-scripted-turns.mjs'&&
   pinnedFiles.slice(0,-1).every((x,i)=>x.path===before[i].path&&(changes.has(x.path.split('/').at(-1))||x.sha256===before[i].sha256)),
   'finish-manifest-changed-tested-client-or-criteria');
 }else if(invokerRerun){
  const former=await readFile(join(artifact,'invoker-resume-proof-manifest.json'));
  const {rerunFrom,approvalId,pinnedFiles,preservePrior,historicalRooms,...scope}=plan;
  const {approvalId:beforeId,pinnedFiles:before,preservePrior:oldPreserve,historicalRooms:oldRooms,...previousScope}=JSON.parse(former);
  const changes=new Set(['verified-observations-run-qa.mjs','verified-observations-attended.mjs','verified-observations-attended-client.mjs']);
  assertStep(approvalId==='verified-observations-single-service-invoker-2'&&sha(former)===rerunFrom?.manifestSha256&&
   /^[a-f0-9]{64}$/.test(rerunFrom.activationSha256??'')&&/^[a-f0-9]{64}$/.test(rerunFrom.resultSha256??'')&&
   rerunFrom.maxPriorExpiryResumeCalls===1&&historicalRooms?.preserveEndedBeforeRerun===7&&
   JSON.stringify(scope)===JSON.stringify(previousScope)&&pinnedFiles.length===before.length+1&&
   pinnedFiles.at(-1).path==='tools/qa/deepinfra-postanalysis/v1-main/verified-observations-rerun-history.mjs'&&
   pinnedFiles.slice(0,-1).every((x,i)=>x.path===before[i].path&&(changes.has(x.path.split('/').at(-1))||x.sha256===before[i].sha256)),
   'rerun-manifest-changed-tested-client-or-criteria');
 }
 if(reopenProof){
  const previous=await readFile(join(artifact,'resume-proof-manifest.json'));
  assertStep(sha(previous)===plan.previousAttemptManifestSha256,'previous-resume-manifest-mismatch');
  const {previousAttemptManifestSha256,pinnedFiles,...scope}=plan;
  const {pinnedFiles:before,...originalScope}=JSON.parse(previous);
  assertStep(JSON.stringify(scope)===JSON.stringify(originalScope)&&before.length===pinnedFiles.length&&
   pinnedFiles.every((x,i)=>x.path===before[i].path&&(x.path.endsWith('/verified-observations-run-qa.mjs')||x.sha256===before[i].sha256)),
   'resume-reopen-changed-client-or-criteria');
 }
 for(const entry of plan.pinnedFiles){
  assertStep(/^(frontend|tools\/qa\/deepinfra-postanalysis\/v1-main)\/[a-zA-Z0-9_./-]+$/.test(entry.path)&&
   !entry.path.split('/').includes('..')&&sha(await readFile(join(root,entry.path)))===entry.sha256,'resume-client-hash-mismatch');
 }
 evidence.clientManifestSha256=expectedHash;
 return plan;
}

async function waitQaCors(expected){
 const history=[];
 for(let attempt=0;attempt<12;attempt++){
  if(expected===204&&stopRequested)break;
  let observed;
  try{observed=await checkQaCors();}catch{observed={http:null,pass:false};}
  history.push(observed.http);
  if(observed.http===expected&&observed.pass===(expected===204))return {confirmed:true,history};
  if(observed.http!==null&&![403,204].includes(observed.http))break;
  if(attempt<11)await delay(10000);
 }
 return {confirmed:false,history};
}
async function cleanupInvoker(current,saved){
 assertStep(saved.invoker?.startsAtMs===saved.startsAtMs&&saved.invoker?.expiresAtMs===saved.expiresAtMs&&
  saved.project===PROJECT&&saved.manifestSha256===manifestSha,'invoker-recovery-scope-invalid');
 const mayHaveApplied=await proofExists('iam-intent.json');
 const rejected=await proofExists('iam-rejected.json');
 const confirmedApply=await proofExists('iam-applied.json');
 const restored=await restoreInvoker(current.invoker,saved.invoker,{mayHaveApplied:mayHaveApplied&&!rejected,confirmedApply});
 const cors=restored.publicInvokerAbsent?await waitQaCors(403):{confirmed:false,history:[]};
 return {...restored,cors,confirmed:restored.publicInvokerAbsent&&restored.initialPolicyRestored&&cors.confirmed};
}
async function inspectUnopenedAccess({db,auth},saved){
 assertStep(saved.previousAccess?.length===5&&saved.previousAccess.every(validDisabled),'unexpected-closed-access-receipt');
 const records=await Promise.all([CONTROL,...docs.map(g=>g.path)].map(path=>db.get(path)));
 const owners=await Promise.all(identities.map(({uid})=>auth.getUser(uid)));
 const unchanged=records.every((r,i)=>validDisabled(r?.value,i)&&r.value.expiresAtMs===saved.previousAccess[i].expiresAtMs&&
  (i>0||r.value.startsAtMs===saved.previousAccess[i].startsAtMs&&
   orderedBindings(r.value,3).join()===orderedBindings(saved.previousAccess[i],3).join()));
 return {confirmed:unchanged&&owners.every(u=>u.disabled),previousAccessRestored:unchanged,
  controlAndGrantsDisabled:records.every(r=>r?.value.enabled===false),accountsWereNotActivated:true,auth:owners.map(u=>({disabled:u.disabled}))};
}
async function readSavedReceipt(){
 return JSON.parse(await readFile(join(runDir,'activation.json'),'utf8'));
}
async function watchdogWait(){
 const saved=await readSavedReceipt();
 assertStep(saved.invoker?.project===PROJECT&&saved.invoker.service===deployedTarget.service&&saved.invoker.expiresAtMs===saved.expiresAtMs&&
  Number.isSafeInteger(saved.expiresAtMs)&&Number.isSafeInteger(saved.startsAtMs)&&saved.expiresAtMs-saved.startsAtMs===3_600_000,
  'invoker-watchdog-receipt-invalid');
 const cleanupBy=saved.expiresAtMs-30_000;
 while(Date.now()<cleanupBy){
  for(const name of ['result.json','emergency-close.json']){
   const report=await readFile(join(runDir,name),'utf8').then(JSON.parse,()=>null);
   if(report?.invokerRollback?.confirmed&&report?.revocation?.confirmed)return null;
  }
  await delay(Math.min(10000,Math.max(0,cleanupBy-Date.now())));
 }
 return saved;
}
try {
 const [action,playwright,confirm]=process.argv.slice(2);
 const watchdog=['--watchdog-invoker-proof','--watchdog-invoker-rerun','--watchdog-invoker-finish'].includes(action);
 const closeActions=['--close','--close-attended','--close-codex','--close-resume-proof','--close-reopened-resume-proof',
  '--close-invoker-proof','--close-invoker-rerun','--close-invoker-finish'];
 const preflightActions=['--preflight-only','--preflight-attended','--preflight-codex','--preflight-resume-proof',
  '--preflight-invoker-proof','--preflight-invoker-rerun','--preflight-invoker-finish'];
 assertStep(['--close','--preflight-only','--preflight-attended','--close-attended','--attended',
  '--preflight-codex','--close-codex','--attended-codex','--close-resume-proof','--close-reopened-resume-proof',
  '--close-invoker-proof','--close-invoker-rerun','--close-invoker-finish','--watchdog-invoker-proof','--watchdog-invoker-rerun','--watchdog-invoker-finish'].includes(action)&&process.argv.length===3||
  ['--run-owner-approved','--run-resume-proof','--preflight-resume-proof','--reopen-resume-proof','--preflight-invoker-proof',
  '--preflight-invoker-rerun','--preflight-invoker-finish'].includes(action)&&playwright&&process.argv.length===4||
  ['--run-invoker-proof','--run-invoker-rerun','--run-invoker-finish'].includes(action)&&process.argv.length===5&&confirm==='APROB','unsupported-run-command');
 if(resumeProbe&&!action.startsWith('--close-')&&!watchdog)approved=await checkResumeManifest(playwright);
 if(watchdog){
  receipt=await watchdogWait();
  if(receipt){phase='watchdog-close';admin=await loadAdmin();}
 }else admin=await loadAdmin();
 if(!watchdog){
 if(closeActions.includes(action)){
  receipt=await readSavedReceipt();phase='emergency-close';
  if(action==='--close-codex'||resumeProbe){
   const control=(await admin.db.get(CONTROL))?.value;
   assertStep(receipt.project===PROJECT&&receipt.trialId===TRIAL&&receipt.manifestSha256===manifestSha&&
    control?.trialId===TRIAL&&
    control.accountsByRole?.P1===PAIR.P1&&control.accountsByRole?.P2===PAIR.P2,'unexpected-control-for-inventory');
   if(resumeProbe&&control.enabled===false&&control.expiresAtMs===receipt.previousAccess?.[0]?.expiresAtMs){
    // Already restored; never inventory archive rooms as a new run.
   }else{
   assertStep(control.expiresAtMs===receipt.expiresAtMs,'unexpected-control-expiry-for-inventory');
   const bindings=control.physicalRoomIdsByFixture;
   assertStep(bindings&&typeof bindings==='object'&&!Array.isArray(bindings)&&
    Object.keys(bindings).every(k=>fixtureIds.includes(k)),'unexpected-qa-room-bindings');
   const bound=fixtureIds.map(id=>bindings[id]).filter(id=>id!==undefined);
   assertStep(bound.every(id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{8,128}$/.test(id))&&
    new Set(bound).size===bound.length&&fixtureIds.slice(0,bound.length).every(id=>bindings[id]),'unexpected-qa-room-ids');
   ids.push(...bound);
   }
  }
 }else if(preflightActions.includes(action)){
  const ready=await preflight(admin,approved);phase='read-only-preflight-passed';
  if(resumeProbe)evidence.preflight={rulesSha256:ready.rulesSha256,priorRooms:ready.priorRooms.length,
   priorReceiptsPerAccount:ready.priorRooms.length,readOnly:true,
   ...(invokerProof?{deployed:ready.deployed,baselinePolicySha256:ready.beforeSha256}:{} ),
   ...(ready.carryover?{priorC:{requiresExpiryResume:ready.carryover.needsSettlement,endsBeforeNewWindow:true}}:{})};
 }else{
  const ready=await preflight(admin,approved);
  phase='browser-and-local-origin';
  if(!attended){
   const {chromium}=createRequire(import.meta.url)(resolve(playwright));
   browser=await chromium.launch({channel:'chrome',headless:true});
  }
  const credentials=identities.map(i=>({...i,password:randomBytes(24).toString('base64url')}));
  const startsAtMs=Date.now(),expiresAtMs=startsAtMs+3_600_000;
  const cfg={schemaVersion:1,mode,trialId:TRIAL,startsAtMs,expiresAtMs,firebase:ready.firebase,
   appCheckProvider:'recaptcha-enterprise',appCheckSiteKey:ready.siteKey,accounts:identities,
   ...(resumeProbe?{observationResumeQa:true}:{})};
  const {server,appUrl}=createStructuralCloudServer(cfg);
  if(attended)manual=createAttendedObservationTrial({server,appUrl,evidence,credentials,oldRoomId:ready.oldRoomId,
   bind:bindRoom(admin.db,cfg,ids),stopped:()=>stopRequested||Date.now()>=expiresAtMs,resumeProbe,invokerProof,
   priorWindowStartsAtMs:ready.priorWindowStartsAtMs,scriptedTurns:invokerFinish,
   ...(ready.carryover?{rerun:{needsSettlement:ready.carryover.needsSettlement,
    confirm:()=>confirmRerunCarryover({db:admin.db,pair:PAIR,carryover:ready.carryover,startsAtMs})}}:{}),
   checkDeparture:async id=>{
    const room=(await admin.db.get('conversation_sessions/'+id,['status','messageCount','encryptionMode','participants']))?.value;
    return room?.status==='active'&&room.encryptionMode==='e2ee-v1'&&room.messageCount===3&&
     room.participants?.length===2&&Object.values(PAIR).every(uid=>room.participants.includes(uid));
   },
   enable:async ({uid,email,password})=>{
    assertStep(!stopRequested&&Date.now()<expiresAtMs,'interrupted-before-enabling-auth');
    const before=await admin.auth.getUser(uid);
    assertStep(before.disabled&&before.email===email&&before.emailVerified&&!stopRequested&&Date.now()<expiresAtMs,'synthetic-identity-changed');
    const after=await admin.auth.updateUser(uid,{disabled:false,password});
    assertStep(!after.disabled&&after.email===email,'account-not-active');
    return {email,password};
   }});
  listener=(manual?.server??server).listen(5542,'127.0.0.1');await once(listener,'listening');
  assertStep(!stopRequested,'interrupted-before-activation');
  await mkdir(runDir); // one single attempt, fail before cloud writes if present
  receipt={project:PROJECT,trialId:TRIAL,manifestSha256:manifestSha,uids:Object.values(PAIR),startsAtMs,expiresAtMs,
   ...(attended?{previousExpiries:ready.previous.map(row=>row.value.expiresAtMs)}:{}),
   ...(resumeProbe?{previousAccess:ready.previous.map((r,i)=>accessBody(r.value,i)),priorFingerprint:ready.priorFingerprint,
    clientManifestSha256:evidence.clientManifestSha256}:{}),
   ...(ready.carryover?{carryover:ready.carryover}:{}),
   ...(invokerProof?{priorRooms:ready.priorRooms,priorCounts:ready.priorCounts,invoker:{
    project:PROJECT,service:deployedTarget.service,role:invokerRole,member:invokerMember,beforeSha256:ready.beforeSha256,startsAtMs,expiresAtMs,
   }}:{})};
  await proof('activation.json',receipt); // no credential, before any grants/accounts
  deadline=setTimeout(stop,Math.max(0,expiresAtMs-Date.now()-(invokerProof?60_000:0)));
  evidence.startsAtMs=startsAtMs;evidence.expiresAtMs=expiresAtMs;
  if(invokerProof){
   phase='arm-local-rollback-watchdog';
   const watchdog=spawn(process.execPath,[fileURLToPath(import.meta.url),invokerFinish?'--watchdog-invoker-finish':invokerRerun?'--watchdog-invoker-rerun':'--watchdog-invoker-proof'],
    {cwd:root,detached:true,windowsHide:true,stdio:'ignore'});
   await once(watchdog,'spawn');watchdog.unref();
   assertStep(!stopRequested,'interrupted-before-iam-write');
   phase='grant-only-observation-invoker';
   await proof('iam-intent.json',{project:PROJECT,operation:'add-one-public-invoker'});
   try{evidence.invoker=await enableInvoker(admin.invoker,receipt.invoker);await proof('iam-applied.json',evidence.invoker);}
   catch(error){
    if(knownError(error)==='qa-iam-organization-policy-refused'||/^qa-iam-http-4/.test(knownError(error)??''))
     await proof('iam-rejected.json',{code:knownError(error)});
    throw error;
   }
   phase='verify-origin-cors-before-accounts';evidence.cors=await waitQaCors(204);
   assertStep(!stopRequested&&evidence.cors.confirmed,'qa-approved-origin-cors-not-confirmed');
   await proof('access-intent.json',{project:PROJECT,operation:'activate-two-synthetic-accounts'});
  }
  phase='activate-two-synthetic-identities';await setupAccess(admin,cfg,credentials,ready.previous);
  const onPhase=(name)=>{phase=name;console.log(JSON.stringify({phase:name}));};
  if(attended){
   phase='attended-browser';
   console.log(JSON.stringify({phase,entries:manual.entries,expiresAtMs}));
   browserDeadline=setTimeout(()=>{if(!manual.ready())manual.abort('two-profile-preflight-not-complete-in-5-minutes');},300_000);
   const completed=await manual.result;
   assertStep(completed,'attended-browser-incomplete');
  }else await exercise({browser,credentials,appUrl,ids,evidence,onPhase,oldRoomId:ready.oldRoomId,bind:bindRoom(admin.db,cfg,ids)});
  phase='cloud-storage-inventory';evidence.firestore=await firestoreInventory(admin.db,ids);
  phase='passed';
 }
 }
}catch(error){evidence.failure={phase,code:knownError(error)??error.name??'failed'};process.exitCode=1;}
finally{
 clearTimeout(deadline);
 clearTimeout(browserDeadline);
 if(stopRequested)manual?.abort();
 await manual?.settle();
 if(receipt&&admin){
  const safely=async (field,fn)=>{
   try{evidence[field]=await fn();if(!evidence[field].confirmed)process.exitCode=1;}
   catch(error){evidence[field]={confirmed:false,code:knownError(error)??'rollback-failed'};process.exitCode=1;}
  };
  await Promise.all([
   safely('revocation',async()=>invokerProof&&!await proofExists('access-intent.json')?
    inspectUnopenedAccess(admin,receipt):closeAccess(admin,receipt)),
   ...(invokerProof?[safely('invokerRollback',()=>cleanupInvoker(admin,receipt))]:[]),
  ]);
 }
 if(receipt&&admin&&resumeProbe){
  try{
   const oldIds=invokerProof?receipt.priorRooms:orderedBindings(receipt.previousAccess[0],3);
   const historyCounts=invokerFinish?[2,3,2,2,3,2,3,2,2,3]:invokerRerun?[2,3,2,2,3,2,3]:[2,3,2,2,3];
   const expectedCounts=[...historyCounts,...(receipt.carryover?.needsSettlement===false?[2]:[])];
   assertStep(!invokerProof||oldIds?.length===expectedCounts.length&&new Set(oldIds).size===expectedCounts.length&&
    oldIds.every(id=>roomIdPattern.test(id))&&receipt.priorCounts?.join()===expectedCounts.join(),
    'resume-prior-inventory-receipt-invalid');
   const preserved=await photographOldRooms(admin.db,oldIds,receipt.startsAtMs,receipt.priorCounts??undefined);
   evidence.previousRoomsUnchanged=preserved===receipt.priorFingerprint;
   if(!evidence.previousRoomsUnchanged)process.exitCode=1;
  }catch(error){evidence.previousRoomsUnchanged=false;evidence.previousRoomsCheck=knownError(error)??'not-verified';process.exitCode=1;}
 }
 if(ids.length&&admin&&!evidence.firestore){
  try{evidence.firestore=await firestoreInventory(admin.db,ids);}catch(error){evidence.inventoryError=knownError(error)??'inventory-failed';}
 }
 await browser?.close();listener?.close();if(admin)await deleteApp(admin.app);
 evidence.phase=phase;
 if(receipt)await proof(phase==='emergency-close'?'emergency-close.json':phase==='watchdog-close'?'watchdog-close.json':'result.json',evidence).catch(()=>{});
 console.log(JSON.stringify(evidence));
}
