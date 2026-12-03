# Candidat unic — citare și afirmații observabile

Stare actuală: **executat și recitit complet; candidatul NU avansează. Nu relansa comanda plătită.** Se păstrează integral configurația comună de bază. Parserul v2, răspunsurile, referințele și toate evaluările originale rămân intacte; nu este selectat un amestec pe centre.

## Închiderea comparației

- 24/24 răspunsuri complete, JSON conforme și utilizabile; toate cele 144 celule candidate recitite și comparate cu cele 144 celule înghețate ale bazei.
- Verdict: **130→133/144**; verdict cu explicație susținută semantic: **125→128/144**; integral: **113→123/144**. O explicație semantic potrivită conține `already` în afara unui citat; creditul de limbă integrală nu i se acordă și textul nu este tradus retroactiv.
- Citate literale: **49/53→64/64**; distincte în interiorul fiecărei analize: 39/43→52/52. Repetarea nu generează comportamente suplimentare. Creditul pe celule support cu dovadă suficientă și citat B exact/relevant: **70→79**; nu este număr de apariții și nu înlocuiește explicația corectă.
- **8** dintre cele 12 deficite inițiale sunt recuperate exclusiv documentar; cele **4** observații pozitive RO t10 încă nu au citat. Există **3** recuperări de explicații pozitive susținute (Claritate RO t11; Ascultare EN t2/t7), nu noi etichete pozitive în aceste cazuri.
- Observații nejustificate: **8→10**, respectiv **4→7** în afara disputelor. Cele două interpretări pozitive protejate pierdute sunt Exprimare RO t4 (introduce teama) și Ascultare RO t11 (justificare generică prin numărul de capitole). Regresiile noi de la EN t10 atribuie Ascultare/poziție proprie unei întrebări despre preferința interlocutorului.
- Regula fixată respinge candidatul: deși recuperarea integrală a comportamentelor crește în ambele limbi, există încălcări ale protecției pe Ascultare și Exprimare RO/EN. Decizia nu depinde numai de explicația generică despre capitole sau de penalizarea cuvântului `already`: observațiile nejustificate noi rămân în afara disputelor.
- Parserul neschimbat delimitează **143/144** secțiuni: Reflecție RO t7 începe cu „Nu există dovezi suficiente pentru a evalua Reflecție”. Ea este prezentă și localizată manual numai pentru relectură; prezentarea 143/144 nu este reparată ori rescrisă și nu se numără o omisiune semantică automată.
- Durată lot: **515,228 s** (8 min 35 s). Suma cererilor: RO **277,859 s**, EN **236,742 s**. Estimarea furnizorului: **0,00768566 USD**, factura efectivă necunoscută. Plafonul înregistrat **1,474649 USD** și toate rezervările conservatoare rămân păstrate; nu este autorizat alt apel.
- **101 teste offline trec** (17 pentru închiderea curentă, 84 relevante existente). Testele vechi de *pregătire* care așteaptă un registru bugetar anterior nu se relansează după o nouă tentativă; sursele, rezultatele și relecturile lor sunt verificate read-only și rămân intacte.

Rezultate în `output/private-evaluation/2026-11-08-postanalysis-full-eight-grounding-1`: `report.md`, `comparison.json`, `semantic-judgments.json`, `summary.json`, `participant-reviewed.md`, `verification.json`. Acestea sunt artefacte derivate noi; nu suprascriu răspunsurile brute, referințele sau prezentarea originală.

Reproducere offline fără scriere și fără API: `node tools/qa/deepinfra-postanalysis/finalize-full-eight-grounding.mjs`.

Relectură AI de același asistent, cu variantele și referințele vizibile, nu validare umană independentă. Două conversații fictive deja inspectate, cinci celule disputate, zero referințe counter și numai un support de Reflecție pe limbă. Niciun candidat nu este declarat evaluator de produs. Nu se pornește automat alt prompt, model, lot sau filtru; verificarea configurației păstrate pe conversații noi rămâne o etapă separată.

## Pregătirea istorică păstrată mai jos — aprobarea și comanda au fost consumate

## Deficitul exact, fără recalcularea bazei

Reper: 130/144 verdicte în acord, 125/144 cu explicație susținută, 113/144 integral corecte. Diferența 125−113 este de 12 celule:

| Țintă | Centre afectate | Număr | Deficit în relectura originală |
|---|---|---:|---|
| NEW-RO-02:t2 | Claritate, Continuitate, Ascultare | 3 | Niciun citat în analiză |
| NEW-RO-02:t9 | Claritate, Continuitate | 2 | Singurul citat B schimbă „În” în „în” |
| NEW-RO-02:t10 | Claritate, Continuitate, Ascultare, Exprimare | 4 | Niciun citat în analiză |
| NEW-EN-01:t0 | Claritate | 1 | Niciun citat în analiză |
| NEW-EN-01:t10 | Claritate, Continuitate | 2 | Niciun citat în analiză |

Total: **10 fără citat, 2 cu citatul neexact, 0 cu dovada marcată insuficientă în aceste 12**. Aceasta descrie evaluarea AI înghețată, nu o validare independentă nouă. Alte cinci celule au verdictul potrivit, dar explicație nesusținută; între ele există și dovadă nepotrivită (Ascultare EN t2). Sunt păstrate distinct, nu declarate rezolvabile doar prin citare. `deficit-audit.json` păstrează toate ID-urile, textele și verificările originale, în afara payloadurilor.

## Diferența exactă de prompt

Imediat după propoziția existentă:

> Explicațiile rămân în română, iar citatele se copiază exact din original, în limba sursei. Nu traduce în interiorul ghilimelelor.

se adaugă numai:

> Pentru observațiile de comportament, include în aceeași analiză un fragment scurt, exact și relevant din B, între ghilimele; poate susține mai multe centre fără să fie repetat. Descrie numai acțiunea observabilă și relația ei cu rubrica, fără presupuneri despre competență, înțelegere, preferințe sau motive nedemonstrate.

Nu este demonstrată o contradicție în vechea instrucțiune: ea cerea deja citate exacte din prefix. Precizarea face explicit B și evitarea speculațiilor. Este o ipoteză verificabilă de prezentare a instrucțiunii, nu dovada cauzei interne a erorilor. Nu sunt introduse țintele, replicile sau răspunsurile lor așteptate în instrucțiune.

Restul corpului fiecărei cereri este identic: mesajul user și taskul, toate rubricile/notelor, modelul `meta-llama/Llama-3.3-70B-Instruct-Turbo`, endpointul, schema cu singurul string `analysis`, temperature=0, top_p=1, n=1, stream=false, max_tokens=2304. Prefixele rămân numai până la B. Citatele EN rămân EN; explicațiile sunt în română. Nu cerem câte un citat repetat în fiecare secțiune, un A necondiționat, altă ordine de raționare sau un nou câmp.

## Comparație și criteriu fixate înaintea predicțiilor

- Se reutilizează cele 24 răspunsuri înghețate ale bazei; se pregătesc **24 cereri noi numai pentru candidat**, în aceeași ordine, aceleași 24 contribuții din două conversații fictive deja inspectate. 144 celule pereche / 288 judecăți de model comparate. Nu este un test nou sau o comparație contemporană; variația furnizorului în timp rămâne un factor posibil.
- Toate cele 144 referințe sunt copiate byte-identic. Cele cinci dispute rămân vizibile și în numitorul principal; cele două diferențe istorice față de etichetele-sursă sunt păstrate, nu reajustate după rezultat. Nu există referințe counter; nu se pretinde măsurarea acelei capacități.
- Se păstrează regula de dezvoltare existentă: numărul comportamentelor prezente integral susținute trebuie să crească **în ambele limbi**, pe celulele nedisputate, fără scădere pe centru/limbă a recuperării interpretărilor susținute support/counter sau creștere a observațiilor nejustificate.
- Protecția explicită suplimentară, stabilită acum: niciunul dintre cele **78 comportamente pozitive nedisputate deja corect interpretate și justificate** nu poate fi pierdut; pe niciun centru/limbă nu poate scădea acordul verdictelor ori numărul interpretărilor susținute nedisputate. Nu schimbă criteriile de produs, ci împiedică schimbul unei regresii semantice pe mai mult credit de citare.
- Câștigul exclusiv prin citat pentru o interpretare deja susținută este **documentare**, nu comportament semantic nou recuperat. Se raportează separat verdictul, explicația, dovada, integralitatea, citarea exactă/relevantă, omisiunile, observațiile nejustificate, abținerile, contradicțiile și indisponibilitățile; toate corectările/regresiile sunt pe centru și limbă. Exactitatea citatului se verifică mecanic; relevanța rămâne judecată semantică după aceeași metodă.
- Se păstrează metrica integrală existentă: verdict și explicație susținute, dovadă suficientă și citat B exact/relevant în aceeași analiză pentru observații pozitive, sau lipsă reală pentru abstain. Niciun citat nu este completat, normalizat ori înlocuit după generare.
- `review-blank.json` și `comparison-blank.json` sunt goale pentru candidat; etichetele AI nu devin validare umană independentă. `compareReviewed()` aplică regula doar după relectură completă, nu clasifică automat proza. Testele sale cu rânduri artificiale nu sunt predicții sau rezultate.
- La final: bază întreagă, candidat întreg sau rezultat neconcludent; fără amestec pe centre, reformulare, model/lot nou ori filtru automat. Verificarea configurației alese pe conversații noi rămâne o etapă separată.

## Manifest, limite și buget

Director: `output/private-evaluation/2026-11-08-postanalysis-full-eight-grounding-1`.

SHA-256 manifest: **`3c6e00db86a87254eca21ce4675280471e933c1bfd67a78a2ed53c40ed90ee4d`**.

Corpurile complete măsoară **6.428–7.809 bytes UTF-8**, fiecare cu exact **345 bytes** în plus, numai în system. Guardul de input rămâne bytes+4096, nu măsurare cu tokenizerul. Output rămâne 2.304 tokenuri. Limitele existente: pregătire 10 s, antete 240 s, corp 30 s, salvare 10 s, maximum 290 s/cerere și 6.980 s/lot. Acestea sunt limite, nu durate promise.

Plafonul curent și rezervările conservatoare reținute sunt **1,418803 USD**; disponibil conservator **0**. Rezerva suplimentară necesară pentru cele 24 de cereri este **0,055846 USD**, iar plafonul cumulat propus **1,474649 USD**. Baza tarifară este cea QA fixată anterior, nu o factură sau un preț curent reverificat. Costul efectiv al acestui lot este încă nemăsurat. Nu eliberăm rezervele vechi pe baza costurilor estimate și soldul contului nu extinde autorizarea.

108 teste offline trec: 24 noi plus cele 84 relevante existente. Niciun apel API, antrenare, integrare sau deploy. Pregătirea/statusul nu citesc cheia și nu fac inferență. Manifestul și fiecare corp sunt verificate înaintea apelului; tentativa durabilă și lockul comun împiedică relansarea. Fără retry/fallback/reparare plătită. Răspunsul complet invalid se păstrează și lotul continuă; erorile tehnice/bugetare descrise opresc.

## Comanda proprietarului — o singură pornire

Rularea de mai jos cere aprobarea explicită a noului plafon. Nu este necesară trimiterea cheii în chat.

```powershell
Set-Location -LiteralPath 'C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb'
$qaApproval = Read-Host 'Aprobi plafonul cumulat 1,474649 USD pentru acest singur lot de 24 cereri? Scrie APROB'
if ($qaApproval -ceq 'APROB') {
    $qaManifest = 'C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb\output\private-evaluation\2026-11-08-postanalysis-full-eight-grounding-1\manifest.json'
    $qaExpectedHash = '3c6e00db86a87254eca21ce4675280471e933c1bfd67a78a2ed53c40ed90ee4d'
    if ((Get-FileHash -LiteralPath $qaManifest -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant() -cne $qaExpectedHash) {
        throw 'Manifest diferit. Oprit fara apeluri.'
    }
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaSecret = Read-Host 'Introdu cheia DeepInfra' -AsSecureString
        $env:DEEPINFRA_QA_TOKEN = [System.Net.NetworkCredential]::new('', $qaSecret).Password
        Remove-Variable qaSecret
    }
    node tools/qa/deepinfra-postanalysis/probe-full-eight-grounding.mjs --paid-qa --manifest-sha256=3c6e00db86a87254eca21ce4675280471e933c1bfd67a78a2ed53c40ed90ee4d --approved-cap-micro-usd=1474649
} else {
    Write-Host 'Oprit: plafonul nou nu a fost aprobat. Niciun apel lansat.'
}
```

După pornire, procesul Node rulează independent de răspunsurile Codex. Nu porni alt proces și nu relansa la așteptare. La „gata”, citește rezultatele, fără noi apeluri. Relectura semantică este încă necesară și nu este produsă de validitatea JSON sau de parser.
