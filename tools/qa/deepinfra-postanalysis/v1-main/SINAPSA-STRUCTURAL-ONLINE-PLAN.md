# Sinapsa — probă online cu valori structurale

Stare: scenariul și verificările de pregătire sunt gata offline. Nicio cameră,
identitate, configurație sau aprobare online nu a fost modificată în această etapă.

## Mediu și acces propuse pentru aprobare

P1 și P2 din proba precedentă au fiecare 14 recepții eligibile. Regula păstrată
este `messageCount > 0`, cu sortare după `endedAtMs` și ID-ul camerei la egalitate.
Trei camere noi nu pot deveni primele lor trei. Nu se șterge istoricul, nu se
modifică momentele de încheiere și nu se schimbă selecția în „ultimele trei”.

Proiectul Firebase configurat în repo este numai `vibelink3-888ba`. Potrivirea
E2EE folosește o coadă comună conturilor eligibile dintr-un proiect, nu o invitație
restrânsă la o pereche. Se propune un **proiect cloud Firebase QA separat** (ID-ul
concret trebuie confirmat; nu a fost creat sau detectat drept configurat în repo),
fără conturi sau date importate din producție. Doar două conturi sintetice noi,
denumite P1 și P2 în această probă, sunt înscrise în proiectul QA.

Schimbările necesare acolo, după confirmarea țintei și a costurilor Firebase:

- Aplicație web, Auth și App Check real pentru adresa locală QA folosită în
  ambele profiluri; Firestore cu regulile și indexurile existente. Nu se
  folosește token de depanare App Check și nu se relaxează regulile.
- Doar callables existente necesare pentru inițializare/istoric V2, pornirea și
  anularea unei potriviri E2EE, configurarea și consultarea cheilor E2EE,
  livrare/confirmare, încheiere și `getConversationAnalysisPageV2`. Funcțiile
  de inferență, jocurile și relay-ul de rezultate istorice nu sunt necesare.
  Deploy-ul exact al funcțiilor și regulilor, dacă proiectul nu le are, se
  pregătește exclusiv pentru proiectul QA confirmat. `CONVERSATION_V2_ENABLED`
  rămâne `false`.
- Patru granturi, numai în acel proiect: `conversation_v2_pilots/{uid}` și
  `conversation_e2ee_pilots/{uid}` pentru fiecare dintre cele două UID-uri
  noi. Fiecare cu `schemaVersion: 1`, `uid` egal cu ID-ul documentului,
  `enabled: true` și aceeași expirare, la 90 de minute de la activare.
  Nu se creează granturi pentru alte conturi și nu se ating granturile P1/P2
  din producție. Browserul local trebuie să valideze proiectul și cele două UID-uri
  QA printr-o configurație separată de `DIRECT_QA_UIDS`, nu doar printr-un URL.

## Timp de trimitere și salvare strict locală

Chatul E2EE obișnuit scrie ora de trimitere pentru propriile mesaje; pentru
textul primit SDK-ul poate expune ora recepției. Pentru proba celor două
profiluri, se refolosește formatul E2EE DataMessage existent care leagă ora
de trimitere de corpul criptat și autentificat, **fără** `directPilot=1`.
Ambele profiluri au același format activ dinaintea primului mesaj. Proba
presupune două profiluri pe același ceas de sistem. Se verifică egalitatea
șirului minimizat de roluri și diferențe de timp între cele două profiluri.

În modul local, numai pentru până la trei camere confirmate de server cu exact
cei doi participanți QA, se permite `windowTiming.selfIntervalsMs` la
finalizarea E2EE. Lista sortată conține exclusiv intervalele de răspuns proprii
din fiecare cameră, în milisecunde, fără ID-uri de mesaje, ore absolute sau
text, în rezumatul AES-GCM. Se păstrează salvarea și ștergerea textului în
aceeași tranzacție. Când lipsește o listă validă sau sunt sub 3 intervale,
Ritmul nu capătă o valoare; nu se mediază medianele camerelor. Regula și
perioada QA nu trebuie să activeze salvarea intervalelor pentru alte conturi,
camere, proiecte sau o a patra cameră eligibilă. Niciun consimțământ semantic
și niciun pornitor de inferență nu se folosesc.

## Ordinea probei și acceptare

1. Preflight cu `getConversationAnalysisPageV2` prin fiecare sesiune: **zero**
   recepții eligibile și nicio încheiere neatribuită probei în curs. Se oprește
   dacă proiectul sau perechea nu coincid, dacă istoria nu e goală pentru filtru,
   dacă Auth/App Check sau cheile E2EE nu sunt valide ori dacă mai există
   un cont activ cu grant de potrivire. Nu se încearcă potrivire în producție.
2. Deschide și încheie A, B, C, serial prin aplicație. În fiecare profil se
   confirmă perechea înainte de mesaje, fiecare mesaj așteptat este primit,
   iar la final ambii clienți finalizează local înainte de camera următoare.
   Se fixează ID-ul confirmat al fiecărei camere. În caz de eroare nu se
   creează o cameră de înlocuire, care ar schimba selecția.
3. La `3/3`, pentru **fiecare cont**, `roomIds` trebuie să fie exact `[A,B,C]`,
   cu 3 camere eligibile în total. Se verifică cele 3 rezumate în seiful
   criptat al proprietarului după ID, valorile concordante nod–card, atât
   înainte, cât și după reload în același profil. Nu se atașează valori
   fictive și nu se acordă credit numeric dacă rezumatele lipsesc.
4. Pentru fiecare cameră încheiată, verifică chatul gol, `list(roomId)` gol și
   numărătoarea `messages.byRoom` din IndexedDB egală cu zero, fără citirea
   sau exportul corpurilor. `list()` singur nu e dovadă că înregistrările au
   fost eliminate. Inbox-ul camerei trebuie să fie inaccesibil după încheiere;
   accesibilitatea transcriptului și politica de retenție a plicurilor E2EE
   pe server sunt lucruri distincte. Nu se promite ștergere fizică imediată
   a plicurilor din cloud.

## Referință pregătită offline

[`structural-online-trial.mjs`](structural-online-trial.mjs) fixează 19 mesaje
fictive, distribuția lor și întârzierile nominale. Aceste valori verifică
un control offline, nu sunt injectate în ceasuri sau afișare în probă.

| Cont | Ture din 16 | Mesaje din 19 | Reciprocitate exactă | Ritm nominal |
| --- | --- | --- | --- | --- |
| P1 | 9 | 11 | 56,25% | 9 s din 7 intervale |
| P2 | 7 | 8 | 43,75% | 6,5 s din 6 intervale |

În rularea online, turele și mesajele trebuie să coincidă cu scenariul.
Mediana se compară exact (înainte de rotunjirea UI) cu un calcul independent
pe intervalele autentificate observate în rulare, nu cu decalajele nominale
ale gesturilor. Pentru Ritm, nodul și cardul trebuie să prezinte aceeași
mediană în secunde și număr de intervale, fără bară sau scor. Pentru
Reciprocitate, bara/nodul folosesc valoarea exactă; afișajul poate rotunji.

Niciun apel la model, pachet expirat, scor semantic sau deploy în producție.

## Implementarea locală pregătită

- Adresă separată: `http://127.0.0.1:5542/`. Pe acest port, aplicația nu se
  inițializează fără o configurație QA validă. Configurația expiră, respinge
  identificatorii de producție și nu poate fi combinată cu opțiunile de
  inferență, replay sau evaluator semantic. Serverul local servește numai
  resurse; nu creează proiecte sau conturi și nu scrie nimic în Firebase.
- Înainte de potrivire, aplicația citește recepțiile contului: prima cameră
  cere zero eligibile, următoarele cer exact prefixul deja încheiat. Registrul
  local reține până la trei ID-uri confirmate pentru perechea QA din proiectul
  și fereastra aprobate. La final, Analytics nu acceptă altă selecție.
- Numai camerele admise reiau formatul DataMessage și opțiunea de intervale
  în rezumat. Panoul Analytics QA afișează `3/3` rezumate și verifică
  `messages.byRoom.count` pentru cele trei camere selectate, fără a deschide
  corpurile. Instrumentul local `structuralQa=1` permite capturarea separată a
  diferențelor de timp, fără a exporta text, UID-uri sau date absolute.

După aprobarea și pregătirea proiectului real, completează o copie locală a
`structural-cloud-config.example.json` cu Web SDK/App Check publice și cele
două UID-uri sintetice (fără parole sau secrete). Pornește din rădăcina repo:

```powershell
node tools/qa/deepinfra-postanalysis/v1-main/structural-cloud-serve.mjs '<cale către configurația QA aprobată>.json'
```

Nu porni șablonul ca atare: valorile fictive și fereastra neactivată sunt
respinse. Verificarea read-only a numelui propus `vibelink-structural-qa`
a întors HTTP 403 cu accesul Firebase CLI existent; nu putem deduce nici că
proiectul aparține proprietarului, nici că numele este liber. Nu s-a creat nimic.
Rămân de confirmat ID-ul, accesul administrativ, configurația Auth/App Check
și facturarea țintei, apoi se prezintă modificările online înainte de aplicare.

Verificare locală: 49/49 teste au trecut, inclusiv refuzul configurațiilor
de producție și expirate, izolarea conturilor, plafonul de trei camere,
ordinea ferestrei și dovezile de stocare simulate. Nu s-a verificat încă
autentificarea, potrivirea, ștergerea sau afișarea într-un proiect cloud QA.

## Proiectul QA creat · 19 noiembrie 2026

`vibelink-structural-qa-7c92` (**VibeLink Structural QA**) este activ. Citirea
Firebase a confirmat ID-ul și starea `ACTIVE`, iar Cloud Billing a confirmat
`billingEnabled: false` și niciun cont de facturare asociat. Nu am configurat
aplicația web, Auth, App Check, Firestore, granturile sau funcțiile și nu am
creat conturi ori conversații. Proiectul implicit din `.firebaserc` este în
continuare `vibelink3-888ba`. Nu se folosește proiectul implicit pentru această
probă; orice configurare viitoare trebuie țintită explicit la ID-ul QA.

## Infrastructura de bază QA · 19 noiembrie 2026

- Aplicația Web `VibeLink Structural QA Web` este creată și confirmată în
  proiectul `vibelink-structural-qa-7c92` (ID Web
  `1:825874147388:web:8e188b7cae94b7fbf27b39`). SDK config este disponibil;
  nicio cheie nu a fost publicată în dovadă.
- Firestore `(default)` este `FIRESTORE_NATIVE`, Standard, `us-central1`,
  cu accesul implicit închis; fără deploy de reguli/indexuri și fără date QA.
- App Check: înregistrare reCAPTCHA Enterprise (SCORE, singurul domeniu
  `127.0.0.1`, `allowAllDomains: false`, TTL `3600s`) confirmată prin recitire.
  Fără token de depanare sau modificări globale de enforcement. Înregistrarea
  nu dovedește că browserul obține o atestare validă din acest origin.
  Clientul local QA folosește `ReCaptchaEnterpriseProvider`, iar producția
  rămâne pe providerul v3 existent.
- Auth: cererea publică de inițializare a returnat `FAILED_PRECONDITION` (400).
  Citirea ulterioară a confirmat `CONFIGURATION_NOT_FOUND` (404). Nu s-au
  activat provideri și nu s-au creat conturi. Pasul următor este `Get started`
  în Firebase Authentication pentru proiectul QA; înainte de a activa
  email/parolă, se verifică posibilitatea de a ține înscrierea publică oprită.
- Facturare: confirmat `billingEnabled: false`. Nu s-au făcut granturi,
  deploy-uri, conversații sau apeluri la model. `.firebaserc` rămâne neschimbat.

### Auth confirmat după inițializarea din consolă

Configurația este disponibilă cu `subtype: FIREBASE_AUTH`. S-a setat și
recitit mai întâi `client.permissions.disabledUserSignup: true`; apoi s-au
activat strict `signIn.email.enabled` și `signIn.email.passwordRequired`.
Recitirea finală a confirmat autentificarea email/parolă, blocarea înscrierii
publice și facturarea în continuare dezactivată. Nu s-au creat utilizatori
sau granturi și nu s-a testat încă autentificarea în browser.

### Identități QA create și menținute inactive

Verificarea Admin Auth a găsit zero utilizatori înainte de operație și exact
doi după: `qa-structural-p1-7c92` (P1) și `qa-structural-p2-7c92` (P2), doar în
proiectul QA. Amândoi au adrese fictive `.example`, `disabled: true`, email
neverificat și nicio parolă. Nu s-au trimis emailuri și nu s-au creat granturi.
Aceasta nu demonstrează un login reușit. Parolele vor fi furnizate printr-un flux
local securizat înainte de probă, nu prin chat. Aplicația cere email verificat;
decizia de pregătire a adreselor sintetice rămâne strict în proiectul QA.

Rămâne aprobarea separată a planului Blaze, cerut pentru deploy-ul Cloud
Functions. Aprinderea granturilor de 90 de minute începe numai când serviciile
și sesiunile sunt gata; facturarea, deploy-ul și granturile nu au fost aplicate.

### Deploy țintit în proiectul QA

După activarea facturării de către proprietar, s-a publicat numai pachetul
`functions:structural-qa` în `vibelink-structural-qa-7c92`. Verificarea
Cloud Functions v2 în `us-central1` a confirmat exact 15/15 funcții `ACTIVE`,
fără funcții suplimentare, pe Node.js 22, cu maximum o instanță, zero instanțe
minime, timeout de 30 s și fără secrete configurate. Cele 49 de verificări
locale relevante au trecut.

CLI-ul a întors codul 1 după publicarea funcțiilor, pentru că nu a putut
configura neinteractiv politica de curățare Artifact Registry. Politica nu a
fost schimbată și deploy-ul nu trebuie repetat pentru acest avertisment.

Nu s-au publicat reguli sau indexuri Firestore, nu s-au activat utilizatorii
ori granturile și nu s-a pornit nicio conversație sau inferență. Producția
a rămas neschimbată. Înaintea probei în browser rămân pregătirea regulilor și a
indexurilor necesare în proiectul izolat, apoi accesul temporar al celor două
conturi QA.

### Reguli cloud și intrare locală QA pregătite pentru aprobare

Configurația `structural-cloud.firebase.json` publică doar
`structural-cloud.firestore.rules`. Nu refolosește regulile din rădăcina
repo-ului sau regulile emulatorului anterior. Interogările probei sunt
citiri directe sau interogări pe un singur câmp într-o colecție: mailbox
după `targetUserId`, coadă după `queuedAtMs`, istoric și paginare după
`updatedAtMs`, `endedAtMs` sau ID. Nu se publică indexuri compuse, TTL,
funcții, Hosting, IAM sau secrete. Funcțiile de retenție nu sunt instalate
în acest proiect QA. Blocarea inboxului nu șterge automat plicurile din cloud.

Regulile cer un cont din perechea aprobată, email verificat și două granturi
valide. Permit citirea portofelului și a stării propriului cont, a metadatelor
camerei E2EE cu perechea exactă și a inboxului propriu prin interogarea
limitată din SDK. Inboxul este refuzat după încheiere; metadatele camerei
rămân observabile pentru finalizarea locală. Nu permit scrieri directe,
citirea plicurilor celuilalt, a mesajelor în clar, a granturilor sau a
recepțiilor brute. Analytics continuă să citească prin callable.

Comanda pregătită, **neexecutată**, din rădăcina repo:

```powershell
firebase deploy --only firestore:rules --project vibelink-structural-qa-7c92 --config tools/qa/deepinfra-postanalysis/v1-main/structural-cloud.firebase.json --non-interactive
```

SHA-256 al regulilor: `10125f1ba3e52cdfe2fc61fc672de57721d0b70faa38338224bc3aa4635b0188`.

După publicare, intervenția de acces rămâne strict în același proiect:
activarea celor două identități sintetice existente P1/P2, marcarea emailurilor
sintetice drept verificate pentru test (fără trimitere de email), setarea
parolelor temporare printr-un canal local și crearea celor patru documente
`conversation_v2_pilots/{uid}`, `conversation_e2ee_pilots/{uid}` cu
`schemaVersion: 1`, `uid`, `enabled: true` și expirare comună de 90 de minute.
Înscrierea publică rămâne oprită. La final se închid granturile și se
dezactivează conturile; nu se ating conturile și istoricul din producție.
Nu s-au efectuat aceste schimbări de acces.

Serverul de la `127.0.0.1:5542` validează proiectul, aplicația web și perechea
exacte, servește configurarea publică numai în fereastră și redirecționează
autentificarea către pagina locală QA, fără înscriere. După login se folosește
aplicația principală Home → Analytics. Ghicitoarea, prezența, inițializarea
profilului și bootstrapul de securitate auxiliar nu pornesc în această
variantă locală; controlul Auth/App Check al backendului rămâne neschimbat.

Au trecut 6 teste de reguli în emulator și 33 de teste locale de regresie,
inclusiv servirea rutei de login, expirarea configurației, izolarea conturilor
și accesul exclusiv la inboxul propriu. Autentificarea, atestarea App Check
și traseul celor trei camere nu au fost încă executate online.

### Pregătire finalizată — rămâne proba în browser

Regulile au fost publicate strict în `vibelink-structural-qa-7c92` și recitite
din release-ul cloud: conținutul are SHA-256 identic. Configurația de
autentificare are înscrierea publică oprită și exact cele două conturi
sintetice (inactive), fără granturi, camere sau recepții. Configurația App Check
Enterprise a fost recitită; atestarea browserului nu a fost testată.
Nu s-au republicat funcții, reguli de producție sau indexuri.

O singură comandă de pornire (din rădăcina proiectului), doar când ambele
profiluri sunt disponibile:

```powershell
& ".\tools\qa\deepinfra-postanalysis\v1-main\Start-StructuralTrial.ps1"
```

Parolele QA distincte sunt introduse în terminal prin solicitări mascate;
nu se scriu în fișiere, argumente sau loguri. Scriptul verifică întâi
proiectul, regulile și istoricul gol, apoi activează perechea, cele patru
granturi și serverul local de la `http://127.0.0.1:5542/`. Există o singură
pornire pentru această probă. Serverul nu trimite mesaje și nu deschide
camere automat. La `Ctrl+C` sau expirare, scriptul închide sesiunea și
verifică revocarea granturilor și dezactivarea conturilor. În caz de oprire
forțată a procesului, granturile expiră singure; verifică și finalizează
închiderea cu `Start-StructuralTrial.ps1 -Phase Stop`. Nu relansa `Start`.
Acțiunile de control urmează documentația oficială [Firebase Management —
config SDK](https://firebase.google.com/docs/reference/firebase-management/rest/v1beta1/projects.webApps/getConfig)
și [Firebase App Check — reCAPTCHA Enterprise](https://firebase.google.com/docs/reference/appcheck/rest/v1/projects.apps.recaptchaEnterpriseConfig).

Deschide adresa în cele două profiluri de pe același laptop. Pagina QA
verifică pentru fiecare cont accesul prin callable-ul cu App Check și
istoricul înainte de a deschide aplicația. Confirmă `0/3` în Analytics la
amândoi, apoi folosește replicile A → B → C din `structural-online-trial.mjs`
în ordinea definită. În fiecare cameră:

1. În ambele profiluri deschide **QA factuală — Reciprocitate / Ritm**,
   bifează confirmarea de mesaje fictive și pornește captura înainte de primul
   mesaj. Trimite numai replicile fictive din cameră; verifică recepția în
   celălalt profil înainte să treci la replica următoare.
2. Încheie din aplicație. Verifică finalizarea pe ambele profiluri și
   exportă dovada fără text, sub numele `P1-A.json` / `P2-A.json` etc.,
   înainte de următoarea cameră sau reload (captura este în RAM).
3. La final, verifică `3/3` camere și `3/3` rezumate, precum și
   `0 / 0 / 0` înregistrări locale de mesaj. Selectează Reciprocitate și
   Ritm pentru fiecare cont, confirmă concordanța nod–card și repetă după
   reload în aceleași profiluri. Centrele semantice nu primesc valori.

```powershell
node tools/qa/deepinfra-postanalysis/v1-main/verify-structural-captures.mjs P1-A.json P1-B.json P1-C.json P2-A.json P2-B.json P2-C.json
```

Comparatorul offline cere ca ambele profiluri să fi observat aceleași roluri
și decalaje și calculează așteptarea independentă pentru comparația cu UI.
Nu înlocuiește verificarea efectivă a interfeței sau a reloadului.

### Rezultatul online și închiderea probei · 20 noiembrie 2026

Recitirea administrativă, fără text, a găsit exact trei camere E2EE încheiate
în proiectul izolat: A cu 6 mesaje, B cu 5 și C cu 8. Nicio cameră
suplimentară. În aplicație, cele două conturi au ajuns la `3/3` conversații
și `3/3` rezumate locale. Numărătoarea locală a înregistrărilor de mesaj a
fost `0 / 0 / 0` pentru fiecare cont.

| Cont și dovadă | Reciprocitate în Analytics | Ritm în Analytics |
| --- | --- | --- |
| P1 — observat direct în Codex, cu aceleași valori după reload | 56,3% · 9/16 ture · 11 mesaje | 6 s · 7 intervale comparabile |
| P2 — capturi Chrome și confirmarea operatorului după verificarea cerută | 43,8% · 7/16 ture · 8 mesaje | 5,9 s · 6 intervale comparabile |

Pentru C, cele două exporturi originale coincid pe ordinea celor opt mesaje
și pe decalajele observate. Calculul independent confirmă 4/7 ture pentru P1
și 3/7 pentru P2; medianele numai pentru C sunt 5,448 s și 6,092 s (câte
trei intervale). Exporturile A și B lipsesc, deci medianele pe **toate trei**
nu au fost recalculate independent. Numărătorile de ture, mesaje și
intervale afișate coincid cu scenariul; durata nominală a pauzelor nu este
folosită drept referință pentru medianele din browser.

La final, `Start-StructuralTrial.ps1 -Phase Stop` a confirmat prin recitire
revocarea celor patru granturi și dezactivarea ambelor conturi QA. Nu s-au
șters camerele sau rezumatele. Numărătoarea `0 / 0 / 0` dovedește absența
înregistrărilor locale de mesaj, nu ștergerea fizică a plicurilor E2EE din
cloud. Fără alt deploy, apel la model sau activare de scoruri.

**Decizia rămasă pentru V1:** conectarea în Analytics a rezultatelor
structurale pentru utilizatori, separat de pilot. Reciprocitatea poate
reutiliza numărătorile din rezumatele existente. Ritmul pe trei conversații
are nevoie de o decizie explicită despre păstrarea intervalelor minimizate
în rezumatul criptat. Până atunci, dacă intervalele lipsesc, Ritmul rămâne
indisponibil; nu se deduce din medianele pe cameră. Cele șase centre
semantice rămân fără scoruri.
