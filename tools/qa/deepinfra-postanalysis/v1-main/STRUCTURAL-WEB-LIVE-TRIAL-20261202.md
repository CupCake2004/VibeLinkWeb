# VibeLink — o singură probă live E2EE, pregătită, nepornită

## Ce se aprobă

- Proiect `vibelink3-888ba`, Hosting `6a80d2a8275f4186`, callable `conversationStructuralWebV1` revizia `conversationstructuralwebv1-00001-vof`. Reverificate în citire; pilotul era absent și Analytics V1 oprit. Nicio nouă publicare și nicio modificare de acces în pregătire.
- Două conturi sintetice existente, P1/P2, aprobate explicit de proprietar și legate la UID înainte de scriere. Verificarea citește numai eligibilitatea acelor conturi: email verificat, autentificare neanonimă și cont activ, granturi V2/E2EE valabile pentru întreaga probă, fără cameră sau coadă activă și cu timp suficient. Dacă lipsește ceva, oprește; nu creează conturi și nu acordă sau prelungește granturile. Caracterul sintetic este confirmat de proprietar, nu dedus din profil.
- Se creează doar controlul `conversation_structural_web/v1`, condiționat de absența lui, cu `schemaVersion:1`, `enabled:true`, scope unic, exact P1/P2 și expirare la 25 min după activare. Serverul leagă o singură cameră, de 15 minute max., de scope. Aplicația obișnuită nu primește acces la acest scope. Regulile, IAM, Analytics V1 și funcțiile rămân neschimbate; 0 apeluri la modele, 0 USD rezervă de inferență.
- La final `INCHIDE` sau Ctrl+C declanșează revocarea: se schimbă doar `enabled:false`, cu verificarea scope-ului și a versiunii controlului. Documentul dezactivat rămâne ca dovadă, fără reactivare automată. Chiar la întreruperea brutală a terminalului, expirarea rămâne aplicată de server; nu se raportează revocare confirmată fără recitire. Încheiați camera normal înainte de revocare dacă UI permite. Dacă proba eșuează, nu creați altă cameră; consemnați ultima stare, închideți accesul și nu pretindeți că o cameră nefinalizată a fost curățată.

## Comandă și aprobare

SHA-256 manifest: `ad39e0746d9f8b80de8bd5bbe13bba25edae02c4ebeb7b7d3f675c17126710f1`.
În PowerShell, din proiect, completați numai cele două UID-uri **sintetice aprobate**, fără parole sau tokenuri în comandă:

```powershell
$QaRunner = '.\tools\qa\deepinfra-postanalysis\v1-main\structural-web-live-trial.mjs'
$QaHash = 'ad39e0746d9f8b80de8bd5bbe13bba25edae02c4ebeb7b7d3f675c17126710f1'
node $QaRunner --run $QaHash '<UID-P1-QA>' '<UID-P2-QA>'
```

Comanda face mai întâi verificările în citire. Fără `APROB` în terminal nu scrie nimic. Modul `--preflight` cu aceleași argumente verifică eligibilitatea fără să ceară aprobare și fără să scrie. Dacă o sesiune a fost întreruptă după `lease-intent`, **nu** relansați `--run`; folosiți valorile exacte din linie:

```powershell
node $QaRunner --revoke $QaHash '<scopeId din lease-intent>' <expiresAtMs din lease-intent>
```

## Pași în browser

1. Folosiți două profiluri de browser pe același calculator, cu sesiuni separate P1 și P2 pe site-ul live. Păstrați ferestrele vizibile, fără a suspenda fila destinatară. Abia după `access-open`, deschideți în ambele [linkul pilotului](https://vibelink3-888ba.web.app/app/app.html?structuralChat=1). Apariția panoului „Conversație criptată” confirmă apelul protejat de acces. Dacă nu apare la unul, opriți fără să folosiți butonul obișnuit de matchmaking. Fără a muta date din `localhost`, apăsați în ambele „Pornește sau reia”; comparați complet codul E2EE pe cele două ecrane și confirmați numai dacă coincide. Nu copiați codul în raport.
2. În ambele, înainte de primul mesaj: DevTools → Sources → Snippets → creați un snippet cu `structural-web-live-browser.js` și rulați-l. În Console, `vibeStructuralQa.attach()` trebuie să afișeze `timing-attached`. Trimiteți în ordine, câte una numai după ce precedenta este vizibilă la destinatar:
   - P1: `Pentru panoul fictiv, alegem verde sau albastru?`
   - P2: `Aleg verde pentru panou.`
   - P1: `Am notat: verde pentru panou.`
3. În fiecare filă salvați separat doar obiectul de la `vibeStructuralQa.stop()` înainte de încheiere și reload. Asocierea este după ordine: P1 trimite 1/3 și primește 2; P2 primește 1/3 și trimite 2. Pentru fiecare mesaj, raportați timpul până la bula locală (`pendingDomMs`, plus `echoMs` din client), până la confirmarea SDK/server (`transport.sdkAndServerMs` după verificarea partenerului; `confirmationObservedMs` include și publicarea locală), și diferența `visibleDomAt - submitAt` între profile. Ultimul timp este până la apariția în DOM, nu pe rețea pură și nu certifică momentul desenării pe ecran. Dacă fila a fost suspendată, ceasul s-a schimbat sau confirmarea lipsește, marcați măsura ca indisponibilă, nu 0. Nu repetați mesajele pentru a obține un timp.
4. P1 încheie conversația. Ambele așteaptă mesajul de finalizare, apoi în terminal scrieți `VERIFICA`. Așteptat: `ended`, `e2ee:true`, trei mesaje confirmate/criptate și două recepții proprii. `roomId` este ID-ul sintetic al camerei. În fiecare filă verificați `await vibeStructuralQa.summary('<roomId>', '<UID-ul aprobat al filei>')`. După reload, rulați din lista Snippets același snippet (fără `attach`) și repetați `summary`. Așteptat: `factual-only`, 3 mesaje, 3 ture, P1 cu 2, P2 cu 1, zero mesaje brute rămase în depozitul local al camerei. Cititorul e legat de contul conectat, nu creează chei și nu scrie în IndexedDB. Dacă lipsește rezumatul, raportați starea exactă; nu îl reconstruiți și nu porniți analiza din nou. Nu se deschide Analytics V1 la o conversație și nu se schimbă `3/3`.
5. Scrieți `INCHIDE`. Așteptați `revocation` cu `confirmed:true`; altfel verificați după expirare cu comanda de revocare pentru scope, fără recreare. Păstrați timpii, stările și numărătorile separat pentru P1/P2, nu capturi ale transcriptului, tokenurilor sau cheilor.

## Verificări făcute acum

Sintaxa și hashurile au trecut, un hash diferit este refuzat înainte de accesul cloud, iar o probă locală izolată a confirmat separarea bulei, confirmării și recepției în diagnosticul de browser, inclusiv numărătoarea fără dublare. Nu s-au reluat suitele anterioare. Eligibilitatea perechii și traseul real al mesajelor și rezumatelor rămân pentru proba aprobată.
