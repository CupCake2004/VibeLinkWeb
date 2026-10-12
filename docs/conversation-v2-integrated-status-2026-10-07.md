# Conversație v2 — verificări integrate locale, 7 octombrie 2026

Stare: **neactivat și nepublicat**. Acest document actualizează afirmațiile istorice
din `conversation-server-foundation-status.md` și
`home-analysis-implementation-status-2026-10-05.md` despre lipsa emulatorului.
Nu schimbă contractul din `home-conversation-analysis-final-contract.md`.

## Ce s-a verificat efectiv

- Reautentificarea Firebase CLI a fost confirmată prin `firebase projects:list`:
  proiectul configurat `vibelink3-888ba` este accesibil. Verificarea de Hosting
  fără `--deploy` a comparat versiunea live cu 343 de asset-uri locale, a
  identificat 20 diferite și a păstrat 21 de fișiere remote neatinse. Nu a
  modificat Hosting.
- Un singur emulator Firestore, pe proiectul **demo-vibelink**, cu Java 24,
  a testat fluxul real Admin SDK: potrivirea a două conturi, mesajul confirmat,
  închiderea concurentă, indexul de analiză propriu, idempotenta închiderii,
  paginarea a 43 de recipise și respingerea unei pagini incomplete.
  `conversation_firestore.emulator.mjs`: 2/2 teste trecute.
- Testele cu `@firebase/rules-unit-testing` și identități simulate au verificat
  accesul participanților la cameră/mesaje, interdicția răspunsurilor Pulse și
  Guess încă ascunse, interdicția scrierilor client, izolarea indexului intern,
  respingerea unui neparticipant și a unui cont dezactivat.
  `conversation_rules.emulator.mjs`: 2/2 teste trecute. Admin SDK nu verifică
  regulile, de aceea acest al doilea test era necesar.
- Firestore Emulator a refuzat paginarea inversă după ID de document folosită
  de `analysisPage` (`FAILED_PRECONDITION: descending key scans`). Interogarea
  a fost corectată la ordine crescătoare cu `startAfter`, fără a omite un
  document de pagină. Adaptorul de teste simulează acum același cursor.
- Suita `functions`: 476/476 teste trecute. Emulatorul a fost oprit curat după
  verificări; nu rulează permanent pe laptop.

## Ce NU dovedește această verificare

- Nu s-au folosit două conturi reale, App Check real, clientul complet din
  browser, dispozitive multiple, offline/retry sau acceptanța mobil/desktop.
- Testele de reguli acoperă izolarea critică, nu fiecare cale din regulile
  proiectului ori o verificare a regulilor **publicate**.
- Nu există încă un evaluator contextual RO/EN ales, evaluat pe date adnotate
  cu acordul participanților și calibrat pe limbile/cazurile mixte. Cele opt
  centre rămân `null`. Fixture-urile și observațiile deterministe nu sunt
  dovezi pentru scoruri credibile. Alegerea anterioară a proprietarului a fost
  să aștepte evaluarea validată, nu să afișeze scoruri experimentale.
- Politica Time Bank, acceptanța App Check și criteriile de cutover din
  `home-conversation-analysis-final-contract.md` sunt încă deschise.
- `CONVERSATION_V2_ENABLED`, `CHAT_V2_UI_ENABLED` și
  `ANALYSIS_SOURCE_ENABLED` rămân `false`. Home folosește în continuare chatul
  legacy. Nici Hosting, nici funcțiile, nici regulile Firestore nu au fost
  publicate în această verificare.

## Următorul pas verificabil

1. Validăm un evaluator **local**, cu set de conversații RO/EN/mixte adnotate
   cu consimțământ, cazuri negative și abțineri; stabilim înainte criteriile de
   acceptare și raportăm rezultatele separat pe limbi.
2. Testăm două conturi reale și App Check, plus Time Bank, matching, reveal,
   retry/offline, editare/ștergere și export/ștergere cont.
3. Abia apoi facem publicare țintită, verificare post-deploy și activarea în
   etape a v2, UI-ului și sursei Analytics. Până atunci nu generăm scoruri din
   fiecare mesaj și nu pretindem compatibilitate validată.

Pentru a rerula local: pornește un singur emulator Firestore pe
`demo-vibelink` la `127.0.0.1:8080`, setează `GCLOUD_PROJECT=demo-vibelink`
și `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080` în terminalul testelor, apoi
execută `npm run test:emulator` din `functions`. Nu folosi proiectul real
pentru aceste teste. CLI-ul Firebase trebuie să aibă o sesiune validă pentru
verificări remote, însă comenzile de diagnostic nu trebuie să afișeze tokenuri.
