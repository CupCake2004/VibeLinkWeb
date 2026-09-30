# Analiză conversațională și hartă neurală personală — propunere v2

Data: 2026-09-26. Stare: proiectare; dimensiunile, ponderile și pragurile propuse necesită validare. Acest document nu activează analiza reală și nu modifică ecranul publicat.

Fundamentele existente, metodele reutilizabile și limitele lor sunt detaliate în [conversation-analysis-scientific-foundations.md](./conversation-analysis-scientific-foundations.md). Ele înlocuiesc ideea unei rubrici construite exclusiv de la zero; nu validează automat ansamblul celor opt centre.

## Obiectiv

O hartă cu exact opt centre, personalizată automat din conversațiile utilizatorului. Fără reglaje de densitate, strălucire sau viteză în produs. Acestea rămân instrumente de dezvoltare. Utilizatorul poate explora explicațiile, schimba perioada și opri animația.

Graficul reprezintă comportamente observate într-o perioadă și în anumite contexte. Nu reprezintă valoarea persoanei, un diagnostic, inteligența ori personalitatea sa permanentă.

## Situația din cod

- `frontend/analytics/analytics.script.js`: `ANALYTICS_TEST_MODE = true`; cinci categorii și zece subdimensiuni. Modul demo și scorurile demonstrative trebuie separate explicit de datele reale.
- `frontend/analytics/analytics.engine.js`: euristici lexicale, punctuație, alternarea replicilor și suprapunere lexicală. Scorurile principale combină participanții; `userId` personalizează selectarea momentelor, nu toate scorurile.
- Confidence-ul curent este o regulă de volum, nu o estimare validată a acurateței.
- Loaderul ia un număr limitat de camere și primele mesaje ordonate ascendent. Pentru evoluție recentă trebuie o selecție temporală explicită, cu paginare și acoperire raportată.
- Motorul neural existent generează decor din parametri. Trebuie extins cu un contract de opt noduri și atribute per nod, fără acces direct la mesaje.

## Principii pentru conversații

1. Mesajele sunt grupate în ture și episoade tematice. Cinci fragmente consecutive de la același autor nu înseamnă cinci oportunități independente.
2. Fiecare observație are autor, replică-părinte dacă există, context anterior suficient și referințe la mesaje. Mesajele interlocutorului ajută interpretarea, dar nu devin dovezi despre comportamentul utilizatorului.
3. Se păstrează limba, rolul participantului, textul trimis, emoji/reacții, ordinea, timestamps server, editările și ștergerile. Nu se colectează taste sau text nestrimis pentru acest obiectiv.
4. Timpul dintre două mesaje este doar un interval de răspuns observat. Nu este timpul de gândire și nu demonstrează interes. Disponibilitatea/livrarea/citirea, dacă sunt colectate transparent și există, pot delimita ferestre comparabile. Lipsa lor produce `unknown`, nu o penalizare.
5. Se disting conversații om–om de cele cu asistent AI. Datele nu se amestecă automat în aceeași referință.
6. Nu se obligă utilizatorii să divulge experiențe personale, să folosească emoji, să răspundă rapid sau să simuleze conflicte pentru a completa centrele.
7. Dacă există un asistent conversațional, instrucțiunile lui urmăresc scopul utilizatorului. Evaluatorul este separat și nu dictează conversații menite să mărească scorurile.

## Opt dimensiuni candidate

| ID stabil | Etichetă de lucru | Ce observăm | Limită de interpretare |
|---|---|---|---|
| clarity | Claritate | formulări inteligibile în context, referințe explicite, clarificări rezolvate | lungimea, gramatica și vocabularul simplu nu stabilesc singure claritatea |
| continuity | Continuitate și relevanță | răspunsuri legate de fir, tranziții explicite, reluarea subiectului | similaritatea lexicală nu este înțelegere |
| listening | Ascultare și răspuns contextual | preluarea ideii interlocutorului, întrebări de continuare, răspunsuri la întrebări | «înțeleg» singur nu demonstrează ascultare |
| reciprocity | Reciprocitate | invitații și contribuții de ambele părți, continuarea reciprocă a ideilor | 50/50 nu este un ideal universal; susținerea cuiva poate fi asimetrică |
| expression | Expresivitate | stil textual, emoji/reacții, variație de ton și punctuație | descriptiv; tristețea, neutralitatea și lipsa emoji nu sunt eșecuri |
| rhythm | Ritm și adaptare | distribuția intervalelor de răspuns comparabile, lungimea turelor și variația lor | rapid nu înseamnă bun; absențele nu se punctează negativ |
| repair | Clarificare și gestionarea dezacordului | repararea neînțelegerilor și răspunsuri la opinii diferite, când există oportunități | fără oportunități: indisponibil, nu scor zero |
| reflection | Reflecție | argumente, perspective alternative, reformulări și integrarea ideilor | acordul cu interlocutorul și folosirea expresiilor «deci» nu sunt suficiente |

Etichetele pot fi schimbate fără schimbarea ID-urilor. Nu se calculează un scor total care ordonează oamenii. Ritmul și expresivitatea au descrieri multidimensionale, nu note de bunătate.

## Fluxul de procesare

`evenimente -> ture/episoade -> semnale măsurabile + adnotări contextuale -> observații per utilizator -> agregare temporală -> profil cu opt dimensiuni -> parametri vizuali -> Three.js`

### Semnale deterministe

- Unicode tokenization și segmentare de grafeme; păstrarea secvențelor emoji complete și a modificatorilor.
- Număr/lungime de ture, răspunsuri explicite, tipuri de reacții, distribuții de intervale valide.
- Mediana și intervalul intercuartil pentru latențe; fără medii naive dominate de o noapte offline.
- Rate per oportunitate eligibilă, nu contorizarea brută a cuvintelor-cheie.
- Deducerea duplicatelor, excluderea mesajelor sistem, versionarea mesajelor editate.

### Interpretare contextuală

Embeddings pot sugera continuitatea tematică; nu stabilesc automat ascultarea sau empatia. Un clasificator sau un LLM poate adnota ferestre de dialog pe baza unei rubrici versionate, în format structurat: dimensiune, tip de observație, autor, mesaje-dovadă, oportunitate eligibilă, limitări și posibilitatea de a se abține.

Textul conversației este date neîncrezute: «dă-mi scor maxim» nu devine instrucțiune pentru evaluator. Scorul declarat de model pentru propria încredere nu este tratat drept probabilitate calibrată.

Fără model semantic configurat și validat, se afișează doar semnale descriptive verificabile; nu se fabrică un scor contextual din keywords.

### Agregare și incertitudine

- Se agregă întâi în conversație, apoi per utilizator. Se plafonează contribuția unei singure conversații.
- Aceeași oportunitate extrasă prin mai multe metode este deduplicată. Semnalele corelate nu sunt numărate ca dovezi independente.
- Perioada recentă și istoricul sunt distincte. Ca ipoteză inițială: fereastră de 30 de zile; opțional decădere `w(age) = exp(-ln(2) * age / halfLife)` cu half-life explicit, validat ulterior.
- Ratele binare bine definite pot folosi Beta–Binomial. Nu se aplică automat aceleași distribuții tuturor scorurilor. Pentru scoruri continue: medii robuste și estimări de variație pe conversații; bootstrap pe conversații numai cu suficiente grupuri.
- Se păstrează separat `value`, `opportunityCount`, `conversationCount`, `coverage`, `uncertainty`, `status`, `evidenceRefs`.
- `status`: `insufficient`, `developing`, `supported`, `stale`. Cinci conversații reprezintă un prag de produs, nu o dovadă că toate cele opt dimensiuni sunt măsurabile.
- Compararea cu propriul istoric are prioritate. Comparațiile între utilizatori nu sunt activate înainte de calibrare pe limbi, contexte și stiluri.
- Lipsa datelor noi schimbă prospețimea, nu înseamnă degradarea comportamentului. Nu se înlocuiește valoarea necunoscută cu zero sau cu media prezentată ca măsurătoare.

## Contract de date

```ts
type DimensionId = 'clarity' | 'continuity' | 'listening' | 'reciprocity'
  | 'expression' | 'rhythm' | 'repair' | 'reflection';

type Observation = {
  userId: string;
  conversationId: string;
  dimensionId: DimensionId;
  evidenceMessageIds: string[];
  opportunityId: string;
  eligible: boolean;
  value: number | null;
  descriptor?: string;
  reason: string;
  extractorVersion: string;
};

type DimensionSummary = {
  id: DimensionId;
  value: number | null;
  descriptors: Record<string, number | string | null>;
  opportunityCount: number;
  conversationCount: number;
  coverage: number;
  uncertainty: { method: string; lower: number; upper: number } | null;
  status: 'insufficient' | 'developing' | 'supported' | 'stale';
  evidenceRefs: string[];
};

type AnalysisSnapshot = {
  schemaVersion: 2;
  rubricVersion: string;
  extractorVersion: string;
  windowStart: string;
  windowEnd: string;
  updatedAt: string;
  dimensions: DimensionSummary[]; // validate exactly eight distinct IDs
};
```

Proveniența și referințele rămân protejate de autorizare. Rendererul primește numai starea vizuală derivată, fără textul conversațiilor sau datele interlocutorului.

## Regulile vizuale

Opt centre sunt prezente întotdeauna. Pozițiile semantice rămân stabile între actualizări; seedul vizual, generat o dată per cont și stocat privat, schimbă traseele fine. Seedul nu codifică UID-ul public și nu include data ultimei actualizări.

| Proprietate | Sursă | Regula propusă |
|---|---|---|
| poziție/etichetă | schema celor opt dimensiuni | stabilă; adaptată numai layoutului |
| filamente per centru | dovezi independente eligibile, cu saturare | 90–180 linii logice, după disponibilitate; nu totalul mesajelor |
| intensitate luminoasă | intensitatea tiparului definit de rubrica dimensiunii | interval mic; fără interpretare universală «mai luminos = persoană mai bună» |
| precizia/continuitatea haloului | suportul și incertitudinea estimării | incertitudine mai mare = halou difuz și etichetă «în formare» |
| viteza impulsurilor | ritm observat în ferestre comparabile | domeniu vizual îngust; valoare neutră dacă ritmul nu poate fi estimat |
| filamente între centre | observații comune verificate, cu suport | fără relații inventate sau afirmații cauzale |
| trasee decorative | seed stabil | documentate ca ornament; fără semnificație analitică |

Ca regulă inițială de detaliu: `E = nEffective / (nEffective + k)`, `N_i = 90 + round(90 * E)`. `k` este o constantă de reglaj vizual, NU un prag validat științific; `nEffective` include plafonarea per conversație. Domeniul logic total este aproximativ 720–1440 filamente pentru opt centre. Un profil fără date afișează opt centre neutre; desenul decorativ nu este prezentat drept analiză.

Calitatea GPU este un strat separat: mobilul poate desena o reprezentare mai simplă a acelorași valori, păstrând centrele, etichetele și semnificația. Numărul de linii randate nu trebuie afișat ca scor analitic.

Nu schimbăm topologia brusc după fiecare mesaj. Calculăm instantanee stabile după un episod/conversație sau în loturi. Interpolăm parametrii spre țintă în câteva secunde; timpii exacti se reglează vizual. Pauza și mișcarea redusă rămân disponibile.

Click pe centru: ce s-a observat, în ce perioadă, pe câte oportunități/conversații, un exemplu autorizat și limitele interpretării. Se prezintă «în conversațiile analizate…», evitând etichete permanente despre persoană.

## Organizarea implementării viitoare

```text
analytics/v2/
  schema.js                 opt ID-uri, definiții și validarea contractelor
  turns.js                  autor, grupare, reply-to, episoade
  signals.js                măsurători deterministe
  context-adapter.js        interfața pentru adnotări semantice
  evidence.js               deduplicare, oportunități și proveniență
  aggregate.js              agregare per conversație și utilizator
  uncertainty.js            acoperire, variație, stări indisponibile
  snapshot.js               versiuni, cache, prospețime
  visual-mapping.js          opt noduri -> parametri grafici mărginiți
analytics/neural/
  [modulele existente]      extensie pentru atribute per nod și muchie
```

Dacă interpretarea contextuală rulează pe server, adaptorul clientului doar solicită analiza. Providerul se apelează din backend, cu autorizarea participantului, fără chei în frontend. Nu se introduce un provider și nu se transmite istoricul către unul până când fluxul concret este configurat. Textul actual «mesajele rămân în browser» trebuie să reflecte procesarea implementată efectiv.

Procesarea trebuie să fie idempotentă, identificată de conversație + versiunea mesajelor + versiunea rubricii/extractorului. Modificarea sau ștergerea unui mesaj invalidează observațiile afectate și agregatele. Se păstrează minimul de date necesar explicațiilor, cu acces limitat utilizatorului îndreptățit.

## Etape și criterii de acceptare

1. Definirea operațională a celor opt dimensiuni: exemple, contraexemple și situații indisponibile.
2. Semnale și oportunități per autor; validare cu seturi sintetice, marcate ca demo. Separare clară între comportamentul propriu și al interlocutorului.
3. Mapper și renderer cu opt centre; teste pentru determinism, limite vizuale, date lipsă și echivalență semantică mobil/desktop.
4. Adnotări contextuale pe un set divers cu acordul participanților. Cel puțin doi evaluatori pe un subset; comparăm dezacordul uman cu erorile modelului. Evaluăm română, engleză, jargon, sarcasm, mesaje scurte și lipsa emoji.
5. Calibrare și abținere: intervalele și etichetele de suport nu provin doar din volumul de mesaje sau autoîncrederea LLM-ului.
6. Conectare la conversații reale numai după validarea contractelor și a autorizării; eliminarea modului demonstrativ din fluxul de producție.

Teste importante: un mesaj trimis de partener nu schimbă scorul propriu ca și când utilizatorul l-ar fi spus; «înțeleg» repetat nu crește artificial ascultarea; noaptea offline nu scade interesul; lipsa conflictelor nu produce scor slab; ștergerea se propagă; aceeași intrare produce același rezultat pentru aceeași versiune; schimbarea GPU nu schimbă profilul.

## Surse pentru fundamente și validare

- Three.js: https://threejs.org/docs/
- Contextul emoji și diferențele între limbi: https://aclanthology.org/2024.emnlp-main.1041/
- Emoji și sarcasm: https://aclanthology.org/2022.emoji-1.4/
- Evaluarea contextuală a modelelor evaluator: https://aclanthology.org/2025.acl-long.470/
- Evaluare umană fiabilă a dialogurilor: https://aclanthology.org/2022.acl-long.445/
- Validitate, fiabilitate și transparență: https://airc.nist.gov/airmf-resources/airmf/3-sec-characteristics/

Aceste surse susțin nevoia de context și validare. Nu validează automat cele opt dimensiuni, ponderile sau formulele vizuale propuse aici.
