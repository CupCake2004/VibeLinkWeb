# Verificator semantic — Ascultare și Exprimare

Stare: pregătit și înghețat, **zero apeluri**. Generatorul, promptul bazei, parserul v2 și toate rezultatele originale sunt neschimbate. Același model DeepInfra `meta-llama/Llama-3.3-70B-Instruct-Turbo`, ca pas separat de verificare. Rezultatul nu va demonstra independența față de generator: ambele sarcini folosesc același model.

## Inventar și reguli

- Toate cele 92 de celule măsurate sunt inventariate, inclusiv abținerile și judecățile neconcludente. Se transmit doar cele 89 delimitate automat, fără filtrare după etichetă sau citare: 46 RO și 43 EN. Ordinea este fixă, 46 de cereri seriale, una pentru fiecare contribuție B: 43 cereri cu două secțiuni și trei cu o secțiune. Nu se transmit replici ulterioare, referințe, delimitări manuale, relecturi sau răspunsuri ale verificatorului.
- Golurile parserului: Ascultare la FRESH-RO-02:t1 și Exprimare la FRESH-RO-03:t2 și FRESH-EN-01:t5. Sunt excluse din expediere, nu transformate în abțineri. Alte patru celule ale acestor centre au fost nemăsurate în bază și nu intră în comparație.
- Verificatorul primește rubrica, prefixul cu ID-uri/autori, A/B și secțiunea originală verbatim. Pentru fiecare afirmație existentă cere o ancoră exactă în original, clasificare `supported` / `contradicted` / `insufficient`, justificare și locatori în prefix. `no_behavior` rămâne distinct și nu publică nimic.
- O secțiune este admisă numai dacă toate afirmațiile returnate sunt susținute și valide local. Pentru susținere, se cer dovezi din A+B la Ascultare și din B la Exprimare, găsite inclusiv direct în prefix. Nu se impune ca originalul să le fi citat. Validatorul verifică forma, identitatea și potrivirea literală, nu relevanța sau dacă verificatorul a omis o afirmație. Relectura acestor aspecte rămâne obligatorie, fără a reeticheta rezultatele istorice.
- Poartă de dezvoltare fixată: rezultate valide pentru toate cele 89 de celule transmisibile; **mai mult de 7** observații bine susținute păstrate per total, fără pierdere numerică a lor în niciun centru/limbă; fără mai multe observații false în niciun centru/limbă față de mecanic (0/0 la Ascultare RO/EN; 0/1 la Exprimare); fără abțineri reinterpretate drept comportament sau judecăți neconcludente publicate. Verdictele corecte cu explicație slabă se raportează separat. Un rezultat incomplet rămâne tehnic neconcludent. Cele 29 de observații bine susținute și cele 20 false provin din relectura înghețată, nu din răspunsurile verificatorului.
- După rulare: comparație pe centru/limbă și celulă, plus sensibilitate fără disputele existente. Exemplul de prezentare se fixează acum la **FRESH-RO-02, P1**. Afișează numai secțiunile originale admise, fără confirmare de la participant, împreună cu faptele structurale calculate local și sugestiile generale separate. Este exemplu QA, nu publicare.

## Manifest și buget

Artefacte de lansare: `output/private-evaluation/2026-11-09-postanalysis-semantic-verifier-2`. Revizia de pregătire `-1` nu a fost lansată și nu este utilizabilă: `-2` fixează ordinea deterministă a amprentelor surselor, fără să schimbe corpurile, protocolul sau bugetul. SHA-256 al manifestului de lansare:

`cad545df23adedc3a41f9768ad994b21eb94361965527fa827ad7c54e2657dcd`

Plafon anterior **1,690239 USD**, rezervat integral conservator. Rezervă suplimentară **0,087934 USD**; plafon cumulat necesar **1,778173 USD**. Estimare fixată în registrul QA, nu tarif verificat în timp real sau factură. Corpurile exacte au 4.813–6.926 octeți; gardă = corp + 4.096. Maximum 1.536 tokenuri de ieșire pentru până la două secțiuni (maximum 571 caractere de proză originală pe cerere, plus afirmații, justificări și citate în rezultat). Acesta este un plafon, nu o garanție de finalizare. Combinația exactă a schemei verificatorului nu a fost testată la furnizor.

Transport: 240 s până la antete, 30 s pentru corp, maximum 290 s per cerere, maximum 3 h 42 min 40 s cumulat. Păstrează răspunsurile complete invalide și continuă serial; se oprește la eroare HTTP/de schemă, transport, răspuns incomplet, lipsă usage sau gardă depășită. Rezervările se păstrează la oprire. Fără retry, fallback, trimiterea conversațiilor reale sau integrare.

## Lansare unică de către proprietar

```powershell
Set-Location -LiteralPath 'C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb'
$qaApproval = Read-Host 'Aprobi plafonul cumulat de 1,778173 USD pentru acest lot de 46 cereri? Scrie APROB'
if ($qaApproval -ceq 'APROB') {
    $qaManifest = 'output/private-evaluation/2026-11-09-postanalysis-semantic-verifier-2/manifest.json'
    $qaHash = 'cad545df23adedc3a41f9768ad994b21eb94361965527fa827ad7c54e2657dcd'
    if ((Get-FileHash -LiteralPath $qaManifest -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant() -cne $qaHash) {
        throw 'Hashul manifestului nu corespunde. Niciun apel lansat.'
    }
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaSecret = Read-Host 'Introdu cheia DeepInfra' -AsSecureString
        $env:DEEPINFRA_QA_TOKEN = [System.Net.NetworkCredential]::new('', $qaSecret).Password
        Remove-Variable qaSecret
    }
    node tools/qa/deepinfra-postanalysis/probe-semantic-verifier.mjs --paid-qa "--manifest-sha256=$qaHash" --approved-cap-micro-usd=1778173
} else {
    Write-Host 'Oprit: plafonul nou nu a fost aprobat. Niciun apel lansat.'
}
```

Nu relansa comanda. Evaluatorul offline pregătit citește și verifică răspunsurile brute, apoi consultă referințele și relectura pentru raport și exemplul de participant. **17 teste offline au trecut**, inclusiv o simulare integrală a celor 46 de cereri fără rețea.
