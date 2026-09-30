# Home → Descoperă-mă → Analiză → Realizări → Profil

Data: 2026-09-26. Audit al codului local și plan de implementare. Nu au fost schimbate logica aplicației, datele utilizatorilor sau configurația publicată. Regulile de mai jos sunt cele din repository; nu s-a verificat dacă sunt identice cu regulile instalate în Firebase.

## Decizia păstrată

La cererea proprietarului analizăm întâi conversația, apoi implementăm. Interpretarea structurii cerute: trei ecrane principale — Home/conversație, noul ecran privat „Descoperă-mă” (nume provizoriu), Analiză — urmate de integrarea ecranelor existente Realizări și Profil. Doar ecranul de completare a descoperirii este nou; nu reconstruim inutil celelalte pagini.

Rămâne arhitectura hibridă convenită: măsurători deterministe + un evaluator contextual cu dovezi + agregare individuală cu acoperire și incertitudine. Fundamentele sunt în [documentul științific](conversation-analysis-scientific-foundations.md), iar cele opt centre și maparea vizuală în [propunerea v2](conversation-neural-analysis-v2.md). Nu pretindem că ansamblul este un instrument psihometric validat.

## Ce există și ce lipsește

Referințele sunt relative la rădăcina proiectului; numerele de linii descriu versiunea auditată.

| Componentă | Constatare din cod | Consecință |
|---|---|---|
| Home | `frontend/home/home.script.js:117` inițializează ChatController; există date personale, jurnal, TimeBank și prezență RTDB. Selectorul modurilor de la `:185` schimbă doar clasa vizuală. | Reutilizăm dashboardul și prezența. Modurile Blind/Open/Squad nu sunt încă moduri reale de matchmaking. |
| Sesiune | `frontend/home/chat.script.js:569` caută camere după status și durată; `:593` scrie user2 fără tranzacție. | Două cereri pot ocupa același loc. Lipsesc rezervarea atomică, anularea robustă, expirarea cozii și verificarea blocărilor în acest flux. |
| Timp | `chat.script.js:636` pornește ceasul local; `:657` scade secunde local. | Refreshul, intrarea întârziată și taburile inactive pot produce divergențe. Folosim startedAt/endsAt stabilite de server. Nu există în fluxul inspectat rezervare/debitare TimeBank la intrare. |
| Mesaje | `chat.script.js:443` salvează text/senderId/createdAt, dar absoarbe eroarea; `:453` poate acorda progres după un eșec. `:691` ascultă istoricul fără paginare. | Confirmarea persistării, retry fără duplicare și separarea istoricului de evenimentele noi trebuie făcute înaintea statisticilor. |
| Indicatori | `chat.script.js:89–95`: Heat 78, compatibilitate 85, scor 92; obiectivele și deblocările sunt fixe. | Sunt prezentare demonstrativă, nu dovezi despre conversație. Se înlocuiesc cu stări reale sau „date insuficiente”. |
| Jocuri | `chat.script.js:397–429`: acțiunile și experiențele trimit texte predefinite. | Nu există motor care validează ghicirea, numărul de încercări, rezultatul și dezvăluirea. „+20 XP” într-un mesaj nu este o tranzacție de puncte. |
| Raportare | `chat.script.js:393`: submit închide modalul și conversația. | Nu persistă raportul în acest handler. Se leagă la infrastructura existentă de raportare/blocare. |
| Acces | `firestore.rules:707–717`: camerele și mesajele permit operații oricărui cont autentificat activ. | Regulile locale nu limitează accesul la participanți și nu garantează autorul mesajului. Corecție prioritară, cu teste în emulator. |
| Confidențialitate | `home.html:214` promite end-to-end; `chat.script.js:443` trimite text lizibil în Firestore. | Promisiunea nu este susținută de această implementare. Analiza pe server presupune acces la text; E2EE real ar necesita reproiectare, de exemplu analiză pe dispozitiv. |
| Date personale | `frontend/login/script.js:680` salvează dateOfBirth în users_profile; Profile Studio salvează interese. `firestore.rules:416` permite citirea profilului de orice cont autentificat activ. | Există deja unele date, dar data nașterii și răspunsurile secrete nu trebuie să rămână în documentul public pentru mecanica de descoperire. |
| Analiză | `frontend/analytics/analytics.script.js:15,175,750`: test mode activ, fallback sintetic sub cinci conversații; selecție limitată de camere și primele 160 mesaje. | Nu oferă încă un profil individual complet bazat pe istoricul real; nu transferăm aceste scoruri direct în cele opt centre. |
| Realizări | `frontend/themes/achievement_engine.script.js` scrie users/{uid}.stats și users_profile/{uid}.achievementSummary. Realizările ascultă stats; Profilul are deja randare proprie și rezumat public. | Conexiunea există. Autoritatea și consistența trebuie corectate: incrementările locale pot pierde actualizări între dispozitive și pot fi manipulate de client. |
| Dovezi pentru premii | Emoji este numărat la alegerea în editor (`chat.script.js:503`); viteza folosește timpul randării mesajului, inclusiv istoric; închiderea salvează înainte de a marca sesiunea inactivă (`:760`). | Emoji netrimis poate conta; istoria poate părea răspuns rapid; închiderile concurente pot dubla progresul. |
| Alte dependențe | `functions/index.js:971` urmărește messages/{id}, dar Home scrie chat_rooms/{id}/messages/{id}. Există consumatori de chat în export/ștergere/lifecycle. | Trending nu primește mesajele Home prin acest trigger. Orice migrare trebuie să actualizeze consumatorii, fără a dubla procesarea vechilor colecții. |

## Contract comun propus

Păstrăm Firebase, modulele JavaScript și rendererul Three.js existente. Nu este necesar un framework nou sau câte un serviciu AI pentru fiecare centru. Începem cu un singur flux 1-la-1 și un joc verificabil; modurile suplimentare se activează când au comportament și teste reale.

Colecțiile și câmpurile de mai jos sunt propuse, nu create. Separarea documentelor este necesară: ascunderea unui câmp în UI nu împiedică citirea lui din documentul descărcat.

| Sursă | Date și autoritate |
|---|---|
| `discovery_profiles/{uid}` | Date private declarate, versiune, preferințe de joc și politica de dezvăluire per câmp. Citire numai proprietar și backend; scrieri validate. Data nașterii are o singură sursă privată, fără duplicare în profilul public. |
| `users_profile/{uid}` | Numai informații publice alese și rezumatul public al realizărilor. Câmpurile proiectate de server nu sunt editabile de client. |
| `chat_rooms/{roomId}` | Participanți, mode, schemaVersion, status, startedAt, endsAt, endedAt, endReason. Mutări de stare validate pe server. Coada nu expune conversațiile altora. |
| `chat_rooms/{roomId}/messages/{messageId}` | ID stabil pentru retry, senderId validat, kind (text/reaction/system/game), text sau payload validat, createdAt server, replyTo opțional, versiune/editare/ștergere. Evenimentele system/game nu pot fi falsificate de client. |
| Starea privată a jocului | gameId, roomId, targetUid, factId, versiunea răspunsului fixată pentru rundă, limită de încercări, expirare și rezultat. Răspunsul corect nu se află într-un document lizibil de ambii participanți. |
| Starea vizibilă a jocului | Întrebare, indicii aprobate, încercări rămase, rezultat și informația permisă la dezvăluire. Proiecție separată, produsă de backend. |
| Rezultate de analiză private | uid, roomId, versiune de algoritm/rubrică, fereastră analizată, dovezi cu messageIds, autor, acoperire, incertitudine și invalidări. Profilul grafic consumă agregate, nu Firestore mesaje direct. |
| Progres și deduplicare | Evidență server a evenimentelor procesate, stats private și rezumat public. Cheie distinctă per consumator + sourceEventId + versiune, astfel încât analiza și premiile să poată procesa același eveniment independent. |

Nu mutăm automat toate aceste date în `users/{uid}/...`: regula recursivă actuală permite proprietarului să scrie orice acolo. Trebuie restrânsă explicit pentru datele produse de server; adăugarea unei reguli restrictive paralele nu anulează un allow existent.

## Principii și algoritmi

### Conversația

- **Mașină de stări finită**: idle → queued → active → ended; anularea/expirarea sunt rezultate explicite. Rețeaua poate fi într-o stare separată de reconnecting. Ieșirea din conversație este întotdeauna posibilă; acordul celuilalt nu este o condiție.
- **Potrivire atomică**: coadă ordonată după vechime, filtre de eligibilitate/mod/durată/limbă și blocări, apoi tranzacție server care rezervă ambii utilizatori și camera. O singură înscriere activă per utilizator. Nu folosim scorurile psihologice pentru potrivire în prima versiune.
- **Timp comun**: serverul fixează limitele; clientul doar afișează timpul rămas. Expirarea se aplică și la acceptarea comenzilor, fără a depinde de viteza unui job de curățare. Rezervarea, consumul și restituirea TimeBank folosesc un registru de operații unice; politica exactă pentru deconectări trebuie definită înaintea activării debitării.
- **Mesaje confirmate și operații idempotente**: retry reutilizează ID-ul, mesajul e pending/sent/failed, premiile apar numai după evenimentul acceptat. Editarea/ștergerea invalidează analiza dependentă. Fără acces la drafturi sau taste.
- **Ture și context**: fragmentele consecutive se grupează; replyTo și tipul evenimentului separă conversația liberă de joc și sistem. Timpul dintre mesaje este interval observat, nu timpul de gândire.
- **Lifecycle**: cleanup listeners/timers la schimbarea contului și a rutei, refacere din sesiunea server la reload, paginare istoric; prezența RTDB se păstrează ca serviciu distinct.

Tranzacțiile Firestore permit rezervarea atomică. Trigger-ele pot fi livrate de mai multe ori și în altă ordine: actualizările de premii și analiză trebuie deduplicate și versionate. Surse: [tranzacții Firebase](https://firebase.google.com/docs/firestore/manage-data/transactions), [limitele trigger-elor](https://firebase.google.com/docs/functions/firestore-events#limitations).

### Descoperirea

- Utilizatorul completează doar faptele pe care dorește să le folosească: vârstă, interese, preferințe etc. Distinguem date declarate de date verificate; salvarea unei date de naștere nu verifică identitatea.
- Exemplu: persoana A permite ghicirea vârstei → backendul creează runda și fixează vârsta la momentul ei → B trimite o încercare → backendul validează participarea, runda activă și limitele → compară numărul exact → emite un singur rezultat și dezvăluie numai ce este permis. Data completă de naștere nu este trimisă lui B.
- Fapt absent sau nepermis: joc indisponibil, fără răspuns inventat. Schimbarea profilului nu schimbă retroactiv răspunsul rundei; revocarea permisiunii anulează dezvăluirile încă neefectuate.
- Vârsta se calculează calendaristic, inclusiv aniversarea; interesele folosesc ID-uri de catalog. În MVP evităm evaluarea AI a răspunsurilor libere și comparațiile fuzzy ambigue. Variantele textuale acceptate sunt explicite.
- Încercările au ID stabil, limită și validare pe server. Un hash al vârstei trimis clientului nu ascunde suficient răspunsul, deoarece variantele sunt puține.
- Dezvăluirea este o permisiune per câmp, nu o consecință automată a unui timer. Interesele deja publice nu sunt tratate ca răspunsuri secrete.

Migrarea datei de naștere trebuie să actualizeze înregistrarea/repararea profilului și consumatorul `frontend/community/community.policy.mjs`, care o folosește pentru eligibilitate. Se păstrează datele existente cu backfill verificabil înaintea eliminării câmpului public. Exportul, ștergerea contului și dezactivarea trebuie extinse pentru noile date și sesiuni.

### Analiza și realizările

- Trei module: observații deterministe; evaluator contextual unic, cu autor și dovezi; agregator per conversație/per utilizator. LSM este despre pereche, nu o notă unilaterală. Absența oportunităților produce „date insuficiente”, nu zero.
- Opt centre: claritate, continuitate, ascultare, reciprocitate, expresivitate, ritm, clarificare, reflecție. Etichete provizorii; rămân toate vizibile. Densitatea/lumina/viteza sunt mapări grafice limitate și netezite, fără controale în produs. Calitatea GPU nu modifică semnificația datelor.
- Profilul de descoperire oferă context și reguli de joc; vârsta, genul, zodia sau hobbyul nu devin probe pentru ascultare, reflecție ori inteligență. Răspunsul ghicit corect produce progres de joc; nu dovedește empatie.
- Mesajele prestabilite, evenimentele de sistem și răspunsurile constrânse de joc nu se amestecă neetichetat cu limbajul spontan. Nu optimizăm conversația ca utilizatorul să „hrănească” opt scoruri.
- Realizările consumă fapte confirmate (mesaj trimis, joc finalizat, sesiune închisă). Nu recompensăm sentimentul „pozitiv” dedus din cuvinte sau ritmul rapid ca dovadă de calitate. Se revizuiesc `vibe_master`, `lightning` și sensul `time_traveler`, al cărui text descrie TimeBank, dar chatul acordă minute conversaționale.
- Stats și rezumatul public se actualizează consecvent pe server. Realizările și Profilul citesc aceeași sursă; nu recalculăm o versiune separată în fiecare ecran. Progresul istoric client-side nu se declară retroactiv verificat.
- Furnizorul evaluatorului, procesarea textelor, retenția și validarea pe conversații românești rămân pași expliciți înainte de analiza reală. Nu sunt verificate sau activate de acest audit.

## Ordinea de implementare și criterii de acceptare

1. **Contractele comune și regulile de acces.** Participanți, mesaje, jocuri, evenimente, separare public/privat, plan de migrare. Emulator: un terț nu citește/scrie camera, autorul nu poate fi falsificat, clientul nu poate acorda premii.
2. **O conversație Home 1-la-1 funcțională.** Coada atomică, anulare, timer comun, send/retry, reload, ieșire, blocare/raportare persistată și eliminarea valorilor demonstrative. Test cu două conturi și o a treia cerere concurentă; eșecul trimiterii nu produce progres.
3. **Ecranul „Descoperă-mă” și primul joc complet în Home.** Date private, permisiuni, „ghicește vârsta”, rezultat server, dezvăluire controlată. Teste: date lipsă, aniversare, încercare repetată/concurentă, schimbare de profil și revocare; browserul partenerului nu primește răspunsul înainte de permisiune.
4. **Analiza pe evenimente reale.** Începem cu măsurători deterministe și stare insuficientă; apoi evaluator contextual verificat pe exemple adnotate, agregare și opt centre. Teste de atribuire, separarea joc/sistem, deduplicare, ștergere, lipsă de oportunități; datasetul sintetic rămâne doar în demo.
5. **Realizări și Profil.** Mutăm autoritatea acordării la backend, păstrăm definițiile/prezentările utile. Teste: trigger repetat, două dispozitive, închidere simultană, reluare după eroare; aceeași realizare și același nivel în ambele ecrane.
6. **Verificare integrată și publicare pe etape.** Export/ștergere/lifecycle incluse; verificări relevante, deploy Firebase țintit și test publicat al fiecărei etape. Nu ștergem funcții sau configurații fără legătură.

Primul livrabil de implementare este fundația sesiunii Home și contractul de descoperire, nu noua hartă de analiză. Primul traseu complet demonstrabil va fi: completează o informație → intră în conversație → ghicește → primește rezultatul verificat → aceeași realizare apare în Realizări și Profil. Analiza contextuală se adaugă numai peste mesajele deja fiabile.

## Verificarea auditului

Rulate: `node --test functions/test/analytics_engine.test.mjs functions/test/achievements_studio.test.mjs functions/test/profile_studio.test.mjs functions/test/profile_presence.test.mjs` — **38 teste trecute, 0 eșuate**. Aceste teste existente verifică modele și integrarea surselor; nu demonstrează corectitudinea matchmakingului, regulilor publicate, jocurilor sau unei sesiuni reale între două conturi. Auditul nu a făcut astfel de verificări live și nu a modificat aplicația publicată.
