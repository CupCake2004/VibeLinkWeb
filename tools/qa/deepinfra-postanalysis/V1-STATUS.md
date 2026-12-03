# V1 — stare la închiderea probei de Ascultare

Pentru fluxul de produs, toate cele opt centre și pașii rămași, vezi
[Analiza V1 în VibeLink](ANALIZA-V1-FLUX-FINAL.md). Pagina de față păstrează rezultatele QA.

**`qa-listening-selection-2`: închis, exclusiv QA.** Candidatul nu înlocuiește
reperul și nu alimentează indicatorii. Închiderea nu blochează lucrul la
următoarea funcție V1 și nu autorizează o nouă probă. Fișa QA, răspunsurile,
manifestele, registrul și punctajele istorice rămân neschimbate.

## Rezultatul consemnat

- **3/3** răspunsuri conforme cu schema.
- **2/3** rezultate ale adaptorului în acord cu fișa (`t11`, `t5`).
- **1** vot QA pentru regula de selecție, la `t11`.
- **0/3** treceri integrale ale criteriilor fixate.

Cele patru rezultate măsoară lucruri diferite. Proba a folosit trei ținte de
dezvoltare deja cunoscute din `NEW-RO-02`, participantul P2. Nu măsoară
generalizarea sau acceptarea pentru produs.

- `t11`: modelul a identificat singur `m10`/P1 (propunerea), `m11`/P2
  (alegerea) și `m9`/P2 (catalogul). Adaptorul a reconstruit intervalele din
  mesajele originale și a verificat alegerea primului capitol. Proza nu a
  explicat suficient alegerea și rolul catalogului. **Păstrăm legarea prin ID**
  ca mecanism QA reutilizabil: rolurile, autorul și ordinea pot fi verificate
  din prefixul eligibil, fără intervale generate de model.
- `t5`: adaptorul a exclus corect comportamentul din regula de selecție
  (`inconclusive`, fără vot). Proza a legat promisiunea de a aștepta de cererea
  de a nu întrerupe, dar motivul structurat a fost vag, iar modelul a furnizat
  `m3` deși fișa cerea `context=null`.
- `t9`: modelul a ales `inconclusive` în loc de `abstain` și a sugerat fără
  dovadă că B a ignorat informația lui A. Absența unei utilizări demonstrabile
  nu este dovada ignorării. Verificarea prin ID nu decide această distincție.

Surse: [fișa QA](../../../output/private-evaluation/2026-11-18-qa-listening-selection-probe-2/evaluation.json),
[raportul offline](../../../output/private-evaluation/2026-11-18-qa-listening-selection-probe-2/outcome-offline.md),
[manifestul](../../../output/private-evaluation/2026-11-18-qa-listening-selection-probe-2/manifest.json)
și [contractul QA cu ID-uri](v1-pilot/indicator-bridge-2/contract.mjs).

## Disponibil tehnic și validat pentru produs

| Componentă | Disponibil tehnic | Situație de produs |
|---|---|---|
| Reciprocitate și Ritm | Calculatoarele deterministe existente, neschimbate. | Calculul rămâne la aceste module; experimentul nu adaugă o validare ori o activare nouă. |
| Claritate, Continuitate, Ascultare, Exprimare, Clarificare și Reflecție | Llama direct (`llama-direct-base-v1-local-1`) și parserul v3 (`full-eight-section-parser-3`) rămân reperul QA. Legarea prin ID din candidat este disponibilă separat pentru reutilizare în QA. | Cele șase centre rămân exclusiv în QA, nevalidate pentru produs. Disponibilitatea textului, validitatea JSON și votul QA nu produc indicatori. |

Nu se activează procente, bare, scor global sau feedback personal automat.
Nu s-au făcut apeluri noi, schimbări de runtime sau deploy pentru închidere.

## Condiție pentru redeschidere

Pe **cazuri noi**, separate de cele folosite la dezvoltare, trebuie demonstrat
atât că analiza distinge lipsa dovezii de un comportament negativ susținut,
cât și că explicația leagă observația de mesajul și persoana corecte. O schemă
validă sau un ID eligibil nu sunt dovezi suficiente. Până atunci proba rămâne
închisă, iar proiectul poate continua cu următoarea funcție V1 fără activarea
analizei semantice pentru utilizatori.

## Actualizare structurală · 20 noiembrie 2026

Proba online Sinapsa a fost închisă în proiectul Firebase QA izolat. Pentru
P1 și P2 au fost confirmate `3/3` conversații și `3/3` rezumate, rezultate
separate de Reciprocitate și Ritm și zero înregistrări locale de mesaj în
cele trei camere. Recalcularea independentă a timpilor este documentată
numai pentru camera C. Accesul QA a fost revocat, iar conturile au fost
dezactivate. [Dovezi și limite](v1-main/SINAPSA-STRUCTURAL-ONLINE-PLAN.md).

Aceasta demonstrează fluxul structural online în QA, nu o activare de
produs. Înainte de conectarea pentru utilizatori, păstrarea intervalelor
minimizate pentru Ritm necesită o decizie de produs. Starea experimentului
de Ascultare și limitele celor șase centre semantice rămân neschimbate.

Reciprocitatea a fost conectată ulterior la traseul normal Analytics V1,
verificat cu două conturi fictive în emulator. Activarea pentru utilizatori
rămâne oprită. În această rută nu se scriu liste de intervale, iar Ritmul
rămâne indisponibil. [Verificări și propunerea separată pentru Ritm](v1-main/SINAPSA.md).

Ritmul poate fi verificat cap-coadă în aceeași rută prin opțiunea locală de
emulator. Scrierea minimizată, mediana comună, reloadul și izolarea conturilor
au trecut verificarea. Opțiunea nu poate porni stocarea pentru utilizatori.

Pentru Reciprocitate, pilotul de produs are pregătite accesul individual și
oprirea de pe server. Refuzul implicit, aprobarea individuală, revocarea
și oprirea unei pagini deja deschise au fost verificate în emulator.
Ritmul, scorurile semantice și activarea pentru utilizatori rămân oprite.

Proba online separată de Reciprocitate a fost închisă. P2 a rămas în
Analytics obișnuit; afișarea pozitivă, reloadul și dispariția după revocare
rămân neconfirmate în browser la P1. Accesul temporar este oprit.
[Manifest și rezultat](v1-main/SINAPSA-RECIPROCITY-QA-ONLINE.md).

## Integrarea celor opt centre

Analytics V1 are acum o singură proiecție locală pentru cele trei camere,
cu Reciprocitate, Ritm și șase centre semantice alimentate în emulator numai
cu referințe QA trecute prin contractul de observații. Modelul și parserul
v3 rămân neschimbate. Referințele nu sunt un rezultat automat validat.
[Verificări, reproducere și fișa de aprobare](v1-main/V1-EIGHT-INTEGRATION.md).

## Validarea semantică pe lotul nou — închisă

`qa-llama-v1-observations-1` **nu trece criteriile de activare**. Pe 16
cereri încheiate, toate conforme schemei, 82/96 celule au trecut verificarea
mecanică. Separat de disputa predeclarată: 66/95 verdicte în acord, 30/95
rezultate integrale, 14 celule invalide și 24 voturi/A₀ fără susținere
integrală. Zece bare se ascund tehnic; trei valori vizibile se schimbă din
cauza interpretării. Cele șase centre rămân în QA; baza Llama direct,
parserul v3, calculatoarele și Sinapsa nu sunt schimbate.
[Raportul probei](../../../output/private-evaluation/2026-11-20-analysis-v1-semantic-holdout-qa-1/CONCLUZIE.md).

Comparația „dovada întâi” pe aceleași cazuri este și ea închisă: 96/96
celule trec mecanic și 48/95 sunt integral corecte. Pe disponibilitatea
comună verdictul scade 66→63, iar contra față de abțineri cresc pe lotul
complet 2→8. **Candidatul rămâne QA, fără activarea celor șase centre.**
[Raportul comparativ](../../../output/private-evaluation/2026-11-20-analysis-v1-evidence-questions-qa-1/CONCLUZIE.md).

Comparația cu promptul revizuit și Qwen pe cele patru conversații deja
inspectate este închisă: **32/32 cereri complete**, cu **95/96** celule
mecanic valide la Llama nou și **94/96** la Qwen nou. Pe cele 95 celule
decisive, Llama „dovada întâi” / Llama nou / Qwen nou au **74 / 72 / 79**
verdicte în acord și **48 / 37 / 59** integrale. Revizia nu avansează pe
Llama; Qwen câștigă global pe acest lot, dar regresează la Exprimare RO
și păstrează voturi nejustificate. **Niciun braț nou nu trece criteriul
V1**; nu se schimbă baza Llama direct + parser v3, nu se activează
scorurile și nu se planifică altă rulare automat.
[Închiderea probei](../../../output/private-evaluation/2026-11-20-analysis-v1-revised-full-pair-1/CONCLUZIE.md).

## Memorie de corecții — pregătire QA locală

Disponibile local: biblioteca RO/EN înghețată, recuperarea lexicală,
validarea observațiilor structurate, reîncercarea de dezvoltare și
comparatorul prin primele trei conversații, calculatorul și Sinapsa
existente. Omega rămâne un experiment separat și oprit. Prima probă
pregătită compară Qwen fără și cu memorie pe 4 conversații noi, 32 apeluri
maxim, fără reîncercare sau Omega. **Nicio inferență nouă sau integrare
de produs; utilitatea memoriei nu este încă măsurată.** Baza rămâne Llama
direct + parser v3; nu se extrag voturi din proza v3.
[Pregătire, manifest și buget](../../../output/private-evaluation/2026-11-20-analysis-v1-correction-memory-pair-1/PREGATIRE.md).

**Rezultatul probei aprobate: memoria nu avansează.** 32/32 cereri
Qwen complete, 94/96 celule valide mecanic în fiecare braț. Pe
95 decisive, fără memorie → cu memorie: 86→84 verdicte în acord,
66→66 integrale, 3→3 contra false, 13→16 voturi/A₀ nesusținute.
În Exprimare memoria produce patru marcaje A₀ valide, dintre care
două integral susținute, dar pierde un contra important la Claritate.
Niciun braț nu trece criteriul V1. Reîncercarea și Omega nu au făcut
parte din rulare. Fără activare, deploy sau relansare automată.
[Concluzia și comparația per centru și limbă](../../../output/private-evaluation/2026-11-20-analysis-v1-correction-memory-pair-1/CONCLUZIE.md).

**Audit separat (21 noiembrie):** proba de 32 a măsurat exclusiv
memoria din prompt, nu revizia sau Omega. Sunt testate local păstrarea
răspunsurilor, compararea celor șase centre și salvarea/reîncărcarea
unei lecții fictive numai după aprobarea editorială. Omega cu și fără diagonală a fost calculat
offline pe cele 192 celule sigilate, fără efect asupra verdictelor,
formulelor sau barelor. Efectul semantic al Omega rămâne nemăsurat.
[Audit, calcule și manifestul separat](../../../output/private-evaluation/2026-11-21-analysis-v1-correction-feedback-one-1/AUDIT.md).

**Revizia ghidată este demonstrată punctual în QA:** un singur apel, reutilizând răspunsul
inițial arhivat. Pe cazul fictiv de dezvoltare, Ascultarea a fost
corectată integral, fără regresii detectate pe celelalte cinci centre:
4→5/6 verdicte în acord, 2→3/6 integrale. Lecția verificată este
salvată într-o bibliotecă QA separată, versiunea 2; versiunea 1 rămâne
implicită. Rezultatul punctual nu arată generalizare. Fără activare,
deploy sau test nou.
[Concluzia reviziei](../../../output/private-evaluation/2026-11-21-analysis-v1-correction-feedback-one-1/CONCLUZIE.md).

**Omega — verificare numerică separată:** toate cele 192 celule din
recepțiile sigilate au fost recalculate offline, fără revizia ghidată
și fără referințe ca sursă a indiciilor. Oracolul independent confirmă
matricea completă, diagonala și scorul fără stare. Contrastul a fost
verificat separat pe perechi fictive; în arhivă nu există alternative
comparabile. Efectul semantic este nemăsurat. Niciun verdict, indicator
structural sau bară nu a fost schimbat; zero apeluri, activare sau deploy.
[Verificarea independentă și comparația pe centre](../../../output/private-evaluation/2026-11-20-analysis-v1-correction-memory-pair-1/OMEGA-VERIFICARE.md).

**Următoarele două probe sunt pregătite offline, nu rulate.** Șase
revizii Qwen pornesc numai din răspunsurile inițiale arhivate, cu
feedback pozitiv și corectiv pe centru. Protocolul separat pe cazuri
noi îngheață v1, conversațiile și referințele înainte de selecția
lecțiilor; nu devine executabil până la relectura reviziilor și
înghețarea explicită a bibliotecii candidate. v1 rămâne implicită,
v2 disponibilă explicit, Omega oprit, nicio activare sau deploy.
[Selecția, feedbackul și plafoanele](../../../output/private-evaluation/2026-11-21-analysis-v1-guided-mixed-six-1/PREGATIRE.md).

**Reviziile cu feedback mixt sunt închise:** 6/6 apeluri Qwen,
12/13 probleme corectate integral, 22/22 observații corecte păstrate
ca sens (patru reformulate fără motiv concret), zero regresii sau
invalidări mecanice; disputa rămâne separată. Candidatul QA cu 20
de lecții nu este promovat: v1 rămâne implicită și v2 explicită.
Manifestul pe cazuri noi este înghețat și neexecutat. Doar cinci
din 16 perechi sunt expuse la lecții noi; restul au cereri identice.
Nu avem încă dovadă de generalizare. Fără activare sau deploy.
[Rezultatul reviziilor](../../../output/private-evaluation/2026-11-21-analysis-v1-guided-mixed-six-1/CONCLUZIE.md) ·
[Manifestul lexical istoric — păstrat, nu se lansează](../../../output/private-evaluation/2026-11-21-analysis-v1-guided-novel-first-1/PREGATIRE.md).

**Recuperarea lecțiilor, verificată offline:** selecția pe centru și
situație înlocuiește selectorul lexical exclusiv în candidatul QA și se
aplică identic bibliotecilor v1 și candidate. Pe 20 de cazuri de
dezvoltare, a redus lecțiile irelevante la zero după criteriile editoriale
QA; pe lotul înghețat schimbă **4/16** perechi, cu cele două exemple
pozitive prezente. Celelalte **12/16** au corpuri identice și nu măsoară
efectul bibliotecii. Lecția v2 de Ascultare nu se forțează pe lot.
Noul manifest (32 de apeluri) este pregătit, neaprobat și neexecutat:
rezervă **0,100346 USD**, plafon cumulat **3,807057 USD**. Fără Omega,
schimbarea bibliotecii implicite, activare sau deploy.
[Noul manifest, tabela lecțiilor și auditul](../../../output/private-evaluation/2026-11-21-analysis-v1-guided-novel-situational-1/PREGATIRE.md).

**Proba Qwen cu recuperare situațională este închisă — candidata nu
avansează.** 32/32 răspunsuri complete și conforme cu schema; v1:
95/96 celule mecanic valide, 86/96 verdicte și 75/96 integrale;
candidată: 94/96, 88/96 și 76/96. Pe cele patru perechi expuse:
18/24 → 20/24 integrale, cu două corectări pe aceeași contribuție.
Pe cereri identice: 57/72 → 56/72 integrale; variația nu se atribuie
bibliotecii. Rămân trei invalidări A₀, regresii la Ascultare RO și
Claritate EN, și o omisiune în plus. v1 rămâne implicită, v2 explicită;
fără Omega, relansare, activare sau deploy.
[Concluzia și impactul pe cele opt centre](../../../output/private-evaluation/2026-11-21-analysis-v1-guided-novel-situational-1/CONCLUZIE.md).

**O rundă nouă de șase revizii este pregătită, neaprobată și nerulată.**
Cele 14 celule distincte din audit sunt grupate pe cauze; 11 sunt
acoperite de selecție, inclusiv toate cele patru regresii și pierderea
tehnică. Feedbackul exact și hashurile sunt arhivate. Protocolul separat
de transfer fixează patru conversații RO/EN și 96 de judecăți per braț;
nu este executabil fără reviziile sigilate/relectura, biblioteca QA nouă
verificată și aprobarea explicită a manifestului său. v1 rămâne implicită.
[Revizia, rezerva și comanda proprietarului](../../../output/private-evaluation/2026-11-21-analysis-v1-guided-situational-mixed-2/PREGATIRE.md) ·
[Protocolul de transfer](../../../output/private-evaluation/2026-11-21-analysis-v1-memory-transfer-new-1-protocol/PROTOCOL.md).

**Cele șase revizii situaționale sunt închise.** 12/13 corectări
integrale, 23/23 păstrate ca sens (trei editări fără motiv concret),
fără regresii; celula A₀ pierdută tehnic acum trece adaptorul, dar
justificarea nu trece relectura. Cinci lecții verificate sunt arhivate
în v4 QA separat, fără schimbarea bibliotecii implicite.
[Relectura și concluzia](../../../output/private-evaluation/2026-11-21-analysis-v1-guided-situational-mixed-2/CONCLUZIE.md).

**Transferul v3 vs. v4 este pregătit, neaprobat și neexecutat.**
Toate cele cinci lecții verificate ajung în cazuri relevante,
șase perechi au corpuri diferite și zece identice. Maximum 32 apeluri,
rezervă nouă 0,100242 USD, plafon cumulat 3,930958 USD. Fără Omega,
activare, promovare sau deploy.
[Manifestul, auditul și comanda de aprobare](../../../output/private-evaluation/2026-11-21-analysis-v1-memory-transfer-new-1/PREGATIRE.md).

**Transferul v3 vs. v4 este închis — v4 nu avansează.**
32/32 răspunsuri complete și conforme cu schema, dar 92/96 → 89/96
celule valide mecanic. Verdict 85/96 → 82/96 și integral 70/96 →
69/96. Perechi cu lecții diferite: 27/36 → 28/36 integral; cereri
identice: 43/60 → 41/60. v4 nu atinge 81/96, nu trece acoperirea,
și pierde o decizie importantă. Niciun `counter` susținut integral
la v3 nu s-a pierdut; omisiunile măsurabile rămân șase. Rezultatul
reviziei ghidate rămâne 12/13 și 23/23. v1 rămâne implicită, fără
alte apeluri, promovare, Omega, activare sau deploy.
[Concluzia, criteriile și cele opt centre](../../../output/private-evaluation/2026-11-21-analysis-v1-memory-transfer-new-1/CONCLUZIE.md).

**Flux adaptiv V1 — candidat offline, izolat.** Verificare tehnică
separată de sens, feedback ancorat, maximum o revizie, publicare de
lecții din catalog fictiv, versiune înghețată pentru fiecare analiză și
freeze tranzacțional. 4 analize simulate și verificate, două lecții,
continuare după freeze fără scriere; probat și în Firestore emulator.
Grila aplicată la 192 de celule salvate; nicio schimbare de scor istoric.
Planuri fixate offline: 8 perechi RO/EN (32 de cereri) și 100 de analize
noi (200 de cereri), neexecutate. Calitatea primului răspuns, verificatorul
real și pilotul cloud rămân nemăsurate/neactivate. Fără modificarea
bibliotecii implicite, inferențe noi sau deploy.
[Raport, dovezi și comenzi offline](../../../output/private-evaluation/2026-11-21-analysis-v1-adaptive-offline-1/RAPORT.md).

**Proba pereche cu reguli esențiale are launcher verificat offline, dar
nu a pornit.** 32 de corpuri identice cu planul înghețat, maximum 16
cereri pe fiecare braț; rezervă 0,102499 USD, plafon cumulat 4,033457 USD.
Necesită aprobarea separată a proprietarului în PowerShell. Nu execută
lotul de 100 și nu schimbă biblioteca, indicatorii sau produsul.
[Manifestul exact și comanda](../../../output/private-evaluation/2026-11-21-analysis-v1-adaptive-paired-first-1/PREGATIRE.md).

**Proba pereche cu reguli esențiale este închisă; candidata nu
avansează.** 32/32 apeluri și răspunsuri conforme; celule valide
94/96 → 96/96, integrale 64/96 → 66/96, analize integral corecte
2/8 → 2/8. Un `counter` confirmat pierde susținerea la Continuitate EN.
Nu se lansează lotul de 100, nu se schimbă biblioteca implicită,
fără feedback în probă, alte apeluri, activare sau deploy.
[Rezultatele și criteriile](../../../output/private-evaluation/2026-11-21-analysis-v1-adaptive-paired-first-1/CONCLUZIE.md).

**Verificator backend separat, replay offline încheiat.** Din 192 de
observații sigilate din cele două brațe: 190 valide mecanic, 18 erori
demonstrate de regulile înguste, 3 parțiale, 169 neverificate și 2
tehnice; nicio aprobare integrală în replay. Controalele fictive și
simularea au verificat feedbackul ancorat, o singură revizie, blocarea
lecției la regresie sau rezultat neverificat, preluarea lecției QA și
continuarea cu versiunea înghețată. Verificatorul semantic general nu
a fost rulat. Originalele, pragurile și bibliotecile rămân neschimbate.
[Raportul și dovezile](../../../output/private-evaluation/2026-11-21-analysis-v1-witness-offline-1/RAPORT.md).

**Probe și contraprobe — verificator separat în QA.** Contractul
separă scanarea fără verdictul Qwen de verificarea afirmațiilor și a
surselor efectiv selectate. Lotul nou RO/EN are 60 de celule focalizate,
înghețate înainte de replay. Regulile locale au acoperire 0%; riscul la
aprobare e nemăsurabil, iar evaluatorul separat nu a rulat pe un model.
Omega a îmbunătățit ordonarea pe proba fictivă, fără efect semantic
măsurat; rămâne doar în QA. Traseul de feedback și memorie rămâne
simulat, fără promovare sau activare.
[Manifest, rezultate și limite](../../../output/private-evaluation/2026-11-21-analysis-v1-proof-verifier-1/RAPORT.md).

**Audit backend fără alt model, export separat.** 192 de observații
Qwen sigilate: 1 confirmată, 2 contrazise, 16 cu dovezi insuficiente
în prefix, 3 cu surse necesare neselectate, 168 neevaluabile de
reguli și 2 tehnice. Pe 60 de observații scrise și inspectate pentru
dezvoltare: 31 confirmate, 16 contrazise, 2 + 2 limitate de dovezi
și 9 neevaluabile. Golurile cu pasaje editoriale sunt inventariate
separat, fără credit automat. Nicio inferență, scriere în memorie,
activare sau schimbare a pragurilor.
[Audit și contraprobe](../../../output/private-evaluation/2026-11-22-analysis-v1-rule-coverage-1/RAPORT.md).

**Etapa verificatorului bazat pe reguli — închisă în QA.** Toate
cele șase centre au controale RO/EN; pe 48 de cazuri scrise,
confirmările cresc 7 → 34 și se păstrează 6/6 negative susținute.
Pe 192 de observații Qwen sigilate cresc doar 1 → 2; rămân 160
neevaluabile, deci regulile nu sunt filtru de publicare. Fluxul
real de verificare, feedback și memorie a rulat cu ieșiri de
generator simulate; regresia și freeze au blocat scrierile.
[Comparația, golurile și limitele](../../../output/private-evaluation/2026-11-22-analysis-v1-expanded-rules-1/RAPORT.md).

**Contract QA cu fapte atribuite:** `qa-attributed-facts-1` păstrează
verdictul per centru, verifică sursele și relația și produce text numai
pentru observațiile confirmate. Pe 46 de probe scrise, vechiul format
permite 2 confirmări, iar noul 20; pe celelalte, backendul distinge
contradicția, ancorele lipsă, limitele regulilor și erorile tehnice.
Revizia și memoria sunt demonstrate cu generator scriptat. Nu sunt
măsurate răspunsurile Qwen în format nou. Arhiva și produsul rămân
neatinse.
[Contract, comparație și demonstrație](../../../output/private-evaluation/2026-11-22-analysis-v1-attributed-facts-1/RAPORT.md).

**Prima pereche Qwen pentru fapte atribuite s-a oprit tehnic.** Ambele
cereri `RO-PAL` au primit HTTP 429 `engine_overloaded`; 14 cereri
au rămas netrimise. Comparația și compatibilitatea schemei rămân
nemăsurate. Costul efectiv e necunoscut; rezerva rămâne în registru.
Încercarea este consumată, fără relansare sau activare.
[Recepții și concluzie](../../../output/private-evaluation/2026-11-22-analysis-v1-attributed-facts-pair-1/CONCLUZIE.md).

**Relansarea perechii cu fapte atribuite s-a oprit la poarta tehnică.**
La `RO-PAL`, formatul vechi a primit HTTP 429 `engine_overloaded`;
formatul nou a întors un JSON conform, cu 6/6 verdicte în acord,
dar 0/6 confirmări integrale (ID-uri de părți în loc de ID-uri de
mesaj și două observații fără fapte). 14 cereri rămase netrimise.
Comparația rămâne nemăsurată; costul total efectiv este necunoscut.
Încercarea este consumată, fără retry sau activare.
[Recepții și diagnostic](../../../output/private-evaluation/2026-11-22-analysis-v1-attributed-facts-pair-2/CONCLUZIE.md).

**Testul principal cu fapte atribuite s-a închis: formatul nou nu
avansează.** 16/16 răspunsuri JSON conforme, fără 429; verdicte în acord
37/48 → 40/48, confirmări automate 0 → 3, integral 25/48 → 3/48 și
invalide tehnic 21 → 30. Locatoarele de părți, ordinea și relațiile
prea înguste rămân blocaje. Fără relansări automate sau activare.
[Comparația și relectura](../../../output/private-evaluation/2026-11-23-analysis-v1-attributed-facts-pair-3/CONCLUZIE.md).

## Observații verificate de backend · 23 noiembrie 2026

**Demonstrat cap-coadă în emulator, nu verificat în Firebase QA.** Două
profiluri au parcurs `0/3 → 1/3 → 2/3 → 3/3` și au redeschis după reload
numai observațiile proprii: P1 a ales dintre opțiuni și a confirmat primirea
unui mesaj; P2 a lămurit sensul unui cuvânt. Confirmarea primirii nu
demonstrează aplicarea unei cerințe și nu dă vot. O cameră verificată fără
observații a rămas distinctă de una cu rezumat indisponibil. Ștergerea
rezumatului local P1 pentru camera C nu a schimbat `3/3` sau rezultatele P2
și nu a declanșat o nouă prelucrare.

În cele șase perechi cont–cameră, transcriptul local a rămas la zero
înregistrări după încheiere. Rezumatul criptat nu conține citate sau text
nou: pentru observații reține doar `version`, `roomId`, `owner` și `codes`.
Nu au existat apeluri la model, joburi de replay sau procente semantice.
Traseul E2EE online și retenția Firestore rămân de verificat separat; proba
emulator nu demonstrează că backendul poate citi transcripturi E2EE.

[Rezultatul și dovezile din browser](../../../output/private-evaluation/2026-11-23-analysis-v1-demonstrated-emulator-1/browser-result.json) ·
[Manifestul unic Firebase QA, neaprobat](v1-main/demonstrated-firebase-qa-plan.json).

**24 noiembrie 2026:** regulile propuse au fost verificate în Firestore
Emulator cu cele două perechi separate; pachetul funcției QA a fost pregătit
și încărcat local cu dependențele blocate. Modul web QA are verificare a
fixture-ului la încheiere și nu regenerează rezultate după reload.
Regresia pe două profiluri Chrome temporare a verificat IndexedDB real:
șase citiri simulate, zero relansări, zero mesaje rămase și ștergerea lui B
doar la P1, cu lămurirea păstrată la P2 după reload.
Cele trei ID-uri fizice ale camerelor, atestarea App Check în browser și
livrarea online rămân de verificat în unica probă aprobată. Nicio publicare,
modificare a accesului sau inferență în această pregătire.

**24 noiembrie 2026, încercarea online aprobată:** publicare parțială numai
în proiectul QA izolat. Regulile confirmate prin recitire coincid cu
manifestul. Funcția este `FAILED`: `npm ci` din Cloud Build nu poate rezolva
dependența locală `vibelinkweb` inclusă în pachetul înghețat. Niciun cont sau
grant nou nu există, controlul nu a fost creat, iar conturile vechi au rămas
dezactivate cu cele trei recepții ale fiecăruia. Nu a existat acces de revocat.
Proba din browser, camera B și retenția din camerele noi rămân nemăsurate
online. Fără retry, fără corectarea retrospectivă a manifestului și fără
apeluri la model. [Recepția operațiunii](v1-main/verified-observations-cloud-deploy-receipt-20261124.json).

**Pachet autonom pregătit offline:** [manifestul nou](../../../output/private-evaluation/verified-observations-firebase-qa-standalone-01/manifest.json)
are SHA-256 `b093859624962bf801eb035ff5c88286888ebc84cc424dd19f2f3791d855e657`.
Funcția și modulele sursă coincid cu pachetul aprobat anterior; lockfile-ul
nu conține dependențe locale. Arhiva a fost extrasă în afara repo-ului și
instalată cu `npm ci` pentru dependențe de producție, țintă npm Linux x64,
pe Windows cu Node 22.19.0. Procesul de verificare nu a putut citi repo-ul;
instalarea a adăugat 262 de pachete și s-a încărcat numai callable-ul QA.
Nu s-a rulat Cloud Build. Regulile publicate coincid în continuare cu
amprenta aprobată; scriptul pregătit țintește numai funcția și verifică din
nou regulile. Niciun deploy, acces QA nou sau apel la model.

**Proba online unică — oprită la inițializare:** funcția autonomă era `ACTIVE`
și regulile publicate aveau amprenta aprobată. Loginul P1 a reușit în
profilul Chrome temporar; `getConversationE2eeRecoveryStatePilot` a răspuns
`401 UNAUTHENTICATED` și verificarea progresului inițial nu a trecut.
Citirea de diagnostic din Cloud Logging a întors `429`; nu putem stabili
din aceasta dacă serverul a respins Auth sau App Check. Nu s-a deschis nicio
cameră, P2 nu a fost testat în browser și noua funcție nu a fost apelată.
`3/3`, camera B și retenția după conversații sunt nemăsurate online.
Controlul și toate cele patru granturi noi au fost dezactivate; ambele
conturi sintetice sunt dezactivate și sesiunile revocate. Fără alt deploy,
fără relansare și fără apeluri la model.
[Rezultatul probei](../../../output/private-evaluation/verified-observations-firebase-qa-standalone-01/qa-run-1/result.json).

**Diagnostic ulterior, numai în citire:** Cloud Logging a asociat cererea
inițială `401` și înregistrarea verificării prin același trace: `auth: VALID`,
`app: MISSING`. Backendul a primit `Authorization`, dar nu
`X-Firebase-AppCheck`. Proiectul, aplicația Web și adresa funcției coincid
cu Firebase QA. Cauza din inițializarea browserului nu a fost înregistrată.
[Raportul și planul opțional P1, un apel](v1-main/verified-observations-recovery-401-diagnostic.json).
Niciun acces redeschis, niciun apel nou.

**Investigație App Check în Chrome:** proba izolată a reprodus
`appCheck/fetch-network-error`: lista de rețea a runnerului bloca gazda
`content-firebaseappcheck.googleapis.com`. Ruta aprobată acum în runner
acceptă numai schimbul reCAPTCHA Enterprise al proiectului și aplicației QA.
După modificare, Chrome headless a ajuns la serviciul App Check, dar
atestarea a primit `403`; apelul P1 a trimis numai `Authorization` și a
rămas la `401`. Ambele granturi temporare ale P1 au fost restaurate în
starea dezactivată, contul dezactivat și sesiunile revocate; P2 nu a fost
activat. Configurația App Check a rămas neschimbată. Confirmarea apelului
în Chrome obișnuit rămâne separată de proba `3/3`.
[Înainte de corecție](../../../output/private-evaluation/verified-observations-appcheck-diagnostic-1/provider-original-result.json) ·
[După corecție în headless](../../../output/private-evaluation/verified-observations-appcheck-diagnostic-1/recovery-corrected-result.json).

În Cloud Logging, noul `401` s-a corelat din nou cu `auth: VALID` și
`app: MISSING`. Pragul App Check citit a rămas `0,5`; cauza respingerii
atestării nu a fost furnizată de răspunsul `403`. Pagina pentru Chrome
obișnuit a expirat fără un rezultat și fără să activeze accesul. Următorul
control este același apel P1, în browserul obișnuit, doar după atestarea
reală; nu se relaxează protecția și nu se reia proba `3/3`.

**Confirmare în proba manuală P1:** schimbul reCAPTCHA Enterprise a
răspuns `200`; un singur apel de recuperare cu ambele anteturi a primit
`200`. Cloud Logging confirmă `auth: VALID` și `app: VALID` la
`2026-11-24T19:55:51.000647Z`. Runnerul a verificat restaurarea granturilor
P1, dezactivarea contului cu revocarea sesiunilor și faptul că P2 a rămas
dezactivat. Fără valori de token salvate sau modificări la App Check.
Rezultatul confirmă apelul punctual; proba `3/3` nu a fost reluată.
[Rezultatul](../../../output/private-evaluation/verified-observations-appcheck-diagnostic-1/recovery-normal-chrome-4-result.json).

## Firebase QA — probă închisă, trecută pentru livrare, izolare și ștergere

Rularea 8 a trecut în proiectul QA izolat: A/B/C au fost închise,
ambele identități au ajuns la 3/3, iar revenirea P2 în B a fost verificată
de la alegerea traseului de observații până la afișarea lămuririi. După
reîncărcări și ștergerea rezumatului local B **doar** la P1, ambele au rămas
la 3/3: P1 a pierdut doar B, iar P2 a păstrat lămurirea. C a rămas
„verificat, fără observații”, distinct de „indisponibil”.

Cererile fără Auth sau fără App Check au fost respinse, la fel ca accesul
la camera veche și cererea de rezultat pentru alt titular. În final,
browserul a avut zero înregistrări de mesaj în camerele testate, iar
Firestore zero mesaje în clar și zero plicuri criptate pentru acele
camere; recepțiile și metadatele de operare au rămas. Granturile și
sesiunile temporare au fost revocate, permisiunea de invocare adăugată
eliminată și politica inițială restaurată. Camerele istorice au rămas
neschimbate.

Decizia privește livrarea codurilor pentru **trei conversații fictive
fixate**, nu capacitatea backendului de a analiza E2EE arbitrar. Zero
apeluri la Qwen și nicio activare de produs.
[Raportul final](../../../output/private-evaluation/verified-observations-firebase-qa-standalone-01/qa-run-8-invoker-finish/result.json).

## Sursa observațiilor pe dispozitiv — probă trecută în emulator

Modul local `--device-observations` rulează aceleași reguli deterministe în
browser, din mesajele deschise din IndexedDB, nu dintr-un rezultat pregătit.
Verifică încheierea, titularul, camera, autorii, revizia, ordinea și
completitudinea înainte să aplice regulile. Scrierea rezumatului AES-GCM și
eliminarea mesajelor folosesc tranzacția existentă. La revenire, aceeași
finalizare poate folosi mesajele încă prezente. Dacă textul lipsește sau
este incomplet, nu se scrie o observație: cardul este „indisponibil”, nu
„verificat, fără observații”. Metadatele structurale au contract separat.

| Conversație fictivă nouă | P1, după reîncărcare | P2, după reîncărcare |
|---|---|---|
| A · RO | `receipt-only` | `offered-choice` |
| B · EN | `clarified-meaning`, `own-choice`; P1 a aflat finalul la revenire | Verificat, fără observații; nu i s-a atribuit alegerea relatată |
| C · RO | Indisponibil: textele locale ale lui P1 au fost eliminate înainte de încheiere în test | Verificat, fără observații |

În două profiluri Chrome, cu Auth/Firestore emulator și IndexedDB real,
ambele conturi au trecut 0/3 → 3/3. În rezumatele de observații au rămas doar
codurile și câmpurile de legare `owner`, `roomId`, `version`, înregistrate
criptat, fără text sau citate. Zero mesaje locale după finalizare, zero
cereri cu text decriptat, zero cereri externe și zero apeluri la model.
Ruta de proiecție pe server a respins controlul cu HTTP 400. Textele
fictive au fost încărcate ca intrare statică și transportul Signal a fost
simulat; nu se pretinde o probă de transport E2EE live, generalizare sau
activare de produs. Accesul Firebase QA nu a fost redeschis.

[Raportul automat](../../../output/private-evaluation/2026-11-28-device-observations-emulator/browser-result.json)
· [Testul din browser](v1-main/device-observations-browser-check.mjs).

Pornire manuală exclusiv locală:

```powershell
node 'C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb\tools\qa\deepinfra-postanalysis\v1-main\start.mjs' --device-observations
```

**Următoarea probă, pregătită și neexecutată (29 noiembrie):** un singur
chat E2EE real în proiectul QA, calcul din mesajele primite pe client
și diagnostic separat de pragul 3/3. Numai client local, fără deploy,
fără observații pregătite de server și fără model. Fereastra cu patru
granturi de chat și două conturi sintetice nu a fost deschisă; cere
aprobare nouă. [Plan, manifest și comandă](../../../output/private-evaluation/2026-11-29-device-observations-live-qa/approval.md).

**Prima încercare online, oprită:** P1 a trimis un plic criptat; P2
nu l-a primit deoarece regulile perechii de observații cereau și controlul
vechi activ. Calculul pe dispozitiv și recitirea nu au fost demonstrate
online. Revocarea este confirmată, endpointul vechi a rămas închis.

**A doua încercare online, oprită:** perechea structurală a trecut Auth,
App Check și citirea camerei și a inboxurilor. P2 a afișat ambele replici,
cu P1 ca ofertant și P2 ca autor al alegerii. În captura P2,
`relay200=1` și `ack200=1`, dar `blocked=2`. Ghidul a refuzat confirmarea
`matched` cu HTTP 409 înainte de încheierea probei în browser. Raportul
confirmă revocarea, endpointul vechi închis și zero apeluri la model.
Nu s-a confirmat online calculul, salvarea sau citirea după reîncărcare.
[Raportul rulării](../../../output/private-evaluation/2026-11-29-device-observations-live-qa-v2/run-1/result.json).

### Diagnostic ulterior, exclusiv offline

- Serverul QA existent a reprodus `409` cu doi participanți confirmați,
  două mesaje și contorul `blocked=2`. Cu singura diferență
  `blocked=0`, aceeași etapă a primit `204`. Cele două evenimente
  istorice **nu pot fi identificate retrospectiv**: contorul lor nu
  păstrează motivul, iar mesajele CSP din consolă nu identifică acel contor.
- [Candidatul de diagnostic](v1-main/device-observation-live-audit-diagnostic.js)
  separă marcajul de text, integrarea interzisă, funcția din afara listei,
  plicul sau codificarea nevalidă și blocarea separată de CSP. Păstrează
  doar numărători pe categorii, fără URL-uri, mesaje, tokenuri sau plicuri.
  Nu schimbă condiția `blocked=0` și nu este conectat la runnerul v2 înghețat.
- În [testul Chrome offline](v1-main/device-observations-live-offline-browser.mjs),
  aceleași două mesaje fictive au fost introduse ca mesaje deja primite,
  nu prin Firebase. Finalizatorul online din aplicație, regulile și seiful
  IndexedDB/AES-GCM au fost reale. După reîncărcare, P1 are `codes=[]`
  (verificat, fără observații) și numai P2 are `offered-choice`. În
  contraprobă, un mesaj lipsă dă „indisponibil” la ambele profiluri.
  După finalizare: zero înregistrări de mesaje, zero text sau citate în
  rezumat, zero cereri externe. Testul nu verifică din nou transportul.
- Au trecut 10 teste Node, inclusiv reproducerea răspunsului HTTP, și
  testul Chrome cu două profiluri independente. Nicio relansare, nicio
  schimbare de acces, nicio publicare, zero apeluri la model.

**Reluare v3 pregătită, nu pornită.** Ghidul QA servește diagnosticul
nou și raportează prima etapă oprită plus categoriile blocărilor. Au
trecut 14 teste Node și proba în Chrome offline a ghidului. Preflight-ul
cloud confirmă un prag de oprire: granturile vechi sunt restaurate, dar
ambii membri sunt încă legați de aceeași cameră expirată și neîncheiată
în Firebase. Nu s-a activat acces și nu s-a modificat camera.
[Manifest, pași și comandă condiționată](../../../output/private-evaluation/2026-11-29-device-observations-live-qa-v3/approval.md).

**Rezultat v3, 30 noiembrie:** camera veche a fost încheiată separat, iar
preflight-ul a trecut. În reluare, ambele conturi au trecut Auth și App
Check, dar ghidul a oprit proba la confirmarea camerei:
`P1 / room / network-audit-blocked`, `unlistedCallable: 1`. Toate
granturile și sesiunile temporare au fost revocate. Rezultatul online nu
conține o cameră confirmată de ghid sau o observație locală verificată.
[Raport v3](../../../output/private-evaluation/2026-11-29-device-observations-live-qa-v3/run-1/result.json).

**Reproducere offline:** modulul Home încearcă automat
`getConversationHistoryV2` după autentificare, înainte de deschiderea
chatului, și reapelază fluxul de istoric la revenirea în Home. Funcția
nu face parte din lista permisă a probei. Codul Home și auditul real,
cu Firebase și DOM simulate, reproduc exact un `unlistedCallable` la
pornire fără a expedia cererea. Raportul online păstrează numai
categoria, deci numele funcției din rularea reală nu poate fi confirmat
retrospectiv. Corecția candidată sare încărcarea istoricului în metoda
comună, doar în modul QA de observații pe dispozitiv. Testată în memorie:
zero încercări de istoric la intrare/revenire, comportamentul altui pilot
neschimbat și o funcție nepermisă rămâne blocată. Aplicația și cele 32 de
fișiere fixate în manifestul v3 nu s-au modificat. Nu s-a pregătit o
reluare nouă și nu s-a deschis accesul.
[Test offline](v1-main/device-observation-home-startup.test.mjs).

**V4 pregătită după aplicarea corecției.** Home sare încărcarea
istoricului opțional numai în modul de observații QA pe dispozitiv.
Lista permisă și `blocked=0` rămân aceleași. Cele 17 teste Node și
verificarea Chrome/IndexedDB offline au trecut. Home și ghidul au
confirmat camera pentru ambele roluri în testul cu Firebase simulat.
Preflight-ul în citire a trecut: stările anterioare ale ambilor membri
sunt încheiate, granturile sunt restaurate și endpointul vechi închis.
Rularea live nu a pornit și cere aprobare nouă.
[Manifest și comandă v4](../../../output/private-evaluation/2026-11-30-device-observations-live-qa-v4/approval.md).
