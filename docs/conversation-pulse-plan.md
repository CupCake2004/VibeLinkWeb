# Conversation Pulse — structură propusă și audit (1 octombrie 2026)

Acest document fixează o direcție de implementare, nu certifică o lansare. Stadiul
implementării locale este în `docs/conversation-pulse-local-status.md`. Nu activează
Conversation v2, jocuri sau analiza semantică. Se citește împreună cu
`home-discovery-analysis-audit.md`, `conversation-server-foundation-status.md` și
`integrated-discovery-analytics-status.md`.

## Ce există astăzi

| Zonă | Stare verificată în cod | Consecință |
| --- | --- | --- |
| Chat Home | `frontend/home/chat.script.js` folosește `chat_rooms`, query pe camere `waiting` și scrieri directe din browser. | O cameră nu este rezervată atomic; două dispozitive pot încerca aceeași cameră. Căutarea fără partener nu are un flux clar de anulare. |
| Identitatea partenerului | Numele „Partener Anonim”, indicatorul „Online” și iconița `user-secret` sunt statice în `home.html`. | Ecranul nu dovedește că partenerul chiar este prezent. Captura singură nu dovedește însă o conversație fantomă. |
| Biblioteca | Opt pachete / 64 întrebări cu ID-uri stabile; trimiterea unui prompt folosește o tranzacție și evită repetarea în cameră. | Bun punct de plecare pentru Spark, dar nu este o rundă de joc cu acceptare/răspunsuri/rezultat. |
| Acțiuni rapide | Ice Break și Mystery Box deschid biblioteca; Super Like trimite `⭐`; Detective și Reveal sunt dezactivate; Quick React trimite unul dintre cinci emoji. | Etichetele promit mai mult decât mecanica existentă. |
| Meniu „…” | Premium, AI Coach, temă, piesă, GIF, invitație, mute și block afișează doar mesaje demonstrative. Formularul de raportare doar se închide și părăsește chatul. | Acțiunile de siguranță nu trebuie prezentate drept funcționale înainte de un traseu real, verificat pe server. |
| Emoji | Picker local cu 16 opțiuni, fără categorii/căutare/variante. | Nu este o bibliotecă completă de emoji. |
| Discover Me | Șase răspunsuri auto-declarate, cu permisiuni individuale, salvate în documentul privat al proprietarului; preview-ul este demonstrativ. | Nu produce încă jocuri și nu poate fi sursă autoritativă pentru compatibilitate sau analiză. |
| Analytics | Harta cu opt centre este integrată vizual; `ANALYSIS_SOURCE_ENABLED = false`. | Nu există scoruri sau dovezi evaluate; nu se afișează valori inventate. |
| Conversation v2 | Serviciu local cu matchmaking, mesaje, lifecycle și moderare; `CONVERSATION_V2_ENABLED` implicit false. | Fundație testată unitar, dar neconectată la Home și neverificată între două conturi reale. |
| Reguli locale | `firestore.rules` permite oricărui utilizator autentificat citire/scriere pe legacy `chat_rooms` și mesajele sale. | Blocant de securitate pentru lansarea noilor runde; nu presupunem că acest fișier este identic cu regulile live fără verificare separată. |

## Decizia de produs

Un singur chat, cu un singur coordonator de activități: **Conversation Pulse**.
Experiențele apar ca panouri în interiorul camerei, nu ca aplicații sau camere paralele.
Nicio sugestie automată nu acoperă mesajele și nu pornește fără acțiunea ambilor.

1. **Spark** — întrebări din biblioteca existentă, trimise voluntar. Deck-ul de profil
   conține 5–8 ID-uri de întrebări/subiecte preferate, nu răspunsuri ascunse.
2. **Play** — primul joc real este **Answer Together**: aceeași întrebare cu opțiuni
   ambilor, alegeri private, blocare, apoi afișare simultană și „Vorbiți despre asta”.
   Nu există punctaj psihologic pentru potrivirea alegerilor.
3. **Discover** — **Guess About Me** este o rundă distinctă, introdusă după conversații
   confirmate sau la inițiativa ambilor. Poate folosi un răspuns dat în acea rundă sau
   un fapt Discovery permis și înghețat de server; nu folosește direct documentul privat
   al altui utilizator. Fără evaluare fuzzy a textului în MVP.
4. **Reveal** — acord mutual, separat pe fiecare atribut; un răspuns la joc nu dezvăluie
   automat nume, locație, fotografie ori profil. Revocarea oprește dezvăluirile viitoare.

Cele două texte de idei atașate propun mecanici diferite pentru începutul relației.
Recomandarea este Answer Together pentru prima întâlnire și Guess About Me ulterior:
nu cerem unui necunoscut să ghicească fapte despre cineva pe care nu îl cunoaște.
„Double Secret Questions” poate deveni o variantă târzie, nu mecanica de lansare.

## Interfața camerei

- **Antet:** identitate anonimă ilustrată abstract și consecvent, stare reală a sesiunii,
  timp rămas calculat de server, meniu de siguranță clar. Nu afișăm fotografia partenerului
  înaintea acordului; nu sugerăm criptare end-to-end prin iconița scut fără o astfel de
  implementare verificată.
- **Stânga:** un singur panou Pulse cu „Propune o întrebare” / „Încercați un joc” și
  cardul activ: invitație, acceptă/amână/sari, progresul rundei. „În ritmul vostru” devine
  starea acestui card, nu o judecată despre calitatea conversației.
- **Centru:** mesajele rămân primare; activitățile se afișează ca mesaje/carduri tipizate,
  fără să întrerupă compunerea. În așteptarea unui partener afișăm coadă + Anulează;
  niciun „Online” până la confirmarea perechii.
- **Dreapta:** doar fapte de sesiune confirmate (timp, mesaje, activități încheiate) și
  link către Analytics. Compatibilitatea arată numai alegeri comune dezvăluite reciproc,
  cu numărul de observații; altfel „Nu avem destule alegeri comune încă”. Fără procent
  de compatibilitate sau text psihologic din date auto-declarate.
- **Meniul „…”:** la MVP doar acțiuni realizate cap-coadă: raportare, blocare, părăsire,
  eventual mute local. Premium/AI Coach/GIF/piesă/invitație nu apar până au flux real.
- **Emoji:** picker încărcat la cerere, categorii, căutare în română/engleză, variante
  de ton când sunt suportate, navigare cu tastatura și favorite locale. Quick React rămâne
  o bandă separată de 5 reacții, nu înlocuiește biblioteca completă.

## Contractul unei runde

Toate tranzițiile sunt validate pe server și sunt idempotente. Clientul trimite
`roomId`, `activityId`, `operationId` și acțiunea, niciodată UID-ul autor sau timpul
autoritativ. Serverul verifică participantul, camera activă, blocările, expirarea,
versiunea rundei și tranziția permisă.

`proposed → accepted-by-both → collecting → locked-by-both → revealed → closed`

Ramuri explicite: `declined`, `skipped`, `expired`, `cancelled`. Un singur Pulse activ
per cameră la MVP. Răspunsurile secrete stau în documente server-only, separate de
evenimentele publice camerei. Celălalt primește doar starea „a răspuns”, nu răspunsul
ori un hash ghicibil. La reveal serverul publică un singur rezultat după ambele blocări
și acordul relevant. Evenimentele au tip, versiune de schemă, timp server, actori și
ID stabil; reîncercările nu dublează progresul sau realizările.

## Semnale pentru Analytics

Separăm trei surse: mesaje spontane, invitații/runde de joc și alegeri Discovery
auto-declarate. Jocurile pot oferi fapte observabile („două alegeri comune din trei”,
„o rundă finalizată”), nu note despre empatie, personalitate sau inteligență.
Analiza celor opt centre pornește numai din mesaje confirmate, cu proveniență,
oportunitate, dovezi atribuite și incertitudine. Un mesaj prestabilit și o reacție
emoji nu sunt tratate ca exprimare spontană. Lipsa unui dezacord sau a mesajelor
suficiente produce „date insuficiente”, nu zero. Compatibilitatea este o secțiune
descriptivă, nu unul dintre cele opt scoruri.

## Ordinea sigură de implementare

1. **P0 — siguranță și lifecycle:** inventar al regulilor live, teste în Emulator
   pentru restricționarea legacy, raportare/blocare reale, anulare căutare, două conturi
   și două taburi, recuperare după reload/offline. Nu stricăm clienții legacy înaintea
   migrării. Eliminăm din interfață acțiunile simulate și revendicările vizuale false.
2. **P1 — cutover v2 controlat:** adaptor Home → cele șapte callable-uri deja pregătite,
   App Check funcțional în mediul aprobat, prezență separată, ceas server, mesaje
   pending/sent/failed și test de regresie cu doi participanți. Flag-ul rămâne oprit
   până când aceste verificări trec.
3. **P2 — Pulse/Spark:** păstrăm catalogul cu ID-uri stabile, mutăm accesul într-un
   singur panou discret și adăugăm deck-ul de profil fără răspunsuri precompletate.
4. **P3 — Answer Together:** prima mașină de stări de joc, opțiuni predefinite,
   răspunsuri private, reveal simultan, skip și reluare. Emulator: un terț, partenerul
   înainte de reveal și un client vechi nu pot citi secretele.
5. **P4 — Discover/Reveal:** Guess About Me și permisiuni pe câmp, snapshot la începutul
   rundei, retragere, export/ștergere/dezactivare extinse; apoi compatibilitate
   descriptivă din alegeri reciproc dezvăluite.
6. **P5 — analiză:** observații deterministe separate pe tipul de eveniment, evaluator
   contextual validat pe română, agregare cu incertitudine; numai după aceea progres
   autoritativ în Analytics, Realizări și Profil.

În fiecare etapă: teste unitare + Emulator (reguli/concurență) + două conturi reale,
light/dark, desktop/mobil, offline/retry, consolă, accesibilitate și test App Check.
Deploy țintit doar pentru componentele validate; nu activăm plăți sau funcții noi
odată cu o simplă schimbare vizuală.

Surse tehnice: Firebase Transactions, Security Rules/query behavior, Callable Functions,
App Check, Realtime Database presence și Unicode Emoji data. Linkuri:

- https://firebase.google.com/docs/firestore/manage-data/transactions
- https://firebase.google.com/docs/firestore/security/rules-query
- https://firebase.google.com/docs/functions/callable
- https://firebase.google.com/docs/app-check/cloud-functions
- https://firebase.google.com/docs/database/web/offline-capabilities
- https://www.unicode.org/Public/emoji/latest/
