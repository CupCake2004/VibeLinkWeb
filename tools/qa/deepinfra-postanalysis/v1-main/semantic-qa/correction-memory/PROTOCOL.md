# Analiza V1 — memorie de corecții, QA izolat

Nicio conversație reală, nicio integrare în producție, nicio activare a
scorurilor. Baza Llama direct + parser v3 și proba istorică rămân intacte.
Parserul v3 nu furnizează voturi. Fluxul folosește verdictul și ID-urile
declarate explicit sub contractul `analysis-v1-observations-1`.

## Ce comparăm

1. **Aceeași configurație Qwen, fără memorie vs. cu memorie înghețată.**
   Mesajul `system` pornește în ambele brațe de la ultima variantă
   executată, verificată față de arhivă, și primește aceeași delimitare
   între date și instrucțiuni. Numai în brațul cu memorie se adaugă blocul
   cu lecțiile selectate. Același JSON Schema, aceiași parametri, exact
   același mesaj `user` cu prefixul până la B, ID-urile și autorii.
   Înlocuirea modelului este testată offline și pentru Llama, fără apel
   Llama inclus în această probă.
2. **Lot nou:** 4 conversații fictive (2 RO, 2 EN), 16 contribuții,
   96 judecăți per braț, dintre care 95 decisive. Fixăm 18 celule
   importante și o dispută în referințele din dosarul probei. Referințele
   sunt AI, nu aur independent; nu intră în inferență. Nu reutilizăm
   replicile din biblioteca de dezvoltare. Disputa se prezintă separat
   și nu contribuie la numărători sau bare comparative.
3. **Recuperare locală:** căutare pe taguri, normalizare a diacriticelor
   numai pentru potrivire, ponderi B/A/istoric 4/2/1. Maximum trei lecții
   per țintă, maximum una per centru dintre cele recuperate, în limba
   conversației. Fiecare lecție vine cu un contrast explicit. Nu
   returnăm ID-urile lecțiilor sau artefactele istorice către model.
   Tagurile și scorul de căutare sunt disponibile în manifest.
   Nu folosim FAISS pentru o bibliotecă de 12 lecții fără dovadă că e
   necesar. Potrivirea lexicală este o euristică, nu un scor semantic.
4. **Execuție:** 16 perechi, 32 apeluri Qwen maxim, maximum două cereri
   simultane; alternăm ordinea de pornire, cu barieră înaintea perechii
   următoare. O singură încercare pentru fiecare contribuție și braț.
   Nu există retry, fallback, Omega sau feedback în probă. 360 s până la
   antete, 30 s pentru corp, 390 s per apel, 10 s rezervă la salvare,
   110 minute pentru lot. Marcajele persistă înainte de dispatch.
   La întrerupere, păstrăm rezultatele primite și rezervarea cererilor
   incerte, distingem cererile netrimise și nu reluăm automat.

## Criteriu stabilit înaintea cererilor

Brațul cu memorie trebuie să aibă mai puține contra false și mai multe
celule integral susținute, fără pierderea vreunui contra susținut deja
sau a vreunei celule importante deja susținute. Niciun centru × limbă
nu poate pierde din creditul integral total sau crește contra false.
Omisiunile și `A₀` ratate nu pot crește. Ambele brațe trebuie să fie
complete mecanic. Un contra fals este un `counter` care contrazice
referința decisivă sau nu are justificare/dovadă suficientă. Lipsa
tehnică nu se califică drept abținere sau omisiune semantică.

După sigilarea predicțiilor, relectura offline separă verdict, atribuire,
sensul/suficiența dovezilor, justificare, contra false, abțineri și
`A₀`. Raportul arată tranzițiile pe aceleași celule, pe limbă și centru,
conversație, participant, disponibilitate, cost estimat și durată.
Creditul integral cere și asocierea corectă a persoanei; un ID valid nu
dovedește sensul. Relectura rămâne AI cu referințele vizibile.

Predicțiile și referințele trec prin calculatorul și proiecția existente
pe două instantanee fictive ale recepțiilor V2, fiecare cu primele trei
conversații distincte și eligibile verificate pentru P1/P2. Folosim `indicatorNode` și
`presentIndicator` pe același rezultat. Simularea strict mecanică este
doar pentru a măsura cât ar deforma o eroare bara sau textul, nu pentru
publicare. Cealaltă proiecție numără numai observațiile susținute prin
relectură separată. Nu folosim referința ca selector automat. Păstrăm
valorile nule, orice apariție/dispariție și diferențele de text RO/EN.
Reciprocitatea și Ritmul folosesc turele și intervalele sintetice,
calculate local; nu intră în numitorul semantic. Nicio formulă, regulă
`3/3` sau randare nu este înlocuită.

Trecerea comparației ar susține păstrarea mecanismului pentru pasul
următor, nu activarea. Criteriul existent V1, verificarea în emulator
cu doi participanți și livrarea rezumatului minim criptat rămân condiții
separate. Dacă evaluatorul nu termină, politica de ștergere nu se schimbă.

## Două componente separate, fără apeluri aprobate aici

- **Reîncercarea ghidată:** în dezvoltare, o singură reîncercare numai
  pe un răspuns complet și un feedback verificat, legat prin hash de
  cerere și răspuns și prin citate exacte de prefix. Se salvează ambele
  răspunsuri și diferențele pe toate cele șase centre. O lecție verificată
  poate pregăti o versiune editorială nouă, inactivă. Modelul nu poate
  promova o lecție și nu poate rescrie biblioteca sau probele. Nu există
  în acest manifest un apel plătit cu feedback.
- **Omega:** fără memorie de stare, cu diagonala sau cu matricea
  completă, pe aceleași indicii tipizate și legate de surse. Folosește o
  matrice cu valori reale (caz particular hermitian), cu efecte
  de tip proiector normalizat; scorurile sunt interne. O abținere,
  o lipsă sau un indiciu doar din istoric nu dau o măsurare de țintă.
  Contrastul folosește același evaluator de relație pentru A și
  alternative alese editorial din prefix. Contrastul ambiguu nu
  modifică verdictul. Demo-ul arată diferența numerică pe două cazuri
  etichetate manual, nu câștig semantic măsurat. Omega rămâne oprit.

## Verificare și autorizare

Din repo:

```powershell
$qaMemoryPath = 'tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/correction-memory'
node --test "$qaMemoryPath/test.mjs"
node "$qaMemoryPath/omega-demo.mjs"
node "$qaMemoryPath/trial.mjs" --verify
```

Manifestul îngheață 32 de corpuri exacte, versiunea bibliotecii,
referințele, fișierele de cod și regulile. Bugetul păstrează rezervările
istorice. Rezerva propusă folosește tariful [DeepInfra standard](https://deepinfra.com/pricing),
fără reducere din cache: Qwen 0,09 USD / milion input și 0,55 USD /
milion output. Numărul defensiv de tokenuri input este lungimea corpului
în UTF-8 + 4096; plafonul output este 2304/cerere. Se rezervă 125% și se
rotunjește în sus la microdolar pentru fiecare cerere. Nu este o predicție
a facturii. Înaintea execuției aprobate, o citire separată a registrului
cloud validează că valoarea și controlul pilotului nu s-au modificat față
de ultima recepție. Dacă există o diferență, nu se trimite nicio cerere.
Cheia rămâne în mediul procesului, niciodată în artefacte.

`Start-CorrectionMemory.ps1` fără parametri face numai verificarea
offline. Varianta `-PaidQa` cere hashul, plafonul cumulat și confirmarea
explicită a proprietarului. După rulare, `evaluate.mjs --template` creează
fișele de relectură. Relectura salvează `semantic-review-control.json`
și `semantic-review-memory.json`, apoi `evaluate.mjs --report` verifică
hashurile și generează raportul, fără a rescrie predicțiile.
