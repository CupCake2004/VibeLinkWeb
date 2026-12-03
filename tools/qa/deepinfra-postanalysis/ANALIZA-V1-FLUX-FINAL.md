# Analiza V1 în VibeLink

Stare și plan de finalizare · 3 decembrie 2026

**Produsul are opt centre.** Ținta este să afișăm indicatori procentuali pentru cele șase centre semantice când îi putem susține, plus ponderea turelor pentru Reciprocitate și mediana în secunde pentru Ritm. Reciprocitatea a fost prima valoare conectată la rezumatul produs de chatul principal în implementarea locală. Asta nu schimbă ținta și nu elimină celelalte centre.

## Ce vede utilizatorul

`Chat E2EE → conversație încheiată → rezumat personal criptat → 3/3 → Sinapsă, detalii și reflecție finală`

1. Utilizatorul conversează în Home, fără card sau comandă de test. Bula proprie poate apărea imediat; confirmarea serverului este o stare distinctă. Mesajele neconfirmate nu intră în rezumat.
2. Încheierea confirmată pornește salvarea pe dispozitiv. Aplicația verifică titularul, camera și completitudinea înainte de ștergerea mesajelor. Rezumatul nu păstrează transcript, citate sau text decriptat. Dacă intrarea e incompletă, rezultatul local e indisponibil; nu calculăm din bucata rămasă.
3. Recepțiile serverului dau progresul contului. Analytics selectează primele trei conversații eligibile, distincte, încheiate și cu mesaje confirmate, ordonate după `endedAtMs`, apoi după ID. Rezumatele locale se caută după **acele trei ID-uri și același cont**. Un profil de browser fără rezumate poate vedea `3/3`, dar nu primește valorile lipsă. Progresul nu este scor și nu se schimbă la ștergerea unui rezumat local.
4. Sinapsa, cardurile și reflecția folosesc aceleași rezultate agregate pentru utilizatorul curent. Adunăm numărătorile înainte de calcul, fără media procentelor pe camere. Când există un procent, aceeași valoare controlează bara, raza nodului și lățimea impulsului; evidențierea de selecție este separată. Un zero măsurat nu arată ca un rezultat lipsă. Un centru fără valoare rămâne selectabil și nu blochează celelalte.

## Cele opt centre și formulele lor

| Centru | Ce măsoară | Rezultatul afișat când există date suficiente |
|---|---|---|
| Claritate | Dacă sensul contribuției este inteligibil. O schimbare de subiect nu o face neclară. | Indicator ajustat, din voturile verificate pentru inteligibilitate sau împotriva ei. |
| Continuitate | Dacă replica dezvoltă firul conversației sau se abate demonstrabil de la el. | Indicator ajustat, din voturile verificate. Dezacordul relevant nu este o abatere. |
| Ascultare | Cum folosește, deformează sau contrazice demonstrabil o informație ori o cerință concretă. | Indicator ajustat, din voturile verificate. „Am primit” nu dovedește utilizarea și nu produce vot. |
| Exprimare | Frecvența cu care apare o idee, alegere, preferință, trăire sau limită proprie în replicile evaluabile. | `100 × S/(S+A₀)`. `A₀` înseamnă „evaluabilă, dar fără poziție proprie identificată”, stabilit explicit; nu există `counter` aici. |
| Clarificare | Dacă participantul identifică o ambiguitate, o lămurește sau refuză explicit o lămurire relevantă. | Indicator ajustat, din voturile verificate. Lipsa unei ocazii nu înseamnă refuz. |
| Reflecție | Dacă participantul își reconsideră explicit propria perspectivă sau refuză demonstrabil reconsiderarea. | Indicator ajustat, din voturile verificate. Nu se confundă cu textul final al ecranului. |
| Reciprocitate | Ponderea turelor proprii din totalul turelor celor doi, din cele trei rezumate. | `100 × ture proprii / total ture`. Exemplu: „60% · 6 din 10 ture”. Nu există o țintă de 50%. |
| Ritm | Timpul median al răspunsurilor proprii, din intervalele comparabile din interiorul camerelor. | Exemplu: „5,9 s · 6 intervale comparabile”. Fără procent, fără media medianelor. |

Pentru cele cinci rânduri cu „indicator ajustat”: `S` = `support`, `C` = `counter`, cel mult un vot pe contribuție și centru. Bara folosește Laplace, `100 × (S+1)/(S+C+2)`. Brutul `100 × S/(S+C)`, Bayes pe centru și intervalul Wilson 95% pe voturile reale rămân disponibile în QA. La `S+C=0` nici priorul nu produce o valoare. Exemplu: șase voturi favorabile și patru contrare înseamnă **60% brut**, dar **58,3% ajustat**; utilizatorul vede numărătorile reale lângă valoarea ajustată. Exprimarea nu se netezește.

Pragul actual al calculatorului e de trei observații care intră în numitor; lipsa sau invaliditatea tehnică împiedică afișarea. O abținere generică, o relație neconcludentă ori o eroare nu intră în numitor. Separat măsurăm **acoperirea verificatorului**, pe eligibilitate stabilită înainte de răspuns și distinct pentru fiecare centru. Dacă avem 20 eligibile, cinci verificate și patru favorabile, raportăm `5/20` acoperire și `4/5` favorabile între cele verificate; **nu afișăm 80% drept rezultat al conversației**. Pragul de acoperire de 60% există în QA; nu este singur o aprobare de produs. „Analizat, fără observații”, „prea puține dovezi” și „rezultat indisponibil” rămân stări diferite.

## Ce este demonstrat și ce nu

| Piesă | Dovada existentă | Limita pentru produs |
|---|---|---|
| Chat E2EE pe web | Proba live limitată a încheiat o cameră cu trei mesaje criptate și recepții pentru ambele conturi. Accesul temporar a fost revocat. | Dovada este despre transport și finalizare, nu despre afișarea a opt rezultate live. Nu avem de refăcut proba de transport. |
| Fluxul comun, Sinapsa și cardurile | În emulator: doi participanți, `3/3`, reîncărcare, opt centre, calcule și afișare pe aceeași proiecție. Ultima legătură dintre chatul principal și Analytics este în cod local, verificată țintit cu intrări fictive. | Legătura locală nu este lansarea publică. În proba Analytics de producție, contul avea recepțiile, dar profilul testat nu avea seiful local căutat de cititor; un procent real nu a fost confirmat acolo. |
| Ritm | Mediana comună și afișarea sunt verificate în emulator, cu liste complete. În QA online a fost afișat; recalcularea independentă online este documentată doar pentru camera C. | Păstrarea noilor intervale rămâne oprită pentru utilizatori. Putem citi date eligibile existente; pentru scriere trebuie aprobată reținerea locală criptată a intervalelor sortate, fără ore absolute sau sincronizare. |
| Observații text | Livrarea și ștergerea independentă au trecut în Firebase QA pentru coduri pregătite. Separat, într-o cameră E2EE live, P2 a calculat local `offered-choice`, P1 a rămas fără observații, iar după reîncărcare codul a persistat fără text și cu zero înregistrări locale de mesaj. | Aceste reguli înguste pot susține text factual; nu acoperă toate sensurile din chat și nu generează automat voturi. Scrierea lor pe ruta obișnuită nu a fost activată pentru utilizatori. |
| Procente semantice | Formulele, contractul și afișarea celor șase centre există. În emulator, barele au primit **referințe QA**, nu verdicte automate validate. Verificatorul separă identitatea și citatul exact de relația demonstrată. | Sursa automată verificată nu este conectată în produs. Probele au găsit atribuiri greșite, dovezi irelevante și acoperire insuficientă. Proza Llama v3, un ID valid, un citat exact sau o etichetă Qwen nu sunt un vot. |
| Reflecția finală | Compunere deterministă RO/EN din proiecția comună, verificată în emulator. Modulul este publicat pe Hosting cu ecranul V1 oprit. | Nu este vizibilă pe site cât timp V1 este oprit. Nu folosește proză de model, citate sau scor global. |

Llama direct și parserul v3 rămân reperul QA. Qwen rămâne generator în experimentele de verdict; memoria de corecții și Omega rămân în QA, fără legătură cu procentele sau cu raza Sinapsei. Nu trebuie refăcute calculatoarele, harta sau comparațiile între modele.

## Reflecția finală

Este explicația scurtă a **rezultatelor** participantului din cele trei conversații, în același ecran. Centrul „Reflecție” rămâne, în schimb, indicatorul pentru reconsiderarea propriei perspective.

Exemplu fictiv: „Ai avut 6 din 10 ture. Ai ales explicit una dintre opțiunile oferite. Claritate: 58,3% ajustat, cu 6 observații favorabile din 10 cu verdict. Pentru Ritm nu sunt disponibile intervale suficiente.” Primele două propoziții apar numai dacă există rezultatul structural și codul de observație corespunzător; procentul apare numai după validarea semantică. Nu includem transcript, proză QA, scor global, etichete de personalitate sau cerere de confirmare a analizei.

## Ce mai avem de făcut

1. **Activarea V1, după aprobare.** Cititorul și reflecția au fost publicate cu steagul oprit în versiunea Hosting `4ff5c4f75198715d`. [Rezultatul publicării](../../../output/private-evaluation/2026-12-03-analytics-v1-final-reflection/hosting-off-ImGNNf/hosting-live-verification.json) confirmă overlay-ul, fișierele Home și chat neschimbate și accesul închis. Înainte de activare, rămân conectarea scriitorului pe traseul normal și verificarea că profilul de browser de pe originea live are rezumatele celor trei conversații eligibile. Oprim accesul pe server dacă afișarea controlată nu trece. Retenția intervalelor rămâne neactivată pentru utilizatori până la decizia de lansare.
2. **Procentele semantice, după V1.** Conectăm la calculator voturile verificate, nu codurile text. Începem cu ocazii precise: Exprimare când se cere o preferință și Clarificare când se cere explicit o lămurire. Fixăm separat eligibilitatea, pragul de acoperire și precizia pe `support` și `counter`/`A₀`. Pentru restul, alegerea sursei contextuale este separată; niciun text decriptat nu se trimite implicit extern. Un centru fără suficientă dovadă rămâne fără procent.

### Verificare locală

Patru teste unitare au trecut prin `RUN-TESTS.mjs qa-test`. În proba integrată din Chrome, două conturi au încheiat trei camere din Home în emulator și au urmărit `0/3 → 3/3`. P1 a aflat la revenire de încheierea camerei B. Nodul, cardul și reflecția au arătat **55,6% · 5 din 9 ture** pentru P1 și **44,4% · 4 din 9 ture** pentru P2, inclusiv după reîncărcare. Ritmul a folosit patru intervale sintetice la P1 și a rămas „prea puține intervale” la P2 (două).

P1 a păstrat codurile pentru primire, lămurire și alegere proprie; P2 a primit codul pentru alegerea unei opțiuni oferite. Rezumatele locale au fost criptate și nu mai existau mesaje locale după încheiere. Au rămas doar codurile de observație și intervalele sortate, în câmpurile lor, alături de rezumatul structural. Auth, Firestore și IndexedDB au fost reale în mediul de test; replicile sunt fictive, iar transportul Signal a fost simulat. Zero cereri externe, zero apeluri la model, fără publicare.

## Cod și dovezi

- [Finalizarea confirmată](../../../frontend/crypto/finalize-structural-conversation.mjs), [proiecția de cont](../../../frontend/analysis/indicators/structural-window.mjs), [calculatorul](../../../frontend/analysis/indicators/calculator.mjs), [acoperirea QA](../../../frontend/analysis/indicators/verified-coverage-v1.mjs) și [afișarea în Sinapsă](../../../frontend/analysis/indicators/synapse.mjs).
- [Integrarea celor opt centre în emulator](v1-main/V1-EIGHT-INTEGRATION.md), [proba online structurală](v1-main/SINAPSA-STRUCTURAL-ONLINE-PLAN.md), [observația calculată pe dispozitiv în proba E2EE live](../../../output/private-evaluation/2026-11-30-device-observations-live-qa-v4/run-1/result.json).
- [Starea lansării Analytics din 30 noiembrie](../../../output/private-evaluation/2026-11-30-analytics-v1-production-pilot/pilot-close-report.md), [jurnalul QA V1](V1-STATUS.md), [exemplul QA de reflecție finală](../../../output/private-evaluation/2026-11-09-postanalysis-fresh-paired-eight-1/final-reflection-mechanical-v1/report.md).
