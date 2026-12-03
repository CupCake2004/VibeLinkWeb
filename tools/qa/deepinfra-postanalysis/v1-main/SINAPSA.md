# Sinapsa și progresul contului — verificare locală

## Prevăzut și verificat separat

- **Previzualizare Ada/Dan, portul 5531:** aceleași trei conversații fictive și
  același calculator ca înainte. La 3/3, nodul și cardul Claritate arată 66,7%
  pentru Ada, 78,6% pentru Dan. Chrome a verificat egalitatea valorilor precise
  dintre nod și card, după comutare și reload. Reflecția fără date rămâne selectabilă.
- **Aplicație și Firestore/Auth Emulator, portul 5520:** autentificare locală
  pentru P1 și P2 sintetici. Testul Chrome a folosit două contexte de stocare
  separate. A deschis prin Home și a încheiat prin `ChatV2Controller` trei camere
  distincte, pe `NEW-RO-02`, `FRESH-EN-02` și `CA-NEW-RO-01` (texte și timpi fictivi).
  Progresul a fost **0/3 → 1/3 → 2/3 → 3/3** pe ambele conturi, după reload la fiecare
  încheiere. Camerele active și repetarea aceluiași eveniment de încheiere n-au
  crescut progresul. Excluderea conversațiilor altui cont și a celor neeligibile
  a fost verificată și separat în testul unitar al sursei.
  O a patra cameră de control, încheiată mai devreme, a avut recepție server
  validă dar zero mesaje și n-a avansat pragul pe niciun cont. Redeschiderea în
  câte un **profil nou** a păstrat `3/3` și a lăsat ambele centre structurale
  indisponibile, inclusiv după reload, fără a recupera vreun replay.

| Cont, la 3/3 | Reciprocitate | Ritm | Livrare și ștergere în emulator |
|---|---|---|---|
| P1 | 15/30 ture (50%) | mediană 19,5 s din 12 intervale | Replay propriu acceptat/decriptat și deschis din IndexedDB; transcript local 0 după fiecare încheiere. |
| P2 | 15/30 ture (50%) | mediană 18 s din 15 intervale | Replay propriu acceptat/decriptat și deschis din IndexedDB; transcript local 0 după fiecare încheiere. |

Nodul Ritm deschide detalii în secunde și nu are scor ori bară. Cele șase centre
semantice sunt selectabile, dar nu primesc valori din replay/proză și nici din
fixture-urile Ada/Dan. Replay-ul istoric rămâne un diagnostic opțional separat
(`&directReplayDetails=1`), nu intrarea în calculator.

## Date și confidențialitate

Încheierea prin aplicație folosește `conversation.end`, care scrie recepțiile
standard per utilizator. Gateway-ul local nu mai are un endpoint separat de
progres: `/__direct/getConversationAnalysisPageV2` apelează `analysisPage`,
aceeași metodă de serviciu pe care o apelează funcția cloud. UID-ul vine din
tokenul verificat al Auth Emulator, nu din payload. Nonce-ul gateway-ului
este o gardă locală, nu App Check. Firebase Functions/App Check real nu sunt
exersate de acest gateway.

Încărcătorul validează și deduplică paginile, păstrează ID-urile camerelor și
alege primele trei cu mesaje confirmate (`messageCount > 0`), în ordinea
`endedAtMs`, cu ID-ul ca departajare. Filtrul nu presupune E2EE: dacă produsul
cere E2EE pentru eligibilitate, serverul trebuie să comunice decizia. După
deblocare sunt citite **numai** rezumatele cu cele trei ID-uri din seiful
participantului curent. Lipsa unui rezumat nu schimbă progresul serverului
și nu se remediază cu o altă cameră sau cu replay-ul.

Opt-in-ul **numai pentru emulator** salvează în rezumatul local AES-GCM, în
aceeași tranzacție cu ștergerea mesajelor, doar lista sortată a intervalelor
pozitive comparabile ale participantului. Nu adaugă text, ore absolute, ID-uri de
mesaje sau o copie la server. Media medianelor nu se folosește: dacă lipsește
lista de intervale dintr-o cameră veche, Ritmul rămâne indisponibil și celelalte
carduri nu sunt blocate. Reciprocitatea însumează turele înainte de împărțire.

## Reproducere

Din rădăcina proiectului, în terminale separate, repornește versiunile vechi ale
serverelor dacă ocupă aceste porturi:

```powershell
node tools/qa/deepinfra-postanalysis/v1-indicators/serve.mjs
node tools/qa/deepinfra-postanalysis/v1-main/start.mjs
```

- Ada/Dan: `http://127.0.0.1:5531/tools/qa/deepinfra-postanalysis/v1-indicators/preview.html`
- Aplicație locală: `http://127.0.0.1:5520/frontend/app/app.html?directEmulator=1&conversationV2Pilot=1`

Pentru verificarea conturilor de la 0/3, folosește un emulator nou, fără import,
și două profiluri/contexte de browser. Din Home, pornește aceeași cameră pe
ambele conturi înainte de încheiere, apoi consultă Analytics. Un browser proaspăt
deschis peste o rulare deja încheiată poate vedea progresul serverului, dar nu
posedă rezumatele criptate din celelalte profiluri.

```powershell
node --test tools/qa/deepinfra-postanalysis/v1-main/synapse.test.mjs tools/qa/deepinfra-postanalysis/v1-main/test.mjs tools/qa/deepinfra-postanalysis/v1-indicators/test.mjs tools/qa/deepinfra-postanalysis/v1-indicators/window.test.mjs
node tools/qa/deepinfra-postanalysis/v1-indicators/browser-check.mjs '<calea Playwright locală>'
node tools/qa/deepinfra-postanalysis/v1-main/synapse-check.mjs '<calea Playwright locală>'
```

36/36 teste Node au trecut. Verificarea Chrome autentificată a confirmat
traseul cu recepții standard, `0/3`–`3/3`, concordanța nod–card, ștergerea
mesajelor, reloadul și cele două profiluri noi. Browserul a blocat orice
cerere externă și nu a înregistrat niciuna. Niciun apel la model sau deploy.

## Cloud: încă neverificat

Pentru starea sursei de progres și expirarea P1, vezi
[auditul cloud read-only din 19 noiembrie](SINAPSA-CLOUD-READONLY.md).

Proba cloud istorică a completat 12/12 cereri și a generat ambele pachete
criptate, dar afișarea a fost observată doar la P2. Rezultatul emulatorului **nu**
demonstrează că P1 a recuperat, decriptat și salvat pachetul cloud în fereastra
autorizată. De demonstrat separat: accesul din browser la callable-ul real cu
Auth/App Check și granturile existente, aceeași selecție `3/3` și legarea de
rezumatele locale pentru ambele conturi. Opt-in-ul de intervale nu este
activ în producție. Pachetul P1 expirat nu a fost recuperat și nu se
redeschide. Verificarea unei livrări cloud către P1 rămâne pentru o probă
autorizată cu un rezultat disponibil. Acceptarea semantică rămâne separată.

## Traseul normal Analytics V1 — local, fără activare

Proba structurală online rămâne închisă: două conturi la `3/3` conversații
și `3/3` rezumate, Reciprocitate confirmată și Ritm afișat, cu recalculare
independentă doar pentru C. Accesul nu a fost reactivat. Vezi
[raportul de închidere](SINAPSA-STRUCTURAL-ONLINE-PLAN.md).

`initAnalytics` folosește același încărcător autentificat de recepții și
aceeași vedere Sinapsa/carduri. Ruta V1 este blocată în cloud
(`ANALYTICS_V1_RELEASE_ENABLED = false`); pentru test este disponibilă doar
în emulatorul izolat, fără fallback la callable-ul cloud. Se păstrează
primele trei conversații distincte cu mesaje confirmate, ordonate după
încheiere și ID. Se citesc numai rezumatele locale ale contului respectiv
pentru acele ID-uri și se adună turele înainte de împărțire. Nodul și cardul
primesc aceeași valoare; dacă lipsește un rezumat, progresul rămâne `3/3`,
iar Reciprocitatea este indisponibilă. Nu substituim camera a patra.

```powershell
node tools/qa/deepinfra-postanalysis/v1-main/start.mjs
node tools/qa/deepinfra-postanalysis/v1-main/synapse-check.mjs '<calea absolută la Playwright local>' --v1
```

Adresa manuală în emulator:
`http://127.0.0.1:5520/frontend/app/app.html?directEmulator=1&conversationV2Pilot=1&analyticsV1=1`.
Rulează testul de browser doar pe un emulator curat, fără import.

**Verificat:** 51 teste Node și Chrome cu Auth/Firestore Emulator, cele
două identități fictive și IndexedDB. Progresul a trecut de la `0/3` la
`3/3`, inclusiv după încheiere duplicată și reload. O cameră goală nu a
avansat progresul. În acest fixture de browser, ambele conturi au avut
15/30 ture: nodul și cardul au afișat 50%. În profiluri noi, progresul a
rămas `3/3` dar datele structurale locale au fost indisponibile. Testul
separat cu distribuții diferite a dat 56,25% pentru P1 și 43,75% pentru P2.
Cele trei rezumate pentru fiecare cont în verificarea V1 nu au conținut
lista de intervale; Ritmul și toate cele șase scoruri semantice au rămas
neactivate. Zero cereri externe în browser, fără Llama sau deploy.

### Ritm: calcul verificat, păstrarea intervalelor propusă

Pe fixture-ul A/B/C, calculul independent parcurge separat fiecare cameră,
ia diferențele pozitive între ultima replică a celuilalt participant și
prima replică proprie, apoi calculează o singură mediană pe lista unită.
Calculatorul existent a coincis: P1 **9 s / 7 intervale**, P2
**6,5 s / 6 intervale**. Testul diferențiază explicit rezultatul de media
medianelor. Fiecare cameră rămâne separată; nu se folosesc pauze între camere.
Aceste valori sunt din fixture, nu o reconstrucție a timpilor din proba online.

Propunere, **neactivată pentru utilizatori**: scrie numai lista sortată
`windowTiming: {version: 1, selfIntervalsMs: [...]}` în rezumatul deja
criptat pe dispozitiv, odată cu finalizarea care șterge mesajele. Fără text,
ore absolute, ID-uri de mesaje, ordine cronologică a intervalelor, upload
sau sincronizare. Lista are aceeași durată de păstrare și același mecanism
de ștergere ca rezumatul. Dacă oricare dintre cele trei liste lipsește sau
nu trece validarea, Ritmul rămâne indisponibil; fără completare retrospectivă
din transcript sau medii. Activarea acestei stocări rămâne decizia
proprietarului.

### Traseul complet V1 pentru Ritm — probă locală, finalizată

Aceeași opțiune strict locală pornește scrierea intervalelor în rezumatul
criptat și citirea lor în ruta reală Analytics V1. Este necesar emulatorul
configurat și validat; parametrul nu activează nimic pe web în producție:

```powershell
node tools/qa/deepinfra-postanalysis/v1-main/start.mjs
node tools/qa/deepinfra-postanalysis/v1-main/synapse-check.mjs '<calea absolută la Playwright local>' --v1-rhythm
```

Pentru verificare manuală pe un emulator curat:
`http://127.0.0.1:5520/frontend/app/app.html?directEmulator=1&conversationV2Pilot=1&analyticsV1=1&analyticsV1Rhythm=1`.
Ruta V1 fără ultimul parametru nu utilizează intervalele și nu le scrie.
Pilotul online închis nu este reactivat.

Chrome cu Auth/Firestore Emulator și IndexedDB: două identități, câte
trei rezumate, transcriptul eliminat după încheiere, Reciprocitate 50%
(15/30 ture) pe fiecare cont. Ritmul a coincis cu referința independentă
calculată din mesajele sintetice ale celor trei camere: **19,5 s din
12 intervale pentru P1; 18 s din 15 intervale pentru P2**. Testul compară
și intervalele din rezumate cu referința, verifică afișajul nod–card,
reloadul și faptul că Ritmul dispare când opțiunea lipsește, chiar dacă
rezumatul are deja o listă QA. Un profil nou păstrează progresul `3/3`,
dar nu vede valori fără rezumate. Intervalele lipsă ori neconforme nu
afectează Reciprocitatea. Zero cereri externe, fără deploy, inferențe sau
scoruri semantice. S-au rulat 52 de teste Node, separat de Chrome.

## Pilot de produs pentru Reciprocitate — pregătit local, nepublicat

Rută distinctă: `getConversationReciprocityPageV1`. Callable-ul păstrează
Firebase Auth și cere App Check, email verificat și acces V2 pentru contul
autentificat. Nu primește UID din client. În aceeași tranzacție cu pagina
de recepții se verifică activarea pilotului și grantul personal valabil.
Nu se transmite niciun rezumat sau transcript către server; nodul și
cardul folosesc în continuare rezumatele criptate din browser.
`getConversationAnalysisPageV2` și proba online veche rămân separate.
Regulile interzic clienților citirea și scrierea documentelor de control.

| Document (server-only) | Condiții |
| --- | --- |
| `conversation_analytics_rollout/v1_reciprocity` | `schemaVersion: 1`, `enabled: true`, `rolloutId` nou pentru cohortă |
| `conversation_reciprocity_pilots/{uid}` | `schemaVersion: 1`, `uid`, `enabled: true`, același `rolloutId` și `expiresAtMs` valabil |
| `conversation_v2_pilots/{uid}` | grant V2 preexistent și valabil; nu se activează automat |

Fără documente valide, accesul este refuzat implicit. Conturile din afara
cohortei păstrează Analyticsul obișnuit. Pentru un cont, setează
`enabled: false` pe grantul lui; pentru toată cohorta, pe control.
Cererea următoare este refuzată fără redeploy. Pentru o pagină deschisă,
verificarea ușoară cere doar permisiunea, nu recitește istoricul sau
rezumatele. Interfața reverifică după cel mult 30 s cât este activă sau
când revine în prim-plan. Valoarea se golește la refuz ori dacă expiră
autorizația locală de afișare (maximum 60 s, fără afișare nelimitată
dacă rețeaua cade). Ruta de produs revine la Analyticsul obișnuit.
Rezumatele nu se șterg. La o nouă cohortă, un
`rolloutId` nou împiedică reutilizarea granturilor vechi.

```powershell
node tools/qa/deepinfra-postanalysis/v1-main/start.mjs
node tools/qa/deepinfra-postanalysis/v1-main/synapse-check.mjs '<calea absolută la Playwright local>' --v1-pilot
```

Au trecut 57 de teste Node, inclusiv revenirea din pilot în Analyticsul
obișnuit și refuzul unei autorizări sosite după schimbarea contului.
În Chrome cu Auth/Firestore Emulator, pilotul
a pornit oprit, P2 a fost refuzat cât timp numai P1 avea grant, iar ambele
conturi aprobate au ajuns la `3/3` cu aceeași valoare pe nod și card.
Revocarea P1 a ascuns rezultatul deja afișat numai pentru P1. Oprirea
globală a ascuns rezultatul P2 și a blocat accesul după reload. Nicio
listă de intervale nu s-a scris și nu a fost apelat vreun serviciu extern.
Emulatorul folosește Auth și nonce local; nu demonstrează App Check în
producție. `ANALYTICS_V1_RELEASE_ENABLED` rămâne `false`. Înainte de
lansare se confirmă explicit cohorta, durata și ținta, apoi se verifică
traseul real cu un cont aprobat și unul refuzat. Nu s-a publicat nimic și
nu s-au acordat granturi cloud.
