# Conversație v2 — fundație locală, 28 septembrie 2026

Această etapă nu este o migrare a chatului în producție. Nu s-au publicat Hosting,
funcții sau reguli. Home folosește în continuare `chat_rooms`; defectele de
autorizare ale colecției vechi nu sunt rezolvate prin adăugarea colecției v2.
`CONVERSATION_V2_ENABLED` are valoarea implicită **false**. Nu o activa înainte
de verificarea în emulator, stabilirea Time Bank și acceptanța cu două conturi.

## Implementat local

- `conversation.logic.js`: validări pentru UID/ID, durate 15/30/45 minute,
  mesaje text de maximum 2.000 unități UTF-16, restricțiile contului și proiecția camerei.
- `conversation.service.js`: rezervare per utilizator, potrivire tranzacțională,
  reluare, anulare, expirare, trimitere idempotentă, închidere, blocare și raportare.
- `conversation.functions.js`: șase callables exportate din `index.js`, actor
  exclusiv din autentificare, App Check obligatoriu, activare dezactivată implicit.
- Regulile locale v2 permit citirea rezervării numai proprietarului, iar a
  camerelor/mesajelor/evenimentelor numai participanților. Scrierile, pool-urile
  și recipisele de moderare sunt inaccesibile clienților. Aceste reguli nu au fost
  încă rulate în emulator și nu au fost publicate.
- Dezactivarea/solicitarea ștergerii închide și rezervarea v2, prin calea administrativă
  existentă. Exportul include mesaje, evenimente, cereri, rezervarea, coada proprie,
  raportările proprii și numai recipisele de moderare ale proprietarului.
- Ștergerea definitivă include documentul de rezervare cu toate cererile lui,
  intrările exacte din cele trei pool-uri, raportările în care contul apare și
  ștergerea recursivă a sesiunilor v2 la care a participat. Aceasta înseamnă că și
  arhiva comună v2 dispare pentru celălalt participant. Nu s-au șters date reale.
  Politica de retenție/moderare trebuie revizuită înainte de lansare.
- Dacă o arhivă închisă a dispărut prin ștergerea contului partenerului,
  `resume` golește referința învechită; utilizatorul rămas poate porni altă căutare.

## Contract și date

| Endpoint | Intrare client | Rezultat |
| --- | --- | --- |
| `startConversationV2` | `requestId`, `durationMinutes`, mod `anonymous` opțional | coadă/cameră/stare terminală, ceas server |
| `resumeConversationV2` | fără UID client | rezervarea actuală și camera, dacă există |
| `cancelConversationV2` | `requestId` | anulează doar căutarea respectivă; nu închide o căutare nouă |
| `sendConversationMessageV2` | `roomId`, `messageId`, `text`, tip `text` opțional | mesaj confirmat ori refuz de sesiune închisă |
| `endConversationV2` | `roomId` | închidere idempotentă |
| `moderateConversationV2` | `roomId`, `operationId`, `block`/`report`; motiv pentru report | confirmare persistentă, fără duplicate |

UID, autorul mesajului, numărul de mesaje și timpii se decid pe server. Durata și
începutul camerei sunt comune celor doi participanți. Clientul trebuie să derive
ceasul afișat din `serverNowMs` și `endsAtMs`, nu dintr-un timer nou la reconectare.
Un mesaj retrimis trebuie să păstreze **același** `messageId`. O operație nouă
primește alt ID; același ID cu alt conținut este refuzat. La erori interne nu se
returnează conținutul mesajelor sau alte detalii private.

Datele sunt separate de colecțiile vechi:

```text
conversation_memberships/{uid}
  requests/{requestId}        istoric al operațiilor; nu numai ultima căutare
conversation_match_pools/{15|30|45}
  members/{uid}              rezervare cu lease de 120 secunde
conversation_sessions/{roomId}
  messages/{hash(uid)}_{messageId}
  events/session_started
  events/message_{messageKey}
  events/session_ended
  moderation/{hash(uid)}_{operationId}
conversation_reports/{hash(uid:roomId:operationId)}
user_blocks/{hash(uid:partnerUid)}
```

Documentul de pool este citit și actualizat în aceeași tranzacție, pentru ca două
sosiri care văd inițial coada goală să nu rămână separat în așteptare. Documentul
de rezervare serializază operațiile concurente ale aceluiași utilizator. Cererile
terminale se păstrează separat: o reîncercare a cererii A nu trebuie să o reactiveze
după ce o cerere ulterioară B s-a închis. Anularea sosită înaintea pornirii păstrează
și ea o recipisă. Toate citirile preced scrierile în tranzacțiile serviciului.

Mesajul și evenimentul atribuit autorului sunt scrise împreună. Retrimiterea unui
mesaj deja confirmat este recunoscută și după închiderea camerei, fără a scrie un
nou mesaj/eveniment sau a acorda progres. Închiderea nu suprascrie o rezervare care
indică deja o cameră mai nouă. Limitarea este de 120 mesaje noi/utilizator/minut;
reîncercările confirmate nu consumă din nou limita.

Nu se citesc răspunsurile Discovery și nu există jocuri, evaluator AI, XP sau
realizări v2 în această etapă. Evenimentele nu sunt încă folosite de Analytics.

## Verificări efectuate

- 23 teste comportamentale pentru serviciu și 5 teste pentru contractul callables/
  surse: 28/28 trec. Acoperă concurență, două ferestre, durate separate, anulări
  întârziate, istoric de cereri, expirare, blocări în ambele direcții, acces al unui
  neparticipant, autor falsificat, retry, limitare, moderare și restricția contului.
- Adaptorul `conversation-firestore.cjs` este în memorie și simulează conflicte,
  reîncercări, interdicția citirilor după scrieri și câmpurile `undefined`.
  **Nu este emulatorul Firestore și nu dovedește semantica reală de locking/reguli.**
- Verificări de sintaxă pentru modulele modificate și încărcarea reală a
  `functions/index.js`: cele șase exporturi v2 sunt funcții.
- Setul relevant Discovery/conversație/catalog/Analytics/Realizări/Profil:
  86/86 teste trec.
- Suita existentă completă: 397 teste, 396 trec. Singurul eșec rămas este
  `people_search.test.js:55`, o aserțiune CSS care cere `--search-drawer-width:100vw`
  în `frontend/search/search.style.css`, deja modificat înaintea acestei etape.
  Nu am schimbat acel CSS sau testul pentru a ascunde eșecul.

## Limite și ordinea de continuare

1. Discovery cu autentificare reală este blocat local de
   `appCheck/recaptcha-error`. Trebuie o configurație de dezvoltare App Check validă
   și conturi de test aprobate, fără dezactivarea verificării sau secrete în chat.
   Nu s-au verificat salvări reale sau izolarea între două conturi în producție.
2. Instalarea/rularea emulatorului și testarea regulilor, tranzacțiilor Admin reale,
   query-urilor și exportului/ștergerii, pe un proiect demonstrativ. Mediul găsit nu
   avea Firebase CLI sau emulator Firestore; Java detectat era versiunea 8.
3. Matching este deliberat un MVP: scanează maximum 30 candidați, are un singur
   document de serializare per durată, fără shard-uri, worker de expirare sau
   garanție de fairness într-o coadă mare dominată de persoane blocate. Lease-urile
   expirate sunt curățate la operații. Testele reale de contention și cursele între
   blocările vechi client-side și matching rămân obligatorii.
4. Stabilirea politicii Time Bank: rezervare/debitare, anulare, durată consumată,
   reconectare și eventuale restituiri. Serviciul **nu debitează** Time Bank; de
   aceea nu trebuie activat ca înlocuitor de producție.
5. Adaptor frontend v2 pentru Home/chat, listener propriu, mesaje cu ID stabil,
   clock offset, reconectare și heartbeat de lease; comenzi server pentru
   întrebările catalogului și migrarea istoricului. Nu încărca două motoare de chat.
6. Test între două conturi, offline/retry, dispozitive diferite, anulare și
   retragerea contului. Abia apoi publicare țintită, activare și închiderea accesului
   larg al `chat_rooms` după migrare, fără a strica clienții încă vechi.
7. Motor de ghicire cu snapshot privat și retragerea permisiunilor; ulterior
   observații deterministe, evaluator contextual, agregare cu incertitudine și
   realizări server-side. Nu folosi totalurile vechi ale clientului ca dovezi v2.

Documentație primară folosită pentru implementare:
[tranzacții Firestore](https://firebase.google.com/docs/firestore/manage-data/transactions),
[callables](https://firebase.google.com/docs/functions/callable),
[emulator Firestore](https://firebase.google.com/docs/emulator-suite/connect_firestore).

## Fișiere schimbate în această etapă

Funcționalitate: `functions/conversation.logic.js`, `functions/conversation.service.js`,
`functions/conversation.functions.js`, `functions/index.js`,
`functions/account_lifecycle.functions.js`, `functions/account_deletion.functions.js`,
`firestore.rules`, `frontend/discovery/discovery.session.mjs`,
`frontend/discovery/discovery.model.mjs`, `frontend/discovery/discovery.script.js`,
`frontend/app/app.script.js`, `frontend/app/app.html`.

Teste/instrumente: `functions/test/conversation_service.test.js`,
`functions/test/conversation_contract.test.js`,
`functions/test/fixtures/conversation-firestore.cjs`,
`functions/test/discovery_session.test.mjs`, `tools/qa/discovery-shell.server.mjs`.

Documentație/dovadă: acest fișier, `docs/discovery-implementation-status.md`,
`AGENTS.md`, `artifacts/discovery-session-local-20260928.png`,
`artifacts/discovery-appcheck-local-20260928.png`.
Fișierele deja modificate ale celorlalte ecrane/graficii au fost păstrate.

## Continuare locală — integrarea interfeței

Ulterior, în aceeași zi, s-a adăugat al șaptelea callable,
`getConversationOverviewV2`, prin `conversation.analysis.js` și metoda `overview`
din serviciu. Citește maximum 25 de recipise proprii, deduplică referințele și
include numai sesiuni v2 încheiate, cu mesaje confirmate, în care proprietarul
este participant. Nu scrie date, nu citește răspunsuri Discovery sau textul
mesajelor și nu calculează scoruri. Numărul de mesaje este al conversației,
incluzând ambii participanți; nu este un indicator individual.

Aceasta este o fereastră de **cereri recente**, nu totalul contului; cererile
anulate pot ocupa fereastra. Maximum 26 de citiri, fără evaluator contextual.
Noua metodă păstrează activarea implicit false, autentificarea și App Check.
Nu s-a publicat; frontendul are separat `ANALYSIS_SOURCE_ENABLED = false`.

Ruta Analytics folosește acum local cele opt centre, dar nu consumă încă date
reale. Actualizarea completă, testele și capturile acestei etape sunt în
`integrated-discovery-analytics-status.md`. Verificările precedente rămân istorice,
nu confirmare de producție. Proprietarul a confirmat păstrarea acestei etape
**numai local**.
