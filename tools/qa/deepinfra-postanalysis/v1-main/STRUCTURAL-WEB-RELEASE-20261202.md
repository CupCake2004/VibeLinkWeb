# VibeLink — chat E2EE și rezumat structural pe web

Stare după încercarea de publicare din 2 decembrie 2026: manifestul de
mai jos este retras pentru Hosting. Au fost actualizate numai două dintre
funcțiile existente. Home nu a fost publicat, iar ambele controale de
acces rămân închise. Vezi [reconcilierea și manifestul corectat](STRUCTURAL-WEB-HOME-FIX-20261202.md).

## Pachetul exact

- Proiect `vibelink3-888ba`, Hosting activ auditat `737e9c1edbc44d56`.
  Baza s-a schimbat față de pachetul precedent; cele 421 de fișiere ale
  noii baze și configurația ei sunt inventariate în `hosting-base.json`.
- Artefact `output/private-evaluation/2026-11-30-analytics-v1-production-pilot/structural-web-release-WznL2Z`.
  SHA-256 manifest `4338f5216fa37858dbced4e606220e4b14516e676fdaf85291ba5647f19a5f0b`.
- Hosting: o singură modificare (`home/home.script.js`, import și apel la
  inițializare), 25 adăugări explicite, zero ștergeri. Configurația Hosting
  nu se schimbă. Se păstrează celelalte 420 de fișiere ale bazei, inclusiv
  Analytics-ul publicat. `overlay/` nu include fișiere de test, replay,
  evaluatoare sau worker de model. Workerul SQLite face parte din E2EE.
- Firebase: un singur export nou, `conversationStructuralWebV1`; șase
  actualizări țintite în `us-central1`, codebase existent `default`:
  `sendConversationE2eeEnvelopePilot`, `startConversationE2eePilot`,
  `startConversationV2`, `resumeConversationV2`, `cancelConversationV2`,
  `endConversationV2`. Dependențele se instalează izolat; Node a încărcat
  toate cele șapte exporturi callable și SDK OpenE2EE. Nu se publică reguli,
  reguli IAM manuale, secrete, alte funcții sau întregul repo.

## Rezultat local

Browserul a încărcat adaptorul Home și fișierele pachetului, cu Chrome,
SDK OpenE2EE, OPFS, WebCrypto și IndexedDB reale. Firebase Auth, transportul
și Firestore au fost simulate local; aceasta nu este o verificare a
App Check sau a timpilor în cloud. Verificarea a apelat handlerul callable
exact din pachet și cititorul Analytics cu bytes potriviți cu Hosting live.
Pentru Home se verifică adaptorul montat pe o structură minimă și un diff
exact al intrării reale; nu s-a încărcat aplicația autentificată live.

| Verificare | Rezultat |
|---|---|
| Izolarea chatului | Perechea fictivă a primit o singură cameră, separată de coada unui client vechi. Contul neaprobat a păstrat Home-ul obișnuit. |
| Trimitere | 3 pachete criptate, fără text clar în transport. Bula locală a fost adăugată în 4, 1 și 2 ms și a fost vizibilă înainte de confirmare. Cu 750 ms de întârziere artificială, confirmările au venit la 1297, 1021 și 950 ms. Nu sunt timpi Firebase reali. |
| Apeluri inutile | Zero apeluri suplimentare de reluare din cele trei trimiteri. Actualizarea contorului anti-abuz nu declanșează reluare. Trei citiri independente din autorizarea existentă pot rula în paralel, fără a elimina controale. |
| Finalizare | Expeditorul a încheiat, celălalt participant a primit starea încheiată; fără pachete de mesaje rămase în camera local-simulată. După reload, cititorul a recuperat rezumatul propriu: 2 ture la unul și 1 la celălalt, din aceleași 3 ture. Nu se afișează procent la o singură conversație. |
| Oprire și erori | Serverul a refuzat transportul pentru camera izolată când controlul a fost oprit. Un mesaj neconfirmat nu se retrimite automat și nu intră în rezumat. Dacă lipsesc mesaje la încheiere, scriitorul marchează `unavailable`, nu calculează dintr-un transcript parțial. |

Rezultatul Chrome este `web-browser-verification.json` din artefact.
Au trecut **43/43** teste de regresie din arhivă și **7/7** teste pentru
afișare imediată și controlul Analytics V1. Nu s-au făcut apeluri la modele.

## Planul inițial — păstrat ca istoric, nu se execută pe manifestul retras

1. Reconfirmă hashurile, baza Hosting, starea Firebase și faptul că ambele
   controale sunt închise. Publică numai cele șapte ținte din backendul
   izolat și verifică funcțiile active, protecțiile și absența accesului.
2. Suprapune numai cele 26 de fișiere enumerate în manifest peste o clonă
   a bazei încă active. Verifică inventarul final de 446 fișiere și
   configurația identică înainte de publicare. Nu schimba accesul la pasul
   acesta. Dacă baza live a avansat, oprește înainte de a o suprascrie.
3. Pentru proba live, aprobă separat doi participanți sintetici eligibili
   pentru V2/E2EE, fără cameră activă și cu suficiente minute rămase din
   granturile existente. Alege o fereastră limitată și o singură cameră
   fictivă, 15 minute. Control server administrativ:
   `conversation_structural_web/v1` cu `schemaVersion:1`, `enabled:true`,
   `scopeId` nou, `participants:[uid1,uid2]`, `expiresAtMs`. `roomId` nu
   se preîncarcă: tranzacția de potrivire îl scrie o singură dată. Flagul
   din repo rămâne oprit; flagul din overlay și `?structuralChat=1` nu
   acordă acces în lipsa aprobării serverului.
4. Cu accesul limitat la pereche, măsoară separat apariția bulei, confirmarea
   serverului și recepția de către celălalt participant. Compară primul
   mesaj cu următoarele. Verifică Auth și App Check reale, izolarea,
   finalizarea, rezumatele după reload și reținerea datelor, fără export de
   text sau tokenuri. Încheie și confirmă camera cât timp fereastra este
   activă, apoi închide controlul; `enabled:false` blochează mesajele noi
   din camera izolată. Nu prelungești granturile automat. Analytics V1
   rămâne închis pe durata acestei probe.

Acest pachet nu reconstruiește rezumate vechi și nu mută date din localhost.
Formulele, Omega, scorurile semantice și stocarea intervalelor rămân
neschimbate. Verificarea `3/3` cu rezumate reale este separată de prima
conversație pe site.
