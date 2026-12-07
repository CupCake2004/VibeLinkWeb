import {SEMANTIC,ternaryMeasures} from './calculator.mjs';
import {buildDeviceProofPlan} from './device-demonstrated-observations.mjs';

export const PRODUCT_EVIDENCE_VERSION=1;
const MIN_VOTES=3,MIN_COVERAGE=.60;
const keys=['eligible','support','counter','a0','abstain'];
const counts=()=>({eligible:0,support:0,counter:0,a0:0,abstain:0});
const n=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
 .replace(/[“”„«»]/gu,'"').replace(/[’‘]/gu,"'").trim().replace(/[.!]$/u,'');
const atom=value=>n(value).replace(/^(?:the |la )/u,'');
const plain=x=>Boolean(x)&&x.length<=88&&!/[,.!?;:"<>\n]/u.test(x)&&
 !/\b(?:and|or|but|not|never|unless|if|instead|maybe|without|si|sau|ori|dar|nu|nici|daca|poate|fara)\b/u.test(x);
const ack=/^(?:am (?:primit|notat) (?:mesajul|notificarea)|confirm primirea|i (?:received|noted) the (?:message|notice)|noted)(?:,? (?:multumesc|thanks|thank you))?$/u;
const own=/^(?:eu (?:aleg|optez pentru)|aleg|am ales|i (?:choose|chose|opt for|pick|prefer)|prefer) (.+)$/u;
const other=/^(?!i |eu )[a-z-]+ (?:a ales|chose) (.+)$/u;
const offer=/^(?:poti alege intre|alege intre|choose between|you may choose between|preferi|do you prefer) (.+?) (?:sau|si|or|and) (.+?)\??$/u;
const clarify=/^(?:prin "([^"]+)" (?:intelegi|te referi la)|by "([^"]+)" do you mean) (.+?) (?:sau|ori|or) (.+)\?$/u;
const meaning=/^(?:credeam ca|acum cred ca|i thought|now i think) (.+?) (?:inseamna|insemna|means|meant|indica|indicates) (.+)$/u;
const opposites=[['intrare','iesire'],['entry','exit'],['sosire','plecare'],['arrival','departure'],['deschis','inchis'],['open','closed']];
const colors=[['rosu','rosie','red'],['verde','green'],['albastru','albastra','blue'],['galben','galbena','yellow'],
 ['alb','alba','white'],['negru','neagra','black']];
const color=value=>value?colors.findIndex(aliases=>aliases.includes(atom(value))):-1;
const matchOptions=x=>x?.length===2&&x.every(plain)&&atom(x[0])!==atom(x[1]);
const inOptions=(x,options)=>plain(x)&&matchOptions(options)&&options.some(v=>atom(x)===atom(v));
const text=message=>message?.parts.length===1?n(message.parts[0].text):'';

function measuredReflection(reply){
 const halves=reply.split('; ');
 if(halves.length!==2||!/^(?:credeam ca|i thought) /u.test(halves[0])||!/^(?:acum cred ca|now i think) /u.test(halves[1]))return false;
 const a=halves[0].match(meaning),b=halves[1].match(meaning);
 return Boolean(a&&b&&[a[1],a[2],b[1],b[2]].every(plain)&&atom(a[1])===atom(b[1])&&
  opposites.some(pair=>pair.includes(atom(a[2]))&&pair.includes(atom(b[2]))&&atom(a[2])!==atom(b[2])));
}

// Only local, narrow, verifiable relationships. Not a classifier for every
// possible phrasing. Eligibility is counted even when no rule can decide.
export function resolveProductSemanticSummary({room,owner,messages}){
 const roomId=room?.roomId;
 const plan=buildDeviceProofPlan({room,roomId,owner,expectedParticipants:room?.participants,messages,confirmedLocal:true});
 if(!plan)return null;
 const centers=Object.fromEntries(SEMANTIC.map(center=>[center,counts()]));
 for(const target of plan.targets){
  if(target.author!==owner)continue;
  const source=target.A.length===1?text(target.prefix.find(m=>m.id===target.A[0])):'';
  const reply=target.B.length===1?text(target.prefix.find(m=>m.id===target.B[0])):'';
  const options=source.match(offer)?.slice(1),query=source.match(clarify);
  const queried=matchOptions(query?.slice(3));
  const position=reply.match(own)?.[1],acknowledged=ack.test(reply);
  const offerFollowed=inOptions(position,options);
  const resolves=inOptions(reply.match(/^(?:ma refer la|i mean) (.+)$/u)?.[1],query?.slice(3));
  const reject=queried&&reply.match(/^(?:refuz sa explic ce inseamna|i refuse to explain what) "?([^";.]+?)"?(?: means)?$/u)?.[1];
  const refuses=plain(reject)&&atom(reject)===atom(query[1]??query[2]);
  const need=color(source.match(/^(?:foloseste numai|use only) (.+)$/u)?.[1]);
  const used=color(reply.match(/^(?:am folosit|i used) (.+)$/u)?.[1]);
  const applied=need>=0&&used>=0&&need===used;
  const violates=need>=0&&used>=0&&need!==used;
  const reconsidered=measuredReflection(reply);
  const refusedObject=reply.match(/^(?:refuz sa reconsider|i refuse to reconsider) (.+)$/u)?.[1];
  const askedObject=source.match(/^(?:reconsidera|reconsider) (.+)$/u)?.[1];
  const refusesReflection=plain(refusedObject)&&plain(askedObject)&&atom(refusedObject)===atom(askedObject);
  const add=(id,eligible,outcome)=>{
   if(!eligible)return;centers[id].eligible++;if(outcome)centers[id][outcome]++;
  };
  add('clarity',true,(acknowledged||plain(position)||resolves||reconsidered||applied||violates||refuses||refusesReflection)?'support':null);
  add('continuity',target.A.length>0,offerFollowed||resolves||applied||violates||refuses||refusesReflection?'support':null);
  add('listening',target.A.length>0,offerFollowed||resolves||applied?'support':violates?'counter':acknowledged?'abstain':null);
  add('expression',matchOptions(options),offerFollowed?'support':
   acknowledged||plain(reply.match(other)?.[1])?'a0':null);
  add('repair',queried,resolves?'support':refuses?'counter':null);
  add('reflection',true,reconsidered?'support':refusesReflection?'counter':null);
 }
 return {version:PRODUCT_EVIDENCE_VERSION,roomId,owner,centers};
}

const integer=x=>Number.isSafeInteger(x)&&x>=0;
const verified=x=>x.support+x.counter+x.a0+x.abstain;
export function readProductSemanticSummary(data,{roomId,owner,maxContributions}){
 if(!integer(maxContributions)||!data||Object.keys(data).sort().join(',')!=='centers,owner,roomId,version'||data.version!==PRODUCT_EVIDENCE_VERSION||
   data.roomId!==roomId||data.owner!==owner||!data.centers||Object.keys(data.centers).length!==SEMANTIC.length)return null;
 const out={};
 for(const id of SEMANTIC){
  const row=data.centers[id];
  if(!row||Object.keys(row).length!==keys.length||keys.some(k=>!Object.hasOwn(row,k)||!integer(row[k]))||
    row.eligible>maxContributions||verified(row)>row.eligible||
    (id==='expression'?row.counter!==0:row.a0!==0))return null;
  out[id]=Object.fromEntries(keys.map(k=>[k,row[k]]));
 }
 return {version:PRODUCT_EVIDENCE_VERSION,roomId,owner,centers:out};
}

export function projectProductSemantics(roomIds,owner,localFacts){
 const summaries=roomIds.map(roomId=>{
  const fact=localFacts.find(f=>f?.roomId===roomId);
  const max=fact?.coverage?.ownTurns;
  return fact?.status==='factual-only'&&integer(max)?
   readProductSemanticSummary(fact.productSemantic,{roomId,owner,maxContributions:max}):null;
 });
 return Object.fromEntries(SEMANTIC.map(center=>{
  if(summaries.some(s=>!s))return [center,{center,status:'unavailable',value:null}];
  const c=counts();
  for(const s of summaries)for(const k of keys)c[k]+=s.centers[center][k];
  const assessed=verified(c),expression=center==='expression',denominator=c.support+(expression?c.a0:c.counter);
  const coverage=c.eligible?assessed/c.eligible:null,limited=coverage!==null&&coverage<MIN_COVERAGE;
  const status=limited?'insufficient':!denominator?'no-evidence':denominator<MIN_VOTES?'insufficient':'visible';
  const values=status==='visible'?(expression?{raw:100*c.support/denominator}:ternaryMeasures(c.support,c.counter)):null;
  return [center,{center,status,counts:c,denominator, values,value:values?.[expression?'raw':'laplace']??null,
   productCoverage:{eligible:c.eligible,verified:assessed,limited}}];
 }));
}
