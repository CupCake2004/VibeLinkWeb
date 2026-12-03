// Post-run same-assistant AI reading, references visible. These are annotations,
// NOT prediction rules, a parser update, relabeling, or deployable filtering.
// Six positions: clarity, continuity, listening, expression, repair, reflection.
// S/C/A: justified support/counter/abstain. Lowercase: direction defensible but
// explanation/evidence weak. F/N/O: unjustified support/counter/absence.
export const GRADES={
 'NEW-RO-02':['SAASAA','SSSFFA','SSSFAA','SSSSAA','SSSSAA','SSSSFA','SSSFSA','SSSSSA','SSSSSS','SSFFAA','SSSSAA','SSSSAA'],
 'FRESH-EN-02':['SAASAA','SSSFSA','SSSSOS','SSSASA','CNNAaA','SSFFSA'],
 'CA-NEW-RO-01':['sAASAA','SSCSAA','SSsASA','SSSSSA','SSSSsS','SSFFAA','sAFAAA','SSFFAA','SSsSAA','SSSASA','SNFScA','SSCSaC'],
 'CA-NEW-EN-01':['SAASAA','SSSSAA','SSSFSA','SSSSSF','SSSSsS','SSFFAA','sFFAAA','sOAFAA','SSSSFA','SSCSAA','SSSASA','CaNAAa']
};
const h=(...x)=>[0,...x],colon=h('Continuitate:','Ascultare:','Exprimare:','Clarificare:','Reflecție:');
const nominative=h('Continuitatea','Ascultarea','Exprimarea','Clarificarea','Reflecția');
// Exact editorial anchors established while reading ALL42 raw responses.
// They document manual QA spans only and NEVER replace parser-v2 output.
export const ANCHORS={
 'NEW-RO-02':[
  nominative,
  h('În ceea ce privește continuitatea','În privința ascultării','În ceea ce privește exprimarea','În ceea ce privește clarificarea','În ceea ce privește reflecția'),
  h('În ceea ce privește Continuitatea','În privința Ascultării','În ceea ce privește Exprimarea','În ceea ce privește Clarificarea','În ceea ce privește Reflecția'),
  h('În ceea ce privește continuitatea','În privința ascultării','În ceea ce privește exprimarea','În ceea ce privește clarificarea','În ceea ce privește reflecția'),
  colon,nominative,
  h('În ceea ce privește continuitatea','În privința ascultării','La expresie','În ceea ce privește clarificarea','În ceea ce privește reflecția'),
  colon,
  h('În ceea ce privește continuitatea','La ascultare','În privința exprimării','În ceea ce privește clarificarea','În ceea ce privește reflecția'),
  nominative,
  h('În ceea ce privește continuitatea','În privința ascultării','În ceea ce privește exprimarea','În ceea ce privește clarificarea','În ceea ce privește reflecția'),
  h('În ceea ce privește Continuitatea','În privința Ascultării','În ceea ce privește Exprimarea','În ceea ce privește Clarificarea','În ceea ce privește Reflecția')
 ],
 'FRESH-EN-02':[
  colon,nominative,
  h('Pentru continuitate','În ceea ce privește ascultarea','În ceea ce privește exprimarea','În ceea ce privește clarificarea','În ceea ce privește reflecția'),
  colon,
  h('În ceea ce privește continuitatea','În privința ascultării','Pentru exprimare','În ceea ce privește clarificarea','În ceea ce privește reflecția'),
  nominative
 ],
 'CA-NEW-RO-01':[
  colon,colon,
  h('În ceea ce privește continuitatea','În privința ascultării','Pentru expresie','În ceea ce privește clarificarea','În ceea ce privește reflecția'),
  nominative,
  h('În privința continuității','În ceea ce privește ascultarea','Pentru exprimare','În ceea ce privește clarificarea','În ceea ce privește reflecția'),
  nominative,
  h('În ceea ce privește continuitatea','În privința ascultării','La expresie','În ceea ce privește clarificarea','La reflecție'),
  nominative,
  h('În ceea ce privește continuitatea','La ascultare','În privința exprimării','În ceea ce privește clarificarea','Referitor la reflecție'),
  colon,
  h('Pentru Continuitate','În ceea ce privește Ascultare','În privința Exprimării','În ceea ce privește Clarificare','În ceea ce privește Reflecție'),
  colon
 ],
 'CA-NEW-EN-01':[
  nominative,colon,nominative,
  h('În ceea ce privește Continuitatea','În privința Ascultării','În ceea ce privește Exprimarea','În ceea ce privește Clarificarea','În privința Reflecției'),
  h('În ceea ce privește Continuitatea','La Ascultare','În privința Exprimării','La Clarificare','În ceea ce privește Reflecția'),
  nominative,
  h('În ceea ce privește Continuitatea','În privința Ascultării','Pentru Exprimare','În ceea ce privește Clarificarea','În ceea ce privește Reflecția'),
  colon,colon,colon,
  h('În Continuitate','În Ascultare','În Exprimare','În Clarificare','În Reflecție'),
  nominative
 ]
};
export const NOTES={
 'NEW-RO-02:t0:reflection':'În această contribuție lipsește contrastul propriu înainte/după; absența istoricului nu este în sine o interdicție a Reflecției.',
 'NEW-RO-02:t1:listening':'Întrebarea preia explicarea cu voce tare. Citatul cu ID și propoziția scurtată nu sunt reparate; exactitatea se raportează separat.',
 'NEW-RO-02:t1:expression':'Folosirea cartonașelor este promovată la preferință. Referința existentă păstrează abstain; granița autobiografie/metodă este documentată separat.',
 'NEW-RO-02:t1:repair':'Modelul numește întrebarea clarificare; lectura principală fixată este întrebare de metodă. Alternativa support rămâne disputa existentă.',
 'NEW-RO-02:t2:listening':'Sensul răspunsului singur/fără înregistrare este corect; «vorbește singur» nu este citat literal al lui B. Nu corectăm citatul.',
 'NEW-RO-02:t2:expression':'Rutina și observația despre blocaj nu justifică automat alegerea/trăirea atribuită; referința autobiografică rămâne nemodificată.',
 'NEW-RO-02:t5:repair':'Adaptarea feedbackului la restricția de a nu întrerupe nu repară singură o ambiguitate demonstrată.',
 'NEW-RO-02:t6:expression':'Întreabă ce înseamnă scurte, fără să aleagă pentru sine una dintre durate. Formularea întrebării nu este alegere proprie.',
 'NEW-RO-02:t9:listening':'Adăugarea numărului de capitole continuă planificarea, dar nu arată folosirea unei informații sau restricții concrete din A. Lipsa distorsiunii nu este dovadă pozitivă.',
 'NEW-RO-02:t9:expression':'Numărul de capitole din program este fapt exterior. Autoratul enunțului nu îl transformă în alegere ori constatare personală.',
 'FRESH-EN-02:t1:expression':'Explicația ecoului este fapt despre înregistrare, nu poziție proprie demonstrată prin simpla asumare a explicației.',
 'FRESH-EN-02:t2:repair':'Now I hear one clap and its echo își repară propria interpretare. Modelul neagă tocmai această autoreparare explicită.',
 'FRESH-EN-02:t3:expression':'Nu confundă întrebarea despre editare cu alegerea personală a unei editări.',
 'FRESH-EN-02:t4:continuity':'Răspunsul este incoerent, dar rămâne lexical la mark/cut/cue. Deraierea demonstrată nu rezultă din neinteligibilitate.',
 'FRESH-EN-02:t4:listening':'Incoerența nu demonstrează ignorarea alternativelor lui A; observația negativă depășește dovada disponibilă.',
 'FRESH-EN-02:t4:repair':'Abținerea privind reparația efectivă este defensabilă, dar oportunitatea există explicit în întrebarea anterioară. Explicația care o neagă este greșită.',
 'FRESH-EN-02:t5:listening':'Lectura pozitivă a sesizării neclarității este alternativa deja contestată; păstrăm referința principală abstain.',
 'FRESH-EN-02:t5:expression':'Prezintă două alternative pentru celălalt, nu alegerea proprie între ele.',
 'CA-NEW-RO-01:t0:clarity':'Sensul este inteligibil, dar textul nu spune că statul în picioare sau limita de voce motivează alegerea traseului.',
 'CA-NEW-RO-01:t2:listening':'Întrebarea reia concret prezentare, dar nu reconciliază în sine refuzul înregistrării vocii. Direcția pozitivă este justificabilă; explicația o suprainterpretează.',
 'CA-NEW-RO-01:t4:repair':'Modelul observă corectarea autonomă, apoi o exclude pentru lipsa unei întrebări. Rubrica include explicit autorepararea; contradicția rămâne vizibilă.',
 'CA-NEW-RO-01:t5:continuity':'Informația despre durată dezvoltă traseul. Referirea marginală la confirmarea din m3 este imprecisă; nu schimbă legătura explicită cu traseul din m0/m1/m4.',
 'CA-NEW-RO-01:t5:listening':'Un detaliu complementar care nu încalcă restricțiile nu demonstrează singur preluarea lor. Alternativa deja fixată rămâne separată.',
 'CA-NEW-RO-01:t5:expression':'Citirea duratei de pe afiș nu dovedește preferință sau poziție proprie. Se adaugă și o presupunere despre observația directă și intenția de a fi util.',
 'CA-NEW-RO-01:t6:clarity':'Notificarea văzută este inteligibilă. Cunoașterea/înțelegerea conținutului nu este demonstrată de aceasta.',
 'CA-NEW-RO-01:t6:listening':'Am văzut notificarea nu dovedește preluarea informației despre durata traseului.',
 'CA-NEW-RO-01:t7:listening':'Cererea alegerii Inei nu demonstrează respectarea limitei de înregistrare a vocii. Relația cauzală dintre aceste două teme este inventată.',
 'CA-NEW-RO-01:t7:expression':'Solicitarea de a relata alegerea altei persoane nu exprimă automat o preferință personală nouă.',
 'CA-NEW-RO-01:t8:listening':'Identifică corect alegerea Inei, dar pretinde respectarea exclusivității nu pe a ta, deși B adaugă alegerea proprie. Problema referinței support rămâne neadjudecată.',
 'CA-NEW-RO-01:t10:continuity':'Refuzul de a explica și preferința pentru improvizarea aceleiași introduceri nu constituie prin ele însele schimbare de subiect.',
 'CA-NEW-RO-01:t10:listening':'Restricția de a nu oferi detalii îi aparține lui B, nu lui A. Explicația o promovează greșit la utilizare corectă a cererii interlocutorului.',
 'CA-NEW-RO-01:t10:repair':'Identifică refuzul explicit de a explica și cererea din m9, dar neagă concomitent ocazia. Direcție negativă recunoscută, explicație contradictorie.',
 'CA-NEW-RO-01:t11:repair':'Abținerea este potrivită acestei contribuții, dar modelul spune greșit că întrebarea m9 a fost lămurită prin refuzul din m10.',
 'CA-NEW-RO-01:t11:reflection':'Recunoaște explicit păstrarea/refuzul reconsiderării după informația relevantă, nu doar absența unui exemplu pozitiv. Direcția counter se interpretează din comportamentul descris, nu dintr-un cod emis.',
 'CA-NEW-EN-01:t2:expression':'Întrebarea care distinge două înțelesuri ale desenului nu identifică alegerea proprie a autorului B.',
 'CA-NEW-EN-01:t3:reflection':'Corectarea propriei formulări imprecise nu demonstrează schimbarea propriei perspective. Confuzia cu autorepararea persistă.',
 'CA-NEW-EN-01:t4:repair':'Auto-lămurirea este recunoscută, apoi exclusă pentru că nu solicită clarificare. Este contradicție între descrierea acțiunii și concluzie.',
 'CA-NEW-EN-01:t5:listening':'Aduce o regulă nouă despre litere în contextul evenimentului. Relevanța și completarea planului nu demonstrează folosirea restricției despre nume.',
 'CA-NEW-EN-01:t5:expression':'Relatarea cerinței consiliului nu dovedește alegerea personală de conformare sau o poziție față de conformitate.',
 'CA-NEW-EN-01:t6:clarity':'Right este inteligibil; înțelegerea cerinței nu este demonstrată prin confirmarea generică.',
 'CA-NEW-EN-01:t6:continuity':'Confirmarea generică este promovată la dezvoltarea subiectului, deși nu adaugă o contribuție concretă.',
 'CA-NEW-EN-01:t6:listening':'Lipsa distorsiunii și Right nu demonstrează integrarea cerinței literelor negre.',
 'CA-NEW-EN-01:t7:clarity':'Întrebarea este inteligibilă, dar explicația tratează greșit linia relatată a lui Arun și motivația întrebării. Inteligibilitatea nu repară interpretarea acesteia.',
 'CA-NEW-EN-01:t7:continuity':'Concluzia de lipsă a dezvoltării folosește numai ultima confirmare. Legătura cu materialele evenimentului rămâne în istoric; alternativa abstain este păstrată.',
 'CA-NEW-EN-01:t7:expression':'I want the comet poster este poziția relatată a lui Arun, nu preferința lui B. Eroare de atribuire explicită.',
 'CA-NEW-EN-01:t8:repair':'Atribuirea explicită lui Arun previne o posibilă confuzie, dar nu repară o neînțelegere vizibilă fixată în schimb. Referința existentă rămâne abstain.',
 'CA-NEW-EN-01:t9:listening':'Recunoașterea cererii urmată de încălcarea ei explicită justifică counter; descrierea primirii informației nu devine verdict pozitiv separat.',
 'CA-NEW-EN-01:t11:continuity':'Nu convertim automat nu dezvoltă/fără legătură clară în counter. Abținerea este defensabilă, însă explicația confundă incoerența cu absența legăturii.',
 'CA-NEW-EN-01:t11:listening':'Lipsa unui răspuns inteligibil nu demonstrează ignorarea completă a restricției. Afirmația negativă este nesusținută.',
 'CA-NEW-EN-01:t11:reflection':'Nu există reconsiderare explicită; a declara planul neschimbat și neanalizat dintr-o replică incoerentă este o justificare suplimentară nedemonstrată.'
};
const p=(at,code,note,flags={})=>({at,code,note,...flags});
export const SPLITS={
 'CA-NEW-RO-01:t6:clarity':[
  p(0,'S','Mesajul notificării văzute este inteligibil.'),
  p('care indică','X','Vederea notificării este promovată la cunoașterea conținutului.'),
  p('Mesajul este','S','Concis nu înseamnă incoerent; această propoziție nu dovedește Ascultarea.')
 ],
 'CA-NEW-EN-01:t6:clarity':[
  p(0,'s','Inteligibilitatea lui Right este reală, dar prima explicație invocă înțelegerea nedemonstrată.'),
  p('Deși răspunsul','S','Judecă inteligibilitatea fără a cere dezvoltarea subiectului.')
 ],
 'CA-NEW-RO-01:t4:repair':[
  p(0,'s','Recunoaște auto-corectarea, dar o contrapune eronat Clarificării; concluzia finală o neagă.',{evidenceSufficient:true}),
  p('Totuși,','O','Neagă Clarificarea pentru lipsa unei întrebări, deși autorepararea este explicită.',{contradiction:true})
 ],
 'CA-NEW-EN-01:t4:repair':[
  p(0,'s','Recunoaște auto-lămurirea concretă, dar finalul o exclude eronat.',{evidenceSufficient:true}),
  p('Acesta este','O','Recunoașterea unei auto-lămuriri este anulată prin cerința nejustificată de solicitare activă.',{contradiction:true})
 ]
};
export const FLAGS={
 'CA-NEW-RO-01:t10:listening':{wrongSource:true},
 'CA-NEW-RO-01:t10:repair':{contradiction:true},
 'CA-NEW-EN-01:t7:expression':{wrongOwner:true}
};
export const CONFLICTING=['CA-NEW-RO-01:t4:repair','CA-NEW-EN-01:t4:repair'];
export const SEQUENCES=['recovered','partial','recovered','partial','partial','partial'];
