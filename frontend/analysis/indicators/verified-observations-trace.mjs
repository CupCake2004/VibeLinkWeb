import { VERIFIED_OBSERVATIONS_QA_PAIR, structuralQaOwner, verifiedObservationQaRoom, verifiedObservationsCloudQaRequested } from '../../app/structural-cloud-qa.mjs';

const key='vibelink-observation-qa-trace-v1', slots=['A','B','C','untracked'];
const stages={
 route:['observation-live','observation-resume','generic','unconfirmed'],
 drain:['ready','failed'],
 claim:['acquired','already-claimed','failed'],
 terminal:['confirmed','read-started','no-confirmed-room','not-ended','invalid-revision','read-failed'],
 input:['verified','wrong-participant-binding','missing-local-messages','unreadable-local-messages','wrong-message-count','invalid-message-metadata','fixture-mismatch','not-current','hash-failed'],
 request:['invoked','sdk-ok','sdk-error'],
 network:['fetch-invoked','fetch-rejected','not-observed'],
 response:['accepted-observations','accepted-empty','invalid-or-wrong-owner','not-current'],
 storage:['stored-observations','stored-empty','stored-factual-only','stored-unavailable','kept-existing','write-failed','erased'],
 'card-read':['factual-record','missing','wrong-room','unreadable','unavailable','store-error'],
 card:['observed','none','unavailable','missing','invalid-or-wrong-owner'],
 render:['observed','none','unavailable','mismatch'],
};
const callableCodes=new Set('cancelled unknown invalid-argument deadline-exceeded not-found already-exists permission-denied resource-exhausted failed-precondition aborted out-of-range unimplemented internal unavailable data-loss unauthenticated'.split(' ').map(s=>'functions/'+s));
const reasons=new Set('requires-auth-and-app-check account-not-approved invalid-observation-request trial-inactive trial-bindings-invalid room-not-approved entitlement-not-current room-pair-mismatch snapshot-not-confirmed read-failed'.split(' ').map(s=>'qa-'+s));
const valid=(stage,code)=>Object.hasOwn(stages,stage)&&typeof code==='string'&&(
 stages[stage].includes(code)||stage==='network'&&/^http-[1-5][0-9]{2}$/.test(code)||
 stage==='request'&&(callableCodes.has(code)||reasons.has(code)));
export function verifiedQaErrorCodes(error){
 const codes=[callableCodes.has(error?.code)?error.code:'sdk-error'];
 const reason=error?.details?.reason??error?.message;
 if(reasons.has(reason))codes.push(reason);
 return codes;
}
function storageOrNull(){try{return globalThis.sessionStorage??null;}catch{return null;}}
const traceKey=role=>role==='P1'||role==='P2'?key+'-'+role:key;
export function readObservationQaTrace(storage=storageOrNull(),role){
 try{return sanitizeObservationQaTrace(JSON.parse(storage?.getItem(traceKey(role))??'{}'));}catch{return {};}
}
export const sanitizeObservationQaTrace=parsed=>Object.fromEntries(slots.map(slot=>[slot,(Array.isArray(parsed?.[slot])?parsed[slot]:[])
 .filter(row=>valid(row?.stage,row?.code)).slice(-40).map(({stage,code})=>({stage,code}))]));
export function clearObservationQaTrace(storage=storageOrNull(),role){try{storage?.removeItem(traceKey(role));}catch{/* diagnostics only */}}

// The persisted data contains only allowlisted stage/code pairs by fixture
// slot; never pass IDs, messages or exception bodies to a trace sink.
export function appendObservationQaTrace(slot,stage,code,storage=storageOrNull(),role){
 if(!slots.includes(slot)||!valid(stage,code)||!storage)return;
 try{
  const all=readObservationQaTrace(storage,role), rows=all[slot]??[];
  if(rows.some(r=>r.stage===stage&&r.code===code))return;
  all[slot]=[...rows,{stage,code}].slice(-40);
  storage.setItem(traceKey(role),JSON.stringify(all));
 }catch{/* diagnostics must not interfere with dispatch or erasure */}
}
function currentQaRole(owner){
 if(!verifiedObservationsCloudQaRequested()||!structuralQaOwner(owner))return null;
 const i=VERIFIED_OBSERVATIONS_QA_PAIR.indexOf(owner);
 return i<0?null:'P'+(i+1);
}
export function traceForVerifiedQaRoom(owner,roomId){
 const role=currentQaRole(owner);
 if(!role)return undefined;
 const context=verifiedObservationQaRoom(owner,roomId);
 const slot=context?'ABC'[context.index]:'untracked';
 return (stage,code)=>appendObservationQaTrace(slot,stage,code,undefined,role);
}
export function readCurrentObservationQaTrace(owner){
 const role=currentQaRole(owner);
 return role?readObservationQaTrace(undefined,role):{};
}

const callable='https://us-central1-vibelink-structural-qa-7c92.cloudfunctions.net/getVerifiedConversationObservationsQaV1';
// Observation-only monitor: keep the real Firebase SDK transport and inspect
// only this POST's lifecycle/status, never its headers, body or credentials.
export async function observeVerifiedQaTransport(invoke,trace,host=globalThis){
 if(!trace||typeof host.fetch!=='function')return invoke();
 const early=host[Symbol.for('vibelink-qa-observation-transport-v1')];
 if(typeof early?.subscribe==='function'){
  let seen=false;
  const stop=early.subscribe(code=>{seen=true;trace('network',code);});
  try{return await invoke();}
  finally{stop();if(!seen)trace('network','not-observed');}
 }
 const previous=host.fetch;
 let seen=false;
 const watch=async function(input,init){
  const url=typeof input==='string'?input:input?.url??input?.href;
  const method=String(init?.method??input?.method??'GET').toUpperCase();
  if(url!==callable||method!=='POST')return previous.call(host,input,init);
  seen=true;
  trace('network','fetch-invoked');
  try{
   const response=await previous.call(host,input,init);
   if(Number.isInteger(response.status)&&response.status>=100&&response.status<=599)trace('network','http-'+response.status);
   else trace('network','not-observed');
   return response;
  }catch(error){trace('network','fetch-rejected');throw error;}
 };
 try{host.fetch=watch;}catch{trace('network','not-observed');return invoke();}
 try{return await invoke();}
 finally{
  if(host.fetch===watch)host.fetch=previous;
  if(!seen)trace('network','not-observed');
 }
}
