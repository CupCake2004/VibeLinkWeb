// Isolated candidate. The V1 schema, archive decoder and indicator policy are not changed.
import {SEMANTIC} from '../postanalysis-direct/profile.mjs';
import {A0,bindSources} from './evidence.mjs';
import {VERSION as V1,FACT_SCHEMA,RELATIONS} from './attributed-facts-qa.mjs';
import {verifyAttributedV1} from './attributed-verifier-v1.qa.mjs';

export const VERSION='qa-attributed-facts-2';
const own=['target'],pair=['context','target'];
const rule=(center,roles,evidence)=>Object.freeze({center,roles:Object.freeze([...roles]),evidence});
export const REQUIREMENTS=Object.freeze({
 'states-own-choice':rule('expression',own,'B face o alegere explicită, proprie și necondiționată; nu explică doar sensul unui termen și nu atribuie altcuiva alegerea.'),
 'resolves-asked-meaning':rule('repair',pair,'A cere sensul unui termen dintre două alternative, iar B spune ce sens avea în vedere, nu ce obiect ar alege.'),
 'clear-stated-limit':rule('clarity',own,'B formulează inteligibil la persoana întâi o limită sau un refuz explicit, cu obiect identificabil.'),
 'clear-stated-interpretation':rule('clarity',own,'B formulează inteligibil în nume propriu ce sens atribuie unui reper.'),
 'stays-on-queried-term':rule('continuity',pair,'A cere sensul unui termen, iar B răspunde sau refuză lămurirea exact pentru termenul din întrebare.'),
 'continues-by-reinterpretation':rule('continuity',pair,'A enunță sensul unui reper; B dezvoltă același subiect prin două interpretări proprii distincte pentru același reper.'),
 'uses-stated-information':rule('listening',pair,'A enunță o informație afirmativă despre un reper; B arată reconsiderarea aceluiași reper și adoptă sensul concret indicat de A. Repetarea unui cuvânt, citarea sau confirmarea primirii nu sunt suficiente.'),
 'states-own-limit':rule('expression',own,'B își asumă explicit limita sau refuzul referitor la o acțiune ori informație precisă; nu spune doar ce limită are altcineva.'),
 'states-own-interpretation':rule('expression',own,'B își asumă la persoana întâi o interpretare afirmativă pentru un reper; nu relatează doar interpretarea altcuiva și nu face o selecție de obiecte.'),
});
const NEW=Object.fromEntries(Object.entries(REQUIREMENTS).filter(([id,r])=>!RELATIONS[r.center].includes(id)));
const copy=structuredClone(FACT_SCHEMA);
copy.properties.version.enum=[VERSION];
for(const [id,r] of Object.entries(NEW))copy.properties.observations.properties[r.center].properties.relation.enum.push(id);
export const FACT_SCHEMA_V2=copy;
export const INSTRUCTIONS_V2='Returnează '+VERSION+' pentru toate cele șase centre. Dovada se ia din mesajele eligibile cu ID de mesaj, autor și fragment literal. '+
 'Separă alegerile, limitele, interpretările, lămuririle și folosirea informației. Dacă nicio relație permisă nu se susține, folosește unestablished cu facts=[]; nu forța verdictul. Reguli de dovadă: '+
 JSON.stringify(REQUIREMENTS);

const shape=(x,keys)=>Boolean(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)));
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[“”„«»]/gu,'"').trim();
const literal=m=>m?.parts.length===1?m.parts[0].text.trim():null;
const safe=s=>typeof s==='string'&&s.length<=88&&/^[\p{L}\p{N}][\p{L}\p{N} '’-]*$/u.test(s)&&
 !/\b(?:nu|nici|daca|doar|sau|si|dar|probabil|poate|not|never|if|unless|only|or|and|but|might|may|maybe|could)\b/u.test(s);
const key=s=>s.replace(/^(?:the |la )/u,'');
const opposite=[['intrare','iesire'],['entry','exit'],['sosire','plecare'],['arrival','departure'],['deschis','inchis'],
 ['open','closed'],['start','stop'],['pornire','oprire']];
const toClause=s=>norm(s??'').replace(/\.$/u,'');
function limit(text){
 const t=toClause(text);
 const refused=t.match(/^(?:refuz sa explic ce inseamna (.+)|i refuse to explain what (.+) means)$/u);
 const withheld=t.match(/^(?:nu (?:dezvalui|divulg)|i do not share|i won't share) (.+)$/u)?.[1];
 const term=refused?.[1]??refused?.[2];
 if(safe(term))return {term:key(term)};
 return safe(withheld)?{term:null}:null;
}
function assignment(text){
 const m=toClause(text).match(/^(.*?) (?:inseamna|insemna|indica|means|meant|indicates) (.+)$/u);
 return m&&safe(m[1])&&safe(m[2])?{subject:key(m[1]),value:key(m[2])}:null;
}
function ownReading(text){
 const m=toClause(text).match(/^(?:cred ca|acum cred ca|i think|now i think) (.+)$/u);
 return m?assignment(m[1]):null;
}
function shift(text){
 const parts=text?.split('; ')??[];if(parts.length!==2)return null;
 const prev=toClause(parts[0]).match(/^(?:credeam ca|i thought) (.+)$/u);
 if(!prev||!/^(?:acum cred ca|now i think) /u.test(toClause(parts[1])))return null;
 const old=assignment(prev[1]),latest=ownReading(parts[1]);
 return old&&latest&&old.subject===latest.subject&&opposite.some(([x,y])=>x===old.value&&y===latest.value||y===old.value&&x===latest.value)?latest:null;
}
function assertedA(text){
 const t=toClause(text).replace(/^(?:in (?:the )?[^,;.!?]{1,52}), /u,'');
 if(/^(?:b|he|she|they|el|ea|ei|cred|i thought|i think|se spune) /u.test(t))return null;
 return assignment(t);
}
function askedTerm(text){
 const m=norm(text??'').match(/^(?:prin "([^"]+)" (?:te referi la|intelegi)|by "([^"]+)" do you mean) (.+?) (?:sau|ori|or) (.+)\?$/u);
 const term=m?.[1]??m?.[2];
 return m&&safe(term)&&safe(m[3])&&safe(m[4])&&key(m[3])!==key(m[4])?key(term):null;
}
function resolves(text){
 const m=toClause(text).match(/^(?:ma refer la|i mean) (.+)$/u)?.[1];
 return safe(m)?key(m):null;
}
const neutral=m=>/^(?:noted|confirm primirea|am primit mesajul|i received the message)$/u.test(toClause(literal(m)));

function verifyNewProof(relation,plan,target,context,b){
 const bt=literal(b);if(!bt)return false;
 if(['clear-stated-limit','states-own-limit'].includes(relation))return Boolean(limit(bt));
 if(['clear-stated-interpretation','states-own-interpretation'].includes(relation))return Boolean(ownReading(bt)||shift(bt));
 const c=literal(context);if(!c)return false;
 // Older information is usable only if intervening replies do not reopen or
 // replace it. We deliberately do not guess about a contested/retracted rule.
 if(target.prefix.some(m=>m.position>context.position&&m.position<b.position&&!neutral(m)))return false;
 if(relation==='stays-on-queried-term'){
  const term=askedTerm(c);
  if(!term)return false;
  if(limit(bt)?.term===term)return true;
  const answer=resolves(bt);
  if(!answer)return false;
  const reply=JSON.stringify({version:V1,observations:{repair:{verdict:'support',abstainReason:'none',relation:'resolves-asked-meaning',facts:[
   {messageId:context.id,role:'context',author:context.author,fragment:c},{messageId:b.id,role:'target',author:b.author,fragment:bt},
  ]}}});
  return verifyAttributedV1(plan,target,reply).find(r=>r.center==='repair').status==='confirmed';
 }
 const a=assertedA(c),updated=shift(bt);
 return Boolean(a&&updated&&a.subject===updated.subject&&
  (relation==='continues-by-reinterpretation'||relation==='uses-stated-information'&&a.value===updated.value));
}

export function verifyAttributedFactsV2(plan,target,raw){
 if(plan.source.mode!=='fictional-replay'||!plan.targets.includes(target))throw TypeError('qa-v2-target-required');
 const make=(center,status,reason,proof=null,verdict=null,a0=null,sourceOrder=null)=>({center,status,reason,proof,verdict,
  abstainReason:a0,vote:status==='confirmed'&&(verdict==='support'||verdict==='counter'||a0===A0),...(sourceOrder?{sourceOrder}:{})});
 let root;try{root=JSON.parse(raw);}catch{/* no repair */}
 const okay=shape(root,['version','observations'])&&root.version===VERSION&&shape(root.observations,SEMANTIC);
 if(!okay)return SEMANTIC.map(c=>make(c,raw==null?'technical-missing':'technical-invalid','invalid-qa-v2-envelope'));
 const legacy=verifyAttributedV1(plan,target,JSON.stringify({version:V1,observations:root.observations}));
 return SEMANTIC.map((center,i)=>{
  const r=root.observations[center],p=FACT_SCHEMA_V2.properties.observations.properties[center].properties;
  const out=(s,why,...parts)=>make(center,s,why,...parts);
  if(!shape(r,Object.keys(p))||!p.relation.enum.includes(r.relation)||!p.verdict.enum.includes(r.verdict)||
     !p.abstainReason.enum.includes(r.abstainReason)||r.abstainReason===A0&&r.verdict!=='abstain'||!Array.isArray(r.facts)||r.facts.length>4)
   return out('technical-invalid','invalid-center-shape');
  if(r.relation==='unestablished')return r.facts.length?out('technical-invalid','unestablished-requires-empty-facts'):
   out('unestablished','no-typed-relationship-claimed');
  const spec=Object.hasOwn(NEW,r.relation)?NEW[r.relation]:null;
  if(!spec){
   const x=legacy[i];return out(x.status,x.reason,x.status==='confirmed'?{relation:r.relation,passageIds:x.passageIds}:null,x.verdict,x.abstainReason,x.sourceOrder);
  }
  if(r.facts.length!==spec.roles.length)return out('proof-not-selected','wrong-number-of-evidence-anchors');
  const messages=new Map(),facts=new Map();
  for(const f of r.facts){
   if(!shape(f,['role','messageId','author','fragment'])||!spec.roles.includes(f.role)||facts.has(f.role)||
      typeof f.fragment!=='string'||!f.fragment.trim()||f.fragment.length>320)return out('technical-invalid','invalid-evidence-reference');
   const m=target.prefix.find(x=>x.id===f.messageId);
   if(!m)return out('technical-invalid','id-outside-eligible-prefix');
   if(m.author!==f.author)return out('technical-invalid','source-author-mismatch');
   if(f.role==='context'?(m.author===target.author||target.B.includes(m.id)):(!target.B.includes(m.id)||m.author!==target.author))
    return out('technical-invalid','source-role-mismatch');
   if(!m.parts.some(x=>x.text.includes(f.fragment)))return out('technical-invalid','fragment-not-literal-in-source');
   messages.set(f.role,m);facts.set(f.role,f);
  }
  const ordered=spec.roles.map(role=>facts.get(role)),ids=ordered.map(x=>x.messageId),bound=bindSources(plan,target,ids);
  if(bound.error)return out('technical-invalid',bound.error);
  if(target.B.length!==1||!verifyNewProof(r.relation,plan,target,messages.get('context'),messages.get('target')))
   return out('not-evaluable-by-rules','original-messages-do-not-prove-declared-relationship');
  if(ordered.some(f=>literal(messages.get(f.role))!==f.fragment))return out('proof-not-selected','decisive-complete-message-not-quoted');
  if(r.verdict!=='support'||r.abstainReason!=='none')return out('contradicted','proven-relationship-requires-support');
  const given=r.facts.map(f=>f.messageId);
  return out('confirmed',null,{relation:r.relation,passageIds:ids,facts:ordered},'support',null,
   given.some((id,j)=>id!==ids[j])?{declared:given,transcript:ids}:null);
 });
}
