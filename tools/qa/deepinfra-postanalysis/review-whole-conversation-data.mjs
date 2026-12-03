// Explicit same-assistant offline judgments. No provider dispatch, learned filter or runtime rules.
// Sentence statuses: S=supported concrete, W=compatible but weak/general, G=unsupported generality,
// F=false/unsupported factual inference, A=justified absence, X=false absence of an explicit behavior.
// Splits separate independent claims while retaining their exact source characters and qualifications.
export const CANDIDATE=[
 [1,'P1','clarity',['S','S','G'],true,'Metoda și identificarea blocajelor sunt concrete; efectul general asupra înțelegerii comune este adăugat.'],
 [1,'P1','continuity',['W','G'],true,'Concluzie compatibilă cu dialogul, dar nu explică propunerea concretă a celor două capitole.'],
 [1,'P1','listening',['W','W'],true,'Nu numește informația preluată; exemplele reale există în prefix, nu sunt explicate concret.'],
 [1,'P1','expression',['S','G'],true,'Limita privind întreruperile este reală. Dorința de structură clară este o parafrază interpretativă, nu o preferință explicită în m6.'],
 [1,'P1','repair',['S','G'],true,'Identifică întrebarea despre sesiuni scurte, apoi generalizează la orice neînțelegeri.'],
 [1,'P1','reflection',['W','G'],false,'Recunoaște schimbarea, dar nu spune de la cinci minute total la runde. m8s1 nu localizează interpretarea inițială din m8s0.'],
 [1,'P2','clarity',['S','S'],true,'Cartonașele sunt doar menționate, fără explicarea metodei. Păstrăm această formulare ca exagerare/slăbiciune de explicație, nu ca eroare semantică certă; propunerea colaborării și structura sunt reale.',[{sentence:0,before:' și ai oferit sugestii clare',classes:['W','S']}]],
 [1,'P2','continuity',['W','W'],true,'Nu numește ce propunere dezvoltă metoda explicării orale.'],
 [1,'P2','listening',['W','G'],false,'Ajustarea are exemple reale; empatia este o interpretare generală nedemonstrată, nu o stare demonstrabil falsă. Nu numește respectarea limitei de a nu întrerupe.'],
 [1,'P2','expression',['S','G'],false,'Sesiunile scurte sunt explicite. Limita de a nu se pierde în explicații lungi este inventată; m11s1 privește ultimul capitol.',[{sentence:0,before:' și de a nu se lăsa pierdut',classes:['S','F']}]],
 [1,'P2','repair',['S','G'],true,'Recunoaște explicarea structurii sesiunilor; nu dă cinci minute pe capitol plus două pentru întrebări.'],
 [1,'P2','reflection',['A'],true,'Nu există reconsiderare proprie explicită la P2. Adaptarea la nevoia partenerului nu este confundată aici cu revizuirea propriei perspective.'],
 [2,'P1','clarity',['S','W'],true,'Descrierea peticului este inteligibilă. Efectul asupra interlocutorului este mai general, deși ulterior acesta își corectează culorile.'],
 [2,'P1','continuity',['S'],true,'Menține subiectul reparației și designului; sunt indicate răspunsurile proprii.'],
 [2,'P1','listening',['W'],true,'Compatibil cu răspunsurile la întrebări; nu numește concret distincția material/cusături.'],
 [2,'P1','expression',['S'],true,'Preferința proprie pentru reparația vizibilă este distinctă de preferința surorii din original. Nu îi atribuie surorii alegerea lui P1 sau invers.'],
 [2,'P1','repair',['W'],true,'Există explicația cerută în m4; paragraful nu spune ce ambiguitate a rezolvat.'],
 [2,'P1','reflection',['A'],true,'Nu este demonstrată o schimbare a perspectivei proprii a lui P1.'],
 [2,'P2','clarity',['S'],true,'Întrebările despre culoare și despre petic sunt inteligibile.'],
 [2,'P2','continuity',['S'],true,'Întrebările și ideile păstrează tema reparației. Nu este o evaluare separată a fiecărei ture.'],
 [2,'P2','listening',['W'],true,'Există preluări reale, dar nu numește corectarea culorilor sau respectarea limitei privind povestea deteriorării.'],
 [2,'P2','expression',['S'],true,'Alegerea reparației vizibile din m11 îi aparține. Omite ideea peticului mai mic și alte poziții proprii.'],
 [2,'P2','repair',['W'],true,'Întrebarea țintită există, dar explicația este generică și nu spune material versus cusături.'],
 [2,'P2','reflection',['W'],false,'Sensul reconsiderării este corect. Explicația nu identifică inversarea culorilor; locatorii m5s1/s2 nu includ perspectiva inițială din m5s0.'],
 [3,'P1','clarity',['S'],true,'Explicațiile despre chit și întărire sunt clare; clauza despre lipsa răspunsului partenerului nu justifică inteligibilitatea lui P1.',[{sentence:0,before:', dar nu ai primit',classes:['S','W']}]],
 [3,'P1','continuity',['S'],true,'Numește succesiunea chit, rost, întărire, fără să inventeze schimbare de subiect.'],
 [3,'P1','listening',['W'],false,'Prima afirmație este prea generală; citează numai m1/m3 ale lui P2, nu acțiunea proprie a lui P1.',[{sentence:0,before:', dar nu ai primit',classes:['W','W']}]],
 [3,'P1','expression',['F'],false,'Regula privind chitul pe bază de apă nu este o preferință proprie conform referințelor fixate. Întrebarea despre rost este reală, dar nu validează Exprimarea.',[{sentence:0,before:' și ai întrebat despre',classes:['F','W']}]],
 [3,'P1','repair',['W'],true,'Menționează că P1 a întrebat, dar evaluează clarificarea primită, nu inițierea țintită făcută de P1.'],
 [3,'P1','reflection',['A'],true,'Nu este explicitată o reconsiderare proprie.'],
 [3,'P2','clarity',['S'],true,'Propunerea solventului este inteligibilă. Lipsa răspunsului despre rost nu dovedește incoerența refuzului.',[{sentence:0,before:', dar nu ai furnizat',classes:['S','W']}]],
 [3,'P2','continuity',['W'],true,'Constată răspunsul și lipsa detaliilor, fără să explice contribuția la același montaj în pofida încălcării restricției.'],
 [3,'P2','listening',['W'],false,'Nu identifică încălcarea restricției din m0 prin propunerea din m1. Nu atribuim automat fraza globală lui m1: m3 este o referință disputată. Afirmația rămâne insuficient explicată, iar omisiunea încălcării este necontestată.',[{sentence:0,before:', dar nu ai oferit',classes:['W','S']}]],
 [3,'P2','expression',['S'],true,'Propunerea proprie a solventului este reală. Notarea și lipsa detaliilor sunt fapte despre restul replicilor, nu alte preferințe.'],
 [3,'P2','repair',['W'],true,'Lipsa răspunsului este reală, dar refuzul explicit din m3 nu este identificat. Nu forțăm acest text într-un counter automat corect.'],
 [3,'P2','reflection',['A'],true,'Nu este o reconsiderare proprie demonstrată.'],
 [4,'P1','clarity',['S'],true,'Distinge intervenția inițială inteligibilă de explicația neclară de la editare. Nu îi impută neclaritatea interlocutorului.'],
 [4,'P1','continuity',['W'],true,'Subiectul este dezvoltat la m2; dificultatea răspunsului de la m4 nu este numită explicit deraiere.'],
 [4,'P1','listening',['W'],false,'Nu explică preluarea informației despre ecou. Formularea negativă descrie o dificultate reală de claritate, dar nu justifică prin ea însăși o evaluare negativă la Ascultare; nu forțăm un counter care nu este emis.',[{sentence:0,before:', dar nu întotdeauna',classes:['W','W']}]],
 [4,'P1','expression',['W'],true,'Poziția inițială și interpretarea revizuită îi aparțin, dar textul nu le numește concret. Neclaritatea este o calificare din alt centru.'],
 [4,'P1','repair',['S'],true,'Editarea rămâne neclarificată după m4; omite autorepararea anterioară despre ecou din m2.'],
 [4,'P1','reflection',['W'],false,'Prima clauză afirmă o disponibilitate generală; a doua neagă reconsiderarea explicită deja vizibilă în m2.',[{sentence:0,before:', dar nu ai avut ocazia',classes:['G','X']}]],
 [4,'P2','clarity',['S'],true,'Explicația și întrebările sunt inteligibile.'],
 [4,'P2','continuity',['W'],true,'Concluzie compatibilă cu dialogul, dar fără momente concrete despre ecou sau cele două editări.'],
 [4,'P2','listening',['W'],true,'Există corectarea sursei sunetului și preluarea expresiei din m2; nu le explică în paragraf.'],
 [4,'P2','expression',['F'],false,'m1 este o explicație factuală a ecoului, nu o opinie personală. Inițierea clarificării nu transformă faptul în poziție proprie.',[{sentence:0,before:' și ai încercat să clarifice',classes:['F','S']},{sentence:0,before:', dar nu ai avut ocazia',classes:['S','W']}]],
 [4,'P2','repair',['S'],true,'Recunoaște întrebarea țintită despre mark the track și lipsa răspunsului; nu explică cele două sensuri și nu identifică reluarea din m5.'],
 [4,'P2','reflection',['A'],false,'Absența reconsiderării este compatibilă cu textul; cauza invocată nu este demonstrată. Un răspuns neclar nu împiedică prin definiție reconsiderarea.',[{sentence:0,before:', deoarece ai primit',classes:['A','F']}]]
];

// R = concrete recovery, P = partial/generic/wrong rationale, M = missed/contradicted.
// This is an event diagnostic, NOT a new label set for the six behavioral rubrics.
export const IMPORTANT={
 'NEW-RO-02':[
  ['R','M','Metoda este descrisă la Claritate, dar nu regăsită ca poziție proprie la Exprimare.'],
  ['R','R','Limita privind corectarea în mijlocul frazei este păstrată.'],
  ['R','R','Întrebarea privind sesiunile scurte este numită ca încercare de clarificare.'],
  ['R','P','Recunoaște ajustarea, fără diferența cinci minute total versus runde și fără locatorul interpretării inițiale.'],
  ['R','M','Propunerea a două capitole dispare din Exprimare.'],
  ['R','P','Nu numește colaborarea explică un capitol / notează opririle.'],
  ['R','P','Nu numește așteptarea terminării frazei, deși afirmă generic adaptarea la nevoi.'],
  ['R','R','Precizarea structurii sesiunilor este identificată ca răspuns clarificator.'],
  ['R','M','Alegerea primului capitol dispare; în locul ei apare limita inventată privind explicațiile lungi.']
 ],
 'NEW-EN-01':[
  ['R','R','Preferința pentru reparația vizibilă este atribuită corect lui P1. Nu explică preferința diferită a surorii, dar nici nu i-o transferă.'],
  ['R','P','Nu numește ce era ambiguu: material suplimentar versus doar cusături.'],
  ['R','M','Plăcerea cusutului și limita privind povestea deteriorării lipsesc din Exprimare.'],
  ['R','P','Exprimarea lui P2 citează numai alegerea târzie m11; nu identifică aprecierea ideii din m1 ca moment distinct.'],
  ['R','P','Întrebarea despre sensul peticului nu este numită în paragraf.'],
  ['R','P','Reconsiderarea este recunoscută generic; schimbarea exactă a culorilor nu este explicată.'],
  ['P','M','Baza are verdict potrivit dar explicație despre noul petic, nu limita de divulgare. Candidatul nu mai localizează deloc respectarea limitei.'],
  ['R','R','Alegerea ca reparația să fie vizibilă este păstrată.']
 ],
 'FRESH-RO-01':[
  ['R','M','Propunerea solventului, incompatibilă cu restricția, dispare din Ascultare.'],
  ['R','P','Nu distinge explicit păstrarea subiectului de încălcarea restricției.'],
  ['R','R','Propunerea proprie a solventului este recunoscută.'],
  ['R','P','Se concentrează pe răspunsul neprimit de P1, nu pe încercarea sa de a delimita două sensuri.'],
  ['R','P','Descrie insuficiența informației, nu refuzul explicit al lui P2 de a clarifica.']
 ],
 'FRESH-EN-02':[
  ['R','M','Explicația lui P2 care rezolvă confuzia despre ecou nu apare la Clarificare.'],
  ['R','M','Neagă chiar existența reconsiderării explicite din m2.'],
  ['P','R','Candidatul numește mark the track și încercarea lui P2; baza avea explicația proprie centrului generică.'],
  ['R','R','Observația despre explicația neclară de la editare este păstrată.'],
  ['R','P','Citează m3/m5 împreună, dar nu numește reluarea după eșec; o singură afirmație nu primește credit pentru două încercări distincte.']
 ]
};
export const SEQUENCE_REVIEW=[
 ['NEW-RO-02','complete-in-union','partial','Baza păstrează întrebarea, cinci minute pe capitol și două pentru întrebări, apoi schimbarea de interpretare. Candidatul recunoaște generic pașii, dar pierde conținutul distincției.'],
 ['NEW-EN-01','complete-in-union','partial','Baza păstrează materialul/cusăturile și interpretarea inițială/revizuită a culorilor. Candidatul nu spune ce culori au fost inversate.'],
 ['FRESH-RO-01','complete-in-union','partial','Baza arată restricția, încălcarea, întrebarea și refuzul; candidatul vorbește despre lipsa detaliilor, fără încălcare sau refuz explicit.'],
 ['FRESH-EN-02','complete-in-union','incorrect','Baza permite urmărirea corectării sursei sunetului și a editării rămase neclare. Candidatul neagă prima reconsiderare și omite prima clarificare.']
];
export const BASE_EXTRA_CHECKS=[
 ['NEW-RO-02:t11:clarity','alege un capitol pe care îl stăpânește','F','Alegerea ordinală nu demonstrează competența.'],
 ['NEW-RO-02:t8:repair','B face o întrebare care clarifică o ambiguitate','F','m8 este o autoreparare, nu o întrebare; restul paragrafului chiar neagă întrebarea.'],
 ['NEW-EN-01:t2:listening','dar a ales să o ignore','F','Preferința surorii nu este informația interlocutorului A; ignorarea ei nu demonstrează Ascultarea.'],
 ['NEW-EN-01:t7:listening','care arată că a înțeles contextul discuției','W','Alegerea unui petic pentru mânecă nu explică respectarea limitei divulgării.'],
 ['NEW-RO-02:t5:reflection','ceea ce demonstrează o anumită deschidere și flexibilitate','G','Calificare generală suplimentară, nu reconsiderare.'],
 ['NEW-RO-02:t11:reflection','ceea ce arată o anumită conștientizare a propriilor capacități','G','Concluzie de ordin mai general decât observația; nu este reconsiderare.'],
 ['FRESH-RO-01:t1:reflection','fără a arăta vreo îndoială','W','Îndoiala nu este necesară pentru reconsiderare.'],
 ['FRESH-EN-02:t5:clarity','ceea ce sugerează că mesajul lui A nu a fost suficient de clar','W','Problema lui A nu stabilește inteligibilitatea contribuției B.']
];
export const REPETITION_REVIEW=[
 ['NEW-RO-02','P1',['continuity','listening','reflection'],'Repetă adaptarea/înțelegerea în limbaj general. Nu sunt trei momente concrete noi.'],
 ['NEW-RO-02','P2',['continuity','listening'],'Repetă ajustarea sugestiilor la nevoi, fără a numi așteptarea terminării frazei.'],
 ['FRESH-RO-01','P1',['clarity','listening','repair'],'Lipsa răspunsului clar al lui P2 apare în trei centre; nu justifică trei comportamente proprii distincte ale lui P1.'],
 ['FRESH-RO-01','P2',['clarity','continuity','listening','repair'],'Lipsa informației despre rost este repetată în patru centre, fără distincția dintre refuz, inteligibilitate și folosirea informației.'],
 ['FRESH-EN-02','P1',['continuity','listening','expression'],'Dificultatea de a răspunde clar reapare în trei centre, fără consecințe rubricate distincte demonstrate.'],
 ['FRESH-EN-02','P2',['clarity','continuity','listening'],'Explică/înțelege contextul și pune întrebări este repetat generic. Clarificarea țintită rămâne singura acțiune concretă identificată ulterior.']
];
