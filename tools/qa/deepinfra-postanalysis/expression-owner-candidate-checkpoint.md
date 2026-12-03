# Exprimare — candidat cu verificarea titularului

Stare: manifest înghețat, zero apeluri pornite. Un singur candidat, fără integrare sau schimbarea bazei. Diagnosticul anterior rămâne neschimbat: 18/18 verdicte în acord cu indiciul în A imediat, 1/3 cu indiciul în istoric; cele două erori au atribuit lui B poziția altcuiva.

## Diferența de prompt

Imediat după delimitarea existentă care începe cu „Exprimare: identifică ideea…”, în aceeași linie, se adaugă un spațiu și textul următor. Nu se elimină și nu se înlocuiește nimic:

> Înainte de a atribui o opinie, preferință sau alegere lui B, identifică din intervenția A și din istoricul eligibil cui îi aparține. Dacă B reproduce alegerea altcuiva, nu i-o atribui lui B, chiar dacă formularea reprodusă este la persoana întâi. O alegere proprie poate fi exprimată și printr-un răspuns scurt sau prin citarea propriilor cuvinte. Dacă poziția proprie este identificabilă, numește în explicație indiciul care stabilește cui îi aparține. Dacă titularul nu poate fi stabilit, nu-l presupune.

Se păstrează politica 2, modelul `meta-llama/Llama-3.3-70B-Instruct-Turbo`, sistemul rămas, sarcina din mesajul utilizatorului, schema `analysis`, parametrii și parserul v2. Niciun exemplu sau rezultat de evaluare nu intră în prompt.

## Două măsurători, fără amestecarea rezultatelor

- **Lot nou:** 12 perechi, 6 RO și 6 EN. Toate păstrează A, B, autorii și structura identice; numai m0 schimbă titularul sau sursa. În fiecare limbă: alegere scurtă, citat la persoana întâi, limită personală, plus trei schimburi de opt ture (regulă, conținut mixt și fapt). În acestea, apar și fapte, reguli și poziții personale în alte intervenții, fără ca acestea să devină automat afirmații ale lui B. De pildă, „The matte one.” este alegerea proprie sau cea a lui Ivy, conform m0; întrebarea imediată este identică. **48 de cereri** (24 intrări × două brațe), cu ordine echilibrată pe limbă și tip de referință.
- **Regresie:** candidatul pe cele 24 de intrări vechi, după lotul nou. **24 de cereri**. Baza istorică rămâne exact cea salvată, nu este relansată și nu intră în scorul de generalizare. Comparația istorică nu controlează variația în timp a furnizorului.
- Referințele conțin eticheta, m0 literal cu autor, A și B literale și, unde există, pasajul corroborant. Sunt ficțiune și adnotări AI stabilite înainte de predicții. Cazurile, sursele și rezultatele de referință nu intră în corpurile transmise. Se evaluează numai Exprimarea din răspunsurile cu șase centre.

## Regula fixată înainte de rulare

O pereche e rezolvată numai dacă ambele verdicte și ambele explicații identifică titularul/sursa corect. Explicația generică sau eticheta corectă fără indiciul din context nu primește credit integral. Nu se cere citat literal pentru scorul semantic.

Pe lotul nou, cerem împreună: mai puține atribuiri false, mai multe explicații corecte cu verdict corect și mai multe perechi integral rezolvate, toate pe aceleași cazuri punctabile și fără înrăutățire în vreo limbă. Cel puțin o atribuire falsă trebuie corectată efectiv la abținere, nu doar făcută neconcludentă. Nu acceptăm o atribuire falsă nouă sau pierderea vreunei poziții proprii recunoscute de bază. Regresia veche nu poate introduce noi atribuiri false, pierde poziții proprii deja recunoscute sau pierde cazuri deja corecte integral.

Lipsurile parserului sunt raportate separat, fără completare manuală. Cerem minimum 5 din 6 perechi comune per limbă pe lotul nou și cel puțin 8 intrări comune per limbă în regresie, fără reducere de acoperire pe limbă sau pierderea unei secțiuni proprii corect recunoscute de bază. Numitorii planificați rămân vizibili. Lipsa acoperirii minime duce la rezultat tehnic neconcludent. Trecerea tuturor criteriilor permite numai o decizie explicită a proprietarului.

## Manifest și buget

`output/private-evaluation/2026-11-10-postanalysis-expression-owner-candidate-1/manifest.json`

SHA-256: `2aea9691fe815430592dc70ceda62fec72f1e43737925fdf4ca96fc1a7fb14d0`

**72 de cereri seriale**; rezervă nouă **0,162974 USD** (0,108701 USD lot nou; 0,054273 USD regresie). Plafon anterior integral rezervat **1,830847 USD**; plafon cumulat necesar **1,993821 USD**. Estimare conservatoare din corpurile înghețate, nu sumă facturată sau tarif actual verificat. Limite ca la bază, 2.304 tokenuri de ieșire, maximum 290 s per cerere și limită cumulată 5 h 48 min 20 s. Fără retry, fallback sau realocarea rezervelor după oprire.

```powershell
Set-Location -LiteralPath 'C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb' -ErrorAction Stop
$qaApproval = Read-Host 'Aprobi plafonul cumulat de 1,993821 USD pentru lotul de 72 de cereri? Scrie APROB'
if ($qaApproval -ceq 'APROB') {
    $qaManifest = 'output/private-evaluation/2026-11-10-postanalysis-expression-owner-candidate-1/manifest.json'
    $qaHash = '2aea9691fe815430592dc70ceda62fec72f1e43737925fdf4ca96fc1a7fb14d0'
    if ((Get-FileHash -LiteralPath $qaManifest -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant() -cne $qaHash) {
        throw 'Hashul manifestului nu corespunde. Niciun apel lansat.'
    }
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaSecret = Read-Host 'Introdu cheia DeepInfra' -AsSecureString
        $env:DEEPINFRA_QA_TOKEN = [System.Net.NetworkCredential]::new('', $qaSecret).Password
        Remove-Variable qaSecret
    }
    node tools/qa/deepinfra-postanalysis/probe-expression-owner-candidate.mjs --paid-qa "--manifest-sha256=$qaHash" --approved-cap-micro-usd=1993821
} else {
    Write-Host 'Oprit: plafonul nou nu a fost aprobat. Niciun apel lansat.'
}
```

31 teste offline au trecut, inclusiv simularea serială a lotului complet, păstrarea corpului de bază, compararea corpului fiecărei perechi, protecția împotriva retry și testele parserului. Nu relansa după pornire. Evaluarea ulterioară folosește numai răspunsurile salvate și păstrează separat cele două măsurători.
