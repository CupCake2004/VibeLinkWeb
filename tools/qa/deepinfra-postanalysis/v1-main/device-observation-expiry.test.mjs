import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from 'node:http';
import {once} from 'node:events';
import {selectExpiredRoom,verifySettlement,RESUME_URL} from './device-observation-expiry-cloud.mjs';
import {openExpiryPage} from './device-observation-expiry-server.mjs';
import {accounts,TRIAL,PROJECT,ORIGIN,WINDOW_MS} from './device-observation-live-scenario.mjs';

const roomId='expiry_qa_room',uids=accounts.map(x=>x.uid),prior={project:PROJECT,trial:TRIAL,startsAtMs:1000,expiresAtMs:1000+WINDOW_MS};
const room={status:'active',mode:'anonymous',encryptionMode:'e2ee-v1',participants:uids,
 startedAtMs:1100,endsAtMs:901100,messageCount:2,encryptedMessageCount:2,contentRevision:2};
const members=uids.map(()=>({roomId,status:'active'}));
const input={prior,members,room,now:prior.expiresAtMs+100};

test('only the same expired two-message E2EE room within the closed trial is eligible',()=>{
 assert.deepEqual(selectExpiredRoom(input),{id:roomId,expiresAtMs:room.endsAtMs,status:'active',contentRevision:2});
 for(const changed of [
  {...input,now:room.endsAtMs-1},
  {...input,room:{...room,startedAtMs:999}},
  {...input,room:{...room,encryptionMode:'plaintext'}},
  {...input,room:{...room,participants:[uids[0],'stranger']}},
  {...input,room:{...room,encryptedMessageCount:1}},
  {...input,members:[members[0],{...members[1],roomId:'another_qa_room'}]},
 ])assert.throws(()=>selectExpiredRoom(changed),/expiry-/);
});

test('an ended room is not sufficient: both memberships, receipts and original expiry must match',()=>{
 const ended={...room,status:'ended',endReason:'expired',endedAtMs:room.endsAtMs};
 const owners=members.map(m=>({...m,status:'ended'}));
 const event={type:'session_ended',endReason:'expired',endedAtMs:room.endsAtMs};
 const receipts=uids.map(uid=>({uid,status:'ended',endedAtMs:room.endsAtMs,messageCount:2,contentRevision:2}));
 const target=selectExpiredRoom(input);
 assert.equal(verifySettlement(target,ended,owners,event,receipts),true);
 assert.equal(verifySettlement(target,ended,members,event,receipts),false);
 assert.equal(verifySettlement(target,ended,owners,event,[...receipts].reverse()),false);
 assert.equal(verifySettlement(target,ended,owners,{...event,endedAtMs:room.endsAtMs+1},receipts),false);
});

test('the attended page serves only the expiry operation and arms P1 once after a same-origin POST',async()=>{
 let activations=0;
 const page=openExpiryPage({ready:{target:selectExpiredRoom(input),firebase:{},siteKey:'synthetic'},
  authorize:async()=>{activations++;return {email:'fake@example.test',password:'test-only'};},stopped:()=>false});
 const srv=page.server.listen(0,'127.0.0.1');await once(srv,'listening');
 const base=new URL(page.entry).pathname;
 const send=(suffix,data,origin=ORIGIN)=>new Promise((resolve,reject)=>{
  const req=request({hostname:'127.0.0.1',port:srv.address().port,path:base+suffix,method:data?'POST':'GET',
   headers:{Host:'127.0.0.1:5542',Origin:origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'}},res=>{
    let text='';res.on('data',s=>text+=s);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,text}));
   });req.on('error',reject);req.end(data?JSON.stringify(data):undefined);
 });
 try{
  const entry=await send('');
  assert.equal(entry.status,200);
  assert(entry.headers['content-security-policy'].includes(RESUME_URL));
  assert(!entry.headers['content-security-policy'].includes('startConversation'));
  const script=await send('/browser.mjs');
  assert.equal(script.status,200);
  assert(script.text.includes('resumeConversationV2')&&!script.text.includes('startConversation'));
  assert.equal(activations,0);
  assert.equal((await send('/access',{attested:true},'https://wrong.test')).status,403);
  assert.equal((await send('/access',{attested:false})).status,409);
  assert.equal((await send('/access',{attested:true})).status,200);
  assert.equal((await send('/access',{attested:true})).status,409);
  assert.equal(activations,1);
  assert.equal((await send('/result',{stage:'done',authorized:true,posts:1,http:200,ended:true,private:'discard-this'})).status,204);
  assert(!JSON.stringify(await page.result).includes('discard-this'));
 }finally{page.abort();srv.close();}
});
