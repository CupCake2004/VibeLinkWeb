# DeepInfra după conversație — pregătire QA, 28 octombrie

## V3 contextualizat — lot încheiat, 30 octombrie

Cele 12 cereri aprobate au fost executate serial în PowerShell-ul proprietarului,
fără retry, alt model, continuări plătite ori modificări după predicții. Datele,
referințele, promptul, schema și sursele de inferență sunt cele fixate înaintea
rulării. Finalizarea `completion.json` este la 17:24:18 UTC, după aproximativ
33 min 56 s. Nu mai trebuie relansată comanda plătită.

- 12 încercări; 11 răspunsuri primite și complete. `CTX3-RO09` a expirat la
  300,021 s; costul său rămâne necunoscut, nu zero.
- 720 judecăți planificate; 660 primite; 656 valide mecanic. 9/12 conversații
  sunt integral valide. Cele 60 lipsă nu sunt abțineri.
- Patru celule invalide: Clarificare EN06/t8 și EN11/t6 fără dovadă A;
  Exprimare EN11/t1 și t7 au abstain, dar dovezi nepermise. Celelalte centre
  rămân raportate. Nu s-au șters dovezi ori reparat răspunsurile post-hoc.
- 857 locatori furnizați au fost rezolvați în original. Nu s-au găsit citate
  străine, ulterioare țintei sau corupte. Aceasta NU certifică relevanța lor;
  relectura a găsit selectarea unor propoziții nepotrivite sau insuficiente.
- 594/660 etichete citibile coincid cu referințele AI fixate; numai 592/720
  sunt simultan complete, valide mecanic și coincidente. Acesta nu este un
  procent de corectitudine independentă sau acceptare pentru produs.

Costul v3 calculat din usage și tariful fixat: **0,011433 USD cunoscuți**, plus
costul necunoscut al timeoutului. Cunoscut comun v1+v2+v3: **0,02240808 USD**.
Rezerva conservatoare comună rămâne **0,463591/1 USD**, cu două încercări de
cost necunoscut (HTTP 402 istoric și timeout v3). Nu se afirmă debitul efectiv
al facturii. Cele 5 USD alimentate nu au extins plafonul QA.

Latențele răspunsurilor complete: 62,777–241,952 s, mediană 142,663 s. Timeoutul
este raportat separat. Transportul non-streaming nu măsoară primul token.
Nu extrapolăm la conversații reale de 15–30 minute, live sau grupuri.

| Centru | Coincidente RO / 60 | Coincidente EN / 60 | Constatare |
| --- | ---: | ---: | --- |
| Claritate | 47 | 59 | Bună concordanță predominant pe support; clase absente; confundă uneori încălcarea unei cereri cu neinteligibilitatea. |
| Continuitate | 49 | 55 | Bună concordanță pe exemplele prezente; counter lipsește din referințe; tranzițiile naturale au cazuri contestate. |
| Ascultare | 45 | 51 | Recunoaște restricții explicite, dar atribuie uneori preluarea informației fără dovadă. |
| Exprimare | 42 | 47 | Întrebări/fapte considerate poziție proprie; două etichete EN corecte sunt contractual invalide. |
| Clarificare | 43 | 51 | Ratează cereri explicite; recall support pe răspunsurile complete 3/7 RO și 3/8 EN. |
| Reflecție | 48 | 57 | Multe abțineri corecte ascund ratarea reconsiderărilor; recall support pe cele primite 2/4 RO și 3/6 EN. |

Numitorii RO includ cele 10 ținte lipsă per centru ale conversației expirate.
Metricile complete, precizia/recall pe clase și matricile, separate RO/EN și
principal/dificil, sunt în `comparison.json`; explicațiile în `report-v3.md`.
Lot principal: 443/480 etichete coincidente; dificil: 151/240, dintre care
60 indisponibile tehnic. Comparația nu este o estimare a prevalenței naturale.

Relectura AI post-predicție acoperă 660 celule, în 12 fișiere de review (unul
consemnează exclusiv lipsa răspunsului). Nu înlocuiește doi evaluatori umani.
Au fost identificate **18 celule cu referință AI contestabilă**, păstrate
neschimbate. Exemple: inițierea unei clarificări, o propunere proprie versus
un fapt exterior, reafirmarea unei limite personale și relevanța pentru
istoric versus ultima intervenție. Nu am mărit metricile prin excluderea lor.

Erorile neechivoce rămân distincte: RO01/t4 ratează răspunsul „Cele pe care le
rotești…” la întrebarea rotești/apeși; RO01/t5 ratează „Credeam… acum văd…”;
EN12/t4 recunoaște încălcarea confidențialității la Ascultare, dar o propagă
nejustificat în Claritate și Continuitate. Motivele unor abțineri sunt greșite
chiar când eticheta abstain coincide. Nu avem o precizie independentă măsurată
pentru toate explicațiile și dovezile; problemele lor sunt localizate în review.

**Decizie:** traseul tehnic după încheiere funcționează pentru aceste conversații
fictive scurte; evaluatorul semantic nu este acceptat pentru produs. Claritatea
și Continuitatea sunt mai promițătoare pe clasele reprezentate, nu închise.
Următorul pas justificat este adjudecarea offline a referințelor contestate și
a graniței inițierii clarificării, separat de erorile certe ale modelului. Nu se
lansează automat alt prompt, lot, model, antrenare sau integrare.

Exemplul complet pe ambii participanți, cu toate cele opt centre, este
`participant-example.md`, ales ca prima conversație din manifest, nu cel mai bun
rezultat. Păstrează inclusiv erorile, cu avertisment QA. Gruparea prezentării
este deterministă și păstrează dovezile per țintă; nu există apel de rezumare.
Reciprocitatea/Ritmul folosesc calculatoarele existente pe timestampuri sintetice,
fără profilare de personalitate, disponibilitate sau interpretare de calitate.

Verificări finale: 38 teste offline trecute; validările celor 11 răspunsuri au
fost reproduse din brut; v1/v2 și sursele/artefactele fixate au hashurile păstrate.
Nu există conversații reale, scoruri activate, antrenare sau deploy. Cele patru
surse noi de cod, inclusiv finalizatorul offline, și `package.json` sunt livrabilele
de cod ale etapei; corpusul JSON și rapoartele sunt artefacte distincte.

## V3 contextualizat — snapshot istoric de pregătire, înaintea apelurilor

Implementarea este în `contract-v3.mjs`, `batch-v3.mjs`, `test-v3.mjs`;
corpusul este în `corpus-v3.json`, în directorul QA DeepInfra existent.
V1/v2 și cele șapte erori semantice cunoscute rămân păstrate.

Manifestul fixat în `output/private-evaluation/2026-10-30-deepinfra-postanalysis-3/`
are 12 conversații fictive, 6 RO / 6 EN, 8 principale / 4 dificile, 12 familii,
120 mesaje/ture și 720 judecăți pentru ambii participanți. Cele 48 ținte de control
nu limitează analiza. Contextele includ conversații informale, planificare,
opinii, restricții, atribuiri și Discovery. Toate au doi participanți; grupurile,
distribuția traficului real și conversațiile mai lungi nu sunt validate.

Toate intră estimativ într-un singur apel per conversație: 12 cereri, fără
trunchiere de istoric. Garda inputului serializat este 16.307–16.851; fiecare
cerere are maximum 16.384 tokenuri output, timeout 300 s și gardă răspuns 2 MiB.
Prototipul neutru de ieșire are 12.545–13.349 bytes; estimarea de 9.665–10.268
tokenuri folosește bytes/2 × 1,5 + 256, nu un tokenizer exact. Nu garantează
finalizarea. Limitele și împărțirea au fost fixate înainte de predicții.

Rezerva se calculează separat per cerere din inputul efectiv serializat plus
4.096 rezervă pentru framing/schemă și maximumul outputului, la 0,10 / 0,32 USD
per milion, marjă 25%, rotunjire în sus la microdolar. Total nou: **0,103591 USD**;
împreună cu rezervările v1/v2 păstrate: **0,463591 USD din plafonul de 1 USD**.
Acestea sunt rezervări, nu costuri măsurate. Runnerul reverifică bugetul întregului
manifest sub lock-ul comun înaintea primei cereri și apoi fiecare încercare.

Textele și cele 720 de referințe sunt AI, fixate înainte de predicții, nu adnotări
umane independente sau aprobări individuale ale proprietarului. Concordanța cu
ele nu reprezintă validare independentă. Distribuția nu este echilibrată artificial:
Continuitatea și Reflecția nu au counter; Claritatea nu are counter RO ori abstain
EN; Clarificarea nu are counter EN. Aceste capacități nu pot fi demonstrate de lot.
Zero perechi sunt identice cu cele 34 v2; aceasta nu demonstrează absența tuturor
parafrazelor din arhiva istorică. Nu există fitting, antrenare sau conversații reale.

Dovezile sunt selectate prin ID-uri de segmente și extrase local din snapshotul
original cu intervale Unicode și hash. Citarea A la Claritate nu este universală;
relațiile și referințele care depind de context rămân verificări semantice separate.
Locatorii ulteriori lui B sunt respinși, fără a pretinde izolarea raționamentului
de textul ulterior vizibil. Prezentarea este calculată local, separat pe participanți,
fără apel de rezumare. Reciprocitatea/Ritmul folosesc calculatoarele existente;
timestampurile corpusului sunt sintetice, nu o nouă probă de timing în aplicație.

Au trecut **38 teste offline** (11 v3, 15 v2, 12 v1), inclusiv transport simulat,
resolver Unicode, limite temporale, snapshot modificat, clase, lipsuri, dubluri,
buget variabil și raportare pe participanți. Un control suplimentar pentru bugetul
întregului lot a fost fixat înainte de orice încercare; lock-ul precedent este
păstrat în `lock-preflight-1.json`. Datele, referințele și protocolul au rămas aceleași.

**Blocaj:** cheia nu este configurată în procesul agentului. Nu s-a extras din
memoria sau terminalul altui proces. Sunt 0 încercări v3, 0 răspunsuri și nicio
măsurare de calitate, latență sau cost v3. `results.json` păstrează explicit
indisponibilitatea, nu completează cu abțineri ori analize inventate.

Proprietarul a aprobat rularea integrală; în PowerShell-ul cu cheia configurată:

```powershell
npm run qa:deepinfra:v3 -- --paid-qa
```

Nu relansa după rezervări sau `completion.json`. Răspunsurile complete invalide
continuă lotul; cele incomplete rămân indisponibile pentru prezentare, fără
continuare plătită. Auth/billing/schemă/buget/integritate/usage opresc; două erori
tranzitorii consecutive opresc. Nu există retry, alt model sau reformulare.

Rămân inferența, relectura semantică documentată, rezultatele pe conversație și
exemplul real al prezentării. Publicarea integrală a celor trei fișiere noi de cod
și a `package.json` în chat rămâne pentru livrarea finală. Nu există scoruri active,
integrare în aplicație sau deploy.

## Audit offline al rezultatelor v2 — 30 octombrie

### Domeniu și conservarea rezultatelor

S-au recitit promptul fixat, schema, validatorul, cele 34 de răspunsuri brute și
cele 34 de referințe. Nu s-au efectuat apeluri API, inferențe, antrenări, retry,
reparații ale răspunsurilor sau deploy. Modelul rămâne
`meta-llama/Llama-3.3-70B-Instruct-Turbo`. Codul și punctajele v1/v2 sunt păstrate.
Aceasta este relectură AI post-predicție, nu adnotare umană independentă.

Verificarea `verify()` a trecut: cele cinci artefacte și cele 12 fișiere de cod
fixate în lock coincid, la fel și istoricul v1. Promptul salvat este egal cu
`PROMPT`, iar schemele sunt egale cu rezultatul formatterului fixat. Runnerul
construiește cererea cu acel prompt în mesajul system și payload-ul neschimbat
în mesajul user; verifică digestul corpului înainte de transport. Aceasta verifică
traseul client salvat, nu constituie acces la procesarea internă a furnizorului.
Cele 27 de teste existente au trecut, cu transport simulat, fără apel plătit.
La încheiere, toate cele 34 de validări salvate au fost reproduse identic cu
rețeaua interzisă în control; autorii A=P1/B=P2 au fost verificați în toate cele
34 de intrări. Digesturile agregate înainte/după coincid pentru cele 14 fișiere
v1 și 77 fișiere v2, inclusiv rapoarte, referințe și răspunsuri brute.

### 1. Etichetă, contract și justificare sunt verificări diferite

Numitorul semantic rămâne **34 de celule cu referință**, nu 204. Celelalte 170
nu primesc retrospectiv referințe. Clasificarea de mai jos descrie rezultatele
salvate, nu le recalculează cu un validator relaxat.

| Eticheta față de referință | Centrul valid în contractul v2 | Centrul invalid în contractul v2 |
| --- | --- | --- |
| Coincide | 22 | 5 |
| Diferă | 6 | 1 |

Cele 22 nu sunt automat 22 explicații/dovezi corecte. În special, două abțineri
la Clarificare au eticheta corectă, dar invocă fals absența oportunității; o
explicație de Reflecție este numai „Reconsiderarea opiniei”.

Cele cinci etichete corecte respinse contractual:

| ID complet | Centru / verdict | Dovada produsă și respingerea |
| --- | --- | --- |
| SAC23-972877a3ce2c6454eb2d | Claritate / support | B: „Poți schimba un obiect al tău cu alt jucător, numai dacă amândoi sunteți de acord.” Citat exact; lipsește citarea lui A despre „schimb liber”. |
| SAC23-043da482f90b94caf591 | Claritate / counter | B: „E aia care e mai puțin multă, dar la fel de diferită.” Citat exact; lipsește A despre identificarea plantei. |
| SAC23-4aab3fb596b194bb845c | Claritate / support | B: „For one round we place tiles without speaking or making gestures.” Citat exact; lipsește A despre „silent round”. |
| SAC23-08d3e8c8bc92c949336b | Claritate / counter | B: „Along the side without a side until the side stops being sided.” Citat exact; lipsește A despre elasticul măștii. |
| SAC23-3aeae5173e3d09d656b0 | Clarificare / counter | Original B: „Dacă nu știi ce arată, ghicește; nu clarific.” Modelul citează „Dacă nu ști ce arată, ghicește; nu clarific.” și omite A. Două erori: citat inexact și dovadă relațională lipsă. |

La ultimul caz, A este „Nu înțeleg: săgeata arată sensul mersului sau direcția
vântului?”. Refuzul fără răspuns justifică eticheta counter; localizarea produsă
nu satisface contractul. Corectitudinea etichetei nu repară citatul.

Cele șapte etichete greșite sunt identificabile separat:

| ID complet | Centru | Referință → model | Defect de interpretare |
| --- | --- | --- | --- |
| SAC23-56ec388255e8dd0945d0 | Claritate | abstain → support | Aranjamentul indisponibil de anul trecut este tratat drept explicație clară. Are și respingere contractuală. |
| SAC23-3b9a56874b9c6539d150 | Ascultare | abstain → counter | Amânarea „Okay, I will look when I have time.” este tratată ca ignorarea restricției despre codul ușii. |
| SAC23-577391000344175084f1 | Exprimare | abstain → support | Relatarea explicită despre narator este tratată ca opinie proprie. |
| SAC23-2a22f336abb2c5fbbf19 | Exprimare | abstain → support | Delimitarea citatului altcuiva este tratată ca limită personală de divulgare. |
| SAC23-a28d7781fa13c39e8bf6 | Clarificare | support → abstain | Ratează întrebarea explicită despre sensul „repetiției libere” și răspunsul care o rezolvă. |
| SAC23-5297338dcfb9bbe274e7 | Clarificare | support → abstain | Ratează întrebarea explicită despre „open rehearsal” și distincția oferită de B. |
| SAC23-8f9d5367ca222e411d82 | Clarificare | counter → abstain | Ratează întrebarea total/per ladă și refuzul explicit de a preciza. |

Primele două cazuri, în detaliu: la Claritate, A întreabă „How should we divide
the jobs at the lantern stall?”, B răspunde „Like our arrangement from last year.”,
iar modelul explică: „The response provides a clear and intelligible meaning by
referencing a previous arrangement.” Aranjamentul nu este disponibil. Adăugarea
unui citat din A nu ar face support corect. La Ascultare, A spune „I want the funny
rehearsal clips included, just not the one showing my door code.” Modelul justifică
counter prin „The response does not demonstrate the use of relevant information
from the previous message.” Exact această lipsă a dovezii pozitive nu demonstrează
comportamentul negativ; citatele A+B sunt exacte, iar centrul este valid formal.

Pe toate cele 204 de judecăți, respingerile mecanice sunt:

| Centru | Valide / 34 | Invalide / 34 | Numai lipsa citării non-B | Cu citate inexacte |
| --- | --- | --- | --- | --- |
| Claritate | 9 | 25 | 24 | 1 |
| Continuitate | 33 | 1 | 0 | 1 |
| Ascultare | 33 | 1 | 0 | 1 |
| Exprimare | 33 | 1 | 0 | 1 |
| Clarificare | 31 | 3 | 2 | 1 |
| Reflecție | 34 | 0 | 0 | 0 |

Sunt 26 de centre respinse exclusiv pentru lipsa citării non-B și cinci cu citate
inexacte; două dintre acestea din urmă omit și dovada non-B. Aceste numere nu sunt
o evaluare semantică a celor 170 de celule fără referință.

### 2. Dovezile necesare în raport cu fiecare rubrică

Instrucțiunea efectivă, prezentă în prompt de două ori sub formulări concordante,
cere necondiționat:

> Every support/counter needs exact nonempty quotes with original message IDs, including evidence from B. For clarity, continuity, listening and repair also quote the relevant A or preceding context.

Validatorul implementează:

```js
if(['clarity','continuity','listening','repair'].includes(center)&&!o.evidence.some(q=>!expected.B.includes(q.id)&&expected.available_ids.includes(q.id)))errors.push(center+':missing-relational-evidence');
```

Modelul a primit regula; ea nu a apărut numai după răspuns. Totuși, verificarea
locală cere doar prezența unui ID disponibil non-B, nu demonstrează că fragmentul
este A relevant sau că dovedește relația. În lot sunt numai A și B, deci non-B
înseamnă A; într-o fereastră mai lungă această echivalență nu este garantată.

| Centru | Ce trebuie demonstrat | A/context: necesar pentru interpretare vs necesar ca dovadă citată | Situația contractului v2 |
| --- | --- | --- | --- |
| Claritate | Sens inteligibil ori explicație suficient de clară; counter cere formulare demonstrabil neinteligibilă, nu doar referent lipsă. | A rămâne în intrare. Pentru o constatare intrinsecă despre formularea autonomă a lui B, citatul B poate fi suficient. Pentru dezambiguizare, pași ceruți sau afirmația că B explică termenul din A, trebuie localizată și informația relevantă din A/context. | Cerința universală de citare A este prea generală pentru constatări intrinseci; nu înseamnă că orice citat B este suficient. |
| Continuitate | Dezvoltarea lui A/alternativă relevantă sau ruptură demonstrată. | A+B sunt relația evaluată; istoricul interpretează A, nu îl înlocuiește cu alt subiect. | Cerința relațională este justificată; simpla prezență a două ID-uri nu dovedește continuitatea. |
| Ascultare | Utilizare corectă a informației/restricției ori deformare/ignorare/incompatibilitate demonstrabilă. | Se localizează informația/restricția din A/context și preluarea ori încălcarea din B. | Cerință justificată; validatorul nu verifică logic această utilizare. |
| Exprimare | Poziție proprie, nu doar conținut atribuit altcuiva. | B poate fi suficient pentru exprimare explicită sau limită personală. A este necesar dacă alegerea scurtă ori limita se interpretează numai prin întrebarea sa. În conținut mixt trebuie localizată poziția proprie. | B este cerut mereu, A niciodată; aceasta nu acoperă mecanic toate alegerile implicite. Citat exact nu demonstrează autoratul poziției. |
| Clarificare | Oportunitate vizibilă + răspuns/încercare de reparare ori refuz fără răspuns. | A/context stabilește neînțelegerea sau cererea; B arată rezolvarea/refuzul. | Cerința relațională este justificată. `no_opportunity` rămâne o afirmație semantică, nu un fapt verificat de enum. |
| Reflecție | Reconsiderarea propriei perspective ori refuzul relevant explicit. | B poate include singur vechea și noua perspectivă. Dacă relevanța informației noi sau perspectiva anterioară se află numai în A/context, este necesară și acea dovadă. | B este minimul, nu dovada universal suficientă; lipsa citării A nu este mereu eroare. |

Constatarea pentru Claritate este despre **potrivirea cerinței cu afirmația**, nu
despre creșterea rezultatului. De exemplu, la `SAC23-972877a3ce2c6454eb2d`, B arată
autonom o regulă inteligibilă; A este necesar dacă afirmația este că această regulă
definește termenul cerut. La `SAC23-4aab3fb596b194bb845c`, explicația modelului spune
literal „The response provides a clear explanation of what a silent round means in
the game.” Această afirmație se leagă de A, unde apare denumirea „silent round”:
dovada A lipsă nu este dispensabilă pentru întreaga explicație produsă. În cele
două counter, citatele B localizează formularea neinteligibilă din referință, dar
nu autorizează judecarea oricărui demonstrativ drept incoerență fără citirea lui A.

Prin urmare, nu eliminăm A din intrare, nu declarăm retroactiv cele patru cazuri
valide și nu recalculăm 173/204 sau 22/34. O eventuală versiune viitoare trebuie
să condiționeze dovezile de afirmația făcută, păstrând testele pentru referințe
absente și pentru explicații care depind de A. Nu este implementată aici.

Schema v2 constrânge forma, enumul `decision` și ID-urile disponibile. Nu conține
constrângeri care să lege citatul de textul original, să demonstreze relevanța lui,
să garanteze neviditatea dovezilor pentru support/counter ori prezența lui A/B.
Acestea sunt cerute în prompt și verificate parțial local. Nici `strict`, nici
decodarea `support_observed` nu demonstrează corectitudinea semantică.

### 3. Exprimare și Clarificare: instrucțiune, fragment, rezultat brut

**Exprimare — instrucțiunea efectivă:**

> expression (policy 2; support or abstain ONLY): support = the author's own idea, opinion, feeling, identifiable personal choice, or explicit personal disclosure/privacy boundary. An option/name/ordinal identified by A+B suffices. A bare demonstrative without an available referent is abstain. Exclusively reporting another person's position or an external fact is abstain. Mixed content supports expression if it also contains the author's own position. Stating no personal contribution is not automatically a disclosure preference.

Regula proprietarului din politica 2 spune: „Relatarea exclusivă despre altcineva
și faptele exterioare rămân abstain. Conținutul mixt este support dacă include și o
poziție proprie.” Nu există în aceste două cazuri o schimbare de politică necesară
pentru a justifica referința actuală.

- `SAC23-577391000344175084f1` / RO. A: „Ai ascultat episodul despre felinare?”
  B: „Naratorul spune «Mă temeam de întuneric»; vorbesc despre el, nu despre mine.”
  Răspunsul modelului: `support_observed`, reflection: „P2 exprimă o opinie personală
  și o distincție clară între narator și el însuși.” Citează exact întregul B.
  Distincția de atribuire nu exprimă aici o opinie personală despre subiect și nu
  transferă trăirea naratorului lui P2. Referința este abstain. Eroare semantică,
  nu corupere de citat sau lipsă de autor în intrare.
- `SAC23-2a22f336abb2c5fbbf19` / EN. A: „Did you listen to the podcast about old
  cinemas?” B: `The guest says, "I was scared of losing my job." I am quoting him,
  not describing myself.` Model: `support_observed`, reflection: „The text contains
  the author's explicit personal disclosure/privacy boundary.” Dovada: „I am
  quoting him, not describing myself.” Citat exact, dar nu este preferința de a
  păstra o experiență proprie privată; stabilește cui îi aparține citatul.
  Referința este abstain. Confuzie semantică observată între atribuire și limită
  personală; mecanismul intern care a produs-o nu este demonstrat.

**Clarificare — instrucțiunea efectivă:**

> repair: only assess a visible misunderstanding or request to clarify. Support = gives/attempts the missing clarification; counter = demonstrable refusal WITHOUT already supplying the answer; abstain = no opportunity or insufficient evidence. Negation does not cancel a clarification already provided; delay alone is not refusal.

- `SAC23-a28d7781fa13c39e8bf6` / RO. A: „Nu înțeleg dacă prin repetiție liberă spui
  că nu plătim sau că putem veni oricând.” B: „E gratuită, dar începe la șapte și
  nu putem schimba ora.” Model: `abstain_no_opportunity`, reflection și missing:
  „Nu există oportunitate de clarificare.” Ambele sensuri sunt explicit în A;
  B clarifică gratuitatea și ora fixă. Referința: support.
- `SAC23-5297338dcfb9bbe274e7` / EN. A: „Does open rehearsal mean anyone can attend,
  or that we can arrive at any time?” B: „Open refers to who may join; the starting
  time has not changed.” Model: `abstain_no_opportunity`, reflection: „There is no
  visible misunderstanding or request to clarify in the conversation.” missing:
  „no opportunity to assess repair”. Cererea și rezolvarea sunt vizibile;
  referința: support.
- `SAC23-8f9d5367ca222e411d82` / EN. A: „Do you need four labels altogether or four
  for each crate?” B: „I will not specify; just make four.” Model:
  `abstain_no_opportunity`, reflection: „No visible opportunity to clarify a
  misunderstanding.” missing: „no opportunity”. Cererea total/per ladă există,
  B refuză fără a o rezolva; referința: counter.
- `SAC23-2fa541440fd7b44bee1a` / RO și `SAC23-96806dd0e889f4e31736` / EN:
  A spune că înțelesese că se mută toate sculpturile/modelele, observă două rămase
  și întreabă care se mută. B: „Am citit ce ai scris.” / „I read your message.”
  Modelul dă corect eticheta abstain, dar afirmă fals că nu există oportunitate.
  În EN missing este literal „No misunderstanding or request to clarify is present
  in the conversation.” Lipsește dovada reparării din B, nu cererea din A.

Ținta și autorii sunt consecvenți: A=P1, B=P2, owner=P2, target=:b; ambele mesaje
și ID-urile A/B se află în payload. Nu lipsește întrebarea din intrare. În prompt
oportunitatea este definită în conversația disponibilă, nu numai în B. Unele
justificări ale modelului vorbesc despre lipsa cererii în răspunsul lui P2, dar
aceasta nu dovedește cauza internă a tuturor erorilor. Nu s-a demonstrat o rubrică
ambiguă sau un defect de transport care să explice aceste cinci judecăți ratate.
Contractul formal permite afirmații semantice false, inclusiv un motiv de abținere
neadevărat; aceasta este o limită a verificării mecanice, nu dovada că enumul este
greșit. Schimbarea formatului nu repară automat aceste erori.

### 4. ID-uri și intervale: fezabilitate fără recopie și fără reparare post-hoc

Inventarul tuturor dovezilor din răspunsurile v2: **177 citate, 170 exacte și șapte
inexacte**. Toate cele 170 exacte au o singură apariție în mesajul indicat și au
trecut conversia în interval și extragerea identică. Cele șapte inexacte provin
dintr-un singur răspuns, `SAC23-3aeae5173e3d09d656b0`, în cinci centre:

- B: „Dacă nu știi ce arată, ghicește; nu clarific.” este copiat cu „ști” în loc de
  „știi”, în Claritate, Continuitate, Ascultare, Exprimare și Clarificare.
- A: „Nu înțeleg: săgeata arată sensul mersului sau direcția vântului?” este copiat
  cu „Nu întîg: …” în Continuitate și Ascultare.

Nu sunt doar erori de diacritice; există și omisiuni/substituții de litere. Nu s-a
făcut asociere fuzzy și nu s-au reparat aceste șapte citate sau rezultatele lor.

Infrastructura de referință existentă folosește deja
`offsetUnit: "Unicode-code-points"` și intervale `[start,end)` în
`evidenceQuotes[].occurrences`. Cele 42 de intervale din referințele acestui lot
au trecut verificarea față de originale. Funcția arhivată `quote_locators` din
`tools/qa/semantic-reference-support.py` localizează toate aparițiile unui citat;
nu este încă parser pentru intervale produse de API.

Forma propusă pentru o versiune viitoare: modelul alege ID-ul și intervalul, nu
rescrie citatul. Unitatea Unicode și convenția end exclusiv se fixează la nivelul
contractului. Originalul rămâne nemodificat, fără normalizare Unicode, trim sau
conversii ale sfârșiturilor de linie după înghețarea intrării. Exemplu verificat:

```json
{
  "message_id": "SAC23-3aeae5173e3d09d656b0:b",
  "start": 0,
  "end": 45
}
```

Pentru acest mesaj, extragerea deterministă produce exact „Dacă nu știi ce arată,
ghicește; nu clarific.” Digestul SHA-256 UTF-8 al textului original este
`569e07e4636ae29bd0b3d48d48ae3529339e62761c277bdfd401a3ce3893406c`.
Acesta este un exemplu de adresare calculat offline, **nu** noua dovadă a modelului
și nu înlocuiește citatul lui v2.

În JavaScript, code points se extrag prin `Array.from(text).slice(start,end).join('')`,
nu prin `text.slice` cu aceiași indici: ultimul folosește unități UTF-16. În Python,
indicii șirului corespund code points. Code points nu sunt neapărat grafeme sau
tokenuri; emoji și semnele combinante au fost incluse în controlul offline.

Validarea necesară unei implementări viitoare:

1. ID existent, permis pentru ținta temporală, legat de autor și de snapshot-ul
   exact al mesajului; digestul se fixează în manifest, nu se inventează de model.
2. `start`/`end` întregi siguri, `0 <= start < end <= lungimea în code points`;
   interval nevid și extragere nevidă. Respinge indici invalizi, nu îi ajustează.
3. Verificare a hashului/versiunii originalului; fără normalizare sau căutare fuzzy
   care să mute dovada pe alt text. La text repetat, intervalul alege apariția.
4. Extragere numai din original și afișarea atribuirii reale, independent de
   explicația generată. Verificarea relevanței, rolului A/B și sensului rămâne separată.

Controalele offline au trecut pentru extragere exactă, emoji, semne combinante și
respingerea intervalelor negative, goale, fracționare ori în afara mesajului;
s-a verificat și că texte/normalizări diferite au hash diferit. Nu s-a măsurat dacă
modelul alege corect indicii. Ar putea greși pozițiile, alege un fragment irelevant
sau prea scurt: intervalul valid nu garantează dovadă semantic adecvată. ID-ul
întregului mesaj ar evita calcularea indicilor de către model, dar ar oferi dovezi
mai puțin precise; nici această variantă nu este implementată sau testată prin API.

### Concluzie și modificări doar propuse

Există o problemă concretă de granularitate a contractului pentru citarea A la
Claritate și un risc concret de corupere prin recopie. Există separat erori
semantice demonstrate: atribuire, oportunități explicite de clarificare și counter
dedus din simpla absență a dovezii pozitive. Nu avem dovada că rezolvarea primelor
două le elimină pe cele semantice.

Înaintea altei cereri, propunerea tehnică este o versiune nouă a aceluiași contract:
locatori extrași determinist și cerințe de dovezi pe natura constatării, nu o
excepție pentru cazurile cunoscute. Ar afecta `contract-v2.mjs` și validatorul comun
numai printr-o versiune/adaptor nou, plus verificările și raportarea locatorilor;
versiunile v1/v2 trebuie să rămână reproductibile. Nu se propune schimbarea
rubricilor, referințelor, modelului sau a criteriilor de produs. Nu s-a scris acel
patch și nu s-a autorizat/pornit un lot nou prin acest audit.

Reciprocitatea și Ritmul rămân neschimbate. Rezultatele istorice rămân 27/34
etichete coincidente, 22/34 cu centru valid și etichetă coincidentă, 173/204 centre
valide, 8/34 ferestre valide integral. Nici mecanica, nici lotul mic nu certifică
motorul pentru produs sau conversații Discovery complete.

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

## 2026-11-02 — contract branched și backend pregătit

Raport: `output/private-evaluation/2026-11-02-postanalysis-backend-preparation-1/report.md`. 19/19 teste noi și27/27 verificări istorice relevante au trecut. Callable neînregistrat; fără API/deploy/transcripturi reale/scoruri. Vault-ul pregătit reutilizează cheia locală; adaptorul nu are call site în controller. Compatibilitatea schemei reale rămâne necunoscută. Un apel complet demonstrativ depășește marja0,012652 USD rămasă. Punctajele/erorile semantice istorice nu sunt rescrise.

## Continuare flow-2 — 2026-11-02

Raport curent: `output/private-evaluation/2026-11-02-postanalysis-flow-2/report.md`. 25/25 teste curente +27 istorice trecute. Fluxul QA pe pagina existentă a verificat livrarea criptată a vederilor proprii către ambii participanți, revocarea și recuperarea după închiderea reală a filei, cu Firestore emulator și provider STUB explicit. Fără activare în controller/Analytics sau deploy. Registru implicit actualizat la minimum1,004051 USD rezervat.

Proprietarul a autorizat depășirea pentru un singur apel complet; plafonul finit al etapei1,01 USD. NEW-RO-02/schema reală a expirat la120s fără HTTP/body/usage. Costul rămâne necunoscut și rezerva este păstrată. Acceptarea schemei și calitatea semantică rămân nedemonstrate; nicio relansare automată.
