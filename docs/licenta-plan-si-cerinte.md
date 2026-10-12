# Proiect de diplomă — structură și catalog de cerințe

Universitatea „Dunărea de Jos” din Galați · Facultatea de Automatică, Calculatoare, Inginerie Electrică și Electronică · Programul Calculatoare.

Revizie: 3 octombrie 2026. Inventarul implementării păstrează referința din 1 octombrie 2026. Orizont orientativ: octombrie 2026–iunie/iulie 2027. Aplicația studiată: VibeLink.

## 1. Propunerea de titlu și tema

**Titlu recomandat, fără full-stack:** „Aplicație web pentru interacțiune socială și analiza conversațiilor”.

**Variantă cu full-stack:** „Proiectarea și dezvoltarea unei aplicații web full-stack pentru interacțiune socială și analiza conversațiilor”.

**Variantă integral în română:** „Proiectarea și implementarea unei aplicații web cu arhitectură client–server pentru interacțiune socială și analiza conversațiilor”.

**Variantă mai specifică:** „Aplicație web pentru conversații ghidate, descoperire reciprocă și vizualizarea progresului comunicațional”.

Recomandarea este prima variantă: numește produsul și problema tratată, iar arhitectura se explică în lucrare. Full-stack poate apărea dacă se dorește accentul pe contribuția tehnică. În acest context acoperă interfața, logica backend, datele, securitatea și integrarea cloud; nu afirmă că toate extensiile comerciale sunt finalizate. „Dezvoltare completă” este ambiguă și poate sugera un produs terminat integral. VibeLink poate rămâne numele aplicației în text și în demonstrație.

Tema: proiectarea, implementarea și evaluarea unei aplicații web care permite conversații între utilizatori, activități ghidate și descoperire cu permisiuni explicite, apoi prezintă observații asupra conversațiilor și progresul asociat. Firebase asigură autentificarea, persistența, operațiile backend și publicarea. Contribuția centrală urmărită este legarea evenimentelor validate de server de o analiză hibridă explicabilă și de un progres coerent între ecrane.

Analiza descrie comportamente observate în contexte și ferestre documentate. Preferințele declarate, numărul de emoji sau o alegere comună într-un joc nu devin automat scor de empatie, personalitate ori compatibilitate psihologică. Nu se susține validarea psihometrică a aplicației.

## 2. Cum folosim lista în dezvoltarea bilunară

Structura conține **20 de rapoarte × 15 puncte = 300 de cerințe și livrabile verificabile**. Punctele includ funcții existente, verificări, integrare și documentare; nu reprezintă 300 de funcții noi de construit și nu au efort egal.

Rapoartele 01–13 prezintă în principal baza deja realizată. Rapoartele 14–18 urmăresc fundațiile locale și completarea fluxului central. Rapoartele 19–20 consolidează verificarea, documentația tehnică și versiunea finală. Blocantele de securitate și App Check se rezolvă imediat ce sunt abordate funcțiile dependente; numărul raportului nu amână remedierea lor.

Ordinea urmărește dependențele dintre modulele aplicației. O funcție realizată anterior poate fi prezentată, documentată și verificată în raportul curent. În raport se scrie separat „implementare anterioară prezentată acum” și „modificări realizate în această perioadă”. Data implementării se completează numai din istoricul sau probele reale.

Exemplu: „Am prezentat și verificat fluxul existent de înregistrare; în perioada curentă am completat diagrama și testarea pe două conturi.” Această formulare se folosește numai după efectuarea verificărilor menționate.

Fiecare cerință are ID stabil, descriere și criteriu de acceptare. Dovezile și rezultatul efectiv se adaugă în [șablonul raportului bilunar](licenta-raport-bilunar-template.md). Capturile de UI, testele unitare, Emulatorul și probele online sunt tipuri diferite de dovezi.

### Nivelul de dificultate al cerințelor

| Cod | Complexitate | Ce presupune |
| --- | --- | --- |
| U | Ușor | Schimbare localizată de interfață, configurare simplă sau documentare, cu puține dependențe. |
| M | Mediu | Integrare între componente, persistență, validări și mai multe scenarii de verificare. |
| G | Greu | Securitate, concurență, migrare de date, analiză contextuală sau integrare complexă frontend–backend. |

Distribuție: 48 cerințe U, 139 cerințe M și 113 cerințe G.

Nivelul este o estimare a dificultății de implementare și verificare a cerinței complete, inclusiv pentru funcțiile deja existente. Nu indică severitatea unei erori și nici finalizarea cerinței. Starea reală se completează separat în raport: implementat, verificat local, verificat online, parțial, blocat sau planificat.

Inventarul implementării păstrează referința din 1 octombrie 2026: componente existente în cod, fundații și verificări locale, decizii de arhitectură și activități rămase. Stripe Sandbox are verificări anterioare consemnate și necesită revalidare înainte de demonstrație; acestea nu reprezintă plăți Live.

Inventarul se bazează pe codul și documentele locale. Nu s-a efectuat în această activitate un audit Firebase live, nu s-au rerulat testele aplicației și nu s-a făcut deploy. Modificările anterioare din workspace sunt păstrate.

## 3. Calendar orientativ al etapelor de dezvoltare

O etapă **la două săptămâni** înseamnă o fereastră de aproximativ 14 zile. Din 1 octombrie până la sfârșitul lui iunie sunt aproximativ 39 de săptămâni; până la sfârșitul lui iulie, aproximativ 43. Încap aproximativ 19–21 de intervale complete. Propunerea practică este de 20 de rapoarte; vacanțele, sesiunea și timpul disponibil pot modifica ferestrele de lucru.

Data de mai jos reprezintă revizuirea propusă, nu data la care pretindem că am implementat funcțiile. Definirea inițială a domeniului aplicației precedă aceste etape.

| Raport | Revizuire orientativă | Modul dezvoltat / verificat | Nr. puncte |
| --- | --- | --- | --- |
| 01 | 15.10.2026 | Arhitectura aplicației și infrastructura Firebase | 15 |
| 02 | 29.10.2026 | Interfața principală, navigarea și componentele comune | 15 |
| 03 | 12.11.2026 | Înregistrarea, autentificarea și verificarea e-mailului | 15 |
| 04 | 26.11.2026 | Sesiuni, dispozitive memorate și recuperarea accesului | 15 |
| 05 | 10.12.2026 | Profilul, identitatea publică și căutarea utilizatorilor | 15 |
| 06 | 24.12.2026 | Setările generale, notificările și accesibilitatea | 15 |
| 07 | 07.01.2027 | Setările avansate de securitate | 15 |
| 08 | 21.01.2027 | Contact, informații personale și ciclul de viață al contului | 15 |
| 09 | 04.02.2027 | Home, conversația existentă și biblioteca de întrebări | 15 |
| 10 | 18.02.2027 | Jurnalul personal, conținutul salvat și istoricul activității | 15 |
| 11 | 04.03.2027 | Comunitatea, siguranța și asistența utilizatorilor | 15 |
| 12 | 18.03.2027 | Preferințele de publicitate și abonamentele Premium | 15 |
| 13 | 01.04.2027 | Discovery: configurarea privată a descoperirii personale | 15 |
| 14 | 15.04.2027 | Conversații v2: server autoritativ și migrarea Home | 15 |
| 15 | 29.04.2027 | Conversation Pulse: întrebări, jocuri și dezvăluire | 15 |
| 16 | 13.05.2027 | Motorul hibrid de analiză a conversațiilor | 15 |
| 17 | 27.05.2027 | Analytics și vizualizarea celor opt centre | 15 |
| 18 | 10.06.2027 | Realizări și progres comun în Profil, Home și Analytics | 15 |
| 19 | 24.06.2027 | Verificare integrată și pregătirea versiunii demonstrabile | 15 |
| 20 | 08.07.2027 | Documentație tehnică și consolidarea versiunii finale | 15 |

Etapele din 24 decembrie și 7 ianuarie se pot muta în funcție de timpul disponibil. Calendarul este o propunere internă de dezvoltare.

**Țintă internă:** fluxul central stabil și documentația tehnică completă până la 10 iunie 2027, cu verificare desfășurată pe tot parcursul implementării. Rapoartele 19 și 20 au rol de rezervă și consolidare. Dacă versiunea finală este necesară în iunie, activitățile lor se încheie mai devreme, iar etapa din iulie se elimină. Păstrăm, pe cât posibil, cel puțin două săptămâni de rezervă înainte de finalizare.

## 4. Catalogul detaliat — 300 de puncte

Criteriile din ultima coloană sunt condiții de acceptare sau probe de produs, nu rezultate deja obținute. Referințele fiecărei etape permit găsirea implementării și documentației. Pentru componentele existente, în raport se completează comportamentul verificat și eventualele limite.

### Raport 01. Arhitectura aplicației și infrastructura Firebase

Inventarul tehnic existent și delimitarea funcțiilor aplicației.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-01.01 | Separarea proiectului în frontend, backend și documentație | U | Se explică responsabilitatea fiecărui director și traseul unei cereri. |
| LIC-01.02 | Configurarea Firebase Hosting pentru aplicația web | M | Se identifică directorul public, redirecționarea inițială și antetele de cache. |
| LIC-01.03 | Inițializarea serviciului Firebase Authentication | M | Se identifică inițializarea Auth și observatorii sesiunii. |
| LIC-01.04 | Utilizarea Cloud Firestore pentru date persistente | M | Se inventariază colecțiile și operațiile folosite de module. |
| LIC-01.05 | Utilizarea Realtime Database pentru prezență | M | Se urmărește sursa prezenței din Home; statutul declarat al profilului se descrie separat. |
| LIC-01.06 | Utilizarea Firebase Storage pentru fișiere și exporturi | M | Se inventariază referințele și fluxurile existente; regulile remote cer verificare separată. |
| LIC-01.07 | Organizarea operațiilor backend în Cloud Functions | M | Se explică diferența dintre callable, HTTP, trigger și operație programată. |
| LIC-01.08 | Definirea regulilor locale de acces Firestore | G | Se identifică regulile și zonele permisive; existența fișierului nu certifică securitatea live. |
| LIC-01.09 | Configurarea indexurilor Firestore | M | Se leagă fiecare index relevant de interogarea pe care o deservește. |
| LIC-01.10 | Configurarea App Check la nivel de aplicație și backend | G | Se prezintă integrarea existentă și blocajul reCAPTCHA local documentat. |
| LIC-01.11 | Separarea configurației publice de secretele backend | M | Se explică mecanismul de configurare fără a include valori secrete în raport. |
| LIC-01.12 | Organizarea testelor automate ale funcțiilor | M | Se inventariază suitele din functions/test și modul de rulare. |
| LIC-01.13 | Definirea fluxului Home–Discovery–Analytics–Realizări–Profil | M | Se folosește auditul existent ca justificare a dependențelor. |
| LIC-01.14 | Realizarea diagramei arhitecturii și a diagramei de date | M | Diagramele corespund codului curent și disting componentele planificate. |
| LIC-01.15 | Stabilirea domeniului funcțional și a criteriilor de acceptare | M | Se fixează funcțiile obligatorii, dependențele și limita extensiilor opționale. |

Referințe: [firebase.json](../firebase.json), [firestore.rules](../firestore.rules), [firestore.indexes.json](../firestore.indexes.json), [frontend/login/firebase-config.js](../frontend/login/firebase-config.js), [frontend/firebase/firebase_data_manager.js](../frontend/firebase/firebase_data_manager.js), [functions/index.js](../functions/index.js), [docs/home-discovery-analysis-audit.md](home-discovery-analysis-audit.md).


### Raport 02. Interfața principală, navigarea și componentele comune

Structura aplicației și reutilizarea comportamentelor comune.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-02.01 | Construirea ecranului principal al aplicației | M | Se identifică structura paginii și zonele de conținut. |
| LIC-02.02 | Navigarea între ecranele principale din sidebar | U | Fiecare intrare se leagă de ruta și controllerul corespunzător. |
| LIC-02.03 | Încărcarea modulară a conținutului ecranelor | M | Se urmăresc inițializarea și demontarea modulelor. |
| LIC-02.04 | Accesul la Setări și Setări avansate | U | Se verifică navigarea înainte și revenirea în context. |
| LIC-02.05 | Navigarea din Home către Discovery și Analytics | U | Legăturile existente deschid ruta corectă. |
| LIC-02.06 | Separarea bibliotecii de întrebări de Discovery | U | Biblioteca rămâne în Home; Descoperă-mă este ecranul privat. |
| LIC-02.07 | Administrarea temei luminoase și întunecate | M | Preferința se aplică componentelor relevante. |
| LIC-02.08 | Administrarea limbilor română și engleză | M | Se inventariază textele traduse și cele încă incomplete. |
| LIC-02.09 | Persistarea preferințelor de interfață | M | Se descrie relația dintre cache local și datele contului. |
| LIC-02.10 | Componente comune pentru dialoguri, toasturi și încărcare | M | Se prezintă utilizările existente și comportamentul la eroare. |
| LIC-02.11 | Gestionarea navigării și a referințelor către ecrane | M | Se identifică destinațiile folosite de căutare și de notificări. |
| LIC-02.12 | Mecanisme existente pentru dimensionare și scroll | M | Se descrie layoutul desktop și limita sidebarului pe mobil. |
| LIC-02.13 | Adaptarea completă a shell-ului pentru ecrane mobile | M | La 390px navigarea și conținutul rămân utilizabile fără blocaje sau overflow. |
| LIC-02.14 | Verificarea comună a tastaturii, focusului și contrastului | M | Se consemnează scenarii și rezultate pe ecranele principale. |
| LIC-02.15 | Documentarea interfeței prin capturi și o diagramă de navigare | U | Capturile sunt datate și indică mediul și starea reală a aplicației. |

Referințe: [frontend/app](../frontend/app), [frontend/settings](../frontend/settings), [frontend/more](../frontend/more), [frontend/themes/theme_manager.script.js](../frontend/themes/theme_manager.script.js), [frontend/themes/language_manager.script.js](../frontend/themes/language_manager.script.js), [frontend/layout](../frontend/layout).


### Raport 03. Înregistrarea, autentificarea și verificarea e-mailului

Fluxul de creare a contului și accesul inițial.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-03.01 | Separarea vizuală a formularelor de login și înregistrare | U | Se prezintă cele două fluxuri și tranziția dintre ele. |
| LIC-03.02 | Validarea câmpurilor obligatorii din înregistrare | U | Datele lipsă produc un mesaj util și împiedică trimiterea. |
| LIC-03.03 | Validarea formatului adresei de e-mail | U | Se urmărește validarea înainte de cererea Auth. |
| LIC-03.04 | Validarea parolei conform politicii implementate | M | Se documentează regula efectivă, inclusiv lungimea minimă. |
| LIC-03.05 | Confirmarea parolei la înregistrare | U | Neconcordanța este explicată înainte de crearea contului. |
| LIC-03.06 | Crearea utilizatorului în Firebase Authentication | M | Se identifică operația și tratarea erorilor. |
| LIC-03.07 | Inițializarea documentului și preferințelor utilizatorului | M | Se descriu datele implicite create la înregistrare. |
| LIC-03.08 | Trimiterea mesajului de verificare a e-mailului | M | Se identifică operația și starea afișată utilizatorului. |
| LIC-03.09 | Ecranul de așteptare a verificării e-mailului | U | Se explică reverificarea stării și tranziția către aplicație. |
| LIC-03.10 | Retrimiterea verificării cu interval de așteptare | M | Se prezintă prevenirea trimiterilor repetate din interfață. |
| LIC-03.11 | Autentificarea cu e-mail și parolă | M | Se identifică sign-in și navigarea după succes. |
| LIC-03.12 | Afișarea erorilor de autentificare și înregistrare | M | Se inventariază cazurile existente fără a expune detalii sensibile. |
| LIC-03.13 | Procesarea legăturilor de acțiune primite prin e-mail | M | Se descrie rolul paginii auth_action. |
| LIC-03.14 | Accesul anonim și limitările sale | M | Se diferențiază utilizatorul anonim de contul înregistrat. |
| LIC-03.15 | Verificarea completă a autentificării în mediul ales pentru demonstrație | G | Cont nou, e-mail confirmat, eroare, reload și logout au dovezi datate. |

Referințe: [frontend/login](../frontend/login), [functions/index.js](../functions/index.js), [functions/test/registration_email.test.js](../functions/test/registration_email.test.js), [functions/test/email_address.test.js](../functions/test/email_address.test.js).


### Raport 04. Sesiuni, dispozitive memorate și recuperarea accesului

Continuitatea accesului și izolarea datelor între conturi.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-04.01 | Restaurarea stării după reîncărcarea aplicației | M | Se urmărește reluarea prin observatorul Auth. |
| LIC-04.02 | Protejarea accesului la paginile autentificate | M | Un vizitator fără sesiune primește traseul de login. |
| LIC-04.03 | Înregistrarea unui dispozitiv memorat prin WebAuthn | G | Se prezintă cererea, verificarea și credentialul asociat contului. |
| LIC-04.04 | Autentificarea printr-un dispozitiv memorat | G | Se explică challenge-ul și verificarea pe server. |
| LIC-04.05 | Revocarea credentialelor dispozitivelor memorate | G | Se identifică operațiile pentru unul sau toate credentialele. |
| LIC-04.06 | Gestionarea browserelor memorate și a expirării | M | Se documentează diferența față de un dispozitiv de încredere. |
| LIC-04.07 | Accesul la fluxul de recuperare din ecranul de login | U | Se urmărește inițierea cazului de recuperare. |
| LIC-04.08 | Selectarea metodelor disponibile pentru recuperare | M | Disponibilitatea provine din starea contului, nu din opțiuni inventate. |
| LIC-04.09 | Verificarea unei metode de recuperare | G | Se descrie provocarea și validarea efectivă. |
| LIC-04.10 | Finalizarea recuperării și schimbarea parolei | G | Se urmărește confirmarea backend și revenirea la acces. |
| LIC-04.11 | Generarea și gestionarea codurilor de recuperare | G | Se documentează regenerarea și dezactivarea. |
| LIC-04.12 | Invitarea și administrarea contactelor de recuperare | G | Se prezintă acceptarea și aprobările necesare. |
| LIC-04.13 | Fluxul de recuperare prin sesiune de încredere sau revizuire | G | Se explică stările și rolul operatorului unde există. |
| LIC-04.14 | Adăugarea altui cont și deconectarea cu resetarea stării | M | Listenerii și cache-urile trebuie legați de contul corect. |
| LIC-04.15 | Verificarea izolării între două conturi și două taburi | G | O operație întârziată nu actualizează ecranul sau datele altui cont. |

Referințe: [frontend/remembered_device.runtime.js](../frontend/remembered_device.runtime.js), [frontend/login/account_recovery.script.js](../frontend/login/account_recovery.script.js), [frontend/add_account](../frontend/add_account), [frontend/sign_out](../frontend/sign_out), [functions/remembered_device.functions.js](../functions/remembered_device.functions.js), [functions/remembered_browser.functions.js](../functions/remembered_browser.functions.js), [functions/account_recovery.functions.js](../functions/account_recovery.functions.js), [functions/recovery_contacts.functions.js](../functions/recovery_contacts.functions.js).


### Raport 05. Profilul, identitatea publică și căutarea utilizatorilor

Prezentarea utilizatorului fără a transforma declarațiile în analiză.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-05.01 | Afișarea profilului utilizatorului | U | Se prezintă informațiile și sursele existente. |
| LIC-05.02 | Editarea datelor generale ale profilului | M | Se documentează câmpurile editabile și persistarea. |
| LIC-05.03 | Atribuirea și gestionarea unui username | M | Se urmărește identificarea publică stabilă. |
| LIC-05.04 | Alegerea și afișarea avatarului | M | Se prezintă traseul actual și resursele implicate. |
| LIC-05.05 | Personalizarea vizuală a profilului | U | Se identifică elementele decorative și regulile de selecție. |
| LIC-05.06 | Afișarea stării declarate a profilului | U | Se explică explicit că Online/Away declarat nu confirmă prezența tehnică. |
| LIC-05.07 | Configurarea vizibilității profilului | M | Se documentează politica efectivă și câmpurile publice. |
| LIC-05.08 | Configurarea conținutului afișat în profil | M | Se inventariază opțiunile paginii profile_content. |
| LIC-05.09 | Generarea codului QR pentru profil | U | Destinația și comportamentul la acces sunt prezentate. |
| LIC-05.10 | Căutarea utilizatorilor după informații publice | M | Se identifică endpointul și indexul de căutare. |
| LIC-05.11 | Normalizarea și limitarea rezultatelor căutării | M | Se prezintă regulile implementate în backend. |
| LIC-05.12 | Deschiderea profilului din rezultatele căutării | U | Se urmărește navigarea către utilizatorul selectat. |
| LIC-05.13 | Afișarea progresului și realizărilor existente în profil | M | Se descrie sursa curentă; autoritatea server se finalizează în etapa 18. |
| LIC-05.14 | Auditarea accesului la profil și a filtrării conturilor restricționate | G | Conturile private, blocate sau inactive respectă politica adoptată. |
| LIC-05.15 | Rezolvarea regresiei cunoscute din testul căutării și verificarea mobilă | M | Se clarifică aserțiunea CSS preexistentă și se verifică layoutul real. |

Referințe: [frontend/profil](../frontend/profil), [frontend/app_profile](../frontend/app_profile), [frontend/avatar](../frontend/avatar), [frontend/visibility](../frontend/visibility), [frontend/profile_content](../frontend/profile_content), [frontend/qr](../frontend/qr), [frontend/profile_identity.runtime.js](../frontend/profile_identity.runtime.js), [frontend/profile_presence.runtime.js](../frontend/profile_presence.runtime.js), [functions/people_search.functions.js](../functions/people_search.functions.js), [functions/test/profile_studio.test.mjs](../functions/test/profile_studio.test.mjs), [functions/test/people_search.test.js](../functions/test/people_search.test.js).


### Raport 06. Setările generale, notificările și accesibilitatea

Preferințele existente, organizate după efectul lor asupra utilizatorului.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-06.01 | Organizarea setărilor generale pe categorii | U | Se prezintă Account, Preferences, Security, Support și Management. |
| LIC-06.02 | Configurarea emoțiilor preferate | U | Se explică efectul implementat; preferința nu este emoție detectată. |
| LIC-06.03 | Configurarea țării și regiunii | U | Se documentează câmpurile și persistarea. |
| LIC-06.04 | Selectarea limbii aplicației | U | Se prezintă aplicarea preferinței și revenirea după reload. |
| LIC-06.05 | Selectarea monedei pentru afișare | U | Se diferențiază afișarea preferată de moneda prețurilor backend. |
| LIC-06.06 | Configurarea preferințelor pentru notificări | M | Se inventariază categoriile și valorile salvate. |
| LIC-06.07 | Listarea notificărilor din aplicație | M | Se urmărește citirea notificărilor asociate utilizatorului. |
| LIC-06.08 | Marcarea notificărilor ca citite | M | Se descrie operația individuală sau grupată existentă. |
| LIC-06.09 | Integrarea infrastructurii pentru notificări push | G | Se identifică service workerul și endpointurile; livrarea curentă cere test separat. |
| LIC-06.10 | Afișarea și solicitarea permisiunilor browserului | M | Se disting permisiunile pentru cameră, microfon, locație și notificări. |
| LIC-06.11 | Configurarea opțiunilor de accesibilitate | M | Se prezintă efectele reale ale opțiunilor existente. |
| LIC-06.12 | Configurarea filtrului de conținut explicit | M | Se descrie politica implementată, fără a presupune moderare universală. |
| LIC-06.13 | Urmărirea timpului petrecut în aplicație | M | Se identifică trackerul și datele afișate. |
| LIC-06.14 | Configurarea limitei zilnice și a gestionării timpului | M | Se prezintă avertismentele și mecanismul efectiv. |
| LIC-06.15 | Verificarea coerenței preferințelor între dispozitive și conturi | M | Setările se aplică proprietarului corect și erorile nu sunt ascunse. |

Referințe: [frontend/settings](../frontend/settings), [frontend/preferred_emotions](../frontend/preferred_emotions), [frontend/country_region](../frontend/country_region), [frontend/time_management](../frontend/time_management), [frontend/daily_limit](../frontend/daily_limit), [frontend/language](../frontend/language), [frontend/currency](../frontend/currency), [frontend/explicit_content](../frontend/explicit_content), [frontend/accessibility](../frontend/accessibility), [frontend/notifications](../frontend/notifications), [frontend/app_notifications](../frontend/app_notifications), [frontend/app_permissions](../frontend/app_permissions), [frontend/firebase-messaging-sw.js](../frontend/firebase-messaging-sw.js).


### Raport 07. Setările avansate de securitate

Protejarea contului și observabilitatea accesului. Metodele și contactele de recuperare sunt detaliate în raportul 04; datele, exportul și ciclul contului în 08; publicitatea și abonamentele în 12. Sunt acoperite cele șase categorii principale din Setări avansate.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-07.01 | Organizarea meniului Password & Security | U | Toate subpaginile de securitate sunt accesibile; navigarea înapoi păstrează contul și starea corectă. |
| LIC-07.02 | Schimbarea parolei prin fluxul existent | G | Reautentificare, validarea noii parole și confirmare; erorile și sesiunea expirată sunt tratate explicit. |
| LIC-07.03 | Administrarea verificării în doi pași | G | Starea activă, înscrierea și dezactivarea metodelor sunt coerente între UI și backend, cu verificarea identității. |
| LIC-07.04 | Configurarea și verificarea factorului TOTP | G | Înscrierea și challenge-ul TOTP verifică factorul; codurile invalide și reîncercările au comportament documentat. |
| LIC-07.05 | Gestionarea challenge-ului SMS | G | Challenge SMS, expirare, retrimitere limitată și erori de serviciu; configurarea reală se verifică separat. |
| LIC-07.06 | Verificarea suplimentară prin cod de e-mail | G | Cod cu expirare și încercări limitate, legat de cont și operație; rolul său este separat de Firebase MFA. |
| LIC-07.07 | Afișarea activității de autentificare | M | Sesiuni, dispozitive și date de acces cu proveniență verificabilă; stări de încărcare, gol și eroare. |
| LIC-07.08 | Revocarea unei sesiuni de autentificare | G | Doar proprietarul revocă sesiunea selectată; reluarea accesului este verificată după revocare. |
| LIC-07.09 | Revocarea celorlalte sesiuni | G | Revocarea celorlalte sesiuni cere confirmare și protejează sesiunea curentă conform politicii. |
| LIC-07.10 | Administrarea dispozitivelor de încredere | G | Adăugare, listare, expirare și retragere a încrederii; verificare după refresh și într-un alt browser. |
| LIC-07.11 | Configurarea alertelor de securitate | M | Categorii și canale de alertă salvate per cont; valori implicite și comportament la salvare eșuată. |
| LIC-07.12 | Marcarea și raportarea alertelor de securitate | M | Citire, confirmare și raportare a alertelor, doar de proprietar; acțiunile repetate nu dublează efectele. |
| LIC-07.13 | Procesarea și reîncercarea livrării alertelor | G | Retry și deduplicare în backend; erorile sunt observabile, iar livrarea externă necesită o probă reală. |
| LIC-07.14 | Efectuarea verificării de securitate a contului | M | Checklist bazat pe starea reală a parolei, factorilor, recuperării și dispozitivelor, fără rezultate fictive. |
| LIC-07.15 | Verificarea scenariilor reale de securitate și recuperare | G | Teste cu două conturi: cod expirat, revocare, dispozitiv eliminat și recuperare; accesul terțului este respins. |

Referințe: [frontend/advanced_settings/password_security](../frontend/advanced_settings/password_security), [frontend/account_security](../frontend/account_security), [functions/two_step_verification.functions.js](../functions/two_step_verification.functions.js), [functions/login_activity.functions.js](../functions/login_activity.functions.js), [functions/trusted_devices.functions.js](../functions/trusted_devices.functions.js), [functions/security_alerts.functions.js](../functions/security_alerts.functions.js), [functions/security_checkup.functions.js](../functions/security_checkup.functions.js), [functions/security_alert_delivery.js](../functions/security_alert_delivery.js).


### Raport 08. Contact, informații personale și ciclul de viață al contului

Controlul asupra datelor și operațiile de export, dezactivare și ștergere.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-08.01 | Afișarea informațiilor de contact | U | Date de contact ale proprietarului, mascarea câmpurilor sensibile și stări de încărcare, gol și eroare. |
| LIC-08.02 | Schimbarea adresei de e-mail cu verificarea accesului | G | Reautentificare, confirmarea noii adrese și tratarea adreselor invalide sau deja utilizate. |
| LIC-08.03 | Reluarea sesiunii după schimbarea e-mailului | G | Pregătirea și reluarea sesiunii verifică identitatea, tokenurile și întreruperea fluxului. |
| LIC-08.04 | Prezentarea datelor contului în Access Information | M | Datele afișate au surse identificate; documentele private sunt accesibile doar proprietarului. |
| LIC-08.05 | Afișarea istoricului de căutare | M | Istoric ordonat temporal, limitare a rezultatelor și izolare pe cont; stări fără date și eroare. |
| LIC-08.06 | Ștergerea intrărilor din istoricul de căutare | M | Ștergere individuală sau completă conform UI, cu confirmare și rezultat persistent după refresh. |
| LIC-08.07 | Solicitarea exportului datelor contului | M | Cerere autentificată, feedback pentru procesare și evitarea solicitărilor duplicate. |
| LIC-08.08 | Generarea arhivei de export în backend | G | Arhiva include datele proprii din modulele inventariate; lipsa datelor și erorile sunt documentate. |
| LIC-08.09 | Descărcarea și expirarea exportului | G | Descărcare autorizată pentru proprietar; link expirat, acces terț respins și curățarea fișierelor vechi. |
| LIC-08.10 | Afișarea stării contului | M | Stările activ, dezactivat și ștergere solicitată corespund backendului și restricțiilor efective. |
| LIC-08.11 | Dezactivarea temporară a contului | G | Confirmare și verificarea identității; efectele asupra accesului și vizibilității sunt coerente. |
| LIC-08.12 | Reactivarea contului | G | Reactivarea respectă politica contului și reîncarcă starea; erorile nu lasă UI-ul în stare falsă. |
| LIC-08.13 | Solicitarea și anularea ștergerii contului | G | Solicitare, termen și anulare conform politicii; retry nu creează cereri duplicate. |
| LIC-08.14 | Procesarea ștergerii definitive și recursive | G | Ștergerea recursivă acoperă date, fișiere și referințe; reluarea după eroare are rezultat verificabil. |
| LIC-08.15 | Validarea exportului și ștergerii pentru toate modulele noi | G | Discovery, sesiunile v2 și răspunsurile private sunt incluse conform proprietății și politicii de retenție. |

Referințe: [frontend/advanced_settings/contact_information](../frontend/advanced_settings/contact_information), [frontend/advanced_settings/information_permissions](../frontend/advanced_settings/information_permissions), [frontend/advanced_settings/account_ownership](../frontend/advanced_settings/account_ownership), [functions/access_information.functions.js](../functions/access_information.functions.js), [functions/account_lifecycle.functions.js](../functions/account_lifecycle.functions.js), [functions/account_deletion.functions.js](../functions/account_deletion.functions.js), [functions/index.js](../functions/index.js).


### Raport 09. Home, conversația existentă și biblioteca de întrebări

Fluxul legacy și baza de la care pornește migrarea către un server autoritativ.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-09.01 | Afișarea dashboardului Home | M | Se prezintă cardurile și sursele de date existente. |
| LIC-09.02 | Afișarea Time Bank și alegerea duratei sesiunii | G | Se descrie calculul existent și se evidențiază necesitatea politicii server. |
| LIC-09.03 | Inițierea căutării unui partener în chatul legacy | M | Se urmăresc interogarea camerelor și scrierea participanților. |
| LIC-09.04 | Crearea și deschiderea camerei de conversație legacy | G | Se documentează modelul chat_rooms. |
| LIC-09.05 | Trimiterea și afișarea mesajelor text | G | Se identifică scrierile și listenerii existenți. |
| LIC-09.06 | Afișarea istoricului din camera curentă | G | Se prezintă ordonarea mesajelor și separarea camerelor. |
| LIC-09.07 | Afișarea timpului rămas în sesiune | M | Se explică limita ceasului calculat de client. |
| LIC-09.08 | Încheierea și părăsirea conversației legacy | M | Se descrie comportamentul actual. |
| LIC-09.09 | Biblioteca cu opt pachete și 64 de întrebări | M | Se prezintă catalogul și ID-urile stabile. |
| LIC-09.10 | Selectarea și trimiterea unei întrebări din bibliotecă | M | Se urmărește tranzacția care evită repetarea în cameră. |
| LIC-09.11 | Reacții rapide și selectorul local de emoji | M | Se prezintă opțiunile existente fără a afirma o bibliotecă completă. |
| LIC-09.12 | Eliminarea comenzilor demonstrative din meniul chatului | G | Documentul local consemnează simplificarea meniului. |
| LIC-09.13 | Corectarea indicatorilor care sugerau prezență sau criptare neverificate | M | Antetul local nu mai afirmă aceste proprietăți fără dovadă. |
| LIC-09.14 | Transformarea opțiunilor Blind/Open/Squad în moduri reale sau limitarea UI | G | Se păstrează doar modul validat pentru MVP; restul poate rămâne extensie. |
| LIC-09.15 | Bibliotecă completă de emoji și verificare vizuală a chatului | G | Căutare, categorii și tastatură sunt extensie; layoutul mobil se verifică înainte de release. |

Referințe: [frontend/home/home.html](../frontend/home/home.html), [frontend/home/home.script.js](../frontend/home/home.script.js), [frontend/home/chat.script.js](../frontend/home/chat.script.js), [frontend/home/conversation-catalog.mjs](../frontend/home/conversation-catalog.mjs), [frontend/home/conversation-library.mjs](../frontend/home/conversation-library.mjs), [frontend/conversation-flow.runtime.mjs](../frontend/conversation-flow.runtime.mjs), [docs/conversation-pulse-plan.md](conversation-pulse-plan.md).


### Raport 10. Jurnalul personal, conținutul salvat și istoricul activității

Reflecția personală și continuitatea experienței.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-10.01 | Afișarea ecranului Vibe Journal | U | Se prezintă pașii și navigarea jurnalului. |
| LIC-10.02 | Obținerea întrebării zilnice prin backend | U | Se identifică getDailyPrompt și contractul folosit. |
| LIC-10.03 | Cache local și persistat pentru întrebarea zilei | U | Se explică proprietatea cache-ului și data intrării. |
| LIC-10.04 | Fallback documentat pentru întrebarea zilnică | U | Interfața arată corect comportamentul când serviciul nu răspunde. |
| LIC-10.05 | Introducerea textului de reflecție personală | M | Se prezintă editorul și validările existente. |
| LIC-10.06 | Trimiterea reflecției către operația analyzeVibe | G | Se explică fluxul existent, separat de evaluatorul conversațional cu opt centre. |
| LIC-10.07 | Afișarea rezultatului vizual al jurnalului | M | Se descriu paleta, imaginea și textul returnat unde sunt disponibile. |
| LIC-10.08 | Salvarea unei intrări în arhiva personală | M | Se prezintă structura user_journal. |
| LIC-10.09 | Listarea intrărilor din arhivă în ordine temporală | M | Se identifică interogarea și tratarea unei arhive goale. |
| LIC-10.10 | Ștergerea unei intrări din jurnal | M | Se urmărește operația existentă. |
| LIC-10.11 | Gestionarea erorii și reluarea unei reflecții | M | Se prezintă întoarcerea în editor și păstrarea contextului. |
| LIC-10.12 | Afișarea și administrarea conținutului salvat | M | Se inventariază operațiile efective ale modulului. |
| LIC-10.13 | Afișarea istoricului activității contului | M | Se descriu sursele și tipurile de intrări existente. |
| LIC-10.14 | Verificarea caracterului privat al jurnalului și a exportului | G | Un alt cont nu poate citi reflecții sau rezultate private. |
| LIC-10.15 | Documentarea serviciului extern și verificarea reală a generării | G | Se consemnează providerul, datele transmise și rezultatele; lipsa accesului rămâne blocaj. |

Referințe: [frontend/vibe_journal](../frontend/vibe_journal), [frontend/saved_content](../frontend/saved_content), [frontend/activity_log](../frontend/activity_log), [functions/index.js](../functions/index.js), [functions/test/journal_generation.test.mjs](../functions/test/journal_generation.test.mjs).


### Raport 11. Comunitatea, siguranța și asistența utilizatorilor

Funcțiile auxiliare deja prezente și limitele moderării.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-11.01 | Afișarea feedului existent din aplicație | M | Se prezintă colecția live_feed și navigarea. |
| LIC-11.02 | Publicarea conținutului în feed | M | Se identifică validările și operațiile existente. |
| LIC-11.03 | Comentarii și răspunsuri la postări | M | Se urmăresc structura și operațiile de interacțiune. |
| LIC-11.04 | Acțiuni existente pentru reacții și administrarea postărilor | M | Se documentează exact comenzile prezente și proprietatea autorului. |
| LIC-11.05 | Pagina Community pentru afișarea completă a feedului | U | Se distinge pagina de conținut de dropdownul din shell. |
| LIC-11.06 | Administrarea listei de utilizatori blocați | M | Se prezintă modulul; integrarea chatului v2 se verifică separat. |
| LIC-11.07 | Afișarea centrului de siguranță | U | Se prezintă instrucțiunile și legăturile disponibile. |
| LIC-11.08 | Formularul pentru raportarea unei probleme | M | Se urmărește traseul existent de suport. |
| LIC-11.09 | Pagina FAQ și trimiterea unei întrebări | M | Se identifică operația backend și răspunsurile existente. |
| LIC-11.10 | Notificarea publicării răspunsului la FAQ | M | Se prezintă triggerul existent. |
| LIC-11.11 | Paginile Despre aplicație și Distribuie aplicația | U | Se documentează informațiile și metodele de distribuire. |
| LIC-11.12 | Pagina actualizărilor aplicației | U | Se prezintă registrul existent, fără a presupune update automat. |
| LIC-11.13 | Centrul juridic și paginile Termeni, Confidențialitate, Cookie-uri | M | Se identifică documentele existente; finalizarea textelor este separată. |
| LIC-11.14 | Verificarea și întărirea regulilor pentru feed și moderare | G | Un utilizator nu poate modifica conținutul altuia sau marca singur aprobarea. |
| LIC-11.15 | Finalizarea documentelor publice și a fluxului de raportare | M | Textele descriu procesarea reală, iar raportul de suport nu este confundat cu moderarea v2. |

Referințe: [frontend/app_feed](../frontend/app_feed), [frontend/community](../frontend/community), [frontend/blocked_users](../frontend/blocked_users), [frontend/safety_center](../frontend/safety_center), [frontend/report_issue](../frontend/report_issue), [frontend/faq](../frontend/faq), [frontend/about_app](../frontend/about_app), [frontend/share_app](../frontend/share_app), [frontend/app_updates](../frontend/app_updates), [frontend/legal_center](../frontend/legal_center), [frontend/terms_and_conditions](../frontend/terms_and_conditions), [frontend/privacy_policy](../frontend/privacy_policy), [frontend/cookies_policy](../frontend/cookies_policy).


### Raport 12. Preferințele de publicitate și abonamentele Premium

Module auxiliare existente; integrarea comercială rămâne separată de proiectul academic.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-12.01 | Organizarea preferințelor pentru publicitate | U | Navigare prin preferințe publicitare; valorile salvate se reîncarcă și sunt izolate pe cont. |
| LIC-12.02 | Configurarea preferinței pentru reclame personalizate | M | Activare, dezactivare și persistență per cont; preferința este separată de consimțământul CMP. |
| LIC-12.03 | Administrarea temelor de reclame | M | Selectare, eliminare și salvare a temelor; nu se afirmă utilizarea de către Google fără integrare verificată. |
| LIC-12.04 | Afișarea activității advertiserilor și a datelor pentru reclame | M | Activitatea advertiserilor și datele folosite au surse explicate; listele goale și erorile sunt tratate. |
| LIC-12.05 | Infrastructura pentru consimțământ și retragerea lui | G | Gate pentru stare necunoscută, acord și retragere; încărcarea reclamelor respectă starea aplicabilă. |
| LIC-12.06 | Rendererul de reclame limitat la Community | M | Se explică allowlistul și verificările înainte de încărcare. |
| LIC-12.07 | Afișarea planurilor Premium și a prețurilor | M | Catalog backend pentru planuri și prețuri; stări de încărcare, eroare și cumpărare indisponibilă. |
| LIC-12.08 | Crearea sesiunii Checkout în Stripe Sandbox | G | Documentația consemnează verificare end-to-end la 6 septembrie 2026. |
| LIC-12.09 | Gestionarea abonamentului prin Customer Portal Sandbox | G | Customer Portal Sandbox accesibil proprietarului; operațiile disponibile și anularea sunt documentate. |
| LIC-12.10 | Verificarea semnăturii și procesarea idempotentă a webhookurilor | G | Entitlement-ul provine de la backend, nu din URL-ul de întoarcere. |
| LIC-12.11 | Afișarea abonamentului curent și a reînnoirii | M | Plan, stare, reînnoire și anulare provin din backend; sincronizare după revenirea din portal. |
| LIC-12.12 | Afișarea metodei de plată mascate și a istoricului tranzacțiilor | M | Subpagini pentru metode mascate și tranzacții proprii; ordine, stări fără date și erori, fără date complete de card. |
| LIC-12.13 | Aplicarea beneficiului fără reclame din entitlement confirmat | G | Se folosește integrarea Sandbox documentată; se revalidează înainte de demo. |
| LIC-12.14 | Separarea mediilor Sandbox și Live | G | Se explică flagurile și respingerea cheilor/evenimentelor Live în fluxul actual. |
| LIC-12.15 | Revalidarea Sandbox și consemnarea blocantelor comerciale | G | Scenarii Sandbox revalidate și documentate; activarea comercială și AdSense rămân etape separate. |

Referințe: [frontend/advanced_settings/ads_preferences](../frontend/advanced_settings/ads_preferences), [frontend/advanced_settings/payments_subscriptions](../frontend/advanced_settings/payments_subscriptions), [frontend/premium](../frontend/premium), [frontend/billing](../frontend/billing), [frontend/ads](../frontend/ads), [functions/billing.functions.js](../functions/billing.functions.js), [functions/billing.webhook.js](../functions/billing.webhook.js), [docs/billing-integration.md](billing-integration.md), [docs/adsense-integration.md](adsense-integration.md).


### Raport 13. Discovery: configurarea privată a descoperirii personale

Date auto-declarate cu control asupra dezvăluirii.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-13.01 | Ruta Descoperă-mă imediat după Jurnal | U | Se prezintă poziția existentă și accesul din Home. |
| LIC-13.02 | Formularul cu șase răspunsuri auto-declarate | M | Se inventariază câmpurile din model. |
| LIC-13.03 | Permisiune individuală pentru fiecare răspuns | G | Se documentează relația dintre valoare și permisiune. |
| LIC-13.04 | Validarea și normalizarea datelor din formular | M | Se urmăresc limitele și valorile acceptate. |
| LIC-13.05 | Încărcarea datelor private ale proprietarului | M | Se identifică users/{uid}/private/discovery. |
| LIC-13.06 | Salvarea editărilor de către proprietar | M | Se urmărește operația existentă; nu este declarată E2E verificată în sesiunea locală. |
| LIC-13.07 | Reprezentarea stărilor încărcare, editare, salvare și eroare | M | Se descrie comportamentul interfeței pentru fiecare stare. |
| LIC-13.08 | Legarea operațiilor de contul și montarea curentă | G | Documentația și testele de sesiune acoperă rezultatele întârziate. |
| LIC-13.09 | Demontarea listenerilor la părăsirea ecranului | M | Se prezintă lifecycle-ul controllerului. |
| LIC-13.10 | Indicatorul de pregătire Discovery din Home | U | Se explică numărul de câmpuri permise și lipsa datelor. |
| LIC-13.11 | Preview demonstrativ separat de starea jocului | U | Se etichetează ca previzualizare, fără rezultat de compatibilitate. |
| LIC-13.12 | Protejarea documentului privat prin reguli owner-only | G | Se identifică regulile locale; Emulatorul este condiție de verificare. |
| LIC-13.13 | Includerea documentului în exportul și ștergerea contului | G | Se documentează acoperirea prin operațiile recursive existente. |
| LIC-13.14 | Rezolvarea App Check în mediul de test aprobat | G | Salvarea și reîncărcarea reală funcționează fără bypass. |
| LIC-13.15 | Verificarea accesului între două conturi și a revocării permisiunii | G | Partenerul nu citește documentul privat; jocurile folosesc snapshot server permis. |

Referințe: [frontend/discovery](../frontend/discovery), [frontend/app/app.html](../frontend/app/app.html), [frontend/home/home.script.js](../frontend/home/home.script.js), [firestore.rules](../firestore.rules), [functions/test/discovery.test.mjs](../functions/test/discovery.test.mjs), [functions/test/discovery_session.test.mjs](../functions/test/discovery_session.test.mjs), [docs/discovery-implementation-status.md](discovery-implementation-status.md).


### Raport 14. Conversații v2: server autoritativ și migrarea Home

Fundație locală existentă; cutoverul și verificarea reală rămân necesare.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-14.01 | Contractul comun pentru cereri, camere și evenimente v2 | G | Se prezintă schemele și testele locale documentate. |
| LIC-14.02 | Matchmaking atomic pe server | G | Două cereri concurente nu ocupă același loc; se cere și probă în Emulator. |
| LIC-14.03 | Derivarea autorului din sesiunea autentificată | M | Clientul nu poate impune UID-ul autorului. |
| LIC-14.04 | Anularea căutării și expirarea cererii | G | Se prezintă tranzițiile implementate local. |
| LIC-14.05 | Confirmarea mesajelor de către server | G | Se descriu validarea și stările pending, sent și failed. |
| LIC-14.06 | Idempotenta operațiilor și reîncercările | G | Aceeași operație nu produce mesaje sau evenimente duplicate. |
| LIC-14.07 | Timpul sesiunii bazat pe ceasul serverului | G | Se prezintă expirarea și calculul din adaptor. |
| LIC-14.08 | Reluarea după refresh în adaptorul Home v2 | G | Se urmărește recuperarea cererii și a camerei. |
| LIC-14.09 | Încheierea sesiunii și înregistrarea evenimentelor | G | Se explică actorul și timpul confirmat. |
| LIC-14.10 | Raportarea și blocarea prin operații backend | G | Se prezintă implementarea locală, încă neactivată în Home. |
| LIC-14.11 | Adaptor frontend separat și feature flag-uri oprite | M | Se identifică flagurile fără activare în această etapă de documentare. |
| LIC-14.12 | Definirea și validarea politicii autoritative Time Bank | G | Rezervare, consum, refund și retry au reguli testate. |
| LIC-14.13 | Testarea regulilor și concurenței în Firestore Emulator | G | Participanții și terții primesc exact accesul permis. |
| LIC-14.14 | Verificarea cu două conturi, offline și două taburi | G | Se înregistrează rezultate reale în mediul aprobat. |
| LIC-14.15 | Cutover controlat de la legacy și restrângerea regulilor vechi | G | Activarea are verificare și rollback; clienții existenți nu sunt blocați prematur. |

Referințe: [functions/conversation.functions.js](../functions/conversation.functions.js), [functions/conversation.service.js](../functions/conversation.service.js), [functions/conversation.logic.js](../functions/conversation.logic.js), [frontend/home/chat-v2.script.js](../frontend/home/chat-v2.script.js), [functions/test/conversation_service.test.js](../functions/test/conversation_service.test.js), [functions/test/conversation_contract.test.js](../functions/test/conversation_contract.test.js), [docs/conversation-server-foundation-status.md](conversation-server-foundation-status.md), [docs/conversation-pulse-local-status.md](conversation-pulse-local-status.md).


### Raport 15. Conversation Pulse: întrebări, jocuri și dezvăluire

Spark și Answer Together există local; Guess About Me și Reveal mutual sunt de construit.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-15.01 | Spark cu întrebări de pornire validate de server | M | Catalogul local are opt prompturi RO/EN cu ID-uri stabile. |
| LIC-15.02 | Mesaje tipizate pentru prompturi și activități | M | Promptul nu este numărat drept mesaj spontan în acoperirea analizei. |
| LIC-15.03 | Catalogul Answer Together cu șase întrebări cu opțiuni | U | Se prezintă datele și validarea alegerii. |
| LIC-15.04 | Un singur joc activ într-o cameră | G | Invitațiile concurente respectă starea implementată. |
| LIC-15.05 | Colectarea răspunsurilor private pe server | G | Colecția pulse_answers este inaccesibilă direct clienților. |
| LIC-15.06 | Publicarea rezultatului după două alegeri conforme contractului | G | Rezultatul se scrie o singură dată și nu expune un răspuns unilateral. |
| LIC-15.07 | Skip, expirare, blocare și încheiere fără expunere unilaterală | G | Se prezintă cazurile acoperite de testele locale. |
| LIC-15.08 | Idempotenta și concurența în finalizarea rundei | G | Retrimiterile nu dublează rezultatul sau progresul. |
| LIC-15.09 | Comparație descriptivă după minimum trei runde dezvăluite | M | Se afișează X din Y alegeri comune, fără scor psihologic. |
| LIC-15.10 | Exportul doar al propriilor răspunsuri și ștergerea rundelor | G | Se prezintă acoperirea locală; regulile se probează în Emulator. |
| LIC-15.11 | Acceptarea explicită a activității de către ambii participanți | G | Se completează contractul invitație–acceptare–colectare conform deciziei de produs. |
| LIC-15.12 | Deck de profil cu ID-uri de întrebări sau subiecte preferate | M | Deckul nu conține răspunsuri private și se leagă de biblioteca Home. |
| LIC-15.13 | Guess About Me cu snapshot server al datelor permise | G | Runda folosește numai un fapt autorizat și înghețat la început. |
| LIC-15.14 | Reveal mutual pe fiecare atribut și retragerea permisiunii | G | Jocul nu dezvăluie automat fotografia, numele, locația sau profilul. |
| LIC-15.15 | Verificarea jocurilor cu două conturi și un terț | G | Se probează confidențialitatea înainte de reveal, refuzul și deconectarea. |

Referințe: [functions/conversation.pulse.js](../functions/conversation.pulse.js), [frontend/home/chat-v2.script.js](../frontend/home/chat-v2.script.js), [functions/test/conversation_pulse.test.js](../functions/test/conversation_pulse.test.js), [functions/test/conversation_prompt_v2.test.js](../functions/test/conversation_prompt_v2.test.js), [docs/conversation-pulse-plan.md](conversation-pulse-plan.md), [docs/conversation-pulse-local-status.md](conversation-pulse-local-status.md).


### Raport 16. Motorul hibrid de analiză a conversațiilor

Contribuția principală viitoare: observații, evaluator contextual și agregare cu incertitudine.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-16.01 | Definirea celor opt dimensiuni observabile | G | Claritate, Continuitate, Ascultare, Reciprocitate, Expresivitate, Ritm, Clarificare și Reflecție au rubrici distincte. |
| LIC-16.02 | Acoperirea din sesiuni și mesaje confirmate de server | M | Endpointul actual oferă metadate, nu un evaluator semantic. |
| LIC-16.03 | Normalizarea mesajelor în ture și ferestre conversaționale | G | Fiecare element păstrează autor, timp, tip și proveniență. |
| LIC-16.04 | Separarea textului spontan de prompturi, emoji și jocuri | G | Tipurile de evenimente nu sunt amestecate în scoruri. |
| LIC-16.05 | Calculul observațiilor deterministe de participare și timp | M | Formulele și unitățile sunt documentate și reproducibile. |
| LIC-16.06 | Identificarea actelor de dialog și a relațiilor între replici | G | Subsetul ales și regulile de atribuire sunt explicate. |
| LIC-16.07 | Selecția și verificarea resurselor semantice pentru limba română | G | Se compară potrivirea, licența, costul și condițiile de procesare. |
| LIC-16.08 | Un evaluator contextual comun pentru cele opt dimensiuni | G | Evaluatorul utilizează fereastra și rubrica; nu opt servicii independente. |
| LIC-16.09 | Dovezi atribuite pentru fiecare rezultat contextual | G | Rezultatul indică autorul, fragmentele și motivul relevant. |
| LIC-16.10 | Reprezentarea oportunității și a datelor insuficiente | G | Lipsa unui dezacord sau a textului suficient nu devine scor zero. |
| LIC-16.11 | Agregarea per utilizator din sesiuni eligibile | G | Se documentează fereastra, ponderile și excluderile. |
| LIC-16.12 | Reprezentarea acoperirii și a incertitudinii | G | Nivelul de susținere însoțește rezultatul, fără precizie inventată. |
| LIC-16.13 | Versionarea observațiilor, rubricii și evaluărilor | M | Rezultatele pot fi urmărite și recalculate controlat. |
| LIC-16.14 | Evaluarea pe un set separat cu adnotări independente | G | Se raportează acordul evaluatorilor, erorile și limitele; datele sintetice sunt etichetate. |
| LIC-16.15 | Protejarea conținutului analizat și documentarea limitelor | G | Se stabilește accesul, retenția și procesarea; rezultatul nu este diagnostic psihologic. |

Referințe: [functions/conversation.analysis.js](../functions/conversation.analysis.js), [docs/conversation-analysis-scientific-foundations.md](conversation-analysis-scientific-foundations.md), [docs/conversation-neural-analysis-v2.md](conversation-neural-analysis-v2.md), [docs/home-discovery-analysis-audit.md](home-discovery-analysis-audit.md).


### Raport 17. Analytics și vizualizarea celor opt centre

Rendererul și modelul neutru există; conectarea la evaluări reale este viitoare.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-17.01 | Integrarea rendererului neural în ruta Analytics | M | Documentația locală consemnează afișarea în ecranul real. |
| LIC-17.02 | Definirea celor opt centre cu ID-uri stabile | M | Etichetele corespund contractului, în RO și EN. |
| LIC-17.03 | Afișarea stării neutre în lipsa analizei | U | Nu se introduc scoruri sau exemple sintetice drept rezultate reale. |
| LIC-17.04 | Selectarea unui centru prin interfață | U | Centrul ales poate fi inspectat independent. |
| LIC-17.05 | Zoom și resetarea vizualizării | M | Se prezintă verificările locale documentate. |
| LIC-17.06 | Acces prin tastatură și etichete pentru centre | M | Opțiunile accesibile rămân disponibile inclusiv pe viewport îngust. |
| LIC-17.07 | Gestionarea viewportului și a fallbackului rendererului | G | Se identifică modulele și probele locale disponibile. |
| LIC-17.08 | Demontarea canvasului și a resurselor la navigare | M | Documentația consemnează eliminarea canvasului la părăsire. |
| LIC-17.09 | Validarea contractului de date Analytics | M | Parserul respinge intrări neconforme sau proveniențe nepotrivite. |
| LIC-17.10 | Separarea metadatelor de joc de mesajele analizabile | M | completedPulseRounds nu devine scor semantic. |
| LIC-17.11 | Păstrarea controalelor de densitate, glow și viteză pentru dezvoltare | U | Acestea nu sunt setări de analiză oferite utilizatorului. |
| LIC-17.12 | Conectarea sursei numai după verificarea evaluatorului | G | ANALYSIS_SOURCE_ENABLED rămâne false până la acceptarea datelor reale. |
| LIC-17.13 | Maparea scorurilor, acoperirii și incertitudinii în grafic | G | Aspectul se adaptează automat și poate explica lipsa dovezilor. |
| LIC-17.14 | Panoul de explicații cu dovezile și fereastra analizată | M | Utilizatorul poate înțelege de unde provine rezultatul. |
| LIC-17.15 | Verificarea performanței și a accesibilității în mediul final | G | Se măsoară comportamentul pe desktop și mobil, inclusiv fără animație. |

Referințe: [frontend/analytics/analytics.html](../frontend/analytics/analytics.html), [frontend/analytics/analytics.model.mjs](../frontend/analytics/analytics.model.mjs), [frontend/analytics/analytics.source.mjs](../frontend/analytics/analytics.source.mjs), [frontend/analytics/analytics.session.mjs](../frontend/analytics/analytics.session.mjs), [frontend/analytics/neural](../frontend/analytics/neural), [docs/integrated-discovery-analytics-status.md](integrated-discovery-analytics-status.md).


### Raport 18. Realizări și progres comun în Profil, Home și Analytics

UI existent; progresul trebuie consolidat pe evenimente validate de server.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-18.01 | Catalogul existent al realizărilor | U | Se prezintă definițiile și regulile curente. |
| LIC-18.02 | Afișarea realizărilor deblocate și în progres | M | Se explică diferența dintre stări. |
| LIC-18.03 | Filtrarea și inspectarea realizărilor | U | Se prezintă controalele și detaliile existente. |
| LIC-18.04 | Prezentarea vizuală a realizărilor | U | Se identifică rendererul și resursele locale. |
| LIC-18.05 | Traducerea realizărilor în română și engleză | U | Se inventariază dicționarele existente. |
| LIC-18.06 | Afișarea realizărilor în profil | M | Se urmărește componenta reutilizată. |
| LIC-18.07 | Motorul existent de actualizare a progresului | M | Se documentează scrierile client și limitele autorității lor. |
| LIC-18.08 | Definirea evenimentelor eligibile pentru progres | G | Doar mesaje, sesiuni și runde confirmate sunt surse acceptate. |
| LIC-18.09 | Actualizarea progresului pe server | G | Clientul nu poate acorda realizări prin totaluri arbitrare. |
| LIC-18.10 | Prevenirea recompenselor duplicate la retry | G | Evenimentul stabil poate fi procesat o singură dată. |
| LIC-18.11 | Reguli anti-abuz pentru repetare artificială și auto-interacțiuni | G | Criteriile adoptate sunt explicate și testate. |
| LIC-18.12 | Sursa comună de progres pentru ecranele aplicației | G | Home, Analytics, Realizări și Profil afișează aceeași versiune a datelor. |
| LIC-18.13 | Migrarea progresului vechi cu proveniență explicită | G | Totalurile vechi neverificate nu devin automat dovezi autoritative. |
| LIC-18.14 | Tratarea ștergerii, dezactivării și recalculării progresului | G | Operațiile păstrează coerența și politicile stabilite. |
| LIC-18.15 | Verificarea progresului într-un scenariu complet cu două conturi | G | O sesiune validă produce rezultate coerente în toate ecranele. |

Referințe: [frontend/achievements](../frontend/achievements), [frontend/themes/achievement_definitions.js](../frontend/themes/achievement_definitions.js), [frontend/themes/achievement_engine.script.js](../frontend/themes/achievement_engine.script.js), [frontend/profil](../frontend/profil), [functions/test/achievements_studio.test.mjs](../functions/test/achievements_studio.test.mjs), [docs/home-discovery-analysis-audit.md](home-discovery-analysis-audit.md).


### Raport 19. Verificare integrată și pregătirea versiunii demonstrabile

Închiderea blocantelor; existența testelor nu înlocuiește rularea și verificarea publicării.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-19.01 | Inventarul suitelor unitare și de contract existente | U | Se leagă suitele de cerințele testate. |
| LIC-19.02 | Instrumentele locale pentru fixture-uri și verificări vizuale | M | Se identifică scenariile disponibile; fixture-urile nu sunt utilizatori reali. |
| LIC-19.03 | Scripturile pentru deploy țintit și verificarea Hosting | M | Se explică scopul și dependențele fiecărui script folosit. |
| LIC-19.04 | Rularea suitelor relevante pe versiunea finală | M | Raportul consemnează comanda, data, mediul și eventualele eșecuri. |
| LIC-19.05 | Verificarea regulilor Firestore în Emulator | G | Se probează owner, partener, terț și operații concurente. |
| LIC-19.06 | Rezolvarea App Check în domeniul și mediul aprobate | G | Autentificarea și callable-urile funcționează fără ocolirea protecției. |
| LIC-19.07 | Scenarii end-to-end cu două conturi autorizate | G | Se probează login, chat, joc, Discovery, analiză și progres. |
| LIC-19.08 | Scenarii reload, offline, retry și două taburi | G | Rezultatele nu se dublează și accesul nu se transferă între conturi. |
| LIC-19.09 | Verificarea exportului, dezactivării și ștergerii | G | Toate modulele incluse în release respectă lifecycle-ul contului. |
| LIC-19.10 | Verificarea desktop, mobil, light/dark și RO/EN | M | Se păstrează capturi și rezultate datate. |
| LIC-19.11 | Verificarea accesibilității și performanței | M | Se folosesc criterii concrete pentru focus, contrast, animație și încărcare. |
| LIC-19.12 | Revizuirea dependențelor, costurilor și observabilității | M | Se documentează versiunile, limitele și erorile urmărite. |
| LIC-19.13 | Pregătirea unui release limitat și a procedurii de rollback | G | Nu se suprascriu configurații și funcții fără legătură cu schimbarea. |
| LIC-19.14 | Publicarea componentelor validate în mediul convenit | G | Batchurile local-only necesită cererea nouă prevăzută în AGENTS.md; plățile Live rămân separate. |
| LIC-19.15 | Verificarea rezultatului publicat și raportul final de blocante | G | Se identifică exact ce este publicat, ce este oprit și ce pași mai sunt necesari. |

Referințe: [functions/test](../functions/test), [tools/qa](../tools/qa), [docs/conversation-pulse-local-status.md](conversation-pulse-local-status.md), [docs/integrated-discovery-analytics-status.md](integrated-discovery-analytics-status.md), [docs/launch-checklist.md](launch-checklist.md), [AGENTS.md](../AGENTS.md).


### Raport 20. Documentație tehnică și consolidarea versiunii finale

Documentația se dezvoltă pe parcurs; această etapă o consolidează.

| ID | Cerință / livrabil | Nivel | Criteriu de verificare |
| --- | --- | --- | --- |
| LIC-20.01 | Definirea versiunii finale și a domeniului funcțional | M | Lista funcțiilor incluse și a limitelor corespunde versiunii efective. |
| LIC-20.02 | Organizarea documentației tehnice a aplicației | U | README, ghidurile și referințele folosesc o structură coerentă și accesibilă. |
| LIC-20.03 | Documentarea scopului, utilizatorilor și obiectivelor | U | Problema, utilizatorii și rezultatul urmărit sunt formulate concret. |
| LIC-20.04 | Documentarea soluțiilor alese și a fundamentelor | M | Deciziile tehnice și afirmațiile sunt susținute prin surse citate. |
| LIC-20.05 | Documentarea cerințelor și cazurilor de utilizare | M | Cerințele importante se leagă de implementare și de probe. |
| LIC-20.06 | Documentarea arhitecturii frontend, backend și Firebase | M | Diagramele corespund versiunii prezentate. |
| LIC-20.07 | Documentarea datelor, regulilor și contractelor API | M | Se explică public, privat, server-only și lifecycle. |
| LIC-20.08 | Documentarea implementării fluxului central | M | Se urmărește o conversație de la autentificare până la progres. |
| LIC-20.09 | Documentarea metodei de analiză și a limitelor | G | Se explică dovezile, incertitudinea și evaluarea. |
| LIC-20.10 | Consolidarea raportului de testare și rezultate | M | Se includ măsurători și rezultate reale, fără performanțe inventate. |
| LIC-20.11 | Actualizarea listei de limitări și dezvoltări viitoare | U | Se separă funcțiile realizate de extensiile viitoare. |
| LIC-20.12 | Inventarierea dependențelor, licențelor și resurselor | M | Bibliotecile, resursele și instrumentele utilizate au proveniență și licențe consemnate. |
| LIC-20.13 | Revizuirea tehnică a documentației și a funcțiilor | M | Instrucțiunile, contractele și scenariile descrise corespund codului și probelor disponibile. |
| LIC-20.14 | Pregătirea ghidului și a demonstrației reproductibile | M | Există pași de pornire, traseu principal și capturi de rezervă dintr-o versiune reală. |
| LIC-20.15 | Arhivarea versiunii finale și verificarea reproducerii | M | Codul, documentația și probele au versiune identificabilă; configurarea poate fi reprodusă. |

Referințe: [docs/licenta-plan-si-cerinte.md](licenta-plan-si-cerinte.md), [docs/licenta-raport-bilunar-template.md](licenta-raport-bilunar-template.md), [docs/conversation-analysis-scientific-foundations.md](conversation-analysis-scientific-foundations.md).


## 5. Ce este deja realizat și ce mai rămâne

### Baza pe care o prezentăm

- Structura frontend/backend și integrarea Firebase, navigarea și personalizarea interfeței.
- Autentificare, verificare e-mail, mecanisme de recuperare, dispozitive și securitatea contului.
- Profil, vizibilitate, căutare, setări generale și avansate, notificări și permisiuni.
- Home și chatul legacy, biblioteca de întrebări, jurnalul, feedul, Community și suportul.
- Paginile de publicitate și facturare; Stripe Sandbox are verificare anterioară documentată. AdSense nu este certificat ca activ.
- Discovery privat și interfața Analytics cu opt centre neutre.
- Fundația locală Conversation v2, adaptorul separat Home, Spark și Answer Together, încă neactivate în fluxul public.
- Ecranele Realizări și Profil, cu progres existent care cere consolidare pe server.

Lista de mai sus identifică implementări. Starea fiecărui flux se consemnează și se confirmă în raportul său; nivelul din catalog indică dificultatea.

### Ordinea completării fluxului central

| Prioritate | Puncte de închis | Etape dependente | Rezultat necesar |
| --- | --- | --- | --- |
| P0 | App Check, auditul regulilor, verificarea accesului și a conturilor | 01, 03–08, 13–15, 19 | Un mediu aprobat în care scenariile autentificate pot fi probate fără bypass. |
| P1 | Time Bank, reguli v2, Emulator, două conturi, cutover controlat | 09, 14, 19 | Sesiuni și mesaje confirmate de server, cu blocare și raportare reale. |
| P2 | Acceptare mutuală a activităților, Guess About Me și Reveal pe atribut | 13, 15 | Jocuri cu secrete protejate și dezvăluire permisă. |
| P3 | Observații deterministe, evaluator contextual și evaluare pe română | 16 | Rezultate explicabile cu proveniență, acoperire și incertitudine. |
| P4 | Integrarea datelor reale în Analytics, progres server și migrare | 17, 18 | Date coerente în Analytics, Realizări, Profil și Home. |
| P5 | Testare integrată, versiune demonstrabilă și lucrare finală | toate, 19, 20 | Demonstrație reproductibilă și documentație susținută prin probe. |

Documentul local Conversation Pulse consemnează 419 teste trecute și un eșec preexistent în testul de căutare, la momentul acelei verificări. Nu este rezultatul unei rulări din această activitate. Cele trei flaguri pentru server v2, UI v2 și sursa Analytics sunt consemnate ca oprite. [Starea locală Pulse](conversation-pulse-local-status.md) și [starea Discovery/Analytics](integrated-discovery-analytics-status.md) rămân sursele detaliate pentru blocante.

### Extensii care nu trebuie să blocheze susținerea

Plățile comerciale Live, activarea AdSense, modurile suplimentare de matchmaking, AI Coach, GIF/muzică, biblioteca completă de emoji, integrarea aplicațiilor externe și sincronizarea contactelor sunt extensii. Dacă se includ în tema aprobată, primesc cerințe și verificări separate; altfel apar ca dezvoltări viitoare. Aplicațiile conectate și contactele sincronizate din future_features sunt excluse din producție prin decizia existentă și nu se prezintă ca funcții active.

MVP-ul academic urmărit cuprinde autentificare și profil sigur, conversație 1:1 confirmată de server, cel puțin o activitate ghidată verificată, date Discovery private, analiză explicabilă evaluată la scara documentată și progres comun. Pentru dimensiuni fără dovezi suficiente se afișează indisponibilitate. Publicarea completă și exploatarea comercială sunt obiective diferite de acceptarea proiectului de diplomă.

## 6. Structura propusă a lucrării scrise

Aceasta este o propunere pentru conținutul tehnic, adaptabilă șablonului ACIEE. Nu atribuie facultății un număr impus de pagini sau întâlniri.

| Parte | Conținut concret | Rapoarte care o alimentează |
| --- | --- | --- |
| Elemente preliminare | Copertă și pagină de titlu, documentele cerute, rezumat, cuprins; exact după șablonul promoției. | 01, 20 |
| 1. Introducere | Problema, scopul, utilizatorii, obiectivele și contribuția proprie. | 01, 20 |
| 2. Context și soluții existente | Aplicații comparabile, fundamentul conversațional, limitele metodelor și ale analizei automate. | 01, 09, 13, 16 |
| 3. Cerințe și proiectarea soluției | Cazuri de utilizare, cerințe funcționale/nefuncționale, permisiuni, arhitectură și modelul datelor. | 01–08, 13–15 |
| 4. Implementarea aplicației | Frontend, Firebase, backend, autentificare, sesiuni, Discovery, jocuri și module auxiliare. | 02–15 |
| 5. Analiză și progres | Observații, evaluator, agregare, incertitudine, vizualizarea celor opt centre și realizări. | 16–18 |
| 6. Testare și evaluare | Unitare, Emulator, E2E, date de evaluare, erori, performanță și limite reale. | toate, 19 |
| 7. Concluzii și dezvoltări viitoare | Ce s-a demonstrat, ce limite rămân și ce extensii se propun. | 19, 20 |
| Bibliografie și anexe | Surse primare, diagrame, contracte API, maparea cerințelor, manual scurt și probe. | toate |

Redactarea începe cu primul raport. Până la sfârșitul lui noiembrie: cerințe și arhitectură; până la sfârșitul lui februarie: capitolele bazei implementate; până la sfârșitul lui mai: fluxul central și rezultatele disponibile; la început de iunie: draft complet pentru feedback. Acestea sunt ținte interne, nu termene universitare.

Demonstrația funcțională centrală urmărește: două conturi → sesiune confirmată → mesaje → activitate ghidată → reveal permis → observații și dovezi → Analytics → realizare/progres → profil. Setările și integrarea Sandbox pot fi prezentate ca extensii ale infrastructurii, fără a ocupa tot traseul principal.

## 7. Inventarul ecranelor și al prototipurilor

Inventarul include toate cele 83 fișiere HTML găsite în frontend și future_features la realizarea documentului. Existența unui HTML nu dovedește că ruta este accesibilă, că backendul este activ sau că pagina este publicată. Subpaginile nu sunt omise doar pentru că sunt grupate în același raport.

| Fișier | Raport | Observație |
| --- | --- | --- |
| [frontend/404.html](../frontend/404.html) | 02 | Punct de intrare sau fallback de navigare. |
| [frontend/about_app/about_app.html](../frontend/about_app/about_app.html) | 11 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/accessibility/accessibility.html](../frontend/accessibility/accessibility.html) | 06 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/account_security/account_security.html](../frontend/account_security/account_security.html) | 07 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/achievements/achievements.html](../frontend/achievements/achievements.html) | 18 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/activity_log/activity_log.html](../frontend/activity_log/activity_log.html) | 10 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/add_account/add_account.html](../frontend/add_account/add_account.html) | 04 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/account_ownership/account_ownership.html](../frontend/advanced_settings/account_ownership/account_ownership.html) | 08 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/account_ownership/account_status/account_status.html](../frontend/advanced_settings/account_ownership/account_status/account_status.html) | 08 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/account_ownership/deactivation/deactivation.html](../frontend/advanced_settings/account_ownership/deactivation/deactivation.html) | 08 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/account_ownership/deletion/deletion.html](../frontend/advanced_settings/account_ownership/deletion/deletion.html) | 08 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/ads_preferences/ad_topics/ad_topics.html](../frontend/advanced_settings/ads_preferences/ad_topics/ad_topics.html) | 12 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/ads_preferences/ads_preferences.html](../frontend/advanced_settings/ads_preferences/ads_preferences.html) | 12 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/ads_preferences/advertiser_activity/advertiser_activity.html](../frontend/advanced_settings/ads_preferences/advertiser_activity/advertiser_activity.html) | 12 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/ads_preferences/data_used_for_ads/data_used_for_ads.html](../frontend/advanced_settings/ads_preferences/data_used_for_ads/data_used_for_ads.html) | 12 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.html](../frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.html) | 12 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/advanced_settings.html](../frontend/advanced_settings/advanced_settings.html) | 07 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/contact_information/contact_information.html](../frontend/advanced_settings/contact_information/contact_information.html) | 08 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/contact_information/email_address/email_address.html](../frontend/advanced_settings/contact_information/email_address/email_address.html) | 08 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/information_permissions/access_information/access_information.html](../frontend/advanced_settings/information_permissions/access_information/access_information.html) | 08 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/information_permissions/export_information/export_information.html](../frontend/advanced_settings/information_permissions/export_information/export_information.html) | 08 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/information_permissions/information_permissions.html](../frontend/advanced_settings/information_permissions/information_permissions.html) | 08 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/information_permissions/search_history/search_history.html](../frontend/advanced_settings/information_permissions/search_history/search_history.html) | 08 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/password_security/change_password/change_password.html](../frontend/advanced_settings/password_security/change_password/change_password.html) | 07 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/password_security/login_activity/login_activity.html](../frontend/advanced_settings/password_security/login_activity/login_activity.html) | 07 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/password_security/password_security.html](../frontend/advanced_settings/password_security/password_security.html) | 07 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/password_security/recovery_contacts/recovery_contacts.html](../frontend/advanced_settings/password_security/recovery_contacts/recovery_contacts.html) | 07 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/password_security/recovery_methods/recovery_methods.html](../frontend/advanced_settings/password_security/recovery_methods/recovery_methods.html) | 07 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/password_security/security_alerts/security_alerts.html](../frontend/advanced_settings/password_security/security_alerts/security_alerts.html) | 07 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/password_security/security_checkup/security_checkup.html](../frontend/advanced_settings/password_security/security_checkup/security_checkup.html) | 07 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/password_security/trusted_devices/trusted_devices.html](../frontend/advanced_settings/password_security/trusted_devices/trusted_devices.html) | 07 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/password_security/two_step_verification/two_step_verification.html](../frontend/advanced_settings/password_security/two_step_verification/two_step_verification.html) | 07 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/payments_subscriptions/current_subscription/current_subscription.html](../frontend/advanced_settings/payments_subscriptions/current_subscription/current_subscription.html) | 12 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/payments_subscriptions/manage_subscription/manage_subscription.html](../frontend/advanced_settings/payments_subscriptions/manage_subscription/manage_subscription.html) | 12 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/payments_subscriptions/payment_methods/payment_methods.html](../frontend/advanced_settings/payments_subscriptions/payment_methods/payment_methods.html) | 12 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/payments_subscriptions/payments_subscriptions.html](../frontend/advanced_settings/payments_subscriptions/payments_subscriptions.html) | 12 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/advanced_settings/payments_subscriptions/transaction_history/transaction_history.html](../frontend/advanced_settings/payments_subscriptions/transaction_history/transaction_history.html) | 12 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/analytics/analytics.html](../frontend/analytics/analytics.html) | 17 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/analytics/neural/index.html](../frontend/analytics/neural/index.html) | 17 | Intrare internă pentru renderer/dezvoltare; ruta produsului este Analytics. |
| [frontend/app/app.html](../frontend/app/app.html) | 02 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/app_feed/app_feed.html](../frontend/app_feed/app_feed.html) | 11 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/app_notifications/app_notifications.html](../frontend/app_notifications/app_notifications.html) | 06 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/app_permissions/app_permissions.html](../frontend/app_permissions/app_permissions.html) | 06 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/app_profile/app_profile.html](../frontend/app_profile/app_profile.html) | 05 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/app_updates/app_updates.html](../frontend/app_updates/app_updates.html) | 11 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/avatar/avatar.html](../frontend/avatar/avatar.html) | 05 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/blocked_users/blocked_users.html](../frontend/blocked_users/blocked_users.html) | 11 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/community/community.html](../frontend/community/community.html) | 11 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/cookies_policy/cookies_policy.html](../frontend/cookies_policy/cookies_policy.html) | 11 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/country_region/country_region.html](../frontend/country_region/country_region.html) | 06 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/currency/currency.html](../frontend/currency/currency.html) | 06 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/daily_limit/daily_limit.html](../frontend/daily_limit/daily_limit.html) | 06 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/discovery/discovery.html](../frontend/discovery/discovery.html) | 13 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/explicit_content/explicit_content.html](../frontend/explicit_content/explicit_content.html) | 06 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/faq/faq.html](../frontend/faq/faq.html) | 11 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/home/home.html](../frontend/home/home.html) | 09 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/home/ideas.html](../frontend/home/ideas.html) | 09 | Material de idei/prototip; nu este certificat ca rută de produs. |
| [frontend/index.html](../frontend/index.html) | 02 | Punct de intrare sau fallback de navigare. |
| [frontend/language/language.html](../frontend/language/language.html) | 06 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/legal_center/legal_center.html](../frontend/legal_center/legal_center.html) | 11 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/login/auth_action.html](../frontend/login/auth_action.html) | 03 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/login/index.html](../frontend/login/index.html) | 03 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/login/login_visual.html](../frontend/login/login_visual.html) | 03 | Variantă vizuală existentă; integrarea în traseul principal se confirmă. |
| [frontend/more/more.html](../frontend/more/more.html) | 02 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/notifications/notifications.html](../frontend/notifications/notifications.html) | 06 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/preferred_emotions/preferred_emotions.html](../frontend/preferred_emotions/preferred_emotions.html) | 06 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/premium/premium.html](../frontend/premium/premium.html) | 12 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/privacy_policy/privacy_policy.html](../frontend/privacy_policy/privacy_policy.html) | 11 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/profil/profil.html](../frontend/profil/profil.html) | 05 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/profile_content/profile_content.html](../frontend/profile_content/profile_content.html) | 05 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/qr/qr.html](../frontend/qr/qr.html) | 05 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/report_issue/report_issue.html](../frontend/report_issue/report_issue.html) | 11 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/safety_center/safety_center.html](../frontend/safety_center/safety_center.html) | 11 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/saved_content/saved_content.html](../frontend/saved_content/saved_content.html) | 10 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/settings/settings.html](../frontend/settings/settings.html) | 06 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/share_app/share_app.html](../frontend/share_app/share_app.html) | 11 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/sign_out/sign_out.html](../frontend/sign_out/sign_out.html) | 04 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/terms_and_conditions/terms_and_conditions.html](../frontend/terms_and_conditions/terms_and_conditions.html) | 11 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/time_management/time_management.html](../frontend/time_management/time_management.html) | 06 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/vibe_journal/vibe_journal.html](../frontend/vibe_journal/vibe_journal.html) | 10 | Componentă existentă; starea acceptării se completează în raport. |
| [frontend/visibility/visibility.html](../frontend/visibility/visibility.html) | 05 | Componentă existentă; starea acceptării se completează în raport. |
| [future_features/connected_apps/frontend/connected_apps.html](../future_features/connected_apps/frontend/connected_apps.html) | Extensie | Arhivată și exclusă din producție; nu este funcție activă. |
| [future_features/synced_contacts/frontend/synced_contacts.html](../future_features/synced_contacts/frontend/synced_contacts.html) | Extensie | Arhivată și exclusă din producție; nu este funcție activă. |

## 8. Surse și limitele verificării

Sursele instituționale au fost consultate la 1 octombrie 2026. ACIEE publică o pagină cu regulamente, formulare și un șablon pentru lucrare. Documentele universitare folosesc termenul proiect de diplomă. Propunerea de 20 de rapoarte bilunare vine din cerința proprietarului și organizează dezvoltarea aplicației; nu este prezentată ca obligație identificată în regulament. [ACIEE — Regulamente și formulare](https://aciee.ugal.ro/studenti/finalizare-studii/regulamente-si-formulare).

- [Regulamentul UDJG, HS 63/9 aprilie 2026](https://aciee.ugal.ro/files/studenti/regulamente/2026/HS_063_2026_Anexa-Regulament_finalizare_studii_2026.pdf): documentul disponibil privește anul 2025–2026; înainte de predarea din 2027 se verifică documentele aplicabile promoției.
- [Șablonul oficial ACIEE, fișier Word .doc](https://aciee.ugal.ro/files/studenti/finalizare_studii/2024/Anexa_6_Template-ul_lucrarii_de_licenta_disertatie.doc): link identificat pe pagina oficială. Conținutul .doc nu a fost extras în această activitate, deci nu afirmăm reguli de font, margini sau număr de pagini din el.
- [Completarea regulamentului ACIEE, HC 30/25 octombrie 2023](https://aciee.ugal.ro/files/hotarari/2023/Hotararea_Consiliului_Facultatii_nr._30_25.10.2023.pdf): consemnează verificarea antiplagiat. Procedura și criteriile aplicabile se reconfirmă pentru promoția 2027.
- Documentele locale citate în fiecare raport și [regulile proiectului](../AGENTS.md) fundamentează stările tehnice. Documentele mai vechi se interpretează împreună cu statusurile locale recente.

Acest catalog organizează implementarea reală și munca rămasă. Nu modifică aplicația, datele conturilor, flagurile, regulile remote, serviciile comerciale sau publicarea.

