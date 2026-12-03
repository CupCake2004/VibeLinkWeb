# Validare semantică V1 — protocol fixat înainte de predicții

**O singură rulare QA, neautorizată de pregătire.** Modelul, endpointul,
setările și rubricile Llama rămân cele ale bazei. Adaptorul candidat
`qa-llama-v1-observations-1` înlocuiește instrucțiunile de ieșire în proză
și schema `analysis` cu un obiect cu șase chei de centre. Fiecare conține
verdictul, ID-urile mesajelor și justificarea; Exprimarea distinge explicit
abținerea generică de `A₀`. Modelul nu declară UID, cameră sau rolul sursei:
adaptorul le leagă de autor, țintă și prefixul pus efectiv în cerere și
validează contractul V1. Nu deduce verdict din justificare sau parser.
Forma exactă de pe fir este în `schema.json` și în cele 16 corpuri înghețate.
Compatibilitatea exactei scheme nu este încă observată la endpoint.

Lotul `semantic-holdout.mjs`, hashul referințelor și cele două ferestre sunt
neschimbate: 4 conversații, 16 contribuții, 96 de celule. O cerere serială
per contribuție, cu prefix până la B, în ordinea RO-01 → RO-02 → EN-01 →
EN-02, câte `t0–t3`. Fără referințe în cereri, rezultate precedente, exemple
rezolvate, retry, fallback sau relansare a bazei. Limitele pe cerere și
registrul conservator sunt în manifest. Runnerul oprește înainte de
trimitere dacă nu mai are întreaga fereastră rezervată sau dacă nu coincid
integritatea, registrul local ori starea cloud citită strict pentru buget.
Nicio scriere cloud, niciun cont real și nicio livrare cloud în această probă.

## Evaluare (criteriile deja fixate)

1. **Înaintea comparației** se salvează răspunsul brut și starea mecanică
   per celulă, fără consultarea referinței. Fiecare recepție și sumarul
   predicțiilor sunt sigilate cu hashuri. Lipsa tehnică nu este abținere;
   JSON valid nu înseamnă că sursa sau interpretarea este corectă. Dacă
   execuția se întrerupe înainte de sigiliu, nu se reia. Se conservă
   artefactele și se reconciliază offline ce a putut fi salvat.
2. **Relectură offline**, prin `node .../review.mjs --template`, apoi
   `semantic-review.json`, completat separat pe copie; `--report` verifică
   sigiliul și compară cu referințele înghețate. Relectura este AI, nu umană
   independentă. Se verifică pentru fiecare celulă măsurabilă: autorul și
   titularul afirmației, sensul și suficiența surselor, justificarea,
   lipsa reală invocată pentru abținere sau incertitudine, și prezența
   unui comportament contrar pentru fiecare `counter`. O ancoră alternativă
   poate fi suficientă. Nu se repară ID-uri, proză sau verdicte. La Exprimare,
   se evaluează `A₀` explicit separat, iar o abținere generică nu intră în
   numitor. Un verdict în acord nu primește credit integral dacă motivul
   sau dovada sunt greșite. Comportamentele nemăsurate tehnic nu devin
   omisiuni semantice. Rezultatele se raportează pe centru, limbă și celulă.
3. **Impact:** ambele ferestre trec predicțiile și referințele prin aceeași
   proiecție și același calculator, la aceleași contribuții. Proiecția de
   diagnostic numără verdictul declarat dacă a trecut doar verificările
   mecanice. Acesta este efectul care *ar* apărea dacă o clasificare greșită
   ar intra în calcul, nu o acceptare de produs. Nu folosim relectura ca să
   selectăm predicțiile favorabile sau să reparăm predicțiile. Raportăm pentru
   fiecare participant și centru: barele, diferența în pp unde există ambele,
   apariția/dispariția lor și textul RO/EN, inclusiv schimbarea etichetei
   numerice separat. Disputa `V1-HOLDOUT-EN-01:t3:listening` este arătată ca
   atare, iar în comparația decisivă rămâne `inconclusive` în ambele brațe.

Nu propunem activarea dacă rămâne un vot acceptat fără susținere, cu autor,
rol sau moment greșit, o diferență de bară/text provocată de interpretare,
sau dacă lipsurile tehnice împiedică stabilirea acestor condiții. Raportăm
omisiunile și când nu schimbă un indicator. Trecerea acestui lot mic
demonstrează doar criteriul QA pe cele patru conversații, nu lansarea,
aprobarea procesării externe sau livrarea criptată la ambii participanți.
