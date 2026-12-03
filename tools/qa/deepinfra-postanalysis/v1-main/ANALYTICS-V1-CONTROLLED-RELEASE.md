# Analytics V1 — lansare controlată, pregătită și inactivă

Ruta reală Analytics refolosește Sinapsa, fereastra primelor trei
conversații eligibile și contractul de acces individual deja folosit
pentru Reciprocitate. Nu schimbăm formulele și nu afișăm scoruri semantice.

- Sub 3/3, rezultatele rămân ascunse. La 3/3, bara, nodul și detaliul de
  Reciprocitate exprimă ponderea turelor, de exemplu **60% · 6 din 10 ture**.
- Ritmul folosește mediana comună în secunde numai dacă toate cele trei
  rezumate au intervale locale valide și sunt suficiente intervale
  comparabile. Dacă lipsesc, Ritmul rămâne indisponibil, fără a suprima
  Reciprocitatea sau a schimba progresul. Ruta nu scrie intervale noi.
- Observațiile existente, confirmate și legate de titular și cameră,
  devin text din dicționar. Un rezumat de observații valid și gol
  afișează **Analizat, fără observații**. Un rezumat lipsă, nevalid
  sau al altui titular afișează **Date indisponibile pe acest dispozitiv**.
  Nu recitim transcriptul și nu completăm observațiile retrospectiv.
  Generarea codurilor în fluxul normal al utilizatorilor nu se activează
  prin acest pachet; pentru un cont fără coduri locale rămâne starea
  indisponibilă. La fel, fără intervale eligibile nu apare Ritmul.

## Verificarea finală

Un singur parcurs Chrome al rutei reale `initAnalytics`, cu HTML-ul,
codul de prezentare și Sinapsa reale. În acea pagină izolată au fost
simulate Auth, accesul serverului, recepțiile și citirea rezumatelor;
flagul de lansare a fost schimbat numai în memoria paginii de test.

Rezultat: în afara cohortei rămâne ecranul obișnuit; 2/3 rămâne blocat;
la 3/3 apar **60% · 6 din 10 ture**, **4 s din 3 intervale comparabile**
și cele trei stări de observații. Exemplul `offered-choice` reutilizează
codul verificat în proba E2EE v4, fără date de conversație și fără bară.
Lipsa unei liste de intervale nu schimbă 60%. Revocarea simulată
înlătură rezultatele și revine la ecranul obișnuit, fără citirea altui
cont. Au trecut și 44 de teste Node relevante.

[Testul de browser](analytics-v1-controlled-release-browser.mjs) ·
[Raportul E2EE v4](../../../../output/private-evaluation/2026-11-30-device-observations-live-qa-v4/run-1/result.json).
Sunt dovezi offline/componente deja verificate, nu o verificare în producție.
Zero cereri Firebase, zero apeluri la model, zero proiecte noi.

## Schimbarea exactă pentru activare — neaplicată

1. Din proiectul țintă aprobat, confirmă că
   `getConversationReciprocityPageV1` este disponibilă cu Auth și App
   Check. Funcția există în repo; disponibilitatea în producție nu a
   fost verificată aici. Dacă nu este publicată în țintă, publicarea ei
   țintită necesită aprobare. Nu este nevoie de IAM sau reguli noi.
2. În `frontend/analytics/analytics.v1.mjs`, aprobi schimbarea
   `export const ANALYTICS_V1_RELEASE_ENABLED = false;` →
   `export const ANALYTICS_V1_RELEASE_ENABLED = true;` și publicarea
   frontendului. Flagul doar permite solicitarea accesului de la
   server; un parametru din URL nu oferă acces.
3. Numai administrativ, în proiectul țintă, deschizi cohorta aprobată:

   | Document | Valori |
   |---|---|
   | `conversation_analytics_rollout/v1_reciprocity` | `schemaVersion: 1`, `enabled: true`, `rolloutId: <ID-ul ferestrei aprobate>` |
   | `conversation_reciprocity_pilots/{uid}` | `schemaVersion: 1`, `uid: <UID-ul aprobat>`, `enabled: true`, același `rolloutId`, `expiresAtMs: <expirare Unix în ms, număr>` |

   Sunt eligibile numai conturi autentificate, neanonime, cu e-mail
   verificat, cont activ și grant existent `conversation_v2_pilots/{uid}`
   valabil. Nu se extinde accesul V2 ca efect al acestei lansări.
   Titularii și data expirării trebuie furnizați la aprobare, nu sunt
   setați acum. Limita existentă a granturilor este de cel mult 30 zile.

**Oprire:** setezi `enabled: false` pe control pentru toată cohorta sau
pe grantul unui cont pentru revocare individuală. Ecranul deschis
revine la Analytics obișnuit la refuz/revalidare; permisiunea
locală este de cel mult 60 s. Nu se șterg rezumatele. Poți opri
și flagul de frontend la următoarea publicare.
