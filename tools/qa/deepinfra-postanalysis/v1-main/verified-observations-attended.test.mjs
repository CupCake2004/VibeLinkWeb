import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {request as localRequest} from 'node:http';
import express from 'express';
import {createAttendedObservationTrial,recoveryPassed,inspectAttendedDisplay} from './verified-observations-attended.mjs';

const passed={provider:true,auth:true,posts:1,http:200,authorization:true,appCheck:true,phase:'done'};
const codes={P1:[['offered-choice'],['receipt-only'],[]],P2:[[],['clarified-meaning'],[]]};
function fixture(role,stage,visit){
 const expected=codes[role].map((x,i)=>role==='P1'&&i===1&&['deleted','final'].includes(stage)?null:x);
 return {action:'display',stage,visit,local:expected.map(x=>({codes:x,fields:x?['codes','owner','roomId','version']:[],
  ownerMatches:x!==null,encrypted:x!==null,messageRecords:0})),
 ui:expected.map(x=>({state:x===null?'unavailable':x.length?'observed':'none',codes:x??[]}))};
}
test('both headers, a single 200, personal codes and zero local message records required',()=>{
 assert.equal(recoveryPassed(passed),true);
 for(const [key,value] of Object.entries({provider:false,auth:false,posts:2,http:401,authorization:false,appCheck:false}))
  assert.equal(recoveryPassed({...passed,[key]:value}),false,key);
 const {local,ui}=fixture('P2','final');
 assert.equal(inspectAttendedDisplay('P2','final',local,ui),true);
 assert.equal(inspectAttendedDisplay('P1','final',local,ui),false);
 assert.equal(inspectAttendedDisplay('P2','final',[{...local[0],messageRecords:1},...local.slice(1)],ui),false);
 assert.equal(inspectAttendedDisplay('P2','final',local,[...ui.slice(0,1),{state:'unavailable',codes:[]},ui[2]]),false);
});

test('attended HTTP state machine: isolate profiles, gate room binding, then require reload and deletion evidence',async()=>{
 const evidence={completedSlots:[]}, bound=[], activated=[];
 const app=express();
 const trial=createAttendedObservationTrial({server:app,appUrl:'/frontend/app/app.html?fixture=1',
  evidence,credentials:[{role:'P1'},{role:'P2'}],oldRoomId:'old-room-x',stopped:()=>false,
  bind:async(i,id)=>{bound.push([i,id]);},enable:async row=>{activated.push(row.role);return {account:row.role};}});
 const socket=trial.server.listen(0,'127.0.0.1');await once(socket,'listening');
 const paths=Object.fromEntries(Object.entries(trial.entries).map(([role,url])=>[role,new URL(url).pathname]));
 const post=(role,path,body,origin='http://127.0.0.1:5542')=>new Promise((resolve,reject)=>{
  const req=localRequest({hostname:'127.0.0.1',port:socket.address().port,path:paths[role]+path,method:'POST',
   headers:{Host:'127.0.0.1:5542',Origin:origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'}},
  res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});
  req.on('error',reject);req.end(JSON.stringify(body));
 });
 const status=async(role,path,data,want=204)=>{assert.equal(await post(role,path,data),want);};
 const prof1='10000000-0000-0000-0000-000000000000',prof2='20000000-0000-0000-0000-000000000000';
 try{
  assert.equal(await post('P1','/access',{provider:true,profile:prof1},'https://unrelated.example'),403);
  await status('P1','/access',{provider:true,profile:prof1},200);
  await status('P2','/access',{provider:true,profile:prof1},409);
  await status('P1','/scan',passed);
  await status('P1','/record',{action:'progress',count:0,ids:[]},403);
  await status('P2','/access',{provider:true,profile:prof2},200);
  await status('P2','/scan',passed);
  for(const role of ['P1','P2'])await status(role,'/record',{action:'progress',count:0,ids:[]});
  const ids=[];
  for(let n=0;n<3;n++){
   ids.push('room-fixture-'+n);
   await status('P1','/record',{action:'room',ids});
   assert.equal(bound.length,n);
   await status('P2','/record',{action:'room',ids});
   assert.deepEqual(bound.at(-1),[n,ids[n]]);
   for(const role of ['P1','P2'])await status(role,'/record',{action:'progress',count:n+1,ids});
  }
  for(const role of ['P1','P2']){
   await status(role,'/record',fixture(role,'initial',prof1));
   await status(role,'/record',fixture(role,'reload',prof1),409);
   await status(role,'/record',fixture(role,'reload',prof2));
  }
  await status('P2','/record',fixture('P2','deleted',prof2),409);
  await status('P2','/record',fixture('P2','final',prof1),409);
  await status('P1','/record',fixture('P1','deleted',prof2));
  for(const role of ['P1','P2'])await status(role,'/record',fixture(role,'final',prof1));
  for(const role of ['P1','P2'])await status(role,'/record',{action:'negative',wrongOwner:'functions/invalid-argument',oldRoom:'permission-denied'});
  assert.equal(await trial.result,true);
  assert.deepEqual(activated,['P1','P2']);
  assert.deepEqual(evidence.completedSlots,['A','B','C']);
 }finally{trial.abort('test-cleanup');await trial.settle();socket.close();}
});

test('rerun does not open the app before the expired C is confirmed independently',async()=>{
 const validNegative={
  noAuth:{http:401,unauthenticated:true,hasAuth:false,hasAppCheck:true},
  noAppCheck:{http:401,unauthenticated:true,hasAuth:true,hasAppCheck:false},
 };
 for(const variant of ['not-sent','cloud-rejected','confirmed']){
  const evidence={completedSlots:[]};
  let reads=0;
  const trial=createAttendedObservationTrial({server:express(),appUrl:'/frontend/app/app.html?fixture=1',
   evidence,credentials:[{role:'P1'},{role:'P2'}],oldRoomId:'old-room-x',stopped:()=>false,
   invokerProof:true,enable:async()=>({}),rerun:{needsSettlement:true,confirm:async()=>{
    reads++;
    if(variant==='cloud-rejected')throw Error('test terminal event missing');
    return {confirmed:true,excludedFromNewWindow:true,receipts:2};
   }}});
  const socket=trial.server.listen(0,'127.0.0.1');await once(socket,'listening');
  const post=(role,suffix,body)=>new Promise((resolve,reject)=>{
   const req=localRequest({hostname:'127.0.0.1',port:socket.address().port,path:new URL(trial.entries[role]).pathname+suffix,
    method:'POST',headers:{Host:'127.0.0.1:5542',Origin:'http://127.0.0.1:5542','Sec-Fetch-Site':'same-origin','Content-Type':'application/json'}},
   res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});
   req.on('error',reject);req.end(JSON.stringify(body));
  });
  try{
   assert.equal(await post('P2','/access',{provider:true,profile:'20000000-0000-0000-0000-000000000000'}),200);
   assert.equal(await post('P2','/scan',passed),204);
   assert.equal(trial.ready(),false);
   assert.equal(await post('P1','/access',{provider:true,profile:'10000000-0000-0000-0000-000000000000'}),200);
   assert.equal(await post('P1','/scan',{...passed,negative:validNegative,priorCResume:variant!=='not-sent'}),204);
   assert.equal(reads,variant==='not-sent'?0:1);
   assert.equal(trial.ready(),variant==='confirmed');
   if(variant==='confirmed')assert.equal(evidence.priorC.confirmed,true);
   else{
    assert.equal(await trial.result,false);
    assert.equal(evidence.browser.stopReason,'prior-c-expiry-not-confirmed');
   }
  }finally{trial.abort('test-cleanup');await trial.settle();socket.close();}
 }
});
