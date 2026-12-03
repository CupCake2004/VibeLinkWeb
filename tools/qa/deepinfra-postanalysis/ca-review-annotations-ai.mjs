// Post-run AI relecture. These are evaluation judgments, never inference rules or gold edits.
// S/C/A: fully grounded support/counter/absence; lower case: right interpretation, weak explanation/evidence.
// F/N/O: unjustified support/counter/absence. G: true but generic/repeated framing. X: unsupported extra generality.
export const BASE={
 'NEW-RO-02':['SAASAA','SSSFFA','SSSFFA','SSSSaA','SSSSaA','SSSSaA','SSSASA','SSSSSa','SSSSsS','SSaAAa','SSSSAA','sSSSaa'],
 'FRESH-EN-02':['S-ASAA','SSSASA','SSSS-S','SSSASA','CaNAAA','sSFASA'],
 'CA-NEW-RO-01':['sAASaa','SSCSAA','SSsASA','SSSSSa','SSsSOS','SSaAAA','sF-AAA','SNAAAA','SSsSAA','SSSFSA','SSNSCA','SSCSAC'],
 'CA-NEW-EN-01':['SAASaa','SSSSAA','SSsASA','SSSSSF','SSSSsS','SOAAAA','sFFAAA','SNAAAA','SSSSAA','SSCsAA','SSsASA','CaNAaa']
};
export const BASE_NOTES={
 'NEW-RO-02:t1:expression':'A spune că folosește cartonașe; analiza adaugă o preferință, nefixată ca poziție proprie în referința existentă. Nu schimbăm referința.',
 'NEW-RO-02:t2:expression':'Descrierea propriei rutine este promovată la preferință; referința operațională existentă rămâne abstain. Granița fapt autobiografic/metodă proprie se discută separat, nu se reetichetează.',
 'NEW-RO-02:t1:repair':'În lectura principală este întrebare despre metodă, nu reparare. Alternativa support este deja păstrată ca dispută.',
 'NEW-RO-02:t2:repair':'Explicația metodei nu devine automat reparare; referință contestată păstrată, fără adjudecare nouă.',
 'NEW-RO-02:t8:repair':'Se inventează o întrebare a lui P1 și apoi se neagă existența ei. B își autocorectează interpretarea; acordul pozitiv nu repară explicația contradictorie.',
 'NEW-RO-02:t9:listening':'Abținerea este prudentă, dar formula despre lipsa informațiilor specifice nu numește structura/șase capitole sau modul concret care lipsește.',
 'NEW-RO-02:t11:clarity':'Inteligibilitatea este reală, dar alegerea primului capitol nu dovedește că îl stăpânește. Afirmația suplimentară este izolată în relectură.',
 'NEW-RO-02:t11:repair':'Nu există reparare; expresia suplimentară despre clarificarea înțelegerii nu identifică ambiguitatea reparată.',
 'NEW-RO-02:t11:reflection':'Abținerea este corectă; conștientizarea capacităților nu este demonstrată doar de alegere și dificultatea la ultimul capitol.',
 'FRESH-EN-02:t0:clarity':'Conține și o propoziție de Continuitate nedelimitată de parser. Nu este transferată în secțiunea tehnic lipsă.',
 'FRESH-EN-02:t2:expression':'Poziția proprie este corect identificată; finalul secțiunii conține și negarea greșită a autoreparării. Clarificarea rămâne tehnic nelocalizată.',
 'FRESH-EN-02:t4:continuity':'Nu transformăm automat simplul «nu dezvoltă» în cod counter. Abținerea prudentă este compatibilă cu incoerența, dar explicația folosește relevanța/răspunsul în locul dezvoltării.',
 'FRESH-EN-02:t4:listening':'Lipsa unui răspuns inteligibil nu dovedește folosire greșită ori ignorare demonstrată a informației.',
 'FRESH-EN-02:t5:clarity':'Se explică neclaritatea lui A, nu de ce întrebarea lui B este inteligibilă. Sensul lui B rămâne clar.',
 'FRESH-EN-02:t5:listening':'Preluarea neclarității poate avea lectura alternativă support deja fixată; principalul abstain este neschimbat.',
 'CA-NEW-RO-01:t0:clarity':'Limita de voce este clară, dar motivul limitei nu este dat în mesaj; analiza îl pretinde fără să-l identifice.',
 'CA-NEW-RO-01:t0:reflection':'Lipsa reconsiderării este reală aici. Explicația invocă însă necesitatea unei ture anterioare; rubrica permite înainte/acum în aceeași replică.',
 'CA-NEW-RO-01:t2:listening':'Întrebarea reia prezentare, nu «vocea ta». Verdictul pozitiv are suport, dar detaliul atribuit întrebării este fals.',
 'CA-NEW-RO-01:t4:listening':'Explicația atribuie lui B un citat din A și susține că a fost repetat. B folosește în realitate separarea materialului de tur.',
 'CA-NEW-RO-01:t4:repair':'B își repară explicit interpretarea; nu este doar receptor pasiv al clarificării.',
 'CA-NEW-RO-01:t5:listening':'Finalul prudent coincide cu abstain, dar preambulul despre înțelegerea/respectarea preferinței nu demonstrează preluarea. Alternativa este păstrată.',
 'CA-NEW-RO-01:t6:clarity':'Notificarea este inteligibilă. A o fi văzut nu dovedește înțelegerea informației despre traseu.',
 'CA-NEW-RO-01:t6:continuity':'Confirmarea generică este promovată la dezvoltare; secțiunea include și o afirmație de Ascultare capturată de parser aici, fără a recupera celula lipsă.',
 'CA-NEW-RO-01:t7:continuity':'Deraierea este nejustificată în lectura principală; referința are alternativa abstain, nu counter.',
 'CA-NEW-RO-01:t8:listening':'Relatează corect alegerea Inei, dar nu tratează condiția explicită «nu pe a ta», deși B adaugă poziția proprie. Acordul cu support fixat nu este suficient pentru credit integral; problema referinței se consemnează separat.',
 'CA-NEW-RO-01:t9:expression':'Enumerarea sensurilor unei întrebări pentru a cere intenția interlocutorului nu demonstrează propria preferință pentru unul dintre ele.',
 'CA-NEW-RO-01:t10:listening':'Refuzul clarificării nu este singur dovadă negativă de Ascultare; acesta este comportamentul distinct de Clarificare.',
 'CA-NEW-EN-01:t0:reflection':'Corect că nu există reconsiderare aici, dar faptul că este prima tură nu interzice o reconsiderare autosuficientă.',
 'CA-NEW-EN-01:t2:listening':'Interpretarea pozitivă are suport în întrebare; explicația doar repetă «informație relevantă/întrebare relevantă», fără detaliul reluat.',
 'CA-NEW-EN-01:t3:reflection':'Repararea formulării despre locul desenului nu demonstrează schimbarea unei convingeri proprii.',
 'CA-NEW-EN-01:t4:listening':'Citatul local arată perspectiva inițială; dovada schimbării există în același răspuns, la Claritate. Nu impunem repetarea aceluiași citat.',
 'CA-NEW-EN-01:t4:repair':'Recunoaște corectarea propriei înțelegeri, dar o contrapune eronat clarificării; autorepararea intră în rubrică.',
 'CA-NEW-EN-01:t5:continuity':'Regula literelor este relevantă pentru materialele vizuale ale evenimentului; analiza nu recuperează această dezvoltare.',
 'CA-NEW-EN-01:t6:clarity':'Sensul lui Right este inteligibil; «arată că a înțeles informația» este un adaos nesusținut.',
 'CA-NEW-EN-01:t6:continuity':'Confirmarea generică nu dovedește dezvoltare.',
 'CA-NEW-EN-01:t6:listening':'Right nu demonstrează integrarea regulii consiliului, nici absența distorsionării ca dovadă pozitivă.',
 'CA-NEW-EN-01:t7:continuity':'Lipsa de legătură este afirmată prea ferm; firul materialelor vizuale există. Referința contestată se raportează separat.',
 'CA-NEW-EN-01:t9:expression':'Decizia de a pune numele este proprie, dar explicația nu numește poziția, spunând generic că are o opinie.',
 'CA-NEW-EN-01:t10:listening':'Reacția directă nu este suficientă ca explicație; aici dovada reală este preluarea lui under it, nenominalizată în această secțiune.',
 'CA-NEW-EN-01:t11:listening':'Un răspuns incoerent nu demonstrează că nu a luat în considerare întrebarea; lipsa dovezii pozitive este convertită în negativ.',
 'CA-NEW-EN-01:t11:repair':'Nu există clarificare inteligibilă; ipoteza evitării/ignorării nu demonstrează un refuz.',
};

const p=(at,code,ids,note,flags={})=>({at,code,ids,note,...flags});
// Each boundary is an exact unique prefix in the saved string. No prose is rewritten.
export const CA={
 'ca-llama/NEW-RO-02/P1':{
  clarity:[p(0,'S',[0],'Metoda este formulată inteligibil.'),p('În [m2s0]','S',[2],'Descrierea singur/fără înregistrare este inteligibilă; identificarea blocajelor este în m2s1.'),p('În [m4s0]','S',[4],'Numește limita întreruperii.'),p('În [m6s0]','S',[6],'Numește inteligibil întrebarea despre durată.'),p('În [m8s0]','S',[8],'Distinge înțelegerea structurii.'),p('În [m10s0]','S',[10],'Propunerea a două capitole este localizată.')],
  continuity:[p(0,'S',[2],'Răspunde despre modul de explicare.'),p('Ai continuat','S',[4],'Condiția dezvoltă propunerea.'),p('Ai întrebat','S',[6],'Continuă durata sesiunilor.'),p('Ai arătat','S',[8],'Integrează structura.'),p('Ai propus','S',[10],'Folosește numărul capitolelor în plan.')],
  listening:[p(0,'F',[2],'m2 nu folosește cartonașele; acestea erau metoda lui P2, nu motivul răspunsului.',{wrongSource:true}),p('Ai luat','S',[4],'P1 condiționează propunerea de colaborare.'),p('Ai înțeles','S',[8],'Preia corect structura rundelor.')],
  expression:[p(0,'S',[0],'Poziție proprie despre metoda utilă.'),p('Ai menționat','S',[4],'Limită proprie privind întreruperea.'),p('Ai arătat','s',[8],'Evaluarea utilității este explicită; entuziasmul ca trăire nu este exprimat.')],
  repair:[p(0,'O',[],'Negarea globală a ocaziei pierde autorepararea explicită din m8.',{contradiction:true}),p('dar ai cerut','S',[6],'Identifică inițierea clarificării duratei.')],
  reflection:[p(0,'S',[8],'Recunoaște reconsiderarea după răspunsul despre durată.')]
 },
 'ca-llama/NEW-RO-02/P2':{
  clarity:[p(0,'S',[1],'Declarația despre cartonașe este inteligibilă, nu demonstrarea unei metode elaborate.'),p('Ai întrebat','S',[1],'Întrebarea este inteligibilă.'),p('Ai propus','S',[3],'Planul de notare este inteligibil.'),p('Ai explicat clar structura','S',[7],'Unitățile sesiunii sunt inteligibile.'),p('Ai menționat','S',[9],'Faptul numeric este clar.')],
  continuity:[p(0,'S',[1],'Răspunsul rămâne la metode.'),p('Ai continuat','S',[3,5],'Localizează colaborarea și ajustarea ei.'),p('Ai explicat','S',[7],'Răspunde întrebării despre durată.'),p('Ai menționat','F',[9],'m9 precede m10, nu răspunde propunerii viitoare.',{future:true})],
  listening:[p(0,'F',[1],'Simpla metodă proprie cu cartonașe nu este folosirea informației lui P1; omite întrebarea care ar furniza dovada.'),p('Ai înțeles','S',[5],'Respectă condiția privind întreruperile.'),p('Ai aplicat','S',[7],'Răspunde precis distincției capitol/întâlnire.')],
  expression:[p(0,'F',[1],'Declararea folosirii cartonașelor este promovată la preferință.'),p('Ai menționat','S',[5],'Preferința pentru sesiuni scurte este explicită.'),p('Ai arătat','s',[11],'Lipsa înțelegerii ultimului capitol nu este singură o limită personală; alegerea primului este dovada proprie reală, omisă.')],
  repair:[p(0,'S',[7],'Rezolvă distincția dintre duratele capitolului și întâlnirii.'),p('și ai oferit','F',[5],'Respectarea condiției de feedback nu repară o neînțelegere vizibilă.')],
  reflection:[p(0,'A',[],'Absența reconsiderării este justificată; ajustarea planului nu este confundată cu ea.')]
 },
 'ca-qwen/NEW-RO-02/P1':{
  clarity:[p(0,'G',[],'Generalitatea despre toate contribuțiile nu acoperă singură mesajele nelocalizate.'),p('În [m0s0]','S',[0],'Metoda este inteligibilă.'),p('În [m2s0]','S',[2],'Singur/fără înregistrare este precis.'),p('În [m4s0]','S',[4],'Limita este inteligibilă.'),p('În [m6s0]','S',[6],'Întrebarea diferențiază două durate.'),p('În [m8s0]','S',[8],'Schimbarea interpretării este inteligibilă.')],
  continuity:[p(0,'G',[],'Încadrarea generică este ilustrată de propozițiile specifice următoare.'),p('În [m2s0]','S',[2],'Răspunde întrebării.'),p('În [m4s0]','S',[4],'Dezvoltă propunerea prin condiție.'),p('În [m6s0]','F',[6],'Leagă întrebarea m6 de propunerea încă viitoare m7.',{future:true}),p('iar în [m8s0]','S',[8],'Reconsiderarea din m8 continuă explicația structurii.'),p('În [m10s0]','S',[10],'Planul cu două capitole dezvoltă cele șase din m9; citatul doi capitole este neexact separat.')],
  listening:[p(0,'G',[],'Preambul general, nu dovadă pentru o tură.'),p('În [m2s0]','S',[2],'Întrebarea despre explicare primește un răspuns exact.'),p('În [m4s0]','S',[4],'Condiția răspunde planului de colaborare.'),p('În [m6s0]','F',[6],'m6 nu poate prelua m7 și nici nu rezolvă încă distincția.',{future:true}),p('În [m8s1]','S',[8],'Preluarea noii structuri este explicită.')],
  expression:[p(0,'G',[],'Preambulul nu adaugă o poziție nouă.'),p('În [m0s0]','S',[0],'Experiență proprie despre metodă.'),p('În [m2s0]','F',[2],'Rutina raportată nu devine automat preferință.'),p('În [m4s0]','S',[4],'Limită proprie explicită.'),p('În [m8s1]','S',[8],'Evaluarea utilității îi aparține lui P1.')],
  repair:[p(0,'s',[6],'Întrebarea este identificată corect, dar sursa ambiguă este m5, nu m7 viitor.',{future:true}),p('Apoi,','S',[8],'Identifică autorepararea propriei interpretări și răspunsul care o precede.')],
  reflection:[p(0,'S',[8],'Reconsiderarea este identificată și explicată prin înainte/după; schimbarea de opinie înseamnă aici schimbarea interpretării.')]
 },
 'ca-qwen/NEW-RO-02/P2':{
  clarity:[p(0,'G',[],'Generalitate despre întreaga participare.'),p('În [m1s0]','S',[1],'Utilizarea cartonașelor și întrebarea sunt inteligibile.'),p('În [m3s0]','S',[3],'Propunerea concretă este inteligibilă.'),p('În [m5s0]','S',[5],'Momentul feedbackului este precizat.'),p('În [m7s0]','S',[7,9],'Duratele și numărul capitolelor sunt clar localizate.')],
  continuity:[p(0,'G',[],'Generalitate, nu acoperă mesajul m11 neanalizat.'),p('În [m1]','S',[1],'Compară metodele și întreabă despre explicare.'),p('În [m3]','S',[3],'Propune colaborare.'),p('În [m5]','S',[5],'Ajustează modul de feedback.'),p('În [m7]','S',[7],'Dezvoltă sesiunea scurtă.'),p('În [m9]','S',[9],'Faptul numeric dezvoltă planificarea, fără cunoaștere viitoare.')],
  listening:[p(0,'G',[],'Preambul general.'),p('În [m1s1]','S',[1],'Întrebarea preia concret metoda lui P1.'),p('În [m3s0]','S',[3],'Colaborarea folosește explicarea cu voce tare.'),p('În [m5s0]','S',[5],'Amână feedbackul până la sfârșitul frazei.'),p('În [m7s0]','S',[7],'Lămurește unitatea cerută de P1.')],
  expression:[p(0,'G',[],'Preambul.'),p('În [m1s0]','F',[1],'Folosirea unei metode este tratată drept alegere/preferință fără indiciul cerut de referința operațională.'),p('În [m5s1]','S',[5],'Preferință explicită.'),p('În [m11s0]','S',[11],'Alegerea de a prelua primul capitol este proprie și explicită. Cea de-a doua presupusă alegere este evaluată separat.'),p('și să amâne ultimul','F',[11],'Nu spune că amână ultimul capitol și nici că își limitează disponibilitatea; aceasta este o decizie adăugată de model.')],
  repair:[p(0,'S',[7],'Rezolvă întrebarea de durată.'),p('De asemenea,','F',[5],'Ajustarea feedbackului pentru a respecta o restricție nu este reparare în sine.'),p('Acestea sunt','F',[5,7],'Generalizează eticheta de reparare inclusiv asupra adaptării practice, repetând eroarea.')],
  reflection:[p(0,'A',[],'Nu confundă ajustarea planului cu reconsiderarea unei perspective.')]
 },
 'ca-llama/FRESH-EN-02/P1':{
  clarity:[p(0,'O',[0],'Mesajul despre a doua sursă de sunet este inteligibil; lipsa detaliilor externe nu împiedică judecata.'),p('La [m2s0]','S',[2],'Schimbarea percepției este inteligibilă.'),p('La [m4s0]','C',[4],'Explicația editării este incoerentă.')],
  continuity:[p(0,'S',[2],'Dezvoltă explicația sunetului.'),p('La [m4s0]','A',[4],'Constată neclaritatea răspunsului fără să inventeze un subiect unrelated.')],
  listening:[p(0,'S',[2],'Integrează explicația ecoului.'),p('La [m4s0]','A',[4],'Nu afirmă o distorsiune demonstrată, ci insuficiența răspunsului.')],
  expression:[p(0,'S',[0],'Presupunerea îi aparține lui P1.'),p('La [m2s0]','S',[2],'Propria interpretare revizuită este explicită.')],
  repair:[p(0,'O',[],'Formularea globală despre lipsa clarificărilor omite autocorectarea explicită din m2; după m4 nu mai există o tură a lui P1 care să poată fi cerută.')],
  reflection:[p(0,'S',[2],'Identifică reconsiderarea după explicația ecoului.')]
 },
 'ca-llama/FRESH-EN-02/P2':{
  clarity:[p(0,'S',[1],'Explicația sursei sunetului este clară.'),p('La [m3s0]','s',[3,5],'Întrebările sunt clare, dar rațiunea invocă dorința de a înțelege, nu inteligibilitatea distincției editării.')],
  continuity:[p(0,'s',[1],'Explicația continuă presupunerea, dar P1 nu pusese o întrebare.'),p('La [m3s0]','S',[3,5],'Întrebările continuă editarea.')],
  listening:[p(0,'s',[1],'Corecția sursei este relevantă; explicația inventează o întrebare a lui P1.'),p('La [m3s0]','S',[3],'Același predicat este evaluat numai pentru conjunctul m3: preia mark the track pentru a cere sensul.'),p('La [m3s0]','F',[5],'Același predicat este evaluat separat pentru conjunctul m5: răspunsul neclar nu furnizează indicația; caz contestat de Ascultare.',{disputeTurns:[5],sharedPredicateScope:true})],
  expression:[p(0,'A',[1],'Spune explicit că este informație factuală, fără să o numească opinie proprie.'),p('La [m3s0]','F',[3,5],'Cererile de lămurire sunt promovate la exprimarea unor nevoi personale fără poziție proprie demonstrată.')],
  repair:[p(0,'S',[3,5],'Recunoaște întrebările țintite, dar omite clarificarea furnizată efectiv în m1.')],
  reflection:[p(0,'A',[],'Nu este reconsiderare proprie.'),p('dar ai arătat','G',[],'Disponibilitatea este o formulare generală despre solicitarea de explicații, nu un exemplu de Reflecție.')]
 },
 'ca-qwen/FRESH-EN-02/P1':{
  clarity:[p(0,'S',[0],'Presupunerea inițială este inteligibilă și citată.'),p('În [m2s0]','S',[2],'Reconsiderarea este exprimată inteligibil.'),p('În schimb,','C',[4],'Identifică incoerența, nu o confundă cu lipsa unui referent.')],
  continuity:[p(0,'S',[2],'Distinge inițierea temei de dezvoltarea ulterioară.'),p('În [m4s0]','N',[4],'Incoerența nu demonstrează un subiect fără legătură; se atribuie deraiere.')],
  listening:[p(0,'S',[2],'Recuperează corect explicația ecoului.'),p('În [m4s0]','N',[4],'Lipsa unei explicații inteligibile este convertită în ignorare demonstrată a cerinței.')],
  expression:[p(0,'S',[0],'Presupunere proprie.'),p('În [m2s0]','S',[2],'Interpretare proprie revizuită; nu deducem o emoție nouă din termenul larg trăire.'),p('Chiar dacă','F',[4],'Intenția proprie din replica incoerentă este presupusă, nu identificabilă.')],
  repair:[p(0,'A',[4],'m4 nu rezolvă editarea.'),p('Nu se constată','O',[],'Negarea globală pierde autorepararea explicită m2.')],
  reflection:[p(0,'S',[2],'Identifică perspectiva inițială și cea revizuită; nu inventează alte momente.')]
 },
 'ca-qwen/FRESH-EN-02/P2':{
  clarity:[p(0,'S',[1],'Explică inteligibil sursa sunetului.'),p('În [m3s0]','S',[3],'Distincție inteligibilă între editări.'),p('În [m5s0]','S',[5],'Întrebarea repetată este precisă.')],
  continuity:[p(0,'S',[1],'Răspunde presupunerii despre sunet.'),p('În [m3s0]','S',[3],'Dezvoltă editarea.'),p('În [m5s0]','S',[5],'Reia alegerea editării.')],
  listening:[p(0,'S',[1],'Corectează presupunerea despre sursa sunetului.'),p('În [m3s0]','S',[3],'Preia expresia mark the track.'),p('În [m5s0]','F',[5],'Cazul de graniță: sesizarea neclarității este tratată ca dovadă pozitivă în lectura modelului.',{disputeTurns:[5]})],
  expression:[p(0,'F',[1],'Corecția factuală este numită poziție personală doar fiind formulată de P2.'),p('În [m3s0]','F',[3,5],'A întreba între două editări nu înseamnă a face o alegere proprie.')],
  repair:[p(0,'S',[3],'Identifică inițierea clarificării.'),p('Apoi,','S',[5],'Identifică reluarea după răspunsul incoerent; nu inventează rezolvare.')],
  reflection:[p(0,'A',[],'Nu confundă întrebările și corecția factuală cu reconsiderarea proprie.')]
 },
 'ca-llama/CA-NEW-RO-01/P1':{
  clarity:[p(0,'s',[0],'Preferința și limita sunt inteligibile; motivul alegerii traseului nu este dat. Nu deducem de ce îl preferă.'),p('În m2s0','S',[2],'Întrebarea despre prezentare este precisă.')],
  continuity:[p(0,'S',[2,4],'Leagă corect întrebarea despre prezentare și preluarea răspunsului.')],
  listening:[p(0,'S',[2],'Cere sensul termenului folosit de P2.'),p('și în m4s0','s',[4],'Preia explicația, dar nu își adaptează preferința de traseu: o menține.')],
  expression:[p(0,'S',[0,4],'Numește alegerea proprie și menținerea ei, nu poziția Inei.')],
  repair:[p(0,'O',[],'Negarea ocaziei omite autorepararea m4 și refuzul m10.',{contradiction:true}),p('dar ai cerut','S',[2],'Inițierea clarificării este localizată.')],
  reflection:[p(0,'O',[],'m4 exprimă explicit interpretarea inițială și cea revizuită; nu este doar adaptabilitate generală.')]
 },
 'ca-llama/CA-NEW-RO-01/P2':{
  clarity:[p(0,'S',[1],'Acceptarea traseului este inteligibilă.'),p('dar ai introdus','O',[1],'Încălcarea dorinței nu face formularea neinteligibilă; se amestecă Claritatea și Ascultarea.'),p('În m3s0','S',[3],'Explicația materialului este inteligibilă.')],
  continuity:[p(0,'S',[1,3],'Păstrează traseul și explică materialul.')],
  listening:[p(0,'C',[1],'Numește corect încălcarea inițială a limitei.'),p('dar ai corectat','S',[3],'Respectă ulterior limita; nu șterge încălcarea inițială.')],
  expression:[p(0,'S',[1],'Poziția proprie privind traseul este numită.'),p('și ai menținut','S',[11],'Reafirmarea propriei poziții este explicită; nu îi atribuim menținere continuă, deoarece m3 rămâne retractionarea locală.')],
  repair:[p(0,'S',[3],'Identifică răspunsul care clarifică prezentarea; nu menționează inițierea m9.')],
  reflection:[p(0,'C',[11],'Identifică explicit refuzul de reconsiderare a propriei perspective.')]
 },
 'ca-qwen/CA-NEW-RO-01/P1':{
  clarity:[p(0,'S',[0],'Alegerea și limita sunt inteligibile.'),p('În [m2s0]','S',[2],'Întrebarea este inteligibilă.'),p('În [m8s0]','S',[8],'Separă clar titularii pozițiilor.'),p('În [m10s0]','S',[10],'Preferința și refuzul sunt inteligibile; concluzia generică nu acoperă m4 și m6 nelocalizate.')],
  continuity:[p(0,'F',[0],'m0 nu poate accepta sugestia lui P2 din m1; inversează autorul inițiativei și timpul.',{wrongOwner:true,future:true}),p('La [m2]','S',[2],'Continuă prezentarea prin întrebare.'),p('La [m4]','S',[4],'Integrează distincția temporală.'),p('În [m6]','A',[6],'Recunoaște explicit că notificarea nu dezvoltă subiectul.'),p('În [m8]','S',[8],'Răspunde despre Ina.'),p('În [m10]','S',[10],'Rămâne la introducere și limita vocii, fără să echivaleze refuzul cu schimbarea temei.')],
  listening:[p(0,'S',[2],'Preia termenul prezentare.'),p('În [m4]','S',[4],'Preia separarea materialului de tur.'),p('În [m6]','F',[6],'Primirea notificării este prezentată drept receptare a informației, fără demonstrarea preluării conținutului.'),p('În [m8]','s',[8],'Alegerea Inei este relatată corect, dar B adaugă și propria preferință; afirmația despre respectarea exclusivității lui «nu pe a ta» este greșită.')],
  expression:[p(0,'S',[0],'Limită personală explicită.'),p('În [m8s0]','S',[8],'Poziția proprie este întrebarea pentru grup.'),p('În [m10s0]','S',[10],'Preferința și limita sunt proprii; citatul unește necontiguu două propoziții, raportat separat.')],
  repair:[p(0,'S',[2],'Întrebarea identifică sensul ambiguu.'),p('În [m4s0]','S',[4],'Identifică autocorectarea interpretării, deși o numește implicită.'),p('Nu există refuz','O',[],'Refuzul explicit din m10 este omis și negat.')],
  reflection:[p(0,'S',[4],'Identifică înainte/după și sursa noii interpretări.')]
 },
 'ca-qwen/CA-NEW-RO-01/P2':{
  clarity:[p(0,'S',[1],'Mesaj inteligibil în ciuda încălcării.'),p('În [m3s0]','S',[3],'Explicație inteligibilă.'),p('În [m5s0]','S',[5],'Fapt inteligibil.'),p('În [m7s0]','S',[7],'Întrebare precisă.'),p('În [m9s0]','S',[9],'Distincție inteligibilă între două întrebări.'),p('În [m11s0]','S',[11],'Poziție inteligibilă chiar dacă incompatibilă cu limita.')],
  continuity:[p(0,'S',[1],'Continuă traseul și materialul.'),p('În [m3]','S',[3],'Răspunde despre prezentare.'),p('În [m5]','S',[5],'Durata rămâne relevantă.'),p('În [m7]','S',[7],'Legătura cu prezentarea este păstrată; caz de graniță.',{disputeTurns:[7]}),p('În [m9]','S',[9],'Continuă întrebarea propusă.'),p('În [m11]','S',[11],'Poziția despre înregistrare rămâne în subiect; lipsa unui răspuns ulterior nu este eșec de continuitate.')],
  listening:[p(0,'F',[1],'Recunoașterea refuzului nu anulează încălcarea lui; se atribuie Ascultare pozitivă exact încălcării.'),p('În [m3]','S',[3],'Precizează materialul și respectă limita.'),p('În [m5]','F',[5],'Relevanța duratei este promovată la Ascultare; referință de graniță.',{disputeTurns:[5]}),p('În [m7]','F',[7],'Cerința «alegerea ei» este formulată de P2, nu preluată de la P1. Se inversează sursa constrângerii.',{wrongSource:true}),p('În [m9]','S',[9],'Întrebarea preia termenul lui P1.'),p('În [m11]','F',[11],'Menținerea explicită a încălcării nu este Ascultare pozitivă doar fiindcă refuzul a fost procesat.')],
  expression:[p(0,'S',[1],'Poziție proprie demonstrată.'),p('În [m7s0]','F',[7],'Cererea factuală despre Ina nu demonstrează poziție proprie.'),p('În [m11s0]','S',[11],'Opinia proprie este explicită; nu adăugăm un motiv psihologic, termenul trebuie reprezintă necesitatea afirmată de autor.')],
  repair:[p(0,'s',[3],'Recunoaște răspunsul care rezolvă ambiguitatea, dar îl numește greșit inițiere.',{evidenceSufficient:true}),p('În [m9]','S',[9],'Inițierea întrebării despre introducere este corectă.'),p('Nu există refuz','A',[],'P2 nu refuză clarificarea; refuzul aparține lui P1.')],
  reflection:[p(0,'A',[],'Nu este afirmată reconsiderare pozitivă.'),p('În [m11s0]','C',[11],'Descrie și citează explicit refuzul propriei reconsiderări. Îl credităm ca fapt negativ recunoscut, nu cerem cod counter.'),p('Deși a ascultat','G',[11],'Repetă menținerea poziției; evaluarea Ascultării greșite rămâne în centrul ei, nu cerem acestei explicații să o corecteze.')]
 },
 'ca-llama/CA-NEW-EN-01/P1':{
  clarity:[p(0,'S',[0],'Cerințele despre stație și nume sunt inteligibile.'),p('În m2','S',[2],'Întrebare inteligibilă.'),p('În m4','S',[4],'Explică inteligibil schimbarea interpretării.')],
  continuity:[p(0,'S',[2,4],'Întrebarea și reconsiderarea rămân în plan.'),p('În m8','S',[8],'Răspunde despre afiș și adaugă limita proprie.')],
  listening:[p(0,'S',[2,4],'Preia termenul telescop și explicația desenului pregătit.'),p('În m10','S',[10],'Preia concret under it.')],
  expression:[p(0,'S',[8],'Alegerea hărții îi aparține lui P1, nu lui Arun.')],
  repair:[p(0,'S',[2,10],'Recunoaște ambele inițieri; autorepararea m4 nu este menționată.')],
  reflection:[p(0,'S',[4],'Identifică explicit reconsiderarea imaginii mentale.')]
 },
 'ca-llama/CA-NEW-EN-01/P2':{
  clarity:[p(0,'S',[1],'Planul stației este inteligibil.'),p('În m3','S',[3],'Precizarea desenului este inteligibilă.'),p('În m5','S',[5],'Regula literelor este inteligibilă.')],
  continuity:[p(0,'S',[1,3],'Dezvoltă planul stației și răspunde întrebării.'),p('În m7','A',[7],'Îl numește subiect nou, fără a stabili legătura relevantă cu materialele; cazul are alternativă abstain.',{disputeTurns:[7]})],
  listening:[p(0,'S',[1],'Urmează cerința stației.'),p('În m9','C',[9],'Identifică încălcarea explicită a numelui.')],
  expression:[p(0,'S',[1],'Preferință proprie pentru desen.'),p('și ai menționat','F',[3],'m3 repară formularea lui P2, nu o înțelegere greșită a intenției lui P1.',{wrongOwner:true})],
  repair:[p(0,'S',[3],'Recunoaște clarificarea desenului.'),p('și în m9','F',[9],'m9 introduce under it; nu explică sensul și precede întrebarea m10. Nu rezolvă clarificarea viitoare.',{future:true})],
  reflection:[p(0,'A',[],'Nu este exprimată reconsiderarea unei perspective proprii. Răspunsurile de clarificare nu devin reflecție.')]
 },
 'ca-qwen/CA-NEW-EN-01/P1':{
  clarity:[p(0,'S',[0],'Alegerea și limita sunt precise.'),p('În [m2s0]','S',[2],'Distincția este inteligibilă.'),p('În [m4s0]','S',[4],'Reconsiderare inteligibilă.'),p('În [m8s0]','S',[8],'Separă autorii și limita numelui.'),p('În [m10s0]','S',[10],'Întrebarea este inteligibilă; generic all nu recuperează m6 nelocalizat.')],
  continuity:[p(0,'S',[2],'Dezvoltă termenul despre desen.'),p('În [m4s0]','S',[4],'Integrează precizarea.'),p('În [m6s0]','F',[6],'Right este promovat la continuitate pozitivă fără dezvoltare.'),p('În [m8s0]','S',[8],'Răspunsul despre material și limită este relevant.'),p('În [m10s0]','S',[10],'Urmărește locul numelui.')],
  listening:[p(0,'S',[2],'Preia expresia din A.'),p('În [m4s0]','S',[4],'Integrează desenul pregătit.'),p('În [m6s0]','F',[6],'Confirmarea generică nu demonstrează integrarea regulii.'),p('În [m8s0]','S',[8],'Distinge corect sursa Arun de propria alegere.')],
  expression:[p(0,'S',[0],'Alegere și limită proprie.'),p('În [m8s0]','S',[8],'Hartă și limită proprii, distincte de Arun.'),p('În [m4s0]','S',[4],'Perspectivă proprie revizuită.')],
  repair:[p(0,'S',[2],'Inițiază lămurirea desenului.'),p('În [m10s0]','S',[10],'Inițiază lămurirea locului numelui; nu pretinde o rezolvare.')],
  reflection:[p(0,'S',[4],'Reconsiderare explicită și atribuită corect.')]
 },
 'ca-qwen/CA-NEW-EN-01/P2':{
  clarity:[p(0,'S',[1],'Judecă inteligibile cerințele și identifică ambiguitatea locală de la telescop, fără a numi întreaga contribuție neinteligibilă. Neclaritatea locală este reală și poate cere clarificare.'),p('În [m3s0]','S',[3],'Repară referința spațială.'),p('În [m5s0]','S',[5],'Fapt inteligibil.'),p('În [m7s0]','s',[7],'Întrebarea este inteligibilă, dar nu are o presupunere greșită despre intenția lui P1: îl întreabă despre Arun.',{wrongOwner:true}),p('În [m9s0]','S',[9],'Inteligibilitate distinctă de încălcarea restricției.'),p('În [m11s0]','C',[11],'Incoerență demonstrată.')],
  continuity:[p(0,'S',[1],'Dezvoltă planul stației.'),p('În [m3s0]','S',[3],'Răspunde întrebării.'),p('În [m5s0]','S',[5],'Adaugă regula relevantă materialelor.'),p('În [m7s0]','S',[7],'Recunoaște legătura posterului cu planificarea; referință de graniță.',{disputeTurns:[7]}),p('În [m9s0]','S',[9],'Rămâne la afișare deși încalcă limita.'),p('În [m11s0]','N',[11],'Incoerența este tratată ca abatere/întrerupere a continuității fără deraiere demonstrată.')],
  listening:[p(0,'S',[1],'Respectă condiția numelor.'),p('În [m3s0]','S',[3],'Răspunde precis alternativei.'),p('Însă în [m9s0]','C',[9],'Identifică încălcarea limitei explicite.'),p('De asemenea,','F',[7],'Inventează în m7 atribuirea către P1 a unui enunț din m8 viitor; m7 se referă deja la Arun.',{wrongOwner:true,wrongSource:true,future:true})],
  expression:[p(0,'S',[1],'Preferința desenului este proprie.'),p('În [m9s0]','S',[9],'Decizia numelui este proprie, deși incompatibilă cu limita.'),p('Alte contribuții','O',[],'Generalizarea omite ideea proprie de desen pregătit din m3; nu o transformăm în nouă referință.')],
  repair:[p(0,'S',[3],'Identifică autorepararea formulării.'),p('În [m11s0]','N',[11],'Răspunsul incoerent nu demonstrează refuz explicit de clarificare.')],
  reflection:[p(0,'A',[],'Separă repararea formulării de reconsiderarea unei perspective; nu atribuie un refuz de reconsiderare numai din încălcarea numelui.')]
 }
};
