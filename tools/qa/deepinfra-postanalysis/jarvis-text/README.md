# Jarvis — prototip QA text, consultarea controlată a sursei

Nu este integrare în aplicație, antrenare sau evaluator acceptat. `run.mjs`
fără argumente verifică numai integritatea/statusul. Numai `--paid-qa`, hashul
manifestului și aprobarea exactă a plafonului permit inferența. Niciun test nu
apelează un model. Nu se reia o încercare consumată.

## Ce este reutilizat efectiv

Jarvis, commit `9ae5ec846b6b20a17b2d264e699d6234c4284b23`, licență MIT:
modelul de integrare `query` cu prompt propriu, un server MCP în proces,
unelte construite cu `tool`, verificare `PreToolUse` și `canUseTool`.
Se folosește chiar SDK-ul fixat de lockul sursei, nu o buclă proprie numită
Jarvis. SDK-ul și componentele sale au licențe distincte de MIT-ul Jarvis.
Vezi `THIRD-PARTY-NOTICES.md` și `source-inspection.json` din manifest.

Bridge-ul Jarvis nu este executat sau importat: ar încărca și funcții care nu
aparțin acestei probe. Nu există voce, cameră, interfață Jarvis, căutare,
fișiere personale, shell, subagenți sau conectori de cont.

## Arhitectură

`CLI QA → SDK query → gardă loopback → DeepInfra Anthropic Messages / Llama`

`SDK query → MCP lookup_messages → prefixul eligibil exact → SDK query`

Cheia reală este citită numai de procesul backend. Subprocesul SDK primește
un token local aleator, nu cheia DeepInfra; endpointul său este loopback.
Acesta este un control de rutare și permisiuni, nu o afirmație de izolare OS
perfectă a unui proces care rulează cu același utilizator Windows.

Gardianul verifică exact modelul, promptul semantic, intrarea bazei, unealta
unică și istoricul efectiv. Înlătură numai adaosurile SDK observate offline:
identitatea Claude, antetul administrativ de facturare, data curentă,
`cache_control`, metadatele de utilizator, `$schema` administrativ al uneltei
și `effort`. Nu adaugă gândire, exemple, referințe sau verdictul așteptat.

Unealta primește 1–12 ID-uri distincte și returnează textul exact, autorul și
poziția zero-based. Verifică tot setul înainte de acces: dacă un ID nu este
eligibil, nu returnează niciun mesaj. Nu trunchiază un rezultat prea mare;
întoarce o eroare locală. Nu clasifică și nu certifică relevanța dovezii.

## Diferențe declarate față de bază

Modelul, rubricile/politica2, blocurile semantice system/user, prefixele,
autorii, ID-urile, limba explicațiilor și parametrii `0 / 1 / 2304` rămân.
`tool-instruction.txt` este singurul bloc textual adăugat semanticii bazei.
Contextul poate include ulterior numai rezultatul modelului și al uneltei.

Transportul se schimbă din OpenAI Chat Completions în endpointul Anthropic
DeepInfra. Nu transmitem `response_format` OpenAI printr-un câmp Anthropic
nedocumentat. Obiectul `analysis:string` rămâne cerut în prompt și validat
local, dar decodarea nu este constrânsă prin schema minimală a bazei.
Această diferență împiedică atribuirea cauzală exclusivă a unui câștig uneltei.

Furnizorul primește `stream:false`. Gardianul transformă plicul complet în
evenimente SSE pentru SDK; nu rescrie conținutul. Nu este accelerare și nu
măsoară timpul real până la primul token. Rutele auxiliare SDK, inclusiv
`/api/hello`, nu sunt trimise furnizorului și se raportează separat.

Documentația DeepInfra confirmă endpointul generic Anthropic și posibilitatea
configurării modelelor proprii. Nu confirmă universal acest model + SDK +
unealtă + dimensiunea corpurilor. Această compatibilitate rămâne necunoscută
până la proba plătită aprobată separat.

## Limite și buget

6 sesiuni independente, 3 RO/3 EN, 36 celule. Maximum 3 generații furnizor
pe sesiune inclusiv finalul, 18 total, 2 execuții de unealtă pe sesiune.
O cerere de unealtă în runda3 încheie sesiunea fără rezultat final; nu se
execută unealta și nu există runda4. Retry-ul SDK este blocat înaintea
oricărei retrimiteri plătite. Nu există fallback sau reparare plătită.

Timeout per generație: headere360s, recepție30s, salvare10s, plafon410s.
Plafon sesiune1260s; plafon lot7580s. Sunt maxime de siguranță, nu estimări.
Întreruperea oprește orice nouă trimitere; cererea deja transmisă poate rămâne
în așteptare până la limita sa, pentru salvarea rezultatului/costului.
Închiderea brutală a terminalului nu dovedește anularea ori nefacturarea.

Rezervăm costul tuturor celor18 generații, fără reducere pentru cache sau
runde nefolosite. Prima intrare: numărul exact de bytes JSON +4096 tokenuri
guard. Rundele2/3: maximum32768/49152 bytes +4096 guard fiecare; output2304.
Guardul nu este o tokenizare măsurată. Refuzăm depășirea fără trunchiere.
Tarif standard verificat14.11.2026:0,10USD/M input și0,32USD/M output.
Rezerva este `ceil(1,25 × cost_guard)` în microUSD; păstrăm toate rezervările
anterioare, inclusiv costuri necunoscute. Manifestul dă sumele exacte.

Primele6 corpuri sunt salvate și hashate înainte de aprobare. Corpurile
rundelor2/3 nu pot fi cunoscute înaintea răspunsurilor; constructorul și
plafoanele sunt înghețate, iar corpul exact/hashul sunt salvate înainte de
fiecare trimitere. Nu pretindem că hashurile unor corpuri adaptive există
deja. Nu sunt trimise numele perechilor QA, rubrici gold sau relecturi.

## Evaluare și decizie

Parserul v3 și definiția creditului rămân cele ale comparației închise.
Manifestul păstrează 36 referințe și comportamentele pozitive/negative,
disputele, afirmațiile și creditul istoric al bazei. Referințele sunt AI pe
material cunoscut; evaluarea nu devine validare independentă de produs.

Se raportează separat validitatea JSON/extracția, verdictul, explicația,
relevanța/suficiența dovezii, titularul, cronologia, citarea literală,
afirmațiile false și absențele false, comportamentele omise. Secțiunile
nelocalizate sunt lipsuri tehnice, nu abțineri. Duplicate/conflicte vizibile.
Consultarea sursei nu primește credit semantic: verificăm dacă informația
returnată chiar susține afirmația finală. Nu presupunem că simpla consultare
a produs explicația.

Criteriul fix este în `protocol.json`: toate6 finale/36 secțiuni disponibile,
consultare reală în ambele limbi, păstrarea tuturor comportamentelor anterior
integral documentate și importante, fără creșterea afirmațiilor nejustificate
global/per limbă sau erori noi de titular/sursă/viitor; cel puțin o corectare
semantică și mai puține afirmații false ori mai multe comportamente integral
documentate. Un rezultat mixt nu avansează; nu alegem variante pe centre.

Reciprocitatea și Ritmul rămân observațiile calculatoarelor locale, separate
de cele36 judecăți semantice. Timpii fictivi/sintetici nu sunt timpi umani reali.
Niciun scor, filtru anterior, sinteză plătită, integrare sau deploy nu este activat.

## Comenzi fără inferență

`node --test tools/qa/deepinfra-postanalysis/jarvis-text/test.mjs`

`node tools/qa/deepinfra-postanalysis/jarvis-text/run.mjs`

Pregătirea se execută o singură dată cu `--prepare`; directorul ieșirii trebuie
să fie gol. Comanda plătită necesită hash și plafon exacte, furnizate separat
proprietarului. Nu publica cheia în chat sau în fișiere.
