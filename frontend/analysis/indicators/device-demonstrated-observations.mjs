import {DEMONSTRATED_V1,readDemonstratedSummary} from './demonstrated-observations-v1.mjs';

const idPattern=/^[A-Za-z0-9_-]{8,128}$/u;
const maxMessages=128;

// Build only the proof context, not the inference prompt or any wire request.
// As in prepareDirect, consecutive messages by the same author are one turn
// (unless over 30 min apart). Every target receives only its earlier prefix.
export function buildDeviceProofPlan({room,roomId,owner,expectedParticipants,messages,onlineAdmission=null,confirmedLocal=false}){
 const admitted=confirmedLocal?
  onlineAdmission===null&&room?.schemaVersion===2&&
   (room.contentRevision==null||room.contentRevision===room.messageCount)&&
   (room.encryptedMessageCount==null||room.encryptedMessageCount===room.messageCount):
  onlineAdmission===null?
  room?.developmentOnly===true&&room.observationsOnly===true&&room.deviceObservations===true&&room.externalAllowed===false:
  onlineAdmission.project==='vibelink-structural-qa-7c92'&&onlineAdmission.roomId===roomId&&onlineAdmission.owner===owner&&
  onlineAdmission.participants?.join()===expectedParticipants?.join()&&room?.schemaVersion===2&&room.mode==='anonymous'&&
  room.startedAtMs>=onlineAdmission.startsAtMs&&room.endedAtMs<onlineAdmission.expiresAtMs&&
  room.messageCount===2&&room.encryptedMessageCount===room.messageCount;
 if(typeof roomId!=='string'||!idPattern.test(roomId)||room?.roomId!==roomId||room.status!=='ended'||room.encryptionMode!=='e2ee-v1'||
  !admitted||
  !Array.isArray(expectedParticipants)||expectedParticipants.length!==2||new Set(expectedParticipants).size!==2||
  !expectedParticipants.includes(owner)||!Array.isArray(room.participants)||room.participants.length!==2||
  !expectedParticipants.every(uid=>room.participants.includes(uid))||
  !Number.isSafeInteger(room.messageCount)||room.messageCount<1||room.messageCount>maxMessages||
  (!confirmedLocal&&room.contentRevision!==room.messageCount)||!Number.isSafeInteger(room.startedAtMs)||!Number.isSafeInteger(room.endedAtMs)||
  room.startedAtMs<1||room.endedAtMs<room.startedAtMs||
  !Array.isArray(messages)||messages.length!==room.messageCount)return null;
 const ids=new Set();
 for(const m of messages){
  if(m?.roomId!==roomId||typeof m.id!=='string'||!idPattern.test(m.id)||ids.has(m.id)||!expectedParticipants.includes(m.senderUid)||
   !Number.isSafeInteger(m.sentAtMs)||m.sentAtMs<room.startedAtMs||m.sentAtMs>room.endedAtMs||
   typeof m.body!=='string'||!m.body.trim())return null;
  ids.add(m.id);
 }
 const turns=[];
 for(const [position,row] of [...messages].sort((a,b)=>a.sentAtMs-b.sentAtMs||a.id.localeCompare(b.id)).entries()){
  const m={id:row.id,author:row.senderUid,position,sentAtMs:row.sentAtMs,parts:[{text:row.body}]};
  const last=turns.at(-1), previous=last?.messages.at(-1);
  if(last?.author===m.author&&m.sentAtMs-previous.sentAtMs<=1800000)last.messages.push(m);
  else turns.push({author:m.author,messages:[m]});
 }
 const targets=turns.map(({author,messages},i)=>{
  const prefix=turns.slice(0,i+1).flatMap(t=>t.messages);
  return {id:'t'+i,author,prefix,eligibleIds:prefix.map(m=>m.id),B:messages.map(m=>m.id),
   A:(turns.slice(0,i).findLast(t=>t.author!==author)?.messages??[]).map(m=>m.id)};
 });
 return {source:{mode:'fictional-replay',participants:[...expectedParticipants]},targets};
}

export function createDeviceObservationResolver({verifyFactResponse,version}){
 if(typeof verifyFactResponse!=='function'||typeof version!=='string')throw Error('device-observation-rules-unavailable');
 // Neutral input to the independent proof path; no verdict or answer key.
 const neutral={verdict:'inconclusive',abstainReason:'none',relation:'unestablished',facts:[]};
 const probe=JSON.stringify({version,observations:{clarity:neutral,listening:neutral,expression:neutral,repair:neutral}});
 return input=>{
  const plan=buildDeviceProofPlan(input);
  if(!plan)return null;
  const {roomId,owner}=input,codes=new Set();
  for(const target of plan.targets){
   if(target.author!==owner)continue;
   const proved=new Set(verifyFactResponse(plan,target,probe).flatMap(({proof})=>{
    const fact=proof?.facts?.find(f=>f.role==='target');
    return proof?.relation&&fact?.author===owner&&target.B.includes(fact.messageId)?[proof.relation]:[];
   }));
   if(proved.has('states-own-choice'))codes.add(proved.has('uses-offered-choice')?'offered-choice':'own-choice');
   if(proved.has('resolves-asked-meaning'))codes.add('clarified-meaning');
   if(proved.has('clear-receipt'))codes.add('receipt-only');
  }
  return readDemonstratedSummary({version:DEMONSTRATED_V1,roomId,owner,codes:[...codes]},{roomId,owner});
 };
}
