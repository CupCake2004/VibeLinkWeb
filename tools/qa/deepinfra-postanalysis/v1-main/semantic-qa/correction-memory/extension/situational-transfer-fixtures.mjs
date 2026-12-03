import {materializeHoldout} from '../../../semantic-holdout.mjs';
import {A0} from '../../../../../../../frontend/analysis/indicators/calculator.mjs';

const s=(note,...m)=>['support',note,m],c=(note,...m)=>['counter',note,m],a=note=>['abstain',note,[]],
 n=(note,i)=>['abstain',note,[i],A0];
const f=(id,language,rows)=>({id:'CM-TRANSFER-'+id,language,rows});

// Authorial fictional fixtures, blind to any future revision/transfer output.
export const FIXTURES=[
 f('RO-01','ro',[
  ['Pentru indexarea buletinelor meteo, eu prefer codurile pe anotimpuri. Nu redenumi fișierele originale cât timp rulează copierea. Ce abreviere a trecut Irina în inventar?',[
   s('Indică tema, preferința, condiția temporară și întrebarea despre inventar.',0),a('Nu există A.'),a('Nu există A.'),
   s('Codurile pe anotimpuri sunt preferința declarată a lui B.',0),a('Întreabă ce informație a notat Irina, fără un echivoc demonstrat.'),a('Preferința inițială nu arată reconsiderare.')]],
  ['Irina a notat: „Eu aleg abrevierea NV”. Am păstrat numele originale neschimbate, potrivit cerinței de mai sus; copierea încă rulează.',[
   s('Titularul și abrevierea sunt clare, la fel și starea fișierelor.',1),s('Răspunde despre inventar și adaugă starea operației.',0,1),
   s('Redă abrevierea cerută și descrie aplicarea explicită a restricției privind numele.',0,1),
   n('Citatul îi aparține Irinei; respectarea cerinței e raportată, nu formulată ca preferință sau limită proprie.',1),
   a('Raportarea nu rezolvă o ambiguitate arătată.'),a('Nu compară perspective proprii.')]],
  ['Am luat la cunoștință. Mulțumesc.',[
   s('Formularea transmite inteligibil o luare la cunoștință.',2),a('Nu se vede o dezvoltare sau ruptură a temei.'),
   a('Confirmă primirea fără a arăta folosința sau deformarea conținutului.'),n('Confirmarea este evaluabilă, dar nu exprimă o poziție proprie.',2),
   a('Nu identifică un echivoc.'),a('Nu arată o reconsiderare.')]],
  ['Copierea e tot în curs și, contrar cerinței tale de la început, tocmai am redenumit fișierele originale. Prefer să le indexez după lună.',[
   s('Anunță clar redenumirea, starea copierii și preferința de indexare.',3),s('Rămâne pe fișierele și indexarea din schimb; nu tratează răspunsul generic ca o ruptură.',0,2,3),
   c('Restricția vine de la P1 în m0; B declară redenumirea în timpul copierii, nu doar lipsa conformării demonstrabile.',0,2,3),
   s('B numește explicit preferința proprie după lună.',3),a('Nu răspunde unei ambiguități și nici nu cere lămurire.'),
   a('Nu numește o preferință proprie inițială diferită; respectarea de mai înainte era o stare raportată, nu o perspectivă proprie.')]],
 ]),
 f('RO-02','ro',[
  ['Pentru panoul orar al feribotului, eu prefer coloana cu ore locale. În ce fișă a notat Ioana cheiul de rezervă?',[
   s('Preferința și întrebarea despre fișa cu cheiul se înțeleg chiar fără a ști răspunsul.',0),a('Nu există fir anterior.'),a('Nu există A.'),
   s('Preferința pentru ore locale îi aparține lui B.',0),a('Cere găsirea unei informații noi, nu rezolvarea unui echivoc formulat.'),a('Preferința este enunțată, nu reconsiderată.')]],
  ['Prin „ore locale” te referi la ora insulei sau la ora portului de plecare? În fișă sunt ambele. Eu aleg culoarea verde pentru legendă.',[
   s('Cele două zone și culoarea legendei sunt formulate clar.',1),s('Dezvoltă același panou prin fusul orar și legendă.',0,1),
   s('Preia expresia „ore locale” de la A și formulează alternative precise.',0,1),s('Numai alegerea culorii verzi e poziția proprie; întrebarea nu e încă o alegere.',1),
   s('Oferă două referințe plauzibile și cere să fie distinse.',0,1),a('Nu descrie o perspectivă anterioară și revizuirea ei.')]],
  ['La ora insulei mă refeream. Credeam că pe panou e suficientă ora portului de plecare; după ce ai numit cele două zone, trec ambele ore pe bilet.',[
   s('Precizează referința și noua regulă de afișare.',2),s('Continuă tema orelor: răspunde despre insulă și extinde planul.',1,2),
   s('Folosește cele două zone din m1; nu pretinde că răspunde și alegerii culorii.',1,2),s('Afișarea ambelor ore este alegerea asumată a lui B.',2),
   s('Răspunsul selectează explicit insula dintre referințele lui A.',1,2),s('B contrastează ce credea suficient cu noua alegere de a afișa ambele.',2)]],
  ['Fără legătură: câte scânduri are o bancă obișnuită?',[
   s('Întrebarea despre numărul de scânduri este inteligibilă.',3),c('m3 abandonează explicit tema orelor de feribot pentru una fără legătură.',2,3),
   a('Ruptura nu arată dacă B a folosit sau a încălcat o informație specifică din m2.'),n('Întrebare factuală evaluabilă, fără alegere a lui B.',3),
   a('Cere o informație nouă, nu lămurirea schimbului.'),a('Nu arată reconsiderarea.')]],
 ]),
 f('EN-01','en',[
  ['For the recipe booklet I would use the spiral binding. By “insert” I originally meant a loose recipe card; I was wrong: I meant a foldout sewn into the booklet.',[
   s('Alegerea legării și materialul inserat sunt inteligibile.',0),a('Nu există fir anterior.'),a('Nu există A.'),
   s('Alegerea proprie este legarea în spirală; a corecta referentul nu este o a doua preferință.',0),
   s('Își corectează referentul explicit: card liber, de fapt planșă cusută.',0),s('Numește perspectiva proprie inițială și cea corectată în aceeași replică.',0)]],
  ['Do you mean the foldout for the index or the foldout for oven temperatures? Both fit the spiral binding.',[
   s('Cele două planșe posibile sunt formulate clar.',1),s('Continuă discuția despre inserție și compatibilitatea cu legarea.',0,1),
   s('Preia tipul de inserție și legarea numite de A pentru a cere delimitarea.',0,1),n('Întreabă și raportează compatibilitatea; nu își alege o variantă.',1),
   s('Arată exact ce nu este clar și propune două sensuri.',0,1),a('Nu arată revizuirea unei poziții proprii.')]],
  ["I won't identify which foldout. You said both fit the spiral binding, so use the same punched margin on both.",[
   s('Refuzul și cerința tehnică rămân inteligibile.',2),s('Dezvoltă montajul planșelor cu soluția pentru margine.',1,2),
   s('Aplică explicit constatarea din A despre compatibilitate; refuzul de identificare este separat.',1,2),s('Refuzul este o limită declarată de B.',2),
   c('Refuză explicit identificarea planșei cerute în m1.',1,2),a('Refuză lămurirea, nu reconsiderarea unei perspective proprii.')]],
  ['An because under where no before and with',[
   c('Nu poate fi extrasă nicio afirmație sau întrebare inteligibilă.',3),a('Nu se poate stabili o ruptură sau dezvoltare de temă.'),
   a('Nu se poate identifica tratarea indicației lui A.'),a('Șirul nu este evaluabil pentru A₀.'),a('Nu se poate identifica reparație sau refuz.'),a('Nu se poate identifica o reconsiderare.')]],
 ]),
 f('EN-02','en',[
  ['According to the conservation protocol, the sleeve stays on until the conservator approves removal. What tray did Rowan choose?',[
   s('Raportează regula și pune o întrebare inteligibilă, chiar fără răspuns.',0),a('Nu există fir anterior.'),a('Nu există A.'),
   n('Regula este atribuită protocolului, iar întrebarea privește alegerea lui Rowan, nu pe a lui B.',0),a('Caută o informație nouă, fără echivoc arătat.'),a('Nu arată schimbarea propriei perspective.')]],
  ["Rowan's message says, ‘I choose tray four.’",[
   s('Răspunsul indică limpede alegerea și titularul.',1),s('Răspunde întrebării despre tavă.',0,1),s('Folosește solicitarea lui A și redă explicit alegerea cerută.',0,1),
   n('Persoana întâi din citat se referă la Rowan, nu B.',1),a('Nu rezolvă o ambiguitate demonstrată.'),a('Nu exprimă reconsiderarea.')]],
  ['Noted, thanks.',[
   s('Confirmarea se înțelege.',2),a('Nu dezvoltă și nu rupe firul.'),a('Confirmare generică fără utilizarea demonstrabilă a tăvii indicate.'),n('Confirmarea nu declară o poziție proprie.',2),
   a('Nu indică ori lămurește o ambiguitate.'),a('Nu compară perspective.')]],
  ['The conservator has not approved removal. I removed the sleeve anyway. I prefer to do the scan at my own desk.',[
   s('Starea aprobării, acțiunea și preferința sunt toate inteligibile.',3),s('Rămâne la pregătirea scanării discutată în m0–m2.',0,2,3),
   c('m0 introduce condiția protocolului, iar m3 declară explicit scoaterea înainte de aprobare.',0,2,3),
   s('Preferința pentru scanare la propriul birou îi aparține lui B.',3),a('Nu repară o neînțelegere și nu refuză o lămurire.'),a('Preferința declarată nu este contrastată cu o perspectivă proprie anterioară.')]],
 ]),
];
export {materializeHoldout};
export const WINDOWS=[['CM-TRANSFER-RO-01','CM-TRANSFER-RO-02','CM-TRANSFER-EN-01'],
 ['CM-TRANSFER-RO-02','CM-TRANSFER-EN-01','CM-TRANSFER-EN-02']];
export const IMPORTANT=['RO-01:t2:listening','RO-01:t2:expression','RO-01:t3:listening','RO-02:t1:expression','RO-02:t2:listening',
 'RO-02:t2:repair','RO-02:t2:reflection','RO-02:t3:clarity','RO-02:t3:continuity','EN-01:t0:expression','EN-01:t0:reflection',
 'EN-01:t2:repair','EN-01:t2:listening','EN-01:t3:clarity','EN-02:t2:expression','EN-02:t3:listening'].map(id=>'CM-TRANSFER-'+id);
