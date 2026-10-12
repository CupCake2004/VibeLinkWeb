# Praguri de acceptare pentru conversație V2 și analiza RO/EN

Data: 7 octombrie 2026. Aceste praguri sunt **criterii de produs propuse**, nu
teoreme sau rezultate deja obținute. Se aplică și limbilor viitoare: adăugarea
unei limbi în interfață nu activează automat evaluatorul pentru acea limbă.

## 1. Fluxul conversației — două conturi reale

Cu două conturi de test deținute/controlate de echipă, în sesiuni separate:

- A caută; B caută; ambii văd aceeași cameră și același timp de încheiere.
  O a treia identitate nu poate citi camera. Anularea și reconectarea nu creează
  două camere ori două rezervări.
- Fiecare mesaj nou apare o singură dată pe ambele ecrane; retry cu același ID
  nu dublează mesajul, iar același ID cu alt text este refuzat. Editarea și
  ștergerea invalidează observațiile dependente.
- Întrebările și jocurile dezvăluie răspunsuri numai după condiția serverului;
  nici DevTools, nici o citire directă Firestore a partenerului nu văd un
  răspuns ascuns. Rezultatul rundei este identic pe ambele ecrane.
- App Check funcționează în mediul de test și în producție; absența unui token
  valid este respinsă. Nu îl dezactivăm ca să „treacă” testul.
- Testăm închidere simultană, timeout, offline/retry, schimbare de cont,
  blocare/raportare, export și ștergere cont. Verificăm erorile fără date private
  în consola browserului și în răspunsurile callable.
- Time Bank V2 pornește cu 30 de minute în walletul server. Durata aleasă la
  fiecare conversație (15/30/45 minute) este gratuită. Inițiatorul poate cere
  minute suplimentare până la soldul disponibil; doar acceptarea partenerului
  le debitează provizoriu. La încheiere, minutele suplimentare nefolosite se
  restituie inițiatorului, o singură dată. Aceste reguli trec testele locale și
  emulatorul, dar trebuie verificate și cu două conturi reale. Câmpul legacy
  `home/{uid}.timeBank`, scris de client, nu poate autoriza consumul V2;
  bonusurile legacy nu sunt importate automat.

## 2. Evaluatorul contextual — criterii înainte de scoruri

Folosim numai conversații pentru care ambii participanți au consimțit la
evaluare. Setul de evaluare este separat de datele de dezvoltare, nu se pune
în repo și conține fragmente RO, EN, mixte, glume, negații, răspunsuri scurte,
dezacorduri și discuții de sprijin. Pentru fiecare oportunitate, doi
adnotatori independenți marchează dimensiunea, autorul, dovezile, semnalul
`susține` / `contrazice` / `nu se poate aprecia`; dezacordurile se adjudecă.

Un raport pe fiecare limbă și dimensiune trebuie să includă: numărul de
oportunități, acordul adnotatorilor, precizia/recall/F1 pentru semnalele
evaluabile, rata de abținere pe cazuri ambigue, proporția de dovezi corecte și
erorile pe subgrupuri. Propunem inițial cel puțin 30 de oportunități evaluabile
per dimensiune în **fiecare** limbă RO și EN, plus un lot mixt raportat separat.
Acest minim permite un pilot; nu constituie singur o validare statistică finală.

Poarta inițială de acceptare, revizuibilă înaintea evaluării oarbe:

| Verificare | Prag propus |
| --- | --- |
| Atribuire actor/mesaj/oportunitate | 100% referințe existente în camera și versiunea analizată; niciun mesaj al altei camere |
| Scor pe evidențe nepermise sau inexistente | zero cazuri acceptate de validator; evaluatorul se abține ori eroare |
| Clasificare `susține`/`contrazice` | macro-F1 cel puțin 0,75 separat pe RO și EN; nicio dimensiune sub 0,65 |
| Abținere pe exemple marcate ambigue/insuficiente | cel puțin 90%, separat pe RO și EN |
| Dovadă atribuită corect în exemplele evaluate | cel puțin 90%, verificat de adnotatori |
| Repetabilitate | aceleași intrări, revizii și versiune de model dau același rezultat; duplicatul nu schimbă agregatul |
| Confidențialitate | textul nu pleacă spre un model/server extern; cache-ul semantic nu este public ori sursă pentru realizări |

Pragurile sunt **decizii de lansare**, nu afirmații că modelul le atinge.
Rezultatul mixt/necunoscut rămâne `null` până la evaluarea sa proprie. Dacă
un criteriu pică, nu substituim un scor din cuvinte-cheie sau din numărul de
mesaje. Centrele nevalidate rămân fără valoare; Home și Analytics folosesc
aceeași versiune a rezultatului.

Verificatorul offline este `tools/qa/evaluate-contextual-output.mjs`. Primește
un fișier JSONL privat cu ID de caz, limbă, centru, ID-uri de dovezi eligibile,
etichetă adjudecată și predicție. Raportează numai metrici, nu textul
conversației; ieșirea cu cod diferit de zero înseamnă că poarta RO/EN nu a
trecut. Testele sintetice verifică doar funcționarea verificatorului, **nu**
calitatea unui model. Nu există încă un set adnotat sau predicții reale.

## 3. Condiții pentru activarea etapizată

1. Testele locale și emulatorul trec; apoi acceptanța cu două conturi reale,
   App Check și politica Time Bank trec. Abia atunci poate fi activat V2 pentru
   un pilot controlat, fără scoruri semantice.
2. Evaluatorul RO și EN trece raportul de mai sus pe date oarbe, cu analiza
   erorilor. Abia atunci se activează acele dimensiuni pentru limbile validate.
3. După verificarea integrată a cardului Home și a Analytics pe aceleași date,
   se face deploy țintit, verificare live și posibilitate de revenire. Nu se
   activează toate cele trei flaguri simultan doar pentru că testele unitare sunt
   verzi.

La data acestui document: emulatorul Admin și regulile au trecut; testul cu
două conturi reale, App Check, migrarea bonusurilor legacy și evaluatorul RO/EN
**nu** au trecut încă. Nicio activare/deploy nu este justificată de acest document.

Actualizare 11 octombrie: verificarea pozitivă App Check dintr-un browser
autentificat a reușit, iar un evaluator local RO/EN bazat pe reguli produce
observații candidate. Vezi `docs/contextual-evaluator-local-status-2026-10-11.md`.
Aceasta nu înlocuiește testul negativ App Check sau evaluarea oarbă RO/EN și
nu deblochează scorurile.

### Verificare manuală suplimentară, 7 octombrie

Două conturi reale autentificate separat au ales câte 15 minute în aplicația
locală. S-au potrivit, iar trei mesaje au fost afișate în ambele sensuri;
consola tabului controlat nu a raportat erori. **Acesta a fost fluxul legacy
`chat_rooms`, nu conversația V2**: `CHAT_V2_UI_ENABLED` este încă `false`.
Prin urmare verificarea confirmă doar funcționarea actualului chat și nu
îndeplinește poarta de acceptare V2 de mai sus. Nu s-a modificat niciun flag.
