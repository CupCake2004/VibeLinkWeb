const roomIdPattern=/^[A-Za-z0-9_-]{8,128}$/;
const source=(uid,id)=>`conversation_memberships/${uid}/analysis_sources/${id}`;
const roomPath=id=>'conversation_sessions/'+id;
const roomFields=['status','encryptionMode','participants','startedAtMs','endsAtMs','endedAtMs','endReason','messageCount','contentRevision'];
const need=(condition,code)=>{if(!condition)throw Object.assign(Error(code),{code});};

export async function inspectRerunCarryover({db,pair,previous,previousReport,now=Date.now()}){
 const uids=Object.values(pair);
 const rows=previousReport.firestore?.rooms;
 need(previous.project===previousReport.project&&previous.startsAtMs===previousReport.startsAtMs&&
  previous.expiresAtMs===previousReport.expiresAtMs&&previousReport.revocation?.confirmed===true&&
  previousReport.invokerRollback?.confirmed===true&&previousReport.previousRoomsUnchanged===true&&
  previousReport.completedSlots?.join()==='A,B'&&rows?.map(r=>r.slot).join()==='A,B,C'&&
  rows.every((r,i)=>r.encryptionMode==='e2ee-v1'&&r.confirmed===[2,3,2][i]&&r.roomStatus===(i===2?'active':'ended')&&
   r.endedEvent===(i!==2)&&r.receipts?.join()===(i===2?'0,0':'1,1')),'rerun-previous-result-not-closed');
 const members=(await Promise.all(uids.map(uid=>db.get('conversation_memberships/'+uid,['roomId','status'])))).map(x=>x?.value);
 const id=members[0]?.roomId;
 need(roomIdPattern.test(id??'')&&!previous.priorRooms?.includes(id)&&
  members.every(r=>r?.roomId===id&&r.status===members[0]?.status)&&['active','ended'].includes(members[0].status),
  'rerun-unexpected-prior-membership');
 const room=(await db.get(roomPath(id),roomFields))?.value;
 need(room?.status===members[0].status&&room.encryptionMode==='e2ee-v1'&&room.messageCount===2&&
  Array.isArray(room.participants)&&room.participants.length===2&&uids.every(uid=>room.participants.includes(uid))&&
  Number.isSafeInteger(room.startedAtMs)&&room.startedAtMs>=previous.startsAtMs&&room.startedAtMs<previous.expiresAtMs&&
  Number.isSafeInteger(room.endsAtMs)&&room.endsAtMs>room.startedAtMs&&room.endsAtMs<previous.expiresAtMs&&
  Number.isSafeInteger(room.contentRevision),'rerun-unexpected-prior-c');
 need(room.endsAtMs<=now,'rerun-prior-c-still-running');
 const carryover={id,expiresAtMs:room.endsAtMs,contentRevision:room.contentRevision,needsSettlement:room.status==='active'};
 if(!carryover.needsSettlement)await confirmRerunCarryover({db,pair,carryover,startsAtMs:now});
 else{
  const pending=await Promise.all([db.get(roomPath(id)+'/events/session_ended',['type']),
   ...uids.map(uid=>db.get(source(uid,id),['status']))]);
  need(pending.every(r=>r===null),'rerun-prior-c-active-with-terminal-data');
 }
 return carryover;
}

export async function confirmRerunCarryover({db,pair,carryover,startsAtMs}){
 const {id,expiresAtMs,contentRevision}=carryover,uids=Object.values(pair);
 const [row,event,...receipts]=await Promise.all([
  db.get(roomPath(id),roomFields),db.get(roomPath(id)+'/events/session_ended',['type']),
  ...uids.map(uid=>db.get(source(uid,id),['uid','status','endedAtMs','messageCount','contentRevision'])),
 ]);
 const room=row?.value;
 need(room?.status==='ended'&&room.endReason==='expired'&&room.endedAtMs===expiresAtMs&&expiresAtMs<startsAtMs&&
  room.encryptionMode==='e2ee-v1'&&room.participants?.length===2&&uids.every(uid=>room.participants.includes(uid))&&
  room.messageCount===2&&room.contentRevision===contentRevision&&event?.value.type==='session_ended'&&
  receipts.every((r,i)=>r?.value.uid===uids[i]&&r.value.status==='ended'&&r.value.endedAtMs===expiresAtMs&&
   r.value.messageCount===2&&r.value.contentRevision===contentRevision),'rerun-prior-c-settlement-unconfirmed');
 return {confirmed:true,excludedFromNewWindow:true,receipts:receipts.length};
}
