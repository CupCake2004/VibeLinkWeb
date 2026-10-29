# DeepInfra — etapa QA activă în proiect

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
