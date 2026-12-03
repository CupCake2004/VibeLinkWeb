# O singură probă reală — pregătire pentru aprobarea proprietarului

Nu executa toate etapele automat. `setup` cere aprobări pentru modificările de
infrastructură, dar NU aprobă și NU pornește inferența. `activate` cere separat
aprobarea camerei și a bugetului; nici acesta nu apelează DeepInfra. Pornirea
plătită rămâne un singur click manual în interfață, după acordul ambilor.

## Stare verificată read-only în cloud

- Proiect: `vibelink3-888ba`; regiune: `us-central1`.
- Cele două UID-uri QA există în Auth și nu au conturile dezactivate în Auth.
  Aceasta nu dovedește că browserul deține o sesiune curentă validă.
- Toate cele patru granturi v2/E2EE există, dar au expirat.
- Configurația reCAPTCHA v3 App Check există; atestarea efectivă din browser
  nu a fost verificată. Nu generăm debug tokens și nu ocolim App Check.
- `DEEPINFRA_API_KEY`, noul callable, politica directă și registrul comun cloud
  au răspuns HTTP 404. Nu le-am creat în pregătire.

Acestea sunt blocaje reale înaintea probei, nu rezultate ale simulărilor.

## Configurație fixă

Llama direct `meta-llama/Llama-3.3-70B-Instruct-Turbo`, profil
`llama-direct-base-v1-local-1`, schema minimală cu `analysis`, parser v3.
`temperature=0`, `top_p=1`, `max_tokens=2304`, `n=1`, `stream=false`.
Prompturile și rubricile sunt byte-identice bazei; fără anyOf, clasificatoare
vechi, retry sau fallback.

O cameră exclusiv cu cele două conturi QA, maximum 12 mesaje și 12 contribuții,
maximum 12 apeluri seriale. Autorii și ID-urile originale se păstrează; fiecare
B primește numai prefixul eligibil. Pentru această verificare se poate folosi
scenariul fictiv existent NEW-RO-02, cunoscut/dezvoltare, nu conversații private.

Fișierele și hashurile artefactului sunt în `manifest.json`. Intrarea efectivă,
ID-ul camerei, digestul și corpurile nu pot fi înghețate înainte să existe camera.
Fiecare participant capturează independent textul decriptat înainte de ștergere;
acordurile trebuie să coincidă pe digest/profil. Serverul construiește corpurile,
înregistrează hashurile și reverifică hashul înaintea fiecărui dispatch. Referințele
și etichetele relectorului nu sunt transmise.

## Execuție durabilă și limite

- Se cere fereastra integrală de 390 s plus 10 s pentru finalizare, înaintea
  înregistrării intenției, după commit și imediat înainte de fetch.
- Job 510 s incluzând pregătirea; callable 540 s; client 550 s. Limita per apel
  nu se micșorează tacit. De aceea NU promitem toate cele 12 rezultate: după
  aproximativ 110 s consumate, următorul apel nu mai poate porni.
- Înainte de rețea se persistă `dispatch-uncertain`. După fiecare răspuns se
  persistă meteringul, starea cererii și ambele rezultate parțiale criptate.
- Întreruperea trimitere–salvare lasă cererea incertă și rezerva reținută;
  statusul recuperează ultimul checkpoint, fără resubmit. Celelalte ținte sunt
  netrimise explicit. Nu există reluare de worker/model după întrerupere.
- `not-sent`, `dispatch-uncertain`, `technical-failure`, `invalid-response` și
  `complete` sunt stări de execuție, nu abțineri semantice. Costul necunoscut
  este un câmp independent, nu un verdict. Usage-ul cunoscut nu este factura.
- Se păstrează separat etapa de transport, durata și ID-ul furnizorului când
  acesta a fost primit. Abort local nu garantează anularea facturării.

## Buget reconciliat

1.020.754 microUSD bază istorică + 2.312.007 microUSD din 31 de rezervări cu
lanț exact = 3.332.761 microUSD păstrați conservator. Nu sunt costuri facturate
confirmate și nu am eliberat costuri necunoscute. Registrul cloud lipsește:
inițializarea lui este o modificare explicită din `activate`.

Tarif standard verificat: 0,10 USD input / 0,32 USD output per milion, nu Flex.
Input guard maximum 16.384 și output maximum 2.304, factor 1,25:
`ceil(1,25 × (16384 × 0,10 + 2304 × 0,32)) = 2970 microUSD/apel`.
12 apeluri = maximum **35.640 microUSD = 0,035640 USD** rezervă nouă.
Plafon cumulat propus **3,368401 USD**. Costurile Firebase/build nu sunt incluse
în rezerva DeepInfra și nu sunt declarate gratuite.

Prepararea este valabilă 24 h pentru setup/activare; după aceea se reverifică
prețurile/registrul și se pregătește un manifest nou, fără relansare automată.
Expirarea nu blochează statusul sau curățarea. O schimbare a surselor/registrului
blochează deploy-ul/activarea, nu este acceptată implicit.

## Comenzi exacte, în ordine

Din PowerShell:

```powershell
Set-Location 'C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb'
& '.\tools\qa\deepinfra-postanalysis\v1-pilot\Start-Pilot.ps1' -Phase setup
```

Scriptul verifică hashurile, reface numai controalele cloud read-only, apoi cere
`APROB` pentru: crearea numai a secretului backend lipsă (valoare introdusă
mascat numai în terminal), reînnoirea numai a celor patru granturi QA pentru
minimum 48 h, instalarea exactă din lockfile în staging și deploy-ul numai al
`postanalyseDirectQaPilot`. Fără modificarea secretelor existente, Hosting,
rules, activare globală sau alte funcții. Nicio cerere DeepInfra.

Nu folosi ExecutionPolicy Bypass. Dacă execuția scriptului este blocată, oprește
și raportează blocajul, fără schimbarea politicii Windows sau ocolirea protecției.

După setup, în cele două profiluri deja separate pentru QA, deschide:

`http://127.0.0.1:5501/frontend/app/app.html?conversationV2Pilot=1&e2eePilot=1&semanticHead=stable-v1&directPilot=1`

Conversație fictivă → încheiere confirmată → captură în panoul QA. Păstrează
ambele file deschise: snapshotul este numai în RAM. Notează ID-ul camerei din
panou, fără cheia API, apoi:

```powershell
& '.\tools\qa\deepinfra-postanalysis\v1-pilot\Start-Pilot.ps1' -Phase activate
```

Introduci ID-ul exact și aprobi explicit camera, noua rezervă/plafonul, acordul
și accesul maximum o oră și curățarea la final. Acest pas face CAS pe documentele
exacte; nu resetează un registru diferit și nu rearmează o probă existentă.

În fiecare filă bifezi acordul pentru transmiterea snapshotului fictiv și apeși
`Confirmă acordul meu`. Aceste două callable-uri trebuie să reușească efectiv
Auth + App Check + acces + generație + granturi în cloud înaintea pornirii.
Apoi UN SINGUR participant apasă `Pornește analiza QA o singură dată`.
Celălalt folosește numai `Recuperează rezultatul existent`.

Status read-only, fără inferență:

```powershell
& '.\tools\qa\deepinfra-postanalysis\v1-pilot\Start-Pilot.ps1' -Phase status
```

La sfârșit, după salvarea dovezilor și relectura QA, curățarea server:

```powershell
& '.\tools\qa\deepinfra-postanalysis\v1-pilot\Start-Pilot.ps1' -Phase cleanup
```

Se dezactivează numai politica acelei camere, se șterg relay-ul, amprentele și
cheile acordurilor. Rămân tombstone-ul și contabilitatea, inclusiv incertitudinile.
Separat, în fiecare cont, `Revocă și șterge rezultatul local`. O copie deja
exportată/decriptată nu poate fi retrasă; nu promitem ștergere fizică sigură.

## Raportul după probă

Nu este completat anticipat. Se vor separa: intențiile durabile, răspunsurile
primite, invalide, eșecurile, incertitudinile și contribuțiile netrimise; acordurile
cloud, asocierea UID/rol/cameră/digest, criptarea, livrarea către ambii și statusul
după reload; parsarea și proza originală; semantica, dovezile și omisiunile;
usage-ul și durata per cerere, costul estimat cunoscut versus necunoscut.

Pentru o conversație fictivă nouă, codul nu caută răspunsuri de replay: pregătește
prefixele și trimite configurația fixă, dacă toate limitele și autorizările trec.
Acest traseu nu este încă demonstrat cloud. Parserul organizează proza, nu produce
etichete semantice. Calculatoarele R/R primesc timpi/ture confirmate; calculul
indicatorilor semantici, selecția unor concluzii finale și formula barelor rămân
nevalidate/neimplementate pentru această proză. Nu folosim etichetele relectorului
pentru alimentarea lor. Niciun scor global și nicio probă ulterioară automată.
