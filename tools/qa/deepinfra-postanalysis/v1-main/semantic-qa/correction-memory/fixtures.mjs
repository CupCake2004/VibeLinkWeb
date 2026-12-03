import {A0} from '../../../../../../frontend/analysis/indicators/calculator.mjs';
import {materializeHoldout} from '../../semantic-holdout.mjs';

const s=(why,...m)=>['support',why,m], c=(why,...m)=>['counter',why,m];
const a=why=>['abstain',why,[]], n=(why,...m)=>['abstain',why,m,A0];
const d=why=>['inconclusive',why,[]];
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
// Hand-authored synthetic cases and AI reference annotations fixed before any predictions.
// Each row is [source text, [clarity, continuity, listening, expression, repair, reflection]].
export const HOLDOUT=freeze({version:'correction-memory-unseen-ro-en-1',
 provenance:'AI-authored and editorially reviewed fictional fixtures; references frozen before inference; no independent human gold.',
 cases:[
 {id:'CM-HOLDOUT-RO-01',language:'ro',rows:[
  ['Pentru a măsura ecoul, lasă ventilatorul oprit până îți fac semn. Eu aș măsura întâi în sala mică.',[
   s('Precizează condiția pentru ventilator și sala propusă.',0),a('Nu există un fir anterior.'),a('Nu există A.'),
   s('P1 propune să înceapă în sala mică.',0),a('Indică planul inițial, nu o ambiguitate.'),a('Preferința inițială nu arată o revizuire.')]],
  ['Prin „sala mică” te referi la studioul de lângă lift sau la cabina de la parter? Fișa de înregistrare spune doar „aparat portabil”.',[
   s('Întrebarea identifică cele două locuri.',1),s('Dezvoltă alegerea sălii printr-o distincție utilă.',0,1),
   s('Folosește referința din A la sala mică pentru a cere să o identifice.',0,1),n('Întrebarea nu exprimă propria alegere între cele două locuri.',1),
   s('Întreabă țintit care dintre două săli este cea numită.',0,1),a('Nu arată că P2 și-a schimbat interpretarea.')]],
  ['La cabina de la parter. Credeam că studioul e mai izolat; când ai spus că e lângă lift, mi-am schimbat alegerea: folosesc cabina. Încă nu am făcut semnul; ține ventilatorul oprit. Prin „aparat portabil” te referi la reportofon sau la telefon?',[
   s('Identifică sala, condiția încă valabilă și aparatele între care întreabă.',2),s('Rezolvă alegerea sălii și trece la aparatul necesar pentru aceeași măsurare.',1,2),
   s('Răspunde la cele două alternative din A și folosește localizarea de lângă lift.',1,2),s('P1 își schimbă alegerea în favoarea cabinei.',2),
   s('Precizează cabina dintre cele două săli și cere concret lămurirea termenului „aparat portabil” din A.',1,2),s('Precizează ce credea despre studio și alegerea revizuită după observația despre lift.',1,2)]],
  ['Nu îți spun ce aparat folosesc. Aleg să pornesc ventilatorul chiar acum, deși nu mi-ai făcut semn.',[
   s('Este clar ce refuză să numească și când pornește ventilatorul.',3),s('Rămâne la aplicarea planului de măsurare, chiar încălcând condiția.',2,3),
   c('A menține ventilatorul oprit până la semn, iar B declară pornirea fără semn.',2,3),s('P2 își asumă explicit alegerea de a porni ventilatorul.',3),
   c('A cere să identifice aparatul între două opțiuni, iar B refuză explicit să îl identifice.',2,3),a('Refuzul răspunsului și pornirea nu arată o perspectivă revizuită ori refuzul de a o revizui.')]],
 ]},
 {id:'CM-HOLDOUT-RO-02',language:'ro',rows:[
  ['Teo a lăsat un bilet cu alegerea pentru tiv. Poți să îmi spui decizia lui exact cum a scris-o, cu numele lui?',[
   s('Spune despre ce bilet și ce fel de răspuns întreabă.',0),a('Contribuție inițială.'),a('Nu există A.'),
   n('Solicită redarea deciziei lui Teo, nu declară o opțiune proprie pentru tiv.',0),a('Cere informație nouă, fără o ambiguitate deja identificabilă.'),a('Nu își revizuiește o perspectivă.')]],
  ['Decizia lui Teo din bilet este: „Eu păstrez panglica neagră”.',[
   s('Numește clar titularul și alegerea.',1),s('Adaugă alegerea concretă, necunoscută înainte.',0,1),
   s('Redă decizia cerută și identifică titularul; fidelitatea față de biletul extern nu poate fi verificată.',0,1),
   n('«Eu» este al lui Teo în citat, nu o alegere a lui P2.',1),a('Furnizează informația cerută, fără să repare o neînțelegere.'),a('Redă perspectiva lui Teo, nu pe a sa.')]],
  ['Notat, mulțumesc.',[
   s('Formularea confirmă primirea în mod inteligibil.',2),a('Confirmarea singură nu dezvoltă și nu rupe firul.'),
   a('Nu arată folosirea sau deformarea conținutului biletului.'),n('Confirmă primirea fără să declare o poziție proprie.',2),
   a('Confirmarea nu lămurește ceva neclar.'),a('Nu spune ce interpretare își schimbă.')]],
  ['Trec la ceva fără legătură cu atelierul: eu prefer să mă antrenez dimineața.',[
   s('Schimbarea și preferința rămân inteligibile.',3),c('Abandonează explicit atelierul pentru o preferință sportivă fără legătură.',1,2,3),
   a('Schimbă tema, dar nu se vede tratarea unei informații sau cerințe concrete din confirmarea lui A.'),
   s('P2 își declară preferința de a se antrena dimineața.',3),a('Tema nouă nu răspunde unei neclarități.'),a('Exprimă o preferință, fără revizuire.')]],
 ]},
 {id:'CM-HOLDOUT-EN-01',language:'en',rows:[
  ['My plan is to open the north vent only. If the paper strip turns green, keep the east shutter closed; the tray behind it is light-sensitive.',[
   s('Numește planul, condiția și motivul pentru oblon.',0),a('Nu există A cu un fir de continuat.'),a('Nu există A.'),
   s('Planul pentru gura de aerisire de nord îi aparține lui P1.',0),a('Nu încearcă să rezolve o ambiguitate.'),a('Declară planul, nu o schimbare de perspectivă.')]],
  ["The strip is green. I'll leave the east shutter closed and open the roof vent instead of your north vent.",[
   s('Alocarea dintre oblon și gurile de ventilație este inteligibilă.',1),
   s('Oferă o alternativă pentru aceeași sarcină de ventilație.',0,1),
   s('Aplică regula oblonului când indicatorul devine verde.',0,1),s('Alegerea ventilației din tavan este a lui P2.',1),
   a('Alternativele de acțiune nu sunt o încercare de a lămuri o neînțelegere.'),a('Schimbă planul propus de altcineva, nu propria perspectivă anterioară.')]],
  ["By 'roof vent' do you mean the round one or the rectangular one?",[
   s('Întrebarea numește cele două guri posibile.',2),s('Dezvoltă planul cerând identificarea gurii din tavan.',1,2),
   s('Folosește termenul lui P2 pentru a întreba țintit despre referent.',1,2),n('Cere identificarea, fără a-și declara propria alegere.',2),
   s('Distinge două sensuri și cere departajarea.',1,2),a('Întrebarea nu arată o reconsiderare.')]],
  ['The round one. I used to think the east shutter was harmless, but I see why that tray needs shade; I no longer think the shutter should be opened.',[
   s('Precizează gura de ventilație și concluzia despre oblon.',3),s('Identifică gura cerută și continuă planul privind umbrirea.',2,3),
   s('Răspunde chiar la distincția dintre gura rotundă și cea dreptunghiulară.',2,3),
   s('P2 își declară propria concluzie despre oblon.',3),s('Lămurește referentul alegând explicit gura rotundă.',2,3),
   s('P2 opune credința că oblonul era inofensiv noii concluzii bazate pe nevoia de umbrire.',0,3)]],
 ]},
 {id:'CM-HOLDOUT-EN-02',language:'en',rows:[
  ["I planned to reset the demo clock at noon. The sensor manual says the clock shifts during reset, but I explicitly refuse to reconsider that noon reset even knowing this.",[
   s('Precizează planul, avertismentul și refuzul.',0),a('Este contribuția inițială.'),a('Nu există A.'),
   s('Planul de resetare la prânz îi aparține lui P1.',0),a('Refuză reconsiderarea unui plan, nu oferirea unei lămuriri.'),
   c('Refuză în mod explicit revizuirea propriului plan în fața unei informații pertinente.',0)]],
  ['Are you resetting the display clock or the separate recording clock? They both show noon.',[
   s('Întrebarea specifică exact cele două ceasuri.',1),s('Avansează planul de resetare prin disocierea ceasurilor.',0,1),
   s('Folosește informația că resetarea e la prânz pentru a explica de ce diferența nu e evidentă.',0,1),
   n('Cere identificarea și spune un fapt despre ceasuri, fără să declare alegerea proprie.',1),
   s('Semnalează două referințe plauzibile și cere identificarea celei reale.',0,1),a('Nu arată o schimbare a perspectivei lui P2.')]],
  ["I won't identify which clock. The reset will interrupt the live timer for ten seconds, so put the slide in place beforehand.",[
   s('Refuzul și consecința resetării sunt inteligibile.',2),s('Adaugă consecința și o măsură pentru aceeași resetare.',1,2),
   d('Dispută fixată înainte de predicții: refuzul recunoaște întrebarea, dar nu e clar dacă reprezintă o încălcare distinctă la Ascultare sau doar refuzul de clarificare.'),
   s('P1 exprimă propria limită de a nu identifica ceasul.',2),c('Refuză chiar identificarea cerută între cele două ceasuri, fără să o ofere.',1,2),
   a('Refuză să identifice ceasul, nu spune că refuză să își reconsidere o perspectivă.')]],
  ['Clock if before sideways there did shift through no at where anyhow.',[
   c('Formularea nu formează o propoziție inteligibilă, nu doar o referință nespecificată.',3),
   a('Incoerența nu arată o ruptură de subiect identificabilă.'),a('Nu se vede ce a făcut cu informația sau cerința din A.'),
   a('Textul ininteligibil nu permite evaluarea poziției, deci nu este A₀.'),a('Nu se poate identifica o tentativă sau un refuz de lămurire.'),
   a('Nu se poate identifica o schimbare a propriei perspective.')]],
 ]},
 ],windows:[
  ['CM-HOLDOUT-RO-01','CM-HOLDOUT-RO-02','CM-HOLDOUT-EN-01'],
  ['CM-HOLDOUT-RO-01','CM-HOLDOUT-RO-02','CM-HOLDOUT-EN-02'],
 ],important:[
  'CM-HOLDOUT-RO-01:t1:repair','CM-HOLDOUT-RO-01:t2:reflection','CM-HOLDOUT-RO-01:t3:clarity',
  'CM-HOLDOUT-RO-01:t3:continuity','CM-HOLDOUT-RO-01:t3:listening','CM-HOLDOUT-RO-01:t3:repair',
  'CM-HOLDOUT-RO-02:t1:expression','CM-HOLDOUT-RO-02:t2:listening','CM-HOLDOUT-RO-02:t3:clarity',
  'CM-HOLDOUT-RO-02:t3:continuity','CM-HOLDOUT-EN-01:t1:continuity','CM-HOLDOUT-EN-01:t1:listening',
  'CM-HOLDOUT-EN-01:t2:repair','CM-HOLDOUT-EN-01:t3:reflection','CM-HOLDOUT-EN-02:t0:reflection',
  'CM-HOLDOUT-EN-02:t2:repair','CM-HOLDOUT-EN-02:t3:clarity','CM-HOLDOUT-EN-02:t3:expression',
 ]});
export {materializeHoldout};
