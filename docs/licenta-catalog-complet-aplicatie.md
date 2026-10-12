# Documentația aplicației VibeLink

Data de referință: 11 octombrie 2026.

U înseamnă ușor, M mediu și G greu. Toate cerințele folosesc identificatori VBL.

## Structura principală și navigarea

**Scop:** Leagă ecranele Acasă, Căutare, Analiză, Premium, Profil, Realizări, Jurnal și Discover Me într-o interfață comună.

- VBL-NAV-01 [M] Încărcarea conținutului HTML și a controllerului fiecărei rute, cu inițializare și demontare.
- VBL-NAV-02 [M] Păstrarea contextului de navigare la deschiderea meniurilor, sertarelor și subpaginilor.
- VBL-NAV-03 [G] Anularea răspunsurilor și listenerelor vechi după schimbarea contului sau a paginii.
- VBL-NAV-04 [M] Adaptarea layoutului la viewport, scroll și tastatură, inclusiv focusul după închiderea dialogurilor.
- VBL-NAV-05 [U] Afișarea stărilor de încărcare, lipsă de date și eroare fără date demonstrative prezentate ca reale.

**Rezultat:**
- Fiecare ecran poate fi deschis și închis fără a păstra resursele sau informațiile contului anterior.

**Firebase:**
- Auth furnizează identitatea sesiunii; datele personale sunt încărcate de modulele destinație. Hosting livrează shellul și fișierele modulelor.

**Fișiere:**
- frontend/app/app.html
- frontend/app/app.script.js
- frontend/app/app.style.css
- frontend/app/conversation-pilot.mjs
- frontend/layout/desktop_layout_lock.script.js
- frontend/layout/desktop_layout_lock.style.css
- frontend/layout/native_layout_scale.script.js

## Profil rapid meniu și notificări în bara principală

**Scop:** Oferă comenzile din colțurile interfeței: identitatea curentă, meniul general și centrul de notificări.

- VBL-TOP-01 [M] Sincronizarea avatarului și numelui între profilul rapid, Profil și editorul de profil.
- VBL-TOP-02 [U] Deschiderea meniului și a comenzilor sale cu revenire în ecranul activ.
- VBL-TOP-03 [M] Încărcarea notificărilor contului, ordonarea și marcarea stării citite fără a modifica notificările altui cont.
- VBL-TOP-04 [M] Navigarea de la o notificare la destinația ei și tratarea destinațiilor care nu mai există.
- VBL-TOP-05 [G] Dezabonarea de la notificări și eliminarea badgeurilor vechi la logout sau schimbare de cont.

**Rezultat:**
- Bara principală arată identitatea și evenimentele contului activ și conduce la comenzile relevante.

**Firebase:**
- Profilul citește datele utilizatorului; notificările folosesc colecția notifications și interogări după userId. Preferințele sunt separate de evenimentele primite.

**Fișiere:**
- frontend/app_profile/app_profile.html
- frontend/app_profile/app_profile.script.js
- frontend/app_profile/app_profile.style.css
- frontend/app_notifications/app_notifications.html
- frontend/app_notifications/app_notifications.script.js
- frontend/app_notifications/app_notifications.style.css
- frontend/more/more.html
- frontend/more/more.script.js
- frontend/more/more.style.css
- frontend/app/app.html
- frontend/app/app.script.js
- frontend/app/app.style.css

## Proverbul animat

**Scop:** Afișează succesiv proverbe în zona superioară a aplicației, cu traducere și animație.

- VBL-PROV-01 [U] Selectarea unui proverb din lista locală și folosirea cheii de traducere disponibile.
- VBL-PROV-02 [M] Crearea și eliminarea elementelor animate fără acumulare de noduri și timeouturi.
- VBL-PROV-03 [M] Adaptarea mișcării la preferința Reduce Motion și păstrarea unui text lizibil.
- VBL-PROV-04 [U] Separarea mesajului decorativ de notificările și datele reale ale contului.

**Rezultat:**
- Proverbul circulă pe ecran fără să blocheze navigarea sau să fie prezentat drept notificare de sistem.

**Firebase:**
- Lista rawProverbs și spawnProverb sunt locale în app.script.js; nu se presupune o colecție Firebase de proverbe.

**Fișiere:**
- frontend/app/app.html
- frontend/app/app.script.js
- frontend/app/app.style.css

## Înregistrare logare și cont invitat

**Scop:** Creează conturi, autentifică utilizatori și gestionează accesul temporar de invitat.

- VBL-AUTH-01 [M] Validarea emailului, politicii de parolă și confirmării înaintea operației Auth.
- VBL-AUTH-02 [G] Crearea contului și inițializarea datelor fără profiluri parțiale sau duplicare la retry.
- VBL-AUTH-03 [M] Login, afișarea erorilor, persistența sesiunii și redirecționarea în shell după autentificare.
- VBL-AUTH-04 [G] Salvarea contului invitat prin asocierea credențialelor și păstrarea contului și a datelor existente.
- VBL-AUTH-05 [M] Verificarea emailului, retrimiterea mesajului și reîncărcarea stării după întoarcerea din link.
- VBL-AUTH-06 [U] Documentarea separată a elementelor de design din login_visual.script.js și a logicii de acces.

**Rezultat:**
- Utilizatorul ajunge la aplicație cu o identitate coerentă, iar contul invitat poate fi păstrat.

**Firebase:**
- Firebase Authentication gestionează email și parolă, identitatea anonimă și verificarea emailului. Firestore păstrează profilul și preferințele asociate contului.

**Fișiere:**
- frontend/login/account_recovery.script.js
- frontend/login/account_recovery.style.css
- frontend/login/auth_action.html
- frontend/login/auth_action.script.js
- frontend/login/firebase-config.js
- frontend/login/index.html
- frontend/login/login_visual.html
- frontend/login/login_visual.script.js
- frontend/login/login_visual.style.css
- frontend/login/mfa_challenge.script.js
- frontend/login/script.js
- frontend/login/style.css
- functions/index.js

## Recuperarea accesului din login

**Scop:** Conduce utilizatorul prin recuperare, verificarea identității și provocările de acces suplimentar.

- VBL-REC-01 [G] Crearea cazului fără divulgarea existenței contului către un solicitant neautorizat.
- VBL-REC-02 [G] Alegerea și verificarea metodei de recuperare, cu expirare, număr limitat de încercări și protecție la replay.
- VBL-REC-03 [G] Confirmarea prin sesiune de încredere sau contact, fără drept de aprobare pentru solicitantul însuși.
- VBL-REC-04 [G] Separarea revizuirii administrative de operațiile accesibile utilizatorului obișnuit.
- VBL-REC-05 [G] Actualizarea parolei și efectuarea pașilor de securizare după recuperare.
- VBL-REC-06 [M] Tratarea cazurilor indisponibile, expirate, respinse și reluate fără succes fictiv.

**Rezultat:**
- Accesul se recuperează numai printr-un caz valid și verificări potrivite metodei alese.

**Firebase:**
- Cloud Functions păstrează account_recovery_cases, rate limits, coada de revizuire și provocările; Auth aplică modificările credențialelor.

**Fișiere:**
- frontend/login/account_recovery.script.js
- frontend/login/account_recovery.style.css
- frontend/login/mfa_challenge.script.js
- functions/account_recovery.functions.js
- functions/account_recovery.logic.js
- functions/account_recovery.providers.js
- functions/two_step_access.logic.js

## Acasă și panoul conversației

**Scop:** Reunește pornirea conversației, timpul disponibil, progresul, provocarea zilnică și tendințele.

- VBL-HOME-01 [U] Afișarea salutului, stărilor idle, waiting și active și a navigării către ecranele asociate.
- VBL-HOME-02 [M] Afișarea Time Bank și a progresului fără a reutiliza datele contului anterior.
- VBL-HOME-03 [G] Rezolvarea provocării zilnice și acordarea recompensei o singură dată prin operație server verificată.
- VBL-HOME-04 [M] Calcularea și afișarea tendințelor din date agregate, cu stări goale și fără text privat.
- VBL-HOME-05 [U] Marcarea modurilor public și grup ca indisponibile dacă nu există un flux complet pentru ele.
- VBL-HOME-06 [M] Separarea cardurilor vizuale, a datelor legacy și a sursei V2 în documentație și implementare.

**Rezultat:**
- Acasă arată resursele reale disponibile și oferă o intrare clară în conversație.

**Firebase:**
- Varianta legacy citește datele contului și statisticile existente. Home folosește și Realtime Database pentru status/{uid}/connections, lastOnline și accountDeactivated, cu .info/connected și onDisconnect. Varianta V2 folosește overview, daily quest și recompense calculate de server.

**Fișiere:**
- frontend/home/home.css
- frontend/home/home.html
- frontend/home/home.script.js
- functions/daily-riddle.logic.js
- functions/trending.functions.js
- functions/trending.logic.js

## Conversația din versiunea actuală

**Scop:** Susține fluxul existent de potrivire și mesagerie folosit de interfața publică.

- VBL-CHAT-01 [M] Alegerea duratei, intrarea în așteptare și anularea căutării unui partener.
- VBL-CHAT-02 [G] Gestionarea listenerelor camerei și mesajelor, a reconectării și a închiderii conversației.
- VBL-CHAT-03 [M] Trimiterea mesajelor, validarea textului și afișarea erorilor de scriere fără duplicare vizuală.
- VBL-CHAT-04 [M] Actualizarea temporizatorului și tratarea părăsirii paginii sau a partenerului.
- VBL-CHAT-05 [G] Documentarea limitelor scrierilor directe client și a migrării către operații server autoritative.

**Rezultat:**
- Utilizatorii se pot conecta la o cameră și pot schimba mesaje pe durata aleasă.

**Firebase:**
- Clientul folosește waiting_users și chat_rooms, cu subcolecția mesajelor; operațiile client nu reprezintă autoritatea V2.

**Fișiere:**
- frontend/home/chat.script.js
- frontend/home/chat.css

## Conversația V2 și potrivirea utilizatorilor

**Scop:** Mută potrivirea, starea conversației, mesajele, timpul și comenzile jocurilor pe server.

**De finalizat:** Versiune dezvoltată local. Activarea pentru toți utilizatorii urmează după testarea fluxului cu două conturi.

- VBL-V2-01 [G] Validarea contului activ, a grantului pilot și a participantului pentru fiecare comandă.
- VBL-V2-02 [G] Matching tranzacțional cu durate de 15, 30 sau 45 de minute, lease de așteptare și blocări reciproce.
- VBL-V2-03 [G] Trimiterea mesajelor cu ID de client și deduplicare, limită de text și rate limit.
- VBL-V2-04 [G] Editarea și ștergerea cu operationId și expectedRevision, fără a accepta un autor fals.
- VBL-V2-05 [G] Reluarea, anularea și închiderea sesiunii cu stări terminale idempotente.
- VBL-V2-06 [G] Prelungirea timpului și recompensele pe baza soldului și evenimentelor verificate de server.
- VBL-V2-07 [M] Activarea adaptorului local numai în contextul pilot permis și păstrarea explicită a variantei publice legacy.

**Rezultat:**
- O comandă validă produce o singură tranziție server, iar clientul afișează starea confirmată.

**Firebase:**
- 19 callables cu App Check; conversation_sessions, cereri și evenimente sunt gestionate de conversation.service.js. Accesul pilot este verificat și pe server.

**Fișiere:**
- frontend/home/chat-v2.script.js
- frontend/app/conversation-pilot.mjs
- functions/conversation.analysis.js
- functions/conversation.functions.js
- functions/conversation.guess.js
- functions/conversation.logic.js
- functions/conversation.pilot.js
- functions/conversation.pulse.js
- functions/conversation.rewards.js
- functions/conversation.service.js

## Biblioteca de conversație și emoji

**Scop:** Oferă opt pachete cu 64 de întrebări RO și EN și un selector de emoji.

- VBL-LIB-01 [M] Căutarea și filtrarea pachetelor fără a schimba IDurile întrebărilor deja utilizate.
- VBL-LIB-02 [G] Trimiterea promptului numai în camera activă, cu validare și prevenirea dublării aceleiași operații.
- VBL-LIB-03 [M] Navigarea cu tastatura, focusul dialogului și închiderea la schimbarea camerei.
- VBL-LIB-04 [M] Căutarea, categoriile și încărcarea eficientă a listaui Unicode de emoji.
- VBL-LIB-05 [U] Păstrarea bibliotecii în Acasă, separată de configurarea privată Discover Me.

**Rezultat:**
- Partenerii primesc prompturi identificabile, iar selectorul poate fi folosit fără blocarea conversației.

**Firebase:**
- IDurile stabile ale întrebărilor intră în cameră prin planPromptSend sau comanda V2; istoricul local se separă pe cont.

**Fișiere:**
- frontend/home/conversation-catalog.mjs
- frontend/home/conversation-library.mjs
- frontend/home/chat-emoji-picker.mjs
- frontend/home/emoji-catalog.generated.mjs
- tools/generate-chat-emoji-catalog.mjs

## Conversation Pulse

**Scop:** Coordonează rundele de alegeri și dezvăluirea rezultatului după răspunsul ambilor participanți.

**De finalizat:** Joc dezvoltat local. Testarea rundelor între două conturi și activarea publică sunt încă de făcut.

- VBL-PULSE-01 [G] Validarea participantului, ordinii rundei, versiunii și stării active înainte de fiecare răspuns.
- VBL-PULSE-02 [G] Păstrarea răspunsului partenerului inaccesibil până la dezvăluirea permisă.
- VBL-PULSE-03 [G] Dezvăluirea atomică după ambele răspunsuri și gestionarea retryului fără avansare dublă.
- VBL-PULSE-04 [M] Afișarea alegerilor comune și a diferențelor fără scoruri de personalitate sau compatibilitate.
- VBL-PULSE-05 [G] Emiterea evenimentelor confirmate pentru recompense și analiză fără a exporta răspunsuri ascunse.

**Rezultat:**
- Runda oferă un rezultat comun numai după îndeplinirea regulii de dezvăluire.

**Firebase:**
- Serverul păstrează pulse_answers și starea rundei; rezultatele revelate sunt proiectate separat pentru observații.

**Fișiere:**
- functions/conversation.pulse.js
- functions/conversation.service.js
- frontend/home/chat-v2.script.js
- frontend/analysis/revealed-game-events.mjs

## Jocul de descoperire

**Scop:** Folosește preferințele permise pentru o rundă de ghicire cu indicii și rezultat verificat.

**De finalizat:** Joc dezvoltat local. Fluxul complet dintre doi participanți trebuie verificat înainte de activare.

- VBL-GUESS-01 [G] Construirea unui snapshot server din răspunsurile valide și permisiunile de dezvăluire curente.
- VBL-GUESS-02 [G] Ascunderea răspunsului înainte de momentul permis și folosirea vârstei fără publicarea datei nașterii.
- VBL-GUESS-03 [G] Validarea ghicirilor, indiciilor, numărului de încercări și avansării rundei.
- VBL-GUESS-04 [G] Acordarea recompensei și a rezultatului prima încercare sau după indiciu din evenimente server.
- VBL-GUESS-05 [M] Tratarea preferințelor lipsă, retragerii permisiunii și închiderii camerei.

**Rezultat:**
- Jocul dezvăluie numai informația aprobată și înregistrează rezultatul fără a expune documentul privat.

**Firebase:**
- Serverul validează snapshotul Discovery și guess_answers; documentul privat editabil nu este rezultatul jocului.

**Fișiere:**
- functions/conversation.guess.js
- functions/conversation.service.js
- frontend/home/chat-v2.script.js

## Discover Me și informațiile private

**Scop:** Permite completarea a șase răspunsuri personale și alegerea informațiilor care pot fi folosite în joc.

**De finalizat:** Salvarea preferințelor este dezvoltată local. Integrarea cu rundele și dezvăluirea către partener sunt pași separați.

- VBL-DISC-01 [M] Validarea datei nașterii și a vârstei derivate, fără publicarea datei complete.
- VBL-DISC-02 [M] Editarea separată a hobbyului, muzicii, weekendului, locului preferat și băuturii, cu alegeri permise.
- VBL-DISC-03 [G] Salvarea tranzacțională cu revision și mesaj de conflict când două sesiuni editează simultan.
- VBL-DISC-04 [G] Control independent de dezvăluire pentru fiecare dintre cele șase informații.
- VBL-DISC-05 [G] Izolarea sesiunii pe UID și mount și ignorarea răspunsurilor vechi după navigare sau schimbare de cont.
- VBL-DISC-06 [M] Previzualizarea informațiilor permise și tratarea documentelor lipsă sau cu versiune neacceptată.

**Rezultat:**
- Preferințele rămân private, iar jocurile primesc doar o proiecție validată și permisă.

**Firebase:**
- Document private users/{uid}/private/discovery; schemaVersion, revision, answers și enabledFacts. Exportul și ștergerea contului trebuie să includă documentul.

**Fișiere:**
- frontend/discovery/discovery.html
- frontend/discovery/discovery.model.mjs
- frontend/discovery/discovery.script.js
- frontend/discovery/discovery.session.mjs
- frontend/discovery/discovery.style.css
- functions/conversation.guess.js

## Căutarea utilizatorilor

**Scop:** Găsește profiluri publice printr-un index separat de informațiile private.

- VBL-SEARCH-01 [M] Normalizarea numelui și usernameului, debounce și anularea rezultatelor cererilor vechi.
- VBL-SEARCH-02 [G] Excluderea profilurilor restricționate, dezactivate, în ștergere și blocate conform politicii.
- VBL-SEARCH-03 [G] Limitarea căutărilor și a câmpurilor returnate, fără expunerea emailului sau informațiilor private.
- VBL-SEARCH-04 [M] Deschiderea Profilului rezultatului și tratarea unui profil care devine indisponibil.
- VBL-SEARCH-05 [M] Înregistrarea și ștergerea istoricului contului fără partajare între utilizatori.

**Rezultat:**
- Căutarea returnează numai date publice permise și nu interoghează profilul privat complet.

**Firebase:**
- searchPublicProfiles citește public_profile_search; triggerele și backfillul întrețin indexul. search_history_entries are expirare și verificări de utilizator.

**Fișiere:**
- frontend/search/search.script.js
- frontend/search/search.style.css
- functions/people_search.functions.js
- functions/people_search.logic.js

## Profilul și conexiunile

**Scop:** Prezintă identitatea publică, prima impresie, conexiunile și progresul în realizări.

- VBL-PROFILE-01 [M] Separarea profilului propriu de profilul altuia și a comenzilor permise în fiecare context.
- VBL-PROFILE-02 [G] Aplicarea aceleiași politici de vizibilitate și blocare în Profil, Căutare și preview.
- VBL-PROFILE-03 [M] Încărcarea avatarului, usernameului, biografiei, intereselor și primei impresii fără valori demo.
- VBL-PROFILE-04 [M] Afișarea listei conexiunilor și a comenzilor de interacțiune conform stării relației.
- VBL-PROFILE-05 [G] Alimentarea realizărilor din progres verificat și separarea contoarelor legacy editabile de rezultatele server.
- VBL-PROFILE-06 [U] Explicarea statusului declarat de prezență fără a-l confunda cu o sesiune online măsurată.

**Rezultat:**
- Profilul afișat corespunde contextului și regulii de acces a utilizatorului vizitat.

**Firebase:**
- Profilul și conexiunile sunt citite din Firestore; publicarea și căutarea trebuie să respecte vizibilitatea. Rezumatul client nu este sursă autoritativă pentru analiza V2.

**Fișiere:**
- frontend/profil/profil.html
- frontend/profil/profil.script.js
- frontend/profil/profil.style.css
- frontend/profile_identity.runtime.js
- frontend/profile_avatar.runtime.js
- frontend/profile_presence.runtime.js
- frontend/visibility/visibility.html
- frontend/visibility/visibility.script.js
- frontend/visibility/visibility.service.js
- frontend/visibility/visibility.style.css

## Analiză și cele opt centre

**Scop:** Afișează o reprezentare cu Claritate, Continuitate, Ascultare, Reciprocitate, Expresivitate, Ritm, Clarificare și Reflecție.

**De finalizat:** Interfața este dezvoltată local. Cele opt centre nu au încă scoruri de analiză validate.

- VBL-ANALYTICS-01 [G] Validarea contractului schemaVersion 2 și a sursei, a celor opt IDuri și a numărătorilor de acoperire.
- VBL-ANALYTICS-02 [M] Afișarea diferenței dintre lipsă de dovezi, date în colectare și eroare de încărcare.
- VBL-ANALYTICS-03 [M] Selectarea unui centru și afișarea explicației sale fără interpretare psihometrică.
- VBL-ANALYTICS-04 [G] Agregarea per utilizator cu fereastră, proveniență, incertitudine și tratarea contradicțiilor înainte de acceptarea scorurilor.
- VBL-ANALYTICS-05 [M] Adaptarea automată a graficii la viewport, performanță și preferința de mișcare redusă.
- VBL-ANALYTICS-06 [U] Păstrarea controalelor density, glow și speed în mediul de dezvoltare.

**Rezultat:**
- Analytics prezintă numai informația acceptată de contract; lipsa scorului rămâne vizibilă.

**Firebase:**
- Sursa V2 citește acoperire din sesiuni și evenimente confirmate; parseOverview respinge scorurile nevalidate. Cele opt valori sunt în prezent null.

**Fișiere:**
- frontend/analytics/analytics.engine.js
- frontend/analytics/analytics.factual.mjs
- frontend/analytics/analytics.html
- frontend/analytics/analytics.model.mjs
- frontend/analytics/analytics.script.js
- frontend/analytics/analytics.session.mjs
- frontend/analytics/analytics.source.mjs
- frontend/analytics/analytics.style.css
- frontend/analytics/neural/animation.js
- frontend/analytics/neural/config.js
- frontend/analytics/neural/demo.css
- frontend/analytics/neural/demo.js
- frontend/analytics/neural/generate.js
- frontend/analytics/neural/geometry.js
- frontend/analytics/neural/index.html
- frontend/analytics/neural/index.js
- frontend/analytics/neural/materials.js
- frontend/analytics/neural/neural.css
- frontend/analytics/neural/package.json
- frontend/analytics/neural/quality.js
- frontend/analytics/neural/renderer.js
- frontend/analytics/neural/viewport.js
- frontend/analysis/analysis-session.runtime.mjs
- frontend/analysis/contextual-evaluator.mjs
- frontend/analysis/contextual-session.runtime.mjs
- frontend/analysis/dialogue-observations.mjs
- frontend/analysis/local-semantic-evaluator.mjs
- frontend/analysis/revealed-game-events.mjs
- functions/conversation.analysis.js

## Observații și evaluator contextual local

**Scop:** Separă observațiile deterministe de interpretarea contextuală atribuită unor dovezi.

**De finalizat:** Evaluatorul local RO și EN folosește reguli. Validarea pe conversații independente și integrarea modelului sunt încă de făcut.

- VBL-EVAL-01 [G] Construirea oportunităților numai din camera confirmată, cu acordul ambilor participanți.
- VBL-EVAL-02 [G] Atașarea IDurilor dovezilor aceleiași oportunități și eliminarea textului brut din proiecțiile rezultate.
- VBL-EVAL-03 [M] Calcularea observațiilor structurale, alternanței, medianelor și intervalelor fără a le transforma în emoții sau personalitate.
- VBL-EVAL-04 [G] Abstinența evaluatorului când dovezile sunt insuficiente, ambigue sau în afara regulilor RO și EN.
- VBL-EVAL-05 [G] Invalidarea candidaților după editare, ștergere, retragerea consimțământului, închiderea camerei ori schimbarea contului.
- VBL-EVAL-06 [G] Evaluarea independentă pe conversații private annotate RO și EN, cu praguri fixate înainte și analiză a erorilor.

**Rezultat:**
- Fiecare interpretare acceptată trebuie să aibă dovezi și limite explicite; contractele sintetice nu dovedesc calitatea semantică.

**Firebase:**
- Baselineul local RO și EN procesează în memorie mesaje confirmate și evenimente revelate; textul și candidații semantici nu sunt sincronizați în Firestore.

**Fișiere:**
- frontend/analysis/analysis-session.runtime.mjs
- frontend/analysis/contextual-evaluator.mjs
- frontend/analysis/contextual-session.runtime.mjs
- frontend/analysis/dialogue-observations.mjs
- frontend/analysis/local-semantic-evaluator.mjs
- frontend/analysis/revealed-game-events.mjs
- tools/qa/evaluate-contextual-output.mjs
- tools/qa/run-local-contextual-eval.mjs

## Criptarea mesajelor și modelul pe dispozitiv

**Scop:** Definește extensia solicitată pentru mesaje private criptate între participanți și analiză locală.

**De finalizat:** Funcționalitate planificată. Protocolul de criptare, migrarea mesajelor și modelul local trebuie implementate și testate.

- VBL-E2EE-01 [G] Alegerea și validarea protocolului de identitate, chei, prekeys, autentificare reciprocă și forward secrecy.
- VBL-E2EE-02 [G] Definirea formatului criptat pentru trimitere, editare și ștergere fără fallback tăcut la text în clar.
- VBL-E2EE-03 [G] Proiectarea recuperării și a accesului de pe mai multe dispozitive fără a inventa chei recuperabile de server.
- VBL-E2EE-04 [G] Migrarea datelor existente și păstrarea separată a regulilor pentru secretele jocurilor.
- VBL-E2EE-05 [G] Evaluarea modelului local, a memoriei, latenței, licenței și calității înainte de încărcarea sa în aplicație.
- VBL-E2EE-06 [G] Stabilirea unui contract de consimțământ și rezultate locale care să nu permită realizări autoritative falsificate de client.

**Rezultat:**
- Extensia devine implementată numai după un protocol verificat, migrare și probe reale; în prezent este un plan.

**Firebase:**
- Firestore transportă în viitor envelope criptate; în implementarea curentă mesajele V2 conțin încă text în clar. Auth și App Check nu realizează E2EE.

**Fișiere:**

## Realizări și progres

**Scop:** Afișează realizările, pragurile, progresul și evidențierea unui rezultat pe profil.

**De finalizat:** Pagina și reprezentarea vizuală sunt dezvoltate. Calculul și acordarea realizărilor trebuie completate pe baza evenimentelor confirmate de server.

- VBL-ACH-01 [M] Afișarea celor 11 definiții, categoriilor și pragurilor, cu traduceri RO și EN.
- VBL-ACH-02 [M] Calcularea progresului până la următorul prag și gestionarea progresului nul.
- VBL-ACH-03 [M] Afișarea notificării de deblocare o singură dată și alegerea realizării evidențiate în Profil.
- VBL-ACH-04 [G] Migrarea mesajelor, rundelor, timpului și streakului la evenimente eligibile confirmate, fără a încredința totalul clientului.
- VBL-ACH-05 [G] Sincronizarea aceluiași progres în Acasă, Realizări și Profil și invalidarea cacheului pe cont.
- VBL-ACH-06 [U] Separarea criteriilor de activitate de evaluările semantice și psihologice.

**Rezultat:**
- Progresul are definiții explicite și o sursă cunoscută, fără recompense bazate pe scoruri inventate.

**Firebase:**
- Motorul legacy citește și actualizează contoare client; V2 derivă recompense din evenimente server. Cele două surse trebuie diferențiate.

**Fișiere:**
- frontend/achievements/achievements.html
- frontend/achievements/achievements.i18n.js
- frontend/achievements/achievements.model.js
- frontend/achievements/achievements.script.js
- frontend/achievements/achievements.style.css
- frontend/themes/achievement_definitions.js
- frontend/themes/achievement_engine.script.js
- functions/conversation.rewards.js

## Jurnalul personal

**Scop:** Oferă promptul zilnic, reflecția personală, o reprezentare vizuală și arhiva utilizatorului.

- VBL-JOURNAL-01 [M] Încărcarea promptului din cache și backend, cu fallback explicit și izolare pe cont.
- VBL-JOURNAL-02 [M] Validarea textului introdus și trecerea între introducere, procesare, rezultat și arhivă.
- VBL-JOURNAL-03 [G] Documentarea datelor trimise la analyzeVibe și a erorilor de configurare sau răspuns înainte de a afirma funcționarea integrării.
- VBL-JOURNAL-04 [M] Salvarea și ștergerea unei intrări proprii, inclusiv imaginea și reflecția asociată.
- VBL-JOURNAL-05 [M] Sanitizarea textelor și imaginilor înainte de afișare și eliberarea listenerelor și animațiilor.

**Rezultat:**
- Utilizatorul poate consulta propriul jurnal; o integrare indisponibilă produce o stare explicată.

**Firebase:**
- getDailyPrompt și analyzeVibe sunt apelurile backend existente; user_journal păstrează istoricul. Existența apelului nu dovedește disponibilitatea unui furnizor AI.

**Fișiere:**
- frontend/vibe_journal/vibe_journal.html
- frontend/vibe_journal/vibe_journal.script.js
- frontend/vibe_journal/vibe_journal.style.css
- functions/index.js

## Premium și accesul la beneficii

**Scop:** Prezintă planurile și beneficiile și reflectă drepturile de abonament confirmate de backend.

**De finalizat:** Interfața Premium este dezvoltată. Cumpărăturile rămân dezactivate până la finalizarea testelor Stripe Sandbox.

- VBL-PREMIUM-01 [U] Prezentarea planului gratuit și Premium fără promisiuni pentru beneficii neimplementate.
- VBL-PREMIUM-02 [G] Citirea drepturilor din entitlement server, fără acordarea Premium printr-un câmp client.
- VBL-PREMIUM-03 [G] Blocarea achiziției când Sandboxul, testerul sau configurația necesară nu sunt valide.
- VBL-PREMIUM-04 [G] Validarea URLurilor pentru Checkout, portal și facturi înainte de navigare externă.
- VBL-PREMIUM-05 [G] Procesarea idempotentă a evenimentelor Stripe și tratarea anulării, erorilor, rambursării și disputelor.
- VBL-PREMIUM-06 [M] Păstrarea separată a activării comerciale de validarea tehnică Sandbox.

**Rezultat:**
- Ecranul reflectă drepturile reale; achizițiile comerciale rămân neactivate.

**Firebase:**
- subscription_entitlements și billing_transactions sunt proiecții server. Checkout și portalul sunt Stripe Sandbox, cu verificări de tester și configurare.

**Fișiere:**
- frontend/premium/premium.html
- frontend/premium/premium.script.js
- frontend/premium/premium.style.css
- frontend/billing/billing.client.js
- frontend/billing/billing.config.js
- frontend/billing/billing.logic.js
- frontend/billing/billing.navigation.js
- frontend/billing/billing.state.js
- frontend/billing/billing.style.css
- frontend/billing/billing.ui.js
- functions/billing.config.js
- functions/billing.environments.js
- functions/billing.functions.js
- functions/billing.logic.js
- functions/billing.webhook.js

## Live Vibe Feed și comunitatea

**Scop:** Afișează și administrează conținutul comunității, comentariile, reacțiile și raportările.

- VBL-FEED-01 [M] Publicarea unui mesaj și afișarea identității sau anonimatului conform opțiunii permise.
- VBL-FEED-02 [G] Validarea lungimii, a câmpurilor, a autorului și sanitizarea conținutului pentru prevenirea XSS.
- VBL-FEED-03 [M] Citirea paginată, comentariile, reacțiile și ștergerea conținutului propriu.
- VBL-FEED-04 [G] Raportarea, blocarea și moderarea fără a da clientului drept de modificare asupra oricărui conținut.
- VBL-FEED-05 [G] Separarea plasamentelor publicitare eligibile de conversație, jurnal, analiză și informația privată.
- VBL-FEED-06 [M] Tratarea postărilor indisponibile și a listenerelor după închiderea panoului.

**Rezultat:**
- Fluxul comunității este distinct de datele conversației private și are o politică explicită de moderare.

**Firebase:**
- Datele comunității sunt păstrate în live_feed. Rapoartele folosesc live_feed_reports, iar reacțiile și comentariile sunt legate de postare.

**Fișiere:**
- frontend/app_feed/app_feed.html
- frontend/app_feed/app_feed.script.js
- frontend/app_feed/app_feed.style.css
- frontend/community/community.html
- frontend/community/community.policy.mjs
- frontend/community/community.runtime.mjs
- frontend/community/community.script.js
- frontend/community/community.style.css
- frontend/ads/adsense.config.mjs
- frontend/ads/adsense.policy.mjs
- frontend/ads/adsense.slot.mjs
- frontend/ads/adsense.style.css
- frontend/ads/google_consent.runtime.mjs

## Editarea profilului

**Scop:** Editează prezentarea publică și arată o previzualizare a profilului.

- VBL-EDIT-01 [M] Validarea separată a numelui, usernameului, biografiei, websiteului, genului și a maximum trei interese.
- VBL-EDIT-02 [M] Editarea primei impresii și a motto-ului și calcularea indicatorului de completare din câmpurile existente.
- VBL-EDIT-03 [G] Verificarea unicității usernameului și tratarea conflictelor fără pierderea identității.
- VBL-EDIT-04 [M] Încărcarea avatarului cu limite de fișier și fallback sigur când imaginea lipsește.
- VBL-EDIT-05 [M] Salvarea modificărilor cu feedback real și actualizarea Profilului și a barei principale.

**Rezultat:**
- Profilul public reflectă câmpurile valide salvate și nu expune informația privată Discover Me.

**Firebase:**
- Firestore păstrează câmpurile profilului; usernameul canonical și indexurile sunt gestionate prin ensureProfileUsername și sincronizarea profilului public.

**Fișiere:**
- frontend/profile_content/profile_content.html
- frontend/profile_content/profile_content.script.js
- frontend/profile_content/profile_content.style.css
- frontend/profile_identity.runtime.js
- frontend/profile_avatar.runtime.js

## Vizibilitatea profilului

**Scop:** Aplică modul restricționat profilului și destinațiilor care îl pot expune.

- VBL-VIS-01 [M] Citirea și salvarea controlului Restricted Profile Mode pentru contul activ.
- VBL-VIS-02 [G] Aplicarea protecției în Profil, Căutare, conexiuni și previzualizări, inclusiv după schimbarea preferinței.
- VBL-VIS-03 [M] Explicarea efectului opțiunii și revenirea la starea confirmată când salvarea eșuează.
- VBL-VIS-04 [G] Verificarea accesului cu două conturi și la nivel de reguli, nu numai prin ascunderea elementelor UI.

**Rezultat:**
- Un profil restricționat nu continuă să fie expus printr-o altă pagină a aplicației.

**Firebase:**
- Serviciul visibility.service.js normalizează preferința; Firestore și indexul public trebuie să aplice aceeași regulă de acces.

**Fișiere:**
- frontend/visibility/visibility.html
- frontend/visibility/visibility.script.js
- frontend/visibility/visibility.service.js
- frontend/visibility/visibility.style.css

## Avatarul

**Scop:** Compune avatarul din piele, păr, față, ținută, accesorii și fundal.

- VBL-AVATAR-01 [U] Selectarea fiecărei categorii și previzualizarea combinației curente.
- VBL-AVATAR-02 [M] Generarea aleatorie și resetarea fără modificarea altor câmpuri ale profilului.
- VBL-AVATAR-03 [M] Salvarea compoziției pentru UIDul curent și încărcarea ei la redeschidere.
- VBL-AVATAR-04 [M] Actualizarea avatarului în Profil, bara principală și editor fără cache între conturi.

**Rezultat:**
- Aceeași compoziție de avatar este afișată în toate locurile care prezintă utilizatorul.

**Firebase:**
- Compoziția se leagă de datele profilului; imaginile și fallbackurile sunt consumate de runtimeul comun de avatar.

**Fișiere:**
- frontend/avatar/avatar.html
- frontend/avatar/avatar.script.js
- frontend/avatar/avatar.style.css
- frontend/profile_avatar.runtime.js

## Conținutul salvat

**Scop:** Organizează materialele media, linkurile și stickerele păstrate de utilizator.

- VBL-SAVED-01 [M] Filtrarea separată pe Media, Links și Stickers și pe fotografii sau videoclipuri.
- VBL-SAVED-02 [M] Ordonarea și încărcarea elementelor proprii cu stări goale explicate.
- VBL-SAVED-03 [G] Validarea URLurilor și a surselor media înainte de preview sau deschidere.
- VBL-SAVED-04 [M] Eliminarea unui element și actualizarea listei fără a modifica elementele altui utilizator.

**Rezultat:**
- Conținutul salvat poate fi regăsit pe categorii și aparține numai contului activ.

**Firebase:**
- saved_items este filtrată după uid și tip; indexurile compuse includ timestamp descendent și opțional mediaType.

**Fișiere:**
- frontend/saved_content/saved_content.html
- frontend/saved_content/saved_content.script.js
- frontend/saved_content/saved_content.style.css

## Preferințele de notificare

**Scop:** Configurează mesajele, interacțiunile, conexiunile, timpul și actualizările aplicației.

- VBL-NOTIF-01 [M] Salvarea independentă a categoriilor de notificări și reîncărcarea opțiunilor contului.
- VBL-NOTIF-02 [G] Solicitarea permisiunii browserului numai după o acțiune explicită și tratarea stării denied.
- VBL-NOTIF-03 [G] Înregistrarea și eliminarea endpointului push legat de utilizator și service worker.
- VBL-NOTIF-04 [M] Separarea notificărilor opționale de evenimentele esențiale de securitate și cont.
- VBL-NOTIF-05 [G] Dezabonarea runtimeului și resetarea stării la logout sau schimbare de cont.

**Rezultat:**
- Preferința utilizatorului, permisiunea browserului și canalul push au stări distincte și coerente.

**Firebase:**
- Preferințele contului se salvează în Firestore; permisiunea browserului și înregistrarea endpointului push sunt condiții separate.

**Fișiere:**
- frontend/notifications/notifications.html
- frontend/notifications/notifications.script.js
- frontend/notifications/notifications.style.css
- frontend/notifications/notification_runtime.script.js
- frontend/notifications/notification_runtime.style.css
- frontend/firebase-messaging-sw.js

## Emoțiile preferate

**Scop:** Permite selectarea unor preferințe emoționale declarate de utilizator.

- VBL-EMOT-01 [U] Selectarea și deselectarea opțiunilor disponibile și comanda de golire.
- VBL-EMOT-02 [M] Salvarea și încărcarea alegerilor cu feedback pentru erori.
- VBL-EMOT-03 [G] Separarea auto-declarării de inferențele analizei și de premiile autoritative.

**Rezultat:**
- Preferințele exprimă alegerea utilizatorului, fără a fi prezentate ca evaluare a conversației.

**Firebase:**
- Preferințele sunt date editabile ale contului; nu constituie observații ale evaluatorului contextual.

**Fișiere:**
- frontend/preferred_emotions/preferred_emotions.html
- frontend/preferred_emotions/preferred_emotions.script.js
- frontend/preferred_emotions/preferred_emotions.style.css

## Țara și regiunea

**Scop:** Gestionează preferința geografică printr-o listă cu căutare.

- VBL-REGION-01 [U] Căutarea și selectarea țării sau regiunii din lista disponibil.
- VBL-REGION-02 [M] Persistarea valorii normalizate și încărcarea selecției anterioare.
- VBL-REGION-03 [U] Explicarea caracterului declarat și evitarea accesului GPS implicit.

**Rezultat:**
- Aplicația păstrează alegerea de regiune fără a inventa o poziție fizică.

**Firebase:**
- Preferința este asociată contului; alegerea țării nu este o localizare GPS confirmată.

**Fișiere:**
- frontend/country_region/country_region.html
- frontend/country_region/country_region.script.js
- frontend/country_region/country_region.style.css

## Managementul timpului și limita zilnică

**Scop:** Prezintă utilizarea aplicației și permite stabilirea unei limite zilnice.

- VBL-TIME-01 [M] Înregistrarea intervalelor de utilizare cu pauză și reluare la schimbarea vizibilității documentului.
- VBL-TIME-02 [M] Afișarea totalului și a graficului săptămânal din istoricul real al contului.
- VBL-TIME-03 [M] Configurarea limitei zilnice, inclusiv starea Off, și aplicarea avertizării conform politicii.
- VBL-TIME-04 [G] Prevenirea contabilizării duble între file și la retry și separarea de timpul recompensat în conversație.

**Rezultat:**
- Utilizarea și limita zilnică sunt inteligibile și nu modifică arbitrar soldul conversațiilor.

**Firebase:**
- usageHistory și preferințele de limită țin de utilizare; soldul Time Bank al conversației V2 este separat și calculat de server.

**Fișiere:**
- frontend/time_management/time_management.html
- frontend/time_management/time_management.script.js
- frontend/time_management/time_management.style.css
- frontend/time_management/time_tracker.script.js
- frontend/daily_limit/daily_limit.html
- frontend/daily_limit/daily_limit.script.js
- frontend/daily_limit/daily_limit.style.css

## Limba

**Scop:** Selectează limba interfeței și aplică dicționarele comune.

- VBL-LANG-01 [U] Căutarea și alegerea limbii și afișarea selecției actuale.
- VBL-LANG-02 [M] Traducerea textelor statice și dinamice, a placeholderelor și etichetelor accesibile.
- VBL-LANG-03 [M] Persistarea limbii pe cont și sincronizarea după navigare sau schimbarea sesiunii.
- VBL-LANG-04 [U] Identificarea cheilor lipsă și păstrarea unui fallback lizibil.

**Rezultat:**
- Schimbarea limbii se aplică tuturor componentelor care folosesc managerul comun.

**Firebase:**
- Preferința contului și cacheul local sunt încărcate de managerul de limbă; dicționarele nu necesită o interogare Firebase per text.

**Fișiere:**
- frontend/language/language.html
- frontend/language/language.script.js
- frontend/language/language.style.css
- frontend/themes/language_manager.script.js

## Moneda

**Scop:** Păstrează moneda preferată pentru afișare.

- VBL-CURR-01 [U] Căutarea și selectarea codului de monedă și a etichetei sale.
- VBL-CURR-02 [M] Persistarea preferinței și formatarea valorilor folosind codul valid.
- VBL-CURR-03 [G] Separarea preferinței de afișare de moneda tranzacției și evitarea unei conversii fără sursă verificată.

**Rezultat:**
- Valuta afișată și valuta facturii rămân identificabile.

**Firebase:**
- Preferința UI nu modifică valuta facturilor sau prețurilor validate de Stripe.

**Fișiere:**
- frontend/currency/currency.html
- frontend/currency/currency.script.js
- frontend/currency/currency.style.css
- frontend/billing/billing.logic.js

## Conținutul explicit

**Scop:** Configurează estomparea previewurilor și ascunderea materialelor sensibile.

- VBL-EXPLICIT-01 [M] Citirea și salvarea opțiunilor Blur Previews și Hide Sensitive Media.
- VBL-EXPLICIT-02 [M] Aplicarea preferințelor în locurile care afișează conținut etichetat și revenirea la valorile implicite.
- VBL-EXPLICIT-03 [G] Definirea sursei etichetei de conținut sensibil înainte de a afirma filtrare automată completă.

**Rezultat:**
- Utilizatorul controlează afișarea conținutului deja clasificat, cu limita mecanismului explicată.

**Firebase:**
- Preferințele contului sunt separate de clasificarea și moderarea conținutului; un toggle nu este un detector de conținut.

**Fișiere:**
- frontend/explicit_content/explicit_content.html
- frontend/explicit_content/explicit_content.script.js
- frontend/explicit_content/explicit_content.style.css

## Accesibilitatea și tema

**Scop:** Configurează tema, dimensiunea textului, contrastul, mișcarea, focusul și anunțurile.

- VBL-ACCESS-01 [M] Aplicarea Light și Dark și a dimensiunii textului în shell, pagini și dialoguri.
- VBL-ACCESS-02 [M] Aplicarea contrastului ridicat și a indicatorului de focus fără a ascunde conținutul.
- VBL-ACCESS-03 [M] Aplicarea Reduce Motion în avatar, proverb, jurnal și reprezentarea neurală.
- VBL-ACCESS-04 [M] Gestionarea anunțurilor pentru tehnologii asistive și a revenirii la valorile implicite.
- VBL-ACCESS-05 [M] Verificarea tastaturii, ordinii focusului și a dialogurilor la zoom și pe viewport mic.

**Rezultat:**
- Preferințele sunt coerente între module și pot fi folosite fără mouse.

**Firebase:**
- Managerul normalizează și persistă preferințele contului; cacheul local accelerează afișarea și nu confirmă singur salvarea server.

**Fișiere:**
- frontend/accessibility/accessibility.html
- frontend/accessibility/accessibility.script.js
- frontend/accessibility/accessibility.style.css
- frontend/themes/theme_manager.script.js

## Securitatea contului

**Scop:** Prezintă un centru comun pentru starea de protecție și pașii de securizare.

- VBL-SECCTR-01 [M] Afișarea verificărilor disponibile și a recomandărilor derivate din datele reale ale contului.
- VBL-SECCTR-02 [M] Navigarea la parolă, verificare în doi pași, dispozitive și recuperare.
- VBL-SECCTR-03 [G] Diferențierea contului invitat, a erorii backend și a protecției confirmate.
- VBL-SECCTR-04 [M] Reîmprospătarea stării după o acțiune de securitate fără a afișa succes anticipat.

**Rezultat:**
- Utilizatorul vede ce este verificat și ce acțiune poate face în continuare.

**Firebase:**
- Datele se leagă de Auth, securitatea sesiunii, verificările și paginile avansate; un indicator vizual nu substituie răspunsul backend.

**Fișiere:**
- frontend/account_security/account_security.html
- frontend/account_security/account_security.script.js
- frontend/account_security/account_security.style.css
- frontend/security_alerts.bootstrap.js

## Termeni și condiții

**Scop:** Afișează pagina pentru condițiile de utilizare.

**De finalizat:** Pagină de test. Textul final trebuie redactat înainte de publicare.

- VBL-TERMS-01 [U] Păstrarea navigării, structurii și traducerilor paginii de test.
- VBL-TERMS-02 [M] Inventarierea comportamentului real al aplicației relevant pentru condițiile de utilizare.
- VBL-TERMS-03 [G] Înlocuirea conținutului de test cu un text final potrivit datelor și integrărilor efective.
- VBL-TERMS-04 [M] Verificarea versiunii și a eventualei confirmări a utilizatorului înainte de publicarea finală.

**Rezultat:**
- Pagina este accesibilă, iar starea de test rămâne explicită până la finalizare.

**Firebase:**
- Pagina informativă nu dovedește existența unui registru de consimțământ sau conformitatea unei integrări externe.

**Fișiere:**
- frontend/terms_and_conditions/terms_and_conditions.html
- frontend/terms_and_conditions/terms_and_conditions.script.js
- frontend/terms_and_conditions/terms_and_conditions.style.css
- frontend/legal_center/legal_center.html
- frontend/legal_center/legal_center.script.js
- frontend/legal_center/legal_center.style.css

## Politica de confidențialitate

**Scop:** Afișează pagina pentru prelucrarea și drepturile asupra datelor.

**De finalizat:** Pagină de test. Textul final trebuie să descrie datele și prelucrarea lor în versiunea publicată.

- VBL-PRIVACY-01 [U] Păstrarea navigării, structurii și traducerilor paginii de test.
- VBL-PRIVACY-02 [M] Inventarierea comportamentului real al aplicației relevant pentru prelucrarea și drepturile asupra datelor.
- VBL-PRIVACY-03 [G] Înlocuirea conținutului de test cu un text final potrivit datelor și integrărilor efective.
- VBL-PRIVACY-04 [M] Verificarea versiunii și a eventualei confirmări a utilizatorului înainte de publicarea finală.

**Rezultat:**
- Pagina este accesibilă, iar starea de test rămâne explicită până la finalizare.

**Firebase:**
- Pagina informativă nu dovedește existența unui registru de consimțământ sau conformitatea unei integrări externe.

**Fișiere:**
- frontend/privacy_policy/privacy_policy.html
- frontend/privacy_policy/privacy_policy.script.js
- frontend/privacy_policy/privacy_policy.style.css
- frontend/legal_center/legal_center.html
- frontend/legal_center/legal_center.script.js
- frontend/legal_center/legal_center.style.css

## Politica cookies

**Scop:** Afișează pagina pentru stocarea locală și consimțământul.

**De finalizat:** Pagină de test. Textul final trebuie corelat cu mecanismele de consimțământ ale aplicației.

- VBL-COOKIES-01 [U] Păstrarea navigării, structurii și traducerilor paginii de test.
- VBL-COOKIES-02 [M] Inventarierea comportamentului real al aplicației relevant pentru stocarea locală și consimțământul.
- VBL-COOKIES-03 [G] Înlocuirea conținutului de test cu un text final potrivit datelor și integrărilor efective.
- VBL-COOKIES-04 [M] Verificarea versiunii și a eventualei confirmări a utilizatorului înainte de publicarea finală.

**Rezultat:**
- Pagina este accesibilă, iar starea de test rămâne explicită până la finalizare.

**Firebase:**
- Pagina informativă nu dovedește existența unui registru de consimțământ sau conformitatea unei integrări externe.

**Fișiere:**
- frontend/cookies_policy/cookies_policy.html
- frontend/cookies_policy/cookies_policy.script.js
- frontend/cookies_policy/cookies_policy.style.css
- frontend/legal_center/legal_center.html
- frontend/legal_center/legal_center.script.js
- frontend/legal_center/legal_center.style.css

## Centrul de siguranță

**Scop:** Prezintă ghiduri, limitele interacțiunilor și accesul la raportare și blocare.

- VBL-SAFE-01 [U] Organizarea ghidurilor și a situațiilor descrise fără informații personale reale.
- VBL-SAFE-02 [M] Navigarea către raportarea unei probleme și administrarea utilizatorilor blocați.
- VBL-SAFE-03 [G] Separarea recomandărilor informative de o acțiune efectivă de moderare.

**Rezultat:**
- Ghidurile conduc către controalele aplicabile și nu promit o intervenție care nu există.

**Firebase:**
- Conținutul ghidurilor este local; operațiile efective de raportare și blocare au date și reguli proprii.

**Fișiere:**
- frontend/safety_center/safety_center.html
- frontend/safety_center/safety_center.script.js
- frontend/safety_center/safety_center.style.css

## Utilizatorii blocați

**Scop:** Administrează lista persoanelor care nu trebuie să poată interacționa în contexte interzise.

- VBL-BLOCK-01 [M] Citirea listei și afișarea profilurilor disponibile cu fallback pentru conturile șterse.
- VBL-BLOCK-02 [G] Aplicarea blocării în căutare, profil și matching V2 în ambele direcții.
- VBL-BLOCK-03 [M] Deblocarea cu confirmare și revenirea la starea server dacă operația eșuează.
- VBL-BLOCK-04 [G] Verificarea cu două conturi, inclusiv un partener aflat deja în așteptare.

**Rezultat:**
- Blocarea influențează interacțiunea efectivă, nu numai afișarea listei.

**Firebase:**
- Lista de blocări a contului este citită de UI și trebuie verificată de matching și de politica profilului.

**Fișiere:**
- frontend/blocked_users/blocked_users.html
- frontend/blocked_users/blocked_users.script.js
- frontend/blocked_users/blocked_users.style.css
- frontend/visibility/visibility.html
- frontend/visibility/visibility.script.js
- frontend/visibility/visibility.service.js
- frontend/visibility/visibility.style.css
- functions/conversation.service.js

## Informații despre aplicație și verificări

**Scop:** Oferă informațiile despre aplicație, legăturile externe și versiunea afișată.

- VBL-ABOUT-01 [U] Afișarea numelui, informațiilor și legăturilor disponibile în pagina despre aplicație.
- VBL-ABOUT-02 [M] Verificarea destinațiilor externe și evitarea identificării unei legături de test ca serviciu activ.
- VBL-ABOUT-03 [M] Legarea versiunii afișate de un build verificabil și documentarea testelor relevante.

**Rezultat:**
- Utilizatorul poate identifica aplicația și versiunea demonstrată.

**Firebase:**
- Datele locale de versiune nu confirmă singure ce build este publicat în Hosting.

**Fișiere:**
- frontend/about_app/about_app.html
- frontend/about_app/about_app.script.js
- frontend/about_app/about_app.style.css
- frontend/app_updates/app_updates.html
- frontend/app_updates/app_updates.script.js
- frontend/app_updates/app_updates.style.css

## Distribuirea aplicației și codul QR

**Scop:** Oferă copiere, distribuire și reprezentarea QR a unei legături.

- VBL-SHARE-01 [M] Copierea și distribuirea prin APIul disponibil, cu fallback la lipsa permisiunii.
- VBL-SHARE-02 [G] Validarea domeniului și a rutei invitației sau profilului înainte de generarea QRului.
- VBL-SHARE-03 [M] Generarea QRului și aplicarea temei fără a include email sau identificatori privați.
- VBL-SHARE-04 [U] Afișarea rezultatului copiat numai după confirmarea operației browserului.

**Rezultat:**
- Legătura distribuită deschide o destinație reală și conține numai date permise.

**Firebase:**
- share_events poate consemna evenimente; URLul de profil construit local trebuie verificat față de domeniul și rutele publicate.

**Fișiere:**
- frontend/share_app/share_app.html
- frontend/share_app/share_app.script.js
- frontend/share_app/share_app.style.css
- frontend/qr/qr.html
- frontend/qr/qr.script.js
- frontend/qr/qr.style.css

## Actualizările aplicației

**Scop:** Prezintă versiunea și informațiile de actualizare disponibile.

- VBL-UPDATES-01 [U] Afișarea informațiilor de versiune și a stării celei mai recente actualizări.
- VBL-UPDATES-02 [M] Reîmprospătarea sigură a paginii și verificarea fișierelor servite când există o versiune nouă.
- VBL-UPDATES-03 [M] Tratarea diferenței dintre datele locale afișate și versiunea publicată.

**Rezultat:**
- Informația despre actualizare este legată de livrarea reală a aplicației web.

**Firebase:**
- Hosting livrează fișierele și controlează cacheul; pagina nu instalează automat un produs nativ.

**Fișiere:**
- frontend/app_updates/app_updates.html
- frontend/app_updates/app_updates.script.js
- frontend/app_updates/app_updates.style.css

## Raportarea unei probleme

**Scop:** Colectează categoria, frecvența, descrierea și capturile opționale ale unei probleme.

- VBL-REPORT-01 [M] Validarea categoriei, frecvenței și a descrierii de maximum 2000 de caractere.
- VBL-REPORT-02 [M] Acceptarea a maximum trei capturi de maximum 5 MB fiecare și respingerea formatelor nepermise.
- VBL-REPORT-03 [G] Obținerea acordului pentru informațiile tehnice și evitarea secretelor și a textelor private în raport.
- VBL-REPORT-04 [G] Legarea raportului de autor și protejarea datelor de citirea altor utilizatori.
- VBL-REPORT-05 [M] Afișarea stării trimis, în curs sau eroare din rezultatul efectiv al operației.

**Rezultat:**
- Problema este înregistrată cu informația necesară și fără expunere accidentală de date private.

**Firebase:**
- support_reports păstrează raportul; atașamentele și datele tehnice trebuie limitate și protejate în serviciul efectiv folosit.

**Fișiere:**
- frontend/report_issue/report_issue.html
- frontend/report_issue/report_issue.script.js
- frontend/report_issue/report_issue.style.css

## Întrebări și răspunsuri

**Scop:** Oferă căutare în întrebările generale, recente și ale comunității.

- VBL-FAQ-01 [U] Căutarea și filtrarea întrebărilor pe categoriile disponibile.
- VBL-FAQ-02 [G] Validarea unei întrebări noi și restricționarea publicării răspunsurilor administrative.
- VBL-FAQ-03 [M] Notificarea autorului după un răspuns publicat și prevenirea notificărilor duplicate.
- VBL-FAQ-04 [M] Tratarea listei goale, încărcării și erorii fără răspunsuri fictive.

**Rezultat:**
- Întrebările și răspunsurile pot fi urmărite până la operația care le-a creat sau publicat.

**Firebase:**
- addFAQQuestion și publishFAQAnswerNotification sunt operațiile backend de întrebare și notificare a răspunsului.

**Fișiere:**
- frontend/faq/faq.html
- frontend/faq/faq.script.js
- frontend/faq/faq.style.css
- functions/index.js

## Activitatea ta

**Scop:** Prezintă evenimentele și conținutul relevant pentru contul curent.

- VBL-ACT-01 [M] Afișarea și filtrarea activității, inclusiv opțiunile pentru toate sau cele salvate.
- VBL-ACT-02 [G] Restrângerea interogărilor la cont și la tipurile de evenimente permise.
- VBL-ACT-03 [M] Deschiderea conținutului asociat și tratarea unei destinații șterse sau restricționate.
- VBL-ACT-04 [G] Includerea istoricului propriu în politica de export și ștergere a contului.

**Rezultat:**
- Istoricul reflectă activitatea disponibilă a utilizatorului fără acces la evenimentele altor conturi.

**Firebase:**
- users/{uid}/activity_logs și colecțiile proprii sunt sursele observate; istoricul de activitate este separat de securitatea loginurilor.

**Fișiere:**
- frontend/activity_log/activity_log.html
- frontend/activity_log/activity_log.script.js
- frontend/activity_log/activity_log.style.css

## Adăugarea gestionarea și deconectarea contului

**Scop:** Oferă accesul la conectare, înregistrare și ieșirea din sesiunea curentă.

- VBL-ACCOUNTS-01 [M] Navigarea către conectarea sau crearea unui cont și explicarea efectului asupra sesiunii active.
- VBL-ACCOUNTS-02 [G] Închiderea sesiunii și a runtimeurilor, listenerelor și cacheurilor legate de UID.
- VBL-ACCOUNTS-03 [G] Revalidarea accesului după schimbarea contului, inclusiv în sertare și pagini care erau deja deschise.
- VBL-ACCOUNTS-04 [M] Documentarea diferenței dintre o asociere de conturi și un mecanism complet de schimbare a identității.

**Rezultat:**
- Operațiile asupra contului nu păstrează accesul la datele sesiunii anterioare.

**Firebase:**
- Auth gestionează sesiunea; users/{uid}/linked_accounts este o asociere de date, nu dovada că există autentificare multiplă simultană.

**Fișiere:**
- frontend/add_account/add_account.html
- frontend/add_account/add_account.script.js
- frontend/add_account/add_account.style.css
- frontend/sign_out/sign_out.html
- frontend/sign_out/sign_out.script.js
- frontend/sign_out/sign_out.style.css
- frontend/app/app.html
- frontend/app/app.script.js
- frontend/app/app.style.css

## Permisiunile dispozitivului

**Scop:** Afișează comenzile pentru cameră, microfon și geolocalizare.

- VBL-PERMS-01 [M] Citirea stării permis, refuzat sau necunoscut pentru fiecare resursă suportată.
- VBL-PERMS-02 [G] Solicitarea accesului numai din acțiunea explicită și oprirea streamurilor după verificare.
- VBL-PERMS-03 [M] Tratarea lipsei suportului, a refuzului și a schimbării permisiunii.
- VBL-PERMS-04 [G] Separarea permisiunii dispozitivului de politica de stocare Firebase și de funcția de produs care o folosește.

**Rezultat:**
- Interfața descrie corect permisiunea browserului fără a activa implicit o resursă.

**Firebase:**
- Permisiunile aparțin browserului. Etichetele despre apeluri, voce și hartă nu dovedesc existența acestor funcții complete.

**Fișiere:**
- frontend/app_permissions/app_permission.script.js
- frontend/app_permissions/app_permissions.html
- frontend/app_permissions/app_permissions.style.css

## Setările avansate și categoriile

**Scop:** Organizează cele șase categorii și navigarea către subpaginile individuale.

- VBL-ADV-01 [U] Deschiderea separată a Contact Information, Password and Security și Account Ownership.
- VBL-ADV-02 [U] Deschiderea separată a Ads Preferences, Information and Permissions și Payments and Subscriptions.
- VBL-ADV-03 [M] Gestionarea revenirii, focusului și demontării subpaginii fără listener dublu.
- VBL-ADV-04 [U] Identificarea subpaginilor de test și evitarea prezentării unui placeholder drept funcție terminată.

**Rezultat:**
- Orice subpagină are o destinație identificabilă și o stare explicită.

**Firebase:**
- Controllerul de navigare este local; fiecare subpagină are propriile apeluri și drepturi Firebase.

**Fișiere:**
- frontend/advanced_settings/advanced_settings.html
- frontend/advanced_settings/advanced_settings.script.js
- frontend/advanced_settings/advanced_settings.style.css
- frontend/advanced_settings/advanced_settings_placeholder.script.js

## Contact Information și emailul

**Scop:** Administrează emailul și salvarea contului invitat. Categoria are în prezent o singură intrare funcțională Email Address.

- VBL-CONTACT-01 [M] Afișarea adresei și stării de verificare numai pentru utilizatorul autentificat.
- VBL-CONTACT-02 [G] Conversia contului invitat cu email și parolă, păstrând UIDul și alegerea numelui public.
- VBL-CONTACT-03 [G] Schimbarea emailului după reautentificare și verificarea noului email prin link.
- VBL-CONTACT-04 [G] Reluarea sesiunii de schimbare cu token de unică folosință, expirare și verificări de utilizator.
- VBL-CONTACT-05 [M] Retrimiterea verificării, reîncărcarea statusului și tratarea linkului expirat sau consumat.
- VBL-CONTACT-06 [U] Eliminarea promisiunii unei subpagini de telefon dacă ea nu există în categoria curentă.

**Rezultat:**
- Emailul schimbat este confirmat de Auth, iar fluxul invitat păstrează datele contului.

**Firebase:**
- Auth furnizează emailul și starea verificată; prepareEmailChangeResume, resumeEmailChangeSession și getEmailChangeStatus gestionează reluarea securizată.

**Fișiere:**
- frontend/advanced_settings/contact_information/contact_information.html
- frontend/advanced_settings/contact_information/contact_information.script.js
- frontend/advanced_settings/contact_information/contact_information.style.css
- frontend/advanced_settings/contact_information/email_address/email_address.html
- frontend/advanced_settings/contact_information/email_address/email_address.script.js
- frontend/advanced_settings/contact_information/email_address/email_address.style.css
- functions/index.js

## Password and Security și schimbarea parolei

**Scop:** Prezintă cele opt opțiuni de securitate și actualizează parola unui cont eligibil.

- VBL-PASS-01 [U] Navigarea distinctă către Parolă, Login Activity, Security Alerts, Security Checkup, Trusted Devices, Two Step, Recovery Methods și Recovery Contacts.
- VBL-PASS-02 [G] Validarea parolei curente, noii parole și confirmării înainte de updatePassword.
- VBL-PASS-03 [G] Tratarea reautentificării suplimentare și a provocării MFA când contul o cere.
- VBL-PASS-04 [M] Trimiterea resetării prin email fără succes afișat înainte de confirmarea operației.
- VBL-PASS-05 [M] Afișarea stării invitat sau furnizor necompatibil și direcționarea către opțiunea potrivită.

**Rezultat:**
- Parola este schimbată printr-un flux Auth autorizat și verificat, nu prin salvarea unui câmp Firestore.

**Firebase:**
- Firebase Auth efectuează reautentificarea, updatePassword și resetarea prin email; invitatul trebuie întâi să salveze contul.

**Fișiere:**
- frontend/advanced_settings/password_security/password_security.html
- frontend/advanced_settings/password_security/password_security.script.js
- frontend/advanced_settings/password_security/password_security.style.css
- frontend/advanced_settings/password_security/change_password/change_password.html
- frontend/advanced_settings/password_security/change_password/change_password.script.js
- frontend/advanced_settings/password_security/change_password/change_password.style.css

## Login Activity

**Scop:** Prezintă sesiunile recente și permite revocarea uneia sau a celorlalte sesiuni.

- VBL-LOGINACT-01 [M] Afișarea sesiunii curente și a istoricului cu informațiile realmente disponibile.
- VBL-LOGINACT-02 [G] Crearea și închiderea unei intrări de sesiune fără duplicare la reîncărcare.
- VBL-LOGINACT-03 [G] Revocarea unei sesiuni sau a celorlalte după confirmarea de securitate necesară.
- VBL-LOGINACT-04 [G] Reconcilierea sesiunii browserului după revocare și evitarea datelor fabricate despre locație.
- VBL-LOGINACT-05 [M] Tratarea erorilor și a paginării istoricului fără afișarea datelor unui alt UID.

**Rezultat:**
- Utilizatorul poate identifica și revoca sesiunile confirmate de server.

**Firebase:**
- user_login_activity/{uid}/login_session_entries; ensure, close, get și revoke sunt operații server. Revocarea verifică sesiunea și identitatea.

**Fișiere:**
- frontend/advanced_settings/password_security/login_activity/login_activity.html
- frontend/advanced_settings/password_security/login_activity/login_activity.script.js
- frontend/advanced_settings/password_security/login_activity/login_activity.style.css
- functions/login_activity.functions.js
- functions/login_activity_logic.js

## Security Alerts

**Scop:** Configurează canalele de alertă și permite revizuirea incidentelor de securitate.

- VBL-ALERT-01 [M] Salvarea independentă a alertelor email și push, cu verificarea eligibilității contului.
- VBL-ALERT-02 [M] Filtrarea All, New, Critical și Resolved, încărcarea suplimentară și marcarea ca revizuit.
- VBL-ALERT-03 [G] Confirmarea This was me sau This was not me și legarea acțiunii de incidentul corect.
- VBL-ALERT-04 [G] Înregistrarea endpointului push și eliminarea lui fără a afecta dispozitivele altui utilizator.
- VBL-ALERT-05 [G] Livrarea cu retry, deduplicare, expirare și dead letters, fără a afirma livrare doar din crearea jobului.
- VBL-ALERT-06 [G] Protejarea acțiunilor Secure Account și a mesajului de test prin verificări server.

**Rezultat:**
- O alertă are origine, stare de revizuire și stare de livrare distincte.

**Firebase:**
- user_security_alerts, alert_entries, incidents, delivery_jobs, deduplication și dead_letters; email și push au configurare și livrare distincte.

**Fișiere:**
- frontend/advanced_settings/password_security/security_alerts/security_alerts.html
- frontend/advanced_settings/password_security/security_alerts/security_alerts.script.js
- frontend/advanced_settings/password_security/security_alerts/security_alerts.style.css
- frontend/security_alerts.bootstrap.js
- functions/security_alerts.functions.js
- functions/security_alert_delivery.js
- functions/security_alert_delivery_logic.js
- functions/security_alert_engine.js
- functions/security_alert_logic.js

## Security Checkup

**Scop:** Derivă recomandări de protecție din configurația reală a contului.

- VBL-CHECK-01 [G] Evaluarea protecției din semnale existente și diferențierea datelor necunoscute.
- VBL-CHECK-02 [M] Afișarea recomandării și a destinației potrivite pentru fiecare verificare.
- VBL-CHECK-03 [M] Reîmprospătarea după modificări și tratarea contului invitat sau a erorii.
- VBL-CHECK-04 [G] Verificarea că o recomandare nu certifică automat că întregul cont este sigur.

**Rezultat:**
- Recomandările pot fi explicate prin semnalele care le-au produs.

**Firebase:**
- getSecurityCheckup citește semnale Auth, metode de recuperare și date de securitate server; nu folosește un scor demonstrativ.

**Fișiere:**
- frontend/advanced_settings/password_security/security_checkup/security_checkup.html
- frontend/advanced_settings/password_security/security_checkup/security_checkup.script.js
- frontend/advanced_settings/password_security/security_checkup/security_checkup.style.css
- functions/security_checkup.functions.js

## Trusted Devices

**Scop:** Gestionează încrederea acordată dispozitivelor asociate sesiunilor contului.

- VBL-TRUST-01 [M] Listarea dispozitivelor și identificarea celui curent din contextul sesiunii.
- VBL-TRUST-02 [G] Acordarea încrederii dispozitivului curent după confirmarea cerută.
- VBL-TRUST-03 [G] Eliminarea unui dispozitiv sau a tuturor, cu validarea utilizatorului și reautentificare.
- VBL-TRUST-04 [M] Tratarea listei goale, invitaților, dispozitivelor expirate și erorilor.
- VBL-TRUST-05 [G] Separarea încrederii de memorarea browserului și de autentificarea cu o cheie WebAuthn.

**Rezultat:**
- Încrederea se poate revoca și nu este confundată cu alte mecanisme de acces.

**Firebase:**
- getTrustedDevices, trustCurrentDevice și remove operează pe starea server de încredere. Această listă nu este același lucru cu credențialele WebAuthn.

**Fișiere:**
- frontend/advanced_settings/password_security/trusted_devices/trusted_devices.html
- frontend/advanced_settings/password_security/trusted_devices/trusted_devices.script.js
- frontend/advanced_settings/password_security/trusted_devices/trusted_devices.style.css
- functions/trusted_devices.functions.js

## Two Step Verification

**Scop:** Gestionează factorii suplimentari și provocările necesare accesului.

- VBL-MFA-01 [G] Citirea și reconcilierea factorilor și a stării server fără protecție afișată optimist.
- VBL-MFA-02 [G] Înrolarea TOTP cu secret și QR accesibile numai în fluxul utilizatorului și confirmarea codului.
- VBL-MFA-03 [G] Înrolarea SMS cu verificarea numărului, reCAPTCHA și tratarea cerințelor proiectului.
- VBL-MFA-04 [G] Verificarea provocării email cu expirare și limită de încercări, separat de un factor Firebase MFA.
- VBL-MFA-05 [G] Dezactivarea factorului după reautentificare și provocarea suplimentară necesară.
- VBL-MFA-06 [G] Reluarea loginului din resolver și blocarea accesului până la finalizarea verificării.

**Rezultat:**
- UI reflectă factorii realmente confirmați; un cod email nu este etichetat automat ca factor Auth.

**Firebase:**
- Auth gestionează factorii TOTP și SMS; provocarea email este verificată separat de backend. Adapterul firebase leagă UI de operațiile efective.

**Fișiere:**
- frontend/advanced_settings/password_security/two_step_verification/two_step_verification.firebase.js
- frontend/advanced_settings/password_security/two_step_verification/two_step_verification.html
- frontend/advanced_settings/password_security/two_step_verification/two_step_verification.script.js
- frontend/advanced_settings/password_security/two_step_verification/two_step_verification.style.css
- functions/two_step_verification.functions.js
- functions/two_step_verification.logic.js
- frontend/login/mfa_challenge.script.js

## Recovery Methods

**Scop:** Prezintă emailul verificat, codurile de recuperare și opțiunile suplimentare de acces.

- VBL-RECMETHOD-01 [M] Afișarea metodelor disponibile și navigarea către email, MFA și contacte.
- VBL-RECMETHOD-02 [G] Generarea unui set nou după reautentificare și invalidarea setului precedent.
- VBL-RECMETHOD-03 [G] Păstrarea verificabilă a consumării unice a codului și protecția la încercări repetate.
- VBL-RECMETHOD-04 [M] Copierea și descărcarea numai în fluxul utilizatorului fără logarea codurilor.
- VBL-RECMETHOD-05 [G] Dezactivarea codurilor și reconcilierea imediată a stării UI.

**Rezultat:**
- Utilizatorul poate pregăti recuperarea fără expunerea codurilor în loguri sau documente.

**Firebase:**
- account_recovery_settings și funcțiile regenerateRecoveryCodes, disableRecoveryCodes și getRecoveryMethodsOverview; codurile nu se includ în documentație.

**Fișiere:**
- frontend/advanced_settings/password_security/recovery_methods/recovery_methods.html
- frontend/advanced_settings/password_security/recovery_methods/recovery_methods.script.js
- frontend/advanced_settings/password_security/recovery_methods/recovery_methods.style.css
- functions/account_recovery.functions.js
- functions/account_recovery.logic.js
- functions/account_recovery.providers.js

## Recovery Contacts

**Scop:** Administrează invitații și aprobări pentru recuperarea asistată de persoane de încredere.

- VBL-RECCONTACT-01 [G] Invitarea unui contact identificat prin email sau username fără divulgări nepermise.
- VBL-RECCONTACT-02 [G] Acceptarea sau respingerea numai de către destinatar și prevenirea auto-invitării.
- VBL-RECCONTACT-03 [G] Eliminarea relației și invalidarea aprobărilor care depind de ea.
- VBL-RECCONTACT-04 [G] Aprobarea unui caz numai de contactul eligibil, cu expirare și fără reutilizarea deciziei.
- VBL-RECCONTACT-05 [G] Reautentificarea și MFA pentru operațiile sensibile și tratarea erorilor.

**Rezultat:**
- Un contact confirmat poate participa la un caz permis, fără acces general la cont.

**Firebase:**
- account_recovery_contacts și account_recovery_contact_approvals; emailul sau usernameul este rezolvat pe server, cu rate limit și drepturi de aprobare.

**Fișiere:**
- frontend/advanced_settings/password_security/recovery_contacts/recovery_contacts.html
- frontend/advanced_settings/password_security/recovery_contacts/recovery_contacts.script.js
- frontend/advanced_settings/password_security/recovery_contacts/recovery_contacts.style.css
- functions/recovery_contacts.functions.js
- functions/recovery_contacts.logic.js

## Dispozitiv și browser memorat

**Scop:** Oferă memorarea controlată a accesului prin WebAuthn și sesiuni de browser.

- VBL-REMEMBER-01 [G] Înregistrarea WebAuthn cu challenge, origin și RP ID validate și expirare.
- VBL-REMEMBER-02 [G] Autentificarea cu o credențială validă fără a accepta o semnătură sau un cont fals.
- VBL-REMEMBER-03 [G] Reîmprospătarea contextului de securitate după MFA și revocarea credențialelor cerute.
- VBL-REMEMBER-04 [G] Protejarea gatewayului, cookieurilor, originii și sesiunii memorate conform contractului backend.
- VBL-REMEMBER-05 [G] Curățarea provocărilor și accesului expirat și tratarea schimbării contului.

**Rezultat:**
- Accesul memorat este verificabil, expirabil și revocabil.

**Firebase:**
- remembered_device_credentials și challenges sunt server-only; rememberedDeviceGateway este ruta Hosting către funcția HTTP pentru browser.

**Fișiere:**
- frontend/remembered_device.runtime.js
- functions/remembered_device.functions.js
- functions/remembered_device.logic.js
- functions/remembered_browser.functions.js
- functions/remembered_browser.logic.js

## Account Ownership și Account Status

**Scop:** Oferă acces la dezactivare și ștergere; Account Status este un prototip separat.

**De finalizat:** Dezactivarea și ștergerea au fluxuri separate. Pagina Account Status necesită completarea logicii de afișare a stării contului.

- VBL-OWN-01 [U] Deschiderea paginii de dezactivare și a celei de ștergere din categoria curentă.
- VBL-OWN-02 [U] Documentarea fișierelor Account Status ca prototip, fără a le echivala cu funcțiile lifecycle.
- VBL-OWN-03 [M] Legarea stării efective de getAccountLifecycleState în paginile care o folosesc.

**Rezultat:**
- Utilizatorul poate ajunge la opțiunea potrivită pentru dezactivare sau ștergere.

**Firebase:**
- Operațiile de dezactivare și ștergere folosesc Cloud Functions și datele ciclului de viață al contului.

**Fișiere:**
- frontend/advanced_settings/account_ownership/account_ownership.html
- frontend/advanced_settings/account_ownership/account_ownership.script.js
- frontend/advanced_settings/account_ownership/account_ownership.style.css
- frontend/advanced_settings/account_ownership/account_status/account_status.html
- frontend/advanced_settings/account_ownership/account_status/account_status.script.js
- frontend/advanced_settings/account_ownership/account_status/account_status.style.css

## Dezactivarea și reactivarea contului

**Scop:** Ascunde temporar contul și controlează reluarea accesului.

- VBL-DEACT-01 [M] Colectarea motivului și a confirmării și explicarea efectului asupra profilului și sesiunilor.
- VBL-DEACT-02 [G] Reautentificarea și schimbarea stării pe server fără a șterge definitiv datele.
- VBL-DEACT-03 [G] Revocarea sesiunilor și blocarea operațiilor care cer un cont activ.
- VBL-DEACT-04 [G] Reactivarea printr-un flux autorizat și sincronizarea profilului și a indexului de căutare.

**Rezultat:**
- Contul dezactivat nu continuă să opereze normal prin endpointuri sau profile publice.

**Firebase:**
- user_account_lifecycle și Auth; deactivateAccount, reactivateAccount și guardul de cont activ aplică starea pe server.

**Fișiere:**
- frontend/advanced_settings/account_ownership/deactivation/deactivation.html
- frontend/advanced_settings/account_ownership/deactivation/deactivation.script.js
- frontend/advanced_settings/account_ownership/deactivation/deactivation.style.css
- functions/account_lifecycle.functions.js
- functions/account_state_guard.js

## Ștergerea contului

**Scop:** Înregistrează o cerere de ștergere, permite anularea eligibilă și execută eliminarea datelor.

- VBL-DELETE-01 [G] Validarea parolei, confirmării explicite și textului DELETE înainte de solicitare.
- VBL-DELETE-02 [M] Oferirea exportului înainte de cerere și afișarea perioadei de anulare calculată de server.
- VBL-DELETE-03 [G] Anularea numai pentru cererea eligibilă, cu protecție la concurența cu procesarea.
- VBL-DELETE-04 [G] Ștergerea recursivă și reluabilă a profilului, preferințelor, Discovery, conținutului și referințelor relevante.
- VBL-DELETE-05 [G] Revocarea accesului și coordonarea eliminării Auth cu tombstoneul și alertele.
- VBL-DELETE-06 [G] Verificarea rezultatului cu date de test și a politicilor pentru referințe comune, fără a șterge contul real la audit.

**Rezultat:**
- Cererea și anularea au stări explicite, iar procesarea urmărește datele până la rezultatul final.

**Firebase:**
- account_deletion_requests și tombstones; processExpiredAccountDeletions parcurge datele asociate, inclusiv subcolecțiile private și Auth.

**Fișiere:**
- frontend/advanced_settings/account_ownership/deletion/deletion.html
- frontend/advanced_settings/account_ownership/deletion/deletion.script.js
- frontend/advanced_settings/account_ownership/deletion/deletion.style.css
- frontend/account_deletion.runtime.js
- functions/account_deletion.functions.js

## Ads Preferences și personalizarea

**Scop:** Explică preferința de personalizare și separă alegerea contului de consimțământul Google.

- VBL-ADS-01 [U] Navigarea distinctă la Ad Personalization, Ad Topics, Data Used for Ads și Advertiser Activity.
- VBL-ADS-02 [M] Salvarea preferinței de cont cu rollback la eroare și izolare de cache pe UID.
- VBL-ADS-03 [G] Tratarea consimțământului necunoscut sau refuzat prin blocarea plasamentului potrivit politicii.
- VBL-ADS-04 [G] Evaluarea allowlistului de pagini și excluderea conversațiilor, analizei și informației private.
- VBL-ADS-05 [G] Verificarea reală a configurației AdSense și CMP înainte de a afirma afișarea reclamelor.

**Rezultat:**
- Preferința și consimțământul sunt vizibile separat și nu se presupune o integrare publicitară activă.

**Firebase:**
- Preferința VibeLink se leagă de Firestore; google_consent.runtime.mjs tratează CMP și disponibilitatea consimțământului. Un toggle nu acordă singur consimțământ valid.

**Fișiere:**
- frontend/advanced_settings/ads_preferences/ads_preferences.html
- frontend/advanced_settings/ads_preferences/ads_preferences.script.js
- frontend/advanced_settings/ads_preferences/ads_preferences.style.css
- frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.html
- frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.script.js
- frontend/advanced_settings/ads_preferences/personalized_ads/personalized_ads.style.css
- frontend/ads/adsense.config.mjs
- frontend/ads/adsense.policy.mjs
- frontend/ads/adsense.slot.mjs
- frontend/ads/adsense.style.css
- frontend/ads/google_consent.runtime.mjs

## Ad Topics

**Scop:** Explică subiectele publicitare și controalele disponibile prin Google.

- VBL-ADTOPICS-01 [U] Afișarea explicației și a stării disponibile sau indisponibile.
- VBL-ADTOPICS-02 [M] Navigarea la controlul de personalizare și reluarea verificării disponibilității.
- VBL-ADTOPICS-03 [G] Evitarea unui selector fictiv care pretinde schimbarea unor interese externe fără API real.

**Rezultat:**
- Pagina descrie controalele reale fără a simula un cont Google publicitar.

**Firebase:**
- Pagina este informativă; nu se inventează o listă de interese Google sincronizat cu Firestore.

**Fișiere:**
- frontend/advanced_settings/ads_preferences/ad_topics/ad_topics.html
- frontend/advanced_settings/ads_preferences/ad_topics/ad_topics.script.js
- frontend/advanced_settings/ads_preferences/ad_topics/ad_topics.style.css

## Data Used for Ads

**Scop:** Prezintă categoriile de informații care pot fi folosite pentru reclame și controalele de consimțământ.

- VBL-ADDATA-01 [M] Afișarea informațiilor conform disponibilității confirmate, cu retry la eroare.
- VBL-ADDATA-02 [M] Deschiderea controlului de personalizare și a managerului de consimțământ disponibil.
- VBL-ADDATA-03 [G] Separarea unei explicații despre date posibile de o dovadă că acele date au fost transmise.

**Rezultat:**
- Utilizatorul vede explicația și controlul aplicabil fără inventar fictiv de date partajate.

**Firebase:**
- Starea CMP și preferința de personalizare sunt citite prin runtimeurile existente; disponibilitatea necunoscută rămâne explicită.

**Fișiere:**
- frontend/advanced_settings/ads_preferences/data_used_for_ads/data_used_for_ads.html
- frontend/advanced_settings/ads_preferences/data_used_for_ads/data_used_for_ads.script.js
- frontend/advanced_settings/ads_preferences/data_used_for_ads/data_used_for_ads.style.css
- frontend/ads/google_consent.runtime.mjs

## Advertisers and Ad Activity

**Scop:** Afișează starea activității publicitare externe și legătura la preferințele VibeLink.

- VBL-ADACT-01 [U] Păstrarea explicației Advertiser Activity Is Not Available când nu există o sursă confirmată.
- VBL-ADACT-02 [M] Deschiderea preferinței VibeLink fără a o confunda cu istoricul advertiserilor.
- VBL-ADACT-03 [G] Folosirea unei integrări autorizate și validate înainte de adăugarea oricărei liste externe.

**Rezultat:**
- Lipsa datelor externe este reprezentată corect.

**Firebase:**
- Nu există dovadă de import al unei liste externe de advertiseri; pagina are stare explicită de indisponibilitate.

**Fișiere:**
- frontend/advanced_settings/ads_preferences/advertiser_activity/advertiser_activity.html
- frontend/advanced_settings/ads_preferences/advertiser_activity/advertiser_activity.script.js
- frontend/advanced_settings/ads_preferences/advertiser_activity/advertiser_activity.style.css

## Information and Permissions și Access Your Information

**Scop:** Reunește datele contului în cinci domenii și conduce la export și istoricul căutării.

- VBL-INFO-01 [M] Afișarea Account and Profile, Activity and Content, Connections and People, Preferences and Personalization și Security.
- VBL-INFO-02 [G] Filtrarea datelor la utilizator și eliminarea secretelor, tokenurilor și datelor altor utilizatori.
- VBL-INFO-03 [M] Afișarea stărilor de încărcare, lipsă de date și eroare pe domeniu și reîmprospătarea rezultatului.
- VBL-INFO-04 [M] Navigarea către Export Information și Search History fără a pierde contextul categoriei.

**Rezultat:**
- Utilizatorul primește o vedere inteligibilă a informațiilor sale, separată de datele interne de securitate.

**Firebase:**
- getAccessInformationOverview produce o proiecție a datelor permise utilizatorului, fără a expune colecțiile server-only.

**Fișiere:**
- frontend/advanced_settings/information_permissions/information_permissions.html
- frontend/advanced_settings/information_permissions/information_permissions.script.js
- frontend/advanced_settings/information_permissions/information_permissions.style.css
- frontend/advanced_settings/information_permissions/access_information/access_information.html
- frontend/advanced_settings/information_permissions/access_information/access_information.script.js
- frontend/advanced_settings/information_permissions/access_information/access_information.style.css
- functions/access_information.functions.js

## Export Information

**Scop:** Pregătește și livrează o arhivă a datelor contului.

- VBL-EXPORT-01 [G] Crearea unei cereri a utilizatorului cu deduplicare și limitarea solicitărilor.
- VBL-EXPORT-02 [G] Parcurgerea colecțiilor și subcolecțiilor proprii, inclusiv Discovery și istoricul relevant.
- VBL-EXPORT-03 [G] Excluderea tokenurilor, secretelor, codurilor de recuperare și datelor partenerilor din arhivă.
- VBL-EXPORT-04 [G] Generarea unui URL temporar numai pentru o arhivă gata și un solicitant autorizat.
- VBL-EXPORT-05 [M] Afișarea stărilor requested, processing, ready, failed și expired după răspunsul server.
- VBL-EXPORT-06 [G] Curățarea arhivelor și cererilor expirate și verificarea accesului din alt cont.

**Rezultat:**
- Arhiva poate fi descărcată de utilizator și nu rămâne accesibilă nelimitat.

**Firebase:**
- requestDataExport, processDataExport, getDataExportDownloadUrl și cleanupExpiredDataExports; Firestore ține cererea, Storage arhiva temporară.

**Fișiere:**
- frontend/advanced_settings/information_permissions/export_information/export_information.html
- frontend/advanced_settings/information_permissions/export_information/export_information.script.js
- frontend/advanced_settings/information_permissions/export_information/export_information.style.css
- functions/index.js

## Search History

**Scop:** Prezintă căutările recente și permite eliminarea uneia sau a întregului istoric.

- VBL-HISTORY-01 [M] Citirea doar a căutărilor propriului cont care nu au depășit retenția de 30 de zile.
- VBL-HISTORY-02 [M] Eliminarea unei intrări și golirea istoricului cu confirmarea utilizatorului.
- VBL-HISTORY-03 [G] Verificarea utilizatorului și prevenirea citirii sau ștergerii unei intrări străine.
- VBL-HISTORY-04 [M] Tratarea întârzierii TTL și a erorilor fără reafișarea unei căutări expirate.

**Rezultat:**
- Istoricul este controlabil de utilizator și respectă retenția declarată.

**Firebase:**
- search_history_entries are expiresAt și TTL; expirarea de acces trebuie aplicată chiar dacă ștergerea TTL este întârziată.

**Fișiere:**
- frontend/advanced_settings/information_permissions/search_history/search_history.html
- frontend/advanced_settings/information_permissions/search_history/search_history.script.js
- frontend/advanced_settings/information_permissions/search_history/search_history.style.css
- frontend/search/search.script.js
- frontend/search/search.style.css

## Payments and Subscriptions

**Scop:** Reunește planul curent, metodele, tranzacțiile și gestionarea abonamentului.

- VBL-BILLCAT-01 [U] Deschiderea distinctă a Current Subscription, Payment Methods, Transaction History și Manage Subscription.
- VBL-BILLCAT-02 [G] Folosirea aceleiași configurații și stări de billing în toate subpaginile.
- VBL-BILLCAT-03 [M] Afișarea Sandboxului și a stării de indisponibilitate fără a porni o plată comercială.

**Rezultat:**
- Cele patru pagini au o singură sursă de adevăr pentru abonament.

**Firebase:**
- Clientul folosește getBillingConfiguration și proiecțiile server; pagina categoriei nu acordă drepturi Premium.

**Fișiere:**
- frontend/advanced_settings/payments_subscriptions/payments_subscriptions.html
- frontend/advanced_settings/payments_subscriptions/payments_subscriptions.script.js
- frontend/advanced_settings/payments_subscriptions/payments_subscriptions.style.css
- frontend/billing/billing.client.js
- frontend/billing/billing.config.js
- frontend/billing/billing.logic.js
- frontend/billing/billing.navigation.js
- frontend/billing/billing.state.js
- frontend/billing/billing.style.css
- frontend/billing/billing.ui.js

## Current Subscription

**Scop:** Arată planul, statusul, beneficiile și informația de reînnoire disponibilă.

- VBL-PLAN-01 [M] Afișarea planului gratuit sau Premium și a stărilor active, incomplete, past due sau canceled când există.
- VBL-PLAN-02 [G] Interpretarea perioadei și anulării din date server confirmate, nu dintr-un preț selectat în UI.
- VBL-PLAN-03 [M] Navigarea către gestionarea abonamentului și tratarea lipsei de client Stripe.

**Rezultat:**
- Utilizatorul vede planul efectiv și consecințele stării sale.

**Firebase:**
- subscription_entitlements este proiecția server a stării Stripe; clientul citește și nu scrie dreptul de acces.

**Fișiere:**
- frontend/advanced_settings/payments_subscriptions/current_subscription/current_subscription.html
- frontend/advanced_settings/payments_subscriptions/current_subscription/current_subscription.script.js
- frontend/advanced_settings/payments_subscriptions/current_subscription/current_subscription.style.css
- frontend/billing/billing.state.js

## Payment Methods

**Scop:** Prezintă informația mascată despre metoda de plată și accesul la portal.

- VBL-PAYMETHOD-01 [G] Afișarea numai a informației mascate și evitarea stocării PANului sau CVCului în Firestore.
- VBL-PAYMETHOD-02 [G] Deschiderea portalului după validarea contului, mediului Sandbox și URLului.
- VBL-PAYMETHOD-03 [M] Tratarea lipsei metodei, erorii și indisponibilității portalului.

**Rezultat:**
- Metoda se administrează prin fluxul autorizat fără captarea datelor complete de card în aplicație.

**Firebase:**
- Datele sensibile rămân la Stripe; clientul folosește proiecția permisă și createBillingPortalSession.

**Fișiere:**
- frontend/advanced_settings/payments_subscriptions/payment_methods/payment_methods.html
- frontend/advanced_settings/payments_subscriptions/payment_methods/payment_methods.script.js
- frontend/advanced_settings/payments_subscriptions/payment_methods/payment_methods.style.css
- functions/billing.functions.js

## Transaction History

**Scop:** Arată plăți, rambursări, facturi și documentele aferente.

- VBL-TX-01 [G] Listarea numai a tranzacțiilor contului și păstrarea statusului provenit de la server.
- VBL-TX-02 [M] Afișarea sumei, monedei, stării și legăturii facturii sau chitanței existente.
- VBL-TX-03 [G] Validarea URLului extern și tratarea unei facturi indisponibile.
- VBL-TX-04 [G] Reflectarea rambursărilor și disputelor fără a duplica evenimentele la retry.

**Rezultat:**
- Istoricul corespunde evenimentelor de billing procesate pentru utilizator.

**Firebase:**
- billing_transactions/{uid}/items este alimentată de webhook; webhook inbox și event markers previn procesarea dublă.

**Fișiere:**
- frontend/advanced_settings/payments_subscriptions/transaction_history/transaction_history.html
- frontend/advanced_settings/payments_subscriptions/transaction_history/transaction_history.script.js
- frontend/advanced_settings/payments_subscriptions/transaction_history/transaction_history.style.css
- functions/billing.webhook.js

## Manage Subscription

**Scop:** Permite administrarea planului și a reînnoirii prin portalul configurat.

- VBL-MANAGESUB-01 [G] Crearea sesiunii de portal doar pentru clientul autorizat și mediul permis.
- VBL-MANAGESUB-02 [M] Prezentarea planului, ciclului și stării anulării fără succes anticipat din navigarea în portal.
- VBL-MANAGESUB-03 [G] Reîmprospătarea entitlementului după întoarcere și tratarea evenimentelor întârziate.
- VBL-MANAGESUB-04 [M] Păstrarea activării comerciale ca etapă separată de testarea Sandbox.

**Rezultat:**
- O schimbare este afișată ca efectivă după confirmarea sursei server.

**Firebase:**
- createBillingPortalSession folosește clientul Stripe al contului; rezultatele se întorc în aplicație prin proiecțiile webhook.

**Fișiere:**
- frontend/advanced_settings/payments_subscriptions/manage_subscription/manage_subscription.html
- frontend/advanced_settings/payments_subscriptions/manage_subscription/manage_subscription.script.js
- frontend/advanced_settings/payments_subscriptions/manage_subscription/manage_subscription.style.css
- functions/billing.functions.js

## Scripturi globale și izolarea datelor

**Scop:** Coordonează preferințele, identitatea, avatarul, notificările, progresul și contextul conversației.

- VBL-GLOBAL-01 [G] Documentarea pentru fiecare runtime a inițializării, listenerelor, evenimentelor și demontării.
- VBL-GLOBAL-02 [G] Separarea cacheului local pe cont și eliminarea datelor vechi la schimbarea identității.
- VBL-GLOBAL-03 [M] Păstrarea contractelor saveToFirestore, loadFromFirestore și ensureAuth cu stări de eroare explicite.
- VBL-GLOBAL-04 [G] Evitarea logării datelor personale în producție și a folosirii unei scrieri generice pentru stări server-only.
- VBL-GLOBAL-05 [M] Identificarea consumatorilor pentru theme, language, avatar, identity, presence și achievements.

**Rezultat:**
- Serviciile comune au responsabilități clare și nu propagă date între conturi.

**Firebase:**
- Managerul generic saveToFirestore și loadFromFirestore folosește documentul contului sau fallback local; acesta nu este dovadă de salvare Firebase.

**Fișiere:**
- frontend/firebase/firebase_data_manager.js
- frontend/profile_avatar.runtime.js
- frontend/profile_identity.runtime.js
- frontend/profile_presence.runtime.js
- frontend/security_alerts.bootstrap.js
- frontend/conversation-flow.runtime.mjs
- frontend/account_deletion.runtime.js
- frontend/themes/achievement_definitions.js
- frontend/themes/achievement_engine.script.js
- frontend/themes/language_manager.script.js
- frontend/themes/theme_manager.script.js
- frontend/layout/desktop_layout_lock.script.js
- frontend/layout/desktop_layout_lock.style.css
- frontend/layout/native_layout_scale.script.js

## Firebase Authentication

**Scop:** Stabilește identitatea și contextul de autorizare al operațiilor.

- VBL-FBAUTH-01 [G] Separarea identității anonime, emailului verificat, reautentificării și factorilor suplimentari.
- VBL-FBAUTH-02 [G] Derivarea contului pe server din context, fără a accepta un actor trimis liber de client.
- VBL-FBAUTH-03 [G] Revocarea și verificarea sesiunilor la recuperare, dezactivare și ștergere.
- VBL-FBAUTH-04 [G] Corelarea fiecărei operații sensibile cu condiția de cont activ și autentificare recentă implementată.

**Rezultat:**
- Operațiile au o identitate verificată și condiții de acces potrivite.

**Firebase:**
- Auth este sursa contului și a furnizorului, nu un înlocuitor pentru controlul accesului la date sau verificarea participantului.

**Fișiere:**
- frontend/login/firebase-config.js
- frontend/login/account_recovery.script.js
- frontend/login/account_recovery.style.css
- frontend/login/auth_action.html
- frontend/login/auth_action.script.js
- frontend/login/index.html
- frontend/login/login_visual.html
- frontend/login/login_visual.script.js
- frontend/login/login_visual.style.css
- frontend/login/mfa_challenge.script.js
- frontend/login/script.js
- frontend/login/style.css
- functions/account_state_guard.js
- functions/index.js

## Firestore și modelul datelor

**Scop:** Păstrează datele profilului, preferințele, conținutul, sesiunile și proiecțiile server.

- VBL-FBSTORE-01 [G] Separarea datelor publice, private, ale participanților și server-only.
- VBL-FBSTORE-02 [G] Folosirea tranzacțiilor pentru matching, revizii, solduri, consumarea codurilor și evenimente idempotente.
- VBL-FBSTORE-03 [M] Alegerea indexului potrivit fiecărei interogări filtrate și ordonate, inclusiv saved_items și notifications.
- VBL-FBSTORE-04 [G] Aplicarea expirării în logica de acces; TTL realizează curățare asincronă și nu este mecanism de autorizare.
- VBL-FBSTORE-05 [G] Verificarea accesului la date cu un cont diferit, un invitat, un participant și un utilizator neautentificat.

**Rezultat:**
- Fiecare funcționalitate folosește datele contului sau ale conversației pentru care utilizatorul are acces.

**Firebase:**
- Cloud Firestore păstrează documentele și subcolecțiile aplicației. Datele publice, private și cele gestionate de server au utilizări distincte.

**Fișiere:**
- firestore.indexes.json
- functions/conversation.service.js
- functions/index.js

## Cloud Functions și operațiile backend

**Scop:** Expune cele 110 operații înregistrate și separă validarea de integrarea cu serviciile Firebase.

- VBL-FBCF-01 [M] Legarea fiecărui export de fișierul implementării și de tipul triggerului.
- VBL-FBCF-02 [G] Verificarea Auth, App Check, lifecycle și rolurilor exact acolo unde contractul le cere.
- VBL-FBCF-03 [G] Validarea argumentelor, rate limitul, idempotency și tratarea erorilor fără divulgare de secrete.
- VBL-FBCF-04 [G] Restricționarea operațiilor administrative, curățării și backfillului la contextul autorizat.
- VBL-FBCF-05 [M] Separarea logicii pure testabile de adaptoarele Firestore, Auth, Storage, email și Stripe.

**Rezultat:**
- Orice operație expusă poate fi urmărită de la client sau trigger la validare și sursa datelor.

**Firebase:**
- Callable, HTTP, triggere Firestore, scheduled și before sign in sunt tipuri diferite. Registrul complet este documentat în anexă.

**Fișiere:**
- functions/access_information.functions.js
- functions/account_deletion.functions.js
- functions/account_lifecycle.functions.js
- functions/account_recovery.functions.js
- functions/account_recovery.logic.js
- functions/account_recovery.providers.js
- functions/account_state_guard.js
- functions/billing.config.js
- functions/billing.environments.js
- functions/billing.functions.js
- functions/billing.logic.js
- functions/billing.webhook.js
- functions/conversation.analysis.js
- functions/conversation.functions.js
- functions/conversation.guess.js
- functions/conversation.logic.js
- functions/conversation.pilot.js
- functions/conversation.pulse.js
- functions/conversation.rewards.js
- functions/conversation.service.js
- functions/daily-riddle.logic.js
- functions/index.js
- functions/login_activity.functions.js
- functions/login_activity_logic.js
- functions/people_search.functions.js
- functions/people_search.logic.js
- functions/recovery_contacts.functions.js
- functions/recovery_contacts.logic.js
- functions/remembered_browser.functions.js
- functions/remembered_browser.logic.js
- functions/remembered_device.functions.js
- functions/remembered_device.logic.js
- functions/security_alerts.functions.js
- functions/security_alert_delivery.js
- functions/security_alert_delivery_logic.js
- functions/security_alert_engine.js
- functions/security_alert_logic.js
- functions/security_checkup.functions.js
- functions/trending.functions.js
- functions/trending.logic.js
- functions/trusted_devices.functions.js
- functions/two_step_access.logic.js
- functions/two_step_verification.functions.js
- functions/two_step_verification.logic.js
- functions/package.json

## App Check și accesul pilot

**Scop:** Protejează accesul la operațiile configurate și separă testarea locală de activarea publică.

**De finalizat:** Protecția App Check este configurată pentru operațiile V2. Accesul pilot rămâne limitat la conturile autorizate pe server.

- VBL-FBAPP-01 [G] Obținerea tokenului prin providerul configurat fără ocolirea reCAPTCHA sau inventarea credențialelor.
- VBL-FBAPP-02 [G] Respingerea cererilor fără token, expirate sau nevalide și verificarea acestor cazuri negativ.
- VBL-FBAPP-03 [G] Verificarea grantului pilot pe server chiar dacă parametrul local conversationV2Pilot este activ.
- VBL-FBAPP-04 [G] Testarea două conturi reale și a unui utilizator fără grant înainte de o activare publică.
- VBL-FBAPP-05 [U] Separarea probei pozitive locale documentate de o validare completă a tuturor operațiilor.

**Rezultat:**
- Un parametru de URL nu poate acorda singur drept de acces la backendul pilot.

**Firebase:**
- Toate cele 19 callables V2 au enforceAppCheck true; flagul global este dezactivat, iar pilotul necesită un grant UID server cu expirare.

**Fișiere:**
- frontend/login/firebase-config.js
- frontend/app/conversation-pilot.mjs
- functions/conversation.functions.js
- functions/conversation.pilot.js

## Hosting configurație și livrare

**Scop:** Servește aplicația și rutele către serviciile backend.

- VBL-FBHOST-01 [M] Verificarea redirectului rădăcinii către app/app.html și a fallbackului de autentificare.
- VBL-FBHOST-02 [M] Verificarea rewriteului api/remembered-device către funcția și regiunea configurate.
- VBL-FBHOST-03 [M] Aplicarea antetelor no-cache pentru HTML, JS, MJS și CSS și a tipului MIME pentru MJS.
- VBL-FBHOST-04 [G] Separarea configurației publice de secretele backend și a proiectului local de resursele efectiv publicate.
- VBL-FBHOST-05 [M] Publicarea și verificarea unei versiuni numai când schimbarea aplicației este autorizată pentru livrare.

**Rezultat:**
- Rutele, fișierele și versiunea publicată pot fi verificate fără a expune secrete.

**Firebase:**
- Proiectul implicit este vibelink3-888ba; Hosting folosește frontend, redirectul rădăcinii, gatewayul remembered-device și antete de cache.

**Fișiere:**
- firebase.json
- .firebaserc
- frontend/app/app.html
- tools/qa/verify-hosting-changes.mjs

## Storage și alte servicii Firebase

**Scop:** Documentează arhivele, imaginile, atașamentele și prezența online din Home.

- VBL-FBSTORAGE-01 [G] Inventarierea fiecărei utilizări efective de bucket, obiect, URL și durată de acces.
- VBL-FBSTORAGE-02 [G] Validarea formatului, dimensiunii și utilizatorului pentru upload și descărcare.
- VBL-FBSTORAGE-03 [G] Verificarea regulilor Storage reale înainte de a certifica protecția unui upload client.
- VBL-FBSTORAGE-04 [M] Documentarea prezenței Realtime Database din Home, cu onDisconnect, lastOnline și conexiuni multiple, separat de statusul declarat al Profilului.
- VBL-FBSTORAGE-05 [G] Curățarea fișierelor la export expirat sau ștergerea contului conform politicii.

**Rezultat:**
- Imaginile, atașamentele și arhivele folosesc serviciul potrivit, iar prezența online urmărește conexiunile active.

**Firebase:**
- Exportul folosește Admin Storage. Imaginile și atașamentele sunt încărcate în bucketul configurat. Home folosește Realtime Database pentru status/{uid}, conexiuni și ultima prezență online.

**Fișiere:**
- functions/index.js
- frontend/profile_content/profile_content.html
- frontend/profile_content/profile_content.script.js
- frontend/profile_content/profile_content.style.css
- frontend/report_issue/report_issue.html
- frontend/report_issue/report_issue.script.js
- frontend/report_issue/report_issue.style.css
- firebase.json

## Teste și verificarea integrată

**Scop:** Organizează dovezile de logică pură, reguli, UI, emulatoare și conturi reale.

- VBL-QA-01 [M] Rularea suitei functions cu node test și a suitelor frontend relevante pentru modificarea efectivă.
- VBL-QA-02 [G] Rularea scenariilor de emulator pentru Firestore, reguli, concurență și acces nepermis.
- VBL-QA-03 [G] Verificarea UI cu două conturi și a retryului, reconectării, editării, ștergerii și dezvăluirii.
- VBL-QA-04 [G] Revalidarea fluxurilor Sandbox și a integrărilor externe înainte de afirmații de funcționare.
- VBL-QA-05 [M] Păstrarea dovezii cu mediu, comandă, rezultat și limită de interpretare, fără secrete.

**Rezultat:**
- O cerință poate fi marcată verificată numai pe baza unei probe potrivite comportamentului ei.

**Firebase:**
- Testele unitare nu confirmă configurația live; emulatoarele verifică contractele și regulile pentru date de test.

**Fișiere:**
- functions/test/access_information.test.mjs
- functions/test/account_deletion.test.js
- functions/test/account_lifecycle.test.js
- functions/test/account_recovery.test.js
- functions/test/achievements_studio.test.mjs
- functions/test/adsense_runtime.test.mjs
- functions/test/adsense_verification.test.js
- functions/test/ads_data.test.mjs
- functions/test/ads_preferences.test.js
- functions/test/ads_preferences_behavior.test.mjs
- functions/test/advanced_navigation_visuals.test.js
- functions/test/advertiser_activity.test.mjs
- functions/test/ad_topics.test.mjs
- functions/test/analysis_session_runtime.test.mjs
- functions/test/analytics_engine.test.mjs
- functions/test/analytics_factual_pages.test.mjs
- functions/test/analytics_integration.test.mjs
- functions/test/billing.environments.test.js
- functions/test/billing.frontend-contract.test.mjs
- functions/test/billing.integration.test.mjs
- functions/test/billing.logic.test.js
- functions/test/billing.webhook.test.js
- functions/test/community_ads.test.mjs
- functions/test/contextual_acceptance.test.mjs
- functions/test/contextual_evaluator_adapter.test.mjs
- functions/test/conversation_analysis_consent.test.js
- functions/test/conversation_analysis_page.test.js
- functions/test/conversation_catalog.test.mjs
- functions/test/conversation_contract.test.js
- functions/test/conversation_dynamics.test.mjs
- functions/test/conversation_firestore.emulator.mjs
- functions/test/conversation_guess.test.js
- functions/test/conversation_interaction.test.js
- functions/test/conversation_message_mutations.test.js
- functions/test/conversation_pilot.test.js
- functions/test/conversation_pilot_ui.test.mjs
- functions/test/conversation_prompt_v2.test.js
- functions/test/conversation_pulse.test.js
- functions/test/conversation_rewards.test.js
- functions/test/conversation_rules.emulator.mjs
- functions/test/conversation_service.test.js
- functions/test/conversation_ui_contract.test.js
- functions/test/dialogue_observations.test.mjs
- functions/test/discovery.test.mjs
- functions/test/discovery_session.test.mjs
- functions/test/email_address.test.js
- functions/test/future_features.test.js
- functions/test/journal_generation.test.mjs
- functions/test/local_semantic_evaluator.test.mjs
- functions/test/logout_isolation.test.js
- functions/test/password_security_visuals.test.js
- functions/test/people_search.test.js
- functions/test/profile_presence.test.mjs
- functions/test/profile_studio.test.mjs
- functions/test/recovery_contacts.test.js
- functions/test/registration_email.test.js
- functions/test/remembered_browser.test.js
- functions/test/remembered_device.test.js
- functions/test/revealed_game_events.test.mjs
- functions/test/search_history.test.mjs
- functions/test/security_alerts.test.js
- functions/test/security_cache.test.js
- functions/test/security_checkup.test.js
- functions/test/trending.test.js
- functions/test/trusted_devices.test.js
- functions/test/two_step_verification.test.js
- frontend/analytics/neural/tests/generate.test.mjs
- frontend/analytics/neural/tests/runtime.test.mjs
- frontend/analytics/neural/tests/viewport.test.mjs
- tools/qa/ad-topics.fixture.mjs
- tools/qa/ad-topics.server.mjs
- tools/qa/ads-preview.server.mjs
- tools/qa/advanced-arrows.server.mjs
- tools/qa/app-check-smoke.html
- tools/qa/billing-preview.server.mjs
- tools/qa/chat-layout-preview.html
- tools/qa/check-discovery-rules.mjs
- tools/qa/community-fixture.mjs
- tools/qa/deploy-home-catalog.mjs
- tools/qa/deploy-integrated-analysis.mjs
- tools/qa/deploy-neural.mjs
- tools/qa/discovery-shell.server.mjs
- tools/qa/evaluate-contextual-output.mjs
- tools/qa/home-catalog.server.mjs
- tools/qa/journal-app-shell-isolation.html
- tools/qa/journal-home-editors-isolation.html
- tools/qa/journal-no-app-zoom-preview.html
- tools/qa/journal-preview.html
- tools/qa/journal-search-editor-isolation.html
- tools/qa/quillbot-textarea-isolation.html
- tools/qa/run-local-contextual-eval.mjs
- tools/qa/verify-ad-topics-release.mjs
- tools/qa/verify-ads-data-release.mjs
- tools/qa/verify-advanced-arrows-release.mjs
- tools/qa/verify-advertiser-activity-release.mjs
- tools/qa/verify-billing-release.mjs
- tools/qa/verify-community-release.mjs
- tools/qa/verify-hosting-changes.mjs

## Cerințe generale de dezvoltare

- VBL-B01.01 [U] Separarea proiectului în frontend, backend și documentație. Se explică responsabilitatea fiecărui director și traseul unei cereri.
- VBL-B01.02 [M] Configurarea Firebase Hosting pentru aplicația web. Se identifică directorul public, redirecționarea inițială și antetele de cache.
- VBL-B01.03 [M] Inițializarea serviciului Firebase Authentication. Se identifică inițializarea Auth și observatorii sesiunii.
- VBL-B01.04 [M] Utilizarea Cloud Firestore pentru date persistente. Se inventariază colecțiile și operațiile folosite de module.
- VBL-B01.05 [M] Utilizarea Realtime Database pentru prezență. Se urmărește sursa prezenței din Home; statutul declarat al profilului se descrie separat.
- VBL-B01.06 [M] Utilizarea Firebase Storage pentru fișiere și exporturi. Se inventariază referințele și fluxurile existente; regulile remote cer verificare separată.
- VBL-B01.07 [M] Organizarea operațiilor backend în Cloud Functions. Se explică diferența dintre callable, HTTP, trigger și operație programată.
- VBL-B01.08 [G] Verificarea accesului la datele Firestore. Se testează accesul permis pentru contul curent și respingerea accesului neautorizat.
- VBL-B01.09 [M] Configurarea indexurilor Firestore. Se leagă fiecare index relevant de interogarea pe care o deservește.
- VBL-B01.10 [G] Configurarea App Check la nivel de aplicație și backend. Se prezintă integrarea existentă și configurația App Check și probele pozitive și negative necesare.
- VBL-B01.11 [M] Separarea configurației publice de secretele backend. Se explică mecanismul de configurare fără a include valori secrete în fișa de verificare.
- VBL-B01.12 [M] Organizarea testelor automate ale funcțiilor. Se inventariază suitele din functions/test și modul de rulare.
- VBL-B01.13 [M] Definirea fluxului Home–Discovery–Analytics–Realizări–Profil. Se folosește auditul existent ca justificare a dependențelor.
- VBL-B01.14 [M] Realizarea diagramei arhitecturii și a diagramei de date. Diagramele corespund codului curent și disting componentele planificate.
- VBL-B01.15 [M] Stabilirea domeniului funcțional și a criteriilor de acceptare. Se fixează funcțiile obligatorii, dependențele și limita extensiilor opționale.
- VBL-B02.01 [M] Construirea ecranului principal al aplicației. Se identifică structura paginii și zonele de conținut.
- VBL-B02.02 [U] Navigarea între ecranele principale din sidebar. Fiecare intrare se leagă de ruta și controllerul corespunzător.
- VBL-B02.03 [M] Încărcarea modulară a conținutului ecranelor. Se urmăresc inițializarea și demontarea modulelor.
- VBL-B02.04 [U] Accesul la Setări și Setări avansate. Se verifică navigarea înainte și revenirea în context.
- VBL-B02.05 [U] Navigarea din Home către Discovery și Analytics. Legăturile existente deschid ruta corectă.
- VBL-B02.06 [U] Separarea bibliotecii de întrebări de Discovery. Biblioteca rămâne în Home; Descoperă-mă este ecranul privat.
- VBL-B02.07 [M] Administrarea temei luminoase și întunecate. Preferința se aplică componentelor relevante.
- VBL-B02.08 [M] Administrarea limbilor română și engleză. Se inventariază textele traduse și cele încă incomplete.
- VBL-B02.09 [M] Persistarea preferințelor de interfață. Se descrie relația dintre cache local și datele contului.
- VBL-B02.10 [M] Componente comune pentru dialoguri, toasturi și încărcare. Se prezintă utilizările existente și comportamentul la eroare.
- VBL-B02.11 [M] Gestionarea navigării și a referințelor către ecrane. Se identifică destinațiile folosite de căutare și de notificări.
- VBL-B02.12 [M] Mecanisme existente pentru dimensionare și scroll. Se descrie layoutul desktop și limita sidebarului pe mobil.
- VBL-B02.13 [M] Adaptarea completă a shell-ului pentru ecrane mobile. La 390px navigarea și conținutul rămân utilizabile fără blocaje sau overflow.
- VBL-B02.14 [M] Verificarea comună a tastaturii, focusului și contrastului. Se consemnează scenarii și rezultate pe ecranele principale.
- VBL-B02.15 [U] Documentarea interfeței prin capturi și o diagramă de navigare. Capturile indică mediul, versiunea și starea reală a aplicației.
- VBL-B03.01 [U] Separarea vizuală a formularelor de login și înregistrare. Se prezintă cele două fluxuri și tranziția dintre ele.
- VBL-B03.02 [U] Validarea câmpurilor obligatorii din înregistrare. Datele lipsă produc un mesaj util și împiedică trimiterea.
- VBL-B03.03 [U] Validarea formatului adresei de e-mail. Se urmărește validarea înainte de cererea Auth.
- VBL-B03.04 [M] Validarea parolei conform politicii implementate. Se documentează regula efectivă, inclusiv lungimea minimă.
- VBL-B03.05 [U] Confirmarea parolei la înregistrare. Neconcordanța este explicată înainte de crearea contului.
- VBL-B03.06 [M] Crearea utilizatorului în Firebase Authentication. Se identifică operația și tratarea erorilor.
- VBL-B03.07 [M] Inițializarea documentului și preferințelor utilizatorului. Se descriu datele implicite create la înregistrare.
- VBL-B03.08 [M] Trimiterea mesajului de verificare a e-mailului. Se identifică operația și starea afișată utilizatorului.
- VBL-B03.09 [U] Ecranul de așteptare a verificării e-mailului. Se explică reverificarea stării și tranziția către aplicație.
- VBL-B03.10 [M] Retrimiterea verificării cu interval de așteptare. Se prezintă prevenirea trimiterilor repetate din interfață.
- VBL-B03.11 [M] Autentificarea cu e-mail și parolă. Se identifică sign-in și navigarea după succes.
- VBL-B03.12 [M] Afișarea erorilor de autentificare și înregistrare. Se inventariază cazurile existente fără a expune detalii sensibile.
- VBL-B03.13 [M] Procesarea legăturilor de acțiune primite prin e-mail. Se descrie rolul paginii auth_action.
- VBL-B03.14 [M] Accesul anonim și limitările sale. Se diferențiază utilizatorul anonim de contul înregistrat.
- VBL-B03.15 [G] Verificarea completă a autentificării în mediul ales pentru demonstrație. Cont nou, e-mail confirmat, eroare, reload și logout au dovezi datate.
- VBL-B04.01 [M] Restaurarea stării după reîncărcarea aplicației. Se urmărește reluarea prin observatorul Auth.
- VBL-B04.02 [M] Protejarea accesului la paginile autentificate. Un vizitator fără sesiune primește traseul de login.
- VBL-B04.03 [G] Înregistrarea unui dispozitiv memorat prin WebAuthn. Se prezintă cererea, verificarea și credentialul asociat contului.
- VBL-B04.04 [G] Autentificarea printr-un dispozitiv memorat. Se explică challenge-ul și verificarea pe server.
- VBL-B04.05 [G] Revocarea credentialelor dispozitivelor memorate. Se identifică operațiile pentru unul sau toate credentialele.
- VBL-B04.06 [M] Gestionarea browserelor memorate și a expirării. Se documentează diferența față de un dispozitiv de încredere.
- VBL-B04.07 [U] Accesul la fluxul de recuperare din ecranul de login. Se urmărește inițierea cazului de recuperare.
- VBL-B04.08 [M] Selectarea metodelor disponibile pentru recuperare. Disponibilitatea provine din starea contului, nu din opțiuni inventate.
- VBL-B04.09 [G] Verificarea unei metode de recuperare. Se descrie provocarea și validarea efectivă.
- VBL-B04.10 [G] Finalizarea recuperării și schimbarea parolei. Se urmărește confirmarea backend și revenirea la acces.
- VBL-B04.11 [G] Generarea și gestionarea codurilor de recuperare. Se documentează regenerarea și dezactivarea.
- VBL-B04.12 [G] Invitarea și administrarea contactelor de recuperare. Se prezintă acceptarea și aprobările necesare.
- VBL-B04.13 [G] Fluxul de recuperare prin sesiune de încredere sau revizuire. Se explică stările și rolul operatorului unde există.
- VBL-B04.14 [M] Adăugarea altui cont și deconectarea cu resetarea stării. Listenerii și cache-urile trebuie legați de contul corect.
- VBL-B04.15 [G] Verificarea izolării între două conturi și două taburi. O operație întârziată nu actualizează ecranul sau datele altui cont.
- VBL-B05.01 [U] Afișarea profilului utilizatorului. Se prezintă informațiile și sursele existente.
- VBL-B05.02 [M] Editarea datelor generale ale profilului. Se documentează câmpurile editabile și persistarea.
- VBL-B05.03 [M] Atribuirea și gestionarea unui username. Se urmărește identificarea publică stabilă.
- VBL-B05.04 [M] Alegerea și afișarea avatarului. Se prezintă traseul actual și resursele implicate.
- VBL-B05.05 [U] Personalizarea vizuală a profilului. Se identifică elementele decorative și regulile de selecție.
- VBL-B05.06 [U] Afișarea stării declarate a profilului. Se explică explicit că Online/Away declarat nu confirmă prezența tehnică.
- VBL-B05.07 [M] Configurarea vizibilității profilului. Se documentează politica efectivă și câmpurile publice.
- VBL-B05.08 [M] Configurarea conținutului afișat în profil. Se inventariază opțiunile paginii profile_content.
- VBL-B05.09 [U] Generarea codului QR pentru profil. Destinația și comportamentul la acces sunt prezentate.
- VBL-B05.10 [M] Căutarea utilizatorilor după informații publice. Se identifică endpointul și indexul de căutare.
- VBL-B05.11 [M] Normalizarea și limitarea rezultatelor căutării. Se prezintă regulile implementate în backend.
- VBL-B05.12 [U] Deschiderea profilului din rezultatele căutării. Se urmărește navigarea către utilizatorul selectat.
- VBL-B05.13 [M] Afișarea progresului și realizărilor existente în profil. Se descriu sursa curentă și migrarea autorității către evenimente server din modulul ACH.
- VBL-B05.14 [G] Auditarea accesului la profil și a filtrării conturilor restricționate. Conturile private, blocate sau inactive respectă politica adoptată.
- VBL-B05.15 [M] Rezolvarea regresiei cunoscute din testul căutării și verificarea mobilă. Se clarifică aserțiunea CSS preexistentă și se verifică layoutul real.
- VBL-B06.01 [U] Organizarea setărilor generale pe categorii. Se prezintă Account, Preferences, Security, Support și Management.
- VBL-B06.02 [U] Configurarea emoțiilor preferate. Se explică efectul implementat; preferința nu este emoție detectată.
- VBL-B06.03 [U] Configurarea țării și regiunii. Se documentează câmpurile și persistarea.
- VBL-B06.04 [U] Selectarea limbii aplicației. Se prezintă aplicarea preferinței și revenirea după reload.
- VBL-B06.05 [U] Selectarea monedei pentru afișare. Se diferențiază afișarea preferată de moneda prețurilor backend.
- VBL-B06.06 [M] Configurarea preferințelor pentru notificări. Se inventariază categoriile și valorile salvate.
- VBL-B06.07 [M] Listarea notificărilor din aplicație. Se urmărește citirea notificărilor asociate utilizatorului.
- VBL-B06.08 [M] Marcarea notificărilor ca citite. Se descrie operația individuală sau grupată existentă.
- VBL-B06.09 [G] Integrarea infrastructurii pentru notificări push. Se identifică service workerul și endpointurile; livrarea curentă cere test separat.
- VBL-B06.10 [M] Afișarea și solicitarea permisiunilor browserului. Se disting permisiunile pentru cameră, microfon, locație și notificări.
- VBL-B06.11 [M] Configurarea opțiunilor de accesibilitate. Se prezintă efectele reale ale opțiunilor existente.
- VBL-B06.12 [M] Configurarea filtrului de conținut explicit. Se descrie politica implementată, fără a presupune moderare universală.
- VBL-B06.13 [M] Urmărirea timpului petrecut în aplicație. Se identifică trackerul și datele afișate.
- VBL-B06.14 [M] Configurarea limitei zilnice și a gestionării timpului. Se prezintă avertismentele și mecanismul efectiv.
- VBL-B06.15 [M] Verificarea coerenței preferințelor între dispozitive și conturi. Setările se aplică utilizatorului corect și erorile nu sunt ascunse.
- VBL-B07.01 [U] Organizarea meniului Password & Security. Toate subpaginile de securitate sunt accesibile; navigarea înapoi păstrează contul și starea corectă.
- VBL-B07.02 [G] Schimbarea parolei prin fluxul existent. Reautentificare, validarea noii parole și confirmare; erorile și sesiunea expirată sunt tratate explicit.
- VBL-B07.03 [G] Administrarea verificării în doi pași. Starea activă, înscrierea și dezactivarea metodelor sunt coerente între UI și backend, cu verificarea identității.
- VBL-B07.04 [G] Configurarea și verificarea factorului TOTP. Înscrierea și challenge-ul TOTP verifică factorul; codurile invalide și reîncercările au comportament documentat.
- VBL-B07.05 [G] Gestionarea challenge-ului SMS. Challenge SMS, expirare, retrimitere limitată și erori de serviciu; configurarea reală se verifică separat.
- VBL-B07.06 [G] Verificarea suplimentară prin cod de e-mail. Cod cu expirare și încercări limitate, legat de cont și operație; rolul său este separat de Firebase MFA.
- VBL-B07.07 [M] Afișarea activității de autentificare. Sesiuni, dispozitive și date de acces cu proveniență verificabilă; stări de încărcare, gol și eroare.
- VBL-B07.08 [G] Revocarea unei sesiuni de autentificare. Doar utilizatorul revocă sesiunea selectată; reluarea accesului este verificată după revocare.
- VBL-B07.09 [G] Revocarea celorlalte sesiuni. Revocarea celorlalte sesiuni cere confirmare și protejează sesiunea curentă conform politicii.
- VBL-B07.10 [G] Administrarea dispozitivelor de încredere. Adăugare, listare, expirare și retragere a încrederii; verificare după refresh și într-un alt browser.
- VBL-B07.11 [M] Configurarea alertelor de securitate. Categorii și canale de alertă salvate per cont; valori implicite și comportament la salvare eșuată.
- VBL-B07.12 [M] Marcarea și raportarea alertelor de securitate. Citire, confirmare și raportare a alertelor, doar de utilizator; acțiunile repetate nu dublează efectele.
- VBL-B07.13 [G] Procesarea și reîncercarea livrării alertelor. Retry și deduplicare în backend; erorile sunt observabile, iar livrarea externă necesită o probă reală.
- VBL-B07.14 [M] Efectuarea verificării de securitate a contului. Checklist bazat pe starea reală a parolei, factorilor, recuperării și dispozitivelor, fără rezultate fictive.
- VBL-B07.15 [G] Verificarea scenariilor reale de securitate și recuperare. Teste cu două conturi: cod expirat, revocare, dispozitiv eliminat și recuperare; accesul terțului este respins.
- VBL-B08.01 [U] Afișarea informațiilor de contact. Date de contact ale utilizatorului, mascarea câmpurilor sensibile și stări de încărcare, gol și eroare.
- VBL-B08.02 [G] Schimbarea adresei de e-mail cu verificarea accesului. Reautentificare, confirmarea noii adrese și tratarea adreselor invalide sau deja utilizate.
- VBL-B08.03 [G] Reluarea sesiunii după schimbarea e-mailului. Pregătirea și reluarea sesiunii verifică identitatea, tokenurile și întreruperea fluxului.
- VBL-B08.04 [M] Prezentarea datelor contului în Access Information. Datele afișate au surse identificate; documentele private sunt accesibile doar utilizatorului.
- VBL-B08.05 [M] Afișarea istoricului de căutare. Istoric ordonat temporal, limitare a rezultatelor și izolare pe cont; stări fără date și eroare.
- VBL-B08.06 [M] Ștergerea intrărilor din istoricul de căutare. Ștergere individuală sau completă conform UI, cu confirmare și rezultat persistent după refresh.
- VBL-B08.07 [M] Solicitarea exportului datelor contului. Cerere autentificată, feedback pentru procesare și evitarea solicitărilor duplicate.
- VBL-B08.08 [G] Generarea arhivei de export în backend. Arhiva include datele proprii din modulele inventariate; lipsa datelor și erorile sunt documentate.
- VBL-B08.09 [G] Descărcarea și expirarea exportului. Descărcare autorizată pentru utilizator; link expirat, acces terț respins și curățarea fișierelor vechi.
- VBL-B08.10 [M] Afișarea stării contului. Stările activ, dezactivat și ștergere solicitată corespund backendului și restricțiilor efective.
- VBL-B08.11 [G] Dezactivarea temporară a contului. Confirmare și verificarea identității; efectele asupra accesului și vizibilității sunt coerente.
- VBL-B08.12 [G] Reactivarea contului. Reactivarea respectă politica contului și reîncarcă starea; erorile nu lasă UI-ul în stare falsă.
- VBL-B08.13 [G] Solicitarea și anularea ștergerii contului. Solicitare, termen și anulare conform politicii; retry nu creează cereri duplicate.
- VBL-B08.14 [G] Procesarea ștergerii definitive și recursive. Ștergerea recursivă acoperă date, fișiere și referințe; reluarea după eroare are rezultat verificabil.
- VBL-B08.15 [G] Validarea exportului și ștergerii pentru toate modulele noi. Discovery, sesiunile v2 și răspunsurile private sunt incluse conform proprietății și politicii de retenție.
- VBL-B09.01 [M] Afișarea dashboardului Home. Se prezintă cardurile și sursele de date existente.
- VBL-B09.02 [G] Afișarea Time Bank și alegerea duratei sesiunii. Se descrie calculul existent și se evidențiază necesitatea politicii server.
- VBL-B09.03 [M] Inițierea căutării unui partener în chatul legacy. Se urmăresc interogarea camerelor și scrierea participanților.
- VBL-B09.04 [G] Crearea și deschiderea camerei de conversație legacy. Se documentează modelul chat_rooms.
- VBL-B09.05 [G] Trimiterea și afișarea mesajelor text. Se identifică scrierile și listenerii existenți.
- VBL-B09.06 [G] Afișarea istoricului din camera curentă. Se prezintă ordonarea mesajelor și separarea camerelor.
- VBL-B09.07 [M] Afișarea timpului rămas în sesiune. Se explică limita ceasului calculat de client.
- VBL-B09.08 [M] Încheierea și părăsirea conversației legacy. Se descrie comportamentul actual.
- VBL-B09.09 [M] Biblioteca cu opt pachete și 64 de întrebări. Se prezintă lista și ID-urile stabile.
- VBL-B09.10 [M] Selectarea și trimiterea unei întrebări din bibliotecă. Se urmărește tranzacția care evită repetarea în cameră.
- VBL-B09.11 [M] Reacții rapide și selectorul local de emoji. Se prezintă opțiunile existente fără a afirma o bibliotecă completă.
- VBL-B09.12 [G] Eliminarea comenzilor demonstrative din meniul chatului. Documentul local consemnează simplificarea meniului.
- VBL-B09.13 [M] Corectarea indicatorilor care sugerau prezență sau criptare neverificate. Antetul local nu mai afirmă aceste proprietăți fără dovadă.
- VBL-B09.14 [G] Transformarea opțiunilor Blind/Open/Squad în moduri reale sau limitarea UI. Se păstrează doar modul validat pentru MVP; restul poate rămâne extensie.
- VBL-B09.15 [G] Bibliotecă completă de emoji și verificare vizuală a chatului. Căutare, categorii și tastatură sunt extensie; layoutul mobil se verifică înainte de release.
- VBL-B10.01 [U] Afișarea ecranului Vibe Journal. Se prezintă pașii și navigarea jurnalului.
- VBL-B10.02 [U] Obținerea întrebării zilnice prin backend. Se identifică getDailyPrompt și contractul folosit.
- VBL-B10.03 [U] Cache local și persistat pentru întrebarea zilei. Se explică proprietatea cache-ului și data intrării.
- VBL-B10.04 [U] Fallback documentat pentru întrebarea zilnică. Interfața arată corect comportamentul când serviciul nu răspunde.
- VBL-B10.05 [M] Introducerea textului de reflecție personală. Se prezintă editorul și validările existente.
- VBL-B10.06 [G] Trimiterea reflecției către operația analyzeVibe. Se explică fluxul existent, separat de evaluatorul conversațional cu opt centre.
- VBL-B10.07 [M] Afișarea rezultatului vizual al jurnalului. Se descriu paleta, imaginea și textul returnat unde sunt disponibile.
- VBL-B10.08 [M] Salvarea unei intrări în arhiva personală. Se prezintă structura user_journal.
- VBL-B10.09 [M] Listarea intrărilor din arhivă în ordine temporală. Se identifică interogarea și tratarea unei arhive goale.
- VBL-B10.10 [M] Ștergerea unei intrări din jurnal. Se urmărește operația existentă.
- VBL-B10.11 [M] Gestionarea erorii și reluarea unei reflecții. Se prezintă întoarcerea în editor și păstrarea contextului.
- VBL-B10.12 [M] Afișarea și administrarea conținutului salvat. Se inventariază operațiile efective ale modulului.
- VBL-B10.13 [M] Afișarea istoricului activității contului. Se descriu sursele și tipurile de intrări existente.
- VBL-B10.14 [G] Verificarea caracterului privat al jurnalului și a exportului. Un alt cont nu poate citi reflecții sau rezultate private.
- VBL-B10.15 [G] Documentarea serviciului extern și verificarea reală a generării. Se consemnează providerul, datele transmise și rezultatele; lipsa accesului rămâne blocaj.
- VBL-B11.01 [M] Afișarea feedului existent din aplicație. Se prezintă colecția live_feed și navigarea.
- VBL-B11.02 [M] Publicarea conținutului în feed. Se identifică validările și operațiile existente.
- VBL-B11.03 [M] Comentarii și răspunsuri la postări. Se urmăresc structura și operațiile de interacțiune.
- VBL-B11.04 [M] Acțiuni existente pentru reacții și administrarea postărilor. Se documentează exact comenzile prezente și proprietatea autorului.
- VBL-B11.05 [U] Pagina Community pentru afișarea completă a feedului. Se distinge pagina de conținut de dropdownul din shell.
- VBL-B11.06 [M] Administrarea listei de utilizatori blocați. Se prezintă modulul; integrarea chatului v2 se verifică separat.
- VBL-B11.07 [U] Afișarea centrului de siguranță. Se prezintă instrucțiunile și legăturile disponibile.
- VBL-B11.08 [M] Formularul pentru raportarea unei probleme. Se urmărește traseul existent de suport.
- VBL-B11.09 [M] Pagina FAQ și trimiterea unei întrebări. Se identifică operația backend și răspunsurile existente.
- VBL-B11.10 [M] Notificarea publicării răspunsului la FAQ. Se prezintă triggerul existent.
- VBL-B11.11 [U] Paginile Despre aplicație și Distribuie aplicația. Se documentează informațiile și metodele de distribuire.
- VBL-B11.12 [U] Pagina actualizărilor aplicației. Se prezintă registrul existent, fără a presupune update automat.
- VBL-B11.13 [M] Centrul juridic și paginile Termeni, Confidențialitate, Cookie-uri. Se identifică documentele existente; finalizarea textelor este separată.
- VBL-B11.14 [G] Verificarea și întărirea regulilor pentru feed și moderare. Un utilizator nu poate modifica conținutul altuia sau marca singur aprobarea.
- VBL-B11.15 [M] Finalizarea documentelor publice și a fluxului de raportare. Textele descriu procesarea reală, iar fișa de verificare de suport nu este confundat cu moderarea v2.
- VBL-B12.01 [U] Organizarea preferințelor pentru publicitate. Navigare prin preferințe publicitare; valorile salvate se reîncarcă și sunt izolate pe cont.
- VBL-B12.02 [M] Configurarea preferinței pentru reclame personalizate. Activare, dezactivare și persistență per cont; preferința este separată de consimțământul CMP.
- VBL-B12.03 [M] Prezentarea temelor de reclame și a controalelor reale. Pagina explică temele și controlul Google disponibil; nu simulează modificarea unor interese externe fără integrare verificată.
- VBL-B12.04 [M] Afișarea activității advertiserilor și a datelor pentru reclame. Activitatea advertiserilor și datele folosite au surse explicate; listele goale și erorile sunt tratate.
- VBL-B12.05 [G] Infrastructura pentru consimțământ și retragerea lui. Gate pentru stare necunoscută, acord și retragere; încărcarea reclamelor respectă starea aplicabilă.
- VBL-B12.06 [M] Rendererul de reclame limitat la Community. Se explică allowlistul și verificările înainte de încărcare.
- VBL-B12.07 [M] Afișarea planurilor Premium și a prețurilor. Planurile și prețurile sunt încărcate din backend; interfața tratează încărcarea, erorile și indisponibilitatea cumpărării.
- VBL-B12.08 [G] Crearea sesiunii Checkout în Stripe Sandbox. Dovezile anterioare de funcționare Sandbox sunt separate de revalidarea configurației și a traseului complet.
- VBL-B12.09 [G] Gestionarea abonamentului prin Customer Portal Sandbox. Customer Portal Sandbox accesibil utilizatorului; operațiile disponibile și anularea sunt documentate.
- VBL-B12.10 [G] Verificarea semnăturii și procesarea idempotentă a webhookurilor. Entitlement-ul provine de la backend, nu din URL-ul de întoarcere.
- VBL-B12.11 [M] Afișarea abonamentului curent și a reînnoirii. Plan, stare, reînnoire și anulare provin din backend; sincronizare după revenirea din portal.
- VBL-B12.12 [M] Afișarea metodei de plată mascate și a istoricului tranzacțiilor. Subpagini pentru metode mascate și tranzacții proprii; ordine, stări fără date și erori, fără date complete de card.
- VBL-B12.13 [G] Aplicarea beneficiului fără reclame din entitlement confirmat. Se folosește integrarea Sandbox documentată; se revalidează înainte de demo.
- VBL-B12.14 [G] Separarea mediilor Sandbox și Live. Se explică flagurile și respingerea cheilor/evenimentelor Live în fluxul actual.
- VBL-B12.15 [G] Revalidarea Sandbox și consemnarea blocantelor comerciale. Scenarii Sandbox revalidate și documentate; activarea comercială și AdSense rămân etape separate.
- VBL-B13.01 [U] Ruta Descoperă-mă imediat după Jurnal. Se prezintă poziția existentă și accesul din Home.
- VBL-B13.02 [M] Formularul cu șase răspunsuri auto-declarate. Se inventariază câmpurile din model.
- VBL-B13.03 [G] Permisiune individuală pentru fiecare răspuns. Se documentează relația dintre valoare și permisiune.
- VBL-B13.04 [M] Validarea și normalizarea datelor din formular. Se urmăresc limitele și valorile acceptate.
- VBL-B13.05 [M] Încărcarea datelor private ale utilizatorului. Se identifică users/{uid}/private/discovery.
- VBL-B13.06 [M] Salvarea editărilor de către utilizator. Se urmărește operația existentă; nu este declarată E2E verificată în sesiunea locală.
- VBL-B13.07 [M] Reprezentarea stărilor încărcare, editare, salvare și eroare. Se descrie comportamentul interfeței pentru fiecare stare.
- VBL-B13.08 [G] Legarea operațiilor de contul și montarea curentă. Documentația și testele de sesiune acoperă rezultatele întârziate.
- VBL-B13.09 [M] Demontarea listenerilor la părăsirea ecranului. Se prezintă lifecycle-ul controllerului.
- VBL-B13.10 [U] Indicatorul de pregătire Discovery din Home. Se explică numărul de câmpuri permise și lipsa datelor.
- VBL-B13.11 [U] Preview demonstrativ separat de starea jocului. Se etichetează ca previzualizare, fără rezultat de compatibilitate.
- VBL-B13.12 [G] Protejarea informațiilor private din Discover Me. Doar utilizatorul autentificat își poate citi și modifica preferințele private.
- VBL-B13.13 [G] Includerea documentului în exportul și ștergerea contului. Se documentează acoperirea prin operațiile recursive existente.
- VBL-B13.14 [G] Rezolvarea App Check în mediul de test aprobat. Salvarea și reîncărcarea reală funcționează fără bypass.
- VBL-B13.15 [G] Verificarea accesului între două conturi și a revocării permisiunii. Partenerul nu citește documentul privat; jocurile folosesc snapshot server permis.
- VBL-B14.01 [G] Contractul comun pentru cereri, camere și evenimente v2. Se prezintă schemele și testele locale documentate.
- VBL-B14.02 [G] Matchmaking atomic pe server. Două cereri concurente nu ocupă același loc; se cere și probă în Emulator.
- VBL-B14.03 [M] Derivarea autorului din sesiunea autentificată. Clientul nu poate impune UID-ul autorului.
- VBL-B14.04 [G] Anularea căutării și expirarea cererii. Se prezintă tranzițiile implementate local.
- VBL-B14.05 [G] Confirmarea mesajelor de către server. Se descriu validarea și stările pending, sent și failed.
- VBL-B14.06 [G] Idempotenta operațiilor și reîncercările. Aceeași operație nu produce mesaje sau evenimente duplicate.
- VBL-B14.07 [G] Timpul sesiunii bazat pe ceasul serverului. Se prezintă expirarea și calculul din adaptor.
- VBL-B14.08 [G] Reluarea după refresh în adaptorul Home v2. Se urmărește recuperarea cererii și a camerei.
- VBL-B14.09 [G] Încheierea sesiunii și înregistrarea evenimentelor. Se explică actorul și timpul confirmat.
- VBL-B14.10 [G] Raportarea și blocarea prin operații backend. Se prezintă implementarea locală, încă neactivată în Home.
- VBL-B14.11 [M] Adaptor frontend separat și feature flag-uri oprite. Se identifică flagurile fără activare în această etapă de documentare.
- VBL-B14.12 [G] Definirea și validarea politicii autoritative Time Bank. Rezervare, consum, refund și retry au reguli testate.
- VBL-B14.13 [G] Testarea accesului și concurenței în Firestore Emulator. Participanții și celelalte conturi primesc accesul corespunzător rolului lor.
- VBL-B14.14 [G] Verificarea cu două conturi, offline și două taburi. Se înregistrează rezultate reale în mediul aprobat.
- VBL-B14.15 [G] Cutover controlat de la legacy și restrângerea regulilor vechi. Activarea are verificare și rollback; clienții existenți nu sunt blocați prematur.
- VBL-B15.01 [M] Spark cu întrebări de pornire validate de server. Lista local are opt prompturi RO/EN cu ID-uri stabile.
- VBL-B15.02 [M] Mesaje tipizate pentru prompturi și activități. Promptul nu este numărat drept mesaj spontan în acoperirea analizei.
- VBL-B15.03 [U] Lista Answer Together cu șase întrebări cu opțiuni. Se prezintă datele și validarea alegerii.
- VBL-B15.04 [G] Un singur joc activ într-o cameră. Invitațiile concurente respectă starea implementată.
- VBL-B15.05 [G] Colectarea răspunsurilor private pe server. Colecția pulse_answers este inaccesibilă direct clienților.
- VBL-B15.06 [G] Publicarea rezultatului după două alegeri conforme contractului. Rezultatul se scrie o singură dată și nu expune un răspuns unilateral.
- VBL-B15.07 [G] Skip, expirare, blocare și încheiere fără expunere unilaterală. Se prezintă cazurile acoperite de testele locale.
- VBL-B15.08 [G] Idempotenta și concurența în finalizarea rundei. Retrimiterile nu dublează rezultatul sau progresul.
- VBL-B15.09 [M] Comparație descriptivă după minimum trei runde dezvăluite. Se afișează X din Y alegeri comune, fără scor psihologic.
- VBL-B15.10 [G] Exportul doar al propriilor răspunsuri și ștergerea rundelor. Se prezintă acoperirea locală; regulile se probează în Emulator.
- VBL-B15.11 [G] Acceptarea explicită a activității de către ambii participanți. Se completează contractul invitație–acceptare–colectare conform deciziei de produs.
- VBL-B15.12 [M] Deck de profil cu ID-uri de întrebări sau subiecte preferate. Deckul nu conține răspunsuri private și se leagă de biblioteca Home.
- VBL-B15.13 [G] Guess About Me cu snapshot server al datelor permise. Runda folosește numai un fapt autorizat și înghețat la început.
- VBL-B15.14 [G] Reveal mutual pe fiecare atribut și retragerea permisiunii. Jocul nu dezvăluie automat fotografia, numele, locația sau profilul.
- VBL-B15.15 [G] Verificarea jocurilor cu două conturi și un terț. Se probează confidențialitatea înainte de reveal, refuzul și deconectarea.
- VBL-B16.01 [G] Definirea celor opt dimensiuni observabile. Claritate, Continuitate, Ascultare, Reciprocitate, Expresivitate, Ritm, Clarificare și Reflecție au rubrici distincte.
- VBL-B16.02 [M] Acoperirea din sesiuni și mesaje confirmate de server. Endpointul actual oferă metadate, nu un evaluator semantic.
- VBL-B16.03 [G] Normalizarea mesajelor în ture și ferestre conversaționale. Fiecare element păstrează autor, timp, tip și proveniență.
- VBL-B16.04 [G] Separarea textului spontan de prompturi, emoji și jocuri. Tipurile de evenimente nu sunt amestecate în scoruri.
- VBL-B16.05 [M] Calculul observațiilor deterministe de participare și timp. Formulele și unitățile sunt documentate și reproducibile.
- VBL-B16.06 [G] Identificarea actelor de dialog și a relațiilor între replici. Subsetul ales și regulile de atribuire sunt explicate.
- VBL-B16.07 [G] Selecția și verificarea resurselor semantice pentru limba română. Se compară potrivirea, licența, costul și condițiile de procesare.
- VBL-B16.08 [G] Un evaluator contextual comun pentru cele opt dimensiuni. Evaluatorul utilizează fereastra și rubrica; nu opt servicii independente.
- VBL-B16.09 [G] Dovezi atribuite pentru fiecare rezultat contextual. Rezultatul indică autorul, fragmentele și motivul relevant.
- VBL-B16.10 [G] Reprezentarea oportunității și a datelor insuficiente. Lipsa unui dezacord sau a textului suficient nu devine scor zero.
- VBL-B16.11 [G] Agregarea per utilizator din sesiuni eligibile. Se documentează fereastra, ponderile și excluderile.
- VBL-B16.12 [G] Reprezentarea acoperirii și a incertitudinii. Nivelul de demonstrație însoțește rezultatul, fără precizie inventată.
- VBL-B16.13 [M] Versionarea observațiilor, rubricii și evaluărilor. Rezultatele pot fi urmărite și recalculate controlat.
- VBL-B16.14 [G] Evaluarea pe un set separat cu adnotări independente. Se raportează acordul evaluatorilor, erorile și limitele; datele sintetice sunt etichetate.
- VBL-B16.15 [G] Protejarea conținutului analizat și documentarea limitelor. Se stabilește accesul, retenția și procesarea; rezultatul nu este diagnostic psihologic.
- VBL-B17.01 [M] Integrarea rendererului neural în ruta Analytics. Documentația locală consemnează afișarea în ecranul real.
- VBL-B17.02 [M] Definirea celor opt centre cu ID-uri stabile. Etichetele corespund contractului, în RO și EN.
- VBL-B17.03 [U] Afișarea stării neutre în lipsa analizei. Nu se introduc scoruri sau exemple sintetice drept rezultate reale.
- VBL-B17.04 [U] Selectarea unui centru prin interfață. Centrul ales poate fi inspectat independent.
- VBL-B17.05 [M] Zoom și resetarea vizualizării. Se prezintă verificările locale documentate.
- VBL-B17.06 [M] Acces prin tastatură și etichete pentru centre. Opțiunile accesibile rămân disponibile inclusiv pe viewport îngust.
- VBL-B17.07 [G] Gestionarea viewportului și a fallbackului rendererului. Se identifică modulele și probele locale disponibile.
- VBL-B17.08 [M] Demontarea canvasului și a resurselor la navigare. Documentația consemnează eliminarea canvasului la părăsire.
- VBL-B17.09 [M] Validarea contractului de date Analytics. Parserul respinge intrări neconforme sau proveniențe nepotrivite.
- VBL-B17.10 [M] Separarea metadatelor de joc de mesajele analizabile. completedPulseRounds nu devine scor semantic.
- VBL-B17.11 [U] Păstrarea controalelor de densitate, glow și viteză pentru dezvoltare. Acestea nu sunt setări de analiză oferite utilizatorului.
- VBL-B17.12 [G] Conectarea sursei numai după verificarea evaluatorului. Sursa publică rămâne oprită; pilotul local citește acoperire confirmată și nu acceptă scoruri semantice nevalidate.
- VBL-B17.13 [G] Maparea scorurilor, acoperirii și incertitudinii în grafic. Aspectul se adaptează automat și poate explica lipsa dovezilor.
- VBL-B17.14 [M] Panoul de explicații cu dovezile și fereastra analizată. Utilizatorul poate înțelege de unde provine rezultatul.
- VBL-B17.15 [G] Verificarea performanței și a accesibilității în mediul final. Se măsoară comportamentul pe desktop și mobil, inclusiv fără animație.
- VBL-B18.01 [U] Structura paginii Realizări. Se documentează pagina și progresul afișat. Calculul final al realizărilor urmează să fie completat.
- VBL-B18.02 [M] Afișarea realizărilor deblocate și în progres. Se explică diferența dintre stări.
- VBL-B18.03 [U] Filtrarea și inspectarea realizărilor. Se prezintă controalele și detaliile existente.
- VBL-B18.04 [U] Prezentarea vizuală a realizărilor. Se identifică rendererul și resursele locale.
- VBL-B18.05 [U] Traducerea realizărilor în română și engleză. Se inventariază dicționarele existente.
- VBL-B18.06 [M] Afișarea realizărilor în profil. Se urmărește componenta reutilizată.
- VBL-B18.07 [M] Motorul existent de actualizare a progresului. Se documentează scrierile client și limitele autorității lor.
- VBL-B18.08 [G] Definirea evenimentelor eligibile pentru progres. Doar mesaje, sesiuni și runde confirmate sunt surse acceptate.
- VBL-B18.09 [G] Actualizarea progresului pe server. Clientul nu poate acorda realizări prin totaluri arbitrare.
- VBL-B18.10 [G] Prevenirea recompenselor duplicate la retry. Evenimentul stabil poate fi procesat o singură dată.
- VBL-B18.11 [G] Reguli anti-abuz pentru repetare artificială și auto-interacțiuni. Criteriile adoptate sunt explicate și testate.
- VBL-B18.12 [G] Sursa comună de progres pentru ecranele aplicației. Home, Analytics, Realizări și Profil afișează aceeași versiune a datelor.
- VBL-B18.13 [G] Migrarea progresului vechi cu proveniență explicită. Totalurile vechi neverificate nu devin automat dovezi autoritative.
- VBL-B18.14 [G] Tratarea ștergerii, dezactivării și recalculării progresului. Operațiile păstrează coerența și politicile stabilite.
- VBL-B18.15 [G] Verificarea progresului într-un scenariu complet cu două conturi. O sesiune validă produce rezultate coerente în toate ecranele.
- VBL-B19.01 [U] Inventarul suitelor unitare și de contract existente. Se leagă suitele de cerințele testate.
- VBL-B19.02 [M] Instrumentele locale pentru fixture-uri și verificări vizuale. Se identifică scenariile disponibile; fixture-urile nu sunt utilizatori reali.
- VBL-B19.03 [M] Scripturile pentru deploy țintit și verificarea Hosting. Se explică scopul și dependențele fiecărui script folosit.
- VBL-B19.04 [M] Rularea suitelor relevante pe versiunea finală. Raportul consemnează comanda, data, mediul și eventualele eșecuri.
- VBL-B19.05 [G] Verificarea accesului la date în Emulator. Se probează accesul utilizatorului, partenerului și unui cont diferit, inclusiv la operații concurente.
- VBL-B19.06 [G] Rezolvarea App Check în domeniul și mediul aprobate. Autentificarea și callable-urile funcționează fără ocolirea protecției.
- VBL-B19.07 [G] Scenarii end-to-end cu două conturi autorizate. Se probează login, chat, joc, Discovery, analiză și progres.
- VBL-B19.08 [G] Scenarii reload, offline, retry și două taburi. Rezultatele nu se dublează și accesul nu se transferă între conturi.
- VBL-B19.09 [G] Verificarea exportului, dezactivării și ștergerii. Toate modulele incluse în release respectă lifecycle-ul contului.
- VBL-B19.10 [M] Verificarea desktop, mobil, light/dark și RO/EN. Se păstrează capturi și rezultate datate.
- VBL-B19.11 [M] Verificarea accesibilității și performanței. Se folosesc criterii concrete pentru focus, contrast, animație și încărcare.
- VBL-B19.12 [M] Revizuirea dependențelor, costurilor și observabilității. Se documentează versiunile, limitele și erorile urmărite.
- VBL-B19.13 [G] Pregătirea unui release limitat și a procedurii de rollback. Nu se suprascriu configurații și funcții fără legătură cu schimbarea.
- VBL-B19.14 [G] Publicarea componentelor validate în mediul convenit. Batchurile local-only necesită cererea nouă prevăzută în AGENTS.md; plățile Live rămân separate.
- VBL-B19.15 [G] Verificarea rezultatului publicat și fișa de verificare final de blocante. Se identifică exact ce este publicat, ce este oprit și ce pași mai sunt necesari.
- VBL-B20.01 [M] Definirea versiunii finale și a domeniului funcțional. Lista funcțiilor incluse și a limitelor corespunde versiunii efective.
- VBL-B20.02 [U] Organizarea documentației tehnice a aplicației. README, ghidurile și referințele folosesc o structură coerentă și accesibilă.
- VBL-B20.03 [U] Documentarea scopului, utilizatorilor și obiectivelor. Problema, utilizatorii și rezultatul urmărit sunt formulate concret.
- VBL-B20.04 [M] Documentarea soluțiilor alese și a fundamentelor. Deciziile tehnice și afirmațiile sunt susținute prin surse citate.
- VBL-B20.05 [M] Documentarea cerințelor și cazurilor de utilizare. Cerințele importante se leagă de implementare și de probe.
- VBL-B20.06 [M] Documentarea arhitecturii frontend, backend și Firebase. Diagramele corespund versiunii prezentate.
- VBL-B20.07 [M] Documentarea datelor, regulilor și contractelor API. Se explică public, privat, server-only și lifecycle.
- VBL-B20.08 [M] Documentarea implementării fluxului central. Se urmărește o conversație de la autentificare până la progres.
- VBL-B20.09 [G] Documentarea metodei de analiză și a limitelor. Se explică dovezile, incertitudinea și evaluarea.
- VBL-B20.10 [M] Consolidarea fișa de verificareui de testare și rezultate. Se includ măsurători și rezultate reale, fără performanțe inventate.
- VBL-B20.11 [U] Actualizarea listei de limitări și dezvoltări viitoare. Se separă funcțiile realizate de extensiile viitoare.
- VBL-B20.12 [M] Inventarierea dependențelor, licențelor și resurselor. Bibliotecile, resursele și instrumentele utilizate au proveniență și licențe consemnate.
- VBL-B20.13 [M] Revizuirea tehnică a documentației și a funcțiilor. Instrucțiunile, contractele și scenariile descrise corespund codului și probelor disponibile.
- VBL-B20.14 [M] Pregătirea ghidului și a demonstrației reproductibile. Există pași de pornire, traseu principal și capturi de rezervă dintr-o versiune reală.
- VBL-B20.15 [M] Arhivarea versiunii finale și verificarea reproducerii. Codul, documentația și probele au versiune identificabilă; configurarea poate fi reprodusă.

## Operații backend

### prepareEmailChangeResume

Pregătește reluarea securizată a schimbării emailului.
- Declanșare: Apel din aplicație
- Implementare: functions/index.js

### resumeEmailChangeSession

Reia sesiunea de schimbare a emailului prin dovada temporară validată.
- Declanșare: Apel din aplicație
- Implementare: functions/index.js

### getEmailChangeStatus

Returnează starea schimbării emailului pentru solicitantul autorizat.
- Declanșare: Apel din aplicație
- Implementare: functions/index.js

### enforceAuthProviderBeforeSignIn

Aplică verificările furnizorului și contextului înainte de conectare.
- Declanșare: Înainte de autentificare
- Implementare: functions/index.js

### ensureLoginActivitySession

Creează sau reconciliază intrarea sesiunii de login.
- Declanșare: Apel din aplicație
- Implementare: functions/login_activity.functions.js

### closeLoginActivitySession

Marchează închiderea sesiunii autorizate.
- Declanșare: Apel din aplicație
- Implementare: functions/login_activity.functions.js

### getLoginActivity

Returnează activitatea de login permisă utilizatorului.
- Declanșare: Apel din aplicație
- Implementare: functions/login_activity.functions.js

### revokeOtherLoginSessions

Revocă celelalte sesiuni ale contului după verificările cerute.
- Declanșare: Apel din aplicație
- Implementare: functions/login_activity.functions.js

### revokeLoginSession

Revocă sesiunea țintă eligibilă a utilizatorului.
- Declanșare: Apel din aplicație
- Implementare: functions/login_activity.functions.js

### getTrustedDevices

Returnează dispozitivele de încredere ale contului.
- Declanșare: Apel din aplicație
- Implementare: functions/trusted_devices.functions.js

### trustCurrentDevice

Acordă încredere dispozitivului din contextul verificat.
- Declanșare: Apel din aplicație
- Implementare: functions/trusted_devices.functions.js

### removeTrustedDevice

Elimină încrederea dispozitivului țintă.
- Declanșare: Apel din aplicație
- Implementare: functions/trusted_devices.functions.js

### removeAllTrustedDevices

Elimină încrederea tuturor dispozitivelor eligibile.
- Declanșare: Apel din aplicație
- Implementare: functions/trusted_devices.functions.js

### recordSecurityLoginSession

Înregistrează contextul sesiunii pentru evaluarea alertelor.
- Declanșare: Apel din aplicație
- Implementare: functions/security_alerts.functions.js

### getSecurityAlertOverview

Returnează preferințele și rezumatul alertelor permise.
- Declanșare: Apel din aplicație
- Implementare: functions/security_alerts.functions.js

### updateSecurityAlertSettings

Actualizează opțiunile de alertare ale contului.
- Declanșare: Apel din aplicație
- Implementare: functions/security_alerts.functions.js

### acknowledgeSecurityAlertEntry

Marchează o intrare de alertă ca revizuită.
- Declanșare: Apel din aplicație
- Implementare: functions/security_alerts.functions.js

### markAllSecurityAlertsReviewed

Marchează alertele eligibile ale utilizatorului ca revizuite.
- Declanșare: Apel din aplicație
- Implementare: functions/security_alerts.functions.js

### recordAccountDeletionRequestSecurityAlert

Înregistrează alerta asociată solicitării de ștergere.
- Declanșare: Crearea unui document
- Implementare: functions/security_alerts.functions.js

### recordAccountDeletionStatusSecurityAlert

Înregistrează alerta pentru schimbarea stării ștergerii.
- Declanșare: Actualizarea unui document
- Implementare: functions/security_alerts.functions.js

### registerSecurityPushEndpoint

Asociază un endpoint push cu utilizatorul verificat.
- Declanșare: Apel din aplicație
- Implementare: functions/security_alerts.functions.js

### unregisterSecurityPushEndpoint

Elimină asocierea autorizată a endpointului push.
- Declanșare: Apel din aplicație
- Implementare: functions/security_alerts.functions.js

### getSecurityPushConfiguration

Returnează configurația publică și disponibilitatea canalului push.
- Declanșare: Apel din aplicație
- Implementare: functions/security_alerts.functions.js

### recordSecurityAction

Înregistrează o acțiune de securitate permisă.
- Declanșare: Apel din aplicație
- Implementare: functions/security_alerts.functions.js

### reportSecurityAlertEntry

Înregistrează decizia utilizatorului despre incidentul semnalat.
- Declanșare: Apel din aplicație
- Implementare: functions/security_alerts.functions.js

### processSecurityAlertDelivery

Procesează un job de livrare a alertei.
- Declanșare: Crearea unui document
- Implementare: functions/security_alert_delivery.js

### retrySecurityAlertDeliveries

Reia joburile de livrare eligibile după politica de încercări.
- Declanșare: Sarcină programată
- Implementare: functions/security_alert_delivery.js

### getSecurityCheckup

Derivă verificările și recomandările din semnalele reale ale contului.
- Declanșare: Apel din aplicație
- Implementare: functions/security_checkup.functions.js

### getTwoStepVerificationOverview

Returnează factorii și starea de protecție disponibile.
- Declanșare: Apel din aplicație
- Implementare: functions/two_step_verification.functions.js

### reconcileTwoStepVerificationState

Reconciliază starea de verificare în doi pași cu sursele server.
- Declanșare: Apel din aplicație
- Implementare: functions/two_step_verification.functions.js

### requestTwoStepEmailVerification

Creează o provocare email eligibilă cu expirare.
- Declanșare: Apel din aplicație
- Implementare: functions/two_step_verification.functions.js

### verifyTwoStepEmailCode

Verifică răspunsul la provocarea email.
- Declanșare: Apel din aplicație
- Implementare: functions/two_step_verification.functions.js

### completeTwoStepAccessVerification

Finalizează verificarea suplimentară pentru contextul accesului.
- Declanșare: Apel din aplicație
- Implementare: functions/two_step_verification.functions.js

### startAccountRecovery

Deschide un caz de recuperare în limitele politicii.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### updateAccountRecoveryReason

Actualizează motivul cazului de recuperare autorizat.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### selectAccountRecoveryMethod

Selectează o metodă eligibilă pentru cazul curent.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### verifyAccountRecoveryMethod

Verifică dovada metodei de recuperare selectate.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### completeAccountRecoveryPassword

Finalizează actualizarea parolei în cazul autorizat.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### selectAccountRecoveryIdentityMethod

Selectează metoda de verificare a identității.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### getAccountRecoveryCaseStatus

Returnează proiecția permisă a stării cazului.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### getTrustedSessionRecoveryRequests

Returnează cererile eligibile pentru o sesiune de încredere.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### decideTrustedSessionRecovery

Aplică decizia sesiunii eligibile asupra recuperării.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### listAccountRecoveryReviewQueue

Returnează coada de cazuri doar pentru rolul de revizuire autorizat.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### reviewAccountRecoveryCase

Aplică o decizie administrativă asupra cazului eligibil.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### getAccountRecoveryFollowup

Returnează pașii de securizare după recuperare.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### completeAccountRecoveryFollowup

Finalizează pașii de securizare acceptați pentru caz.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### getRecoveryMethodsOverview

Returnează metodele pregătite pentru recuperare.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### regenerateRecoveryCodes

Generează un set nou și înlocuiește codurile anterioare.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### disableRecoveryCodes

Dezactivează codurile de recuperare ale contului.
- Declanșare: Apel din aplicație
- Implementare: functions/account_recovery.functions.js

### cleanupAccountRecoveryCases

Curăță cazurile de recuperare expirate conform politicii.
- Declanșare: Sarcină programată
- Implementare: functions/account_recovery.functions.js

### getRecoveryContactsOverview

Returnează relațiile și invitațiile de recuperare permise.
- Declanșare: Apel din aplicație
- Implementare: functions/recovery_contacts.functions.js

### ensureProfileUsername

Asigură usernameul canonical și unic al profilului.
- Declanșare: Apel din aplicație
- Implementare: functions/recovery_contacts.functions.js

### inviteRecoveryContact

Creează invitația pentru contactul eligibil.
- Declanșare: Apel din aplicație
- Implementare: functions/recovery_contacts.functions.js

### respondToRecoveryContactInvite

Aplică răspunsul destinatarului invitației.
- Declanșare: Apel din aplicație
- Implementare: functions/recovery_contacts.functions.js

### removeRecoveryContact

Elimină relația de contact autorizată.
- Declanșare: Apel din aplicație
- Implementare: functions/recovery_contacts.functions.js

### decideRecoveryContactApproval

Aplică decizia contactului eligibil într-un caz de recuperare.
- Declanșare: Apel din aplicație
- Implementare: functions/recovery_contacts.functions.js

### beginRememberedDeviceRegistration

Creează challengeul pentru înregistrarea credențialei WebAuthn.
- Declanșare: Apel din aplicație
- Implementare: functions/remembered_device.functions.js

### completeRememberedDeviceRegistration

Verifică și salvează credențiala WebAuthn a utilizatorului.
- Declanșare: Apel din aplicație
- Implementare: functions/remembered_device.functions.js

### beginRememberedDeviceSignIn

Pregătește challengeul de autentificare WebAuthn.
- Declanșare: Apel din aplicație
- Implementare: functions/remembered_device.functions.js

### completeRememberedDeviceSignIn

Validează răspunsul WebAuthn și contextul accesului.
- Declanșare: Apel din aplicație
- Implementare: functions/remembered_device.functions.js

### refreshRememberedDeviceSecurityContext

Reîmprospătează contextul credențialei după verificările necesare.
- Declanșare: Apel din aplicație
- Implementare: functions/remembered_device.functions.js

### revokeRememberedDeviceCredential

Revocă o credențială autorizată.
- Declanșare: Apel din aplicație
- Implementare: functions/remembered_device.functions.js

### revokeAllRememberedDeviceCredentials

Revocă toate credențialele eligibile ale contului.
- Declanșare: Apel din aplicație
- Implementare: functions/remembered_device.functions.js

### cleanupExpiredRememberedDevices

Curăță credențialele și provocările expirate.
- Declanșare: Sarcină programată
- Implementare: functions/remembered_device.functions.js

### rememberedDeviceGateway

Gestionează ruta HTTP a accesului memorat în browser.
- Declanșare: Cerere HTTP
- Implementare: functions/remembered_browser.functions.js

### cleanupExpiredRememberedBrowsers

Curăță sesiunile memorate de browser expirate.
- Declanșare: Sarcină programată
- Implementare: functions/remembered_browser.functions.js

### getAccountLifecycleState

Returnează starea de activare și ștergere permisă utilizatorului.
- Declanșare: Apel din aplicație
- Implementare: functions/account_lifecycle.functions.js

### deactivateAccount

Aplică dezactivarea temporară autorizată.
- Declanșare: Apel din aplicație
- Implementare: functions/account_lifecycle.functions.js

### reactivateAccount

Reactivează contul în contextul permis.
- Declanșare: Apel din aplicație
- Implementare: functions/account_lifecycle.functions.js

### requestAccountDeletion

Înregistrează cererea eligibilă de ștergere.
- Declanșare: Apel din aplicație
- Implementare: functions/account_deletion.functions.js

### cancelAccountDeletion

Anulează cererea aflată încă în perioada permisă.
- Declanșare: Apel din aplicație
- Implementare: functions/account_deletion.functions.js

### processExpiredAccountDeletions

Procesează cererile ajunse la termenul de ștergere.
- Declanșare: Sarcină programată
- Implementare: functions/account_deletion.functions.js

### getAccessInformationOverview

Construiește rezumatul informațiilor proprii permis contului.
- Declanșare: Apel din aplicație
- Implementare: functions/access_information.functions.js

### searchPublicProfiles

Caută în indexul de profiluri publice permis.
- Declanșare: Apel din aplicație
- Implementare: functions/people_search.functions.js

### syncPublicProfileSearchIndex

Sincronizează proiecția publică după schimbarea profilului.
- Declanșare: Scrierea unui document
- Implementare: functions/people_search.functions.js

### backfillPublicProfileSearchIndex

Reface indexul public prin operație administrativă autorizată.
- Declanșare: Sarcină programată
- Implementare: functions/people_search.functions.js

### updateTrendingOnLegacyMessage

Actualizează agregarea de tendințe dintr-un mesaj legacy eligibil.
- Declanșare: Scrierea unui document
- Implementare: functions/trending.functions.js

### updateTrendingOnV2Message

Actualizează agregarea dintr-un mesaj V2 eligibil.
- Declanșare: Scrierea unui document
- Implementare: functions/trending.functions.js

### getDailyPrompt

Furnizează promptul zilnic folosit de jurnal.
- Declanșare: Apel din aplicație
- Implementare: functions/index.js

### analyzeVibe

Procesează cererea de reflecție a jurnalului prin integrarea configurată.
- Declanșare: Apel din aplicație
- Implementare: functions/index.js

### addFAQQuestion

Înregistrează o întrebare validată pentru FAQ.
- Declanșare: Apel din aplicație
- Implementare: functions/index.js

### publishFAQAnswerNotification

Publică notificarea unui răspuns FAQ eligibil.
- Declanșare: Actualizarea unui document
- Implementare: functions/index.js

### requestDataExport

Creează o cerere de arhivă pentru utilizator.
- Declanșare: Apel din aplicație
- Implementare: functions/index.js

### processDataExport

Construiește arhiva de date pentru cererea eligibilă.
- Declanșare: Scrierea unui document
- Implementare: functions/index.js

### getDataExportDownloadUrl

Returnează un URL temporar pentru arhiva proprie gata.
- Declanșare: Apel din aplicație
- Implementare: functions/index.js

### cleanupExpiredDataExports

Elimină arhivele și cererile expirate.
- Declanșare: Sarcină programată
- Implementare: functions/index.js

### getConversationOverviewV2

Returnează resursele și starea conversației V2 ale contului.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### getConversationDailyQuestV2

Returnează provocarea zilnică și starea ei eligibilă.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### completeConversationDailyQuestV2

Validează răspunsul și recompensa unică a provocării.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### getConversationAnalysisPageV2

Returnează acoperirea paginată din sesiuni confirmate fără scor semantic validat.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### setConversationAnalysisConsentV2

Actualizează acordul participantului pentru analiza sesiunii.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### startConversationV2

Validează cererea de matching și inițiază așteptarea sau sesiunea.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### resumeConversationV2

Reia proiecția sesiunii eligibile a participantului.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### cancelConversationV2

Anulează cererea de matching eligibilă.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### sendConversationMessageV2

Validează și persistă mesajul participantului cu deduplicare.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### editConversationMessageV2

Aplică editarea autorizată cu controlul reviziei.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### deleteConversationMessageV2

Aplică ștergerea autorizată cu controlul reviziei.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### endConversationV2

Închide sesiunea și finalizează evenimentele eligibile.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### extendConversationV2

Aplică prelungirea permisă și contabilitatea timpului pe server.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### moderateConversationV2

Aplică operația de moderare permisă asupra conversației.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### getConversationPulseV2

Returnează proiecția Pulse permisă participantului.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### advanceConversationPulseV2

Validează răspunsul și avansează runda Pulse eligibilă.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### sendConversationPromptV2

Persistă promptul valid din listă în sesiunea activă.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### getConversationGuessV2

Returnează proiecția permisă a rundei de ghicire.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### advanceConversationGuessV2

Validează alegerea sau indiciul și avansează runda eligibilă.
- Declanșare: Apel din aplicație
- Implementare: functions/conversation.functions.js

### getBillingConfiguration

Returnează configurația publică și disponibilitatea billingului.
- Declanșare: Apel din aplicație
- Implementare: functions/billing.functions.js

### createCheckoutSession

Creează Checkout Sandbox numai în contextul eligibil.
- Declanșare: Apel din aplicație
- Implementare: functions/billing.functions.js

### createBillingPortalSession

Creează portalul Sandbox pentru clientul Stripe al contului.
- Declanșare: Apel din aplicație
- Implementare: functions/billing.functions.js

### processBillingWebhookEvent

Procesează evenimentul din inbox și actualizează proiecțiile idempotente.
- Declanșare: Crearea unui document
- Implementare: functions/billing.webhook.js

### billingWebhook

Validează semnătura și primește evenimente Stripe în inbox.
- Declanșare: Cerere HTTP
- Implementare: functions/billing.webhook.js
