// A candidate for local QA only. No transport, storage, calculator or product wiring.
import {hash,prepareDirect} from '../../../../../functions/postanalysis-direct/plan.mjs';
import {PROFILE} from '../../../../../functions/postanalysis-direct/profile.mjs';
import {splitSixV3} from '../../../../../frontend/analysis/direct-base/parser-v3.mjs';
import {RELATION} from '../indicator-bridge-1/contract.mjs';
import {proveSelection} from '../indicator-bridge-1/selection-proof.mjs';

export const VERSION='qa-listening-selection-2';
export const OUTSIDE_RELATION='outside-selection-rule';
const decisions=['support','counter','abstain','inconclusive'];
const sourceId=/^[A-Za-z0-9_:.-]{1,128}$/u;
const asObject=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const string={type:'string'};
const nullable=schema=>({anyOf:[schema,{type:'null'}]});
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
export const RESPONSE_SCHEMA=freeze(asObject({analysis:string,observations:asObject({listening:asObject({
  decision:{type:'string',enum:decisions},relation:nullable({type:'string',enum:[RELATION,OUTSIDE_RELATION]}),
  a:nullable(string),b:nullable(string),context:nullable(string),reason:nullable(string),
})})}));

const QA_TASK=`Contract candidat numai pentru verificare QA. Păstrează proza celor șase centre în analysis, fără coduri în proză.
Adaugă observations.listening. Pentru o alegere proprie explicită dintr-un set propus în A, declară support și relația ${RELATION}. Câmpurile a și b sunt numai ID-urile mesajelor din A și B (nu ID-uri de părți, citate sau intervale), iar codul verifică mesajele întregi. Dacă setul nu e enumerat în A, context este ID-ul mesajului imediat anterior lui A care identifică un catalog unic ordonat; altfel context este null. reason este null pentru această relație.
Dacă observi un comportament de Ascultare care nu este o selecție, poți declara support sau counter cu relația ${OUTSIDE_RELATION}. Indică ID-urile din a și b care susțin afirmația, context anterior lui A numai dacă este necesar, și descrie comportamentul concret în reason. Regula îngustă va lăsa această observație neconcludentă, fără vot; nu pretinde că e selecție. Regula nu verifică niciun counter.
Nu confunda o poziție relatată cu o alegere proprie și nu folosi un mesaj din istoric drept B. Dacă nu există bază pentru atribuirea Ascultării, declară abstain și explică lipsa concretă în reason. Dacă relația, titularul sau referentul nu pot fi stabiliți fără presupuneri, declară inconclusive, cu motiv. Pentru abstain și inconclusive, relation/a/b/context sunt null. Nu deduce o abatere din lipsa unei alegeri. Nu repeta autori sau identificatori de țintă în observations: aplicația îi stabilește. Nu repeta observația tipizată în proză. Nicio altă cheie și niciun text în afara obiectului JSON.`;

const known=new WeakSet();
export function prepareListeningIdsCandidate(source){
  const plan=prepareDirect(structuredClone(source));
  return plan.requests.map((q,i)=>{
    const body=structuredClone(q.body);
    const sysFragment='și fără coduri de verdict.';
    if(body.messages[0].content.split(sysFragment).length!==2)throw Error('qa-base-guidance-changed');
    body.messages[0].content=body.messages[0].content.replace(sysFragment,'și fără coduri de verdict în câmpul analysis.');
    const last='Scrie totul în stringul analysis, fără alte câmpuri.';
    if(!body.messages[1].content.endsWith(last))throw Error('qa-base-task-ending-changed');
    body.messages[1].content=body.messages[1].content.slice(0,-last.length)+QA_TASK;
    body.response_format={type:'json_schema',json_schema:{name:'vibelink_qa_listening_selection_2',strict:true,schema:RESPONSE_SCHEMA}};
    const binding={conversationId:q.conversationId,revision:q.revision,owner:q.author,target:q.target,center:'listening',
      snapshotDigest:q.snapshotDigest,baseRequestSha256:q.requestSha256,candidateRequestSha256:hash(body),profile:PROFILE.version};
    const prepared=freeze({version:VERSION,qaOnly:true,binding,target:plan.targets[i],body});
    known.add(prepared);
    return prepared;
  });
}

const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const keys=(x,list)=>record(x)&&Object.keys(x).length===list.length&&list.every(k=>Object.hasOwn(x,k));
const nonEmpty=x=>typeof x==='string'&&x.trim().length>0;
const messageId=x=>typeof x==='string'&&sourceId.test(x);
function validObservation(x){
  if(!keys(x,['decision','relation','a','b','context','reason'])||!decisions.includes(x.decision))return false;
  if(x.decision==='abstain'||x.decision==='inconclusive')return x.relation===null&&x.a===null&&x.b===null&&x.context===null&&nonEmpty(x.reason);
  if(!messageId(x.a)||!messageId(x.b)||!(x.context===null||messageId(x.context)))return false;
  return x.relation===RELATION?x.reason===null:x.relation===OUTSIDE_RELATION&&nonEmpty(x.reason);
}

function findEvidence(target,id,role){
  const message=target.prefix.find(m=>m.id===id);
  if(!message)return {role,id,witness:null,range:null,issue:role+'-outside-eligible-prefix'};
  const issue=(role==='a'&&(!target.A.includes(id)||message.author===target.author)
    ||role==='b'&&(!target.B.includes(id)||message.author!==target.author)
    ||role==='context'&&(target.A.includes(id)||target.B.includes(id)))?('wrong-'+role+'-role-or-author'):null;
  let offset=0;
  const parts=message.parts.map(({id,text})=>{
    const start=offset;offset+=text.length;
    return {partId:id,start,end:offset};
  });
  return {role,id,witness:{id,author:message.author,position:message.position,text:message.parts.map(p=>p.text).join('')},
    range:{start:0,end:offset,parts,offsetUnit:'UTF-16-message'},issue};
}

export function assessListeningIdsCandidate(prepared,jsonText){
  if(!known.has(prepared))throw Error('unbound-listening-ids-candidate-request');
  let analysis=null,parsed=null,declared=null,evidence=null;
  const result=(state,reason,{issues=[],selectionCheck=null}={})=>({version:VERSION,qaOnly:true,productScoresEnabled:false,
    binding:prepared.binding,state,reason,issues,analysis,parsed,declared,evidence,selectionCheck,
    proseConsistency:'not-automatically-assessed',countableVote:state==='support'?'support':null});
  if(typeof jsonText!=='string'||!jsonText.trim())return result('technical-unavailable','response-missing');
  let value;try{value=JSON.parse(jsonText);}catch{return result('technical-unavailable','invalid-json');}
  if(!nonEmpty(value?.analysis))return result('technical-unavailable','analysis-missing-or-invalid');
  analysis=value.analysis;
  const {target}=prepared;
  parsed=splitSixV3(analysis,target.prefix);
  if(!keys(value,['analysis','observations'])||!keys(value.observations,['listening']))return result('technical-unavailable','structured-listening-missing-or-invalid');
  const x=value.observations.listening;
  if(!validObservation(x))return result('technical-unavailable','invalid-listening-observation-shape');
  declared={...x};
  if(parsed.sections.listening.status!=='available')return result('technical-unavailable','listening-section-not-delimited');
  if(x.decision==='abstain')return result('abstain','declared-lack-not-independently-verified');
  if(x.decision==='inconclusive')return result('inconclusive','declared-inconclusive');

  const a=findEvidence(target,x.a,'a'),b=findEvidence(target,x.b,'b');
  const context=x.context===null?null:findEvidence(target,x.context,'context');
  const all=[a,b,context].filter(Boolean);
  const issues=all.flatMap(e=>e.issue?[e.issue]:[]);
  if(a.witness&&b.witness&&a.witness.position>=b.witness.position)issues.push('a-must-precede-b');
  if(a.witness&&context?.witness&&context.witness.position>=a.witness.position)issues.push('context-must-precede-a');
  evidence=Object.fromEntries(all.map(e=>[e.role,{messageId:e.id,author:e.witness?.author??null,
    position:e.witness?.position??null,range:e.range,issue:e.issue}]));
  if(x.relation===OUTSIDE_RELATION)return result('inconclusive',issues[0]??'relation-outside-selection-rule',
    {issues:[...issues,'relation-outside-selection-rule']});
  if(x.decision==='counter')return result('inconclusive',issues[0]??'counter-not-verified-by-this-rule',
    {issues:[...issues,'counter-not-verified-by-this-rule']});
  const singleTurn=target.A.length===1&&target.B.length===1;
  if(!singleTurn)issues.push('single-message-a-and-b-required');
  let selectionCheck=null;
  // Diagnose an unrelated A independently of a known misuse of context. For
  // that diagnosis use the very same resolved context, never a substitute.
  // Only a clean binding AND a verified selection can yield a support vote.
  if(singleTurn&&a.witness&&b.witness&&!a.issue&&!b.issue&&a.witness.position<b.witness.position&&(!context||context.witness)){
    const history=target.prefix.filter(m=>m.position<a.witness.position);
    selectionCheck=proveSelection(a.witness,b.witness,history,context?.witness??null);
    if(!selectionCheck.verified)issues.push(selectionCheck.reason);
  }
  if(issues.length)return result('inconclusive',issues[0],{issues,selectionCheck});
  if(!selectionCheck?.verified)return result('inconclusive','selection-not-verifiable',{selectionCheck});
  return result('support','verified-limited-selection-relation',{selectionCheck});
}
