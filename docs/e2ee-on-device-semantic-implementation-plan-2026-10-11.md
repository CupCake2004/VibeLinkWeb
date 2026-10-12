# VibeLink: criptare cap-la-cap și analiză semantică pe dispozitiv

Data: 11 octombrie 2026. Acesta este planul de implementare și acceptare, nu o
declarație că E2EE sau scorurile semantice sunt deja active. Se aplică în
primul rând conversației V2, Home și Analytics. Nu autorizează activarea
globală sau publicarea batch-ului Discovery/Analytics rămas local-only.

## Deciziile proprietarului și limitele lor

- Mesajele private trebuie să rămână criptate cap-la-cap; modelul semantic
  rulează pe dispozitivul participantului, nu pe Firebase sau la un furnizor de
  inferență. Descărcarea *fișierelor modelului* este diferită de trimiterea
  *mesajelor* la model.
- `Qwen/Qwen3-Embedding-0.6B` este candidatul inițial de evaluat pentru
  reprezentări semantice RO/EN. Nu este un clasificator prevalidat al celor opt
  direcții VibeLink și nici o garanție că va rula acceptabil pe orice dispozitiv.
- Observațiile structurale și evenimentele jocurilor rămân deterministe;
  modelul ajută numai acolo unde sensul textului este relevant. Un scor nu se
  mărește pentru simplul fapt că a sosit un mesaj.
- Poarta actuală de acord bilateral per cameră este o decizie de produs,
  nu o cerință matematică a algoritmului. Eventuala eliminare a butonului
  necesită actualizarea informării privind prelucrarea datelor și alegerea
  temeiului adecvat; nu modificăm tacit politica prin acest document.

## Linkuri și ce are de făcut proprietarul

| Componentă | Link oficial | Cont / plată / acțiune acum |
| --- | --- | --- |
| Modelul Qwen | [pagina modelului](https://huggingface.co/Qwen/Qwen3-Embedding-0.6B), [varianta ONNX pentru JavaScript](https://huggingface.co/onnx-community/Qwen3-Embedding-0.6B-ONNX) | Model public, cu licență Apache-2.0. Nu este nevoie să creezi cont Qwen sau Hugging Face și nu trebuie să trimiți parole/tokenuri. Echipa va fixa versiunea și va verifica licența și integritatea fișierelor înainte de distribuire. |
| Schimb inițial de chei | [PQXDH](https://signal.org/docs/specifications/pqxdh/) | Specificație publică, fără cont sau taxă per mesaj. Nu este un serviciu în care te autentifici. |
| Chei noi pentru mesaje | [Double Ratchet](https://signal.org/docs/specifications/doubleratchet/) | Specificație publică, fără cont sau taxă per mesaj. |
| Bibliotecă de referință | [libsignal](https://github.com/signalapp/libsignal) | **Nu instala nimic încă.** Biblioteca oficială este AGPL-3.0, utilizarea în afara Signal este declarată nesuportată, iar pachetul publicat pentru JavaScript folosește componente native Node; nu este automat o dependență potrivită pentru site-ul static VibeLink. Compatibilitatea tehnică și obligațiile licenței trebuie analizate înainte de alegere. |
| Costul distribuirii modelului | [cotele Firebase Hosting](https://firebase.google.com/docs/hosting/usage-quotas-pricing), [bugete Google Cloud](https://cloud.google.com/billing/docs/how-to/budgets) | Nu trebuie să activezi acum un produs plătit. Înainte de publicarea unui model mare, verificăm cota/proiectul și stabilim un buget/alertă dacă se folosește Blaze. O alertă nu oprește automat cheltuielile. |

Inferența modelului pe dispozitiv nu are tarif per cerere API. Totuși, varianta
ONNX cuantizată Qwen are ordinul de mărime **600 MB**, deci prima descărcare
consumă trafic Hosting/CDN și spațiu pe dispozitiv. De exemplu, 100 de prime
descărcări de aproximativ 0,6 GB ar însemna aproximativ 60 GB transfer înainte
de efectul cache-ului. Acesta este un exemplu de dimensionare, nu o factură.
Firestore, funcțiile și stocarea continuă să aibă propriile cote/prețuri.

## Situația reală în proiect

- `functions/conversation.service.js` creează acum mesaje V2 cu `text` în clar
  în `conversation_sessions/{roomId}/messages`; editarea este tot în clar.
  Firebase Auth și App Check nu transformă asta în criptare cap-la-cap.
- `frontend/home/chat-v2.script.js` citește mesajele din Firestore și are
  activarea pilotului local; `functions/conversation.functions.js` păstrează
  poarta server `CONVERSATION_V2_ENABLED=false` pentru public.
- `frontend/analysis/contextual-evaluator.mjs` pregătește oportunități și
  validează atribuirea dovezilor; `local-semantic-evaluator.mjs` este doar
  baseline pe reguli; `contextual-session.runtime.mjs` păstrează candidații
  în memoria sesiunii.
- Cele opt valori Analytics rămân neutre/`null` unde nu există analiză
  acceptată. Pragurile de calitate sunt în
  `docs/conversation-v2-acceptance-gates-2026-10-07.md`.
- Unele răspunsuri de joc sunt vizibile **serverului** înainte de dezvăluire,
  deși nu partenerului: vezi `pulse_answers` și `guess_answers` din
  `functions/conversation.service.js`. Așadar E2EE pentru *mesajele chat* nu
  implică automat E2EE pentru *toate răspunsurile jocurilor*.

Actualizare locală, 11 octombrie: Qwen este integrat numai în pilotul local
`?conversationV2Pilot=1&semanticModel=qwen`, după acordul bilateral deja cerut
de evaluator. `frontend/analysis/qwen-worker-entry.mjs` rulează varianta q8
într-un worker browser, cu `allowRemoteModels=false`; runtime-ul browser este
împachetat în `frontend/vendor/transformers-3.8.1/`, iar modelul este în
`frontend/models/qwen3-embedding-0.6b-c25a394d/`. Fișierul ONNX de
613.527.631 octeți este ignorat de Git din cauza dimensiunii; manifestul
conține SHA-256, iar `npm run fetch:model --prefix tools/semantic` îl poate
reproduce din revizia fixată. Testul sintetic din Chrome headless local a
încărcat modelul și a întors similaritatea 0,6500 pentru o pereche RO. Asta
confirmă pornirea în acel browser, **nu** calitatea scorurilor RO/EN, viteza
pe mobil sau E2EE. Continuitatea semantică este numai observație candidată,
cu prag de pilot încă necalibrat; centrele publice rămân inactive. Nu s-a
făcut deploy.

Pentru reproducerea locală: `npm ci --prefix tools/semantic`, apoi
`npm run fetch:model --prefix tools/semantic` și
`npm run build --prefix tools/semantic`. Greutățile ONNX nu intră în Git,
dar sunt deja în acest checkout. La prima pornire a pilotului, browserul
descarcă modelul de pe originea aplicației; refresh-ul poate folosi cache-ul
browserului. Nu există instalare manuală pentru utilizator. Build-ul nu
activează modelul pentru toți utilizatorii și nu modifică stocarea în clar a
mesajelor V2.

Verificarea bibliotecilor criptografice a confirmat că `libsignal` oficial
folosește bridge-uri native Node în distribuția TypeScript și își declară
utilizarea în afara Signal ca nesuportată. `matrix-sdk-crypto-wasm` are build
pentru browser, dar implementează protocolul Matrix/Olm, **nu** PQXDH cerut
pentru VibeLink și nu este o înlocuire directă a rutării Firebase. Nu există
încă în proiect o implementare PQXDH + Double Ratchet pentru browser asupra
căreia să putem afirma E2EE. Nu inventăm această componentă din specificații.

## Arhitectura țintă

### Decizie de implementare: Qwen în aplicația web, fără instalare manuală

`0.6B` în numele Qwen înseamnă aproximativ **600 de milioane de parametri**,
nu 60 MB. Fișierele ONNX cuantizate disponibile au, în funcție de variantă,
aproximativ 567–914 MB, la care se adaugă tokenizerul și runtime-ul. Alegem
Qwen3-Embedding-0.6B drept **candidat fix pentru prototip și benchmark**, nu
promitem că este deja alegerea optimă pentru toate telefoanele sau că produce
singur scorurile celor opt direcții.

- Aplicația încarcă la cerere fișierele modelului dintr-o cale statică versionată,
  de pe domeniul VibeLink, după ce este necesară analiza; pornirea Home și
  trimiterea mesajelor nu așteaptă modelul. Nu există buton de instalare și
  utilizatorul nu are nevoie de cont la furnizorul modelului.
- Un worker separat rulează tokenizarea și inferența, ca să nu blocheze chatul.
  Testăm WebGPU unde este disponibil și WASM/CPU ca rezervă, pe RO, EN și
  dispozitivele vizate. Nu alegem varianta ONNX sau tipul de cuantizare doar
  după mărimea fișierului; verificăm compatibilitatea și memoria efectivă.
- Calea modelului include versiunea/revizia fixată. Fișierele statice versionate
  primesc cache de durată și verificare de integritate; documentul HTML și un
  mic manifest pot fi revalidate. Refresh-ul obișnuit nu ar trebui să
  redescărce modelul complet. Cache-ul poate însă fi șters sau evacuat de
  browser, deci nu garantăm o singură descărcare pe viață.
- Un eșec de descărcare, lipsa spațiului, lipsa WebGPU sau un dispozitiv prea
  lent nu blochează conversația. UI arată analiza ca indisponibilă/în așteptare,
  fără scor fals și fără a trimite textul la un server ca soluție ascunsă.
- Textul decriptat, embeddings și observațiile semantice stau în memoria
  dispozitivului pe durata evaluării. Dacă vrem istoric între dispozitive,
  proiectăm separat sincronizarea criptată; cache-ul fișierelor publice ale
  modelului nu este un cache al mesajelor private.

Pentru E2EE, Firebase va transporta numai plicuri criptate și chei publice;
modelul primește textul **după decriptare, în browserul participantului**.
Înainte de orice promisiune publică de E2EE trebuie aleasă și revizuită o
implementare criptografică auditată, compatibilă cu browserul. Specificațiile
PQXDH și Double Ratchet definesc protocolul, dar nu înlocuiesc o bibliotecă
sigură. În plus, o aplicație web primește codul JavaScript de la Hosting la
încărcare: integritatea livrării codului este parte din modelul de amenințare,
deoarece un cod client modificat ar putea citi textul deja decriptat.

Ordinea de lucru este: (1) prototip de încărcare și benchmark Qwen fără date
reale; (2) alegerea bibliotecii E2EE și contractul de chei/plicuri;
(3) migrarea mesajelor V2 la plicuri criptate și tratarea distinctă a
răspunsurilor ascunse din jocuri; (4) conectarea evaluatorului local la
mesajele decriptate și evaluarea oarbă RO/EN; (5) pilotul cu două conturi,
revizuirea de securitate și activarea etapizată. Nu publicăm modelul de sute
de MB și nu activăm flaguri doar pe baza acestei structuri.

```text
dispozitiv A                         Firebase                         dispozitiv B
chei private + text clar              chei publice/prekeys            chei private + text clar
criptare mesaj ────────────────>     plic criptat      ───────────> decriptare mesaj
analiză RO/EN pe dispozitiv           rutare, reguli, metadata         analiză RO/EN pe dispozitiv
observații proprii private            fără textul mesajului            observații proprii private
```

Serverul păstrează autentificarea, potrivirea, statutul camerei, Time Bank,
limitele de ritm și evenimentele de joc care pot fi verificate fără a citi
mesajele chat. Metadatele (cine vorbește cu cine, ora, mărimea aproximativă a
mesajelor) nu devin automat invizibile prin E2EE; documentăm separat această
limită. Rezultatele semantice nu se trimit serverului în clar. Dacă Analytics
trebuie să funcționeze pe mai multe dispozitive, sincronizarea rezultatelor
necesită un format criptat separat; valorile scrise de client nu devin automat
dovezi autoritative pentru realizări.

### 1. Contractul E2EE înainte de alegerea bibliotecii

1. Stabilim modelul de amenințare: server curios/compromis, dispozitiv pierdut,
   schimbarea browserului, mesaje întârziate, replay, participant blocat și
   schimbarea contului. Precizăm că dispozitivul compromis poate vedea textul
   pe care îl decriptează; E2EE nu rezolvă acest caz.
2. Alegem o implementare **compatibilă cu browserul** și licența aplicației,
   care implementează PQXDH sau un protocol echivalent auditat împreună cu
   ratchet-ul. Nu copiem doar pseudocodul din specificații și nu inventăm un
   protocol propriu. Supunem alegerea unei revizuiri de securitate.
3. Legăm cheia publică de identitatea Firebase a utilizatorului, verificăm
   semnături/prekeys și oferim un mod de verificare a identității partenerului.
   Cheile private rămân pe dispozitiv; serverul poate primi doar chei publice
   și plicuri criptate. Definim rotație, revocare, recuperare și ce se întâmplă
   când utilizatorul pierde dispozitivul.
4. Definim un plic versionat de mesaj (`roomId`, ID mesaj, expeditor, antet
   criptografic, text criptat, date de autentificare). Identificatorii camerei,
   expeditorului și versiunii se autentifică și criptografic, nu doar prin
   regulile Firestore. Serverul verifică participantul, limitele de mărime și
   ritm și idempotenta, fără a accepta `text` în clar în ruta E2EE.
5. Separăm migrarea de datele vechi: mesajele deja salvate în clar nu devin
   retroactiv E2EE. Decidem retenția/ștergerea lor și nu amestecăm documente
   vechi cu plicuri noi sub aceeași afirmație de securitate.
6. Jocurile au o decizie de produs explicită: fie declarăm că E2EE acoperă
   doar textul chatului și păstrăm serverul ca arbitru care vede alegerile,
   fie proiectăm separat jocuri în care serverul nu vede răspunsurile ascunse.
   Un simplu hash al uneia dintre trei opțiuni poate fi ghicit și nu este
   suficient. Nu promitem „totul E2EE” până când această alegere nu este făcută.

### 2. Modelul semantic și cele opt direcții

1. Fixăm versiunea/revizia Qwen, fișierele ONNX, hashurile și licența. Distribuim
   fișierele static din Hosting, încărcate la cerere în browser/worker, nu prin
   trimiterea conversației la un endpoint de inferență. Testăm WebGPU și ruta
   CPU/WASM pe dispozitivele vizate; dacă un dispozitiv nu poate rula modelul,
   starea este „model indisponibil”, nu scor zero sau scor inventat.
2. Pentru reciprocitate și ritm folosim mesaje/replici/timpi confirmați; pentru
   jocuri folosim evenimente dezvăluite; pentru continuitate, claritate,
   ascultare, exprimare, reparare și reflecție folosim context, model semantic
   și criterii explicite. Similaritatea cosinus între două embeddings poate
   indica apropiere de subiect, **nu** acord, ascultare sau compatibilitate.
   Pentru aceste etichete este necesar un clasificator sau un strat de decizie
   calibrat pe exemple VibeLink, nu doar instalarea modelului de embeddings.
3. Adapterul emite observații cu versiune, actor, ID-uri de mesaje, sens
   `susține`/`contrazice`/`abține` și acoperire. Editarea/ștergerea unui mesaj,
   închiderea camerei, schimbarea contului și schimbarea versiunii de model
   invalidează observațiile dependente. Textul și vectorii nu se loghează,
   nu se pun în Firestore și nu devin realizări publice.
4. Agregarea per utilizator arată valoarea împreună cu volumul de dovezi și
   incertitudinea; lipsa dovezilor rămâne `null`, nu 0%. Home și Analytics citesc
   aceeași versiune de rezultat. Nu afișăm „compatibilitate reală” dedusă doar
   din semantică.

### 3. Verificare în ordinea corectă

Nu trebuie încheiate toate testele înainte de a scrie codul. Stabilim întâi
criteriile, apoi implementăm și rulăm teste pe fiecare strat:

1. **Criptografie:** vectori/teste de protocol, identitate schimbată, cheie
   greșită, antet alterat, replay, mesaj duplicat, offline/reconectare, cont
   schimbat, două dispozitive și recuperare. Un client neparticipant sau
   serverul nu poate citi textul din Firestore/loguri. Revizuire de securitate
   înainte de promisiunea publică E2EE.
2. **Model:** set privat cu exemple RO, EN și mixte, inclusiv negații, ironie,
   dezacord și răspunsuri scurte. Doi adnotatori independenți marchează
   eticheta și mesajele-dovadă; dezacordurile se rezolvă. Lotul de test rămâne
   separat de exemplele folosite la alegerea pragurilor. Rulăm verificatorul
   `tools/qa/evaluate-contextual-output.mjs` și raportăm performanța separat
   pe limbă și direcție, conform criteriilor deja stabilite.
3. **Pilot integrat:** două conturi reale verifică potrivire, mesaje E2EE,
   reconectare, jocuri/dezvăluire, Time Bank, App Check și faptul că Home și
   Analytics arată același rezultat. Conversația proprietarului cu agentul este
   utilă aici, dar nu înlocuiește lotul RO/EN de calitate.
4. **Lansare:** activare limitată cu posibilitate de oprire, verificare live a
   conținutului publicat și a costului transferului modelului. Abia după
   trecerea porților de securitate și calitate activăm scorurile și V2 mai larg.

## Ce mai rămâne după acest proiect

Reglarea jocurilor și întrebărilor rămâne importantă, dar nu este automat
**singurul** pas până la lansare. Mai trebuie verificate securitatea E2EE,
recuperarea cheilor, limitele de performanță/cost pentru model, App Check,
fluxurile de raportare/blocare, export/ștergere cont, accesibilitatea și
compatibilitatea browserelor. Activarea plăților Premium este separată și
rămâne dezactivată până la configurarea și testarea Stripe Sandbox și la
îndeplinirea condițiilor comerciale.

## Surse tehnice și comerciale

- Qwen, model și licență: https://huggingface.co/Qwen/Qwen3-Embedding-0.6B
- ONNX pentru JavaScript: https://huggingface.co/onnx-community/Qwen3-Embedding-0.6B-ONNX/tree/main/onnx
- PQXDH: https://signal.org/docs/specifications/pqxdh/
- Double Ratchet: https://signal.org/docs/specifications/doubleratchet/
- libsignal, licență și suport: https://github.com/signalapp/libsignal
- Firebase Hosting, cote și costuri: https://firebase.google.com/docs/hosting/usage-quotas-pricing
- Google Cloud, alerte de buget: https://cloud.google.com/billing/docs/how-to/budgets
