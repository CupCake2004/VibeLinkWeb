import {createHash} from 'node:crypto';
import {prepareDirect} from '../../../../functions/postanalysis-direct/plan.mjs';
import {summarizeDemonstratedFixture} from '../../../../functions/postanalysis-direct/demonstrated-observations-qa.mjs';
import logic from '../../../../functions/conversation.logic.js';
import {demonstratedFixtures} from './demonstrated-fixtures.mjs';

export const PROJECT='vibelink-structural-qa-7c92';
export const APP_ID='1:825874147388:web:8e188b7cae94b7fbf27b39';
export const TRIAL='analysis-v1-verified-observations-firebase-qa-1';
export const PAIR=Object.freeze({P1:'qa-observation-p1-7c92',P2:'qa-observation-p2-7c92'});
export const CONTROL=`conversation_verified_observations_qa/${TRIAL}`;
export const OPTIONS=Object.freeze({region:'us-central1',enforceAppCheck:true,minInstances:0,maxInstances:1,timeoutSeconds:15});
const requestKeys=['trialId','roomId','contentRevision','fixtureDigest'];
const roomIdPattern=/^[A-Za-z0-9_-]{8,128}$/u;
const digestPattern=/^[0-9a-f]{64}$/u;
const exactPair=participants=>Array.isArray(participants)&&participants.length===2&&
 participants.includes(PAIR.P1)&&participants.includes(PAIR.P2);

export function fixtureDigest(source) {
 const text=JSON.stringify(['vibelink-verified-observations-qa-fixture-v1',source.messages.map((m,i)=>
  [i,m.author,m.parts.map(p=>p.text).join('')])]);
 return createHash('sha256').update(text,'utf8').digest('hex');
}
const fixtures=new Map(demonstratedFixtures().map(({source})=>[source.id,{
 source,digest:fixtureDigest(source),preparedDigest:prepareDirect(source).source.snapshotDigest,
}]));

export class QaReadError extends Error {
 constructor(code,message){super(message);this.code=code;}
}
const need=(condition,code,message)=>{if(!condition)throw new QaReadError(code,message);};

// Proposed callable core. withReadSnapshot is injected: the Firebase wrapper
// supplies a Firestore read-only transaction and maps QaReadError to HttpsError.
// No request sets a uid or selects the role. No storage write or external fetch.
export function makeVerifiedObservationsQaRead({projectId,withReadSnapshot,now=Date.now}) {
 if(projectId!==PROJECT||typeof withReadSnapshot!=='function')throw Error('wrong-project-or-read-adapter');
 return async request=>{
  const auth=request?.auth, data=request?.data;
  need(auth?.uid&&request.app?.appId===APP_ID,'unauthenticated','qa-requires-auth-and-app-check');
  const uid=auth.uid, role=Object.keys(PAIR).find(key=>PAIR[key]===uid);
  need(role&&auth.token?.email_verified===true,'permission-denied','qa-account-not-approved');
  need(data&&typeof data==='object'&&!Array.isArray(data)&&Object.keys(data).length===requestKeys.length&&
   requestKeys.every(key=>Object.hasOwn(data,key))&&data.trialId===TRIAL&&
   typeof data.roomId==='string'&&roomIdPattern.test(data.roomId)&&
   Number.isSafeInteger(data.contentRevision)&&data.contentRevision>0&&
   typeof data.fixtureDigest==='string'&&digestPattern.test(data.fixtureDigest),'invalid-argument','qa-invalid-observation-request');
  return withReadSnapshot(async read=>{
   const trial=await read(CONTROL), time=now();
   need(trial?.schemaVersion===1&&trial.enabled===true&&trial.trialId===TRIAL&&
    trial.accountsByRole?.P1===PAIR.P1&&trial.accountsByRole?.P2===PAIR.P2&&
    Number.isSafeInteger(trial.startsAtMs)&&Number.isSafeInteger(trial.expiresAtMs)&&
    trial.startsAtMs<=time&&time<trial.expiresAtMs&&trial.expiresAtMs-trial.startsAtMs<=3600000,
   'permission-denied','qa-trial-inactive');
   const map=trial.physicalRoomIdsByFixture??{};
   const mappings=Object.entries(map);
   need(!Array.isArray(map)&&mappings.every(([k,v])=>fixtures.has(k)&&typeof v==='string'&&roomIdPattern.test(v))&&
    new Set(mappings.map(([,v])=>v)).size===mappings.length,'failed-precondition','qa-trial-bindings-invalid');
   const fixtureKey=mappings.find(([,id])=>id===data.roomId)?.[0];
   need(fixtureKey,'permission-denied','qa-room-not-approved');
   const resident=fixtures.get(fixtureKey);
   const [v2,e2ee,device,lifecycle,room,receipt]=await Promise.all([
    read(`conversation_v2_pilots/${uid}`),read(`conversation_e2ee_pilots/${uid}`),
    read(`conversation_e2ee_accounts/${uid}/devices/1`),read(`user_account_lifecycle/${uid}`),
    read(`conversation_sessions/${data.roomId}`),read(`conversation_memberships/${uid}/analysis_sources/${data.roomId}`),
   ]);
   need([v2,e2ee].every(g=>g?.schemaVersion===1&&g.uid===uid&&g.enabled===true&&g.trialId===TRIAL&&g.expiresAtMs===trial.expiresAtMs)&&
    device?.registered===true&&device.enabled===true&&logic.accountAllowed(lifecycle)&&
    (!Object.hasOwn(device,'minimumAuthTimeSec')||(Number.isSafeInteger(device.minimumAuthTimeSec)&&device.minimumAuthTimeSec>0&&
     Number.isSafeInteger(auth.token.auth_time)&&auth.token.auth_time>=device.minimumAuthTimeSec)),
   'permission-denied','qa-entitlement-not-current');
   need(room?.encryptionMode==='e2ee-v1'&&exactPair(room.participants)&&Number.isSafeInteger(room.startedAtMs)&&
    trial.startsAtMs<=room.startedAtMs&&room.startedAtMs<trial.expiresAtMs,'permission-denied','qa-room-pair-mismatch');
   need(room.status==='ended'&&Number.isSafeInteger(room.endedAtMs)&&room.endedAtMs>=room.startedAtMs&&room.endedAtMs<=time&&
    receipt?.schemaVersion===1&&receipt.source==='conversation-service-v2'&&receipt.uid===uid&&receipt.roomId===data.roomId&&
    receipt.status==='ended'&&receipt.endedAtMs===room.endedAtMs&&receipt.messageCount===room.messageCount&&
    room.contentRevision===receipt.contentRevision&&room.contentRevision===data.contentRevision&&
    room.messageCount===resident.source.messages.length&&data.fixtureDigest===resident.digest,
   'failed-precondition','qa-snapshot-not-confirmed');
   need(now()<trial.expiresAtMs,'permission-denied','qa-trial-inactive');
   return summarizeDemonstratedFixture({fixture:resident.source,roomId:data.roomId,owner:uid,
    participant:role,snapshotDigest:resident.preparedDigest});
  });
 };
}

// Only this export is intended for the separate QA function package. Nothing
// in the application registers it; packaging and deployment are separate.
export function registerVerifiedObservationsQaRead({projectId,db,onCall,HttpsError}) {
 const withReadSnapshot=body=>db.runTransaction(tx=>body(async path=>{
  const snapshot=await tx.get(db.doc(path));
  return snapshot.exists?snapshot.data():null;
 }),{readOnly:true});
 const handle=makeVerifiedObservationsQaRead({projectId,withReadSnapshot});
 return {getVerifiedConversationObservationsQaV1:onCall(OPTIONS,async request=>{
  try {return await handle(request);}
  catch(error) {
   if(error instanceof QaReadError)throw new HttpsError(error.code,error.message);
   throw new HttpsError('internal','qa-read-failed');
  }
 })};
}
