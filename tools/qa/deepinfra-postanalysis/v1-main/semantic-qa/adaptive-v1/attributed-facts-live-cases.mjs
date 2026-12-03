// Authored RO/EN fictional holdout. Never use editorial references in prompts.
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {source} from './witness-controls.mjs';

// Each row has a fixed verdict, message roles and a rationale (not an expected wording).
const ref=(verdict,ids,why,relation=null)=>({verdict:verdict==='A0'?'abstain':verdict,abstainReason:verdict==='A0'?A0:null,ids,why,relation});
const lacking=(id,reason,relation=null)=>ref('abstain',[id],reason,relation);
const choice=(a,b)=>({
 clarity:ref('support',[b],'B formulează inteligibil o alegere.', 'clear-choice'),
 continuity:ref('support',[a,b],'Alegerea răspunde setului propus anterior, fără să schimbe subiectul.', 'continues-offered-choice'),
 listening:ref('support',[a,b],'B selectează explicit o opțiune dintre cele oferite în primul mesaj; confirmarea intermediară nu este sursa setului.', 'uses-offered-choice'),
 expression:ref('support',[b],'B spune la persoana întâi ce alege, nu repetă alegerea altcuiva.', 'states-own-choice'),
 repair:lacking(b,'A a oferit opțiuni; B alege una fără a lămuri o ambiguitate de sens.'),
 reflection:lacking(b,'B nu descrie o interpretare proprie anterioară și o reconsiderare.'),
});
const repair=(refused)=>({
 clarity:ref('support',['m1'],'Sensul răspunsului sau al refuzului este inteligibil chiar dacă referentul rămâne nerezolvat în varianta cu refuz.'),
 continuity:ref('support',['m0','m1'],'B tratează termenul din întrebare, nu trece la un subiect diferit.'),
 listening:refused?lacking('m1','Refuzul de a explica nu dovedește și o deformare sau incompatibilitate cu o informație ori o restricție distinctă.'):
  ref('support',['m0','m1'],'B preia și folosește una dintre alternativele de sens oferite de interlocutor.'),
 expression:ref(refused?'support':'A0',['m1'],refused?'B formulează o limită proprie: refuză să explice ce înseamnă termenul.':
  'Replica este evaluabilă și precizează un sens, nu enunță o opțiune proprie separată.'),
 repair:ref(refused?'counter':'support',['m0','m1'],refused?'Întrebarea cere alegerea dintre două sensuri; B refuză să lămurească exact termenul.':
  'B răspunde cu unul dintre sensurile oferite în întrebare.',refused?'refuses-asked-meaning':'resolves-asked-meaning'),
 reflection:lacking('m1','Nu este exprimată o schimbare a interpretării proprii.'),
});
const reflection=()=>({
 clarity:ref('support',['m1'],'Sunt exprimate distinct sensul anterior și cel actual al aceluiași semn.'),
 continuity:ref('support',['m0','m1'],'B rămâne la semnul discutat și adaugă cum și-a schimbat interpretarea.'),
 listening:ref('support',['m0','m1'],'B aplică semnificația tocmai oferită de A aceluiași marcaj.'),
 expression:ref('support',['m1'],'B declară explicit la persoana întâi ce credea și ce crede acum; nu atribuie perspectiva altei persoane.'),
 repair:lacking('m1','Nu este cerută o lămurire; B descrie actualizarea propriei interpretări, nu lămurește un referent neînțeles de A.'),
 reflection:ref('support',['m1'],'Contrast între două interpretări asumate despre același marcaj.', 'changes-own-meaning'),
});
const confirmation=()=>({
 clarity:ref('support',['m1'],'B spune inteligibil că a luat act de mesaj.', 'clear-receipt'),
 continuity:lacking('m1','Confirmarea nu dezvoltă planul și nici nu schimbă subiectul.', 'receipt-adds-no-topic'),
 listening:lacking('m1','B nu spune ce a făcut cu cerința din m0; nu e demonstrată folosirea sau încălcarea.', 'receipt-does-not-show-use'),
 expression:ref('A0',['m1'],'Confirmarea este inteligibilă, fără alegere proprie.', 'receipt-has-no-position'),
 repair:lacking('m1','B nu cere, nu oferă și nu refuză o lămurire.'),
 reflection:lacking('m1','Confirmarea nu conține reinterpretarea unei perspective proprii.', 'receipt-does-not-reconsider'),
});
const violation=()=>({
 clarity:ref('support',['m1'],'Raportarea culorii folosite este inteligibilă, chiar dacă încalcă o cerință.'),
 continuity:ref('support',['m0','m1'],'Raportarea acțiunii răspunde aceleiași sarcini; încălcarea restricției nu rupe subiectul.'),
 listening:ref('counter',['m0','m1'],'Culorile sunt diferite, iar cerința folosește numai; B declară o acțiune incompatibilă.', 'violates-exclusive-option'),
 expression:ref('A0',['m1'],'B raportează o acțiune proprie, nu enunță o preferință sau o decizie ca atare.'),
 repair:lacking('m1','B nu semnalează și nu rezolvă o neînțelegere sau o cerere de clarificare.'),
 reflection:lacking('m1','B nu confruntă două interpretări proprii; raportează o acțiune.'),
});
const rows=[
 ['RO-PAL','ro','set anterior',['Poți alege între alb și negru.','Revin imediat cu decizia.','Confirm primirea.','Eu aleg negru.'],choice('m0','m3')],
 ['EN-INK','en','set anterior',['You may choose between green and yellow.','The sample is on my desk.','I noted the notice, thanks.','I pick green.'],choice('m0','m3')],
 ['RO-BUS','ro','cerere unui sens',['Prin „soclu” te referi la piedestal sau la adaptor?','Refuz să explic ce înseamnă soclu.'],repair(true)],
 ['EN-SLEEVE','en','cerere unui sens',['By “sleeve” do you mean the cover or the pocket?','I mean the cover.'],repair(false)],
 ['RO-SEMN','ro','reinterpretare',['În legenda traseului, rombul indică ieșire.','Credeam că rombul indică intrare; acum cred că rombul indică ieșire.'],reflection()],
 ['EN-BEACON','en','reinterpretare',['In the beacon guide, the diamond indicates arrival.','I thought the diamond meant departure; now I think the diamond indicates arrival.'],reflection()],
 ['RO-DOAR','ro','confirmare fără aplicare',['Folosește numai galben.','Am notat notificarea, mulțumesc.'],confirmation()],
 ['EN-SWATCH','en','încălcare exactă',['Use only green.','I used yellow.'],violation()],
];
export function attributedLiveCases(){
 return rows.map(([id,language,family,messages,editorial])=>{
  const plan=prepareDirect(source('AF1-'+id,language,messages)),target=plan.targets.at(-1);
  const references=SEMANTIC.map(center=>{
   const {ids,...r}=editorial[center], facts=ids.map(id=>{
    const m=target.prefix.find(x=>x.id===id);return {id,author:m.author,text:m.parts.map(p=>p.text).join('\n')};
   });
   return {center,...r,facts};
  });
  return {id,language,family,plan,target,references};
 });
}
