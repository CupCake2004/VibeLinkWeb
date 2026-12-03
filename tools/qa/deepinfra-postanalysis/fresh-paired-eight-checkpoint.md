# Bază versus candidat: lot nou RO/EN pentru cele opt centre

**Stare:** manifest înghețat și verificat offline; zero apeluri API și zero cost nou observat. Această livrare nu aprobă suplimentul. Numai comanda de la final, pornită explicit de proprietar, poate executa lotul. Nu se relansează după o întrerupere.

## Lot și limitări

Opt conversații fictive scrise de asistent, patru RO și patru EN, fără traduceri între ele. Fiecare are șase contribuții, câte trei de la fiecare participant, inclusiv deschiderea fără A. Rezultă 48 de contribuții, 48 de perechi de cereri și maximum 96 de cereri: 288 de celule comparate pereche, 576 de judecăți semantice. Se păstrează 16 prezentări pe participant pentru fiecare braț, cu toate cele opt centre; Reciprocitatea și Ritmul se calculează local pe timestampuri sintetice și nu intră în numitorul semantic.

| ID | Familie |
| --- | --- |
| FRESH-RO-01 | Chit pentru mozaic și sensul unui rost deschis |
| FRESH-RO-02 | Marcaj de direcție la o moară de maree |
| FRESH-RO-03 | Durata subtitrărilor versus font |
| FRESH-RO-04 | Specie de molie, poză indisponibilă |
| FRESH-EN-01 | Ceramică pentru expunere, identificarea raftului |
| FRESH-EN-02 | Ecou sub o arcadă și ambiguitate de editare |
| FRESH-EN-03 | Soldul facturii versus consumul măsurat |
| FRESH-EN-04 | Alegerea fotografiei corului și limita privind numele |

Lotul este dimensionat pentru patru contexte distincte pe limbă și toate clasele active, inclusiv contribuții inițiale, referenți indisponibili, corecturi, refuzuri și controale construite. Sunt numai 12 referințe `counter`: câte una pe limbă pentru Claritate, Continuitate, Clarificare și Reflecție, câte două pentru Ascultare. Exprimarea rămâne binară. Au fost comparate 849 de replici normalizate din 11 corpuri istorice: nicio coincidență de replică mai lungă de cinci cuvinte; trei formule scurte de control comune. Separarea scenelor a fost verificată și prin citire, nu dedusă din potrivirea de șiruri. Nu este un lot natural, o evaluare umană independentă sau un eșantion suficient pentru concluzii despre produs.

Referințele de mai jos sunt în ordinea support / counter / abstain, **fără cele opt celule disputate**. Inventarul din manifest acoperă și numitorul complet de 24 pentru fiecare centru și limbă.

| Centru | RO | EN |
| --- | ---: | ---: |
| Claritate | 22 / 1 / 1 | 22 / 1 / 1 |
| Continuitate | 13 / 1 / 9 | 15 / 1 / 7 |
| Ascultare | 7 / 2 / 12 | 10 / 2 / 10 |
| Exprimare | 8 / — / 15 | 11 / — / 13 |
| Clarificare | 7 / 1 / 16 | 11 / 1 / 12 |
| Reflecție | 2 / 1 / 21 | 3 / 1 / 20 |

## Control și decizie

- Corpurile executate istoric și prompturile lor au fost verificate prin hash. Același model, endpoint, schemă `{"analysis": string}`, temperatură 0, top-p 1, o completare fără streaming, maximum 2.304 tokenuri de ieșire și același parser v2. În perechile noi diferă doar cele două propoziții adăugate în promptul candidatului. Prefixul se termină la B; nu transmite referința, timestampurile, mesaje ulterioare sau alte răspunsuri.
- Ordinea fixă este serială, cu perechi adiacente. Fiecare braț pornește primul în 24 de perechi, câte 12 pe limbă și câte trei pe conversație. Nu se reutilizează predicțiile istorice. Reunirea pe participant este deterministă, fără apel de sinteză, filtrare sau scor.
- Relectura păstrează verdictul, explicația, relevanța și suficiența dovezii, citatele exacte și absențele reale distincte. O citare exactă nu dovedește relevanța. Se raportează omisiunile, observațiile false sau fără susținere, corectările/regresiile pereche și lipsurile tehnice. O secțiune localizată manual în brut rămâne nelocalizată automat. Nicio secțiune lipsă nu devine abținere.
- Decizie nouă, simetrică pe cele 280 de perechi nedisputate: un braț are avantaj numai dacă mărește atât totalul integral corect, cât și numărul comportamentelor prezente integral documentate în fiecare limbă. Nicio combinație centru–limbă nu poate pierde verdicte corecte sau interpretări susținute ori câștiga observații false/nesusținute; niciun support/counter susținut nu poate fi pierdut. Câștigurile strict de citare nu sunt prezentate drept recuperare semantică. Cele opt perechi disputate se raportează și cu verdictul alternativ, fără readjudecare. Material brut inutilizabil pentru oricare pereche face decizia tehnic neconcludentă.
- Dacă niciun braț nu trece, rezultatul este mixt/fără avantaj clar; baza rămâne provizoriu, fără a fi declarată câștigătoare. Alegerea finală revine proprietarului. Nu se combină brațele pe centre și nu se pornește altă rulare. Decizia istorică rămâne că **113/144 → 123/144 nu a fost suficient pentru avansare pe materialul cunoscut**.

## Manifest și buget

Folder: `output/private-evaluation/2026-11-09-postanalysis-fresh-paired-eight-1`. `manifest.json` fixează cele 96 de corpuri și hashuri, ordinea, sursele, parserul și artefactele. Hash SHA-256:

`18f3b6cf3d029ba66901e8b267e01c4c5a440145972ca0ae4db8605598791674`

Plafonul precedent este **1,474649 USD**, integral rezervat conservator. Este necesar un supliment de **0,215590 USD**, adică un plafon cumulat de **1,690239 USD**. Nu se eliberează rezervele istorice. Estimarea folosește tariful de calcul fixat în QA, nu un tarif curent verificat și nu suma facturată. Corpurile au 6.041–7.026 octeți; garda este lungimea corpului plus 4.096, nu numărul de tokenuri măsurat. Rezervarea pe cerere este între 0,002189 și 0,002312 USD, cu marjă de 25% inclusă.

Limite: 10 s pregătire, maximum 240 s până la antetele răspunsului, 30 s pentru corp și 10 s pentru salvare; 290 s limită per cerere, 1 MiB răspuns și 7 h 44 min 20 s limită cumulată conservatoare. Durata efectivă nu este cunoscută. Oprire fără retry/fallback la eroare tehnică, răspuns incomplet, încălcare de integritate, timp sau buget. Un răspuns complet dar JSON neconform se păstrează ca atare și nu se repară.

Offline: **123/123 teste trecute**, dintre care 22 dedicate noului lot, plus **12/12** din `npm run test:deepinfra`. Statusul a reverificat manifestul și toate artefactele; nu există `attempt.json`.

## Pornire unică de către proprietar

```powershell
Set-Location -LiteralPath 'C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb'
$qaApproval = Read-Host 'Aprobi plafonul cumulat de 1,690239 USD pentru acest singur lot de 96 cereri? Scrie APROB'
if ($qaApproval -ceq 'APROB') {
    $qaManifest = 'output/private-evaluation/2026-11-09-postanalysis-fresh-paired-eight-1/manifest.json'
    $qaHash = '18f3b6cf3d029ba66901e8b267e01c4c5a440145972ca0ae4db8605598791674'
    if ((Get-FileHash -LiteralPath $qaManifest -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant() -cne $qaHash) {
        throw 'Hashul manifestului nu corespunde. Niciun apel lansat.'
    }
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaSecret = Read-Host 'Introdu cheia DeepInfra' -AsSecureString
        $env:DEEPINFRA_QA_TOKEN = [System.Net.NetworkCredential]::new('', $qaSecret).Password
        Remove-Variable qaSecret
    }
    node tools/qa/deepinfra-postanalysis/probe-fresh-paired-eight.mjs --paid-qa "--manifest-sha256=$qaHash" --approved-cap-micro-usd=1690239
} else {
    Write-Host 'Oprit: plafonul nou nu a fost aprobat. Niciun apel lansat.'
}
```

Scriptul își reverifică hashurile, registrul și aprobarea exactă înainte de primul apel. După terminare, păstrează terminalul/fișierele de rezultat și anunță asistentul; nu retrimite cheia și nu rula din nou comanda. Relectura și decizia rămân de făcut fără apeluri suplimentare.
