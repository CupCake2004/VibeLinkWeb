# Candidat unic — verificarea criteriului propriu, 8 noiembrie 2026

## Stare finală — lot încheiat, candidat neavansat, nu relansa

Proprietarul a lansat o singură rulare: 24/24 răspunsuri complete și conforme JSON. Toate cele 96 de celule candidate au fost recitite offline și comparate cu cele 96 de celule înghețate ale bazei. Relectura este AI de același asistent, nu validare umană independentă. **Nu au existat apeluri noi în timpul finalizării.**

Rezultate bază→candidat, din 96: verdict 75→72; explicație susținută 73→69; integral cu citare/lipsă reală 65→66; observații nejustificate 19→21; abțineri justificate 21→18. Câștigul marginal la integral nu compensează regresiile semantice. Corectări/regresii de verdict: 2/5.

Inventarul de protecție păstrat: 53/54 comportamente cu verdict corect, 50/52 comportamente cu explicație susținută și 17/21 abțineri justificate ale bazei. Apelul audio RO este din nou tratat ca schimbare de subiect; notificarea EN devine Ascultare negativă; „Noted” EN devine dezvoltare; persoana neidentificabilă RO devine dovadă de Ascultare; incoerența RO este tratată ca deraiere.

**Decizie prin criteriul predeclarat: candidatul nu avansează. Baza confirmată rămâne integrală și neschimbată.** Registrul bazei are în continuare SHA-256 `de7bd5a3658c0405123c25a609ab478a3de85ea4f60be12a031a224fcfb639e3`. Candidatul, cererile, răspunsurile și referințele rămân intacte. Fără alt prompt/model/lot automat, integrare, deploy sau scoruri.

Raport final: `report.md` în directorul acestui lot; `semantic-judgments.json`: 96 de celule candidate; `comparison.json`: toate cele 96 de perechi; `summary.json`: RO/EN, clase, matrici, protecții, citate și costuri; `verification.json`: hashuri și probe de integritate. Cele cinci fișiere finale se reproduc identic offline. 44 teste relevante trec (18 de pregătire, 14 de finalizare, 12 de conservare a comparației anterioare).

Durată candidat: 232,011 s (~3 min 52 s), versus baza istorică, nu contemporană. Cost estimat raportat de furnizor: 0,0049834 USD; facturarea efectivă rămâne necunoscută. Plafonul înregistrat la lansare este 1,363994 USD, rezerva lotului 0,041232 USD; rezervările istorice sunt păstrate conservator. Trei citate au diferențe reale de punctuație/majusculă, păstrate fără reparare (47/50 potriviri literale).

## Istoric: pregătirea înaintea lansării

La pregătire nu fusese executată nicio cerere nouă. Secțiunile și comanda de mai jos sunt istorice, **nu instrucțiune de relansare**. Runnerul respinge un lot deja încercat. Baza confirmată din `baseline-reference.json` rămâne reperul integral.

## Constatare și diferență exactă

Nu este demonstrată o contradicție în instrucțiunile bazei. Limitele sunt deja explicite și apar repetat în rubricile englezești și în delimitările românești. Nu prezentăm această redundanță drept cauză demonstrată a erorilor modelului.

Candidatul înlocuiește numai cele patru linii românești ale delimitărilor cu întrebări de verificare a criteriului propriu. Nu adaugă încă un bloc peste cele existente, nu schimbă ordinea explicației și nu readuce candidatul evidence-first. Rubricile englezești și toate instrucțiunile comune rămân byte-identice. Blocul are 862 de caractere față de 740 înainte: diferența este restrânsă la patru linii, nu pretindem că întregul prompt este mai scurt.

Diferența completă este `prompt-diff.json`, iar constatarea și ambele blocuri exacte sunt în `prompt-audit.md` din directorul:

`output/private-evaluation/2026-11-08-postanalysis-criterion-check-1`

Ipoteză: întrebările despre inteligibilitate, contribuție la temă, informație concretă folosită și poziție proprie pot reduce transferul verdictului între centre și atribuirea negativelor din simpla absență a dovezii. Aceasta nu demonstrează cauza erorilor și nu garantează progresul.

## Comparație unică, de dezvoltare

- Aceleași 24 de ținte NEF RO/EN, 12 familii și 96 de celule de referință, deja inspectate.
- 24 de cereri noi numai pentru candidat. Cele 24 de răspunsuri ale bazei sunt reutilizate integral, fără rerulare sau amestec pe centre. Variația furnizorului/timpului rămâne o limită a comparației, nu este prezentată drept izolare cauzală perfectă.
- Prefixele sunt identice cu cele executate de bază, numai până la B, cu autorul explicit. Fără alte rezultate în input sau exemple cu răspunsuri așteptate.
- Referințele și rubricile sunt copiate byte-identic. Cazurile contestabile rămân vizibile; proveniența AI nu devine validare umană independentă.
- Textul procedurii de review, al metricilor și al selecției este păstrat literal din protocolul anterior. Raportarea separă etichetele interpretate din proză, explicațiile, relevanța/suficiența dovezilor, citatele, omisiunile, observațiile nejustificate, abținerile și eșecurile tehnice, pe centru/limbă.
- Inventarele păstrate: 54 de comportamente support/counter cu verdict corect, 52 cu explicație susținută și 21 de abțineri justificate. Se arată explicit pierderile, fără a inventa alt prag de acceptare după rezultat.
- 90–92/96 rămâne o aspirație de dezvoltare, nu criteriu nou, cotă sau instrucțiune a modelului.
- Avansarea cere în continuare progres în ambele limbi fără scăderea recuperării cu explicație susținută sau creșterea observațiilor nejustificate pe centru/limbă. Un total mai bun nu compensează regresiile din centrele importante.

Nu se declară test nou de generalizare. Verificarea pe conversații noi, analiza comună a celor șase centre și analiza conversației complete rămân necesare. Reciprocitatea și Ritmul rămân locale. Nu sunt autorizate alte modele, antrenări, conversații reale, integrare, deploy sau scoruri.

## Verificare și manifest

18 teste offline trec. Scriptul verifică sursele și registrul bazei, toate corpurile/receiptele istorice, diferența unică, schema minimală, prefixele, criteriul literal și bugetul. Statusul simplu nu face inferență.

Manifest SHA-256: `780d8bbb24a164461dd3ca2779fa9549a4422ccef7a1952ff49151a21179176d`.

Limite păstrate: 240 s antete, 30 s corp, 290 s maximum per cerere; plafonul de siguranță al lotului este 6.980 s, nu estimarea duratei. O singură rulare serială, fără retry/fallback/reparare automată. Răspunsurile complete dar invalide sunt păstrate, fără a deveni abțineri corecte; erorile tehnice/bugetare/de integritate opresc lotul.

## Buget și comandă

Plafon actual și rezervări conservatoare păstrate: **1,322762 USD**. Disponibil conservator: zero. Rezervă suplimentară propusă: **0,041232 USD**. Plafon cumulat necesar: **1,363994 USD**. Nu este aprobat de pregătire; comanda cere aprobarea explicită.

Rezerva folosește baza QA de preț fixată anterior și guardul exact bytes+4096, nu o factură sau o tokenizare reală. Nu eliberăm rezervările vechi pe baza costurilor estimate.

```powershell
Set-Location -LiteralPath 'C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb'
$qaApproval = Read-Host 'Aprobi plafonul cumulat 1,363994 USD pentru acest singur lot de 24 cereri? Scrie APROB'
if ($qaApproval -ceq 'APROB') {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaSecret = Read-Host 'Introdu cheia DeepInfra' -AsSecureString
        $env:DEEPINFRA_QA_TOKEN = [System.Net.NetworkCredential]::new('', $qaSecret).Password
        Remove-Variable qaSecret
    }
    node tools/qa/deepinfra-postanalysis/probe-criterion-check.mjs --paid-qa --manifest-sha256=780d8bbb24a164461dd3ca2779fa9549a4422ccef7a1952ff49151a21179176d --approved-cap-micro-usd=1363994
} else {
    Write-Host 'Oprit: bugetul nou nu a fost aprobat. Niciun apel lansat.'
}
```

La „gata”, citește numai completion, receiptele și analizele salvate. Nu relansa. Relectura candidatului nu este precompletată. După comparație: o decizie keep/revert/not-solved, fără altă optimizare automată.
