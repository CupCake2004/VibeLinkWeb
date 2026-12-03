import {PROFILE,SEMANTIC} from '../../../../../functions/postanalysis-direct/profile.mjs';
import {hash} from '../../../../../functions/postanalysis-direct/plan.mjs';
import {A0} from '../../../../../frontend/analysis/indicators/calculator.mjs';
import {inspectSemanticRoom,OBSERVATION_VERSION} from '../../../../../frontend/analysis/indicators/semantic-observations.mjs';

export const ADAPTER='qa-llama-v1-observations-1';
const asObject=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const token=values=>({type:'string',enum:values});
const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
export const SCHEMA=freeze(asObject({observations:asObject(Object.fromEntries(SEMANTIC.map(center=>{
 const expression=center==='expression';
 return [center,asObject({verdict:token(expression?['support','abstain','inconclusive']:['support','counter','abstain','inconclusive']),
  messageIds:{type:'array',items:{type:'string'}},justification:{type:'string'},
  ...(expression?{abstainReason:token(['none',A0])}:{})})];
})))}));

const oldHeader='Răspunde în română obișnuită și fără coduri de verdict. Plasează explicația în câmpul analysis al unui singur obiect JSON, fără text în afara obiectului.';
const oldInstruction='Aplică definițiile existente de mai jos; explică rezultatul în limbaj obișnuit, nu prin codurile rubricii.';
const SYSTEM=PROFILE.system.replace(oldHeader,'Răspunde într-un singur obiect JSON, fără text în afara lui și cu justificările în română obișnuită.')
 .replace(oldInstruction,'Aplică definițiile existente de mai jos. Separă verdictul declarat de justificarea în limbaj obișnuit.');
const TASK=`Completează observations cu exact câte o observație pentru fiecare dintre cele șase centre din schemă. Evaluezi numai autorul lui B. Declară verdictul, messageIds (numai ID-uri de mesaje, nu de părți), și justification în română naturală. Spune concret ce face B, a cui este informația sau poziția și cum susțin mesajele alese verdictul. Citatele, dacă le folosești, rămân în limba sursei.
La support și counter, include dovada relevantă din B. La Continuitate și Ascultare, include și mesajul relevant din A. Adaugă un mesaj anterior doar dacă este necesar, numai din prefixul afișat. La începutul conversației nu inventa A. La Clarificare și Reflecție, o contribuție B poate conține ea însăși părțile necesare. Nu repeta ID-uri.
Lipsa dovezii unui comportament favorabil nu dovedește comportamentul contrar. Pentru abstain explică lipsa concretă; pentru inconclusive spune ce referent, titular sau relație nu poate fi stabilită. În ambele cazuri messageIds este [], cu singura excepție explicită de mai jos. Nu raporta lipsa tehnică drept abstain.
Numai la expression, abstainReason este none în mod obișnuit. Declară evaluable-without-own-position numai împreună cu abstain, dacă B era inteligibilă și evaluabilă pentru Exprimare, dar nu exprimă o poziție proprie identificabilă; în acest caz include B și, dacă e necesar, mesajul care stabilește titularul. Nu deduce această situație din abținerea generică. Exprimarea nu are counter. Fără scoruri sau câmpuri suplimentare.`;

export function candidateRequest(base){
 if(!PROFILE.system.includes(oldHeader)||!PROFILE.system.includes(oldInstruction)||base.body.messages[0].content!==PROFILE.system||
   !base.body.messages[1].content.endsWith(PROFILE.task))throw Error('base-instructions-changed');
 const body={...base.body,messages:[{role:'system',content:SYSTEM},{role:'user',
  content:base.body.messages[1].content.slice(0,-PROFILE.task.length)+TASK}],
  response_format:{type:'json_schema',json_schema:{name:'vibelink_qa_observations_1',strict:true,schema:SCHEMA}}};
 return {body,sha256:hash(body)};
}

const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function matches(s,v){
 if(s.type==='string')return typeof v==='string'&&(!s.enum||s.enum.includes(v));
 if(s.type==='array')return Array.isArray(v)&&v.every(x=>matches(s.items,x));
 return record(v)&&Object.keys(v).length===s.required.length&&s.required.every(k=>Object.hasOwn(v,k)&&matches(s.properties[k],v[k]));
}

export function semanticBatch(plan,owner,observations){
 return {version:OBSERVATION_VERSION,conversationId:plan.source.id,owner,revision:plan.source.revision,
  snapshotDigest:plan.source.snapshotDigest,observations};
}

export function decodeObservationReply(plan,target,text){
 const owner=target.author,roomId=plan.source.id;
 if(typeof text!=='string')return {schemaValid:null,status:'technical-missing',cells:SEMANTIC.map(center=>({center,status:'technical-missing'}))};
 let result;try{result=JSON.parse(text);}catch{/* classify below */}
 const schemaValid=matches(SCHEMA,result);
 const o=result?.observations,rootValid=record(result)&&Object.keys(result).length===1&&Object.hasOwn(result,'observations')&&
  record(o)&&Object.keys(o).every(c=>SEMANTIC.includes(c));
 const rows=[],cells=SEMANTIC.map(center=>{
  if(!rootValid)return {center,status:'technical-invalid',reason:'invalid-json-or-envelope'};
  if(!Object.hasOwn(o,center))return {center,status:'technical-missing',reason:'missing-center'};
  const raw=o[center];
  if(!matches(SCHEMA.properties.observations.properties[center],raw))return {center,status:'technical-invalid',reason:'invalid-center-shape',raw};
  const sources=raw.messageIds.map(messageId=>({messageId,author:target.prefix.find(m=>m.id===messageId)?.author??'unresolved',
   role:target.B.includes(messageId)?'b':target.A.includes(messageId)?'a':'history'}));
  const observation={center,owner,contributionId:target.id,verdict:raw.verdict,justification:raw.justification,sources,
   abstainReason:raw.abstainReason===A0?A0:null};
  rows.push(observation);
  return {center,status:'declared',observation};
 });
 // Deliberately count as-declared ONLY in a shadow QA projection that measures
 // score impact. This does not certify meaning or authorize product votes.
 const binding={roomId,owner,participant:owner,plan};
 const mechanical=inspectSemanticRoom(binding,semanticBatch(plan,owner,rows),{confirmMeaning:()=>true});
 const defaultGate=inspectSemanticRoom(binding,semanticBatch(plan,owner,rows));
 for(const cell of cells)if(cell.status==='declared'){
  const row=mechanical.input.observations.find(r=>r.contributionId===target.id&&r.center===cell.center);
  const issue=mechanical.issues.find(r=>r.center===cell.center);
  cell.status=row.outcome==='technical-invalid'?'technical-invalid':'mechanically-valid';
  cell.reason=issue?.reason??null;
  cell.shadowOutcome=row.outcome;cell.shadowAbstainReason=row.abstainReason;
  cell.withoutSemanticApproval=defaultGate.input.observations.find(r=>r.center===cell.center).outcome;
 }
 return {schemaValid,status:'received',cells};
}
