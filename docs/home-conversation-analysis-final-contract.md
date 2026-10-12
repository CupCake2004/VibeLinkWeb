# Contract de implementare: Home → conversație → Analytics

Data: 5 octombrie 2026; continuare locală la 6 octombrie. **Stare: arhitectură propusă și implementare locală parțială, nu cod activat și nu verificare de producție.** Stadiul exact este în [indexul factual](./home-analysis-implementation-status-2026-10-05.md) și [reviziile mesajelor](./conversation-message-revisions-status-2026-10-06.md); flagurile și datele publicate nu s-au schimbat.

## Decizia de arhitectură

Folosim **o singură sursă de evenimente confirmate** pentru faptele conversației și **un singur motor versionat de observații** pentru Home și Analytics. Cele două rezultate nu se confundă:

1. **Backend Firebase, autoritativ:** identitate, matching, timp, mesaje confirmate, jocuri, dezvăluiri, moderare, numărători factuale, premii bazate pe evenimente. Nu deduce „chimie” din numărul de mesaje.
2. **Analizorul conversațional pe dispozitiv, privat:** citește numai mesajele la care participantul are deja acces, construiește ture, evaluează indicii de dialog în context și produce observații atribuite utilizatorului. Home arată instantaneul sesiunii; Analytics agregă aceleași observații din sesiunile eligibile. Nu trimitem textul către un model extern.
3. **Proiecții separate:** un `FactualOverview` confirmat de server și un `AnalysisSnapshot` personal, cu proveniență și incertitudine. Rezultatele clientului nu devin dovadă autoritativă pentru premii, profil public sau matchmaking.

Aceasta este opțiunea compatibilă cu obiectivul viitor de criptare cap-la-cap. **Aplicația actuală nu este E2EE:** mesajele v2 sunt încă text lizibil în Firestore. Implementarea unui analizor local nu schimbă acest fapt. Criptarea transportului/stocării, managementul cheilor și recuperarea pe alt dispozitiv sunt o etapă distinctă, obligatorie înainte de orice afirmație E2EE.

```text
Home: comenzi autentificate → conversation service v2 → mesaje + evenimente confirmate
                                               ├→ proiector factual server → jocuri/Realizări/Profil + totaluri
                                               └→ cititor autorizat pe dispozitiv
                                                          → normalizare RO/EN → ture/acte → semnale/evaluator
                                                          → AnalysisSnapshot personal → card Home + Analytics
```

## Ce există acum și ce nu reutilizăm drept rezultat final

- `conversation.service.js` validează și scrie tranzacțional sesiuni, mesaje și evenimente v2; Pulse și Guess au răspunsuri private și evenimente de reveal. `CONVERSATION_V2_ENABLED` și `CHAT_V2_UI_ENABLED` sunt oprite.
- `conversation.analysis.js` produce numai numărători factuale și nu citește text ori scoruri semantice. Endpointul vechi `getConversationOverviewV2` rămâne limitat la 25 de cereri recente; noul `getConversationAnalysisPageV2` paginează înregistrările private, stabile, ale sesiunilor v2 încheiate. `ANALYSIS_SOURCE_ENABLED` este oprit. Parserul actual din Analytics acceptă deliberat doar opt centre `null`.
- `conversation-dynamics.mjs` calculează un indice **exploratoriu** în browser, din participare și suprapunere literală în ultimele 16 ture. Ponderile sale sunt alegeri de produs necalibrate, nu concluzii din Grice, AELS sau Sentence-BERT. Nu îl copiem în centrele Analytics și nu îl numim „compatibilitate”. Îl înlocuim sau îl recalibrăm după validare.
- Chatul legacy `chat_rooms` rămâne activ până la cutover verificat. Nu combinăm evenimentele sale client-written cu v2 ca și cum ar avea aceeași autoritate.

## Contracte de date și autoritate

**Sursele existente v2 rămân:** `conversation_memberships/{uid}`, `conversation_match_pools/{duration}/members/{uid}`, `conversation_sessions/{roomId}`, subcolecțiile `messages`, `events`, `pulses`, `pulse_answers`, `guess_games`, `guess_answers`, `moderation`. Indexul local nou `conversation_memberships/{uid}/analysis_sources/{roomId}` păstrează numai contoarele încheierii, nu text sau răspunsuri secrete. Preferințele editabile din `users/{uid}/private/discovery` nu sunt evenimente de joc verificate.

**Extensii propuse, fără migrare automată în acest pas:**

| Contract | Câmpuri obligatorii / regulă |
| --- | --- |
| `ConfirmedEvent v3` | `eventId` stabil, `roomId`, `type`, `actorUid` stabilit de server, `createdAtMs`, `schemaVersion`, `sourceId`, `sourceVersion`; payload minim, tipizat. Mesajele editate/șterse emit revizii și invalidări, nu rescriu retrospectiv evenimentul inițial. |
| `Message v3` | ID stabil pentru retry, `senderId`, `kind`, `createdAtMs` server, `replyTo` opțional, `revision`, `deletedAtMs` opțional, limbă declarată doar ca *hint*. Mesajele de sistem, prompturile și opțiunile de joc au tipuri proprii. |
| `Observation v1` | `subjectUid`, `roomId`, `dimensionId`, `opportunityId`, `evidenceMessageIds`, `actorUid`, `language`, `value` sau `null`, `reason`, `limitations`, `extractorVersion`, `modelVersion` opțional. Nu păstrează textul brut în observație. |
| `AnalysisSnapshot v3` | `ownerUid`, versiuni de schemă/rubrică/model, fereastră, `sourceRevision`, exact opt centre, descriptori ai perechii separat, `coverage`, `status`, `uncertainty`, `evidenceRefs`, `computedAt`. Acces numai proprietarului; nu este sursă pentru realizări publice. |

Fiecare consumator are o recipisă proprie `(consumer, eventId, algorithmVersion)`. Reprocesarea aceluiași eveniment este idempotentă, iar rezultate vechi se înlocuiesc numai dacă `sourceRevision` și versiunea așteptată coincid. Firestore poate reîncerca tranzacțiile, iar trigger-ele sunt livrate cel puțin o dată și fără ordine garantată; nu presupunem „exactly once”.

### Interfețe propuse pentru implementare

- **Comenzile v2 existente** rămân singura cale de mutație pentru matching, mesaje, jocuri și moderare. Extindem schema lor cu ID de comandă și revizie, fără un al doilea writer din Analytics. Rezultatul unei comenzi conține ID-ul/revizia confirmate, nu un scor semantic.
- **`listOwnConversationSources`**, callable autentificat și paginat: întoarce numai camerele în care utilizatorul este participant, ID-uri, intervale, revizii și starea de acces. Nu livrează răspunsuri ascunse, textul mesajelor ori agregate despre alt utilizator. Textul este citit separat prin regulile de participant deja autorizat.
- **`getOwnFactualOverview`**, callable autentificat și paginat: totaluri server-side pentru sesiuni confirmate, mesaje/ture eligibile, runde și rezultate dezvăluite, cu `asOf`, interval și versiune. Înlocuiește limita arbitrară de 25 de cereri pentru indicatorii care trebuie să acopere o fereastră completă; rezultatul nu conține scoruri de dialog.
- **`analyzeAuthorizedConversation`**, API local pur: `(messages, confirmedEvents, sourceRevision, rubricVersion, localeHints) → AnalysisSnapshot`. Nu are drepturi de scriere Firebase. Aceleași intrări și versiuni produc același rezultat, inclusiv aceleași abțineri.
- **`getAnalysisSnapshot`**, API local comun pentru componente: Home cere perspectiva sesiunii, Analytics cere agregarea personală din aceeași versiune și aceleași observații. Dacă snapshotul este vechi ori incomplet, returnează `stale`/`insufficient`, nu păstrează un scor vechi ca actual.

Acestea sunt nume de contract, nu neapărat numele unor endpointuri deja disponibile. Prima pagină factuală este implementată local ca `getConversationAnalysisPageV2`, dar contractul complet de revizii, ferestre și evaluator rămâne de realizat. Convenția de proprietate este strictă: serverul validează faptele comune; fiecare client controlează doar analiza sa privată. Nicio cerere clientului nu poate trimite `actorUid`, rezultat de joc sau total de realizări ca adevăr server-side.

## Pipeline-ul comun RO/EN

1. **Selecție:** numai sesiuni om–om confirmate și mesaje text trimise; prompturile, sistemul, reacțiile și răspunsurile de joc rămân tipizate separat. Fereastra de chat recentă și agregarea pe 30 de zile sunt distincte. Istoricul se paginează după sesiuni și timp, nu prin primele N mesaje ale primelor camere.
2. **Normalizare:** păstrăm textul original și limba; normalizarea Unicode, segmentarea în propoziții/cuvinte și eliminarea diacriticelor servesc numai comparațiilor auxiliare. Nu înlocuim textul original și nu presupunem că limba interfeței este limba mesajului. Clasificarea per mesaj poate fi `ro`, `en`, `mixed` ori `unknown`; code-switching rămâne vizibil evaluatorului.
3. **Ture și oportunități:** mesaje consecutive ale aceluiași autor se grupează; `replyTo`, cronologia și actele de dialog leagă întrebări, răspunsuri și clarificări. Un mesaj suplimentar în aceeași tură nu devine automat încă o dovadă. Pauzele offline nu sunt considerate lipsă de interes.
4. **Subset de acte de dialog inspirat de ISO 24617-2:** întrebare, răspuns, invitație, confirmare/acknowledgement, cerere de clarificare, reformulare, dezacord, apreciere, auto-dezvăluire. Pot exista mai multe etichete per mesaj, fiecare cu referință la context și opțiune `unknown`. Nu pretindem implementarea completă a standardului.
5. **Semnale deterministe:** alternarea turelor, contribuții plafonate, distribuții de intervale în ferestre active, reacții explicite, rezultate de joc, alegeri comune, solicitări și rezolvări de clarificare verificabile. Timpul rapid nu primește automat notă bună.
6. **Un evaluator contextual local, în spatele unei interfețe unice:** primește o fereastră scurtă de ture RO/EN și propune adnotări cu `actor`, `opportunity`, `evidence`, `reason`, `abstain`. Modelul exact se alege după licență, performanță pe dispozitive și evaluare separată pe RO/EN/mixte. Dacă nu este disponibil sau nu este suficient de sigur, dimensiunea respectivă rămâne `null`; nu revenim la un scor din keywords. Textul mesajelor este date, niciodată instrucțiune pentru evaluator.
7. **Agregare:** întâi per conversație și utilizator, apoi peste conversații; fiecare sesiune are contribuție plafonată. Fereastra inițială propusă este 30 de zile, cu ponderare temporală configurabilă și versionată. Lipsa datelor noi afectează prospețimea, nu scade automat valoarea. Ștergerea/editarea unui mesaj invalidează observațiile dependente.

### Cele opt centre și limitele lor

| Centru | Fundament și observație propusă | Când ne abținem |
| --- | --- | --- |
| **Claritate** | Grice contextual + grounding Clark/Brennan: cereri de lămurire și explicații suficiente pentru scopul conversației. Nu verificăm adevărul factual din text. | Fără context sau fără evaluare contextuală validată. Glumele, sarcasmul și mesajele scurte nu sunt penalizate automat. |
| **Continuitate** | Legături între ture/episoade; embeddings multilingve de tip Sentence-BERT sunt doar candidați pentru similaritate tematică, nu dovadă de acord. | Model RO/EN nevalidat, topic schimbat legitim sau context insuficient. |
| **Ascultare** | Răspuns la întrebarea/ideea anterioară, clarificare și continuare; AELS/OARS inspiră rubrica, **nu** producem un scor AELS din mesaje. | Nu există oportunități ori „înțeleg” apare fără dovadă de răspuns contextual. |
| **Reciprocitate** | Ture și oportunități pentru ambii, contribuții contextualizate; nu impunem 50/50 și nu judecăm conversația de sprijin asimetrică. | Participanți insuficienți sau fragment incomplet. |
| **Expresivitate** | Ton exprimat prin valență–activare Russell, după validarea modelului pe limbă/context; emoji și reacții sunt descriptori. | Negație/sarcasm/citare ambiguă; tristețea sau lipsa emoji nu înseamnă calitate slabă. |
| **Ritm** | Mediană și dispersie a intervalelor între ture comparabile, cu perioadele offline separate. | Lipsesc timpi comparabili; nu folosim „răspuns rapid = interes”. |
| **Clarificare** | Trouble source → cerere de reparare → reformulare/confirmare, conform Conversation Analysis. Dezacordul se tratează separat de neînțelegere. | Nu a existat ocazie de clarificare/dezacord. |
| **Reflecție** | Perspective diferite, reconsiderare și integrarea ideilor; cadru Integrative Complexity, dar niciun „scor de inteligență”. | Fragmente prea scurte sau evaluator necalibrat în română/engleză. |

**Descriptori transversali, fără centru/notă morală:** LSM descrie stilul perechii (mai mult nu înseamnă neapărat mai bine); profunzimea și reciprocitatea dezvăluirii pot fi analizate numai contextual, fără stimularea oversharing-ului. Pentru preferințe **împărtășite explicit**, Jaccard descrie suprapunerea intereselor; opțiunile necunoscute nu sunt tratate ca diferențe. În „Răspundem amândoi”, răspunsuri diferite nu sunt greșeli. În „Descoperă-mă”, prima ghicire și reușita după indiciu rămân evenimente distincte, pe ambele direcții A→B/B→A.

### Calculele permise și ce nu exprimă

- Pentru preferințe explicit dezvăluite, `Jaccard = |A ∩ B| / |A ∪ B|`; dacă reuniunea este goală, rezultatul este `null`, nu zero. Este un descriptor al alegerilor cunoscute, nu procent de compatibilitate.
- Pentru ritm, folosim mediana și intervalul intercuartilic al întârzierilor dintre ture comparabile în ferestre active. Nu includem timpul în care unul dintre participanți era offline și nu convertim viteza în calitate.
- Pentru evoluție, o medie ponderată în timp poate folosi `weight(age) = 2^(-age / halfLife)`, numai pe observații eligibile; `halfLife`, plafonul per sesiune și orice prag sunt parametri de rubrică versionați și de calibrat, nu constante științifice presupuse.
- `coverage = oportunități evaluate / oportunități eligibile` se raportează separat de valoarea dimensiunii. Oportunitățile inexistente nu intră în numitor. Intervalele de incertitudine și pragurile de afișare se stabilesc pe date adnotate RO/EN; până atunci nu fabricăm precizie procentuală.

## Proiecția către Home și Analytics

- **Home:** cardul „Dinamica conversației” primește rezumatul ultimei sesiuni/fereastre relevante din același `AnalysisSnapshot`; bara poate crește sau scădea când observațiile se schimbă, dar volumul datelor este afișat separat. Până la calibrare, indicele curent rămâne marcat exploratoriu; nu se publică drept „chimie” ori compatibilitate validată.
- **Analytics:** opt centre fixe citesc cele opt dimensiuni ale snapshotului personal. Clickul arată observația, fereastra, numărul de oportunități, proveniența permisă și incertitudinea. Rendererul nu citește mesaje și nu calculează scoruri. Modificările GPU schimbă doar prezentarea.
- **Stări:** `insufficient`, `developing`, `supported`, `stale` descriu suportul **datelor**, nu probabilitatea că modelul are dreptate. Pragul de cinci conversații pentru deschiderea ecranului este o regulă de produs, nu validare statistică. `supported` se activează numai după evaluare/calibrare; până atunci afișăm cel mult `developing`.
- **Realizări/Profil:** numai evenimentele serverului acordă progresul factual. Un snapshot semantic calculat pe client nu poate acorda premii sau modifica un atribut public.

## Confidențialitate, cost și lansare

- Analiza contextuală a textului este opt-in per utilizator și rulează local. În prima etapă, cache-ul poate fi numai în memorie și recalculat din mesaje autorizate; sincronizarea între dispozitive a rezultatelor semantice necesită un plan verificat de criptare și chei. Rezultatele agregate sunt și ele date private. Nu se introduce o cheie/model extern în frontend.
- Nu analizăm la fiecare tastă sau la fiecare mesaj pentru a umfla bara: recalculăm după o tură completă/episod ori la finalul sesiunii, cu cache după `(roomId, message revisions, algorithmVersion)`. Pentru backend, procesăm evenimente tipizate o singură dată logic per consumator, cu retry sigur.
- Nu activăm v2 ori analiza doar pentru că modulele compilează. Înainte de cutover: Firestore Emulator pentru reguli/secret answers/concurență, App Check funcțional, două conturi reale, retry/offline, export/ștergere, RO/EN și code-switching, mobil/desktop, ambele teme. Un set adnotat cu acordul participanților verifică erorile evaluatorului și cazurile de abținere; fixture-urile sintetice verifică numai codul.
- `CONVERSATION_V2_ENABLED`, `CHAT_V2_UI_ENABLED` și `ANALYSIS_SOURCE_ENABLED` rămân false până la trecerea explicită a acestor porți. Lotul local-only existent nu se publică implicit. Deployul va fi țintit, cu verificare după publicare și posibilitate de rollback.

## Ordinea exactă de implementare

1. Înghețăm schemele/versionările și testăm regulile v2 în Emulator; reparăm blocajul App Check local, politica Time Bank și acceptanța cu două conturi. Păstrăm legacy funcțional până la cutover.
2. Extindem evenimentele/reviziile de mesaje și proiectorul factual idempotent. Actualizăm exportul, ștergerea și regulile înainte de orice scriere nouă.
3. Construim pachetul pur comun `analytics/v2`: normalizare RO/EN, ture, oportunități, semnale, evidențe și invalidare. Îl testăm pe scenarii cu duplicări, absențe, editări/ștergeri și atribuire A/B.
4. Adăugăm evaluatorul contextual local prin adaptor; alegem modelul după licență și evaluare RO/EN, cu `abstain` obligatoriu. Nu inventăm valori pentru centrele neacoperite.
5. Conectăm **același** snapshot la Home și Analytics, separând semnalele personale de descriptorii perechii; demonstrăm că valorile coincid pentru aceeași versiune și aceeași fereastră.
6. Abia după teste integrate, activăm v2 și apoi sursa Analytics în etape separate. Realizările și Profilul consumă doar proiecția factuală server-side.

## Referințe primare

- [Firebase: tranzacții](https://firebase.google.com/docs/firestore/manage-data/transactions) și [limitele evenimentelor Firestore](https://firebase.google.com/docs/functions/firestore-events).
- [Grice, *Logic and Conversation*](https://web.stanford.edu/class/psych205/papers/Grice-1975.pdf); [Clark & Brennan, *Grounding in Communication*](https://web.stanford.edu/~clark/1990s/Clark%2C%20H.H.%20_%20Brennan%2C%20S.E.%20_Grounding%20in%20communication_%201991.pdf).
- [ISO 24617-2:2020](https://www.iso.org/standard/76443.html); [Reimers & Gurevych, Sentence-BERT](https://aclanthology.org/D19-1410/); [Bodie, AELS](https://www.tandfonline.com/doi/abs/10.1080/01463373.2011.583495).
- Definițiile, celelalte lucrări primare și limitele sunt în [conversation-analysis-scientific-foundations.md](./conversation-analysis-scientific-foundations.md) și [conversation-neural-analysis-v2.md](./conversation-neural-analysis-v2.md).
