# Checkpoint — 8 noiembrie 2026

## Stare finală — comparație încheiată, nu relansa

Proprietarul a confirmat ulterior păstrarea integrală a bazei. Registrul exact
este `baseline-reference.json`, iar decizia și punctul de plecare pentru
continuare sunt în `baseline-reference.md`, alături de acest checkpoint.
Nu combina variante pe centre; nu porni o nouă reformulare din această confirmare.

Proprietarul a lansat lotul. 48/48 răspunsuri complete, 48/48 JSON conforme, 192/192 celule recitite offline de același asistent AI, fără validare umană independentă.

Rezultate pe 96 de celule per braț: verdict 75→77; explicație susținută 73→74; integral 65→74. Support recunoscute 46/52 în ambele; cu explicație corectă 44/52 în ambele. Câștigul net integral provine predominant din citare. Candidatul pierde recuperarea a două comportamente la Claritate RO și crește observațiile nejustificate la Ascultare în ambele limbi, inclusiv în afara referințelor de graniță.

**Decizie conform protocolului: candidatul nu avansează; se păstrează baza întreagă ca reper de dezvoltare, nu motor acceptat pentru produs.** Nu se aleg retrospectiv brațe diferite pe centru. Fără alt experiment, integrare, deploy sau scoruri activate.

Raportul final este `report.md` din directorul acestui lot; `semantic-judgments.json` are toate cele 192 de judecăți, `comparison.json` toate cele 96 de perechi, `summary.json` tabelele RO/EN/clase/matrici, `verification.json` hashurile și probele de integritate. 12 teste offline de finalizare trec. Cererile, referințele, textele și receiptele originale sunt păstrate.

Durată: 930,857 s (~15 min 31 s). Cost estimat raportat de furnizor: 0,01008792 USD; facturarea efectivă rămâne necunoscută. Plafonul cumulat înregistrat la lansare este 1,322762 USD, rezerva acestui lot 0,082427 USD; nu eliberăm rezervările conservatoare folosind estimări.

La cererea 32 există o delimitare mecanică ambiguă a citatelor imbricate. Păstrăm rezultatul literal 46/47 pentru candidat și notăm separat că pasajele englezești intenționate se regăsesc în sursă; nu reparăm răspunsul și nu declarăm automat o fabricare semantică.

## Istoric: pregătirea înaintea lansării

La momentul pregătirii, **nicio cerere API nouă nu fusese executată**. Secțiunile și comanda de mai jos sunt istorice, nu instrucțiune de relansare. Runnerul respinge un lot deja încercat.

## Diagnosticul păstrat separat de noul test

Director: `output/private-evaluation/2026-11-08-postanalysis-evidence-first-comparison-1`.

- `diagnostic.json`: toate cele 128 de celule ale comparației FCD existente, cu afirmațiile și judecățile istorice nemodificate, A/B/autor/istoric, rubrica literală, regresii și tipul problemei.
- `diagnostic.md`: intrări individuale pentru cele 36 de celule cu regresii sau erori persistente, plus problemele CR existente. Nu reetichetează și nu recalculează punctajele istorice.
- `cr-diagnostic.json`: toate cele 48 de judecăți istorice de Clarificare/Reflecție. CRD-07-ro/Reflecție rămâne o reconsiderare ratată; CRD-08-ro/Clarificare rămâne contestat.

Verdicte FCD în acord: 99→105/128. Concluzii cu explicație susținută: 96→100. Inclusiv condiția istorică de citare/lipsă reală: 77→92. Recuperarea support cu explicație corectă rămâne 67/80: progresul agregat nu dovedește acceptarea motorului. Cele șase referințe FCD de graniță sunt păstrate.

## Unicul candidat și comparația nouă

Modelul, schema minimală, sistemul, rubricile, politica 2, generarea și prefixele rămân identice între brațe. Se înlocuiește o singură frază din instrucțiunea terminală: detaliu observabil/citat din B, relația cu A când contează, apoi concluzia centrului. Este o ipoteză despre ancorarea explicației, nu o remediere semantică demonstrată.

12 familii fictive AI noi, fiecare în RO și EN; 24 ținte, 96 celule de referință comune, 48 cereri și 192 judecăți planificate. Variantele/traducerile rămân grupate. Referințele au revizuire de consistență de același autor AI, nu verificare umană sau AI oarbă independentă. Verificările textuale de suprapunere sunt delimitate, nu dovada independenței exhaustive.

Acest control testează cele patru centre FCD. Nu repetă acum probele CR și nu echivalează rezultatul cu analiza comună a celor șase centre sau cu analiza unei conversații complete. Reciprocitatea și Ritmul rămân calculatoare locale; aplicația nu a fost modificată.

Protocolul, ordinea perechilor, referințele, cererile exacte și fișa goală de relectură sunt înghețate. Regula comparativă cere câștig susținut în ambele limbi fără pierderea recuperării comportamentelor reale pe centru/limbă sau creșterea observațiilor nejustificate. Un câștig doar din abțineri/citate sau cazuri contestabile nu este suficient. Criteriile de produs nu sunt schimbate.

## Buget și lansare exclusiv de către proprietar

Plafon actual aprobat și rezervări conservatoare reținute: **1,240335 USD**; disponibil conservator: zero.

Rezervă suplimentară propusă: **0,082427 USD**. Plafon cumulat propus: **1,322762 USD**. Nu este aprobat de pregătire. Baza de preț este cea QA fixată anterior, nu factură sau tarif actual reverificat; inputGuard este numărul exact de bytes +4096, nu măsurare de tokenizer.

SHA-256 al manifestului: `7f1e1edb06fa5378682ad8a1b7d3e052c72a9195bd0c0b549129ba60da7df230`.

39 teste offline au trecut (21 pentru noua pregătire și 18 pentru infrastructura/candidatul anterior). Verificarea frozen înainte de trimitere recalculează manifestul, corpurile, sursele și bugetul. Limite: 240 s până la antete, 30 s corp, cel mult 290 s per cerere, 13.940 s întregul lot — plafon de siguranță, nu estimare a duratei. Fără retry, fallback sau relansare după întrerupere.

Comanda de mai jos cere aprobarea explicită a noului plafon. Fără `APROB` nu lansează nimic. Cheia se introduce numai local dacă lipsește din proces. Nu se trimite în chat.

```powershell
Set-Location -LiteralPath 'C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb'
$qaApproval = Read-Host 'Aprobi plafonul cumulat 1,322762 USD pentru acest singur lot de 48 cereri? Scrie APROB'
if ($qaApproval -ceq 'APROB') {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaSecret = Read-Host 'Introdu cheia DeepInfra' -AsSecureString
        $env:DEEPINFRA_QA_TOKEN = [System.Net.NetworkCredential]::new('', $qaSecret).Password
        Remove-Variable qaSecret
    }
    node tools/qa/deepinfra-postanalysis/compare-evidence-first.mjs --paid-qa --manifest-sha256=7f1e1edb06fa5378682ad8a1b7d3e052c72a9195bd0c0b549129ba60da7df230 --approved-cap-micro-usd=1322762
} else {
    Write-Host 'Oprit: bugetul nou nu a fost aprobat. Niciun apel lansat.'
}
```

La reluare după „gata”, **citește numai** `completion.json`, chitanțele și textele salvate. Nu lansa din nou. Relectura semantică este încă neefectuată, fișa este goală. După rezultate: o singură decizie keep/revert/not-solved, fără continuare automată, integrare, deploy sau scoruri de produs.
