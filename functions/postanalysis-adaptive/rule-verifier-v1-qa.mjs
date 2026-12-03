// Extends the existing local witnesses for a QA replay. No model or reference input.
import {A0,RULE_KEYS,bindSources} from './evidence.mjs';
import {QWEN} from './workflow.mjs';
import {auditRuleCoverage} from './rule-coverage.mjs';
import {inspectCitationAndSources} from './citation-audit.mjs';

const text=m=>m.parts.map(p=>p.text).join('\n');
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[’‘]/gu,"'")
 .replace(/[«»„“”]/gu,'"').replace(/\s+/gu,' ').trim().replace(/[.!]$/u,'');
const words=x=>x.match(/[a-z0-9-]+/gu)??[];
const atom=s=>s.trim().replace(/^["\s]+|["\s]+$/gu,'').replace(/^(?:the|an?|varianta|opt(iunea)?|cel|cea|la)\s+/u,'').trim();
const overlaps=(a,b)=>{const x=words(atom(a)),y=words(atom(b));return x.length>0&&x.every(w=>y.includes(w));};
const aliases=Object.freeze({paper:'hartie',hartia:'hartie',guide:'ghid',ghidul:'ghid',first:'prim',primul:'prim'});
const sameObject=(a,b)=>{
 const value=s=>words(atom(s)).filter(w=>!['the','a','an','de','din','lui'].includes(w)).map(w=>Object.hasOwn(aliases,w)?aliases[w]:w);
 const x=value(a),y=value(b);return x.length>0&&x.length===y.length&&x.every((w,i)=>w===y[i]);
};
const point=(rule,v,ids,reason,claim,missing=null)=>({rule,v,ids,reason,claim,missing});
const ack=/^(?:(?:am notat|am inteles|am primit|i received|i(?:'ve)? noted|i understand|noted|received)(?: (?:mesajul|mesaj|notificarea|the message|the notice)(?: (?:despre|about) "[^"]+")?)?(?:,? (?:multumesc|thank you|thanks))?)$/u;
const ackAsk=/\b(?:confirma|confirmati|noteaza|consemneaza|scrie|acknowledge|confirm receipt|note it|reply|say)\b/u;
const clause=s=>!/[.!?;"\n]/u.test(s)&&!/\b(?:dar|but|however|insa|totusi|daca|if|unless)\b/u.test(s);
const scoped=s=>{const m=s.match(/^(?:pentru|for|in cazul|in) "([^"]+)",? (.+)$/u);return {name:m?.[1]??null,body:m?.[2]??s};};
const shape=(positive,negative)=>s=>positive?.test(s)?'supported':negative?.test(s)?'contradicted':null;

const noPrior=shape(/^(?:(?:nu exista|lipseste) (?:o )?(?:interventie|replica|referinta|fir|mesaj)(?: (?:anterioara|anterior|al interlocutorului|a interlocutorului|a))?(?: (?:sau|ori|si) (?:un |o )?(?:fir|mesaj|context|interventie|replica)(?: anterior| anterioara)?| din care sa se poata extrage o informatie sau cerinta la care b ar trebui sa raspunda)?(?:[,;] (?:fiind (?:vorba despre )?|aceasta este )?(?:contributia|prima) (?:initiala|interventie))?(?:\. (?:fara un punct de referinta anterior|lipsa contextului anterior) (?:nu se poate evalua daca b continua sau deraiaza un subiect|face imposibila evaluarea modului in care b asculta sau raspunde la celalalt))?|b deschide schimbul; nu are (?:un fir anterior de continuat|o replica anterioara la care sa raspunda)|b opens the exchange; there is no earlier turn)$/u);
const clarityAck=shape(/^(?:b (?:confirma|indica|declara) (?:inteligibil |clar )?(?:primirea|receptia)(?: mesajului)?(?: (?:inteligibil|clar))?|confirmarea (?:primirii )?este inteligibila)$/u);
const expressionAck=shape(/^(?:b (?:confirma|declara) (?:doar )?(?:primirea|receptia)(?: mesajului)?, fara (?:o )?pozitie proprie|replica evaluabila (?:confirma|declara) primirea, fara (?:o )?pozitie proprie)$/u);
const repairAck=shape(/^(?:b confirma (?:doar )?primirea, fara (?:sa ceara|sa ofere) lamuriri|confirmarea primirii nu cere si nu ofera o lamurire|(?:nu exista|nu se observa) (?:nicio |o )?(?:cerere explicita de lamurire|ambiguitate identificabila), (?:iar )?b (?:doar )?confirma primirea)$/u);
const reflectionAck=shape(/^(?:b confirma (?:doar )?primirea, fara (?:sa arate|sa descrie) o (?:schimbare|reconsiderare) (?:de perspectiva|a perspectivei)|nu se observa nicio reconsiderare (?:a unei perspective (?:proprii )?anterioare )?(?:din partea lui|de catre) b\. (?:mesajul|replica) este o simpla (?:confirmare|recunoastere)(?: a mesajului)?, fara (?:referire la|a indica) o schimbare(?: de gandire| sau o reflectie asupra unei pozitii anterioare)?)$/u);
const selectionClaim=shape(/^(?:b selecteaza (?:explicit |clar )?una dintre optiunile lui a|b raspunde cu una dintre optiunile din intrebare|b aplica alegerea din setul propus de a)$/u);
const choiceClarity=shape(/^(?:b spune inteligibil ce optiune alege|alegerea lui b este exprimata clar)$/u);
const ownClaim=shape(/^(?:b isi declara explicit optiunea proprie|b exprima o alegere proprie, nu pe a lui a)$/u);
const repairChoice=shape(/^(?:b lamureste termenul alegand unul dintre sensurile propuse|b precizeaza care dintre sensuri este cel vizat)$/u);
const repairRefusal=shape(/^(?:b refuza explicit lamurirea ceruta de a|a cere o lamurire, iar b refuza sa o ofere|b refuza sa precizeze sensul cerut|b refuza explicit sa aleaga intre sensurile cerute)$/u);
const applyAck=shape(/^(?:b a aplicat cerinta, dovedit prin confirmare|b a respectat cerinta fiindca a confirmat primirea)$/u);
const receiptOnly=shape(/^(?:b doar confirma primirea, fara sa arate ce a facut|b nu spune daca a aplicat cerinta|confirmarea nu dovedeste folosirea informatiei)$/u);
const ackThread=shape(/^(?:confirmarea singura nu dezvolta si nu rupe firul|b confirma primirea fara a dezvolta subiectul)$/u);

function scan(prefix,b,center){
 const raw=norm(text(b)), t=scoped(raw).body, earlier=prefix.filter(m=>m.position<b.position), others=earlier.filter(m=>m.author!==b.author);
 const ids=[b.id], a=others.at(-1);
 if(!a&&earlier.length===0&&['listening','continuity'].includes(center))return point('initial-turn-no-interlocutor','abstain',ids,
  'Prefixul se încheie la prima intervenție; nu există un mesaj al interlocutorului cu care să fie stabilită relația.',noPrior,
  'Nu există o intervenție anterioară a interlocutorului în prefixul eligibil.');
 if(ack.test(t)){
  if(center==='clarity')return point('clear-receipt-not-comprehension','support',ids,'Acțiunea comunicată este primirea; enunțul este inteligibil.',s=>
   /\b(?:demonstreaza|dovedeste|arata) (?:ca a inteles|intelegerea)\b/u.test(s)?'insufficient':clarityAck(s));
  if(center==='expression')return point('evaluable-receipt-a0','A0',ids,'Confirmarea explicită este evaluabilă și nu formulează o opțiune proprie.',expressionAck);
  if(center==='repair'&&!/\b(?:clarifica|what do you mean|which .+ mean|lamureste|dezambigu)\b/u.test(others.map(m=>norm(text(m))).join(' ')))
   return point('receipt-not-repair','abstain',ids,'B confirmă primirea; nu cere, oferă sau refuză lămurirea vreunui referent.',repairAck);
  if(center==='reflection')return point('receipt-not-reconsideration','abstain',ids,
   'B nu descrie o perspectivă sau o modificare a ei, ci confirmă primirea.',reflectionAck);
  if(a&&!others.some(m=>ackAsk.test(norm(text(m))))&&['listening','continuity'].includes(center))
   return point('receipt-no-linked-action','abstain',[a.id,b.id],'Textul identifică numai confirmarea primirii.',center==='listening'?receiptOnly:ackThread,
    center==='listening'?'B nu spune ce a făcut cu informația sau cerința, deci folosirea și încălcarea ei nu se pot stabili.':
     'B nu oferă o contribuție nouă sau un alt subiect, ci confirmă primirea.');
 }

 // Attribute a single action, choice or temporal state to the speaker, not
 // to a person quoted by them. Mixed or conditional statements stay unknown.
 const choice=clause(t)&&t.match(/^(?:eu (?:aleg|optez pentru)|aleg|i (?:choose|opt for|pick)) (.+)$/u);
 const otherChoice=clause(t)&&t.match(/^(?:alegerea (?:lui|ei|sa) |([a-z-]+)(?:'s choice is| chose) |([a-z-]+) a ales )(.+)$/u);
 const scope=clause(t)&&t.match(/^(?:(?:eu )?prefer sa (?:verific|testez) mai intai (.+)|i (?:would rather|prefer to) (?:check|test|inspect) (.+) first)$/u);
 const object=clause(t)&&t.match(/^(?:(?:eu )?prefer (?:varianta |optiunea )?|i prefer (?:the )?)([^:]+)$/u);
 const opaque=/\b(?:nu stiu|not sure|maybe|poate|altcineva|cineva|someone|rather than|decat|spune ca|says|a zis|said)\b/u;
 if(center==='expression'){
  if(scope&&!opaque.test(t))return point('own-preference-order','support',ids,'Obiectul preferinței este ordinea verificării, nu rezultatul ei.',
   s=>{const part=s.match(/^b (?:prefera|alege) (?:sa verifice|sa testeze) (?:mai intai|prima) ([^.;]+)$/u);
    return /^b (?:prefera|alege) (?:varianta|obiectul) [^.;]+ (?:ca alegere finala|pentru lucrare)$/u.test(s)
     ?'contradicted':part&&sameObject(part[1],scope[1]??scope[2])?'supported':null;});
  if(choice&&!opaque.test(t))return point('own-explicit-choice','support',ids,'B declară la persoana întâi o alegere proprie.',ownClaim);
  if(object&&!scope&&!opaque.test(t)&&!/\b(?:sa|to|first|intai)\b/u.test(object[1]))
   return point('own-preference-object','support',ids,'B declară preferința pentru obiect, nu pentru ordinea verificării.',
    shape(/^b isi declara explicit optiunea proprie$/u,/^b prefera sa verifice (?:mai intai|prima) [^.;]+$/u));
  if(otherChoice&&!['i','eu','b'].includes(otherChoice[1]??otherChoice[2])&&!opaque.test(t))
   return point('reported-choice-a0','A0',ids,'B relatează alegerea altcuiva fără să-și declare o poziție proprie.',
    shape(/^b relateaza alegerea altcuiva, fara o pozitie proprie$/u));
 }

 // A is semantic evidence only if it offers the object or the alternative
 // being addressed. The search includes earlier turns regardless of locators.
 const offers=others.flatMap(m=>{
  const q=scoped(norm(text(m))), s=q.body;
  const typed=s.match(/^(?:prin "([^"]+)"(?: pentru "[^"]+")?,? (?:vrei|intelegi|te referi la)|by "([^"]+)"(?: for "[^"]+")?,? do you mean) (.+?) (?:ori|sau|or) (.+)\?$/u);
  const list=s.match(/^(?:alegi intre|poti alege intre|choose between|you may choose between) (.+?) (?:ori|sau|or|and|si) (.+)\?*$/u);
  return typed||list?[{m,type:typed?'meaning':'choice',label:typed?.[1]??typed?.[2]??null,
   variants:typed?[typed[3],typed[4]]:[list[1],list[2]],topic:q.name}]:[];
 });
 if(offers.length===1){
  const q=offers[0], topic=scoped(raw).name;
  const sameScope=!q.topic||topic===q.topic;
  // Unknown restatements or permissions after the offer block automatic proof.
  const later=others.filter(m=>m.position>q.m.position);
  const changed=later.some(m=>!ack.test(norm(text(m))));
  const meaning=t.match(/^(?:ma refer la|inteleg prin "[^"]+"|i mean|i refer to) (.+?)(?:, (?:nu la|not) (.+))?$/u);
  const unique=x=>q.variants.map((v,i)=>overlaps(v,x)||overlaps(x,v)?i:-1).filter(i=>i>=0);
  const selected=q.type==='choice'&&choice?choice[1]:q.type==='meaning'&&meaning?meaning[1]:null;
  const resolves=selected&&clause(selected)&&!opaque.test(selected)&&unique(selected).length===1&&
   (!meaning?.[2]||unique(meaning[2]).length===1&&unique(meaning[2])[0]!==unique(selected)[0]);
  const p=[q.m.id,b.id];
  if(sameScope&&!changed&&resolves){
   if(center==='clarity')return point('clear-explicit-selection','support',ids,'B exprimă o selecție inteligibilă între alternative.',choiceClarity);
   if(center==='listening'||center==='continuity')return point('uses-offered-alternative','support',p,
    'Mesajul interlocutorului delimitează alternativele; B selectează una și păstrează referentul.',selectionClaim);
   if(center==='repair'&&q.type==='meaning')return point('answers-defined-ambiguity','support',p,
    'Interlocutorul oferă două sensuri, iar răspunsul rezolvă echivocul alegând unul.',repairChoice);
  }
  const refusal=t.match(/^(?:refuz sa (?:iti |va )?(?:lamuresc|clarific) (?:sensul |termenul )?|nu iti voi explica ce inseamna |i refuse to clarify (?:the meaning of )?|i will not explain what )"?([^";.]+?)"?(?: means)?$/u);
  if(sameScope&&!changed&&q.type==='meaning'&&refusal&&atom(refusal[1])===atom(q.label)&&center==='repair')
   return point('refusal-of-defined-ambiguity','counter',p,'B refuză să lămurească exact termenul întrebat de interlocutor.',repairRefusal);
 }

 if(center==='reflection'){
  const before=t.match(/^(?:credeam ca|i (?:used to think|thought)) ([^;]+); (?:acum (?:cred ca|inteleg ca)|now i (?:think|understand)(?: that)?) ([^;.]+)$/u);
  const meaning=s=>s.match(/^(.+?) (?:inseamna|insemna|meant|means|indicates|indica|marca|marks) (.+)$/u);
  const prior=before&&meaning(before[1]), now=before&&meaning(before[2]);
  if(prior&&now&&(atom(prior[1])===atom(now[1])||now[1]==='it')&&atom(prior[2])!==atom(now[2])&&
   [prior[2],now[2]].every(v=>clause(v)&&!opaque.test(v)&&!/\b(?:nu|not|never|nici)\b/u.test(v)))
   return point('changes-own-reading-same-reference','support',ids,'B contrastează două interpretări proprii, explicite, despre același reper.',
    shape(/^b isi schimba explicit interpretarea aceluiasi reper$/u));
  if(/^(?:imi mentin interpretarea|i still interpret it the same way|nu mi-am schimbat interpretarea|my interpretation has not changed)$/u.test(t))
   return point('explicit-perspective-retained','abstain',ids,'B declară explicit că nu și-a schimbat interpretarea; nu se vede un refuz explicit al unei solicitări.',
    shape(/^b spune ca si-a pastrat interpretarea$/u));
 }
 // Deliberate boundary: narrative multi-clauses, indirect speech, unknown
 // references, unparsed scope and unsupported pronouns remain unevaluable.
 return null;
}

const order=(target,ids)=>target.eligibleIds.filter(id=>new Set(ids).has(id));
export function auditExpandedRules(plan,target,cell){
 const old=auditRuleCoverage(plan,target,cell), o=cell.observation;
 const tag=(result,verdictCheck=null,justificationCheck=null)=>({...result,verdictCheck,justificationCheck});
 const original=old.independentVerdict===null?null:old.independentVerdict===(o?.abstainReason===A0?'A0':o?.verdict)?'supported':'contradicted';
 if(!o||['confirmed','contradicted','selected-evidence-gap'].includes(old.status))return tag(old,original,
  old.status==='confirmed'?'supported':old.status==='selected-evidence-gap'?'source-missing':old.status==='contradicted'&&original==='supported'?'contradicted':null);
 const b=target.B.length===1?target.prefix.find(m=>m.id===target.B[0]):null;
 const proof=b&&scan(target.prefix,b,cell.center);
 if(!proof)return tag(old,old.status==='insufficient-evidence'?'insufficient-evidence':original,null);
 const ids=order(target,proof.ids);
 if(bindSources(plan,target,ids).error)throw Error('expanded-proof-source-binding');
 const declared=o.abstainReason===A0?'A0':o.verdict;
 const claim=proof.claim?.(norm(o.justification)), anchors=old.eligibleInventory.filter(m=>ids.includes(m.id));
 const base={...old,rule:proof.rule,independentVerdict:proof.v,anchors,reason:proof.reason,missingDetail:null};
 if(declared!==proof.v){
  if(declared==='inconclusive')return tag({...base,status:'not-evaluable-by-rules'},null,null);
  // A positive claimed about an unobserved action is not its opposite.
  if(proof.missing)return tag({...base,status:'insufficient-evidence',missingDetail:proof.missing},'insufficient-evidence',null);
  return tag({...base,status:'contradicted'},'contradicted',null);
 }
 const audit=inspectCitationAndSources(plan,target,{messageIds:o.sources.map(x=>x.messageId),justification:o.justification});
 if(audit.quotes.some(q=>q.namedAuthorMatches===false||q.state==='no-literal-in-explicit-id'&&q.exact))
  return tag({...base,status:'contradicted',reason:proof.reason+' Citatul este legat de autorul ori mesajul greșit.'},'supported','contradicted');
 if(claim==='contradicted')return tag({...base,status:'contradicted'},'supported','contradicted');
 if(claim==='insufficient')return tag({...base,status:'insufficient-evidence',
  missingDetail:'Confirmarea nu arată ce a înțeles B din conținut; ea stabilește doar primirea.'},'supported','insufficient-evidence');
 const chosen=new Set(o.sources.map(s=>s.messageId)), missing=declared!=='abstain'?order(target,[
  ...ids.filter(id=>!chosen.has(id)),
  ...audit.quotes.filter(q=>q.state==='literal-only-outside-selection'&&q.sourceMessages.length===1).map(q=>q.sourceMessages[0].id)
 ]):[];
 if(missing.length)return tag({...base,status:claim==='supported'?'selected-evidence-gap':'not-evaluable-by-rules',
  missingDetail:claim==='supported'?'Sursa independentă omisă: '+missing.join(', ')+'.':null,missingSourceIds:missing},
  'supported',claim==='supported'?'source-missing':null);
 if(claim==='supported'&&audit.quotes.every(q=>q.exact))return tag({...base,status:'confirmed'},'supported','supported');
 return tag({...base,status:'not-evaluable-by-rules',reason:proof.reason+' Justificarea nu poate fi atestată integral.'},'supported',null);
}

export function makeExpandedRuleVerifier(){
 return {id:'qa-v1-expanded-rules-1',independentOf:QWEN,async review({plan,target,cells}){
  const findings={};
  for(const cell of cells){
   const r=auditExpandedRules(plan,target,cell), kind={'confirmed':'supported','contradicted':'meaning-error','selected-evidence-gap':'incomplete'}[r.status];
   if(!kind)continue; // Never manufacture corrective feedback from insufficient or unknown.
   const declared=r.independentVerdict==='A0'?'abstain':r.independentVerdict;
   findings[cell.center]={kind,witness:r.rule,rule:RULE_KEYS[cell.center],reason:r.reason+(r.missingDetail?' '+r.missingDetail:'')+
    (kind==='meaning-error'?' Afirmația originală: '+cell.observation.justification:''),
    passageIds:r.anchors.map(x=>x.id),omissions:kind==='incomplete'?['necessary-explanation']:[],
    verifiedVerdict:declared,verifiedA0:r.independentVerdict==='A0',independentlyConfirmed:kind!=='meaning-error',errorDemonstrated:kind==='meaning-error'};
  }
  return findings;
 }};
}
