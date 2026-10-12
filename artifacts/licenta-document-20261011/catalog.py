"""Functional additions to the owner's existing 300 requirement catalog."""
MODULES=[]
def add(code,title,paths,purpose,firebase,state,items,result):
    MODULES.append(dict(code=code,title=title,paths=paths.split(';'),purpose=purpose,firebase=firebase,state=state,
        items=[(line[0],line[2:]) for line in items.strip().splitlines()],result=result))

EX='Există în cod; acceptarea completă se verifică separat.'
LOCAL='Implementare locală; nu reprezintă activare în versiunea publică.'
PLAN='Planificat; implementarea și acceptarea sunt activități rămase.'
TEST='Pagină de test; conținutul final și publicarea rămân de completat.'

add('NAV','Structura principală și navigarea','frontend/app/*;frontend/layout/*',
'Leagă ecranele Acasă, Căutare, Analiză, Premium, Profil, Realizări, Jurnal și Discover Me într-o interfață comună.',
'Auth furnizează identitatea sesiunii; datele personale sunt încărcate de modulele destinație. Hosting livrează shellul și fișierele modulelor.',EX,'''
M Încărcarea conținutului HTML și a controllerului fiecărei rute, cu inițializare și demontare.
M Păstrarea contextului de navigare la deschiderea meniurilor, sertarelor și subpaginilor.
G Anularea răspunsurilor și listenerelor vechi după schimbarea contului sau a paginii.
M Adaptarea layoutului la viewport, scroll și tastatură, inclusiv focusul după închiderea dialogurilor.
U Afișarea stărilor de încărcare, lipsă de date și eroare fără date demonstrative prezentate ca reale.
''','Fiecare ecran poate fi deschis și închis fără a păstra resursele sau informațiile contului anterior.')

add('TOP','Profil rapid meniu și notificări în bara principală','frontend/app_profile/*;frontend/app_notifications/*;frontend/more/*;frontend/app/app.*',
'Oferă comenzile din colțurile interfeței: identitatea curentă, meniul general și centrul de notificări.',
'Profilul citește datele utilizatorului; notificările folosesc colecția notifications și interogări după userId. Preferințele sunt separate de evenimentele primite.',EX,'''
M Sincronizarea avatarului și numelui între profilul rapid, Profil și editorul de profil.
U Deschiderea meniului și a comenzilor sale cu revenire în ecranul activ.
M Încărcarea notificărilor contului, ordonarea și marcarea stării citite fără a modifica notificările altui cont.
M Navigarea de la o notificare la destinația ei și tratarea destinațiilor care nu mai există.
G Dezabonarea de la notificări și eliminarea badgeurilor vechi la logout sau schimbare de cont.
''','Bara principală arată identitatea și evenimentele contului activ și conduce la comenzile relevante.')

add('PROV','Proverbul animat','frontend/app/app.*',
'Afișează succesiv proverbe în zona superioară a aplicației, cu traducere și animație.',
'Lista rawProverbs și spawnProverb sunt locale în app.script.js; nu se presupune o colecție Firebase de proverbe.',EX,'''
U Selectarea unui proverb din lista locală și folosirea cheii de traducere disponibile.
M Crearea și eliminarea elementelor animate fără acumulare de noduri și timeouturi.
M Adaptarea mișcării la preferința Reduce Motion și păstrarea unui text lizibil.
U Separarea mesajului decorativ de notificările și datele reale ale contului.
''','Proverbul circulă pe ecran fără să blocheze navigarea sau să fie prezentat drept notificare de sistem.')

add('AUTH','Înregistrare logare și cont invitat','frontend/login/*;frontend/login/firebase-config.js;functions/index.js',
'Creează conturi, autentifică utilizatori și gestionează accesul temporar de invitat.',
'Firebase Authentication gestionează email și parolă, identitatea anonimă și verificarea emailului. Firestore păstrează profilul și preferințele asociate UIDului.',EX,'''
M Validarea emailului, politicii de parolă și confirmării înaintea operației Auth.
G Crearea contului și inițializarea datelor fără profiluri parțiale sau duplicare la retry.
M Login, afișarea erorilor, persistența sesiunii și redirecționarea în shell după autentificare.
G Salvarea contului invitat prin asocierea credențialelor și păstrarea UIDului și a datelor existente.
M Verificarea emailului, retrimiterea mesajului și reîncărcarea stării după întoarcerea din link.
U Documentarea separată a elementelor de design din login_visual.script.js și a logicii de acces.
''','Utilizatorul ajunge la aplicație cu o identitate coerentă, iar contul invitat poate fi păstrat.')

add('REC','Recuperarea accesului din login','frontend/login/account_recovery*;frontend/login/mfa_challenge*;functions/account_recovery*;functions/two_step_access*',
'Conduce utilizatorul prin recuperare, verificarea identității și provocările de acces suplimentar.',
'Cloud Functions păstrează account_recovery_cases, rate limits, coada de revizuire și provocările; Auth aplică modificările credențialelor.',EX,'''
G Crearea cazului fără divulgarea existenței contului către un solicitant neautorizat.
G Alegerea și verificarea metodei de recuperare, cu expirare, număr limitat de încercări și protecție la replay.
G Confirmarea prin sesiune de încredere sau contact, fără drept de aprobare pentru solicitantul însuși.
G Separarea revizuirii administrative de operațiile accesibile utilizatorului obișnuit.
G Actualizarea parolei și efectuarea pașilor de securizare după recuperare.
M Tratarea cazurilor indisponibile, expirate, respinse și reluate fără succes fictiv.
''','Accesul se recuperează numai printr-un caz valid și verificări potrivite metodei alese.')

add('HOME','Acasă și panoul conversației','frontend/home/home.*;functions/daily-riddle.logic.js;functions/trending.*',
'Reunește pornirea conversației, timpul disponibil, progresul, provocarea zilnică și tendințele.',
'Varianta legacy citește datele contului și statisticile existente. Home folosește și Realtime Database pentru status/{uid}/connections, lastOnline și accountDeactivated, cu .info/connected și onDisconnect. Varianta V2 folosește overview, daily quest și recompense calculate de server.',EX,'''
U Afișarea salutului, stărilor idle, waiting și active și a navigării către ecranele asociate.
M Afișarea Time Bank și a progresului fără a reutiliza datele contului anterior.
G Rezolvarea provocării zilnice și acordarea recompensei o singură dată prin operație server verificată.
M Calcularea și afișarea tendințelor din date agregate, cu stări goale și fără text privat.
U Marcarea modurilor public și grup ca indisponibile dacă nu există un flux complet pentru ele.
M Separarea cardurilor vizuale, a datelor legacy și a sursei V2 în documentație și implementare.
''','Acasă arată resursele reale disponibile și oferă o intrare clară în conversație.')

add('CHAT','Conversația legacy','frontend/home/chat.script.js;frontend/home/chat.html;frontend/home/chat.css',
'Susține fluxul existent de potrivire și mesagerie folosit de interfața publică.',
'Clientul folosește waiting_users și chat_rooms, cu subcolecția mesajelor; operațiile client nu reprezintă autoritatea V2.',EX,'''
M Alegerea duratei, intrarea în așteptare și anularea căutării unui partener.
G Gestionarea listenerelor camerei și mesajelor, a reconectării și a închiderii conversației.
M Trimiterea mesajelor, validarea textului și afișarea erorilor de scriere fără duplicare vizuală.
M Actualizarea temporizatorului și tratarea părăsirii paginii sau a partenerului.
G Documentarea limitelor scrierilor directe client și a migrării către operații server autoritative.
''','Fluxul existent rămâne descris distinct, cu limitele sale de consistență și securitate.')

add('V2','Conversația V2 și matchingul autoritativ','frontend/home/chat-v2.script.js;frontend/app/conversation-pilot.mjs;functions/conversation.*',
'Mută potrivirea, starea conversației, mesajele, timpul și comenzile jocurilor pe server.',
'19 callables cu App Check; conversation_sessions, cereri și evenimente sunt gestionate de conversation.service.js. Accesul pilot este verificat și pe server.',LOCAL,'''
G Validarea contului activ, a grantului pilot și a participantului pentru fiecare comandă.
G Matching tranzacțional cu durate de 15, 30 sau 45 de minute, lease de așteptare și blocări reciproce.
G Trimiterea mesajelor cu ID de client și deduplicare, limită de text și rate limit.
G Editarea și ștergerea cu operationId și expectedRevision, fără a accepta un autor fals.
G Reluarea, anularea și închiderea sesiunii cu stări terminale idempotente.
G Prelungirea timpului și recompensele pe baza soldului și evenimentelor verificate de server.
M Activarea adaptorului local numai în contextul pilot permis și păstrarea explicită a variantei publice legacy.
''','O comandă validă produce o singură tranziție server, iar clientul afișează starea confirmată.')

add('LIB','Biblioteca de conversație și emoji','frontend/home/conversation-catalog.mjs;frontend/home/conversation-library.mjs;frontend/home/chat-emoji-picker.mjs;frontend/home/emoji-catalog.generated.mjs;tools/generate-chat-emoji-catalog.mjs',
'Oferă opt pachete cu 64 de întrebări RO și EN și un selector de emoji.',
'IDurile stabile ale întrebărilor intră în cameră prin planPromptSend sau comanda V2; istoricul local se separă pe cont.',EX,'''
M Căutarea și filtrarea pachetelor fără a schimba IDurile întrebărilor deja utilizate.
G Trimiterea promptului numai în camera activă, cu validare și prevenirea dublării aceleiași operații.
M Navigarea cu tastatura, focusul dialogului și închiderea la schimbarea camerei.
M Căutarea, categoriile și încărcarea eficientă a catalogului Unicode de emoji.
U Păstrarea bibliotecii în Acasă, separată de configurarea privată Discover Me.
''','Partenerii primesc prompturi identificabile, iar selectorul poate fi folosit fără blocarea conversației.')

add('PULSE','Conversation Pulse','functions/conversation.pulse.js;functions/conversation.service.js;frontend/home/chat-v2.script.js;frontend/analysis/revealed-game-events.mjs',
'Coordonează rundele de alegeri și dezvăluirea rezultatului după răspunsul ambilor participanți.',
'Serverul păstrează pulse_answers și starea rundei; rezultatele revelate sunt proiectate separat pentru observații.',LOCAL,'''
G Validarea participantului, ordinii rundei, versiunii și stării active înainte de fiecare răspuns.
G Păstrarea răspunsului partenerului inaccesibil până la dezvăluirea permisă.
G Dezvăluirea atomică după ambele răspunsuri și gestionarea retryului fără avansare dublă.
M Afișarea alegerilor comune și a diferențelor fără scoruri de personalitate sau compatibilitate.
G Emiterea evenimentelor confirmate pentru recompense și analiză fără a exporta răspunsuri ascunse.
''','Runda oferă un rezultat comun numai după îndeplinirea regulii de dezvăluire.')

add('GUESS','Jocul de descoperire','functions/conversation.guess.js;functions/conversation.service.js;frontend/home/chat-v2.script.js',
'Folosește preferințele permise pentru o rundă de ghicire cu indicii și rezultat verificat.',
'Serverul validează snapshotul Discovery și guess_answers; documentul privat editabil nu este rezultatul jocului.',LOCAL,'''
G Construirea unui snapshot server din răspunsurile valide și permisiunile de dezvăluire curente.
G Ascunderea răspunsului înainte de momentul permis și folosirea vârstei fără publicarea datei nașterii.
G Validarea ghicirilor, indiciilor, numărului de încercări și avansării rundei.
G Acordarea recompensei și a rezultatului prima încercare sau după indiciu din evenimente server.
M Tratarea preferințelor lipsă, retragerii permisiunii și închiderii camerei.
''','Jocul dezvăluie numai informația aprobată și înregistrează rezultatul fără a expune documentul privat.')

add('DISC','Discover Me și informațiile private','frontend/discovery/*;functions/conversation.guess.js',
'Permite completarea a șase răspunsuri personale și alegerea informațiilor care pot fi folosite în joc.',
'Document owner-only users/{uid}/private/discovery; schemaVersion, revision, answers și enabledFacts. Exportul și ștergerea contului trebuie să includă documentul.',LOCAL,'''
M Validarea datei nașterii și a vârstei derivate, fără publicarea datei complete.
M Editarea separată a hobbyului, muzicii, weekendului, locului preferat și băuturii, cu alegeri permise.
G Salvarea tranzacțională cu revision și mesaj de conflict când două sesiuni editează simultan.
G Control independent de dezvăluire pentru fiecare dintre cele șase informații.
G Izolarea sesiunii pe UID și mount și ignorarea răspunsurilor vechi după navigare sau schimbare de cont.
M Previzualizarea informațiilor permise și tratarea documentelor lipsă sau cu versiune neacceptată.
''','Preferințele rămân private, iar jocurile primesc doar o proiecție validată și permisă.')

add('SEARCH','Căutarea utilizatorilor','frontend/search/*;functions/people_search.*',
'Găsește profiluri publice printr-un index separat de informațiile private.',
'searchPublicProfiles citește public_profile_search; triggerele și backfillul întrețin indexul. search_history_entries are expirare și verificări de proprietar.',EX,'''
M Normalizarea numelui și usernameului, debounce și anularea rezultatelor cererilor vechi.
G Excluderea profilurilor restricționate, dezactivate, în ștergere și blocate conform politicii.
G Limitarea căutărilor și a câmpurilor returnate, fără expunerea emailului sau informațiilor private.
M Deschiderea Profilului rezultatului și tratarea unui profil care devine indisponibil.
M Înregistrarea și ștergerea istoricului contului fără partajare între utilizatori.
''','Căutarea returnează numai date publice permise și nu interoghează profilul privat complet.')

add('PROFILE','Profilul și conexiunile','frontend/profil/*;frontend/profile_identity.runtime.js;frontend/profile_avatar.runtime.js;frontend/profile_presence.runtime.js;frontend/visibility/*',
'Prezintă identitatea publică, prima impresie, conexiunile și progresul în realizări.',
'Profilul și conexiunile sunt citite din Firestore; publicarea și căutarea trebuie să respecte vizibilitatea. Rezumatul client nu este sursă autoritativă pentru analiza V2.',EX,'''
M Separarea profilului propriu de profilul altuia și a comenzilor permise în fiecare context.
G Aplicarea aceleiași politici de vizibilitate și blocare în Profil, Căutare și preview.
M Încărcarea avatarului, usernameului, biografiei, intereselor și primei impresii fără valori demo.
M Afișarea listei conexiunilor și a comenzilor de interacțiune conform stării relației.
G Alimentarea realizărilor din progres verificat și separarea contoarelor legacy editabile de rezultatele server.
U Explicarea statusului declarat de prezență fără a-l confunda cu o sesiune online măsurată.
''','Profilul afișat corespunde contextului și regulii de acces a utilizatorului vizitat.')

add('ANALYTICS','Analiză și cele opt centre','frontend/analytics/*;frontend/analytics/neural/*;frontend/analysis/*;functions/conversation.analysis.js',
'Afișează o reprezentare cu Claritate, Continuitate, Ascultare, Reciprocitate, Expresivitate, Ritm, Clarificare și Reflecție.',
'Sursa V2 citește acoperire din sesiuni și evenimente confirmate; parseOverview respinge scorurile nevalidate. Cele opt valori sunt în prezent null.',LOCAL,'''
G Validarea contractului schemaVersion 2 și a sursei, a celor opt IDuri și a numărătorilor de acoperire.
M Afișarea diferenței dintre lipsă de dovezi, date în colectare și eroare de încărcare.
M Selectarea unui centru și afișarea explicației sale fără interpretare psihometrică.
G Agregarea per utilizator cu fereastră, proveniență, incertitudine și tratarea contradicțiilor înainte de acceptarea scorurilor.
M Adaptarea automată a graficii la viewport, performanță și preferința de mișcare redusă.
U Păstrarea controalelor density, glow și speed în mediul de dezvoltare.
''','Analytics prezintă numai informația acceptată de contract; lipsa scorului rămâne vizibilă.')

add('EVAL','Observații și evaluator contextual local','frontend/analysis/*;tools/qa/evaluate-contextual-output.mjs;tools/qa/run-local-contextual-eval.mjs',
'Separă observațiile deterministe de interpretarea contextuală atribuită unor dovezi.',
'Baselineul local RO și EN procesează în memorie mesaje confirmate și evenimente revelate; textul și candidații semantici nu sunt sincronizați în Firestore.',LOCAL,'''
G Construirea oportunităților numai din camera confirmată, cu acordul ambilor participanți.
G Atașarea IDurilor dovezilor aceleiași oportunități și eliminarea textului brut din proiecțiile rezultate.
M Calcularea observațiilor structurale, alternanței, medianelor și intervalelor fără a le transforma în emoții sau personalitate.
G Abstinența evaluatorului când dovezile sunt insuficiente, ambigue sau în afara regulilor RO și EN.
G Invalidarea candidaților după editare, ștergere, retragerea consimțământului, închiderea camerei ori schimbarea contului.
G Evaluarea independentă pe conversații private annotate RO și EN, cu praguri fixate înainte și analiză a erorilor.
''','Fiecare interpretare acceptată trebuie să aibă dovezi și limite explicite; contractele sintetice nu dovedesc calitatea semantică.')

add('E2EE','Criptarea mesajelor și modelul pe dispozitiv','docs/e2ee-on-device-semantic-implementation-plan-2026-10-11.md',
'Definește extensia solicitată pentru mesaje private criptate între participanți și analiză locală.',
'Firestore transportă în viitor envelope criptate; în implementarea curentă mesajele V2 conțin încă text în clar. Auth și App Check nu realizează E2EE.',PLAN,'''
G Alegerea și validarea protocolului de identitate, chei, prekeys, autentificare reciprocă și forward secrecy.
G Definirea formatului criptat pentru trimitere, editare și ștergere fără fallback tăcut la text în clar.
G Proiectarea recuperării și a accesului de pe mai multe dispozitive fără a inventa chei recuperabile de server.
G Migrarea datelor existente și păstrarea separată a regulilor pentru secretele jocurilor.
G Evaluarea modelului local, a memoriei, latenței, licenței și calității înainte de încărcarea sa în aplicație.
G Stabilirea unui contract de consimțământ și rezultate locale care să nu permită realizări autoritative falsificate de client.
''','Extensia devine implementată numai după un protocol verificat, migrare și probe reale; în prezent este un plan.')

add('ACH','Realizări și progres','frontend/achievements/*;frontend/themes/achievement*;functions/conversation.rewards.js',
'Afișează realizările, pragurile, progresul și evidențierea unui rezultat pe profil.',
'Motorul legacy citește și actualizează contoare client; V2 derivă recompense din evenimente server. Cele două surse trebuie diferențiate.',EX,'''
M Afișarea celor 11 definiții, categoriilor și pragurilor, cu traduceri RO și EN.
M Calcularea progresului până la următorul prag și gestionarea progresului nul.
M Afișarea notificării de deblocare o singură dată și alegerea realizării evidențiate în Profil.
G Migrarea mesajelor, rundelor, timpului și streakului la evenimente eligibile confirmate, fără a încredința totalul clientului.
G Sincronizarea aceluiași progres în Acasă, Realizări și Profil și invalidarea cacheului pe cont.
U Separarea criteriilor de activitate de evaluările semantice și psihologice.
''','Progresul are definiții explicite și o sursă cunoscută, fără recompense bazate pe scoruri inventate.')

add('JOURNAL','Jurnalul personal','frontend/vibe_journal/*;functions/index.js',
'Oferă promptul zilnic, reflecția personală, o reprezentare vizuală și arhiva utilizatorului.',
'getDailyPrompt și analyzeVibe sunt apelurile backend existente; user_journal păstrează istoricul. Existența apelului nu dovedește disponibilitatea unui furnizor AI.',EX,'''
M Încărcarea promptului din cache și backend, cu fallback explicit și izolare pe cont.
M Validarea textului introdus și trecerea între introducere, procesare, rezultat și arhivă.
G Documentarea datelor trimise la analyzeVibe și a erorilor de configurare sau răspuns înainte de a afirma funcționarea integrării.
M Salvarea și ștergerea unei intrări proprii, inclusiv imaginea și reflecția asociată.
M Sanitizarea textelor și imaginilor înainte de afișare și eliberarea listenerelor și animațiilor.
''','Utilizatorul poate consulta propriul jurnal; o integrare indisponibilă produce o stare explicată.')

add('PREMIUM','Premium și accesul la beneficii','frontend/premium/*;frontend/billing/*;functions/billing.*',
'Prezintă planurile și beneficiile și reflectă drepturile de abonament confirmate de backend.',
'subscription_entitlements și billing_transactions sunt proiecții server. Checkout și portalul sunt Stripe Sandbox, cu verificări de tester și configurare.',EX,'''
U Prezentarea planului gratuit și Premium fără promisiuni pentru beneficii neimplementate.
G Citirea drepturilor din entitlement server, fără acordarea Premium printr-un câmp client.
G Blocarea achiziției când Sandboxul, testerul sau configurația necesară nu sunt valide.
G Validarea URLurilor pentru Checkout, portal și facturi înainte de navigare externă.
G Procesarea idempotentă a evenimentelor Stripe și tratarea anulării, erorilor, rambursării și disputelor.
M Păstrarea separată a activării comerciale de validarea tehnică Sandbox.
''','Ecranul reflectă drepturile reale; achizițiile comerciale rămân neactivate.')

add('FEED','Live Vibe Feed și comunitatea','frontend/app_feed/*;frontend/community/*;frontend/ads/*',
'Afișează și administrează conținutul comunității, comentariile, reacțiile și raportările.',
'live_feed, comentarii, reacții și live_feed_reports sunt legăturile observate. Regula legacy live_feed este largă pentru utilizatori autentificați și necesită întărire.',EX,'''
M Publicarea unui mesaj și afișarea identității sau anonimatului conform opțiunii permise.
G Validarea lungimii, a câmpurilor, a autorului și sanitizarea conținutului pentru prevenirea XSS.
M Citirea paginată, comentariile, reacțiile și ștergerea conținutului propriu.
G Raportarea, blocarea și moderarea fără a da clientului drept de modificare asupra oricărui conținut.
G Separarea plasamentelor publicitare eligibile de conversație, jurnal, analiză și informația privată.
M Tratarea postărilor indisponibile și a listenerelor după închiderea panoului.
''','Fluxul comunității este distinct de datele conversației private și are o politică explicită de moderare.')

add('EDIT','Editarea profilului','frontend/profile_content/*;frontend/profile_identity.runtime.js;frontend/profile_avatar.runtime.js',
'Editează prezentarea publică și arată o previzualizare a profilului.',
'Firestore păstrează câmpurile profilului; usernameul canonical și indexurile sunt gestionate prin ensureProfileUsername și sincronizarea profilului public.',EX,'''
M Validarea separată a numelui, usernameului, biografiei, websiteului, genului și a maximum trei interese.
M Editarea primei impresii și a motto-ului și calcularea indicatorului de completare din câmpurile existente.
G Verificarea unicității usernameului și tratarea conflictelor fără pierderea identității.
M Încărcarea avatarului cu limite de fișier și fallback sigur când imaginea lipsește.
M Salvarea modificărilor cu feedback real și actualizarea Profilului și a barei principale.
''','Profilul public reflectă câmpurile valide salvate și nu expune informația privată Discover Me.')

add('VIS','Vizibilitatea profilului','frontend/visibility/*',
'Aplică modul restricționat profilului și destinațiilor care îl pot expune.',
'Serviciul visibility.service.js normalizează preferința; Firestore și indexul public trebuie să aplice aceeași regulă de acces.',EX,'''
M Citirea și salvarea controlului Restricted Profile Mode pentru contul activ.
G Aplicarea protecției în Profil, Căutare, conexiuni și previzualizări, inclusiv după schimbarea preferinței.
M Explicarea efectului opțiunii și revenirea la starea confirmată când salvarea eșuează.
G Verificarea accesului cu două conturi și la nivel de reguli, nu numai prin ascunderea elementelor UI.
''','Un profil restricționat nu continuă să fie expus printr-o altă pagină a aplicației.')

add('AVATAR','Avatarul','frontend/avatar/*;frontend/profile_avatar.runtime.js',
'Compune avatarul din piele, păr, față, ținută, accesorii și fundal.',
'Compoziția se leagă de datele profilului; imaginile și fallbackurile sunt consumate de runtimeul comun de avatar.',EX,'''
U Selectarea fiecărei categorii și previzualizarea combinației curente.
M Generarea aleatorie și resetarea fără modificarea altor câmpuri ale profilului.
M Salvarea compoziției pentru UIDul curent și încărcarea ei la redeschidere.
M Actualizarea avatarului în Profil, bara principală și editor fără cache între conturi.
''','Aceeași compoziție de avatar este afișată în toate locurile care prezintă utilizatorul.')

add('SAVED','Conținutul salvat','frontend/saved_content/*',
'Organizează materialele media, linkurile și stickerele păstrate de utilizator.',
'saved_items este filtrată după uid și tip; indexurile compuse includ timestamp descendent și opțional mediaType.',EX,'''
M Filtrarea separată pe Media, Links și Stickers și pe fotografii sau videoclipuri.
M Ordonarea și încărcarea elementelor proprii cu stări goale explicate.
G Validarea URLurilor și a surselor media înainte de preview sau deschidere.
M Eliminarea unui element și actualizarea listei fără a modifica elementele altui utilizator.
''','Conținutul salvat poate fi regăsit pe categorii și aparține numai contului activ.')

add('NOTIF','Preferințele de notificare','frontend/notifications/*;frontend/notification*;frontend/firebase-messaging-sw.js',
'Configurează mesajele, interacțiunile, conexiunile, timpul și actualizările aplicației.',
'Preferințele contului se salvează în Firestore; permisiunea browserului și înregistrarea endpointului push sunt condiții separate.',EX,'''
M Salvarea independentă a categoriilor de notificări și reîncărcarea opțiunilor contului.
G Solicitarea permisiunii browserului numai după o acțiune explicită și tratarea stării denied.
G Înregistrarea și eliminarea endpointului push legat de utilizator și service worker.
M Separarea notificărilor opționale de evenimentele esențiale de securitate și cont.
G Dezabonarea runtimeului și resetarea stării la logout sau schimbare de cont.
''','Preferința utilizatorului, permisiunea browserului și canalul push au stări distincte și coerente.')

add('EMOT','Emoțiile preferate','frontend/preferred_emotions/*',
'Permite selectarea unor preferințe emoționale declarate de utilizator.',
'Preferințele sunt date editabile ale contului; nu constituie observații ale evaluatorului contextual.',EX,'''
U Selectarea și deselectarea opțiunilor disponibile și comanda de golire.
M Salvarea și încărcarea alegerilor cu feedback pentru erori.
G Separarea auto-declarării de inferențele analizei și de premiile autoritative.
''','Preferințele exprimă alegerea utilizatorului, fără a fi prezentate ca evaluare a conversației.')

add('REGION','Țara și regiunea','frontend/country_region/*',
'Gestionează preferința geografică printr-o listă cu căutare.',
'Preferința este asociată contului; alegerea țării nu este o localizare GPS confirmată.',EX,'''
U Căutarea și selectarea țării sau regiunii din catalogul disponibil.
M Persistarea valorii normalizate și încărcarea selecției anterioare.
U Explicarea caracterului declarat și evitarea accesului GPS implicit.
''','Aplicația păstrează alegerea de regiune fără a inventa o poziție fizică.')

add('TIME','Managementul timpului și limita zilnică','frontend/time_management/*;frontend/time_management/time_tracker.script.js;frontend/daily_limit/*',
'Prezintă utilizarea aplicației și permite stabilirea unei limite zilnice.',
'usageHistory și preferințele de limită țin de utilizare; soldul Time Bank al conversației V2 este separat și calculat de server.',EX,'''
M Înregistrarea intervalelor de utilizare cu pauză și reluare la schimbarea vizibilității documentului.
M Afișarea totalului și a graficului săptămânal din istoricul real al contului.
M Configurarea limitei zilnice, inclusiv starea Off, și aplicarea avertizării conform politicii.
G Prevenirea contabilizării duble între file și la retry și separarea de timpul recompensat în conversație.
''','Utilizarea și limita zilnică sunt inteligibile și nu modifică arbitrar soldul conversațiilor.')

add('LANG','Limba','frontend/language/*;frontend/themes/language_manager.script.js',
'Selectează limba interfeței și aplică dicționarele comune.',
'Preferința contului și cacheul local sunt încărcate de managerul de limbă; dicționarele nu necesită o interogare Firebase per text.',EX,'''
U Căutarea și alegerea limbii și afișarea selecției actuale.
M Traducerea textelor statice și dinamice, a placeholderelor și etichetelor accesibile.
M Persistarea limbii pe cont și sincronizarea după navigare sau schimbarea sesiunii.
U Identificarea cheilor lipsă și păstrarea unui fallback lizibil.
''','Schimbarea limbii se aplică tuturor componentelor care folosesc managerul comun.')

add('CURR','Moneda','frontend/currency/*;frontend/billing/billing.logic.js',
'Păstrează moneda preferată pentru afișare.',
'Preferința UI nu modifică valuta facturilor sau prețurilor validate de Stripe.',EX,'''
U Căutarea și selectarea codului de monedă și a etichetei sale.
M Persistarea preferinței și formatarea valorilor folosind codul valid.
G Separarea preferinței de afișare de moneda tranzacției și evitarea unei conversii fără sursă verificată.
''','Valuta afișată și valuta facturii rămân identificabile.')

add('EXPLICIT','Conținutul explicit','frontend/explicit_content/*',
'Configurează estomparea previewurilor și ascunderea materialelor sensibile.',
'Preferințele contului sunt separate de clasificarea și moderarea conținutului; un toggle nu este un detector de conținut.',EX,'''
M Citirea și salvarea opțiunilor Blur Previews și Hide Sensitive Media.
M Aplicarea preferințelor în locurile care afișează conținut etichetat și revenirea la valorile implicite.
G Definirea sursei etichetei de conținut sensibil înainte de a afirma filtrare automată completă.
''','Utilizatorul controlează afișarea conținutului deja clasificat, cu limita mecanismului explicată.')

add('ACCESS','Accesibilitatea și tema','frontend/accessibility/*;frontend/themes/theme_manager.script.js',
'Configurează tema, dimensiunea textului, contrastul, mișcarea, focusul și anunțurile.',
'Managerul normalizează și persistă preferințele contului; cacheul local accelerează afișarea și nu confirmă singur salvarea server.',EX,'''
M Aplicarea Light și Dark și a dimensiunii textului în shell, pagini și dialoguri.
M Aplicarea contrastului ridicat și a indicatorului de focus fără a ascunde conținutul.
M Aplicarea Reduce Motion în avatar, proverb, jurnal și reprezentarea neurală.
M Gestionarea anunțurilor pentru tehnologii asistive și a revenirii la valorile implicite.
M Verificarea tastaturii, ordinii focusului și a dialogurilor la zoom și pe viewport mic.
''','Preferințele sunt coerente între module și pot fi folosite fără mouse.')

add('SECCTR','Securitatea contului','frontend/account_security/*;frontend/security_alerts.bootstrap.js',
'Prezintă un centru comun pentru starea de protecție și pașii de securizare.',
'Datele se leagă de Auth, securitatea sesiunii, verificările și paginile avansate; un indicator vizual nu substituie răspunsul backend.',EX,'''
M Afișarea verificărilor disponibile și a recomandărilor derivate din datele reale ale contului.
M Navigarea la parolă, verificare în doi pași, dispozitive și recuperare.
G Diferențierea contului invitat, a erorii backend și a protecției confirmate.
M Reîmprospătarea stării după o acțiune de securitate fără a afișa succes anticipat.
''','Utilizatorul vede ce este verificat și ce acțiune poate face în continuare.')

for code,title,path,subject in [
 ('TERMS','Termeni și condiții','terms_and_conditions','condițiile de utilizare'),
 ('PRIVACY','Politica de confidențialitate','privacy_policy','prelucrarea și drepturile asupra datelor'),
 ('COOKIES','Politica cookies','cookies_policy','stocarea locală și consimțământul')]:
    add(code,title,f'frontend/{path}/*;frontend/legal_center/*',f'Afișează pagina pentru {subject}.',
    'Pagina informativă nu dovedește existența unui registru de consimțământ sau conformitatea unei integrări externe.',TEST,
    f'''U Păstrarea navigării, structurii și traducerilor paginii de test.
M Inventarierea comportamentului real al aplicației relevant pentru {subject}.
G Înlocuirea conținutului de test cu un text final potrivit datelor și integrărilor efective.
M Verificarea versiunii și a eventualei confirmări a utilizatorului înainte de publicarea finală.
''','Pagina este accesibilă, iar starea de test rămâne explicită până la finalizare.')

add('SAFE','Centrul de siguranță','frontend/safety_center/*',
'Prezintă ghiduri, limitele interacțiunilor și accesul la raportare și blocare.',
'Conținutul ghidurilor este local; operațiile efective de raportare și blocare au date și reguli proprii.',EX,'''
U Organizarea ghidurilor și a situațiilor descrise fără informații personale reale.
M Navigarea către raportarea unei probleme și administrarea utilizatorilor blocați.
G Separarea recomandărilor informative de o acțiune efectivă de moderare.
''','Ghidurile conduc către controalele aplicabile și nu promit o intervenție care nu există.')

add('BLOCK','Utilizatorii blocați','frontend/blocked_users/*;frontend/visibility/*;functions/conversation.service.js',
'Administrează lista persoanelor care nu trebuie să poată interacționa în contexte interzise.',
'Lista de blocări a contului este citită de UI și trebuie verificată de matching și de politica profilului.',EX,'''
M Citirea listei și afișarea profilurilor disponibile cu fallback pentru conturile șterse.
G Aplicarea blocării în căutare, profil și matching V2 în ambele direcții.
M Deblocarea cu confirmare și revenirea la starea server dacă operația eșuează.
G Verificarea cu două conturi, inclusiv un partener aflat deja în așteptare.
''','Blocarea influențează interacțiunea efectivă, nu numai afișarea listei.')

add('ABOUT','Informații despre aplicație și verificări','frontend/about_app/*;frontend/app_updates/*',
'Oferă informațiile despre aplicație, legăturile externe și versiunea afișată.',
'Datele locale de versiune nu confirmă singure ce build este publicat în Hosting.',EX,'''
U Afișarea numelui, informațiilor și legăturilor disponibile în pagina despre aplicație.
M Verificarea destinațiilor externe și evitarea identificării unei legături de test ca serviciu activ.
M Legarea versiunii afișate de un build verificabil și documentarea testelor relevante.
''','Utilizatorul poate identifica aplicația și versiunea demonstrată.')

add('SHARE','Distribuirea aplicației și codul QR','frontend/share_app/*;frontend/qr/*',
'Oferă copiere, distribuire și reprezentarea QR a unei legături.',
'share_events poate consemna evenimente; URLul de profil construit local trebuie verificat față de domeniul și rutele publicate.',EX,'''
M Copierea și distribuirea prin APIul disponibil, cu fallback la lipsa permisiunii.
G Validarea domeniului și a rutei invitației sau profilului înainte de generarea QRului.
M Generarea QRului și aplicarea temei fără a include email sau identificatori privați.
U Afișarea rezultatului copiat numai după confirmarea operației browserului.
''','Legătura distribuită deschide o destinație reală și conține numai date permise.')

add('UPDATES','Actualizările aplicației','frontend/app_updates/*',
'Prezintă versiunea și informațiile de actualizare disponibile.',
'Hosting livrează fișierele și controlează cacheul; pagina nu instalează automat un produs nativ.',EX,'''
U Afișarea informațiilor de versiune și a stării celei mai recente actualizări.
M Reîmprospătarea sigură a paginii și verificarea fișierelor servite când există o versiune nouă.
M Tratarea diferenței dintre datele locale afișate și versiunea publicată.
''','Informația despre actualizare este legată de livrarea reală a aplicației web.')

add('REPORT','Raportarea unei probleme','frontend/report_issue/*',
'Colectează categoria, frecvența, descrierea și capturile opționale ale unei probleme.',
'support_reports păstrează raportul; atașamentele și datele tehnice trebuie limitate și protejate în serviciul efectiv folosit.',EX,'''
M Validarea categoriei, frecvenței și a descrierii de maximum 2000 de caractere.
M Acceptarea a maximum trei capturi de maximum 5 MB fiecare și respingerea formatelor nepermise.
G Obținerea acordului pentru informațiile tehnice și evitarea secretelor și a textelor private în raport.
G Legarea raportului de autor și protejarea datelor de citirea altor utilizatori.
M Afișarea stării trimis, în curs sau eroare din rezultatul efectiv al operației.
''','Problema este înregistrată cu informația necesară și fără expunere accidentală de date private.')

add('FAQ','Întrebări și răspunsuri','frontend/faq/*;functions/index.js',
'Oferă căutare în întrebările generale, recente și ale comunității.',
'addFAQQuestion și publishFAQAnswerNotification sunt operațiile backend de întrebare și notificare a răspunsului.',EX,'''
U Căutarea și filtrarea întrebărilor pe categoriile disponibile.
G Validarea unei întrebări noi și restricționarea publicării răspunsurilor administrative.
M Notificarea autorului după un răspuns publicat și prevenirea notificărilor duplicate.
M Tratarea listei goale, încărcării și erorii fără răspunsuri fictive.
''','Întrebările și răspunsurile pot fi urmărite până la operația care le-a creat sau publicat.')

add('ACT','Activitatea ta','frontend/activity_log/*',
'Prezintă evenimentele și conținutul relevant pentru contul curent.',
'users/{uid}/activity_logs și colecțiile proprii sunt sursele observate; istoricul de activitate este separat de securitatea loginurilor.',EX,'''
M Afișarea și filtrarea activității, inclusiv opțiunile pentru toate sau cele salvate.
G Restrângerea interogărilor la cont și la tipurile de evenimente permise.
M Deschiderea conținutului asociat și tratarea unei destinații șterse sau restricționate.
G Includerea istoricului propriu în politica de export și ștergere a contului.
''','Istoricul reflectă activitatea disponibilă a utilizatorului fără acces la evenimentele altor conturi.')

add('ACCOUNTS','Adăugarea gestionarea și deconectarea contului','frontend/add_account/*;frontend/sign_out/*;frontend/app/app.*',
'Oferă accesul la conectare, înregistrare și ieșirea din sesiunea curentă.',
'Auth gestionează sesiunea; users/{uid}/linked_accounts este o asociere de date, nu dovada că există autentificare multiplă simultană.',EX,'''
M Navigarea către conectarea sau crearea unui cont și explicarea efectului asupra sesiunii active.
G Închiderea sesiunii și a runtimeurilor, listenerelor și cacheurilor legate de UID.
G Revalidarea accesului după schimbarea contului, inclusiv în sertare și pagini care erau deja deschise.
M Documentarea diferenței dintre o asociere de conturi și un mecanism complet de schimbare a identității.
''','Operațiile asupra contului nu păstrează accesul la datele sesiunii anterioare.')

add('PERMS','Permisiunile dispozitivului','frontend/app_permissions/*',
'Afișează comenzile pentru cameră, microfon și geolocalizare.',
'Permisiunile aparțin browserului. Etichetele despre apeluri, voce și hartă nu dovedesc existența acestor funcții complete.',EX,'''
M Citirea stării permis, refuzat sau necunoscut pentru fiecare resursă suportată.
G Solicitarea accesului numai din acțiunea explicită și oprirea streamurilor după verificare.
M Tratarea lipsei suportului, a refuzului și a schimbării permisiunii.
G Separarea permisiunii dispozitivului de politica de stocare Firebase și de funcția de produs care o folosește.
''','Interfața descrie corect permisiunea browserului fără a activa implicit o resursă.')

add('ADV','Setările avansate și categoriile','frontend/advanced_settings/advanced_settings.*;frontend/advanced_settings/advanced_settings_placeholder.script.js',
'Organizează cele șase categorii și navigarea către subpaginile individuale.',
'Controllerul de navigare este local; fiecare subpagină are propriile apeluri și drepturi Firebase.',EX,'''
U Deschiderea separată a Contact Information, Password and Security și Account Ownership.
U Deschiderea separată a Ads Preferences, Information and Permissions și Payments and Subscriptions.
M Gestionarea revenirii, focusului și demontării subpaginii fără listener dublu.
U Identificarea subpaginilor de test și evitarea prezentării unui placeholder drept funcție terminată.
''','Orice subpagină are o destinație identificabilă și o stare explicită.')

add('CONTACT','Contact Information și emailul','frontend/advanced_settings/contact_information/*;frontend/advanced_settings/contact_information/email_address/*;functions/index.js',
'Administrează emailul și salvarea contului invitat. Categoria are în prezent o singură intrare funcțională Email Address.',
'Auth furnizează emailul și starea verificată; prepareEmailChangeResume, resumeEmailChangeSession și getEmailChangeStatus gestionează reluarea securizată.',EX,'''
M Afișarea adresei și stării de verificare numai pentru proprietarul autentificat.
G Conversia contului invitat cu email și parolă, păstrând UIDul și alegerea numelui public.
G Schimbarea emailului după reautentificare și verificarea noului email prin link.
G Reluarea sesiunii de schimbare cu token de unică folosință, expirare și verificări de proprietar.
M Retrimiterea verificării, reîncărcarea statusului și tratarea linkului expirat sau consumat.
U Eliminarea promisiunii unei subpagini de telefon dacă ea nu există în categoria curentă.
''','Emailul schimbat este confirmat de Auth, iar fluxul invitat păstrează datele contului.')

add('PASS','Password and Security și schimbarea parolei','frontend/advanced_settings/password_security/password_security.*;frontend/advanced_settings/password_security/change_password/*',
'Prezintă cele opt opțiuni de securitate și actualizează parola unui cont eligibil.',
'Firebase Auth efectuează reautentificarea, updatePassword și resetarea prin email; invitatul trebuie întâi să salveze contul.',EX,'''
U Navigarea distinctă către Parolă, Login Activity, Security Alerts, Security Checkup, Trusted Devices, Two Step, Recovery Methods și Recovery Contacts.
G Validarea parolei curente, noii parole și confirmării înainte de updatePassword.
G Tratarea reautentificării suplimentare și a provocării MFA când contul o cere.
M Trimiterea resetării prin email fără succes afișat înainte de confirmarea operației.
M Afișarea stării invitat sau furnizor necompatibil și direcționarea către opțiunea potrivită.
''','Parola este schimbată printr-un flux Auth autorizat și verificat, nu prin salvarea unui câmp Firestore.')

add('LOGINACT','Login Activity','frontend/advanced_settings/password_security/login_activity/*;functions/login_activity*',
'Prezintă sesiunile recente și permite revocarea uneia sau a celorlalte sesiuni.',
'user_login_activity/{uid}/login_session_entries; ensure, close, get și revoke sunt operații server. Revocarea verifică sesiunea și identitatea.',EX,'''
M Afișarea sesiunii curente și a istoricului cu informațiile realmente disponibile.
G Crearea și închiderea unei intrări de sesiune fără duplicare la reîncărcare.
G Revocarea unei sesiuni sau a celorlalte după confirmarea de securitate necesară.
G Reconcilierea sesiunii browserului după revocare și evitarea datelor fabricate despre locație.
M Tratarea erorilor și a paginării istoricului fără afișarea datelor unui alt UID.
''','Utilizatorul poate identifica și revoca sesiunile confirmate de server.')

add('ALERT','Security Alerts','frontend/advanced_settings/password_security/security_alerts/*;frontend/security_alerts.bootstrap.js;functions/security_alert*',
'Configurează canalele de alertă și permite revizuirea incidentelor de securitate.',
'user_security_alerts, alert_entries, incidents, delivery_jobs, deduplication și dead_letters; email și push au configurare și livrare distincte.',EX,'''
M Salvarea independentă a alertelor email și push, cu verificarea eligibilității contului.
M Filtrarea All, New, Critical și Resolved, încărcarea suplimentară și marcarea ca revizuit.
G Confirmarea This was me sau This was not me și legarea acțiunii de incidentul corect.
G Înregistrarea endpointului push și eliminarea lui fără a afecta dispozitivele altui utilizator.
G Livrarea cu retry, deduplicare, expirare și dead letters, fără a afirma livrare doar din crearea jobului.
G Protejarea acțiunilor Secure Account și a mesajului de test prin verificări server.
''','O alertă are origine, stare de revizuire și stare de livrare distincte.')

add('CHECK','Security Checkup','frontend/advanced_settings/password_security/security_checkup/*;functions/security_checkup.functions.js',
'Derivă recomandări de protecție din configurația reală a contului.',
'getSecurityCheckup citește semnale Auth, metode de recuperare și date de securitate server; nu folosește un scor demonstrativ.',EX,'''
G Evaluarea protecției din semnale existente și diferențierea datelor necunoscute.
M Afișarea recomandării și a destinației potrivite pentru fiecare verificare.
M Reîmprospătarea după modificări și tratarea contului invitat sau a erorii.
G Verificarea că o recomandare nu certifică automat că întregul cont este sigur.
''','Recomandările pot fi explicate prin semnalele care le-au produs.')

add('TRUST','Trusted Devices','frontend/advanced_settings/password_security/trusted_devices/*;functions/trusted_devices.functions.js',
'Gestionează încrederea acordată dispozitivelor asociate sesiunilor contului.',
'getTrustedDevices, trustCurrentDevice și remove operează pe starea server de încredere. Această listă nu este același lucru cu credențialele WebAuthn.',EX,'''
M Listarea dispozitivelor și identificarea celui curent din contextul sesiunii.
G Acordarea încrederii dispozitivului curent după confirmarea cerută.
G Eliminarea unui dispozitiv sau a tuturor, cu validarea proprietarului și reautentificare.
M Tratarea listei goale, invitaților, dispozitivelor expirate și erorilor.
G Separarea încrederii de memorarea browserului și de autentificarea cu o cheie WebAuthn.
''','Încrederea se poate revoca și nu este confundată cu alte mecanisme de acces.')

add('MFA','Two Step Verification','frontend/advanced_settings/password_security/two_step_verification/*;functions/two_step_verification*;frontend/login/mfa_challenge*',
'Gestionează factorii suplimentari și provocările necesare accesului.',
'Auth gestionează factorii TOTP și SMS; provocarea email este verificată separat de backend. Adapterul firebase leagă UI de operațiile efective.',EX,'''
G Citirea și reconcilierea factorilor și a stării server fără protecție afișată optimist.
G Înrolarea TOTP cu secret și QR accesibile numai în fluxul proprietarului și confirmarea codului.
G Înrolarea SMS cu verificarea numărului, reCAPTCHA și tratarea cerințelor proiectului.
G Verificarea provocării email cu expirare și limită de încercări, separat de un factor Firebase MFA.
G Dezactivarea factorului după reautentificare și provocarea suplimentară necesară.
G Reluarea loginului din resolver și blocarea accesului până la finalizarea verificării.
''','UI reflectă factorii realmente confirmați; un cod email nu este etichetat automat ca factor Auth.')

add('RECMETHOD','Recovery Methods','frontend/advanced_settings/password_security/recovery_methods/*;functions/account_recovery*',
'Prezintă emailul verificat, codurile de recuperare și opțiunile suplimentare de acces.',
'account_recovery_settings și funcțiile regenerateRecoveryCodes, disableRecoveryCodes și getRecoveryMethodsOverview; codurile nu se includ în documentație.',EX,'''
M Afișarea metodelor disponibile și navigarea către email, MFA și contacte.
G Generarea unui set nou după reautentificare și invalidarea setului precedent.
G Păstrarea verificabilă a consumării unice a codului și protecția la încercări repetate.
M Copierea și descărcarea numai în fluxul proprietarului fără logarea codurilor.
G Dezactivarea codurilor și reconcilierea imediată a stării UI.
''','Utilizatorul poate pregăti recuperarea fără expunerea codurilor în loguri sau documente.')

add('RECCONTACT','Recovery Contacts','frontend/advanced_settings/password_security/recovery_contacts/*;functions/recovery_contacts*',
'Administrează invitații și aprobări pentru recuperarea asistată de persoane de încredere.',
'account_recovery_contacts și account_recovery_contact_approvals; emailul sau usernameul este rezolvat pe server, cu rate limit și drepturi de aprobare.',EX,'''
G Invitarea unui contact identificat prin email sau username fără divulgări nepermise.
G Acceptarea sau respingerea numai de către destinatar și prevenirea auto-invitării.
G Eliminarea relației și invalidarea aprobărilor care depind de ea.
G Aprobarea unui caz numai de contactul eligibil, cu expirare și fără reutilizarea deciziei.
G Reautentificarea și MFA pentru operațiile sensibile și tratarea erorilor.
''','Un contact confirmat poate participa la un caz permis, fără acces general la cont.')

add('REMEMBER','Dispozitiv și browser memorat','frontend/remembered_device.runtime.js;functions/remembered_device*;functions/remembered_browser*',
'Oferă memorarea controlată a accesului prin WebAuthn și sesiuni de browser.',
'remembered_device_credentials și challenges sunt server-only; rememberedDeviceGateway este ruta Hosting către funcția HTTP pentru browser.',EX,'''
G Înregistrarea WebAuthn cu challenge, origin și RP ID validate și expirare.
G Autentificarea cu o credențială validă fără a accepta o semnătură sau un cont fals.
G Reîmprospătarea contextului de securitate după MFA și revocarea credențialelor cerute.
G Protejarea gatewayului, cookieurilor, originii și sesiunii memorate conform contractului backend.
G Curățarea provocărilor și accesului expirat și tratarea schimbării contului.
''','Accesul memorat este verificabil, expirabil și revocabil.')

add('OWN','Account Ownership și Account Status','frontend/advanced_settings/account_ownership/account_ownership.*;frontend/advanced_settings/account_ownership/account_status/*',
'Oferă acces la dezactivare și ștergere; Account Status este un prototip separat.',
'Pagina Account Status are mesajul Route connected și script gol; nu reprezintă un panou implementat de stare a contului.',EX,'''
U Deschiderea paginii de dezactivare și a celei de ștergere din categoria curentă.
U Documentarea fișierelor Account Status ca prototip, fără a le echivala cu funcțiile lifecycle.
M Legarea stării efective de getAccountLifecycleState în paginile care o folosesc.
''','Funcțiile existente și pagina pregătită pentru implementare sunt identificabile separat.')

add('DEACT','Dezactivarea și reactivarea contului','frontend/advanced_settings/account_ownership/deactivation/*;functions/account_lifecycle*;functions/account_state_guard.js',
'Ascunde temporar contul și controlează reluarea accesului.',
'user_account_lifecycle și Auth; deactivateAccount, reactivateAccount și guardul de cont activ aplică starea pe server.',EX,'''
M Colectarea motivului și a confirmării și explicarea efectului asupra profilului și sesiunilor.
G Reautentificarea și schimbarea stării pe server fără a șterge definitiv datele.
G Revocarea sesiunilor și blocarea operațiilor care cer un cont activ.
G Reactivarea printr-un flux autorizat și sincronizarea profilului și a indexului de căutare.
''','Contul dezactivat nu continuă să opereze normal prin endpointuri sau profile publice.')

add('DELETE','Ștergerea contului','frontend/advanced_settings/account_ownership/deletion/*;frontend/account_deletion.runtime.js;functions/account_deletion*',
'Înregistrează o cerere de ștergere, permite anularea eligibilă și execută eliminarea datelor.',
'account_deletion_requests și tombstones; processExpiredAccountDeletions parcurge datele asociate, inclusiv subcolecțiile private și Auth.',EX,'''
G Validarea parolei, confirmării explicite și textului DELETE înainte de solicitare.
M Oferirea exportului înainte de cerere și afișarea perioadei de anulare calculată de server.
G Anularea numai pentru cererea eligibilă, cu protecție la concurența cu procesarea.
G Ștergerea recursivă și reluabilă a profilului, preferințelor, Discovery, conținutului și referințelor relevante.
G Revocarea accesului și coordonarea eliminării Auth cu tombstoneul și alertele.
G Verificarea rezultatului cu date de test și a politicilor pentru referințe comune, fără a șterge contul real la audit.
''','Cererea și anularea au stări explicite, iar procesarea urmărește datele până la rezultatul final.')

add('ADS','Ads Preferences și personalizarea','frontend/advanced_settings/ads_preferences/ads_preferences.*;frontend/advanced_settings/ads_preferences/personalized_ads/*;frontend/ads/*',
'Explică preferința de personalizare și separă alegerea contului de consimțământul Google.',
'Preferința VibeLink se leagă de Firestore; google_consent.runtime.mjs tratează CMP și disponibilitatea consimțământului. Un toggle nu acordă singur consimțământ valid.',EX,'''
U Navigarea distinctă la Ad Personalization, Ad Topics, Data Used for Ads și Advertiser Activity.
M Salvarea preferinței de cont cu rollback la eroare și izolare de cache pe UID.
G Tratarea consimțământului necunoscut sau refuzat prin blocarea plasamentului potrivit politicii.
G Evaluarea allowlistului de pagini și excluderea conversațiilor, analizei și informației private.
G Verificarea reală a configurației AdSense și CMP înainte de a afirma afișarea reclamelor.
''','Preferința și consimțământul sunt vizibile separat și nu se presupune o integrare publicitară activă.')

add('ADTOPICS','Ad Topics','frontend/advanced_settings/ads_preferences/ad_topics/*',
'Explică subiectele publicitare și controalele disponibile prin Google.',
'Pagina este informativă; nu se inventează un catalog de interese Google sincronizat cu Firestore.',EX,'''
U Afișarea explicației și a stării disponibile sau indisponibile.
M Navigarea la controlul de personalizare și reluarea verificării disponibilității.
G Evitarea unui selector fictiv care pretinde schimbarea unor interese externe fără API real.
''','Pagina descrie controalele reale fără a simula un cont Google publicitar.')

add('ADDATA','Data Used for Ads','frontend/advanced_settings/ads_preferences/data_used_for_ads/*;frontend/ads/google_consent.runtime.mjs',
'Prezintă categoriile de informații care pot fi folosite pentru reclame și controalele de consimțământ.',
'Starea CMP și preferința de personalizare sunt citite prin runtimeurile existente; disponibilitatea necunoscută rămâne explicită.',EX,'''
M Afișarea informațiilor conform disponibilității confirmate, cu retry la eroare.
M Deschiderea controlului de personalizare și a managerului de consimțământ disponibil.
G Separarea unei explicații despre date posibile de o dovadă că acele date au fost transmise.
''','Utilizatorul vede explicația și controlul aplicabil fără inventar fictiv de date partajate.')

add('ADACT','Advertisers and Ad Activity','frontend/advanced_settings/ads_preferences/advertiser_activity/*',
'Afișează starea activității publicitare externe și legătura la preferințele VibeLink.',
'Nu există dovadă de import al unei liste externe de advertiseri; pagina are stare explicită de indisponibilitate.',EX,'''
U Păstrarea explicației Advertiser Activity Is Not Available când nu există o sursă confirmată.
M Deschiderea preferinței VibeLink fără a o confunda cu istoricul advertiserilor.
G Folosirea unei integrări autorizate și validate înainte de adăugarea oricărei liste externe.
''','Lipsa datelor externe este reprezentată corect.')

add('INFO','Information and Permissions și Access Your Information','frontend/advanced_settings/information_permissions/information_permissions.*;frontend/advanced_settings/information_permissions/access_information/*;functions/access_information.functions.js',
'Reunește datele contului în cinci domenii și conduce la export și istoricul căutării.',
'getAccessInformationOverview produce o proiecție a datelor permise proprietarului, fără a expune colecțiile server-only.',EX,'''
M Afișarea Account and Profile, Activity and Content, Connections and People, Preferences and Personalization și Security.
G Filtrarea datelor la proprietar și eliminarea secretelor, tokenurilor și datelor altor utilizatori.
M Afișarea stărilor de încărcare, lipsă de date și eroare pe domeniu și reîmprospătarea rezultatului.
M Navigarea către Export Information și Search History fără a pierde contextul categoriei.
''','Proprietarul primește o vedere inteligibilă a informațiilor sale, separată de datele interne de securitate.')

add('EXPORT','Export Information','frontend/advanced_settings/information_permissions/export_information/*;functions/index.js',
'Pregătește și livrează o arhivă a datelor contului.',
'requestDataExport, processDataExport, getDataExportDownloadUrl și cleanupExpiredDataExports; Firestore ține cererea, Storage arhiva temporară.',EX,'''
G Crearea unei cereri a proprietarului cu deduplicare și limitarea solicitărilor.
G Parcurgerea colecțiilor și subcolecțiilor proprii, inclusiv Discovery și istoricul relevant.
G Excluderea tokenurilor, secretelor, codurilor de recuperare și datelor partenerilor din arhivă.
G Generarea unui URL temporar numai pentru o arhivă gata și un solicitant autorizat.
M Afișarea stărilor requested, processing, ready, failed și expired după răspunsul server.
G Curățarea arhivelor și cererilor expirate și verificarea accesului din alt cont.
''','Arhiva poate fi descărcată de proprietar și nu rămâne accesibilă nelimitat.')

add('HISTORY','Search History','frontend/advanced_settings/information_permissions/search_history/*;frontend/search/*',
'Prezintă căutările recente și permite eliminarea uneia sau a întregului istoric.',
'search_history_entries are expiresAt și TTL; expirarea de acces trebuie aplicată chiar dacă ștergerea TTL este întârziată.',EX,'''
M Citirea doar a căutărilor propriului cont care nu au depășit retenția de 30 de zile.
M Eliminarea unei intrări și golirea istoricului cu confirmarea utilizatorului.
G Verificarea proprietarului și prevenirea citirii sau ștergerii unei intrări străine.
M Tratarea întârzierii TTL și a erorilor fără reafișarea unei căutări expirate.
''','Istoricul este controlabil de proprietar și respectă retenția declarată.')

add('BILLCAT','Payments and Subscriptions','frontend/advanced_settings/payments_subscriptions/payments_subscriptions.*;frontend/billing/*',
'Reunește planul curent, metodele, tranzacțiile și gestionarea abonamentului.',
'Clientul folosește getBillingConfiguration și proiecțiile server; pagina categoriei nu acordă drepturi Premium.',EX,'''
U Deschiderea distinctă a Current Subscription, Payment Methods, Transaction History și Manage Subscription.
G Folosirea aceleiași configurații și stări de billing în toate subpaginile.
M Afișarea Sandboxului și a stării de indisponibilitate fără a porni o plată comercială.
''','Cele patru pagini au o singură sursă de adevăr pentru abonament.')

add('PLAN','Current Subscription','frontend/advanced_settings/payments_subscriptions/current_subscription/*;frontend/billing/billing.state.js',
'Arată planul, statusul, beneficiile și informația de reînnoire disponibilă.',
'subscription_entitlements este proiecția server a stării Stripe; clientul citește și nu scrie dreptul de acces.',EX,'''
M Afișarea planului gratuit sau Premium și a stărilor active, incomplete, past due sau canceled când există.
G Interpretarea perioadei și anulării din date server confirmate, nu dintr-un preț selectat în UI.
M Navigarea către gestionarea abonamentului și tratarea lipsei de client Stripe.
''','Utilizatorul vede planul efectiv și consecințele stării sale.')

add('PAYMETHOD','Payment Methods','frontend/advanced_settings/payments_subscriptions/payment_methods/*;functions/billing.functions.js',
'Prezintă informația mascată despre metoda de plată și accesul la portal.',
'Datele sensibile rămân la Stripe; clientul folosește proiecția permisă și createBillingPortalSession.',EX,'''
G Afișarea numai a informației mascate și evitarea stocării PANului sau CVCului în Firestore.
G Deschiderea portalului după validarea contului, mediului Sandbox și URLului.
M Tratarea lipsei metodei, erorii și indisponibilității portalului.
''','Metoda se administrează prin fluxul autorizat fără captarea datelor complete de card în aplicație.')

add('TX','Transaction History','frontend/advanced_settings/payments_subscriptions/transaction_history/*;functions/billing.webhook.js',
'Arată plăți, rambursări, facturi și documentele aferente.',
'billing_transactions/{uid}/items este alimentată de webhook; webhook inbox și event markers previn procesarea dublă.',EX,'''
G Listarea numai a tranzacțiilor contului și păstrarea statusului provenit de la server.
M Afișarea sumei, monedei, stării și legăturii facturii sau chitanței existente.
G Validarea URLului extern și tratarea unei facturi indisponibile.
G Reflectarea rambursărilor și disputelor fără a duplica evenimentele la retry.
''','Istoricul corespunde evenimentelor de billing procesate pentru proprietar.')

add('MANAGESUB','Manage Subscription','frontend/advanced_settings/payments_subscriptions/manage_subscription/*;functions/billing.functions.js',
'Permite administrarea planului și a reînnoirii prin portalul configurat.',
'createBillingPortalSession folosește clientul Stripe al UIDului; rezultatele se întorc în aplicație prin proiecțiile webhook.',EX,'''
G Crearea sesiunii de portal doar pentru clientul autorizat și mediul permis.
M Prezentarea planului, ciclului și stării anulării fără succes anticipat din navigarea în portal.
G Reîmprospătarea entitlementului după întoarcere și tratarea evenimentelor întârziate.
M Păstrarea activării comerciale ca etapă separată de testarea Sandbox.
''','O schimbare este afișată ca efectivă după confirmarea sursei server.')

add('GLOBAL','Scripturi globale și izolarea datelor','frontend/firebase/firebase_data_manager.js;frontend/profile*.runtime.js;frontend/security_alerts.bootstrap.js;frontend/conversation-flow.runtime.mjs;frontend/account_deletion.runtime.js;frontend/themes/*;frontend/layout/*',
'Coordonează preferințele, identitatea, avatarul, notificările, progresul și contextul conversației.',
'Managerul generic saveToFirestore și loadFromFirestore folosește documentul UIDului sau fallback local; acesta nu este dovadă de salvare Firebase.',EX,'''
G Documentarea pentru fiecare runtime a inițializării, listenerelor, evenimentelor și demontării.
G Separarea cacheului local pe cont și eliminarea datelor vechi la schimbarea identității.
M Păstrarea contractelor saveToFirestore, loadFromFirestore și ensureAuth cu stări de eroare explicite.
G Evitarea logării datelor personale în producție și a folosirii unei scrieri generice pentru stări server-only.
M Identificarea consumatorilor pentru theme, language, avatar, identity, presence și achievements.
''','Serviciile comune au responsabilități clare și nu propagă date între conturi.')

add('FBAUTH','Firebase Authentication','frontend/login/firebase-config.js;frontend/login/*;functions/account_state_guard.js;functions/index.js',
'Stabilește identitatea și contextul de autorizare al operațiilor.',
'Auth este sursa UIDului și a furnizorului, nu un înlocuitor pentru regulile Firestore sau verificarea participantului.',EX,'''
G Separarea identității anonime, emailului verificat, reautentificării și factorilor suplimentari.
G Derivarea UIDului pe server din context, fără a accepta un actor trimis liber de client.
G Revocarea și verificarea sesiunilor la recuperare, dezactivare și ștergere.
G Corelarea fiecărei operații sensibile cu condiția de cont activ și autentificare recentă implementată.
''','Operațiile au o identitate verificată și condiții de acces potrivite.')

add('FBSTORE','Firestore și modelul datelor','firestore.rules;firestore.indexes.json;functions/conversation.service.js;functions/index.js',
'Păstrează datele profilului, preferințele, conținutul, sesiunile și proiecțiile server.',
'Colecțiile și rutele sunt inventariate în anexă; același nume de subcolecție poate avea drepturi diferite în funcție de părinte.',EX,'''
G Separarea datelor publice, owner-only, ale participanților și server-only.
G Folosirea tranzacțiilor pentru matching, revizii, solduri, consumarea codurilor și evenimente idempotente.
M Alegerea indexului potrivit fiecărei interogări filtrate și ordonate, inclusiv saved_items și notifications.
G Aplicarea expirării în logica de acces; TTL realizează curățare asincronă și nu este mecanism de autorizare.
G Verificarea regulilor cu cont străin, invitat, participant și utilizator neautentificat.
''','Structura și regulile urmează proprietatea datelor și operațiile permise.')

add('FBCF','Cloud Functions și operațiile backend','functions/*.js;functions/package.json',
'Expune cele 110 operații înregistrate și separă validarea de integrarea cu serviciile Firebase.',
'Callable, HTTP, triggere Firestore, scheduled și before sign in sunt tipuri diferite. Registrul complet este documentat în anexă.',EX,'''
M Legarea fiecărui export de fișierul implementării și de tipul triggerului.
G Verificarea Auth, App Check, lifecycle și rolurilor exact acolo unde contractul le cere.
G Validarea argumentelor, rate limitul, idempotency și tratarea erorilor fără divulgare de secrete.
G Restricționarea operațiilor administrative, curățării și backfillului la contextul autorizat.
M Separarea logicii pure testabile de adaptoarele Firestore, Auth, Storage, email și Stripe.
''','Orice operație expusă poate fi urmărită de la client sau trigger la validare și sursa datelor.')

add('FBAPP','App Check și accesul pilot','frontend/login/firebase-config.js;frontend/app/conversation-pilot.mjs;functions/conversation.functions.js;functions/conversation.pilot.js',
'Protejează accesul la operațiile configurate și separă testarea locală de activarea publică.',
'Toate cele 19 callables V2 au enforceAppCheck true; flagul global este dezactivat, iar pilotul necesită un grant UID server cu expirare.',LOCAL,'''
G Obținerea tokenului prin providerul configurat fără ocolirea reCAPTCHA sau inventarea credențialelor.
G Respingerea cererilor fără token, expirate sau nevalide și verificarea acestor cazuri negativ.
G Verificarea grantului pilot pe server chiar dacă parametrul local conversationV2Pilot este activ.
G Testarea două conturi reale și a unui utilizator fără grant înainte de o activare publică.
U Separarea probei pozitive locale documentate de o validare completă a tuturor operațiilor.
''','Un parametru de URL nu poate acorda singur drept de acces la backendul pilot.')

add('FBHOST','Hosting configurație și livrare','firebase.json;.firebaserc;frontend/app/app.html;tools/qa/verify-hosting-changes.mjs',
'Servește aplicația și rutele către serviciile backend.',
'Proiectul implicit este vibelink3-888ba; Hosting folosește frontend, redirectul rădăcinii, gatewayul remembered-device și antete de cache.',EX,'''
M Verificarea redirectului rădăcinii către app/app.html și a fallbackului de autentificare.
M Verificarea rewriteului api/remembered-device către funcția și regiunea configurate.
M Aplicarea antetelor no-cache pentru HTML, JS, MJS și CSS și a tipului MIME pentru MJS.
G Separarea configurației publice de secretele backend și a proiectului local de resursele efectiv publicate.
M Publicarea și verificarea unei versiuni numai când schimbarea aplicației este autorizată pentru livrare.
''','Rutele, fișierele și versiunea publicată pot fi verificate fără a expune secrete.')

add('FBSTORAGE','Storage și alte servicii Firebase','functions/index.js;frontend/profile_content/*;frontend/report_issue/*;firebase.json',
'Documentează arhivele, imaginile, atașamentele și prezența online din Home.',
'Backendul exportului folosește Admin Storage. Home citește și scrie Realtime Database sub status/{uid}; setupRealPresence și clearRealPresence gestionează conexiunile și curățarea. Nu există în firebase.json o configurație locală de reguli Storage sau Realtime Database, deci protecția remote trebuie verificată separat.',EX,'''
G Inventarierea fiecărei utilizări efective de bucket, obiect, URL și durată de acces.
G Validarea formatului, dimensiunii și proprietarului pentru upload și descărcare.
G Verificarea regulilor Storage reale înainte de a certifica protecția unui upload client.
M Documentarea prezenței Realtime Database din Home, cu onDisconnect, lastOnline și conexiuni multiple, separat de statusul declarat al Profilului.
G Curățarea fișierelor la export expirat sau ștergerea contului conform politicii.
''','Documentația precizează serviciul folosit și nu atribuie proiectului integrări nedemonstrate.')

add('QA','Teste și verificarea integrată','functions/test/*;frontend/**/*.test.*;tools/qa/*',
'Organizează dovezile de logică pură, reguli, UI, emulatoare și conturi reale.',
'Testele unitare nu confirmă configurația live; emulatoarele verifică contractele și regulile pentru date de test.',EX,'''
M Rularea suitei functions cu node test și a suitelor frontend relevante pentru modificarea efectivă.
G Rularea scenariilor de emulator pentru Firestore, reguli, concurență și acces nepermis.
G Verificarea UI cu două conturi și a retryului, reconectării, editării, ștergerii și dezvăluirii.
G Revalidarea fluxurilor Sandbox și a integrărilor externe înainte de afirmații de funcționare.
M Păstrarea dovezii cu mediu, comandă, rezultat și limită de interpretare, fără secrete.
''','O cerință poate fi marcată verificată numai pe baza unei probe potrivite comportamentului ei.')
