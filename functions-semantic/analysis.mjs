// Product semantic analysis (Qwen only), using the configuration confirmed in blind-v13/v14:
//   Listening   v6.1 separate B-anchored prompt, comboA
//   Expression  v5.3 shared prompt (only its Expression center), comboA
//   Curiosity   v7 extraction-first, comboA
//   Flexibility v7 comboA, counted only when candidate filter v3 accepts the reply
// comboA = 3 samples (t=0, 0.7, 0.7); positive with 2/3 agreement, counter only with 3/3.
// The engine never stores or logs message text; it returns counts only.
import {prepareDirect} from './engine/plan.mjs';
import {SAMPLING} from './engine/contract-v5.mjs';
import {v53Body,deriveV53} from './engine/contract-v53.mjs';
import {centerBodyV61,deriveCenterV61} from './engine/centers-v61.mjs';
import {bodyV7,deriveV7} from './engine/centers-v7.mjs';
import {combine} from './engine/centers-v6.mjs';
import {flexCandidateV3} from './engine/flex-filter-v3.mjs';
import {reserveForCall} from './deepinfra.mjs';

export const ENGINE_VERSION='semantic-product-v1';
export const CENTERS=Object.freeze(['listening','expression','curiosity','flexibility']);
export const ARMS=Object.freeze(['v53','listening61','curiosity7','flexibility7']);
const SAMPLES=['a','b','c'];
export const LIMITS=Object.freeze({maxMessages:300,maxTextChars:2000,maxTotalChars:60000,maxOwnTurns:40});

const RO=/[ăâîșşțţ]|\b(?:și|sau|că|este|nu|da|eu|tu|mă|pe|la|cu|pentru|ce|cum|mai)\b/iu;
const EN=/\b(?:the|and|you|is|are|what|with|for|that|this|it|not|yes|no)\b/iu;
export function detectLanguage(texts){
 let ro=0,en=0;for(const t of texts){if(RO.test(t))ro++;if(EN.test(t))en++;}
 return ro&&en?(ro>=2*en?'ro':en>=2*ro?'en':'mixed'):ro?'ro':en?'en':'unknown';
}

// messages: [{author:'self'|'other', text, sentAtMs}] in confirmed order. Participants become P1/P2
// by first appearance, so no account ID ever reaches the provider.
export function buildSource(messages){
 const order=[];for(const m of messages)if(!order.includes(m.author))order.push(m.author);
 if(order.length===1)order.push(order[0]==='self'?'other':'self');
 const alias=Object.fromEntries(order.map((a,i)=>[a,'P'+(i+1)]));
 return {source:{id:'product-room',mode:'product-semantic-v1',status:'ended',language:detectLanguage(messages.map(m=>m.text)),
  participants:['P1','P2'],revision:1,
  messages:messages.map((m,position)=>({id:'m'+position,position,revision:1,kind:'text',confirmed:true,author:alias[m.author],
   sentAtMs:m.sentAtMs,parts:[{id:'p'+position+'-0',text:m.text}]}))},owner:alias.self};
}

export function planCalls(source,owner,{skipFilteredFlexibility=false}={}){
 const plan=prepareDirect(source);
 const targets=owner===undefined?source.participants.flatMap(p=>plan.targets.filter(t=>t.author===p).slice(0,LIMITS.maxOwnTurns)):
  plan.targets.filter(t=>t.author===owner).slice(0,LIMITS.maxOwnTurns);
 const calls=[];
 for(const t of targets)for(const arm of ARMS){
  if(skipFilteredFlexibility&&arm==='flexibility7'&&!flexCandidateV3(t))continue;
  for(const s of SAMPLES){
  const sampling=s==='a'?SAMPLING.first:SAMPLING.diverse;
  const body=arm==='v53'?v53Body(plan,t,{sampling}):arm==='listening61'?centerBodyV61('listening',plan,t,{sampling}):bodyV7(arm.slice(0,-1),plan,t,{sampling});
  calls.push({target:t.key,arm,sample:s,body});
  }
 }
 return {plan,targets,calls};
}

const NOVOTE={status:'mechanically-valid',verdict:'abstain',a0:false,messageIds:[]};
const vote=o=>!o||o.status==='withheld'?NOVOTE:o;
const empty=()=>({eligible:0,support:0,counter:0,a0:0,abstain:0,unavailable:0});
// get(arm,sample) -> content string or null. Returns the product verdict per center for one own reply.
export function verdictsFor(plan,t,get){
 const shared=SAMPLES.map(s=>{const c=get('v53',s);return c?deriveV53(plan,t,c).centers:null;});
 const flex=flexCandidateV3(t)?combine(SAMPLES.map(s=>{const c=get('flexibility7',s);return c?deriveV7('flexibility',plan,t,c):null;})).comboA:NOVOTE;
 return {
  expression:combine(shared.map(x=>x?.expression??null)).comboA,
  listening:combine(SAMPLES.map(s=>{const c=get('listening61',s);return c?deriveCenterV61('listening',plan,t,c):null;})).comboA,
  curiosity:combine(SAMPLES.map(s=>{const c=get('curiosity7',s);return c?deriveV7('curiosity',plan,t,c):null;})).comboA,
  flexibility:flex,
 };
}
// answers: Map(`${targetKey}|${arm}|${sample}` -> content string or null)
export function scoreTargets(plan,targets,answers){
 const counts=Object.fromEntries(CENTERS.map(c=>[c,empty()]));
 for(const t of targets){
  const per=verdictsFor(plan,t,(arm,s)=>answers.get(`${t.key}|${arm}|${s}`)??null);
  for(const k of CENTERS){
   const row=counts[k],o=per[k];row.eligible++;
   if(o?.status==='technical-invalid'||o?.status==='technical-missing'){row.unavailable++;continue;}
   // No agreement (withheld) or no answer: "no vote", exactly like the confirmed scoring.
   const v=vote(o);
   if(v.verdict==='support')row.support++;else if(v.verdict==='counter')row.counter++;else if(v.a0)row.a0++;else row.abstain++;
  }
 }
 return counts;
}

// send(body) -> {content:string|null, costMicroUSD:number|null}
export async function analyzeConversation({messages,send,concurrency=16,deadlineMs=Infinity,now=Date.now}){
 const {source,owner}=buildSource(messages);
 const {byOwner,...metrics}=await analyzePlanned({source,send,concurrency,deadlineMs,now,planned:planProductCalls(source,owner)});
 return {...metrics,...byOwner[owner]};
}
export const planProductCalls=(source,owner)=>planCalls(source,owner,{skipFilteredFlexibility:true});

// stopAfterConsecutiveFailures (QA smoke only): once N calls in a row fail, no NEW call is sent;
// calls already in flight finish. onCall receives a text-free record of every planned call.
export async function analyzePlanned({source,planned,send,concurrency=16,deadlineMs=Infinity,now=Date.now,
 stopAfterConsecutiveFailures=null,onCall=null}){
 const {plan,targets,calls}=planned;
 const answers=new Map();let cost=0,failures=0,unknownCost=0,unknownReservedMicroUSD=0,next=0;
 const failedByTarget=new Map(),callsByTarget=new Map();let streak=0,stopped=false;
 const record=(index,call,row)=>{try{onCall?.({index,target:call.target,arm:call.arm,sample:call.sample,...row});}catch{/* receipts never affect the analysis */}};
 for(const call of calls)callsByTarget.set(call.target,(callsByTarget.get(call.target)??0)+1);
 const failed=target=>{failures++;failedByTarget.set(target,(failedByTarget.get(target)??0)+1);};
 async function worker(){
  while(next<calls.length){
   const index=next,call=calls[next++];
   if(stopped||now()>deadlineMs){
    answers.set(`${call.target}|${call.arm}|${call.sample}`,null);failed(call.target);
    record(index,call,{outcome:stopped?'not-sent-stopped':'not-sent-deadline',httpStatus:null,finishReason:null,costMicroUSD:0});continue;
   }
   let r=null;try{r=await send(call.body);}catch{r=null;}
   answers.set(`${call.target}|${call.arm}|${call.sample}`,r?.content??null);
   if(!r?.content){failed(call.target);streak++;if(Number.isSafeInteger(stopAfterConsecutiveFailures)&&streak>=stopAfterConsecutiveFailures)stopped=true;}
   else streak=0;
   const known=Number.isFinite(r?.costMicroUSD);
   if(known)cost+=r.costMicroUSD;
   else{unknownCost++;unknownReservedMicroUSD+=reserveForCall(call.body);}
   record(index,call,{outcome:r?.content?'ok':'failed',httpStatus:Number.isSafeInteger(r?.httpStatus)?r.httpStatus:null,
    finishReason:r?.finishReason??null,costMicroUSD:known?r.costMicroUSD:null});
  }
 }
 await Promise.all(Array.from({length:Math.max(1,Math.min(concurrency,calls.length))},worker));
 const byOwner=Object.fromEntries(source.participants.map(author=>{
  const own=targets.filter(t=>t.author===author);
  return [author,{ownTurns:own.length,calls:own.reduce((n,t)=>n+(callsByTarget.get(t.key)??0),0),
   failures:own.reduce((n,t)=>n+(failedByTarget.get(t.key)??0),0),centers:scoreTargets(plan,own,answers)}];
 }));
 return {engine:ENGINE_VERSION,language:source.language,costMicroUSD:Math.ceil(cost),unknownCost,unknownReservedMicroUSD,stoppedEarly:stopped,byOwner};
}
