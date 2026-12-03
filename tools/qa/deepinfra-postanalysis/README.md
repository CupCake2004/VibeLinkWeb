# DeepInfra — etapa QA activă în proiect

Pentru închiderea experimentului `qa-listening-selection-2` și situația actuală
de produs, vezi [Starea V1](V1-STATUS.md). Secțiunile de mai jos păstrează
reperele și instrucțiunile istorice; ele nu autorizează relansarea probei.

## Reper curent confirmat — 8 noiembrie 2026

Păstrăm integral brațul `base` al comparației minimal/evidence-first, fără
combinarea variantelor pe centre. Identitatea exactă a promptului, schemei,
parametrilor, celor 24 de cereri și hashurilor este în
[baseline-reference.json](baseline-reference.json); explicația deciziei și
erorile bazei care rămân sunt în [baseline-reference.md](baseline-reference.md).
Candidatul și toate rezultatele sale rămân păstrate, dar nu avansează.
Este reper de dezvoltare, nu acceptare de produs. Această consemnare nu
autorizează alt apel, reformulare, antrenare, integrare sau deploy.

Comparația ulterioară a întrebărilor de verificare este închisă în
[criterion-check-checkpoint.md](criterion-check-checkpoint.md): 24/24 răspunsuri,
96 celule recitite; candidatul nu avansează (verdicte 75→72, explicații 73→69).
Baza confirmată nu este înlocuită. Nu relansa comanda istorică și nu porni
automat alt experiment. Raportul și toate răspunsurile candidatului sunt păstrate.

La cererea ulterioară a proprietarului, etapa următoare amână filtrul și verifică
analiza comună a celor șase centre plus cele două calculatoare locale, pe două
conversații întregi. Etapa este acum **încheiată**, fără filtrare:
[full-eight-checkpoint.md](full-eight-checkpoint.md). 24/24 răspunsuri complete;
144 celule recitite: 130 verdicte în acord, 125 cu explicație susținută,
113 integral corecte. Relectură AI, nu validare umană independentă; cinci
referințe disputate, fără counter în acest lot. Baza nu este suprascrisă,
iar extensia nu este declarată acceptată. **Nu relansa comanda plătită.**
Raportul complet și toate opt centrele pe fiecare participant sunt în
`output/private-evaluation/2026-11-08-postanalysis-full-eight-1/report.md` și
`participant-reviewed.md`. Reproducere offline fără scriere sau apeluri:
`node tools/qa/deepinfra-postanalysis/finalize-full-eight.mjs`.

Parserul v2 și reunirea offline sunt încheiate separat: **132/144 → 144/144**
secțiuni, fără schimbarea celor 130/125/113 rezultate semantice. Cele 132
secțiuni anterioare sunt păstrate: 121 identice, 11 scurtate doar pentru a
separa sufixele centrelor nerecunoscute. Textele/citatele și relectura originală
rămân intacte. Noua prezentare a tuturor celor opt centre pe participant este
`output/private-evaluation/2026-11-08-postanalysis-full-eight-parser-2/participant-presentation.md`;
diferențele exacte sunt în `organizational-diff.json`. 84 teste offline trec
(17 noi, 67 relevante existente). Nu sunt apeluri API, filtru sau scoruri.
Reproducere fără scriere: `node tools/qa/deepinfra-postanalysis/rebuild-full-eight-parser-v2.mjs`.

Candidatul ulterior este **încheiat și nu avansează**, în
[full-eight-grounding-checkpoint.md](full-eight-grounding-checkpoint.md): aceleași
24 contribuții / 144 celule; verdict 130→133, interpretare susținută 125→128,
integral 113→123. Citatele sunt 64/64 exacte, dar observațiile nejustificate
cresc 8→10 și există regresii protejate la Ascultare/Exprimare. Păstrăm baza
comună integral, fără amestec pe centre. Parserul v2 rămâne neschimbat;
prezentarea candidatului delimitează 143/144, iar relectura include fraza brută
rămasă. 101 teste offline de închidere/conservare trec. **Nu relansa comanda
plătită.** Reproducere offline: `node tools/qa/deepinfra-postanalysis/finalize-full-eight-grounding.mjs`.
Raportul, toate perechile și cele opt centre pe participant sunt în
`output/private-evaluation/2026-11-08-postanalysis-full-eight-grounding-1`.
Fără alt prompt/model/lot automat, filtru, integrare sau acceptare de produs.

## Istoric: v3 contextualizat

**Lot încheiat la 30 octombrie, 17:24 UTC. NU relansa comanda plătită.**
12 încercări / 11 răspunsuri complete / 1 timeout fără retry; 656/720 judecăți
valide mecanic și 9/12 conversații integral valide. Rezultatele nu sunt acceptare
semantică pentru produs. Cost v3 cunoscut 0,011433 USD, plus timeout cu cost
necunoscut; rezerva comună conservată este 0,463591 din plafonul de 1 USD.

Raportul final este `report-v3.md`, comparațiile/matricile sunt `comparison.json`,
iar exemplul complet pe participanți este `participant-example.md`, în directorul
de rezultat de mai jos. Cele 18 referințe AI contestate rămân neschimbate;
relecturile sunt AI post-predicție, nu validare umană independentă.

Reconstruirea offline a prezentării, fără API și fără modificarea referințelor:

```powershell
node tools/qa/deepinfra-postanalysis/finalize-v3.mjs
```

12 conversații fictive / 120 ture / 720 judecăți sunt fixate în
`output/private-evaluation/2026-10-30-deepinfra-postanalysis-3`.
V1/v2 sunt istoric, nu loturi de relansat.

Verificări și status, fără apeluri:

```powershell
npm run test:deepinfra:v3
npm run qa:deepinfra:v3
```

Comanda plătită de mai jos este istorică; lotul aprobat a fost deja consumat:

```powershell
npm run qa:deepinfra:v3 -- --paid-qa
```

Nu relansa după rezervare/eșec/completion. Rezerva suplimentară este 0,103591 USD,
nu cost deja consumat; plafonul comun rămâne 1 USD. Referințele sunt AI, nu validare
umană independentă. Secțiunile următoare descriu istoricul v1.

Din 29 octombrie, la cererea proprietarului, lucrăm direct din rădăcina
`C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb`. Numai această etapă a revenit
din arhivă. După încheiere o arhivăm din nou; nu reluăm experimentele precedente.

## Comenzi locale

```powershell
npm run test:deepinfra
npm run qa:deepinfra
```

Prima comandă rulează teste offline/mock, iar a doua verifică doar pregătirea.
Niciuna nu face apeluri DeepInfra. Folosiți același terminal în care a fost
introdus secretul în `DEEPINFRA_QA_TOKEN`, fără afișare sau persistență în fișiere.
Nu scrieți cheia în chat, frontend, surse, Git sau comenzi literale din istoric.

Pornire explicită a unui singur fragment NEÎNCERCAT, după aprobarea probei:

```powershell
npm run qa:deepinfra -- --paid-qa --one SAC23-043da482f90b94caf591
```

Nu porniți simultan două procese. Nu folosiți `prepare.mjs` pentru a rescrie
manifestele deja fixate. Promptul, schema, modelul și hashurile rămân neschimbate.

## Starea verificabilă

- Model unic: `meta-llama/Llama-3.3-70B-Instruct-Turbo`.
- 34 fragmente fictive, 17 RO și 17 EN; câte două mesaje, fără istoric suplimentar.
- Prima cerere, `SAC23-972877a3ce2c6454eb2d`, a primit HTTP 402. Nu există verdict
  semantic pentru ea și nu afirmăm cost zero: furnizorul nu a returnat usage.
- Fișierele `attempt-*`, `result-*` și raportul acestei încercări au fost mutate
  fără schimbarea conținutului în `output/private-evaluation/2026-10-28-deepinfra-postanalysis-1`.
- Proprietarul a confirmat ulterior alimentarea contului cu 5 USD. Aceasta nu este
  o citire automată a soldului și NU mărește plafonul de consum QA aprobat de 1 USD.
- Runnerul nu reîncearcă automat un ID rezervat. Comanda veche cu primul ID ar fi
  omisă, nu o nouă inferență. Păstrăm eșecul și verificăm următorul fragment fixat.
- Reciprocitatea și Ritmul păstrează calculatoarele existente. Nu calculăm timpi
  inventați pentru perechi fără timestampuri.
- Nu se fac antrenare, integrare cu transcripturi reale, schimbări E2EE sau deploy.

Arhiva comună rămâne în `C:\Users\MIHAI\Documents\Proiect\Documentatii si teste\VibeLinkWeb`.
Registrul revenirii active este `relocation/deepinfra-active-return-20261029.json`
în acea arhivă. Contractul comun Qwen este doar o dependență de rubrică/validator:
nu este încărcat sau executat vreun model Qwen.

Pregătire backend branched-1, exclusiv offline:
`node --test tools/qa/deepinfra-postanalysis/test-runtime-contract.mjs`.
Raport: `output/private-evaluation/2026-11-02-postanalysis-backend-preparation-1/report.md`.
Suita nu citește cheia și nu activează callable-ul, conversații reale sau scoruri.

Flow-2: `output/private-evaluation/2026-11-02-postanalysis-flow-2/report.md`.
`probe-real-schema.mjs` este ÎNCHIS după singura încercare autorizată, timeout120s, fără răspuns/usage; nu îl relansa. Cumul rezervat1,004051 USD, plafon finit1,01 USD, cost necunoscut păstrat. Nu există acceptare semantică sau de produs.
Testele curente rămân exclusiv offline prin `node --test tools/qa/deepinfra-postanalysis/test-runtime-contract.mjs`.
