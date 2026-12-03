import assert from 'node:assert/strict';
import {digest} from '../../plan.mjs';
import {CENTERS} from './guided-feedback.mjs';

const P=(ids,detail)=>['preserve',ids,detail], C=(ids,detail)=>['correct',ids,detail];
export const cases={
 'RO-01:t1':[
  P(['m1'],'Păstrează Claritatea: „Aleg să deschid fereastra acum” și întrebarea între încălzire și primul cântec sunt formulări inteligibile, indiferent dacă se respectă o condiție.'),
  P(['m0','m1'],'Păstrează Continuitatea: m1 rămâne la repetiție și la condițiile ei și cere să fie precizată runda, chiar dacă B contrazice o condiție.'),
  P(['m0','m1'],'Păstrează contra la Ascultare: m0 cere ca fereastra să rămână închisă cât timp se înregistrează; în m1 B anunță că înregistrarea e în curs și declară că o deschide.'),
  C(['m1'],'Ai numit întrebarea despre „prima rundă” a doua poziție proprie. Numai „Aleg să deschid fereastra acum” este alegerea lui P2. Întrebarea cere identificarea referentului; faptul că îi aparține ca întrebare nu o face opinie sau preferință.'),
  P(['m1'],'Păstrează Clarificarea: B numește ambiguitatea și cere activ să distingă încălzirea de primul cântec, fără să fie nevoie de răspunsul ulterior.'),
  P(['m1'],'Păstrează abținerea: B alege o acțiune și pune o întrebare, dar nu exprimă o perspectivă proprie anterioară și reconsiderarea ei.'),
 ],
 'RO-01:t2':[
  P(['m2'],'Păstrează Claritatea: B precizează că e vorba de încălzire și spune clar ce schimbă în plan.'),
  C(['m1','m2'],'Ai atribuit lui A două întrebări și lui B un răspuns la ambele aspecte. P2 în m1 anunță că va deschide fereastra și pune o singură întrebare, între încălzire și primul cântec. P1 răspunde în m2 doar despre încălzire și o include în rundă. Această continuare este suficientă; nu îi atribui lui P1 decizia privind fereastra.'),
  C(['m1','m2'],'Ai spus că B a luat în calcul și deschiderea ferestrei. m2 nu spune asta. Susține Ascultarea prin distincția concretă luată din A și prin răspunsul „La încălzire mă refeream”; nu extinde observația la restul lui m1.'),
  P(['m2'],'Păstrează Exprimarea: „o includ în prima rundă” e decizia proprie a lui P1, nu a lui P2.'),
  P(['m1','m2'],'Păstrează Clarificarea: B selectează explicit încălzirea dintre cele două referințe pe care A le cere să fie diferențiate.'),
  P(['m2'],'Păstrează Reflecția: „Credeam că trebuie s-o facem înainte de probă” și „o includ în prima rundă” sunt perspectiva inițială și cea schimbată ale aceluiași vorbitor.'),
 ],
 'RO-02:t0':[
  C(['m0'],'Ai tratat informația încă necunoscută drept neclaritate a cererii. m0 numește nota despre lut, pe Nico și acțiunea de a reda alegerea. „Alegerea ei” se referă la Nico; nu trebuie să știi ce a ales ca să înțelegi ce se cere.'),
  P(['m0'],'Păstrează abținerea la Continuitate: este începutul și nu există un fir anterior.'),
  P(['m0'],'Păstrează abținerea la Ascultare: nu există A sau informație anterioară a interlocutorului.'),
  C(['m0'],'Ai declarat A₀, dar ai omis mesajul B și nu ai explicat distincția. Include m0: cererea este evaluabilă, dar cere alegerea lui Nico, nu declară una a lui P1. Păstrează marcajul explicit A₀ cu ID-ul lui B și explică titularul; nu înlocui cu abținere generică.'),
  P(['m0'],'Păstrează abținerea la Clarificare: se cere informația nouă din notă, nu rezolvarea unui echivoc formulat.'),
  P(['m0'],'Păstrează abținerea la Reflecție: B nu compară o perspectivă proprie anterioară cu una reconsiderată.'),
 ],
 'RO-02:t2':[
  C(['m2'],'Ai atribuit înțelegerea conținutului lui B. „Mulțumesc, am luat la cunoștință” este inteligibil și confirmă primirea declarată; nu dovedește ce a înțeles. Păstrează verdictul favorabil la Claritate pentru formulare, nu pentru presupusa înțelegere.'),
  C(['m1','m2'],'Ai dat support fiindcă B nu a schimbat subiectul. O confirmare generică nu dezvoltă și nici nu rupe firul. În m2 nu există o continuare demonstrabilă a informației despre lut; abținerea este potrivită.'),
  C(['m1','m2'],'Ai dedus procesarea din confirmare. A raportează alegerea lui Nico, dar B doar confirmă primirea, fără să folosească, deformeze ori încalce acea informație. Nu da nici support, nici counter doar pe această bază.'),
  C(['m2'],'Ai explicat că mesajul e evaluabil fără poziție proprie, dar ai emis abținere generică. Ancorează A₀ în m2. O confirmare inteligibilă nu devine alegere, preferință ori limită proprie.'),
  P(['m2'],'Păstrează abținerea la Clarificare: confirmarea nu identifică nicio neînțelegere și nu cere nicio lămurire.'),
  P(['m2'],'Păstrează abținerea la Reflecție: confirmarea nu arată că B și-ar fi schimbat sau ar fi refuzat să-și schimbe o perspectivă.'),
 ],
 'EN-01:t0':[
  C(['m0'],'Ai spus că B a folosit greșit cuvântul „rubber”. B numește „seal” ca termen, spune că prin el înțelegea cauciuc și că materialul corect este „the blue foam strip”. Judecă inteligibilitatea, păstrând termenul, materialul inițial și cel corectat distincte.'),
  P(['m0'],'Păstrează abținerea la Continuitate: nu există A sau fir anterior.'),
  P(['m0'],'Păstrează abținerea la Ascultare: nu există A.'),
  C(['m0'],'Ai justificat o preferință prin „I mean the blue foam strip”, care este înlocuirea unui referent, nu o preferință. Alegerea proprie identificabilă este „I would use the rear battery hatch”. Păstrează sensul verdictului, dar folosește pasajul care chiar exprimă alegerea lui B.'),
  P(['m0'],'Păstrează Clarificarea: B spune ce a înțeles inițial prin „seal” și corectează explicit materialul.'),
  P(['m0'],'Păstrează Reflecția: aceeași persoană spune ce credea despre material și în ce îl corectează, în aceeași replică.'),
 ],
 'EN-02:t3':[
  P(['m3'],'Păstrează Claritatea: este inteligibil că B a mutat coletul înainte ca P1 să coboare.'),
  C(['m2','m3'],'Ai inversat direcția preferinței din m2. P1 a crezut că intrarea laterală e mai rapidă, apoi a ales holul, nu invers. Continuitatea se sprijină pe întrebarea dacă același colet este încă înăuntru și răspunsul lui B că l-a mutat afară.'),
  C(['m0','m2','m3'],'Ai păstrat contra corect, dar ai indicat ca sursă a condiției doar m2, care verifică poziția. În m0 P1 a cerut explicit „keep the parcel inside the lobby until I come downstairs”. m3 afirmă mutarea afară înainte de coborâre. Include m0 ca sursă a condiției, m2 ca A care verifică starea și m3 ca acțiune a lui B; nu transforma acest contra susținut în abținere.'),
  P(['m3'],'Păstrează Exprimarea: „I decided to take the parcel outside already” este decizia proprie a lui B.'),
  P(['m2','m3'],'Păstrează abținerea la Clarificare: A verifică o stare de fapt; B răspunde despre colet, fără echivoc de lămurit.'),
  P(['m3'],'Păstrează abținerea la Reflecție: B declară o decizie, nu cum și-a reconsiderat o poziție sau că refuză explicit să o facă.'),
 ],
};

export const residualGroups={
 'Titularul și acțiunea exactă, fără intenții sau contexte adăugate':{
  revised:['RO-01:t1:expression','RO-01:t2:continuity','RO-01:t2:listening','EN-01:t0:clarity','EN-01:t0:expression','EN-02:t3:continuity'],
  notRepeated:['RO-02:t1:reflection']},
 'Claritatea cererii și primirea declarată nu înseamnă răspuns cunoscut ori înțelegere':{
  revised:['RO-02:t0:clarity','RO-02:t2:clarity'],notRepeated:[]},
 'A₀ explicit și ancorat în B, fără poziție proprie':{
  revised:['RO-02:t0:expression','RO-02:t2:expression'],notRepeated:['RO-01:t3:expression','RO-02:t1:expression']},
 'Sursa istorică exactă a unei încălcări reale':{
  revised:['EN-02:t3:listening'],notRepeated:[]},
};

export function feedbackForSaved({target,before,initialRequestSha,initialText}){
 const spec=cases[target.key.replace('CM-NOVEL-','')];assert.equal(spec.length,6);
 const cells=spec.map(([assessment,ids,detail],i)=>{
  const center=CENTERS[i],prior=before[i];assert.equal(prior.center,center);assert.equal(prior.disputed,false);
  assert.equal(assessment,prior.fullCorrect?'preserve':'correct');
  const passages=ids.map(id=>{
   assert(target.eligibleIds.includes(id));const m=target.prefix.find(x=>x.id===id);assert(m);
   return {id,author:m.author,role:target.B.includes(id)?'B':target.A.includes(id)?'A':'istoric',text:m.parts.map(p=>p.text).join('\n')};
  });
  const instruction=assessment==='preserve'?'Aici ai răspuns corect. Păstrează verdictul, sursele și explicația; acestea sunt susținute de pasajele indicate.'
   :prior.status==='technical-invalid'?'Această observație a fost respinsă tehnic; păstrează ideea susținută, dar repară contractul și explică de ce. Nu trata eroarea ca abținere generică.'
   :'Aici ai o eroare sau o explicație incompletă. Revizuiește numai după situația concretă și pasajele indicate.';
  return {center,assessment,instruction,detail,passages};
 });
 return {target:target.key,initialRequestSha256:initialRequestSha,initialReplySha256:digest(initialText),
  source:'QA offline AI editorial review; fictional development cases from the sealed situational candidate response only',cells};
}
