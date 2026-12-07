// AI semantic analysis (server, both participants consented): counts only, sealed in the
// encrypted local facts as `productSemanticV2`. No text, quote or model explanation is kept.
export const SEMANTIC_V2_VERSION=2;
export const SEMANTIC_V2_ENGINE='semantic-product-v1';
export const SEMANTIC_V2_CENTERS=Object.freeze(['listening','expression','curiosity','flexibility']);
export const SEMANTIC_V2_LIMITS=Object.freeze({maxMessages:300,maxTextChars:2000,maxTotalChars:60000,maxOwnTurns:40});
const KEYS=['eligible','support','counter','a0','abstain','unavailable'];
const idPattern=/^[A-Za-z0-9_-]{8,128}$/u;
const integer=x=>Number.isSafeInteger(x)&&x>=0;
export const SHARED_SEMANTIC_PROTOCOL='semantic-shared-v1';
const hexId=/^[a-f0-9]{64}$/u;

// Unlike the UI clock, the relay timestamp and receipt ID agree on both devices.
// No legacy timestamp fallback: an unverifiable transcript is not sent.
export async function makeSharedSemanticTranscript(room,rows,owner,webCrypto=crypto){
 const {roomId,participants,messageCount}=room??{};
 if(!idPattern.test(roomId??'')||!Array.isArray(participants)||participants.length!==2||
    new Set(participants).size!==2||!participants.includes(owner)||!Array.isArray(rows)||
    rows.length!==messageCount||rows.length<2||rows.length>SEMANTIC_V2_LIMITS.maxMessages)return null;
 const slots=[...participants].sort(),seen=new Set(),authors=new Set();
 let size=0;
 const messages=[];
 for(const row of rows){
  const {id,senderUid,body:text,semanticRelayAtMs:relayAtMs}=row??{},slot=slots.indexOf(senderUid);
  if(!hexId.test(id??'')||seen.has(id)||slot<0||typeof text!=='string'||!text.trim()||
     text.length>SEMANTIC_V2_LIMITS.maxTextChars||!Number.isSafeInteger(relayAtMs)||relayAtMs<1)return null;
  seen.add(id);authors.add(slot);size+=text.length;messages.push({id,slot,relayAtMs,text});
 }
 if(authors.size!==2||size>SEMANTIC_V2_LIMITS.maxTotalChars)return null;
 messages.sort((a,b)=>a.relayAtMs-b.relayAtMs||(a.id<b.id?-1:1));
 const bytes=new TextEncoder().encode(JSON.stringify([SHARED_SEMANTIC_PROTOCOL,roomId,
  messages.map(m=>[m.id,m.slot,m.relayAtMs,m.text])]));
 const digest=Array.from(new Uint8Array(await webCrypto.subtle.digest('SHA-256',bytes)),
  b=>b.toString(16).padStart(2,'0')).join('');
 return {messages,digest};
}

export async function submitSharedSemanticTranscript({roomId,messages,digest,call,isCurrent,signal,
 sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),maxChecks=30,onAttested=()=>{}}){
 const live=()=>isCurrent()&&!signal.aborted;
 if(!live())return null;
 const invoke=(op,fields={})=>call({protocol:SHARED_SEMANTIC_PROTOCOL,roomId,op,...fields});
 let status=await invoke('attest',{count:messages.length,digest});
 if(['waiting','ready','claimed','running','completed'].includes(status?.state))onAttested();
 // 'claimed': the partner holds the upload right; if it is never used the server releases it.
 for(let i=0;live()&&['waiting','claimed'].includes(status?.state)&&i<maxChecks;i++){
  await sleep(2500);if(!live())return null;
  status=await invoke('status');
 }
 if(!live()||status?.state!=='ready')return status;
 const claim=await invoke('claim');
 if(!live()||claim?.state!=='upload')return claim;
 // This is the only request that contains text. Never retry even if its response is lost.
 return invoke('submit',{claim:claim.claim,messages});
}

// Decrypted local rows -> the server request shape. Authors become self/other only.
export function semanticRequestMessages(rows,owner){
 if(!Array.isArray(rows)||rows.length<2||rows.length>SEMANTIC_V2_LIMITS.maxMessages)return null;
 const ordered=[...rows].sort((a,b)=>a.sentAtMs-b.sentAtMs||String(a.id).localeCompare(String(b.id)));
 let total=0;const out=[];
 for(const row of ordered){
  const text=typeof row?.body==='string'?row.body.trim():'';
  if(!text||text.length>SEMANTIC_V2_LIMITS.maxTextChars||!Number.isSafeInteger(row.sentAtMs)||row.sentAtMs<1)return null;
  total+=text.length;out.push({author:row.senderUid===owner?'self':'other',text,sentAtMs:row.sentAtMs});
 }
 if(total>SEMANTIC_V2_LIMITS.maxTotalChars||!out.some(m=>m.author==='self'))return null;
 return out;
}

// Server response -> sealed summary (or null when it is not exactly the expected contract).
export function readSemanticV2Summary(data,{roomId,owner,maxMessages}){
 if(!data||typeof data!=='object'||!idPattern.test(roomId??'')||typeof owner!=='string'||!integer(maxMessages))return null;
 if(data.version!==SEMANTIC_V2_VERSION||data.engine!==SEMANTIC_V2_ENGINE||data.roomId!==roomId||data.owner!==owner)return null;
 if(!integer(data.ownTurns)||data.ownTurns>SEMANTIC_V2_LIMITS.maxOwnTurns||data.ownTurns>maxMessages)return null;
 const c=data.centers;
 if(!c||Object.keys(c).sort().join()!==[...SEMANTIC_V2_CENTERS].sort().join())return null;
 const centers={};
 for(const id of SEMANTIC_V2_CENTERS){
  const row=c[id];
  if(!row||Object.keys(row).length!==KEYS.length||KEYS.some(k=>!integer(row[k])))return null;
  if(row.eligible!==data.ownTurns||KEYS.slice(1).reduce((s,k)=>s+row[k],0)!==row.eligible)return null;
  centers[id]=Object.fromEntries(KEYS.map(k=>[k,row[k]]));
 }
 return {version:SEMANTIC_V2_VERSION,engine:SEMANTIC_V2_ENGINE,roomId,owner,ownTurns:data.ownTurns,centers};
}

// Callable result {version:1,engine,ownTurns,calls,failures,centers} -> summary input.
export function summaryFromServer(result,{roomId,owner}){
 if(result?.version!==1||result.engine!==SEMANTIC_V2_ENGINE)return null;
 return {version:SEMANTIC_V2_VERSION,engine:result.engine,roomId,owner,ownTurns:result.ownTurns,centers:result.centers};
}
