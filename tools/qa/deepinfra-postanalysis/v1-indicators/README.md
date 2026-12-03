# VibeLink — indicatori locali V1, pe date fictive

Calculator și prezentare reutilizabile, fără conectare la runtime-ul Analytics
autentificat. Pilotul, Llama direct, parserul v3 și `qa-listening-selection-2`
rămân neschimbate. Niciun apel la furnizor și niciun deploy. Serverul de mai jos
ascultă doar pe `127.0.0.1`, servește numai lista de fișiere a prototipului și
blochează conexiunile din pagină prin CSP.

Din rădăcina proiectului, pentru acces din browserul local:

```powershell
node tools/qa/deepinfra-postanalysis/v1-indicators/serve.mjs
```

- Previzualizare: `http://127.0.0.1:5531/tools/qa/deepinfra-postanalysis/v1-indicators/preview.html`
- QA: `http://127.0.0.1:5531/tools/qa/deepinfra-postanalysis/v1-indicators/qa.html`

Dacă serverul era deja pornit înaintea acestei modificări, oprește-l cu `Ctrl+C`
și rulează din nou comanda: lista de fișiere permise se încarcă la pornire.

1. Deschide previzualizarea. Dacă ai progres salvat, apasă **Resetează demonstrația**.
2. Apasă **Încheie următoarea conversație fictivă** de trei ori. La 0/3, 1/3 și
   2/3 nu se afișează indicatorii. Comută Ada/Dan și reîncarcă la fiecare prag.
3. La 3/3 apar Sinapsa din Analytics și opt carduri pentru participantul selectat, nu două rezultate
   amestecate. Claritatea Adei este **66,7% ajustat** (9 favorabile, 4 contrare),
   a lui Dan **78,6% ajustat** (10 favorabile, 2 contrare). Clarificarea Adei are
   o singură observație, Reflecția ei nu are dovezi, iar Ascultarea lui Dan are
   **11 din 12** rezultate tehnice disponibile: cardurile rămân vizibile fără bară.
   Reciprocitatea este 13/25 ture pentru Ada și 12/25 pentru Dan; Ritmul are
   medianele 11 s din 10 intervale, respectiv 8,5 s din 12, fără bară.
   Nodul și cardul Claritate folosesc aceeași valoare. Selectarea unui centru
   evidențiază filamentele existente asociate cu el, fără valori pe legături.
   Nodurile fără date rămân selectabile și nu au aspectul unei valori mici.

Progresul este comun fiindcă ambii participanți apar în aceleași trei conversații
fictive. Browserul salvează doar ID-urile fictive, participantul selectat și limba
în `localStorage`. Nu este stocare de cont ori istoric real. Duplicatele, camerele
neîncheiate/neeligibile și conversațiile altui participant nu deblochează ecranul.
ID-urile de contribuție sunt separate per conversație. Adunăm observațiile,
apoi trecem o singură dată prin calculatorul existent; nu facem media barelor.
La Ritm se reunesc intervalele comparabile din interiorul conversațiilor, niciodată
pauzele dintre ele și nici medianele per sesiune. Laplace și precizia barei nu s-au schimbat.

În QA selectează `Control 6/10` sau `Control 3/3`. Compară brut, Laplace și
Bayesian demo cu α/β per centru, Wilson din voturi reale și schimbările de stare.
Controlul 6/10 dă 58,3% Laplace; o inversare S/C dă 50% sau 66,7%. Pentru 3/3,
inversarea spre 2/3 dă 80% → 60%; dacă un S devine abținere, numitorul scade
sub 3, iar bara dispare. Zero favorabile din trei contrare este 0% brut și
20% Laplace, nu lipsă de dovezi. Intervalele Wilson nu sunt calibrare semantică.

Cele patru perechi de Ascultare (RO/EN) au B identic și doar A schimbat, cu
referințe și pasaje fixate. Bara se recalculează cu două voturi favorabile de
control și eticheta țintei. O fișă locală JSON poate fi încărcată **numai în QA**;
cheile sunt ID-urile variantelor afișate, iar fiecare valoare conține `outcome`,
`aEvidence`, `bEvidence`, `reason` și `reviewedGrounding`. Ultimul câmp este
decizia relectorului independent că justificarea urmărește schimbarea din A;
codul nu rejudecă automat proza. Ambele variante trebuie să treacă. Fără fișă,
perechile sunt **nemăsurate cu modelul**.

## Verificat / checkpoint

```powershell
node --test tools/qa/deepinfra-postanalysis/v1-indicators/window.test.mjs tools/qa/deepinfra-postanalysis/v1-indicators/test.mjs tools/qa/deepinfra-postanalysis/test-participant-indicator-qa.mjs tools/qa/deepinfra-postanalysis/test-participant-indicator-uncertainty.mjs
node tools/qa/deepinfra-postanalysis/v1-indicators/browser-check.mjs '<calea Playwright locală>'
```

55/55 teste offline (7 pentru deblocare și agregare, 48 existente). Istoricul
se citește doar în teste. Chrome headless, cu acces loopback aprobat, a trecut
fluxul 0/3–3/3 cu reîncărcare la fiecare prag pentru Ada și Dan, afișarea a opt
carduri numai după deblocare, schimbarea limbii, resetarea și pagina QA.
Zero cereri externe. Verificarea Sinapsei confirmă și paritatea exactă dintre
valoarea nodului și cea a barei Claritate pentru Ada și Dan. Testul nu validează
sursa semantică.

## Pilot și conectarea la rezultate reale

Pilotul direct a finalizat 12/12 apeluri într-o cameră fictivă QA, cu pachete
criptate pentru ambele conturi. Afișarea a fost observată pentru P2; receipt-ul
probei cloud nu confirmă decriptarea și salvarea la P1. Pilotul și parserul v3
leagă proza de participant și contribuție, nu generează voturi validate pentru
calculator. Modul local nu înlocuiește și nu modifică pilotul.

Progresul autentificat și sursele structurale sunt acum conectate **în emulator**;
vezi [verificarea Sinapsei în aplicație](../v1-main/SINAPSA.md). Conectarea cloud
și probele de recuperare pentru ambii participanți rămân separate. Centrele
semantice mai au nevoie de observații tipizate, atribuite și validate pe cazuri
noi. Nicio activare pentru utilizatori, inferență sau deploy.
