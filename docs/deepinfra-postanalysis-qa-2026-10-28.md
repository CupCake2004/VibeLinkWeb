# DeepInfra după conversație — pregătire QA, 28 octombrie

## Rezultat final v2 — 29 octombrie

Lotul autorizat s-a încheiat: 34/34 cereri, 34 răspunsuri primite și complete,
0 erori tehnice v2, 0 retry. Toate cele 204 judecăți sunt prezente; 173 sunt valide
contractual, iar 8/34 ferestre sunt valide integral. Nu echivalăm aceste valori
cu o rată de corectitudine semantică.

Pe cele 34 de celule cu referință fixată, etichetele brute coincid în 27/34 cazuri;
22/34 au atât centrul contractual valid, cât și eticheta corectă. Cele 170 de judecăți
fără referință nu devin gold. Relectura tuturor celor 34 de celule este în
`output/private-evaluation/2026-10-29-deepinfra-postanalysis-2/semantic-review.json`,
marcată ca relectură AI post-predicție, nu validare umană independentă.

| Centru | Etichete RO corecte | Etichete EN corecte | Cu contract valid și etichetă corectă, RO+EN |
| --- | --- | --- | --- |
| Claritate | 3/3 | 2/3 | 1/6 |
| Continuitate | 3/3 | 3/3 | 6/6 |
| Ascultare | 3/3 | 2/3 | 5/6 |
| Exprimare | 1/2 | 1/2 | 2/4 |
| Clarificare | 2/3 | 1/3 | 2/6 |
| Reflecție | 3/3 | 3/3 | 6/6 |

Erori persistente: citarea numai a lui B la Claritate; o referință la aranjamentul
indisponibil de anul trecut tratată drept clară; amânarea tratată ca neascultare;
trăiri ale altcuiva tratate ca exprimare proprie în RO și EN; cereri explicite de
clarificare ratate; un citat modificat (`știi` → `ști`), fără reparare ulterioară.
Unele abțineri corecte au motivul fals `no_opportunity` sau lipsuri prea generice.
Reflecția are etichete bune pe acest lot, dar o explicație este doar „Reconsiderarea
opiniei”, iar altele sunt slab specificate. Citatele exacte nu validează verdictul.

Costul cunoscut v2: 0,01061276 USD. Total cunoscut v1+v2: 0,01097508 USD;
costul HTTP 402 inițial rămâne necunoscut. Rezervare comună conservatoare:
0,36 USD din plafonul de 1 USD, nu din soldul de 5 USD. Latență completă:
p50 44,9 s, p95 72,9 s, maximum 76,4 s pentru aceste fragmente de două mesaje.
Primul conținut nu este măsurat în nonstreaming. Lock-urile au fost eliberate.

Concluzie: Continuitatea și etichetele de Reflecție sunt cele mai promițătoare aici;
Ascultarea are o eroare negativă nejustificată; Exprimarea și Clarificarea nu aplică
fiabil rubricile pe aceste exemple explicite. Claritatea are și un blocaj contractual
repetat. Nu există acceptare pentru motorul complet cu șase centre sau pentru produs.
Există motive doar pentru o eventuală verificare contextualizată de diagnostic,
cu atenție la aceste eșecuri, nu pentru a presupune că istoricul le va rezolva.
Nu pornește automat acea etapă. Reciprocitatea/Ritmul păstrează calculatoarele existente;
acest lot fără timestampuri nu le oferă validare suplimentară.

Codul v2 este fixat în cele patru fișiere `contract-v2.mjs`, `report-v2.mjs`,
`batch-v2.mjs`, `test-v2.mjs`; `package.json` conține comenzile noi. V1 și toate
încercările sunt păstrate. Publicarea integrală a codului în chat, cerută de proprietar,
rămâne de livrat după reluare: limita Codex a ajuns la 5% la încheierea lotului.
Nu au existat antrenări, alte modele, conversații reale, integrare sau deploy.

## Contract v2 și lot serial — 29 octombrie

Proprietarul a aprobat în bloc contractul v2, verificarea offline și cele 34 de
fragmente deja pregătite, cu același model, parametri, rubrici și referințe.
Fișierele de cod și rezultatele v1 nu au fost modificate. V2 folosește
`contract-v2.mjs`, `report-v2.mjs`, `batch-v2.mjs` și `test-v2.mjs` în același
director QA, nu un nou evaluator semantic.

`decision` este codificarea bijectivă a etichetei și motivului existente. Cele șase
coduri wire nu sunt șase clase. Exprimarea rămâne support/abstain. Schema include
enumuri pentru coduri și ID-uri disponibile; validatorul local păstrează verificările
pentru citate, roluri, lipsuri și relația A+B. Decodarea nu repară răspunsuri.
Validitatea este raportată separat pentru fiecare centru și pentru întreaga fereastră.

Pregătirea v2 este în `output/private-evaluation/2026-10-29-deepinfra-postanalysis-2`.
`fixtures.json` și `local-reference.json` sunt copii byte-identice din v1.
Promptul, schemele specifice intrărilor, planul și codul sunt fixate în `lock.json`;
digestul cererii fără credențiale este verificat și imediat înainte de fetch.
Verificări offline: 15 teste v2 și 12 teste v1 trecute, fără apeluri plătite.

Comenzi în proiect:

```powershell
npm run test:deepinfra:v2
npm run qa:deepinfra:v2
npm run qa:deepinfra:v2 -- --paid-qa
```

Ultima comandă este singura pornire plătită; secretul rămâne în mediul terminalului.
Lotul continuă serial după răspunsuri complete invalide sau semantic greșite, precum
și după trunchieri. Nu există retry sau reparare plătită. Oprim imediat pentru
autentificare/facturare, respingere 400/422, 429, buget/integritate, identitate model,
usage neutilizabil ori anulare; două erori tranzitorii consecutive opresc trecerea.
Nu modificăm promptul după rezultate.

Bugetul comun citește încercările v1+v2, cu rezerve conservatoare de 0,01 USD fiecare.
Cele 0,02 USD deja rezervate nu dispar; noul lot rezervă cel mult încă 0,34 USD.
Costul cunoscut nu este adăugat de două ori. Lock-ul comun este legat și de vechiul
`active-run.lock`, astfel încât runnerul v1 nemodificat nu poate porni concomitent.
Un proces întrerupt brutal nu își șterge automat lock-urile sau încercările.

Numitorii PLANIFICAȚI sunt 34 răspunsuri / 204 judecăți; raportul păstrează distinct
încercat, primit, complet, valid pe centru și valid integral. Numai 34 de celule au
referință fixată; celelalte 170 nu sunt punctate ca gold. Matricile de etichete brute
sunt diagnostic separat, iar rezultatele invalide rămân în numitorul complet.
Relevanța semantică a citatelor și explicațiilor necesită relectură documentată;
citarea exactă nu o demonstrează. Criteriile de produs rămân neschimbate.

Acest lot de 34 perechi fictive (17 RO, 17 EN; 26 principale, 8 dificile; 21 familii)
nu măsoară calitatea pe conversații Discovery întregi. Nu există antrenare, conversații
reale, integrare în aplicație sau deploy. După un rezultat justificativ, următorul
pas poate fi doar verificarea pe ferestre/conversații Discovery contextualizate.

## Actualizare de lucru — 29 octombrie

### Prima inferență completă după alimentare

Fragmentul RO dificil `SAC23-043da482f90b94caf591` a primit răspuns complet de la
modelul fixat (`finish_reason: stop`): 1.124 tokenuri input, 781 output,
41.032,8371 ms timp complet și 0,00036232 USD cost calculat din usage la tariful
fixat. Aceasta este o pereche A+B, nu o conversație Discovery lungă. Nonstreaming
nu permite raportarea timpului până la primul conținut; nu confundăm headerele cu acesta.

Contractul a fost respins: `clarity:decision`, `clarity:missing-relational-evidence`,
`continuity:decision`, `listening:decision`. Modelul a combinat `counter` cu
`unresolved_reference` în trei centre, deși instrucțiunea cere `observed` pentru
decizii; Claritatea nu citează A. Citatele existente corespund textului, dar aceasta
nu validează justificarea semantică.

Eticheta Claritate `counter` coincide cu singura referință fixată pentru acest
fragment. Celelalte cinci centre nu au gold fixat aici. Relectura AI locală constată
că negativele Continuitate/Ascultare nu sunt demonstrate de simpla lipsă a clarității
sau a dovezii de înțelegere; abținerile Exprimare/Clarificare/Reflecție sunt plauzibile,
nu validate independent. Nu schimbăm referințele după predicție și nu raportăm
un procent de acuratețe pe șase sarcini din această singură referință.

Relectura este păstrată distinct în
`output/private-evaluation/2026-10-28-deepinfra-postanalysis-1/review-SAC23-043da482f90b94caf591.json`.
Originalul răspunsului, promptul, schema și parametrii nu au fost modificați.
În total există două încercări: una HTTP 402 cu cost necunoscut și una completă,
invalidă contractual, cu usage cunoscut. Lotul s-a oprit conform protocolului; nu
pornește altă cerere, prompt, model sau relaxare a validatorului automat. API-ul a
funcționat, dar configurația nu are încă acceptare semantică ori pentru produs.

La cererea proprietarului, etapa DeepInfra activă, documentul, testul backend și
artefactele sale sunt din nou în proiectul principal. Restul testelor/documentelor
istorice rămân în arhiva separată. Comenzi directe: `npm run test:deepinfra` și
`npm run qa:deepinfra` (status fără API). Instrucțiuni curente în
`tools/qa/deepinfra-postanalysis/README.md`.

Există o încercare reală salvată, respinsă cu `provider-http-402`, fără rezultat
semantic sau usage. Originalele acestei încercări rămân intacte. Proprietarul a
confirmat apoi alimentarea contului cu 5 USD; aceasta nu reprezintă verificarea
automată a soldului și nu schimbă plafonul QA de consum de 1 USD. Nu există retry
automat și nu ștergem fișierele pentru a reutiliza un ID. Pregătirea din 28 octombrie
descrisă mai jos rămâne istorică, nu starea actualizată a contului.

**Recepție offline:** 34 fragmente pregătite, 24 teste trecute / 0 eșecuri; hashurile verificate, pornirea implicită nu face apeluri, sintaxa panoului și diff-ul țintit verificate. Rezultatul este păstrat în `verification.json`. Zero apeluri plătite/deploy. Interfața nu a fost executată în browser; compatibilitatea efectivă a schemei cu furnizorul și calitatea semantică RO/EN rămân nemăsurate. Blocajul curent este configurarea cheii/contului, nu o nouă aprobare de buget.

## Mandat și stare

Proprietarul a confirmat pregătirea QA și plafonul de **1 USD consum**, exclusiv pentru fragmente fictive existente. Candidatul unic rămâne `meta-llama/Llama-3.3-70B-Instruct-Turbo`. Referirea ulterioară la Llama 3.1 8B este verificare factuală, nu autorizație de schimbare a candidatului. Nu există descărcări de ponderi, antrenare, achiziții, deploy, procesare de conversații reale sau promovare a scorurilor.

**Blocaj de configurare:** în procesul local nu este configurat `DEEPINFRA_API_KEY` sau `DEEPINFRA_QA_TOKEN`. S-a verificat numai prezența variabilelor, fără citirea altor secrete, a fișierelor `.env` sau afișarea valorilor. Nu s-a făcut niciun apel DeepInfra. Rezultatele simulate ale testelor nu sunt inferențe ori evaluări semantice.

## Verificarea afirmațiilor despre limbi și 128k

[Fișa Meta Llama 3.1](https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct) și [fișa Meta Llama 3.3](https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct) declară opt limbi oficial susținute: engleză, germană, franceză, italiană, portugheză, hindi, spaniolă și thailandeză. Nu declară 30 de limbi oficiale incluzând româna, coreeana, japoneza sau rusa. Meta distinge generarea posibilă în alte limbi de atingerea pragurilor de performanță pentru limbile susținute. Nu deducem că româna este imposibilă; utilitatea ei pentru rubricile noastre este necunoscută până la inferența verificată.

8B/70B reprezintă numărul aproximativ de parametri, nu o „generație 9”. Fereastra de context 128k reprezintă limita de tokenuri pentru contextul modelului; nu este vocabularul tokenizerului și nu înseamnă 128.000 caractere. Reprezentarea diacriticelor/Unicode nu demonstrează înțelegerea semantică, cost identic sau latență identică între limbi. Nu promitem „fără lag suplimentar” din această specificație. Cu furnizorul extern, inferența nu folosește GPU-ul laptopului; rămân latența rețelei/furnizorului și lucrul UI, de măsurat.

## Ce s-a pregătit și ce NU este integrat

- `functions/conversation.postanalysis.deepinfra.js`: transport Node reutilizabil, model/endpoint/parametri fixați, secret numai pe server, limită de input/output, timeout, fără retry, fără logarea body-urilor de eroare sau a cheii.
- `tools/qa/deepinfra-postanalysis/`: adaptor peste rubricile/schema/verificările și raportarea existente; pregătire offline și pornire manuală serială; nu un alt model sau un nou evaluator de calitate.
- Pagina existentă `tools/qa/eight-center-flow.html` primește un panou care **citește numai artefactele locale salvate**, prin `panel.mjs`. Nu face inferență, nu primește cheia și nu poate trimite transcriptul aplicației. Nicio încărcare de model la deschiderea acestui panou.
- Nu s-a exportat un endpoint Firebase și nu s-a modificat `functions/index.js`. Pentru QA nu este necesar să publicăm sau să expunem un proxy încă neverificat. Un viitor callable pentru aplicație ar necesita Auth, App Check, autorizarea conversației, consimțământul participanților și buget tranzacțional comun. Acesta NU este livrat anticipat prin runnerul local.
- Home, E2EE, retenția și Analytics reale rămân neschimbate. Codul care salvează rezumatul criptat și șterge transcriptul NU este blocat acum de o cerere externă. Nu afirmăm că fluxul browser→backend autentificat→furnizor→rezumat criptat este deja integrat.

## Date și unitate

Director: `output/private-evaluation/2026-10-28-deepinfra-postanalysis-1/`.

34 fragmente existente: 17 RO, 17 EN. Pentru fiecare dintre cinci centre ternare se selectează câte un support/counter/abstain per limbă; Exprimarea are numai support/abstain. Se reutilizează textele și referințele asistate deja păstrate. Sursa de selecție este inventarul offline anterior, **nu modelul/configurația gpt-6.1-sol, care rămâne anulate**. Niciun original nu se schimbă.

Selecția preferă cohorta principală unde clasa există, apoi provocările construite, cu ID lexical drept departajare. Manifestul păstrează cohorta, familia și politica. Nu citește predicții pentru alegere. Traducerile/variantele rămân grupate; exemplele corelate nu devin conversații independente.

Fiecare intrare are numai A+B, două mesaje, zero istoric suplimentar. Se face **o cerere pentru întregul fragment**, cu toate șase centrele, nu șase cereri sau o buclă per centru. Aceasta este prima verificare pe infrastructura existentă, NU o probă pe o conversație lungă de descoperire. Sunt 204 judecăți cerute, 34 cu referință și 170 nepunctate. Nu fabricăm referințe pentru celelalte cinci centre per caz. Negativele artificiale și cohortele sunt identificabile; lotul mic nu are putere de acceptare de produs.

Reciprocitatea/Ritmul rămân în calculatoarele existente; aceste perechi fără timestampuri reale nu primesc ritm inventat. Nu se deduce disponibilitatea, interesul sau personalitatea.

## Prompt, schemă și măsurare

Prompt unic, rubricile existente și politica 2 a Exprimării, autori pseudonimizați, ID-uri exacte, fără ținte/etichete în textul trimis modelului. Instrucțiunile sunt separate de conversație. Schema semantică este proiecția celei existente, fără obiecte-exemplu cu valori-surogat. Se verifică citatele, ID-urile, A/B, clasele, motivele, lipsurile și substituenții prin adaptorul mecanic existent. Parametri: temperature 0, top_p 1, n 1, maximum 4096 output, standard implicit, nonstreaming, timeout 120 s. Nu se transferă chat template-ul sau `enable_thinking` de la Qwen.

[DeepInfra documentează json_schema strict](https://docs.deepinfra.com/chat/structured-outputs), iar [pagina modelului](https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo) indică JSON. Acceptarea efectivă a schemei noastre de acel endpoint este **încă neverificată**. Prima cerere autorizată testează acest lucru cu promptul fixat. O eroare de transport/schemă/contract oprește trecerea; nu se încearcă alt prompt, alt model sau reparare plătită.

Hashurile textelor, schemei, configurației și codului se verifică înainte de rulare. Încercările și rezultatele sunt fișiere separate, exclusive. Dublul start este blocat; o încercare deja rezervată nu se retrimite nici după crash. Raportul derivat poate fi regenerat din încercările păstrate. Modelele și rezultatele precedente nu se suprascriu.

Raportarea reutilizează `reportSemanticAcceptance`/typed-3 pentru celulele cu referință și ieșire contractual validă. Numitorul total planificat, rezultatele invalide, incomplete, neîncercate și cu facturare necunoscută sunt afișate separat; metricile condiționate nu se prezintă drept corectitudinea end-to-end. Semantica dovezilor și explicațiilor rămâne `null` până la relectura locală reală, cu proveniența evaluatorului; un citat exact nu le validează. Nu reetichetăm dezacordurile automat.

Măsurăm timpul total local până la rezultat și timpul până la headere. Nonstreaming nu măsoară primul conținut generat; nu-l inventăm din timpul headerelor. Usage și costul sunt păstrate când există. Lipsa usage după eșec rămâne cost incert, nu zero.

## Buget și oprire

Tariful verificat: 0,10 USD/milion input + 0,32 USD/milion output, standard. Se rezervă conservator 0,01 USD înainte de fiecare încercare; 34 încercări rezervă cel mult 0,34 USD, sub plafonul de consum aprobat de 1 USD. Rezerva NU este cost efectiv; nu este restituită automat după un timeout. Garda locală folosește dimensiunea UTF-8 plus o rezervă de framing, nu pretinde o numărare exactă de tokenuri API. Usage real este verificat față de gardă; orice anomalie oprește rularea.

Nu există apel paralel, retry, continuare automată a unui răspuns trunchiat sau căutare de prompturi. Un token DeepInfra cu model și spending_limit restrânse poate adăuga protecția furnizorului, conform [documentației de autentificare](https://docs.deepinfra.com/account/authentication); nu a fost creat automat și nu declarăm această protecție configurată.

Ctrl+C anulează fetch-ul local; nu promite retragerea datelor deja transmise sau anularea costului. Rezultatele/încercările salvate rămân. Dacă procesul este omorât brutal, lock-ul rămâne pentru verificare manuală; nu este șters automat pentru a permite o altă rulare concurentă.

## Pornire ulterioară, numai după configurare

Verificare fără apeluri:

```powershell
node tools/qa/deepinfra-postanalysis/run.mjs
```

După configurarea securizată a `DEEPINFRA_QA_TOKEN` sau `DEEPINFRA_API_KEY` în mediul procesului local, fără cheia în chat, Git sau frontend:

```powershell
node tools/qa/deepinfra-postanalysis/run.mjs --paid-qa
```

Nu s-a executat comanda plătită în această pregătire. Alimentarea minimă a contului și posibilitatea de plată trebuie verificate manual în dashboard; plafonul QA de 1 USD nu este suma minimă de alimentare. Fără card/reîncărcare automată adăugate de agent.

## Condiții pentru orice integrare reală ulterioară

Înainte de a modifica finalizarea reală trebuie demonstrate calitatea candidatului, compatibilitatea contractuală și costul. Apoi sunt necesare: consimțământ explicit pentru text extern, inclusiv al participanților relevanți; autorizare server-side a camerei; idempotency și rezervă globală în backend, nu doar lock local; timeout/termen de retenție finit; rezultat failed/cancelled la eșec; comportament la tab închis, refresh, revocare; criptarea rezumatului în browser; ștergerea textului fără cozi sau loguri clare. Dacă tabul este închis, nu promitem ștergere fizică la un anumit minut prin JavaScript care nu mai rulează.

Chatul poate păstra E2EE, dar analiza externă dezvăluie textul procesorilor autorizați. [Politica DeepInfra](https://docs.deepinfra.com/account/data-privacy) este declarația furnizorului despre retenție, nu dovada că numai participanții procesează textul. Datele Discovery private și jocurile nedezvăluite nu se trimit. Nicio asemenea activare reală sau publicare Firebase nu este autorizată de reușita QA.
