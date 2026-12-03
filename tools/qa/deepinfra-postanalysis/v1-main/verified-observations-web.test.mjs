import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {demonstratedFixtures} from './demonstrated-fixtures.mjs';
import {createStructuralCloudServer,validateApprovedStructuralTrial} from './structural-cloud-serve.mjs';
import {verifiedObservationsCloudQaRequested,VERIFIED_OBSERVATIONS_QA_MODE,VERIFIED_OBSERVATIONS_QA_PAIR,
 VERIFIED_OBSERVATIONS_QA_QUERY,VERIFIED_OBSERVATIONS_QA_TRIAL} from '../../../../frontend/app/structural-cloud-qa.mjs';
import {fetchVerifiedQaObservation,matchingVerifiedQaDigest} from '../../../../frontend/analysis/indicators/verified-observations-cloud-qa.mjs';

const {firebase}=JSON.parse(await readFile(new URL('./structural-cloud-config.example.json',import.meta.url),'utf8'));
const plan=JSON.parse(await readFile(new URL('./demonstrated-firebase-qa-plan.json',import.meta.url),'utf8'));
const now=1_800_000_000_000;
const accounts=VERIFIED_OBSERVATIONS_QA_PAIR.map((uid,i)=>({uid,role:`P${i+1}`}));
const config={schemaVersion:1,mode:VERIFIED_OBSERVATIONS_QA_MODE,trialId:VERIFIED_OBSERVATIONS_QA_TRIAL,accounts,
 firebase:{...firebase,apiKey:'AIza'+'x'.repeat(35)},appCheckProvider:'recaptcha-enterprise',appCheckSiteKey:'dummy_'.repeat(8),
 startsAtMs:now,expiresAtMs:now+60*60_000};

function fixture(i) {
 const {source}=demonstratedFixtures()[i];
 return {context:{index:i,accounts,trialId:config.trialId},room:{roomId:`real-cloud-room-${i}`,status:'ended',
  encryptionMode:'e2ee-v1',participants:VERIFIED_OBSERVATIONS_QA_PAIR,messageCount:source.messages.length,contentRevision:source.messages.length},
 messages:source.messages.map(m=>({id:`original-message-${m.position}`,body:m.parts.map(p=>p.text).join(''),
  senderUid:accounts.find(a=>a.role===m.author).uid,sentAtMs:m.sentAtMs}))};
}

test('observation QA has a distinct loopback route, exact pair and one-hour ceiling',()=>{
 const approved=validateApprovedStructuralTrial(config,now);
 const url={origin:'http://127.0.0.1:5542',search:VERIFIED_OBSERVATIONS_QA_QUERY};
 assert.equal(createStructuralCloudServer(config,()=>now).appUrl,'/frontend/app/app.html'+url.search);
 assert(verifiedObservationsCloudQaRequested(url,approved,now));
 assert(!verifiedObservationsCloudQaRequested({...url,origin:'http://127.0.0.1:5501'},approved,now));
 assert(!verifiedObservationsCloudQaRequested({...url,search:url.search+'&directPilot=1'},approved,now));
 assert(!verifiedObservationsCloudQaRequested(url,approved,config.expiresAtMs));
 assert.throws(()=>validateApprovedStructuralTrial({...config,accounts:[...accounts].reverse()},now),/invalid-structural/);
 assert.throws(()=>validateApprovedStructuralTrial({...config,expiresAtMs:config.expiresAtMs+1},now),/invalid-structural/);
});

test('web hashes all three fixed fixtures, rejecting shifts in text, owner and chronological order',async()=>{
 for(let i=0;i<3;i++){
  const {context,room,messages}=fixture(i);
  assert.equal(await matchingVerifiedQaDigest(context,room,[...messages].reverse()),plan.fixtures[i].digest);
  assert.equal(await matchingVerifiedQaDigest(context,room,messages.map((m,j)=>j?m:{...m,body:m.body+' '})),null);
  assert.equal(await matchingVerifiedQaDigest(context,room,messages.map((m,j)=>j?m:{...m,senderUid:'foreign'})),null);
  assert.equal(await matchingVerifiedQaDigest(context,room,messages.map((m,j)=>j?m:{...m,sentAtMs:messages.at(-1).sentAtMs+1})),null);
 }
});

test('only a single ownerless request is sent for a confirmed fixture; a P2 response is rejected for P1',async()=>{
 const owner=accounts[0].uid, {context,room,messages}=fixture(1), calls=[];
 const options={context,room,messages,owner,isCurrent:()=>true,callOnce:async payload=>{calls.push(payload);return {version:1,roomId:room.roomId,owner,codes:['receipt-only']};}};
 const result=await fetchVerifiedQaObservation(options);
 assert.deepEqual(calls,[{trialId:context.trialId,roomId:room.roomId,contentRevision:3,fixtureDigest:plan.fixtures[1].digest}]);
 assert.deepEqual(result.codes,['receipt-only']);
 for(const override of [{messages:messages.slice(1)},{room:{...room,status:'active'}},{room:{...room,contentRevision:null}},{isCurrent:()=>false}]){
  assert.equal(await fetchVerifiedQaObservation({...options,...override}),null);
 }
 assert.equal(calls.length,1);
 assert.equal(await fetchVerifiedQaObservation({...options,callOnce:async()=>({...result,owner:accounts[1].uid})}),null);
});
