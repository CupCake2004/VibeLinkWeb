# Conversation Pulse — stare locală (1 octombrie 2026)

Această etapă este **locală**. Proprietarul a cerut explicit să nu se facă deploy.
`CONVERSATION_V2_ENABLED` și `CHAT_V2_UI_ENABLED` rămân false; `ANALYSIS_SOURCE_ENABLED`
rămâne false. Chatul legacy din Home este încă fluxul utilizat de aplicație.

## Pregătit în cod

- Adaptor Home v2 separat, încă neactivat: coadă/anulare, reluare după refresh,
  ceas al sesiunii bazat pe timpul serverului, mesaje confirmate, încheiere,
  raportare și blocare prin callable, plus afișarea jocului. Un eșec v2 nu cade
  automat în vechiul chat client-written.
- Spark: opt întrebări de pornire cu ID-uri stabile și text RO/EN, validate pe
  server. Prompturile sunt mesaje tipizate, distincte de mesajele spontane și nu
  cresc `messageCount` folosit pentru acoperirea Analytics.
- Answer Together: șase întrebări cu opțiuni fixe. Un singur joc activ pe sesiune;
  răspunsurile sunt în `pulse_answers` inaccesibil clientului. După două alegeri,
  serverul publică o singură rundă în `pulses`. Skip, expirare, blocare și
  încheierea sesiunii nu dezvăluie un răspuns unilateral. Retrimiterile cu
  aceeași operație nu dublează runda, mesajul ori evenimentul.
- După minimum trei runde dezvăluite, cardul de compatibilitate din adaptorul v2
  poate afișa doar o comparație descriptivă („X din Y alegeri la fel”), fără
  procent sau profil psihologic. Analytics primește `completedPulseRounds`
  separat de mesajele confirmate; niciun centru semantic nu primește scoruri.
- Exportul contului include rundele publice și **numai propriile răspunsuri**
  private. Ștergerea recursivă a sesiunii acoperă subcolecțiile. Regulile locale
  permit citirea rundelor numai participanților și interzic orice citire/scriere
  client pe răspunsurile private. Nu există încă probă în Emulator pentru reguli.
- Antetul chatului nu mai pretinde prezență în timp real ori criptare end-to-end
  prin indicatorul „Online” și pictograma scut. Meniul legacy nu mai afișează
  comenzile demonstrative. Raportarea legacy deschide un formular de suport
  precompletat, **nu** pretinde că a creat deja un raport de moderare.
- Layoutul chatului are praguri pentru ecrane înguste; nu am confirmat încă
  vizual pe dispozitiv/mobil.

## Verificare locală

- Teste unitare și de contract: potrivire concurentă, autor confirmat, blocare,
  acces terț, două răspunsuri concurente, skip, expirare, idempotentă, prompturi
  tipizate, totaluri descriptive, includerea în export/ștergere.
- Suita completă `functions/npm test`: 419 trecute, una eșuată înainte de această
  etapă (`people_search.test.js` cere literal `--search-drawer-width: 100vw`, iar
  CSS-ul actual folosește un calcul responsiv). Nu am schimbat Search.
- Verificările de sintaxă pentru modulele schimbate au trecut. Nu există
  verificare vizuală sau cu două conturi autentificate a noului flux v2, deoarece
  ambele comutatoare sunt intenționat oprite și App Check local are un blocaj
  reCAPTCHA cunoscut. Testele sursă ale regulilor **nu** înlocuiesc Emulatorul.
- Verificarea vizuală a chatului legacy a fost încercată în browserul deschis,
  dar aprobarea controlului aplicației a expirat înainte de capturarea paginii;
  aspectul desktop/mobil rămâne neconfirmat vizual.

## Blocante înainte de activare/deploy

1. Rulează testele de reguli în Firestore Emulator și scenariile cu două conturi
   reale: căutare, anulare, reluare, două taburi, blocare, raportare, răspuns
   privat înainte de reveal, expunere după reveal și export/ștergere.
2. Rezolvă App Check în mediul de test fără bypass de securitate. Publică funcțiile
   și regulile țintit, apoi activează flagul server doar după verificare.
3. Activează flagul Home într-o etapă separată, cu rollback pregătit. Nu restrânge
   regulile legacy `chat_rooms` cât clienții vechi încă le folosesc.
4. Biblioteca completă de emoji, `Guess About Me` din Discovery, consimțământul
   pentru Reveal și evaluatorul contextual Analytics rămân neimplementate.
   Blocarea directă a utilizatorului nu este disponibilă în chatul legacy;
   raportarea prin suport nu înlocuiește moderarea v2. Fluxul v2 le rezolvă doar
   după cutover. Nu considera UI-ul v2 drept lansat.
