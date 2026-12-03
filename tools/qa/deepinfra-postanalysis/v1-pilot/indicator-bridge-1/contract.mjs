// Offline candidate only. No network, credential, Firebase, persistence or scoring dependency.
import {hash,prepareDirect} from '../../../../../functions/postanalysis-direct/plan.mjs';
import {PROFILE} from '../../../../../functions/postanalysis-direct/profile.mjs';
import {splitSixV3} from '../../../../../frontend/analysis/direct-base/parser-v3.mjs';
import {proveSelection} from './selection-proof.mjs';

export const VERSION='qa-listening-selection-1';
export const RELATION='explicit-selection-from-a';
const decisions=['support','counter','abstain','inconclusive'];
const sourceId=/^[A-Za-z0-9_:.-]{1,128}$/u;
const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const string={type:'string'}, nil={type:'null'}, nullable=schema=>({anyOf:[schema,nil]});
const locator=obj({messageId:string,partId:string,start:{type:'integer'},end:{type:'integer'}});
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
export const RESPONSE_SCHEMA=freeze(obj({analysis:string,observations:obj({listening:obj({
  decision:{type:'string',enum:decisions},relation:nullable({type:'string',enum:[RELATION]}),
  a:nullable(locator),b:nullable(locator),context:nullable(locator),reason:nullable(string),
})})}));

const QA_TASK=`Contract candidat numai pentru verificare QA. Păstrează proza celor șase centre în analysis, fără coduri în proză.
Adaugă observations.listening. Pentru o alegere proprie explicită dintr-un set propus în A, declară support și relația ${RELATION}. Leagă a de propunerea lui A și b de alegerea din B, prin messageId/partId și intervale [start,end) în unități UTF-16 din textul original. Indică prima parte întreagă a fiecărui mesaj (start=0, end=lungimea părții); verificatorul citește toate părțile mesajului. Nu decupa negații, condiții sau atribuiri. Dacă setul nu este enumerat în A, context este locatorul primei părți din mesajul imediat anterior lui A care identifică un catalog unic ordonat; altfel context este null. reason este null pentru support.
Nu confunda o poziție relatată cu o alegere proprie și nu folosi un mesaj din istoric drept B. Nu inventa ID-uri, opțiuni sau locatori. Dacă analiza nu conține dovadă pentru un comportament, folosește abstain cu lipsa concretă în reason. Dacă legătura, titularul sau referentul nu pot fi stabiliți fără presupuneri, folosește inconclusive cu motiv. La aceste două stări, relation/a/b/context sunt null. Regula îngustă nu validează counter; nu deduce o abatere din lipsa unei alegeri. Nu repeta autori sau identificatori de țintă în observations: aplicația îi stabilește. Nicio altă cheie și niciun text în afara obiectului JSON.`;

const knownRequests=new WeakSet();
function replaceOnce(text, original, next) {
  if(text.split(original).length!==2)throw Error('qa-base-guidance-changed');
  return text.replace(original,next);
}

// This creates bytes for inspection/replay only. It is not a transport or a run manifest.
export function prepareListeningCandidate(source) {
  const plan=prepareDirect(structuredClone(source));
  return plan.requests.map((q,i)=>{
    const body=structuredClone(q.body);
    body.messages[0].content=replaceOnce(body.messages[0].content,'și fără coduri de verdict.',
      'și fără coduri de verdict în câmpul analysis.');
    const endOfTask='Scrie totul în stringul analysis, fără alte câmpuri.';
    if(!body.messages[1].content.endsWith(endOfTask))throw Error('qa-base-task-ending-changed');
    body.messages[1].content=body.messages[1].content.slice(0,-endOfTask.length)+QA_TASK;
    body.response_format={type:'json_schema',json_schema:{name:'vibelink_qa_listening_selection_1',strict:true,schema:RESPONSE_SCHEMA}};
    const binding={conversationId:q.conversationId,revision:q.revision,owner:q.author,target:q.target,center:'listening',
      snapshotDigest:q.snapshotDigest,baseRequestSha256:q.requestSha256,candidateRequestSha256:hash(body),profile:PROFILE.version};
    const prepared=freeze({version:VERSION,qaOnly:true,binding,target:plan.targets[i],body});
    knownRequests.add(prepared);
    return prepared;
  });
}

const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const keys=(x,list)=>record(x)&&Object.keys(x).length===list.length&&list.every(k=>Object.hasOwn(x,k));
const span=x=>keys(x,['messageId','partId','start','end'])&&sourceId.test(typeof x.messageId==='string'?x.messageId:'')
  &&sourceId.test(typeof x.partId==='string'?x.partId:'')&&Number.isSafeInteger(x.start)&&Number.isSafeInteger(x.end);
const nonEmpty=x=>typeof x==='string'&&x.trim().length>0;

function structurallyValid(x){
  if(!keys(x,['decision','relation','a','b','context','reason'])||!decisions.includes(x.decision))return false;
  if(x.decision==='abstain'||x.decision==='inconclusive')return x.relation===null&&x.a===null&&x.b===null&&x.context===null&&nonEmpty(x.reason);
  return x.relation===RELATION&&span(x.a)&&span(x.b)&&(x.context===null||span(x.context))&&x.reason===null;
}

function witness(target,locator,role){
  const message=target.prefix.find(m=>m.id===locator.messageId);
  if(!message)return {reason:'locator-outside-eligible-prefix'};
  if(role==='a'&&(!target.A.includes(message.id)||message.author===target.author)
    ||role==='b'&&(!target.B.includes(message.id)||message.author!==target.author)
    ||role==='context'&&(target.A.includes(message.id)||target.B.includes(message.id)))return {reason:'wrong-'+role+'-role-or-author'};
  const part=message.parts.find(p=>p.id===locator.partId);
  if(!part||locator.start<0||locator.end<=locator.start||locator.end>part.text.length)return {reason:'invalid-source-part-or-range'};
  if(locator.start!==0||locator.end!==part.text.length)return {reason:'whole-part-required'};
  if(message.parts[0]!==part)return {reason:'leading-part-required'};
  // The grammar starts at the beginning of a message, but always evaluates the
  // whole original message: a later part may negate or qualify the first one.
  return {id:message.id,partId:part.id,author:message.author,text:message.parts.map(p=>p.text).join('')};
}

export function assessListeningCandidate(prepared, jsonText){
  if(!knownRequests.has(prepared))throw Error('unbound-listening-candidate-request');
  let analysis=null,parsed=null,declaredDecision=null,declaredReason=null;
  const emit=(state,reason,proof=null)=>({version:VERSION,qaOnly:true,productScoresEnabled:false,binding:prepared.binding,
    state,reason,analysis,parsed,declaredDecision,declaredReason,proof,countableVote:state==='support'?'support':null});
  if(typeof jsonText!=='string'||!jsonText.trim())return emit('technical-unavailable','response-missing');
  let value;try{value=JSON.parse(jsonText);}catch{return emit('technical-unavailable','invalid-json');}
  if(!nonEmpty(value?.analysis))return emit('technical-unavailable','analysis-missing-or-invalid');
  analysis=value.analysis;
  const {target}=prepared;
  parsed=splitSixV3(analysis,target.prefix);
  if(!keys(value,['analysis','observations'])||!keys(value.observations,['listening']))return emit('technical-unavailable','structured-listening-missing-or-invalid');
  const x=value.observations.listening;
  if(!structurallyValid(x))return emit('technical-unavailable','invalid-listening-observation-shape');
  declaredDecision=x.decision;
  declaredReason=x.reason;
  if(parsed.sections.listening.status!=='available')return emit('technical-unavailable','listening-section-not-delimited');
  if(x.decision==='abstain')return emit('abstain','declared-lack-not-independently-verified');
  if(x.decision==='inconclusive')return emit('inconclusive','declared-inconclusive');
  if(x.decision==='counter')return emit('inconclusive','counter-not-verified-by-this-rule');
  if(target.A.length!==1||target.B.length!==1)return emit('inconclusive','single-message-a-and-b-required');
  const a=witness(target,x.a,'a'),b=witness(target,x.b,'b'),context=x.context===null?null:witness(target,x.context,'context');
  const invalid=[a,b,context].find(w=>w?.reason);
  if(invalid)return emit('inconclusive',invalid.reason);
  const history=target.prefix.slice(0,target.prefix.findIndex(m=>m.id===a.id));
  const result=proveSelection(a,b,history,context);
  if(!result.verified)return emit('inconclusive',result.reason);
  return emit('support','verified-limited-selection-relation',{...result,
    witnesses:[a,b,context].filter(Boolean).map(({id,partId,author})=>({id,partId,author}))});
}
