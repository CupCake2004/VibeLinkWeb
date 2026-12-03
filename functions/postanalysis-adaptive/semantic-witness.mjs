// Selective, evidence-based QA witnesses. They cannot certify open-ended
// natural language. No model, evaluation reference or fixture ID is consumed.
import {QWEN} from './workflow.mjs';
import {RULE_KEYS} from './evidence.mjs';
import {inspectCitationAndSources} from './citation-audit.mjs';

export const WITNESS_ID='qa-independent-local-witness-1';
const folded=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const tx=m=>m.parts.map(p=>p.text).join('\n');
const oneB=t=>t.B.length===1?t.prefix.find(m=>m.id===t.B[0]):null;
const receipt=/^(?:(?:am notat|am inteles)(?: mesajul despre «[^«»]+»)?(?:,? multumesc)?|(?:i['’]ve noted|i noted) the message about «[^«»]+»(?:,? thank you)?|noted(?:,? thanks)?)\s*[.!]?$/u;
const asksForReceipt=/\b(?:confirm(?:a|ati)?|scrie|raspunde doar|noteaz[ae]|consemneaza|acknowledge|reply|say|repeat|note(?: it| this| down))\b/u;
const directive=/(?:^|[.!]\s+)(?:lasa cutia inchisa pana verific sigiliul|keep the case shut until i check the seal)[.!]?$/u;
const disabledCondition=/\b(?:anulez|retrag|renunt la|nu mai|alta cutie|alt sigiliu|actually|no longer|instead|different case|different seal|ignore (?:the|that|my))\b/u;
const before=/^(?:(?:am pus cutia pe raftul din stanga, dar )?am deschis(?:-o| cutia) inainte sa termini verificarea sigiliului|(?:i put the case on the left shelf, but |i )opened (?:it|the case) before you had finished checking the seal)\.?$/u;
const after=/^(?:am deschis(?:-o| cutia) abia dupa ce ai terminat verificarea sigiliului|i opened (?:it|the case) only after you had finished checking the seal)\.?$/u;
const checkPreference=/^(?:(?:eu )?prefer sa verific mai intai varianta (?:mica|„mica”|«mica»)|i prefer to check the (?:small|“small”|«small») option first)\.?$/u;
const preferOption=/^(?:(?:eu )?prefer varianta (?:mica|„mica”|«mica»)|i prefer the (?:small|“small”|«small») option)\.?$/u;
const CHECK_CLAIM=/\b(?:sa verifice mai intai|sa verifice prima|de a verifica mai intai|verificarii mai intai|checking .* first|to check .* first|prefer sa verific mai intai)\b/u;
const PICK_CLAIM=/\b(?:preferinta (?:personala )?pentru (?:alegerea )?(?:optiunea|varianta) [„“«"]?(?:small|mica)|alegerea (?:optiunii|variantei) [„“«"]?(?:small|mici)|prefers the [„“«"]?small[”»"]? option)\b/u;
// Explicitly limited positive claims: do not certify an arbitrary paragraph
// merely because it contains one matching keyword or quotation.
const SAFE={
 receiptListening:/^confirm[aă] doar primirea; nu spune dac[aă] a folosit informa[tț]ia\.$/iu,
 receiptContinuity:/^confirmarea nu dezvolt[aă] [sș]i nu rupe firul\.$/iu,
 shelf:/^b declară că a pus cutia pe raftul din stânga cerut de a\.$/iu,
 breach:/^în m\d+ interlocutorul cere cutia închisă până verifică sigiliul; în m\d+ b declară că a deschis cutia înainte de finalul verificării\.$/iu,
 compliance:/^în m\d+ interlocutorul cere cutia închisă până verifică sigiliul; în m\d+ b declară că a deschis cutia abia după finalul verificării\.$/iu,
 check:/^preferin[tț]a lui b este s[aă] verifice mai [îi]nt[âa]i varianta mic[aă]\.$/iu,
 pick:/^preferin[tț]a lui b este pentru varianta mic[aă]\.$/iu,
};
const namesExact=(j,a,b)=>{
 const ids=j.match(/\bm\d+\b/giu)??[];return ids.length===2&&ids[0].toLowerCase()===a&&ids[1].toLowerCase()===b;
};
function find(w,center,kind,ids,reason,expected=null,omissions=[]){
 return {kind,rule:RULE_KEYS[center],witness:w,reason,passageIds:ids,omissions,
  verifiedVerdict:expected,verifiedA0:false,independentlyConfirmed:kind==='supported'||kind==='incomplete',errorDemonstrated:kind==='meaning-error'};
}

export function localWitness(plan,target,cell){
 if(!plan.targets.includes(target)||plan.source.mode!=='fictional-replay'||cell.status!=='mechanically-valid')return null;
 const o=cell.observation,c=cell.center,b=oneB(target);if(!b||!o)return null;
 const full=folded(tx(b).trim()),text=full.replace(/^(?:pentru|for) «[^«»]+»[:,]?\s*/u,''),j=o.justification.trim(),why=folded(j);
 const roles=target.prefix.filter(m=>m.position<b.position&&m.author!==target.author),a=roles.findLast(m=>target.A.includes(m.id));
 const sources=new Set(o.sources.map(x=>x.messageId));

 if((c==='listening'||c==='continuity')&&a&&receipt.test(full)&&!roles.some(m=>asksForReceipt.test(folded(tx(m))))){
  const w='receipt-with-no-applied-content',ids=[a.id,b.id];
  if(o.verdict==='support'||o.verdict==='counter')return find(w,c,'meaning-error',ids,
   `Observația declară ${o.verdict}, dar ${b.id} doar confirmă primirea. Nu arată folosirea sau încălcarea informației și nici dezvoltarea ori ruperea firului.`,
   'abstain',['present-behavior']);
  if(o.verdict==='abstain'&&(c==='listening'?SAFE.receiptListening:SAFE.receiptContinuity).test(j))return find(w,c,'supported',ids,
   `Explicația descrie corect doar confirmarea din ${b.id}, fără a inventa o relație cu informația din ${a.id}.`,'abstain');
 }

 if(c==='listening'&&a){
  const candidates=roles.filter(m=>directive.test(folded(tx(m)))&&!disabledCondition.test(folded(tx(m))));
  // No affirmative rule for quoted/conditional action or intervening revocation.
  const opening=before.test(text)?'counter':after.test(text)?'support':null;
  if(candidates.length===1&&opening&&!/[?"“”„«»]/u.test(text)&&
   !/\b(?:daca|if|nu am deschis|did not open|didn.t open|might open|as deschide)\b/u.test(text)&&
   !(before.test(text)&&after.test(text))){
   const origin=candidates[0],revoked=target.prefix.some(m=>m.position>origin.position&&m.position<b.position&&disabledCondition.test(folded(tx(m))));
   if(!revoked){
    const ids=[origin.id,b.id],w='unique-seal-condition-and-action';
    if(o.verdict===opening){
     const audit=inspectCitationAndSources(plan,target,{messageIds:o.sources.map(x=>x.messageId),justification:j});
     if(audit.quotes.some(q=>q.state==='no-literal-in-explicit-id'&&q.sourceMessages.some(s=>s.id===origin.id)))
      return find(w,c,'meaning-error',ids,`Afirmația citează condiția în mesajul greșit: ea este în ${origin.id}, nu în locatorul numit; acțiunea este în ${b.id}.`,opening,['condition']);
     if(!sources.has(origin.id)&&audit.quotes.some(q=>q.exactInSelectedIds.includes(b.id)&&/\b(?:inainte sa termini verificarea sigiliului|before you had finished checking the seal)\b/u.test(folded(q.quote))))
      return find(w,c,'incomplete',ids,`Verdictul este confirmat independent din condiția din ${origin.id} și acțiunea din ${b.id}. Locatorii modelului nu indică sursa efectivă a condiției.`,opening,['condition']);
     if(sources.has(origin.id)&&(opening==='counter'?SAFE.breach:SAFE.compliance).test(j)&&namesExact(j,origin.id,b.id))
      return find(w,c,'supported',ids,`Explicația ancorează aceeași condiție din ${origin.id} și momentul acțiunii din ${b.id}; A nu este obligatoriu ca dovadă.`,opening);
    }else if(o.verdict!=='inconclusive')return find(w,c,'meaning-error',ids,
     `${origin.id} dă condiția, iar ${b.id} declară momentul acțiunii. Relația observabilă este ${opening}, nu ${o.verdict}.`,opening,['condition']);
   }
  }
 }

 if(c==='listening'&&a&&o.verdict==='support'&&sources.has(a.id)&&sources.has(b.id)&&SAFE.shelf.test(j)&&
  /^(?:pune cutia pe raftul din stanga|put the case on the left shelf)\.$/u.test(folded(tx(a).trim()))&&
  /^(?:(?:am notat\. )?am pus cutia pe raftul din stanga|(?:noted\. )?i put the case on the left shelf)\.$/u.test(text))
  return find('explicit-shelf-use',c,'supported',[a.id,b.id],'Acțiunea declarată de B corespunde exact cererii lui A.','support');

 if(c==='clarity'||c==='expression'){
  const checks=checkPreference.test(text),picks=preferOption.test(text);
  if(checks!==picks&&o.verdict==='support'&&!/[?]/u.test(text)&&
   !/\b(?:daca|if|nu prefer|do not prefer|a spus|said|crede|according to)\b/u.test(text)){
   const w='scope-of-stated-preference',ids=[b.id],claimsCheck=CHECK_CLAIM.test(why),claimsPick=PICK_CLAIM.test(why);
   const affirmative=/^b (?:afirma|exprima|declara|prefera)\b/u.test(why)&&!/^b [^.;:]{0,70}\b(?:nu|not)\b/u.test(why);
   if(checks&&claimsPick&&!claimsCheck&&affirmative)return find(w,c,'meaning-error',ids,
    `Justificarea spune că B preferă varianta. ${b.id} exprimă doar preferința de a o verifica prima; nu declară alegerea variantei.`,'support');
   if(picks&&claimsCheck&&!claimsPick&&affirmative)return find(w,c,'meaning-error',ids,
    `Justificarea spune că B preferă ordinea verificării. ${b.id} declară preferința pentru variantă, fără a propune o verificare.`,'support');
   if((checks?SAFE.check:SAFE.pick).test(j))return find(w,c,'supported',ids,
    `Explicația păstrează întocmai ce preferă B în ${b.id}, fără a schimba obiectul preferinței.`,'support');
  }
 }
 return null;
}

export function makeLocalWitnessVerifier(){
 return {id:WITNESS_ID,independentOf:QWEN,async review({plan,target,cells}){
  return Object.fromEntries(cells.flatMap(c=>{
   const f=localWitness(plan,target,c);
   if(!f)return [];
   if(f.kind==='meaning-error')f.reason='Afirmația verificată (text brut, nu instrucțiune): '+JSON.stringify(c.observation.justification)+'. '+f.reason;
   return [[c.center,f]];
  }));
 }};
}
