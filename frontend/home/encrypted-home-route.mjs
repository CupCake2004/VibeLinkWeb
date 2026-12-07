// The ordinary Home route is off in production until a separate rollout.
// The URL cannot grant access. The existing recovery callable checks Auth,
// App Check and the server's admission decision before returning device state.
export const HOME_ENCRYPTED_ANALYSIS_ENABLED = false;
export const HOME_ENCRYPTED_PRODUCT_ONLY = false;
export const HOME_ENCRYPTED_RHYTHM_RETENTION_ENABLED = false;
const liveOrigin = 'https://vibelink3-888ba.web.app';
const experimental = ['structuralChat','conversationV2Pilot','e2eePilot','directEmulator','directPilot',
  'structuralQa','verifiedObservationsOnlineQa','deviceObservationsOnlineQa','reciprocityOnlineQa','semanticHead'];
const noGrant = new Set(['conversation-v2-disabled','conversation-e2ee-pilot-disabled']);
const roomID=/^[A-Za-z0-9_-]{8,128}$/u;
const states=new Set(['idle','queued','active','ended','expired','cancelled']);
const legacy = Object.freeze({kind:'legacy'});
const blocked = Object.freeze({kind:'blocked'});

function bounded(operation, limit) {
  let timer;
  return Promise.race([
    Promise.resolve().then(operation),
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('home-encryption-admission-timeout')),limit);}),
  ]).finally(()=>clearTimeout(timer));
}

export async function selectEncryptedHomeRoute({ locationLike, authReady, currentUser, readRecovery,
  enabled=HOME_ENCRYPTED_ANALYSIS_ENABLED, retainIntervals=HOME_ENCRYPTED_RHYTHM_RETENTION_ENABLED,
  productOnly=HOME_ENCRYPTED_PRODUCT_ONLY,
  timeoutMs=7000 }) {
  if(enabled!==true||locationLike?.origin!==liveOrigin||
      experimental.some(key=>new URLSearchParams(locationLike.search).has(key)))return legacy;
  try { await bounded(authReady,timeoutMs); }
  catch { return blocked; }
  const user=currentUser(),uid=user?.uid;
  if(!uid||user.isAnonymous||user.emailVerified!==true)return legacy;
  const sameOwner=()=>currentUser()?.uid===uid&&currentUser()?.emailVerified===true&&currentUser()?.isAnonymous===false;
  try {
    const state=await bounded(readRecovery,timeoutMs);
    if(!sameOwner()||!Number.isSafeInteger(state?.generation)||state.generation<1||state.generation>1_000_001||
      typeof state.reauthenticationRequired!=='boolean')return blocked;
    if(productOnly&&state.product!==true)return legacy;
    return Object.freeze({kind:'encrypted',uid,
      recovery:Object.freeze({generation:state.generation,reauthenticationRequired:state.reauthenticationRequired}),
      ...(state.product===true?{product:true}:{}),
      retainIntervals:state.product===true||retainIntervals===true});
  } catch(error) {
    return sameOwner()&&error?.code==='functions/failed-precondition'&&noGrant.has(error.details?.reason)?legacy:blocked;
  }
}

// Ordinary chat must not mount a scoped QA room or resume a plaintext queue.
// Closed plaintext rooms need no writer and may precede a fresh E2EE search.
export function acceptsEncryptedHomeState(state,owner,product=false) {
  const room=state?.room;
  if(!owner||!states.has(state?.status)||state.structuralScope!=null||room?.structuralScope!=null)return false;
  if(product&&(room?.productEncrypted!==true&&Boolean(room) ||
      state.status==='queued'&&state.productEncrypted!==true))return false;
  if(state.status==='queued')return room==null&&state.encryptionMode==='e2ee-v1'&&typeof state.requestId==='string'&&roomID.test(state.requestId);
  if(state.status==='active'&&(!room||room.status!=='active'||room.encryptionMode!=='e2ee-v1'))return false;
  if(!room)return true;
  return typeof room.roomId==='string'&&roomID.test(room.roomId)&&Array.isArray(room.participants)&&room.participants.length===2&&
    new Set(room.participants).size===2&&room.participants.includes(owner)&&
    (room.status==='active'?state.status==='active':room.status==='ended'&&state.status!=='active');
}
