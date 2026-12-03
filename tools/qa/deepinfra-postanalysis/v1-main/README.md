# Aplicația principală — flux direct local în emulator

Aceasta este integrarea în entry-ul aplicației, Home/ChatV2Controller și ruta
Analytics. Nu este pagina `browser-demo` pe 5519. Activarea rămâne explicită,
locală și exclusiv pe proiectul `demo-vibelink-direct-v1`.

**Fluxul actual de Analiză la 3/3, pornirea și recepția P1/P2:** vezi
[Sinapsa și progresul contului](SINAPSA.md). Pașii istorici de replay cu proza
originală de mai jos se pot inspecta separat cu `&directReplayDetails=1`; proza
nu alimentează Sinapsa sau cardurile de indicatori.

## Pornire

Din `C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb`:

```powershell
node tools/qa/deepinfra-postanalysis/v1-main/start.mjs
```

Deschide:
`http://127.0.0.1:5520/frontend/app/app.html?directEmulator=1&conversationV2Pilot=1`

Comanda pornește Firebase Auth pe 19499, Firestore pe 19389 și gateway-ul pe 5520.
Folosește Node, firebase-tools și JDK deja instalate; nu instalează modele sau
dependințe și nu folosește proiectul real. Dacă gateway-ul demo este deja pornit,
afișează URL-ul fără a crea o a doua instanță. Terminalul rămâne deschis.
Nu introduce cheia DeepInfra. Nu sunt necesare granturi din contul real.

## Reproducere

1. Identitatea P1/P2 din antet este un utilizator sintetic din Auth Emulator.
   Autentificarea este reală în emulator, cu persistență per filă; nu este contul
   proprietarului. Nu se conectează un cont Google sau un cont VibeLink real.
2. Alege `NEW-RO-02` și `Răspunsuri istorice originale`; apasă `Deschide în chat`
   sau butonul Home `ÎNCEPE CONVERSAȚIA`. Sunt încărcate mesajele fictive în
   componenta de chat existentă. O cameră QA activă compatibilă poate fi deschisă
   și din cealaltă filă/identitate; matchmaking-ul real nu este executat.
3. În meniul cu trei puncte al chatului alege ieșirea și `Ieșire Forțată`, sau
   folosește scurtătura QA `Încheie conversația`. Ambele ajung în metoda existentă
   `ChatV2Controller.endSession`, iar încheierea este confirmată în Firestore Emulator.
4. `closeView` oprește/drenează operațiile, capturează snapshotul imutabil din
   mesajele criptate locale, apoi rulează finalizarea existentă și ștergerea
   transcriptului. După aceea este trimis snapshotul către backendul de replay.
5. După starea `Rezultat personal salvat criptat`, deschide `Deschide rezultatul meu`.
   Ruta Analytics existentă montează harta neutră și proza originală pe toate opt
   centrele. Dovezile sunt citatele originale și potrivirile literale/ID-uri, nu
   dovezi de corectitudine semantică. Nu există scor calculat din proză.
6. Schimbă identitatea în P2: primește livrarea criptată pentru P2, nu proza P1.
   Refresh, o filă nouă sau închiderea inițiatorului după dispatch recuperează jobul
   existent; `status` nu creează o altă analiză. Două file nu rezervă două joburi.
7. `Verifică stocarea` arată IDB real, cheia neexportabilă AES-256 și mesajele rămase.
   `Șterge rezultatul local` încearcă independent revocarea server, ștergerea
   rezultatului, mesajelor și faptelor locale. Rămân cheia și tombstone-urile.
   Ștergerea nu garantează ștergere fizică și nu retrage copii deja livrate altuia.
8. Pentru controale, alege `Snapshot diferit`, `Răspuns lipsă` sau `Răspuns invalid`.
   Diferit nu are rezultat de replay și nu poate apela furnizorul. Lipsă/invalid
   păstrează lipsurile tehnice pe centre, nu abțineri inventate. Originalele nu se schimbă.

## Ce este conectat efectiv

- `app.entry.mjs` selectează bootstrapul local numai după o capabilitate confirmată
  de gateway. Ruta normală continuă spre bootstrapul existent. Inițializarea lui
  este compatibilă și cu importul după DOMContentLoaded.
- HTML/CSS Home și Analytics existente; metodele reale endSession/closeView/
  cleanupRoom ale ChatV2Controller. Captura are loc după drain și înainte de finishRoom.
- Firebase Auth Emulator (SDK/token verificat cu Admin SDK) și Firestore Emulator
  (room-end commit, reguli participant-only pentru metadatele camerei, tranzacții job).
- Backend separat de decoderul anyOf, înregistrat numai de gateway-ul local.
  Acces după UID, participant și stare cont, plus context de test explicit.
- Verificare strictă a snapshotului/profilului/corpurilor istorice; șase centre
  comune per contribuție și prefix fără viitor; parser v3 și R/R neschimbate.
- Livrare personală RSA-OAEP/AES-GCM și salvare AES-GCM în același IndexedDB/key
  neexportabil existent, cu UID/cameră în AAD. UID-ul Auth este distinct de rolul P1/P2.
- Binding de cameră/revizie/profil/parser/snapshot; izolarea contului, rezervare
  atomică, tombstone de anulare și sincronizare de notificări între file.
- Stări pending/processing/partial/complete/unavailable/cancelled, fără retry/fallback.

ID-urile fizice de stocare ale fixture-urilor sunt `qa_message_...` pentru a respecta
contractul existent al content store-ului. Maparea de fixture este verificată când
se reconstruiește snapshotul: IDs semantice originale (`m0`, etc.), autorii, părțile
și ordinea rămân identice în corpurile evaluate. Nu renumerotăm inputul modelului.

## Ce rămâne simulat sau blocat

- Mesajele/participanții sunt fictivi; rezultatele sunt cele istorice. Nu este o
  inferență nouă. Transportul peer/Signal, matching-ul și App Check sunt simulate.
  Nonce-ul de test nu este atestare App Check de producție. Nu pretindem o probă
  E2EE Signal sau securitate de cont real prin această livrare.
- Pentru a nu accesa CDN-uri/conturi reale, gateway-ul servește SDK-ul Firebase
  12.4.0 deja instalat, cu importuri locale. Ruta normală a proiectului rămâne cu
  importurile SDK 10.11.1 existente. Aceasta este o diferență a mediului QA, nu a
  configurației semantice. Testul browser nu a observat cereri externe.
- Furnizorul, cheia, funcțiile de producție și scorurile sunt neapelabile/neactivate.
  Joburile au rezervă QA de zero; registrul apelurilor plătite existent nu este modificat.
- Firestore stochează metadate și rezultate relay criptate, nu transcriptul/proza
  în clar. Inputul și proza de lucru sunt în RAM, iar ficțiunile sursă rămân în arhiva
  QA existentă. Dacă procesul pierde un job în lucru, se raportează întrerupere,
  fără pornire automată din nou. Acesta nu este un serviciu cloud durabil aprobat.
- Consimțământul pentru procesare externă, limitele/costurile/deadline-urile cloud,
  retenția și accesul la relay/digest rămân decizii deschise. Nu sunt inventate aici.
- Cele 26 afirmații nesusținute, 10 comportamente parțiale și 5 omise rămân limite
  semantice istorice. Nu sunt reparate sau filtrate prin succesul tehnic.

## Verificări

`test.mjs`: contract, gardă development-only, snapshot/atribuire/imutabilitate,
criptare relay, acces, idempotency, conflict de sursă, anulare, no-replay și ștergere.

`browser-check.mjs`: Chrome instalat, profil automat izolat, fără conturi reale.
18 verificări: entry real, chat nativ, meniu de ieșire, IDB/crypto/ștergere,
Analytics, refresh, redeschidere, P1/P2, două file/participanți, job unic,
erori tehnice, inițiator închis și zero cereri externe/apeluri plătite.

```powershell
node --test tools/qa/deepinfra-postanalysis/v1-main/test.mjs
node tools/qa/deepinfra-postanalysis/v1-main/browser-check.mjs '<calea locală către modulul playwright instalat>'
```

În suita relevantă completă au trecut 106 teste. Capturi și recepția nouă:
`output/private-evaluation/2026-11-16-main-direct-emulator-1/`.
Nu se declară acceptare semantică, recepție cloud, verificare mobilă sau lansare V1.
