# Următoarea intervenție: conectarea la aplicația principală

Stare la 16 noiembrie 2026. Acesta este un plan de integrare, nu activare de produs
și nu autorizare de inferență. Explorarea arhitecturilor este închisă.

## Reper păstrat

Llama direct `meta-llama/Llama-3.3-70B-Instruct-Turbo`, configurația cu șase centre,
schema minimală `analysis`, temperature 0, top_p 1, max_tokens 2304, parser v3,
Exprimare politica 2. Proveniența este în manifestul și runtime-selection din
`output/private-evaluation/2026-11-15-direct-v1-local-1/verified/`.
Cele 42 de corpuri istorice sunt reproduse exact de testele existente. Nu importăm
instrucțiuni din candidații respinși. Reciprocitatea/Ritmul păstrează calculatoarele.

Demonstrația pe 5519 a verificat în Chrome izolat stocarea IndexedDB reală, AES-GCM,
finalizarea locală, afișarea, izolarea P1/P2, recuperarea și ștergerea. Nu conectează
ChatV2Controller, autentificarea reală sau endpointul direct. Cele 17 verificări de
browser nu reprezintă validarea semantică ori cloud a funcției.

## Legături concrete de realizat

| Componentă | Cod actual | Modificarea de pregătit |
|---|---|---|
| Încheiere chat | `frontend/home/chat-v2.script.js`: endSession / closeView, drain și finishRoom existente | Adaptor de captură a mesajelor eligibile după drenarea operațiilor confirmate, înaintea ștergerii. Snapshot imutabil, legat de cameră, revizie, participanți și IDs originale. După finalizare, fără transcript local durabil suplimentar. |
| Intrare directă | `functions/postanalysis-direct/plan.mjs` | Separarea validării comune de garda exclusiv fictional-replay; noua intrare a aplicației cere context de autorizare verificat de server. Nu se elimină pur și simplu garda și nu se acceptă un `confirmed:true` trimis de client drept dovadă server-side. Prefix întreg până la B, fără viitor. |
| Backend | `functions/conversation.postanalysis.service.js` și transport-v2 folosesc încă branched/anyOf, 72 celule și deadline vechi | Adaptor direct versionat, cu profilul ales, câte o cerere per contribuție; reutilizarea Auth/AppCheck, consimțământului, secretului server-side, rezervării, meteringului și livrării criptate. Înregistrare numai pentru test/emulator la această etapă. Nu se conectează proza la vechiul decoder anyOf. |
| Client | `frontend/analysis/postanalysis-client.prepared.mjs` așteaptă încă cells branched | Adaptor direct pentru stări pending/processing/partial/complete/unavailable/cancelled și rezultat personal legat de snapshot. Recuperare a jobului existent; fără a doua plată la reload, schimbarea inițiatorului sau închiderea paginii. |
| Persistență | content store, cheie neexportabilă și direct vault existente | Integrarea vaultului direct în namespace-ul proprietarului autentificat, nu în UID-urile demonstrative. Tratarea independentă a revocării server și ștergerii locale. Livrare criptată pentru ambii participanți, cu versiune și audiență verificate. |
| Afișare | `frontend/analytics/analytics.script.js` citește faptele/estimatorul existent, nu directResult | Citirea rezultatelor proprii și montarea panoului celor șase centre în ruta reală, alături de R/R. Graficul rămâne neutru; fără inferență lexicală a verdictelor sau conversie a prozei în bare. Stări tehnice explicite, fără filtru sau rezumat semantic nou. |

## Ordinea de lucru

1. Implementarea adaptorului de evenimente și a modelului de stări în controllerul
   real, cu funcția dezactivată pentru utilizatori obișnuiți.
2. Adaptarea contractului/transportului backend și a livrării criptate la baza
   directă. Reutilizare a protecțiilor existente, nu bypass prin pagina demo.
3. Conectarea vaultului și Analytics reale la aceleași rezultate personale.
4. Verificare locală pe interfața principală, cu identități sintetice în emulator
   și răspunsuri istorice numai când snapshotul coincide exact cu fixture-ul.
   Un text nou nu primește pe ascuns analiza unei conversații istorice.
5. Pregătirea separată a unei probe end-to-end cu mesaje fictive noi și furnizorul
   real: manifest, corpuri/hashuri, număr de contribuții/apeluri, rezervă și aprobare
   explicită de buget înainte de pornire. Nu este un nou experiment de arhitectură.

Rezultatul urmărit este: conversație în Home → încheiere confirmată → procesare →
rezultatul propriu în Analytics, în aplicația principală. Nu încă o pagină demo.
Prima verificare poate fi fără bani, dar nu va fi numită analiză a unor mesaje noi.

## Verificări obligatorii ale legăturii

- Asociere cu participant/cameră/revizie/contribuție; IDs și autorii originali.
- Fără replici ulterioare sau răspunsuri anterioare ale modelului în input.
- O singură rezervare/job pentru aceeași versiune/snapshot; fără retry automat.
- Lipsurile și rezultatele invalide rămân tehnice, nu abțineri comportamentale.
- Cont schimbat, două file, refresh și inițiator închis: niciun rezultat străin și
  nicio plată nouă declanșată automat. O întrerupere nerecuperabilă este explicită.
- Text E2EE decriptat numai în client; serverul nu este presupus cititor al chatului.
  Transmiterea pentru analiza externă necesită acordul specific ambilor participanți.
- Transcriptul nu apare în loguri sau în stocare durabilă necriptată. Dacă serverul
  pierde inputul volatil, nu se inventează o reluare transparentă din text stocat.
- Rezultatul este criptat pentru livrare/persistență; revocare și ștergere locală
  încercate independent. Nu promitem retragerea textului deja trimis furnizorului.
- Toate opt centrele, dovezile disponibile și proveniența sunt vizibile; fără scor
  global, verdict dedus din proză, filtrare după referințe sau sinteză suplimentară.

## Decizii care trebuie fixate înaintea unei probe externe / activării

1. Limite operaționale: contribuții și volum maxim, cost și timp total per
   conversație, concurență și comportamentul la incomplet. Vechile 12 ture / 120 s
   furnizor / 150 s total nu se transferă automat la N cereri directe.
2. Informarea și acordul pentru transmiterea textului către backend + DeepInfra,
   distincte de E2EE și de vechile texte care descriau analiză exclusiv locală.
   Aprobările QA pe ficțiuni nu autorizează conversații private.
3. Retenția și accesul pentru joburi, rezultate relay criptate și amprentele
   snapshoturilor. Nu se inventează durate de retenție în implementare.
4. Validarea semantică pentru utilizatori și formula indicatorilor rămân separate.
   Pot fi pregătite observațiile text cu centre neutre fără inventarea formulei.

Aceste decizii nu blochează scrierea adaptoarelor și testele locale fără furnizor.
Nu se schimbă pragurile și nu se ascund cele 26 afirmații nesusținute, 10 comportamente
parțiale și 5 omise ale bazei istorice. Alegerea configurației QA nu este acceptare.

## Limita acestei pregătiri

Doar inspecție și plan. Zero apeluri plătite, conversații reale, schimbări de secrete,
granturi, activare de controller pentru utilizatori, deploy sau scoruri în această
etapă. Originalele și rapoartele istorice rămân intacte.
