# Diagnostic Exprimare — aceeași replică, alt context

Stare: înghețat; zero apeluri de inferență. Configurația de bază cu șase centre rămâne neschimbată. Decizia „verificatorul nu avansează” și rezultatele istorice sunt intacte.

## Etapa 1: diagnostic

12 perechi fictive (6 RO, 6 EN), câte două perechi pe limbă pentru regulă, fapt și poziția altcuiva. Nu sunt traduceri. Fiecare pereche păstrează identice B, autorii, rolurile și numărul de ture, schimbând o singură intervenție. În 10 perechi se schimbă A; în două se schimbă numai prima intervenție, iar atât A cât și B rămân identice. Aceste două cazuri verifică dacă modelul folosește istoricul pentru a identifica titularul.

În fiecare cerere trimitem numai prefixul până la B. Corpurile reproduc exact sistemul, sarcina din mesajul utilizatorului, formatul, schema, modelul și parametrii corpului de bază executat; numai blocul conversației se înlocuiește. Identificatorul fictiv trimis este identic în toate cererile; nu intră în ele ID-ul perechii, rezultatul așteptat, cazul complementar ori un rezultat precedent. Cazurile sunt amestecate determinist și perechile nu sunt adiacente; trei contexte de fiecare parte și limbă în prima jumătate.

Referințele cu pasaje decisive sunt în `references.json`, în afara celor 24 de corpuri. Se punctează doar Exprimare din secțiunea v2 automată; celelalte cinci secțiuni ale răspunsului rămân în brut. O pereche reușește numai cu **ambele verdicte și ambele justificări corecte în context**. Se raportează alegerile proprii ratate, atribuirea greșită după tipul sursei, acordul de verdict cu explicație greșită, ambiguitățile și indisponibilitatea tehnică. Un răspuns tehnic lipsă nu devine abținere. Eșantion conceput pentru diagnostic, nu validare de produs sau etalon uman independent.

## Etapa 2: ce folosim după rezultate

| Lucrare | Aplicare concretă și limită |
| --- | --- |
| [DRInQ, ACL 2026](https://aclanthology.org/2026.acl-long.1597/) | Ține constantă forma unei întrebări și variază contextul pragmatic. Noi ținem constantă replica B pentru a izola atribuirea. Păstrăm perechile drept control de regresie și nu le folosim ca test nou după ce rezultatele au ghidat o modificare. |
| [MINDS / Norm-RAG](https://arxiv.org/html/2511.09918) | Metoda separă atributele enunțului, contextul dialogului și decizia de respectare/încălcare a normei. Adaptarea noastră, pentru un diagnostic separat de Ascultare, ar fi să cerem explicit „ce condiție a formulat A?” și „cum o tratează concret B?”. Nu importăm infrastructura RAG sau feedbackul între ture. Setul publicat nu este o evaluare în română. |
| [The Mask of Civility](https://arxiv.org/html/2602.03107) și [OnCoCo](https://arxiv.org/html/2512.09804) | Primul compară, în chineză, instrucțiuni cu definiții versus exemple; al doilea folosește categorii operaționalizate și exemple-ancoră în consiliere. Dacă baza confundă repetat titularul, un singur control ar testa o distincție explicită în Exprimare: întâi identifică a cui este poziția și ce cere contextul, apoi decide dacă B își exprimă poziția sau doar redă o regulă, un fapt ori poziția altuia. Nu importăm categoriile lor în produs. Protejăm alegerile personale eliptice, citatele proprii, limitele de intimitate și cazurile mixte cu o poziție proprie reală. |
| [MiniCheck](https://aclanthology.org/2024.emnlp-main.499/) și [RoNLI](https://aclanthology.org/2024.acl-long.15/) | MiniCheck este un reper pentru susținere textuală; RoNLI oferă un corpus de inferență textuală în română cu validare/test adnotate manual. Eventual le măsurăm separat, pe afirmații atomice cu titularul explicit, fără a folosi entailment drept decizie de Exprimare/Ascultare și fără a presupune transfer EN→RO. Nu se descarcă sau rulează nimic în această probă. |

Decizia vine din rezultat. Dacă toate perechile reușesc, nu propunem corecție: verificăm ce nu reproduce controlul, mai ales aplicarea spontană a unei reguli enunțate mai devreme printre alte intenții și întrebări. De exemplu, la FRESH-EN-01:t2, „No, nobody drinks from them” răspundea unei propuneri dintr-un schimb mai lung, nu unei întrebări care preciza dacă se cere opinia proprie sau regula. Dacă verdictul este corect dar justificarea este greșită, concluzia rămâne despre motivare, nu despre o eroare demonstrată de etichetă. Nicio intervenție de etapă 2 nu este implementată sau lansată automat.

## Manifest, buget și pornire

Folder: `output/private-evaluation/2026-11-10-postanalysis-expression-context-pairs-1`. SHA-256:

`319cc198324f0d5605c2cbafd4007a3e1902d60ffc036638df4f89eb5569945c`

24 de cereri seriale, maximum 2.304 tokenuri la ieșire, aceleași limite per cerere ca baza. Rezervă nouă **0,052674 USD**; plafon existent integral rezervat **1,778173 USD**; plafon cumulat necesar **1,830847 USD**. Calcul conservator din corpurile înghețate, nu tarif live sau sumă facturată. Fără retry, fallback, integrare sau apel pentru etapa 2.

```powershell
Set-Location -LiteralPath 'C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb' -ErrorAction Stop
$qaApproval = Read-Host 'Aprobi plafonul cumulat de 1,830847 USD pentru acest lot de 24 de cereri? Scrie APROB'
if ($qaApproval -ceq 'APROB') {
    $qaManifest = 'output/private-evaluation/2026-11-10-postanalysis-expression-context-pairs-1/manifest.json'
    $qaHash = '319cc198324f0d5605c2cbafd4007a3e1902d60ffc036638df4f89eb5569945c'
    if ((Get-FileHash -LiteralPath $qaManifest -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant() -cne $qaHash) {
        throw 'Hashul manifestului nu corespunde. Niciun apel lansat.'
    }
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaSecret = Read-Host 'Introdu cheia DeepInfra' -AsSecureString
        $env:DEEPINFRA_QA_TOKEN = [System.Net.NetworkCredential]::new('', $qaSecret).Password
        Remove-Variable qaSecret
    }
    node tools/qa/deepinfra-postanalysis/probe-expression-context-pairs.mjs --paid-qa "--manifest-sha256=$qaHash" --approved-cap-micro-usd=1830847
} else {
    Write-Host 'Oprit: plafonul nou nu a fost aprobat. Niciun apel lansat.'
}
```

24 teste offline trecute, inclusiv simularea tuturor cererilor și regresia parserului. După rulare, nu relansa; relectura și concluzia se fac din artefactele salvate, fără apeluri noi.
