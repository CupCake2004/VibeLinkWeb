# Analytics — legătura dintre date și Sinapsă

Auditul inițial și implementarea vizuală ulterioară sunt offline.
Nu s-au pornit conversații, acces Firebase sau apeluri la modele.
Au rămas neschimbate formulele, pragurile și comutatoarele de activare.

## Situația înainte de legătura vizuală

Proba v4 a demonstrat observația locală și criptată, nu un scor. Doar
P2 păstrează codul `offered-choice` după reîncărcare, iar P1 are un rezumat
valid, fără observații. Rezumatul conține coduri distincte pe cameră,
fără numărul de ocazii eligibile, observații contrare sau numărători de
frecvență. Codul acceptat se afișează ca text în interfața de observații
QA. Nu intră în calculatorul semantic.

Calculatorul, bara, eticheta și luminozitatea nodului sunt conectate
pentru valori disponibile. Rezultatele insuficiente sau indisponibile
nu primesc bară și nu sunt prezentate drept 0%. Mapping-ul actual trimite
`value/100` către atributul de luminozitate `aTone`.

Raza nodului `aRadius` este definită de configurația grafică. Lățimea
impulsului are o constantă în shader, iar faza și viteza vin din generarea
filamentelor. Selectarea unui centru evidențiază firele sale, dar scorul
nu le schimbă impulsurile. Dimensiunea nodului și cea a luminilor încă
nu codează un procent.

Reciprocitatea are o pondere factuală (`100 × ture proprii / ture totale`),
nu o țintă de 50% sau o notă. Ritmul are mediană în secunde și număr
de intervale, fără conversie aprobată la procent. Activarea V1 generală
rămâne oprită, iar stocarea intervalelor rămâne izolată pentru QA/test.

## Dovezi din auditul inițial

- Browser Chrome cu WebGL software, fără rețea externă: Ascultare la
  **20% → 80%** schimbă bara, eticheta, atributul de luminozitate
  **0,2 → 0,8**, dar nu raza și nici datele filamentelor sau lățimea
  impulsurilor. Alegerea centrului schimbă doar evidențierea firelor
  sale. `offered-choice` afișează text la Exprimare, cu zero bare.
  [Testul](analytics-synapse-score-visual-check.mjs) folosește date
  fictive și injectează o sondă de citire numai în browserul de test.
- 50/52 teste Node au trecut. Două teste de replay Qwen s-au oprit
  la `qa-source-changed`, înainte de evaluarea semantică: fișierul
  `frontend/analytics/analytics.factual.mjs` are alt hash decât cel
  fixat de manifestul istoric. Nu au fost relaxate hashurile sau
  rescrise rezultatele istorice.

## Decizia tehnică

Legătura vizuală rămasă poate fi implementată și verificată offline cu
valori fictive sau măsuri factuale: aceeași valoare validă controlează
bara, raza centrului și lățimea impulsului pe firele pe care le
alimentează. Păstrăm distinctă evidențierea la selectare, fără scoruri
pentru legături, iar datele indisponibile rămân neutre și distincte de
un 0% măsurat. Ritmul rămâne în secunde.

Activarea semantică este o decizie separată. Cere numărător și
numitor măsurat independent pe centru, acoperire suficientă pe cazuri noi
și abțineri/lipsuri păstrate distinct. O alegere observată o dată nu
demonstrează „100% Exprimare”; nici un rezumat gol nu demonstrează 0%.
Atât QA E2EE v4 cât și testul vizual rămân dovezi tehnice, nu acceptare
semantică pentru produs.

## Legătura vizuală implementată

Pentru o valoare validă, același `s = bară / 100` modifică luminozitatea,
raza de bază prin factorul `0,8 + 0,5 × s` și lățimea impulsului prin
`12 + 16 × s` în unitățile scenei. Fiecare fir preia lățimea centrului
de care este ancorat; firele libere păstrează lățimea decorativă 20.
Nu s-au schimbat geometria firelor, faza, viteza sau numărul lor.
Evidențierea la selectare continuă printr-un uniform separat.

Chrome/WebGL, cu date fictive și fără rețea externă:

- Ascultare: bară **20 → 80%**, rază **41,4 → 55,2**, lățime a
  impulsului **15,2 → 24,8**. Valorile lățimii sunt citite din
  uniformul programului WebGL activ. Schimbarea unui centru nu schimbă
  raza sau lățimea celorlalte; selectarea lui nu schimbă valorile.
- Exprimare: **0% măsurat** are bară, etichetă și raza/lățimea minimă;
  **indisponibil** are tratament neutru, fără procent sau bară.
  `offered-choice` afișează numai textul observației, fără bară.
- Reciprocitate: 5 din 10 ture în fixture, 50% pondere.
  Ritm: mediană de 11 s, fără procent sau scalare bazată pe un procent.

[Testul browser actualizat](analytics-synapse-score-visual-check.mjs)
și 44 de teste Node pentru calculator, rută și observații au trecut.
Nu am reexecutat replay-urile istorice oprite anterior la hashul sursei.
