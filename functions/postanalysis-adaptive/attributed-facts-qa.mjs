// Candidate QA contract. No IO, model invocation, historical conversion or UI wiring.
import {SEMANTIC} from '../postanalysis-direct/profile.mjs';
import {A0,RULE_KEYS,VERDICTS,bindSources} from './evidence.mjs';

export const VERSION='qa-attributed-facts-1';
const map={
 clarity:{'clear-receipt':'support','clear-choice':'support'},
 continuity:{'continues-offered-choice':'support','receipt-adds-no-topic':'abstain'},
 listening:{'uses-offered-choice':'support','violates-exclusive-option':'counter','receipt-does-not-show-use':'abstain'},
 expression:{'states-own-choice':'support','reports-other-choice':A0,'receipt-has-no-position':A0},
 repair:{'resolves-asked-meaning':'support','refuses-asked-meaning':'counter','receipt-does-not-clarify':'abstain'},
 reflection:{'changes-own-meaning':'support','keeps-own-meaning':'abstain','receipt-does-not-reconsider':'abstain'},
};
export const RELATIONS=Object.freeze(Object.fromEntries(SEMANTIC.map(c=>[c,Object.freeze(Object.keys(map[c]))])));
const roles=['target','context','prior-reading','revised-reading'];
const shape=(props)=>({type:'object',properties:props,required:Object.keys(props),additionalProperties:false});
const enu=(...values)=>({type:'string',enum:values});
export const FACT_SCHEMA=shape({version:enu(VERSION),observations:shape(Object.fromEntries(SEMANTIC.map(center=>[center,
 shape({verdict:enu(...(center==='expression'?VERDICTS.filter(v=>v!=='counter'):VERDICTS)),
 abstainReason:enu('none',...(center==='expression'?[A0]:[])),relation:enu(...RELATIONS[center],'unestablished'),
 facts:{type:'array',maxItems:4,items:shape({role:enu(...roles),messageId:{type:'string'},author:{type:'string'},fragment:{type:'string'}})}})])))});
export const FACT_INSTRUCTIONS='Returnează numai JSON qa-attributed-facts-1 cu toate cele șase centre. Păstrează verdictul per centru. Nu furniza proză pentru utilizator. Pentru fiecare relație declarată indică fapte: role, messageId, author și fragment literal, fără traducere, din mesajele eligibile. Rolul target este afirmația lui B; context este sursa anterioară, inclusiv când nu este A imediat. Pentru Reflecție folosește prior-reading și revised-reading cu clauze distincte din B. Nu separa negația sau condiția de predicat și nu cita un cuvânt izolat drept relație. Folosește unestablished și facts=[] dacă nu poți indica o relație susținută. A₀ este numai pentru Exprimare evaluabilă fără poziție proprie. Relațiile admise pe centre: '+JSON.stringify(RELATIONS)+'.';
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const fields=(x,ks)=>obj(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const nonempty=s=>typeof s==='string'&&s.trim().length>0;
const n=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[’‘]/gu,"'").replace(/[“”„«»]/gu,'"').trim().replace(/[.!]$/u,'');
const atom=s=>n(s).replace(/^(?:the |la )/u,'');
const labels=[['alb','alba','white'],['negru','neagra','black'],['rosu','rosie','red'],
 ['verde','green'],['albastru','albastra','blue'],['galben','galbena','yellow']];
const opposites=[['intrare','iesire'],['entry','exit'],['sosire','plecare'],['arrival','departure'],
 ['deschis','inchis'],['open','closed'],['start','stop'],['pornire','oprire']];
const disjoint=(a,b)=>{
 const x=labels.findIndex(c=>c.includes(atom(a))),y=labels.findIndex(c=>c.includes(atom(b)));
 return x>=0&&y>=0&&x!==y;
};
const contrastMeaning=(a,b)=>opposites.some(([x,y])=>atom(a)===x&&atom(b)===y||atom(a)===y&&atom(b)===x);
const safe=x=>nonempty(x)&&x.length<=88&&!/[.!?;:"<>\n]/u.test(x)&&
 !/\b(?:si|sau|ori|and|or|dar|but|daca|if|unless|might|maybe|nu|not|nici|except|instead)\b/u.test(x);
const complete=m=>m?.parts.length===1?m.parts[0].text.trim():null;
const fact=(m,role,fragment=complete(m))=>({role,messageId:m.id,author:m.author,fragment});
const proof=(relation,facts)=>({relation,facts});
const ack=/^(?:am (?:primit|notat) (?:mesajul|notificarea)|confirm primirea|i (?:received|noted) the (?:message|notice)|noted)(?:,? (?:multumesc|thanks|thank you))?$/u;
const askAck=/\b(?:confirma|confirmati|consemneaza|raspunde|acknowledge|confirm|reply|say)\b/u;

function localProof(center,target,b){
 const bt=complete(b);if(!bt)return {};
 const btxt=n(bt), others=target.prefix.filter(m=>m.position<b.position&&m.author!==b.author);
 const last=others.at(-1), lastText=complete(last), bx=fact(b,'target');
 const own=btxt.match(/^(?:eu (?:aleg|optez pentru)|aleg|i (?:choose|opt for|pick)) (.+)$/u);
 const acted=btxt.match(/^(?:am folosit|i used) (.+)$/u);
 const other=btxt.match(/^(?:([a-z-]+) a ales|([a-z-]+) chose) (.+)$/u);
 const priorFacts=prepare=>{
  const options=others.flatMap(m=>{const s=complete(m);const value=s&&prepare(n(s));return value?[{m,value}]:[];});
  // A second instruction/condition might supersede the first. For this QA
  // relation, only an exact unique source followed by acknowledgments is safe.
  if(options.length!==1||others.some(m=>m.position>options[0].m.position&&!ack.test(n(complete(m)??''))))return null;
  return options[0];
 };
 if(ack.test(btxt)){
  if(center==='clarity')return {proof:proof('clear-receipt',[bx])};
  if(center==='expression')return {proof:proof('receipt-has-no-position',[bx])};
  if(center==='reflection')return {proof:proof('receipt-does-not-reconsider',[bx])};
  if(lastText&&!others.some(m=>askAck.test(n(complete(m)??'')))){
   if(center==='continuity')return {proof:proof('receipt-adds-no-topic',[bx])};
   if(center==='listening')return {proof:proof('receipt-does-not-show-use',[bx]),absence:'B confirmă doar primirea; nu se vede ce a făcut cu informația.'};
  }
  if(center==='repair'&&lastText&&/^(?:am (?:trimis|primit)|i (?:sent|received)) [^?!;.]+$/u.test(n(lastText)))
   return {proof:proof('receipt-does-not-clarify',[bx])};
 }
 if(own&&safe(own[1])){
  if(center==='clarity')return {proof:proof('clear-choice',[bx])};
  if(center==='expression')return {proof:proof('states-own-choice',[bx])};
  if(center==='continuity'||center==='listening'){
   const offered=priorFacts(s=>s.match(/^(?:poti alege intre|alege intre|choose between|you may choose between) (.+?) (?:sau|si|or|and) (.+?)\??$/u)?.slice(1));
   if(offered&&offered.value.every(safe)&&new Set(offered.value.map(atom)).size===2){
    const p=[fact(offered.m,'context'),bx], rel=center==='continuity'?'continues-offered-choice':'uses-offered-choice';
    if(offered.value.filter(v=>atom(v)===atom(own[1])).length===1)return {proof:proof(rel,p)};
    if(offered.value.every(v=>disjoint(v,own[1])))return {disproves:rel,facts:p,
     reason:'Opțiunea afirmată în B nu este niciuna dintre cele oferite; ID-urile și fragmentele exacte nu susțin relația.'};
   }
  }
 }
 if(center==='expression'&&other&&safe(other[3])&&!['i','eu','b'].includes(other[1]??other[2]))return {proof:proof('reports-other-choice',[bx])};
 if(center==='listening'&&acted&&safe(acted[1])){
  const requirement=priorFacts(s=>s.match(/^(?:foloseste numai|use only) (.+)$/u)?.[1]);
  if(requirement&&safe(requirement.value)){
   const premises=[fact(requirement.m,'context'),bx];
   if(disjoint(requirement.value,acted[1]))return {proof:proof('violates-exclusive-option',premises)};
   if(atom(requirement.value)===atom(acted[1]))return {disproves:'violates-exclusive-option',facts:premises,reason:'B declară exact opțiunea cerută, nu o alternativă incompatibilă.'};
  }
 }
 if(center==='repair'){
  const asked=priorFacts(s=>s.match(/^(?:prin "([^"]+)" (?:intelegi|te referi la)|by "([^"]+)" do you mean) (.+?) (?:sau|ori|or) (.+)\?$/u)?.slice(1));
  if(asked&&asked.value.slice(2).every(safe)&&new Set(asked.value.slice(2).map(atom)).size===2){
   const [ro,en,first,second]=asked.value, term=ro??en, premises=[fact(asked.m,'context'),bx];
   const resolve=btxt.match(/^(?:ma refer la|i mean) (.+)$/u);
   if(resolve&&safe(resolve[1])&&[first,second].filter(v=>atom(v)===atom(resolve[1])).length===1)
    return {proof:proof('resolves-asked-meaning',premises)};
   const refuse=btxt.match(/^(?:refuz sa explic ce inseamna|i refuse to explain what) "?([^";.]+?)"?(?: means)?$/u);
   if(refuse&&safe(refuse[1])&&atom(term)===atom(refuse[1]))return {proof:proof('refuses-asked-meaning',premises)};
  }
 }
 if(center==='reflection'){
  const split=bt.split('; ');
  if(split.length===2){
   const belief=s=>n(s).match(/^(?:credeam ca|acum cred ca|i thought|now i think) (.+?) (?:inseamna|insemna|means|meant|indica|indicates) (.+)$/u);
   const x=belief(split[0]),y=belief(split[1]);
   if(x&&y&&/^(?:credeam ca|i thought) /u.test(n(split[0]))&&/^(?:acum cred ca|now i think) /u.test(n(split[1]))&&
    x.slice(1).every(safe)&&y.slice(1).every(safe)&&atom(x[1])===atom(y[1])&&contrastMeaning(x[2],y[2]))
    return {proof:proof('changes-own-meaning',[fact(b,'prior-reading',split[0]),fact(b,'revised-reading',split[1])])};
  }
  if(/^(?:nu mi-am schimbat interpretarea|my interpretation has not changed)$/u.test(btxt))
   return {proof:proof('keeps-own-meaning',[bx])};
 }
 return {};
}

// These templates use ONLY independently verified original fragments.
const display={
 'clear-receipt':['Confirmi primirea în mod clar: {0}.','You clearly say you received the message: {0}.'],
 'clear-choice':['Spui clar ce alegi: {0}.','You clearly state your choice: {0}.'],
 'continues-offered-choice':['Continui discuția alegând o opțiune în {1}, dintre cele din {0}.','You carry on the discussion by choosing in {1} one of the options in {0}.'],
 'receipt-adds-no-topic':['Confirmi primirea: {0}. Replica nu adaugă un pas nou discuției.','You acknowledge receipt: {0}. That reply does not develop the discussion.'],
 'uses-offered-choice':['În {1} alegi una dintre opțiunile oferite în {0}.','In {1}, you choose one of the options offered in {0}.'],
 'violates-exclusive-option':['În {0} ți se cere o singură opțiune. În {1} spui că ai folosit alta.','In {0}, the other person asks for one option only. In {1}, you say you used a different one.'],
 'receipt-does-not-show-use':['Spui că ai primit mesajul: {0}. Nu se vede încă ce ai făcut cu informația.','You say you received the message: {0}. The reply does not show how you used the information.'],
 'states-own-choice':['Îți exprimi alegerea proprie: {0}.','You state your own choice: {0}.'],
 'reports-other-choice':['Relatezi alegerea altei persoane în {0}, fără să o prezinți ca fiind a ta.','In {0}, you report someone else’s choice without taking it as your own.'],
 'receipt-has-no-position':['În {0} confirmi primirea, fără să declari o alegere proprie.','In {0}, you acknowledge receipt without stating a choice of your own.'],
 'resolves-asked-meaning':['În {1} precizezi care sens îl ai în vedere, după întrebarea din {0}.','In {1}, you specify which meaning you intend, answering the question in {0}.'],
 'refuses-asked-meaning':['După întrebarea din {0}, în {1} spui explicit că nu vei lămuri acel termen.','After the question in {0}, you explicitly decline to explain that term in {1}.'],
 'receipt-does-not-clarify':['În {0} confirmi primirea. Nu formulezi o lămurire sau o întrebare de clarificare.','In {0}, you acknowledge receipt without asking for or offering clarification.'],
 'changes-own-meaning':['Descrii cum ți-ai schimbat interpretarea: de la {0} la {1}.','You describe a change in your interpretation: from {0} to {1}.'],
 'keeps-own-meaning':['În {0} spui că nu ți-ai schimbat interpretarea.','In {0}, you say your interpretation has not changed.'],
 'receipt-does-not-reconsider':['În {0} confirmi primirea; nu descrii o schimbare a propriei perspective.','In {0}, you acknowledge receipt without describing a change in your own perspective.'],
};
const render=(p,lang)=>display[p.relation][lang==='en'?1:0].replace(/\{(\d)\}/gu,(_,i)=>{
 const snippet=p.facts[Number(i)].fragment;
 return lang==='en'?'“'+snippet+'”':'„'+snippet+'”';
}).replace(/([.!?][”])\.$/u,'$1');
const required=(center,row)=>VERDICTS.includes(row.verdict)&&row.abstainReason==='none'||
 center==='expression'&&row.verdict==='abstain'&&row.abstainReason===A0;
const statusCell=(center,status,reason,observation=null,proof=null,userText=null)=>({center,status,reason,observation,proof,userText});
const matches=(a,b)=>a.role===b.role&&a.messageId===b.messageId&&a.author===b.author&&a.fragment===b.fragment;
const exactProof=(given,wanted)=>given.length===wanted.length&&given.every((f,i)=>matches(f,wanted[i]));

export function verifyFactResponse(plan,target,raw){
 if(plan.source.mode!=='fictional-replay'||!plan.targets.includes(target))throw Error('structured-qa-target-required');
 let root;try{root=JSON.parse(raw);}catch{/* technical */}
 const envelope=fields(root,['version','observations'])&&root.version===VERSION&&obj(root.observations)&&
  Object.keys(root.observations).every(c=>SEMANTIC.includes(c));
 const eligible=new Map(target.prefix.map(m=>[m.id,m])), b=target.B.length===1?eligible.get(target.B[0]):null;
 return SEMANTIC.map(center=>{
  const r=envelope?root.observations[center]:null;
  if(!fields(r,['verdict','abstainReason','relation','facts'])||!required(center,r)||center==='expression'&&r.verdict==='counter'||
   ![...RELATIONS[center],'unestablished'].includes(r.relation)||!Array.isArray(r.facts)||r.facts.length>4)
   return statusCell(center,'technical-invalid',envelope?'invalid-center-shape-or-missing':'invalid-qa-envelope');
  const ids=[],seen=new Set(), bad=(why)=>statusCell(center,'technical-invalid',why);
  for(const f of r.facts){
   if(!fields(f,['role','messageId','author','fragment'])||!roles.includes(f.role)||!nonempty(f.messageId)||!nonempty(f.author)||
    !nonempty(f.fragment)||f.fragment.length>320||seen.has(f.role))return bad('invalid-or-duplicate-fact');
   const msg=eligible.get(f.messageId);
   if(!msg)return bad('id-outside-eligible-prefix');
   if(msg.author!==f.author)return bad('source-author-mismatch');
   if(f.role==='context'?(target.B.includes(msg.id)||msg.author===target.author):!target.B.includes(msg.id))return bad('source-role-mismatch');
   if(!msg.parts.some(p=>p.text.includes(f.fragment)))return bad('fragment-not-literal-in-source');
   seen.add(f.role);if(!ids.includes(msg.id))ids.push(msg.id);
  }
  const bound=bindSources(plan,target,ids);
  if(bound.error)return bad(bound.error);
  const o={center,owner:target.author,contributionId:target.id,verdict:r.verdict,abstainReason:r.abstainReason===A0?A0:null,
   relation:r.relation,facts:r.facts,sources:bound.sources};
  const found=b?localProof(center,target,b):{}, p=found.proof;
  const declared=o.abstainReason===A0?A0:o.verdict;
  if(found.disproves===r.relation)return statusCell(center,'contradicted',found.reason,o,{relation:null,facts:found.facts});
  if(!p)return statusCell(center,!r.facts.length?'missing-evidence':'not-evaluable-by-rules',
   !r.facts.length?'Nu a fost indicat niciun fragment. Nu știm dacă prefixul conține dovada.':'Fragmentele există, dar nicio regulă nu stabilește relația.',o);
  if(found.absence&&r.relation!==p.relation)return statusCell(center,'missing-evidence',found.absence,o,p);
  if(r.verdict==='inconclusive'||r.relation==='unestablished')return statusCell(center,'missing-evidence',
   'Regula a găsit un pasaj decisiv, dar observația nu declară relația verificabilă.',o,p);
  if(declared!==map[center][p.relation]||r.relation!==p.relation)
   return statusCell(center,'contradicted','Relația declarată nu este cea demonstrată în mesajele originale.',o,p);
  if(p.relation==='changes-own-meaning'&&r.facts.length===2&&r.facts.some(x=>x.role==='prior-reading'&&x.fragment===p.facts[1].fragment)&&
   r.facts.some(x=>x.role==='revised-reading'&&x.fragment===p.facts[0].fragment))
   return statusCell(center,'contradicted','Clauzele sunt literale, dar interpretarea veche și cea nouă au fost inversate.',o,p);
  if(!exactProof(r.facts,p.facts))return statusCell(center,'missing-evidence',
   'Relația există, dar faptele declarate omit o ancoră sau nu reproduc fragmentul complet care o demonstrează.',o,p);
  return statusCell(center,'confirmed',null,o,p,render(p,plan.source.language));
 });
}

export function factFinding(result){
 const r=result,p=r.proof;
 if(!p||!['confirmed','contradicted','missing-evidence'].includes(r.status))return null;
 // Incompleteness needs a separately verified identical verdict and relation.
 // Receipt without use cannot trigger feedback as if it proved noncompliance.
 const declared=r.observation.abstainReason===A0?A0:r.observation.verdict;
 const expected=p.relation?map[r.center][p.relation]:null;
 const kind=r.status==='confirmed'?'supported':r.status==='contradicted'?'meaning-error':
  expected===declared&&p.relation===r.observation.relation?'incomplete':null;
 if(!kind)return null;
 return {kind,rule:RULE_KEYS[r.center],reason:r.reason??'Faptele și relația sunt confirmate din prefix.',
  passageIds:[...new Set(p.facts.map(f=>f.messageId))],omissions:kind==='incomplete'?['necessary-explanation']:[],
  verifiedVerdict:expected===A0?'abstain':expected,verifiedA0:expected===A0,independentlyConfirmed:kind!=='meaning-error',errorDemonstrated:kind==='meaning-error'};
}
