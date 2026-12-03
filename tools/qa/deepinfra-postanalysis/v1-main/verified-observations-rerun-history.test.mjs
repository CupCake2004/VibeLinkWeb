import assert from 'node:assert/strict';
import {test} from 'node:test';
import {inspectRerunCarryover,confirmRerunCarryover} from './verified-observations-rerun-history.mjs';

function fixture(){
 const pair={P1:'qa-p1',P2:'qa-p2'}, participants=Object.values(pair), id='old-c-physical';
 const path='conversation_sessions/'+id;
 const previous={project:'qa',startsAtMs:10,expiresAtMs:100,priorRooms:['other-old-room']};
 const previousReport={...previous,revocation:{confirmed:true},invokerRollback:{confirmed:true},
  previousRoomsUnchanged:true,completedSlots:['A','B'],firestore:{rooms:['A','B','C'].map((slot,i)=>({
   slot,roomStatus:i===2?'active':'ended',encryptionMode:'e2ee-v1',confirmed:[2,3,2][i],
   endedEvent:i!==2,receipts:i===2?[0,0]:[1,1],
  }))}};
 const docs=new Map(participants.map(uid=>['conversation_memberships/'+uid,{roomId:id,status:'active'}]));
 docs.set(path,{status:'active',encryptionMode:'e2ee-v1',participants,startedAtMs:22,endsAtMs:55,messageCount:2,contentRevision:2});
 const db={get:async key=>docs.has(key)?{value:docs.get(key)}:null};
 function settle(){
  Object.assign(docs.get(path),{status:'ended',endReason:'expired',endedAtMs:55});
  docs.set(path+'/events/session_ended',{type:'session_ended'});
  for(const uid of participants){
   docs.get('conversation_memberships/'+uid).status='ended';
   docs.set('conversation_memberships/'+uid+'/analysis_sources/'+id,{uid,status:'ended',endedAtMs:55,messageCount:2,contentRevision:2});
  }
 }
 return {db,pair,docs,path,id,settle,previous,previousReport};
}

test('only a confirmed expired C can be retired; a running C stops before access',async()=>{
 const f=fixture();
 await assert.rejects(inspectRerunCarryover({...f,now:54}),{code:'rerun-prior-c-still-running'});
 const carryover=await inspectRerunCarryover({...f,now:80});
 assert.deepEqual(carryover,{id:f.id,expiresAtMs:55,contentRevision:2,needsSettlement:true});
 await assert.rejects(confirmRerunCarryover({...f,carryover,startsAtMs:81}),{code:'rerun-prior-c-settlement-unconfirmed'});
 f.settle();
 assert.deepEqual(await confirmRerunCarryover({...f,carryover,startsAtMs:81}),{confirmed:true,excludedFromNewWindow:true,receipts:2});
 await assert.rejects(confirmRerunCarryover({...f,carryover,startsAtMs:55}),{code:'rerun-prior-c-settlement-unconfirmed'});
 const terminal=await inspectRerunCarryover({...f,now:80});
 assert.equal(terminal.needsSettlement,false);
});

test('wrong owner, mismatched membership, or unconfirmed prior rollback fail closed',async()=>{
 const f=fixture();
 f.previousReport.revocation.confirmed=false;
 await assert.rejects(inspectRerunCarryover({...f,now:80}),{code:'rerun-previous-result-not-closed'});
 f.previousReport.revocation.confirmed=true;
 f.docs.get('conversation_memberships/qa-p2').roomId='unrelated-room';
 await assert.rejects(inspectRerunCarryover({...f,now:80}),{code:'rerun-unexpected-prior-membership'});
 f.docs.get('conversation_memberships/qa-p2').roomId=f.id;
 const carryover=await inspectRerunCarryover({...f,now:80});
 f.settle();
 f.docs.get('conversation_memberships/qa-p2/analysis_sources/'+f.id).uid='someone-else';
 await assert.rejects(confirmRerunCarryover({...f,carryover,startsAtMs:81}),{code:'rerun-prior-c-settlement-unconfirmed'});
});
