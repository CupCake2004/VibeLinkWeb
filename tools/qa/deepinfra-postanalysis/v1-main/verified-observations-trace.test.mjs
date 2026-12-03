import assert from 'node:assert/strict';
import {test} from 'node:test';
import {appendObservationQaTrace,readObservationQaTrace,observeVerifiedQaTransport,verifiedQaErrorCodes}
 from '../../../../frontend/analysis/indicators/verified-observations-trace.mjs';
import {chooseVerifiedQaResumeEnd,finalizeBeforeGenericRetention}
 from '../../../../frontend/analysis/indicators/verified-observations-cloud-qa.mjs';

test('diagnostic persists only allowlisted states, separated by QA participant',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 const append=(stage,code,role='P1')=>appendObservationQaTrace('B',stage,code,storage,role);
 append('input','verified');append('input','verified');
 append('network','http-403');append('network','http-999');append('network','Bearer synthetic-secret');
 append('request','functions/failed-precondition');append('request','functions/transcript-forbidden');
 append('response','accepted-empty','P2');
 assert.deepEqual(readObservationQaTrace(storage,'P1').B,[
  {stage:'input',code:'verified'},{stage:'network',code:'http-403'},{stage:'request',code:'functions/failed-precondition'},
 ]);
 assert.deepEqual(readObservationQaTrace(storage,'P2').B,[{stage:'response',code:'accepted-empty'}]);
 assert(!JSON.stringify([...values]).includes('synthetic-secret'));
 assert.deepEqual(verifiedQaErrorCodes({code:'functions/permission-denied',message:'qa-room-not-approved'}),
  ['functions/permission-denied','qa-room-not-approved']);
 assert.deepEqual(verifiedQaErrorCodes({code:'secret',message:'private transcript'}),['sdk-error']);
});

test('transport reports actual HTTP separately from SDK result and restores fetch',async()=>{
 const url='https://us-central1-vibelink-structural-qa-7c92.cloudfunctions.net/getVerifiedConversationObservationsQaV1';
 const rows=[], original=async()=>({status:403}), host={fetch:original};
 await observeVerifiedQaTransport(()=>host.fetch(url,{method:'POST',headers:{Authorization:'synthetic'}}),(...r)=>rows.push(r),host);
 assert.equal(host.fetch,original);
 assert.deepEqual(rows,[['network','fetch-invoked'],['network','http-403']]);
 rows.length=0;
 await observeVerifiedQaTransport(()=>host.fetch(url,{method:'OPTIONS'}),(...r)=>rows.push(r),host);
 assert.deepEqual(rows,[['network','not-observed']]);
 const broken=async()=>{throw Error('private error');};
 host.fetch=broken;rows.length=0;
 await assert.rejects(observeVerifiedQaTransport(()=>host.fetch(url,{method:'POST'}),(...r)=>rows.push(r),host));
 assert.equal(host.fetch,broken);
 assert.deepEqual(rows,[['network','fetch-invoked'],['network','fetch-rejected']]);
});

test('only an ended, tracked and consistently bound E2EE room takes the resume observation path',async()=>{
 const room={roomId:'fixture-room-b',status:'ended',encryptionMode:'e2ee-v1'}, context={index:1};
 const state={status:'ended',roomId:room.roomId,room};
 const find=id=>id===room.roomId?context:null;
 const end=chooseVerifiedQaResumeEnd(state,find);
 assert.deepEqual(end,{room,roomId:room.roomId,context});
 assert.equal(chooseVerifiedQaResumeEnd({...state,roomId:'wrong-room'},find),null);
 assert.equal(chooseVerifiedQaResumeEnd({...state,status:'active'},find),null);
 assert.equal(chooseVerifiedQaResumeEnd({...state,room:{...room,encryptionMode:'plaintext'}},find),null);
 assert.equal(chooseVerifiedQaResumeEnd(state,()=>null),null);
 const order=[];
 await finalizeBeforeGenericRetention(end,async()=>{await Promise.resolve();order.push('observe');},()=>order.push('retain'));
 assert.deepEqual(order,['observe','retain']);
});
