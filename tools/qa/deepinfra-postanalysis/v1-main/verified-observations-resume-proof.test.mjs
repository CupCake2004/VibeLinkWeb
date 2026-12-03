import assert from 'node:assert/strict';
import {once} from 'node:events';
import {request} from 'node:http';
import {test} from 'node:test';
import express from 'express';
import {createAttendedObservationTrial} from './verified-observations-attended.mjs';
import {firstObservationFailure,resumeTracePassed} from './verified-observations-resume-evidence.mjs';
import {loadFactualOverview} from '../../../../frontend/analytics/analytics.factual.mjs';
import {VERIFIED_OBSERVATIONS_QA_MODE,VERIFIED_OBSERVATIONS_QA_QUERY,verifiedObservationQaReceiptScope,structuralQaLedgerKey}
 from '../../../../frontend/app/structural-cloud-qa.mjs';

const rows=entries=>entries.map(([stage,code])=>({stage,code}));
const B=rows([
 ['route','observation-resume'],['claim','acquired'],['terminal','confirmed'],['input','verified'],['request','invoked'],
 ['network','fetch-invoked'],['network','http-200'],['response','accepted-observations'],['storage','stored-observations'],
 ['storage','erased'],['card-read','factual-record'],['card','observed'],['render','observed'],
]);
test('return proof requires the ordered resume, observed HTTP 200, saved observation and actual render',()=>{
 assert(resumeTracePassed({B}));
 assert(!resumeTracePassed({B:rows([['route','generic']]).concat(B)}));
 assert(!resumeTracePassed({B:B.filter(r=>r.code!=='http-200')}));
 assert(!resumeTracePassed({B:B.map(r=>r.code==='observation-resume'?{...r,code:'observation-live'}:r)}));
 assert(!resumeTracePassed({B:B.filter(r=>r.stage!=='render')}));
 assert.deepEqual(firstObservationFailure(B.slice(0,6).concat(rows([['network','http-403'],['request','functions/permission-denied'],
  ['storage','stored-factual-only']]))),{stage:'network',code:'http-403',http:'http-403'});
 assert.deepEqual(firstObservationFailure(rows([['route','generic'],['storage','erased']])),{stage:'route',code:'generic',http:null});
});

test('scope uses valid QA receipts only within the window; default selection and old local ledger are unchanged',async()=>{
 const loc={origin:'http://127.0.0.1:5542',search:VERIFIED_OBSERVATIONS_QA_QUERY};
 const common={mode:VERIFIED_OBSERVATIONS_QA_MODE,startsAtMs:10,expiresAtMs:20,firebase:{projectId:'test'},trialId:'fixed'};
 const cfg={...common,observationResumeQa:true};
 assert.equal(verifiedObservationQaReceiptScope(loc,common,15),undefined);
 assert.equal(verifiedObservationQaReceiptScope({...loc,origin:'https://example.invalid'},cfg,15),undefined);
 assert.notEqual(structuralQaLedgerKey(common,'synthetic'),structuralQaLedgerKey(cfg,'synthetic'));
 const fetchPage=async()=>({schemaVersion:2,source:'conversation-service-v2',window:'page',generation:1,hasMore:false,
  examinedSources:8,sources:[1,2,3,10,11,12,13,20].map(endedAtMs=>({
   roomId:'id-'+endedAtMs,endedAtMs,messageCount:endedAtMs===11?0:2,completedPulseRounds:0,sharedPulseChoices:0,
   completedDiscoveryRounds:0,firstTryDiscoveries:0,afterHintDiscoveries:0,
  }))});
 assert.deepEqual((await loadFactualOverview(fetchPage)).roomIds,['id-1','id-2','id-3']);
 assert.deepEqual((await loadFactualOverview(fetchPage,{receiptScope:verifiedObservationQaReceiptScope(loc,cfg,15)})).roomIds,
  ['id-10','id-12','id-13']);
});

test('P2 must leave B while it is active and cannot return until P1 confirms the second receipt',async()=>{
 const evidence={completedSlots:[]}, bound=[];
 const qa=createAttendedObservationTrial({server:express(),appUrl:'/fixture-app',evidence,
  credentials:[{role:'P1'},{role:'P2'}],oldRoomId:'old-room',bind:async(i,id)=>bound.push(id),stopped:()=>false,
  enable:async()=>({}),resumeProbe:true,checkDeparture:async id=>id==='new-room-b'});
 const listener=qa.server.listen(0,'127.0.0.1');await once(listener,'listening');
 const call=(role,path,body)=>new Promise((resolve,reject)=>{
  const req=request({hostname:'127.0.0.1',port:listener.address().port,path:new URL(qa.entries[role]).pathname+path,
   method:body?'POST':'GET',headers:{host:'127.0.0.1:5542',origin:'http://127.0.0.1:5542','sec-fetch-site':'same-origin',
    'content-type':'application/json'}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});
  req.on('error',reject);req.end(body?JSON.stringify(body):undefined);
 });
 const check=async(role,path,body,status=204)=>assert.equal(await call(role,path,body),status);
 const p=(count,ids)=>({action:'progress',count,ids});
 const room=ids=>({action:'room',ids});
 const scan={phase:'done',auth:true,provider:true,posts:1,http:200,authorization:true,appCheck:true};
 try{
  for(const [i,role] of ['P1','P2'].entries()){
   await check(role,'/access',{provider:true,profile:(i+1)+'0000000-0000-0000-0000-000000000000'},200);
   await check(role,'/scan',scan);
  }
  for(const role of ['P1','P2'])await check(role,'/record',p(0,[]));
  for(const role of ['P1','P2'])await check(role,'/record',room(['new-room-a']));
  for(const role of ['P1','P2'])await check(role,'/record',p(1,['new-room-a']));
  const ids=['new-room-a','new-room-b'];
  for(const role of ['P1','P2'])await check(role,'/record',room(ids));
  await check('P1','/hold',null,412);
  await check('P2','/hold',null,200);
  await check('P1','/record',p(2,ids),409);
  await check('P2','/record',{action:'parked'});
  await check('P2','/record',{action:'returned'},409);
  await check('P1','/record',p(2,ids));
  await check('P2','/record',p(2,ids),409);
  await check('P2','/record',{action:'returned'});
  await check('P2','/record',p(2,ids));
  assert.deepEqual(evidence.browser.resume,{parked:true,returned:true,proof:null});
  assert.deepEqual(evidence.completedSlots,['A','B']);
  assert.deepEqual(bound,ids);
 }finally{qa.abort('test-cleanup');await qa.settle();listener.close();}
});
