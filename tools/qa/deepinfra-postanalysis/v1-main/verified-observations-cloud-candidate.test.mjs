import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {APP_ID,CONTROL,PAIR,PROJECT,TRIAL,OPTIONS,fixtureDigest,makeVerifiedObservationsQaRead,registerVerifiedObservationsQaRead} from './verified-observations-cloud-candidate.mjs';
import {demonstratedFixtures} from './demonstrated-fixtures.mjs';
import {projectDemonstratedRooms} from '../../../../frontend/analysis/indicators/demonstrated-observations-v1.mjs';

const manifest=JSON.parse(await readFile(new URL('./demonstrated-firebase-qa-plan.json',import.meta.url),'utf8'));
const fixtures=demonstratedFixtures().map(({source})=>source);
const now=2_000_000;
const startsAtMs=now-5000, expiresAtMs=startsAtMs+3600000;
const ids=['qa-room-choice','qa-room-repair','qa-room-empty'];
const old='qa-legacy-room';
const roomPath=id=>`conversation_sessions/${id}`;
const grant=(u,family)=>`conversation_${family}_pilots/${u}`;
const receipt=(u,id)=>`conversation_memberships/${u}/analysis_sources/${id}`;
function harness() {
 const store=new Map(), reads=[];
 store.set(CONTROL,{schemaVersion:1,enabled:true,trialId:TRIAL,startsAtMs,expiresAtMs,accountsByRole:PAIR,
  physicalRoomIdsByFixture:Object.fromEntries(fixtures.map((f,i)=>[f.id,ids[i]]))});
 for(const uid of Object.values(PAIR)){
  for(const g of ['v2','e2ee'])store.set(grant(uid,g),{schemaVersion:1,enabled:true,uid,trialId:TRIAL,expiresAtMs});
  store.set(`conversation_e2ee_accounts/${uid}/devices/1`,{registered:true,enabled:true,minimumAuthTimeSec:500});
 }
 for(const [i,roomId] of ids.entries()){
  const messageCount=fixtures[i].messages.length, endedAtMs=now-1000;
  store.set(roomPath(roomId),{participants:Object.values(PAIR),encryptionMode:'e2ee-v1',status:'ended',startedAtMs:startsAtMs,
   endedAtMs,messageCount,contentRevision:messageCount});
  for(const uid of Object.values(PAIR))store.set(receipt(uid,roomId),{uid,roomId,source:'conversation-service-v2',
   schemaVersion:1,status:'ended',endedAtMs,messageCount,contentRevision:messageCount});
 }
 store.set(roomPath(old),{participants:['qa-structural-p1-7c92','qa-structural-p2-7c92'],encryptionMode:'e2ee-v1'});
 const withReadSnapshot=body=>body(async path=>{reads.push(path);return store.get(path);});
 const invoke=makeVerifiedObservationsQaRead({projectId:PROJECT,withReadSnapshot,now:()=>now});
 const request=(role='P1',i=1)=>({app:{appId:APP_ID},auth:{uid:PAIR[role],token:{email_verified:true,auth_time:500}},
  data:{trialId:TRIAL,roomId:ids[i],contentRevision:fixtures[i].messages.length,fixtureDigest:fixtureDigest(fixtures[i])}});
 const set=(path,fields)=>store.set(path,{...store.get(path),...fields});
 return {invoke,request,reads,set,store};
}

test('the proposed callable returns only the authenticated owner’s three fixed results, with exact frozen digests',async()=>{
 const {invoke,request,reads}=harness();
 assert.equal(OPTIONS.enforceAppCheck,true);
 assert.throws(()=>makeVerifiedObservationsQaRead({projectId:'vibelink3-888ba'}),/wrong-project/);
 for(const [i,f] of manifest.fixtures.entries()){
  assert.equal(f.digest,fixtureDigest(fixtures[i]));
  for(const role of Object.keys(PAIR)){
   reads.length=0;
   assert.deepEqual(await invoke(request(role,i)),{version:1,roomId:ids[i],owner:PAIR[role],codes:f[role]});
   assert.deepEqual(reads.filter(p=>p.includes('/analysis_sources/')),[receipt(PAIR[role],ids[i])]);
   assert(reads.every(p=>!p.includes('/messages/')&&!p.includes('/e2ee_envelopes/')));
  }
 }
});

test('P1 cannot select P2; legacy rooms fail before read or after an erroneous binding',async()=>{
 const {invoke,request,reads,set}=harness();
 for(const key of ['owner','uid','participant','role']){
  const req=request();req.data[key]=PAIR.P2;
  await assert.rejects(invoke(req),{code:'invalid-argument'});
 }
 assert.deepEqual(reads,[]);
 const req=request();req.data.roomId=old;
 await assert.rejects(invoke(req),{code:'permission-denied',message:'qa-room-not-approved'});
 assert.deepEqual(reads,[CONTROL]);
 set(CONTROL,{physicalRoomIdsByFixture:{'QA-OBS-REPAIR':old}});
 await assert.rejects(invoke(req),{code:'permission-denied',message:'qa-room-pair-mismatch'});
});

test('app/auth, disabled/expired grants, stale devices, open or incorrect snapshots fail closed',async()=>{
 for(const [path,fields,code] of [
  [CONTROL,{enabled:false},'permission-denied'],[CONTROL,{expiresAtMs:now},'permission-denied'],
  [CONTROL,{expiresAtMs:expiresAtMs+1},'permission-denied'],[grant(PAIR.P1,'e2ee'),{enabled:false},'permission-denied'],
  [grant(PAIR.P1,'v2'),{trialId:'foreign'},'permission-denied'],
  [`conversation_e2ee_accounts/${PAIR.P1}/devices/1`,{minimumAuthTimeSec:501},'permission-denied'],
  [roomPath(ids[1]),{status:'active'},'failed-precondition'],[roomPath(ids[1]),{startedAtMs:startsAtMs-1},'permission-denied'],
  [receipt(PAIR.P1,ids[1]),{uid:PAIR.P2},'failed-precondition'],
 ]) {
  const {invoke,request,set}=harness();set(path,fields);await assert.rejects(invoke(request()),{code});
 }
 const {invoke,request}=harness();
 await assert.rejects(invoke({...request(),app:undefined}),{code:'unauthenticated'});
 await assert.rejects(invoke({...request(),app:{appId:'different-web-app'}}),{code:'unauthenticated'});
 await assert.rejects(invoke({...request(),auth:undefined}),{code:'unauthenticated'});
 for(const data of [{fixtureDigest:'0'.repeat(64)},{contentRevision:99}]) {
  const req=request();await assert.rejects(invoke({...req,data:{...req.data,...data}}),{code:'failed-precondition'});
 }
});

test('the proposed Firebase binding exports exactly one Gen 2 callable and uses a read-only transaction',async()=>{
 const {request}=harness();
 const calls=[];
 const db={doc:path=>path,runTransaction:async(body,options)=>{
  assert.deepEqual(options,{readOnly:true});
  return body({get:async path=>{calls.push(path);return {exists:false};}});
 }};
 class HttpsError extends Error {constructor(code,message){super(message);this.code=code;}}
 const functions=registerVerifiedObservationsQaRead({projectId:PROJECT,db,HttpsError,onCall:(options,handler)=>{
  assert.deepEqual(options,OPTIONS);return handler;
 }});
 assert.deepEqual(Object.keys(functions),['getVerifiedConversationObservationsQaV1']);
 await assert.rejects(functions.getVerifiedConversationObservationsQaV1(request()),{code:'permission-denied'});
 assert.deepEqual(calls,[CONTROL]);
});

test('deleting just P1’s local B result leaves the three receipt IDs and P2’s clarification intact',async()=>{
 const {invoke,request}=harness();
 const observations=Object.fromEntries(await Promise.all(Object.keys(PAIR).map(async role=>[role,
  await Promise.all(ids.map(async (roomId,i)=>({roomId,status:'factual-only',demonstrated:await invoke(request(role,i))}))),
 ])));
 const receiptsBefore=[...ids];
 const project=role=>projectDemonstratedRooms(PAIR[role],receiptsBefore,observations[role]);
 const p2before=project('P2');
 assert.deepEqual(project('P1')[1],{number:2,status:'observed',codes:['receipt-only']});
 observations.P1=observations.P1.filter(f=>f.roomId!==ids[1]);
 assert.deepEqual(receiptsBefore,ids);
 assert.deepEqual(project('P1').map(x=>x.status),['observed','unavailable','none']);
 assert.deepEqual(project('P2'),p2before);
 assert.deepEqual(p2before[1],{number:2,status:'observed',codes:['clarified-meaning']});
});
