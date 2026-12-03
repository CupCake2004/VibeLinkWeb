// QA candidate contract. The historical decoder and the live pilot stay unchanged.
import {SEMANTIC} from '../postanalysis-direct/profile.mjs';

export const A0='evaluable-without-own-position';
export const SCHEMA_NAME='vibelink_qa_observations_1';
export const VERDICTS=['support','counter','abstain','inconclusive'];
export const vote=o=>o.verdict==='support'||o.verdict==='counter'||o.abstainReason===A0;
const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const nonempty=x=>typeof x==='string'&&x.trim().length>0;

export function bindSources(plan,target,ids){
 if(!plan.targets.includes(target)||!Array.isArray(ids)||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length)
  return {error:'invalid-or-duplicate-source'};
 const byId=new Map(target.prefix.map(m=>[m.id,m])),bSet=new Set(target.B),aSet=new Set(target.A);
 const bStart=byId.get(target.B[0])?.position,bEnd=byId.get(target.B.at(-1))?.position;
 if(!Number.isSafeInteger(bStart)||!Number.isSafeInteger(bEnd))return {error:'invalid-target-binding'};
 const sources=[];let previous=-1;
 for(const id of ids){
  const m=byId.get(id),role=bSet.has(id)?'b':aSet.has(id)?'a':'history';
  if(!m||!target.eligibleIds.includes(id))return {error:'outside-eligible-prefix'};
  if(!plan.source.participants.includes(m.author)||role==='b'&&m.author!==target.author||role==='a'&&m.author===target.author)
   return {error:'wrong-source-author-or-role'};
  if(!Number.isSafeInteger(m.position)||m.position<=previous||m.position>bEnd||role!=='b'&&m.position>=bStart)
   return {error:'wrong-source-order'};
  previous=m.position;sources.push({messageId:id,author:m.author,role});
 }
 return {sources};
}

export function decodeObservations(plan,target,raw){
 let object;try{object=typeof raw==='string'?JSON.parse(raw):null;}catch{/* invalid envelope */}
 const rootOk=keys(object,['observations'])&&object.observations&&typeof object.observations==='object'&&!Array.isArray(object.observations)&&
  Object.keys(object.observations).every(c=>SEMANTIC.includes(c));
 return SEMANTIC.map(center=>{
  const fail=(status,reason)=>({center,status,reason,observation:null});
  if(raw==null)return fail('technical-missing','no-result');
  if(!rootOk)return fail('technical-invalid','invalid-json-or-envelope');
  const rawRow=object.observations[center],expression=center==='expression';
  if(!Object.hasOwn(object.observations,center))return fail('technical-missing','missing-center');
  if(!keys(rawRow,['verdict','messageIds','justification',...(expression?['abstainReason']:[])])||!VERDICTS.includes(rawRow.verdict)||
   !nonempty(rawRow.justification)||!Array.isArray(rawRow.messageIds)||expression&&(rawRow.verdict==='counter'||
    !['none',A0].includes(rawRow.abstainReason)||rawRow.abstainReason===A0&&rawRow.verdict!=='abstain'))
   return fail('technical-invalid','invalid-center-shape');
  const o={center,owner:target.author,contributionId:target.id,verdict:rawRow.verdict,
   abstainReason:rawRow.abstainReason===A0?A0:null,justification:rawRow.justification};
  const bound=bindSources(plan,target,rawRow.messageIds);
  if(bound.error)return fail('technical-invalid',bound.error);
  const sources=bound.sources;
  if(!vote(o)&&sources.length!==0)return fail('technical-invalid','nonvoting-observation-with-sources');
  if(vote(o)&&!sources.some(s=>s.role==='b'))return fail('technical-invalid','missing-target-evidence');
  if(vote(o)&&center==='continuity'&&(!target.A.length||!sources.some(s=>s.role!=='b')))
   return fail('technical-invalid','missing-earlier-thread-evidence');
  if(vote(o)&&(center==='listening'||center==='repair'&&o.verdict==='counter')&&
   !sources.some(s=>s.role!=='b'&&s.author!==target.author))return fail('technical-invalid','missing-counterpart-evidence');
  return {center,status:'mechanically-valid',reason:null,observation:{...o,sources}};
 });
}

const OMISSIONS=['condition','own-position','present-behavior','necessary-explanation'];
export const RULE_KEYS=Object.freeze(Object.fromEntries(SEMANTIC.map(c=>[c,`analysis-v1-essential/${c}`])));

// `finding` belongs to the separately configured verifier, not model output.
// IDs and a statement of confidence are not promoted to semantic proof.
export function gradeFinding(plan,target,cell,finding){
 const shell={center:cell.center,rule:RULE_KEYS[cell.center],omissions:[],passages:[]};
 if(cell.status!=='mechanically-valid')return {...shell,status:cell.status,score:null,reason:cell.reason};
 const pending=reason=>({...shell,status:'unverified',score:null,reason});
 if(!finding||finding.kind==='unknown')return pending('semantic-support-not-confirmed');
 if(!['supported','incomplete','meaning-error'].includes(finding.kind)||finding.rule!==shell.rule||!nonempty(finding.reason)||
  !Array.isArray(finding.omissions)||finding.omissions.some(i=>!OMISSIONS.includes(i)))return pending('invalid-verifier-finding');
 const b=bindSources(plan,target,finding.passageIds);
 if(b.error||!b.sources.some(s=>s.role==='b'))return pending('verifier-evidence-not-bound-to-target');
 const obs=cell.observation,match=finding.verifiedVerdict===obs.verdict&&Boolean(finding.verifiedA0)===(obs.abstainReason===A0);
 if((finding.kind==='supported'||finding.kind==='incomplete')&&(!match||finding.independentlyConfirmed!==true))
  return pending('verdict-not-independently-confirmed');
 if(finding.kind!=='meaning-error'&&vote(obs)){
  const before=b.sources.filter(s=>s.role!=='b');
  if(cell.center==='continuity'&&!before.length)return pending('verifier-missing-earlier-thread');
  if((cell.center==='listening'||cell.center==='repair'&&obs.verdict==='counter')&&!before.some(s=>s.author!==target.author))
   return pending('verifier-missing-counterpart-evidence');
 }
 if(finding.kind==='meaning-error'&&finding.errorDemonstrated!==true)return pending('meaning-error-not-demonstrated');
 if(obs.verdict==='inconclusive'&&finding.kind!=='meaning-error')return pending('semantic-support-not-confirmed');
 const score=finding.kind==='supported'?1:finding.kind==='incomplete'?0.5:0;
 const passages=b.sources.map(s=>({...s,text:target.prefix.find(m=>m.id===s.messageId).parts.map(p=>p.text).join('\n')}));
 return {...shell,status:finding.kind,score,passages,reason:finding.reason,omissions:[...new Set(finding.omissions)]};
}
