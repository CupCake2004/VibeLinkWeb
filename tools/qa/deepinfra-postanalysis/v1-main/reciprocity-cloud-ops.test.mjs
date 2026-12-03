import test from 'node:test';
import assert from 'node:assert/strict';
import {activatePlan,closePlan,cloudTransport} from './reciprocity-cloud-ops.mjs';

const {v2,e2ee,pilot,p2Pilot,control}={
 v2:['P1','P2'].map((_,i)=>`conversation_v2_pilots/qa-structural-p${i+1}-7c92`),
 e2ee:['P1','P2'].map((_,i)=>`conversation_e2ee_pilots/qa-structural-p${i+1}-7c92`),
 pilot:'conversation_reciprocity_pilots/qa-structural-p1-7c92',
 p2Pilot:'conversation_reciprocity_pilots/qa-structural-p2-7c92',
 control:'conversation_analytics_rollout/v1_reciprocity',
};
const documentPath=write=>write.update.name.split('/documents/').at(-1);
function initial(){
 const originalTrialId='original-trial-id',rolloutId='reciprocity-qa-new-rollout';
 const docs=Object.fromEntries([...v2,...e2ee].map(path=>[path,{updateTime:'initial',
  fields:{uid:{stringValue:path.split('/').at(-1)},schemaVersion:{integerValue:'1'},
   enabled:{booleanValue:false},expiresAtMs:{integerValue:'1'},trialId:{stringValue:originalTrialId}}}]));
 for(const path of [pilot,p2Pilot,control])docs[path]=null;
 const receipt={originalTrialId,rolloutId,expiresAtMs:56000,baseline:Object.fromEntries(v2.map(path=>[path,docs[path].fields]))};
 return {docs,receipt};
}
function apply(docs,changes){
 return {...docs,...Object.fromEntries(changes.map(write=>[documentPath(write),
  {updateTime:'modified',fields:write.update.fields}]))};
}

test('enable exactly two existing V2 grants and a P1-only rollout without reactivating the old E2EE gates',()=>{
 const {docs,receipt}=initial();
 const action=activatePlan(docs,receipt);
 assert.deepEqual(action.map(documentPath),[...v2,control,pilot]);
 assert.deepEqual(action.map(x=>x.currentDocument),[{updateTime:'initial'},{updateTime:'initial'},{exists:false},{exists:false}]);
 assert.equal(action[3].update.fields.expiresAtMs.integerValue,String(receipt.expiresAtMs));
 assert.equal(action[3].update.fields.rolloutId.stringValue,receipt.rolloutId);
 docs[e2ee[1]].fields.enabled={booleanValue:true};
 assert.throws(()=>activatePlan(docs,receipt),/old-structural-grants-not-closed/);
});

test('individual revocation does not alter Auth/V2/control; shutdown restores only the original V2 records',()=>{
 const {docs,receipt}=initial();
 const started=apply(docs,activatePlan(docs,receipt));
 const revoke=closePlan(started,receipt,true);
 assert.deepEqual(revoke.map(documentPath),[pilot]);
 const revoked=apply(started,revoke);
 const stop=closePlan(revoked,receipt);
 assert.deepEqual(stop.map(documentPath),[control,...v2]);
 const finished=apply(revoked,stop);
 assert.deepEqual(v2.map(path=>finished[path].fields),v2.map(path=>docs[path].fields));
 assert.deepEqual(closePlan(finished,receipt),[]);
 started[v2[0]].fields={...started[v2[0]].fields,ignoredUpdate:{stringValue:'do-not-overwrite'}};
 assert.throws(()=>closePlan(started,receipt),/v2-grant-changed-do-not-overwrite/);
});

test('transport rejects other projects, password changes, E2EE changes and a grant to P2 before credentials',async()=>{
 const api=cloudTransport(()=>assert.fail('must not get a token'),()=>assert.fail('must not reach network'));
 const base='https://firestore.googleapis.com/v1/projects/vibelink-structural-qa-7c92/databases/(default)/documents';
 const identity='https://identitytoolkit.googleapis.com/v1/projects/vibelink-structural-qa-7c92/accounts:update?fields=localId';
 await assert.rejects(api(identity,{localId:'qa-structural-p1-7c92',disableUser:false,password:'forbidden'}),/outside-qa-scope/);
 for(const path of [...e2ee,p2Pilot])
  await assert.rejects(api(base+':commit',{writes:[{update:{name:base.split('/v1/')[1]+'/'+path}}]}),/outside-qa-scope/);
 await assert.rejects(api(base.replace('vibelink-structural-qa-7c92','vibelink3-888ba')+'/'+v2[0]),/outside-qa-scope/);
});
