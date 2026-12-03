# Rezumate structurale pe web — componenta verificată local

Actualizare 2 decembrie: [pachetul Home + Firebase este verificat local](STRUCTURAL-WEB-RELEASE-20261202.md).
Această fișă descrie etapa anterioară, limitată la componenta de scriere.

## Inventar de producție, numai în citire

- Hosting `vibelink3-888ba` este pe `ec6b0cdf32f122a6`. Intrarea Home
  verificată după hash încarcă `home/chat.script.js` (legacy). Lipsesc
  `home/chat-v2.script.js`, capabilitatea E2EE de browser și scriitorul local.
  `analytics/v1-release/summary-reader.mjs` există și numai citește.
- Toate cele **18** funcții existente de potrivire/reluare/încheiere V2,
  chei, recuperare, transport E2EE și Analytics din traseul text sunt
  `ACTIVE` în `us-central1`. Starea funcțiilor nu atestă funcționarea
  cap-coadă pe originea live. Rulesetul publicat are deja blocurile pentru
  apartenența la camere, wallet, granturi și cutia E2EE; nu s-a schimbat.
- `conversation_analytics_rollout/v1_reciprocity` este încă `enabled:false`.
  Nu au fost invocate comenzile de chat pe cloud, actualizate funcții,
  emise accesuri sau publicate fișiere.

## Ce am pregătit în repo

- `frontend/analysis/e2ee-factual-summary.mjs` refolosește calculul structural
  existent. Compoziția QA rămâne în `e2ee-ephemeral-facts.mjs`, cu aceleași
  metadate și aceleași extensii istorice, în afara pachetului structural.
- `frontend/crypto/local-conversation-facts-store.mjs` este scriitorul comun;
  `structural-conversation-store.mjs` expune numai stocarea locală a textului
  criptat și finalizarea cu număr de mesaje confirmat. La nepotrivire, scrie
  indisponibil, nu calculează dintr-un transcript parțial. Rezumatul criptat
  și ștergerea mesajelor se fac în aceeași tranzacție IndexedDB; repetarea
  închiderii nu înlocuiește sau recreează un rezumat închis. Nu se adaugă
  text, citate, rezultate de model sau eșantioane de intervale la rezumat.
- `frontend/crypto/finalize-structural-conversation.mjs` cere o stare `ended`
  confirmată de server, cameră `e2ee-v1`, număr confirmat, cont încă activ în
  sesiunea locală și drenarea transportului. O simplă închidere a ecranului
  nu declanșează scrierea. Purjarea cache-ului de retry al SDK rămâne în
  `e2ee-protocol-retention.mjs`.
- `structural-encrypted-conversation.mjs` refolosește puntea E2EE și folosește
  framing-ul testat care include timpul original în `DataMessage` criptat.
  Controlul cu vechiul framing de șir a reprodus o ordine locală divergentă:
  un participant avea o tură proprie în loc de două. Nu s-au relaxat
  așteptările; varianta cu timpii originali a trecut pe aceleași criterii.

Pachet local de 19 fișiere: `output/private-evaluation/2026-11-30-analytics-v1-production-pilot/structural-writer-K2GKT7`.
SHA-256 manifest: `ec9893bcae0a320fbe81a026397b45468bd42454754e93c3cec0b7440f29f449`.
Include SDK OpenE2EE 10.1.0 și workerul SQLite pentru stocarea protocolului,
nu worker de model. Date QA, endpointuri/instrucțiuni QA, modele și scripturi de test nu
fac parte din inventarul de fișiere. Artefactul este explicit
`eligibleForDeploy:false`, nu un pachet complet de publicare Hosting.

## Ce a trecut

În două contexte Chrome separate, pe o origine HTTPS local simulată:
SDK/E2EE, OPFS, WebCrypto și IndexedDB reale, cu servicii backend împotriva
unui Firestore din memorie. O cameră fictivă a schimbat trei pachete
criptate prin puntea de chat, fără text clar în cereri. O persoană a
încheiat camera, cealaltă a aflat starea prin reluare. După finalizare,
ambele aveau **zero mesaje locale** pentru cameră și un rezumat criptat.
Cititorul exact din Analytics publicat a recitit după reîncărcare **2 ture
proprii / 1 ale celuilalt** și invers **1 / 2**. Progresul a rămas `1/3`,
fără procent afișat. Separat, un mesaj lipsă la încheiere a produs
`unavailable`, iar o încheiere neconfirmată nu a atins stocarea.

Mai jos sunt doar comenzi locale de reproducere pentru întreținere,
nu pași necesari utilizatorului și nu comenzi de publicare:

```powershell
node .\tools\qa\deepinfra-postanalysis\v1-main\check-structural-web-writer.mjs .\output\private-evaluation\2026-11-30-analytics-v1-production-pilot\structural-writer-K2GKT7
node --test tools/qa/deepinfra-postanalysis/v1-main/device-observations.test.mjs tools/qa/deepinfra-postanalysis/v1-main/reciprocity-pilot.test.mjs tools/qa/deepinfra-postanalysis/v1-main/synapse-route.test.mjs
```

Rezultat: probă de browser trecută și 12/12 teste țintite trecute. Dovada
browser se află în `writer-browser-verification.json`. Nu s-au făcut
inferențe sau scrieri live.

## Ce mai lipsește din pachetul pentru web

1. Conectarea modului structural la Home-ul real cu Auth, App Check și
   granturi V2/E2EE valabile; conturile neaprobate rămân în chatul normal.
   Handlerul efectiv trebuie să dea finalizatorului viitor doar stări de
   încheiere confirmate, inclusiv ruta de reluare. Nu se publică controllerul
   localhost neschimbat: importă explicit replay, QA și evaluatoare.
2. Izolarea înainte de prima cameră online. Căutarea E2EE existentă separă
   criptat de plaintext, dar nu separă cele două formate E2EE sau noi UID-uri
   de conturile pilot mai vechi. Cum acest pachet folosește framing-ul cu
   timp autentic, ambii participanți trebuie să intre prin același traseu;
   nu e sigur să-l activăm pentru un singur cont într-o coadă comună.
   Proba online trebuie limitată la o pereche explicită și un traseu
   compatibil; dacă este necesară o funcție/regulă nouă de izolare, aceasta
   intră în manifestul de aprobare, nu într-o republicare generală.
3. O singură conversație fictivă pe originea live, cu dovada că ambii citesc
   propriul rezumat după reload. Numai după asta probăm `3/3` cu trei camere
   eligibile ale unor conturi curate; primele trei recepții istorice nu se
   mută sau rescriu, iar rezumatele istorice lipsă nu se pot reconstrui fără
   datele originale. Nu se pornește pilotul Analytics pentru acest test.

Nicio activare semantică, colectare de intervale sau nou proiect QA.
