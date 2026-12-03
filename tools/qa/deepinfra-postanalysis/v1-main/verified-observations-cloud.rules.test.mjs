import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {CONTROL,PAIR,TRIAL} from './verified-observations-cloud-candidate.mjs';
import {accounts as structuralPair,TRIAL as DEVICE_TRIAL,RULES_SHA} from './device-observation-live-scenario.mjs';
import {createHash} from 'node:crypto';

const require=createRequire(new URL('../../../../functions/package.json',import.meta.url));
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {collection,doc,getDoc,getDocs,limit,query,setDoc,where}=require('firebase/firestore');
const projectId='demo-vibelink-obs-access';
const emulatorHost='127.0.0.1', emulatorPort=19741;
const rules=await readFile(new URL('./verified-observations-cloud.firestore.rules',import.meta.url),'utf8');

test('candidate Firestore rules keep the new pair out of old, mixed and out-of-window rooms',async t=>{
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,`${emulatorHost}:${emulatorPort}`,'local Firestore emulator required');
 assert.equal(process.env.GCLOUD_PROJECT,projectId,'demo project required');
 assert.equal(createHash('sha256').update(rules.replace(/\r\n/g,'\n')).digest('hex'),RULES_SHA,'exact published rules required');
 const env=await initializeTestEnvironment({projectId,firestore:{rules,host:emulatorHost,port:emulatorPort}});
 t.after(()=>env.cleanup());
 const now=Date.now(), started=now-5000, expires=started+3_600_000;
 const legacy=['qa-structural-p1-7c92','qa-structural-p2-7c92'];
 const active={encryptionMode:'e2ee-v1',status:'active',startedAtMs:now-1000,endsAtMs:now+120_000};
 const ownPath='conversation_sessions/qa-observation-current';
 const legacyPath='conversation_sessions/qa-structural-previous';
 const mixedPath='conversation_sessions/qa-mixed-pair';
 const pastPath='conversation_sessions/qa-past-same-pair';
 const auth=uid=>env.authenticatedContext(uid,{email_verified:true,auth_time:100}).firestore();
 const p1=auth(PAIR.P1), p2=auth(PAIR.P2), old=auth(legacy[0]);
 const grant=(uid,k)=>`conversation_${k}_pilots/${uid}`;
 const ownGrant=uid=>({uid,schemaVersion:1,enabled:true,expiresAtMs:expires,trialId:TRIAL});
 const control={schemaVersion:1,trialId:TRIAL,enabled:true,startsAtMs:started,expiresAtMs:expires,accountsByRole:PAIR};
 const seed=entries=>env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();await Promise.all(Object.entries(entries).map(([path,data])=>setDoc(doc(db,path),data)));
 });
 const inbox=(db,path,uid)=>getDocs(query(collection(db,path+'/e2ee_envelopes'),where('targetUserId','==',uid),limit(100)));
 await seed({
  [CONTROL]:control,
  [ownPath]:{...active,participants:Object.values(PAIR)},
  [legacyPath]:{...active,participants:legacy},
  [mixedPath]:{...active,participants:[PAIR.P1,legacy[1]]},
  [pastPath]:{...active,startedAtMs:started-1,participants:Object.values(PAIR)},
  [ownPath+'/e2ee_envelopes/own-a']:{targetUserId:PAIR.P1},
  [ownPath+'/e2ee_envelopes/own-b']:{targetUserId:PAIR.P2},
  [legacyPath+'/e2ee_envelopes/foreign']:{targetUserId:PAIR.P1},
  [`conversation_memberships/${PAIR.P2}/analysis_sources/qa-observation-current`]:{uid:PAIR.P2},
  ...Object.fromEntries([...Object.values(PAIR),...legacy].flatMap(uid=>[
   [grant(uid,'v2'),ownGrant(uid)],[grant(uid,'e2ee'),ownGrant(uid)],
   [`conversation_e2ee_accounts/${uid}/devices/1`,{registered:true,enabled:true,minimumAuthTimeSec:100}],
  ])),
 });
 await t.test('the two new identities read their own room, inbox only',async()=>{
  for(const [db,uid,match] of [[p1,PAIR.P1,'own-a'],[p2,PAIR.P2,'own-b']]){
   await assertSucceeds(getDoc(doc(db,ownPath)));
   assert.deepEqual((await assertSucceeds(inbox(db,ownPath,uid))).docs.map(x=>x.id),[match]);
  }
  await assertFails(inbox(p1,ownPath,PAIR.P2));
  await assertFails(getDoc(doc(p1,`conversation_memberships/${PAIR.P2}/analysis_sources/qa-observation-current`)));
  await assertFails(getDoc(doc(p1,CONTROL)));
  await assertFails(setDoc(doc(p1,CONTROL),{...control,expiresAtMs:expires+1000}));
 });
 await t.test('neither new account can see the old room even when its ID or a matching envelope target is known',async()=>{
  await assertSucceeds(getDoc(doc(old,legacyPath)));
  await assertFails(getDoc(doc(old,ownPath)));
  for(const [db,uid] of [[p1,PAIR.P1],[p2,PAIR.P2]]){
   for(const path of [legacyPath,mixedPath,pastPath]){
    await assertFails(getDoc(doc(db,path)));
    await assertFails(inbox(db,path,uid));
   }
  }
 });
 await t.test('ended-room metadata stays readable, inbox closes, expiration/revocation stop new-pair access only',async()=>{
  await seed({[ownPath]:{...active,status:'ended',participants:Object.values(PAIR)}});
  await assertSucceeds(getDoc(doc(p1,ownPath)));
  await assertFails(inbox(p1,ownPath,PAIR.P1));
  await seed({[grant(PAIR.P1,'e2ee')]:{...ownGrant(PAIR.P1),trialId:'different-trial'}});
  await assertFails(getDoc(doc(p1,ownPath)));
  await assertSucceeds(getDoc(doc(p2,ownPath)));
  await seed({[CONTROL]:{...control,expiresAtMs:now-1}});
  await assertFails(getDoc(doc(p2,ownPath)));
  await seed({[CONTROL]:{...control,enabled:false}});
  await assertFails(getDoc(doc(p2,ownPath)));
  await assertSucceeds(getDoc(doc(old,legacyPath)));
 });
 await t.test('device QA uses the structural pair; both room and inbox reads work with the old observation control off',async()=>{
  const structuralRoom='conversation_sessions/qa-device-real-transport';
  const incorrectRoom='conversation_sessions/qa-device-wrong-pair';
  const exactPair=structuralPair.map(a=>a.uid);
  const grantEntries=uid=>['v2','e2ee'].map(kind=>[grant(uid,kind),{...ownGrant(uid),trialId:DEVICE_TRIAL}]);
  await seed({
   [CONTROL]:{...control,enabled:false},
   [structuralRoom]:{...active,participants:exactPair,messageCount:0},
   [incorrectRoom]:{...active,participants:Object.values(PAIR),messageCount:0},
   ...Object.fromEntries([...exactPair,...Object.values(PAIR)].flatMap(grantEntries)),
  });
  // Exactly the P2 browser's earlier failure, plus the newly approved pair.
  for(const uid of Object.values(PAIR)){
   await assertFails(getDoc(doc(auth(uid),incorrectRoom)));
   await assertFails(inbox(auth(uid),incorrectRoom,uid));
  }
  for(const uid of exactPair){
   const db=auth(uid);
   await assertSucceeds(getDoc(doc(db,structuralRoom)));
   assert.equal((await assertSucceeds(inbox(db,structuralRoom,uid))).empty,true);
   await assertFails(inbox(db,structuralRoom,exactPair.find(x=>x!==uid)));
  }
  await seed({[grant(exactPair[1],'e2ee')]:{...ownGrant(exactPair[1]),trialId:DEVICE_TRIAL,enabled:false}});
  await assertFails(getDoc(doc(auth(exactPair[1]),structuralRoom)));
  await assertFails(inbox(auth(exactPair[1]),structuralRoom,exactPair[1]));
 });
});
