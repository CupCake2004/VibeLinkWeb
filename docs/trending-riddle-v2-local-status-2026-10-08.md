# Trending, ghicitoarea zilnică și acceptanța V2 — lucru local

Data: 8 octombrie 2026. **Nu s-a făcut deploy și nu s-a activat V2.** Acest
document descrie numai modificările din această continuare; păstrează starea
anterioară din `conversation-v2-integrated-status-2026-10-07.md`.

## Implementat local

- `functions/trending.logic.js`: 30 de subiecte stabile, etichete RO/EN,
  potrivire pe cuvinte/fraze normalizate și cel mult două subiecte per mesaj.
  Nu pretinde interpretare semantică.
- `functions/trending.functions.js`: trigger pe
  `chat_rooms/{roomId}/messages/{messageId}` și pe
  `conversation_sessions/{roomId}/messages/{messageId}`; numai mesaje text de la
  un participant al unei camere active/încheiate. Tranzacția deduplică per
  revizie de mesaj, cameră-subiect-zi UTC și retrage subiectele când mesajele V2
  sunt editate sau șterse. Publică numai subiecte întâlnite în cel puțin trei
  camere distincte. Nu publică fragmente de text ori identități.
- Home nu mai scrie subiecte fictive în `app_data/trending`, ignoră documentele
  vechi și afișează numai proiecția zilei curente, cu text RO/EN sigur construit
  în DOM. Regulile fac `app_data` read-only pentru client.
- Regulile legacy limitează citirea camerei active la participanți, păstrează
  căutarea camerelor `waiting`, iar mesajele nu mai pot fi falsificate de un
  neparticipant. Testul emulatorului acoperă potrivire, mesaj, prompt și final.
- `daily-riddle.logic.js` și `conversation.service.js`: ghicitoare numerică
  deterministă zilnic, răspunsul verificat în serviciul server, o încercare
  gratuită / două cu entitlement Premium activ, maximum +5 minute/zi în walletul
  server V2. Textul liber din jurnal nu mai poate chema endpointul V2 pentru
  minute. Interfața ghicitorii este conectată doar în ramura
  `CHAT_V2_UI_ENABLED`; chatul legacy live rămâne neschimbat până la cutover.
- `contextual-evaluator.mjs` este doar adaptor de candidați locali: validează
  referințe la mesaje, actor, centru și revizie; întoarce **mereu centre fără
  scor**. Nu există încă model selectat, set RO/EN adnotat ori consimțământ
  server-confirmat. Booleanul local de consimțământ nu este dovadă de produs.
- Există un pilot V2 separat: numai URL-ul **local** cu
  `?conversationV2Pilot=1` selectează interfața V2 și preview-ul factual din
  Analytics. Serverul cere în continuare App Check și un document administrativ
  `conversation_v2_pilots/{uid}` activ, cu expirare în cel mult 30 de zile;
  documentele pilot nu pot fi citite/scrise de client. Nu s-a acordat niciun UID
  și nu s-a activat producția. Documentul intră în exportul/ștergerea contului.

## Verificări

- `npm test` din `functions`: 503/503 după reviziile Trending și pilot.
- `npm run test:emulator` pe un singur Firestore Emulator local
  `demo-vibelink`: 7/7 secvențial, inclusiv tranzacția Trending. A acoperit fluxul Admin SDK cu două identități simulate
  (potrivire, reconectare, mesaje, ambele jocuri, reveal, încheiere), preview
  factual după prima conversație și reguli
  client. Emulatorul a fost oprit. Acestea **nu** sunt două conturi reale și nu
  verifică App Check real.
- Testele adapterului și Trending: 8/8, plus verificări de sintaxă.

## Ce blochează activarea/publicarea

1. Testul cu două conturi reale în browser pentru V2, App Check, offline/retry,
   editare/ștergere, cont schimbat, export/ștergere și mobil/desktop. Fluxul
   verificat anterior în browser a fost legacy.
2. Decizia de migrare a soldurilor din `home/{uid}.timeBank` client-writable.
   Cele 30 de minute inițiale rămân; solduri suplimentare vechi nu pot fi
   importate ca minute autentice fără o politică de reconciliere. Nu facem
   cutover silențios.
3. Entitlementurile Premium sunt citite de pe server, însă achizițiile rămân
   dezactivate până la Stripe Sandbox configurat și testat. Butonul `+` este
   în continuare rezervat shopului viitor, nu acordă minute.
4. Trending lexical trebuie monitorizat pentru false pozitive RO/EN, cost și
   eventuală retenție/curățare a recipiselor. Regula de minimum trei camere
   poate produce o listă goală; acesta este un rezultat onest, nu o eroare.
5. Analiza contextuală necesită model local licențiat, consimțământ confirmat,
   set adnotat orb RO/EN/mixte și atingerea pragurilor din
   `conversation-v2-acceptance-gates-2026-10-07.md`. Testele sintetice nu
   validează semantica. După prima conversație V2 se pot arăta numai fapte
   confirmate în preview; pragul obișnuit de cinci conversații nu este încă
   aplicat în această ramură, iar cele opt scoruri rămân `null` până la validare.

## Reluare pentru testul real

1. Identificați în mod sigur UID-urile celor două conturi de test, fără parole
   sau tokenuri în chat. Administratorul poate acorda fiecărui UID un document
   `conversation_v2_pilots/{uid}` cu `schemaVersion: 1`, `uid`, `enabled: true`
   și `expiresAtMs` viitor, cel mult 30 de zile. Nu există grant implicit.
2. Publicați țintit funcțiile/rulile necesare pilotului numai după revizuirea
   diff-ului și a impactului asupra proiectului curent. Păstrați
   `CONVERSATION_V2_ENABLED=false`; Hosting-ul public rămâne pe legacy.
3. Deschideți ambele conturi pe URL-ul local al aplicației cu
   `?conversationV2Pilot=1`. Testați App Check, potrivire, mesaje/retry,
   reconectare, ambele runde și reveal, încheiere/timeout, Time Bank și
   observațiile după prima conversație. Fără acest test real nu activați V2.
4. Pentru scoruri, obțineți separat consimțământul ambilor, evaluatorul local
   licențiat și setul adnotat orb RO/EN; rulați raportul din criteriile de
   acceptare. Nu transformați cele 503 teste sau conversația pilot în dovadă de
   validare semantică.

Nu activați simultan `CONVERSATION_V2_ENABLED`, `CHAT_V2_UI_ENABLED` și
`ANALYSIS_SOURCE_ENABLED` pe baza acestor teste. Funcția Trending veche
`updateTrendingOnMessage` urmărea greșit rădăcina `messages/{messageId}`;
înlăturarea ei remote trebuie tratată explicit la deployul țintit, fără a
șterge alte funcții.
