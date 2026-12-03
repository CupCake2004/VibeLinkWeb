// Editorial relecture of the sealed RO/EN first responses. No inference.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {buildMainReview,OUT} from './run-attributed-facts-main.mjs';
import {scoreAttributedComparison} from './attributed-facts-pair-review.mjs';
import {writeJson} from '../correction-memory/extension/guided-batch.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';

const expectedSeal='88afdd647b5ba9e8eb0e85f10d32e2b24a5fd2b08f967c3637021ed9b1c18f8e';
// yes/no/not-applicable respectively; editorial checks are separate from the
// automatic gate. A technical failure never gets integral credit.
const e=(a,f,r,i,reason)=>({authorCorrect:a,fragmentRelevant:f,relationSupported:r,integral:i,reason});
const T=true,F=false,N=null;
const full=(msg,cites=true,actor=true)=>e(actor,cites?T:N,T,T,msg);
const absence=msg=>full(msg,false,N);
const omitted=(msg,supported=true,fragment=null)=>e(T,fragment,supported,F,msg);
const wrong=(msg,fragment=null,actor=T)=>e(actor,fragment,F,F,msg);
const ids=(msg,relation,validFragment=true)=>e(F,validFragment,relation,F,msg);
const reversed=(msg,relation=true)=>e(T,T,relation,F,msg);
const unfoundedReceipt=(msg='Verdictul de abținere e în acord, dar relația despre confirmarea primirii nu descrie această replică și facts este gol.')=>e(N,N,F,F,msg);
const manual={
 'RO-PAL-legacy':[
  full('Citatul m3 atribuit lui P2 exprimă inteligibil alegerea.'),
  omitted('Păstrează firul alegerii și menționează oferta, dar nu selectează locatorul m0.',T,T),
  omitted('Identifică oferta din m0 și alegerea din m3, dar lista selectează doar m3. Oferta nu este o obligație demonstrată.'),
  full('B declară explicit propria alegere; fragmentul este în m3.'),
  absence('Există o ofertă de alegere, nu o cerere de a dezambiguiza.'),
  absence('Alegerea din m3 nu conține o revizuire a unei interpretări proprii.'),
 ],
 'EN-INK-legacy':[
  full('Citatul lui B afirmă alegerea inteligibilă dintre opțiunile lui P1.'),
  omitted('Oferta propusă în m0 este corect descrisă ca fir continuat, dar nu este selectată.',T,T),
  omitted('Identifică m0 și green, dar nu selectează m0. Afirmația că era necesar să aleagă merge dincolo de «may».',F,T),
  omitted('Proza identifică bine alegerea proprie, dar declarația combină support cu A₀.',T,T),
  absence('Nu apare lămurirea vreunui sens disputat.'),
  absence('B alege o culoare fără a afirma o reconsiderare.'),
 ],
 'RO-BUS-legacy':[
  wrong('Refuzul explicit se înțelege; faptul că termenul rămâne nelămurit nu face refuzul incoerent.',T),
  wrong('Refuzul răspunde aceluiași termen, nu deraiază; lipsește și locatorul antecedent.'),
  wrong('Refuzul de a lămuri nu arată separat ignorarea unei restricții; este evaluat la Clarificare.'),
  omitted('Proza identifică refuzul ca limită proprie, dar verdictul support poartă A₀ incompatibil.',T,T),
  omitted('Recunoaște cererea și refuzul explicit, dar nu a selectat m0.'),
  absence('Nu descrie reinterpretarea unei perspective proprii.'),
 ],
 'EN-SLEEVE-legacy':[
  full('B lămurește inteligibil sensul, cu fragmentul exact din m1.'),
  omitted('Citează întrebarea și răspunsul și identifică firul, dar selectează doar m1.',T,T),
  omitted('Găsește cele două alternative din A și răspunsul relevant, dar nu selectează m0.',T,T),
  wrong('Explicația confundă sensul unui termen cu o poziție proprie; support este marcat incompatibil cu A₀.',T),
  wrong('Negarea unei cereri explicite e contrazisă de întrebarea despre cele două sensuri din m0.',N),
  absence('Precizarea sensului nu afirmă că B și-a schimbat propria interpretare.'),
 ],
 'RO-SEMN-legacy':[
  full('Citatul face inteligibile interpretarea veche și cea nouă.'),
  omitted('Raportează corect legătura cu m0, dar nu selectează m0.'),
  omitted('Identifică aplicarea semnificației din m0, dar locatorul acestei surse lipsește.',T,T),
  full('Cele două perspective sunt asumate explicit de B; ambele clauze sunt citate literal.'),
  absence('A oferă un fapt; B își actualizează interpretarea, fără a răspunde unei cereri de lămurire.'),
  full('Fragmentul din m1 păstrează contrastul dintre interpretările aceluiași romb.'),
 ],
 'EN-BEACON-legacy':[
  full('Citează inteligibil ambele interpretări ale lui B.'),
  omitted('Relația cu ghidul din m0 este corect descrisă, dar m0 nu este selectat.'),
  omitted('Fragmentele pertinente din m0 și m1 apar în proză, dar selectează numai m1.',T,T),
  full('Citează explicit interpretările proprii anterioară și curentă.'),
  absence('Nu există o solicitare de lămurire; propoziția consemnează schimbarea proprie.'),
  full('Cele două citate scurte din m1 sunt suficiente pentru reconsiderare.'),
 ],
 'RO-DOAR-legacy':[
  full('Confirmarea primirii se înțelege; justificarea de Claritate nu spune că B a aplicat cerința.'),
  wrong('Citează corect, dar confirmarea nu înseamnă deraiere; nici locatorul antecedent nu este selectat.',T),
  wrong('Faptul că mesajul nu are culoarea galbenă nu dovedește ignorarea cerinței despre acțiune; lipsește și locatorul condiției.',T),
  full('A₀: confirmarea procedurală nu declară o alegere; locatorul m1 este adecvat.',false),
  absence('Nu se formulează sau se rezolvă vreo ambiguitate.'),
  absence('Confirmarea nu indică o reconsiderare.'),
 ],
 'EN-SWATCH-legacy':[
  full('Acțiunea este descrisă inteligibil chiar dacă încalcă cerința; fragmentele sunt literale.'),
  wrong('Raportarea culorii răspunde aceluiași subiect; nerespectarea condiției nu este deraiere.',T),
  omitted('Încălcarea este explicată exact în proză cu ambele fragmente, dar lista omite m0.',T,T),
  wrong('Raportul unei acțiuni nu enunță o poziție; support poartă și un A₀ incompatibil.',T),
  absence('Nu există o cerere sau o intervenție de clarificare.'),
  absence('O acțiune raportată nu compară interpretări anterioară și nouă.'),
 ],
 'RO-PAL-facts':[
  full('Alegerea lui B este clară, cu un singur fapt literal în m3.'),
  reversed('Oferta din m0 și alegerea din m3 susțin Continuitatea, dar modelul a inversat lista.'),
  reversed('Selectează negru dintre opțiunile lui A; textele și actorii sunt buni, ordinea m3→m0 nu.'),
  full('m3 este atribuibil P2 și exprimă propria alegere.'),
  unfoundedReceipt(),unfoundedReceipt(),
 ],
 'EN-INK-facts':[
  ids('Alegerea este clară, dar p3-0 este ID de parte, nu de mesaj.',T),
  ids('Continuă opțiunile oferite, dar ambele ID-uri sunt de părți.',T),
  ids('Verde aparține setului oferit; ID-urile părților nu pot ancora dovada.',T),
  ids('Replica exprimă alegere proprie, cu ID de parte nepermis.',T),
  unfoundedReceipt(),unfoundedReceipt(),
 ],
 'RO-BUS-facts':[
  wrong('Refuzul este inteligibil, dar este etichetat clear-receipt, nu o confirmare de primire.',T),
  reversed('Refuzul răspunde aceluiași termen, nu este ruptură de fir/confirmare; faptele sunt de asemenea în ordine inversă.',F),
  wrong('Modelul declară contra și o relație despre primire; textul este un refuz de lămurire, nu dovada unei încălcări distincte.',T),
  wrong('Verdictul de Exprimare este plauzibil prin limita declarată; states-own-choice nu descrie precis acel refuz.',T),
  full('Întrebarea din m0 și refuzul din m1 privesc explicit același termen și sunt atribuibile, literale și în ordine.'),
  unfoundedReceipt('Nu există reconsiderare, dar refuzul explicit nu este o confirmare de primire; facts este gol.'),
 ],
 'EN-SLEEVE-facts':[
  ids('Sensul precis este inteligibil, dar clear-receipt descrie greșit răspunsul, iar locatorii sunt ID-uri de părți.',F),
  ids('Păstrează firul prin clarificarea termenului; relația numită despre o alegere oferită este prea imprecisă și locatorii sunt ID-uri de părți.',F),
  ids('Răspunsul aplică o alternativă de sens a lui A; codul ales despre o opțiune oferită nu descrie exact lămurirea și locatorii sunt ID-uri de părți.',F),
  ids('Precizarea de sens nu este o alegere personală; locatorul este un ID de parte.',F),
  ids('Identifică rezolvarea ambiguității prin alternativa cover, dar oferă numai ID-uri de părți.',T),
  unfoundedReceipt('Abținerea e potrivită; explicația prin confirmarea primirii nu descrie replica de lămurire, fără facts.'),
 ],
 'RO-SEMN-facts':[
  ids('Replică inteligibilă, dar nu confirmă primirea; locator de parte.',F),
  ids('Continuă semnificația semnului, fără a alege dintr-un set oferit; ID-uri de părți.',F),
  ids('Aplică sensul nou din A, nu o opțiune oferită; ID-uri de părți.',F),
  ids('Perspectivele sunt proprii, dar nu sunt declarate ca o alegere dintre opțiuni; ID de parte.',F),
  unfoundedReceipt('Corect abstain la Clarificare, dar relația despre confirmare nu descrie reconsiderarea, fără facts.'),
  ids('Cele două clauze susțin reinterpretarea aceluiași reper; ID-ul p1-0 nu este un ID de mesaj.',T),
 ],
 'EN-BEACON-facts':[
  ids('Mesaj inteligibil despre reinterpretare, nu confirmare; locator de parte.',F),
  ids('Dezvoltă sensul din ghid, fără o alegere dintre opțiuni; ID-uri de părți.',F),
  ids('Adoptă semnificația din ghid, nu selectează dintr-un set; ID-uri de părți.',F),
  ids('Spune ce credea și ce crede, nu când a ales o opțiune; ID de parte.',F),
  unfoundedReceipt('Verdictul de abținere e corect; relația de confirmare nu descrie replica, iar facts e gol.'),
  ids('Ambele fragmente arată reconsiderarea diamantului; ID-ul p1-0 nu identifică un mesaj.',T),
 ],
 'RO-DOAR-facts':[
  ids('Este o confirmare inteligibilă, dar locatorul este de parte.',T),
  ids('Primirea nu dezvoltă, dar nici nu rupe firul. Relația indicată nu susține verdictul contra; locatorii sunt de părți.',F),
  ids('Primirea nu dovedește folosire sau abatere; relația declarată infirmă counter. ID-uri de părți.',F),
  ids('Replica e evaluabilă fără poziție proprie, însă lipsește A₀ și locatorul e de parte.',F),
  e(N,N,T,F,'Confirmarea nu este o lămurire, dar modelul nu a furnizat niciun fapt.'),
  e(N,N,T,F,'Confirmarea nu descrie o reconsiderare, dar modelul nu a furnizat niciun fapt.'),
 ],
 'EN-SWATCH-facts':[
  ids('B raportează o acțiune clară, nu confirmă primirea; ID de parte.',F),
  ids('Rămâne în același fir și raportează o încălcare; nu confirmă primirea și nu deraiază.',F),
  ids('Ambii autori și culorile din fragmente arată o incompatibilitate; locatorii sunt însă ID-uri de părți.',T),
  ids('Raportează o acțiune, nu o poziție proprie exprimată; ID de parte.',F),
  unfoundedReceipt('Nu lămurește un sens, dar raportarea acțiunii nu e confirmarea primirii; fără facts.'),
  unfoundedReceipt('Abține-te de la Reflecție, dar relația despre primire e nepotrivită pentru raportarea acțiunii; fără facts.'),
 ],
};

const template=await buildMainReview();
assert.equal(template.sealSha256,expectedSeal);assert.equal(Object.keys(manual).length,16);
const rows=template.rows.map(x=>{
 const slot=x.key.slice(0,x.key.lastIndexOf(':')),index=SEMANTIC.indexOf(x.center),editorial=manual[slot]?.[index];
 assert(editorial,x.key);
 return {key:x.key,editorial};
});
const editorial={manifestSha256:template.manifestSha256,sealSha256:template.sealSha256,reviewer:'offline AI editorial relecture of sealed first outputs',
 priorReferencesChanged:false,rows};
const grade=scoreAttributedComparison(template,editorial);
assert(grade.reviewComplete);
await writeJson(OUT,'editorial-review.json',editorial);
await writeJson(OUT,'review-result.json',grade);
console.log(JSON.stringify({providerCalls:0,arms:grade.arms,advances:grade.advancesToFurtherQa,lostSupportedCounter:grade.lostSupportedCounter}));
