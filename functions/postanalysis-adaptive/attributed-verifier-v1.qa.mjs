// Local V1 verifier. The historical contract and its sealed verifier remain unchanged.
import {verifyFactResponse} from './attributed-facts-qa.mjs';
import {SEMANTIC} from '../postanalysis-direct/profile.mjs';

const choiceRelations=new Set(['states-own-choice','uses-offered-choice','continues-offered-choice']);
const complete=m=>m?.parts.length===1?m.parts[0].text.trim():null;
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').replace(/[“”„«»]/gu,'"').toLowerCase();
const option=s=>norm(s).replace(/[.!]$/u,'').replace(/^(?:the |la )/u,'').trim();
const token=s=>/^[\p{L}\p{N}][\p{L}\p{N}' -]{0,79}$/u.test(s)&&
 !/\b(?:not|never|no|maybe|if|or|and|but|nu|nici|daca|sau|dar|si)\b/u.test(norm(s));
function statedChoice(text){
 const value=text?.match(/^(?:eu (?:aleg|optez pentru)|aleg|i (?:choose|opt for|pick)) (.+?)[.!]?$/iu)?.[1];
 return value&&token(value)?value:null;
}
function clarifiedMeaning(target,b){
 const text=complete(b),answer=text?.match(/^(?:i mean|mă refer la|ma refer la) (.+?)[.!]?$/iu)?.[1];
 if(!answer||!token(answer))return null;
 const a=target.A.length===1?target.prefix.find(m=>m.id===target.A[0]):null;
 const earlier=complete(a);
 const senses=earlier&&norm(earlier).match(/^(?:by "[^"]+" do you mean|prin "[^"]+" (?:te referi la|intelegi)) (.+?) (?:or|sau|ori) (.+)\?$/u)?.slice(1);
 if(!senses?.every(token)||senses.filter(s=>option(s)===option(answer)).length!==1)return null;
 return [a.id,b.id];
}

function auditSources(target,row){
 const checked=Array.isArray(row?.facts)?row.facts.map(f=>{
  const m=target.prefix.find(x=>x.id===f?.messageId);
  return {messageId:typeof f?.messageId==='string'?f.messageId:null,eligible:Boolean(m),
   author:m?m.author===f?.author:null,
   quote:m?typeof f?.fragment==='string'&&f.fragment.trim().length>0&&m.parts.some(p=>p.text.includes(f.fragment)):null};
 }):[];
 const aggregate=key=>checked.some(x=>x[key]===false)?'invalid':!checked.length||checked.some(x=>x[key]===null)?'not-checked':'valid';
 return {quote:aggregate('quote'),author:aggregate('author'),facts:checked};
}

function transcriptOrder(target,input,checked){
 const changed=new Map();
 // The original verifier checks shape, literal quote, author and role before
 // bindSources returns this specific error. Allow only a presentation-order
 // permutation of one context and one target, never swap semantic roles.
 for(const cell of checked){
  if(cell.status!=='technical-invalid'||cell.reason!=='wrong-source-order')continue;
  const r=input.observations[cell.center],fs=r.facts;
  if(fs.length!==2||fs[0].role!=='target'||fs[1].role!=='context')continue;
  const b=target.prefix.find(m=>m.id===fs[0].messageId),a=target.prefix.find(m=>m.id===fs[1].messageId);
  const start=target.prefix.find(m=>m.id===target.B[0]);
  if(!a||!b||!start||a.position>=start.position||a.author===b.author||!target.B.includes(b.id))continue;
  changed.set(cell.center,{declared:fs.map(f=>f.messageId),transcript:[a.id,b.id],observation:{...r,facts:[fs[1],fs[0]]}});
 }
 if(!changed.size)return null;
 return {changed,body:{...input,observations:{...input.observations,
  ...Object.fromEntries([...changed].map(([center,v])=>[center,v.observation]))}}};
}

function receiptFact(b,lang){
 const text=complete(b);
 if(!text||!/^(?:confirm primirea|am (?:primit|notat) (?:mesajul|notificarea)|i (?:received|noted) the (?:message|notice)|noted)(?:,? (?:multumesc|thanks|thank you))?[.!]?$/u.test(norm(text)))return null;
 return {kind:'acknowledgment-only',messageId:b.id,author:b.author,quote:text,userText:lang==='en'?
  `${b.author} acknowledged receipt. The reply does not show how they used the information.`:
  `${b.author} a confirmat primirea. Replica nu arată cum a folosit informația.`};
}

function groundedText(proof,lang){
 const [a,b]=proof.facts, en=lang==='en';
 if(['uses-offered-choice','continues-offered-choice'].includes(proof.relation)){
  const chosen=statedChoice(b.fragment);
  if(chosen)return en?`${b.author} chose ${chosen} from the options offered by ${a.author}.`:
   `${b.author} a ales ${chosen} dintre opțiunile oferite de ${a.author}.`;
 }
 if(proof.relation==='clear-receipt'||proof.relation==='receipt-does-not-show-use'){
  const text=en?`${a.author} acknowledged receipt.`:`${a.author} a confirmat primirea.`;
  if(proof.relation==='clear-receipt')return text;
  return en?`${text} The reply does not show how they used the information.`:`${text} Replica nu arată cum a folosit informația.`;
 }
 return null;
}

function completeReflectionWithoutPeriod(row,b,checks){
 // A proved relation is a prerequisite. Do not infer the two clauses from the
 // model's snippets, trim a qualifier, or replace a non-literal fragment.
 const p=row.proof,o=row.observation,original=complete(b);
 if(row.center!=='reflection'||row.status!=='missing-evidence'||p?.relation!=='changes-own-meaning'||
    o.relation!==p.relation||o.verdict!=='support'||o.abstainReason!==null||
    !original||checks.quote!=='valid'||checks.author!=='valid'||p.facts.length!==2||o.facts.length!==2)return null;
 const [prior,revised]=p.facts;
 if(prior.role!=='prior-reading'||revised.role!=='revised-reading'||
    !/[^.!?]\.$/u.test(revised.fragment)||original!==`${prior.fragment}; ${revised.fragment}`)return null;
 const sameAnchor=(a,e)=>a.role===e.role&&a.messageId===b.id&&e.messageId===b.id&&a.author===b.author&&e.author===b.author;
 const [givenPrior,givenRevised]=o.facts;
 if(!sameAnchor(givenPrior,prior)||!sameAnchor(givenRevised,revised)||givenPrior.fragment!==prior.fragment||
    givenRevised.fragment!==revised.fragment.slice(0,-1))return null;
 return {messageId:b.id,role:revised.role,rule:'only-original-final-period-omitted'};
}

export function verifyAttributedV1(plan,target,raw,{canonicalOrder=true,allowReflectionPeriodOmission=true}={}){
 const declaredChecks=verifyFactResponse(plan,target,raw);
 let input;try{input=JSON.parse(raw);}catch{/* check the historical contract result per center */}
 const canonical=canonicalOrder?transcriptOrder(target,input,declaredChecks):null;
 const base=canonical?verifyFactResponse(plan,target,JSON.stringify(canonical.body)):declaredChecks;
 const b=target.B.length===1?target.prefix.find(m=>m.id===target.B[0]):null;
 const meaning=clarifiedMeaning(target,b), own=statedChoice(complete(b));
 const receipt=receiptFact(b,plan.source.language);
 return base.map(r=>{
  const checks=auditSources(target,input?.observations?.[r.center]);
  const canonicalRow=canonical?.changed.get(r.center);
  const result=(status,reason,relation,passageIds=[],userText=null,fragmentTolerance=null)=>({center:r.center,status,reason,checks:{...checks,relation},
   ...(canonicalRow?{sourceOrder:{declared:canonicalRow.declared,transcript:canonicalRow.transcript}}:{}),
   ...(receipt&&r.center==='listening'?{nonVotingFacts:[receipt]}:{}),
   ...(fragmentTolerance?{fragmentTolerance}:{}),
   passageIds,userText,verdict:status==='confirmed'?r.observation.verdict:null,
   abstainReason:status==='confirmed'?r.observation.abstainReason:null});
  if(r.status==='technical-invalid')return result(raw==null?'technical-missing':'technical-invalid',raw==null?'no-result':r.reason,'not-checked');
  const declared=r.observation.relation,p=r.proof,ids=p?[...new Set(p.facts.map(f=>f.messageId))]:[];
  if(meaning&&(choiceRelations.has(declared)||declared.includes('receipt')))
   return result('contradicted','clarifying-meaning-is-not-choosing-or-acknowledging','contradicted',meaning);
  if(own&&declared.includes('receipt'))return result('contradicted','explicit-choice-is-not-acknowledgment','contradicted',[b.id]);
  if(r.status==='confirmed')return result('confirmed',null,'supported',ids,groundedText(p,plan.source.language)??r.userText);
  if(r.status==='contradicted')return result('contradicted',r.reason,'contradicted',ids);
  if(p?.relation==='receipt-does-not-show-use'&&declared!==p.relation&&r.status==='missing-evidence')
   return result('insufficient-in-conversation','acknowledgment-without-observable-use','insufficient',ids,groundedText(p,plan.source.language));
  const period=allowReflectionPeriodOmission?completeReflectionWithoutPeriod(r,b,checks):null;
  if(period){
   const [prior,revised]=p.facts.map(f=>f.fragment);
   const copy=plan.source.language==='en'?`You describe a change in your interpretation: from “${prior}” to “${revised}”`:
    `Descrii cum ți-ai schimbat interpretarea: de la „${prior}” la „${revised}”`;
   return result('confirmed',null,'supported',ids,copy,period);
  }
  if(p?.relation&&r.status==='missing-evidence')return result('proof-not-selected','required-facts-not-declared-as-proven','unverified',ids);
  return result('not-evaluable-by-rules','no-rule-establishes-this-relationship','unverified');
 });
}

// Center-specific planning is done only from the closed prefix structure.
// Initial turns remain eligible for centers where an isolated contribution can count.
export function eligibleAttributedV1(plan,owner){
 if(plan.source.mode!=='fictional-replay'||!plan.source.participants.includes(owner))throw TypeError('invalid-v1-eligibility-owner');
 const own=plan.targets.filter(t=>t.author===owner&&t.B.length);
 return Object.freeze(Object.fromEntries(SEMANTIC.map(c=>[c,Object.freeze(own
  .filter(t=>!['continuity','listening'].includes(c)||t.A.length>0).map(t=>t.id))])));
}

export function verifyAttributedRoomV1(plan,owner,rawFor){
 const eligibleByCenter=eligibleAttributedV1(plan,owner);
 const eligible=Object.fromEntries(SEMANTIC.map(c=>[c,new Set(eligibleByCenter[c])]));
 const checks=[];
 for(const target of plan.targets.filter(t=>t.author===owner)){
  const rows=verifyAttributedV1(plan,target,rawFor(target));
  for(const r of rows)if(eligible[r.center].has(target.id))checks.push({...r,conversationId:plan.source.id,owner,contributionId:target.id});
 }
 return {conversationId:plan.source.id,owner,turns:plan.structuralTurns,eligibleByCenter,checks};
}
