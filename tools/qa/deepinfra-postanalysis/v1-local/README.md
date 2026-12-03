# V1 — integrare locală a bazei directe

Doar fixture-uri fictive și răspunsuri istorice Llama. Niciun runner de inferență,
secret, apel plătit, deploy sau activare de scoruri în acest director.

```powershell
node --test tools/qa/deepinfra-postanalysis/v1-local/test.mjs
node tools/qa/deepinfra-postanalysis/v1-local/report.mjs
```

Prima comandă este repetabilă, fără scrieri de rezultat. A doua generează un
raport nou în `output/private-evaluation/2026-11-15-direct-v1-local-1/verified`
și refuză suprascrierea dacă există deja. Nu este o comandă de inferență.

Configurația publică, versionată, este în `functions/postanalysis-direct` și
`frontend/analysis/direct-base`. Cele două copii de profil sunt identice;
42/42 corpuri trebuie să reproducă exact cererile originale ale bazei. Parserul
v3 și auditul citatelor nu sunt rescrise; doar importul constantelor parserului
este localizat pentru a elimina dependența runtime de directorul QA.

Nu folosi `baseline-reference.json` din 8 noiembrie pentru această rută: acela
era reperul cu patru centre/1536 output. Alegerea actuală este baza comună cu
șase centre/2304 output din proveniența celor 42 contribuții, nu specialistul
8192 și nu variantele cu bloc terminal sau unelte.

Replay-ul probează stări, binding, criptare și organizare. IndexedDB, acordurile,
Auth/AppCheck și ștergerea transcriptului sunt simulate; WebCrypto este real.
Nu declară integrarea controllerului real ori compatibilitatea vechiului
backend `anyOf` cu proza aleasă. Aceste blocaje sunt documentate per cerință.

`preview.html` din raport poate fi deschis prin serverul local existent, cu
rădăcina proiectului. Încarcă LanguageProvider și panoul nou, fără Firebase,
chei ori inferențe. Datele sunt fictive și vizibile explicit ca QA; panoul nu
este montat automat în aplicație. Testul DOM este simulat, nu recepție vizuală.

Raportul păstrează separat cele26 afirmații nesusținute,10 comportamente
parțiale și5 omise. Proza nu este filtrată, reformulată sau transformată în vot.
Gruparea pe utilizator/versionare nu este o formulă Analytics și nu validează
semantica. V1 nu este declarat acceptat înaintea verificărilor rămase.
