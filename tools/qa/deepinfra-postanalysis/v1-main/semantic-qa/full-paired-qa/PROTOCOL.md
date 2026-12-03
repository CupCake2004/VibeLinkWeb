# Analiza V1 — o singură comparație completă Llama/Qwen

**Nicio cerere înainte de aprobarea manifestului și a plafonului.** Lot
de dezvoltare deja inspectat: aceleași patru conversații RO/EN și aceleași
16 contribuții. Fiecare dintre cele 16 valuri trimite în paralel o cerere
Llama și una Qwen pentru aceeași țintă. Maximum două simultane, 32 în total;
fără retry, fallback, altă variantă ori test punctual. Limita totală de timp
este aceeași ca pentru un lot serial de 16, din cauza barierei dintre valuri.

Intrarea de bază este exact corpul arhivat pentru fiecare dintre cele 16
cereri Llama „dovada întâi”, verificat cu hashul anterior. Mesajul `user`
rămâne identic. Singura schimbare pentru Llama este revizia `system.txt`.
Între cele două corpuri noi, diferă **numai `model`**; aceeași schemă,
parametri trimiși și limită de output. Tokenizarea, viteza, costul și
configurația internă a furnizorului sunt distincte, nu controlate de prompt.
O respingere HTTP pentru incompatibilitate oprește încercarea, fără ajustare.

Diferențele aprobabile din `changes.json` explică erorile istorice, dar
acel fișier și referințele nu intră în cereri. Promptul nu conține replici,
ID-uri de caz sau rezultate așteptate. Nu se schimbă definițiile centrelor,
schema, validatorul, judecățile istorice sau calculatorul.

Per model se planifică 96 celule semantice. `V1-HOLDOUT-EN-01:t3:listening`
rămâne singura dispută, prezentată separat și neutralizată simetric în
comparația decisivă a afișajelor. Reciprocitatea și Ritmul sunt recalculate
local din aceiași timpi fictivi și aceleași ture; nu intră în numitorul 95.

## Raport offline după sigilarea predicțiilor

1. `node …/evaluation.mjs --template` după încheiere; relectura se salvează
   în `semantic-review-llama.json` și `semantic-review-qwen.json`. Nu se
   rescriu răspunsuri, dovezi, referințe sau vechea relectură; compatibilitatea
   JSON nu este susținerea interpretării. Relectura e AI, nu independentă.
2. `node …/evaluation.mjs --report` produce două comparații **distincte**:
   Llama vechi → Llama nou (prompt), Llama nou → Qwen nou (modele, exact
   același prompt). Per centru și limbă: acoperire, verdicte, integral,
   omisiuni, abțineri, `A₀`, atribuiri, contra insuficiente, fiecare regresie
   și corectare. Se arată planul complet și numai celulele disponibile în
   ambele; o lipsă tehnică nu devine abținere sau regresie semantică.
3. În ambele ferestre fixate, toate cele opt centre rămân în același
   calculator și afișaj. Raportul arată bara și eticheta, diferența în pp,
   apariție/dispariție și textul RO/EN, plus aceleași criterii față de
   referință. Simularea numără observațiile admise mecanic fără să le
   completeze din relectură. Voturile nejustificate sau schimbarea barei/
   textului față de referință nu sunt acceptare de produs.

Totalul nu ascunde o regresie pe centru. Se raportează ca rezultat mixt
atunci când îmbunătățirile coexistă cu regresii. Rezultatul măsoară
comportamentul pe cazurile cunoscute, nu performanța pe conversații noi.
Fără deploy, activare, relee, conturi sau conversații reale.
