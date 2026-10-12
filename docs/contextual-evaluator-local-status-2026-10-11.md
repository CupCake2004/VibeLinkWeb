# App Check și evaluator contextual local — 11 octombrie 2026

## Ce rulează acum

- Toate cele 19 callables V2 au `enforceAppCheck: true`; pilotul rămâne pe grant UID cu expirare, iar `CONVERSATION_V2_ENABLED=false` pentru public.
- Testul local `tools/qa/app-check-smoke.html` a obținut un token în browserul conectat și a primit răspuns de la `getConversationOverviewV2`, o funcție protejată și read-only. Pagina nu arată tokenul. Aceasta confirmă traseul pozitiv pentru acel browser/cont, nu respingerea unui client fără App Check și nici toate mediile de producție.
- `frontend/analysis/local-semantic-evaluator.mjs` este o bază contextuală RO/EN conservatoare, pe dispozitiv. Analizează perechi de intervenții pentru indicii explicite de clarificare, răspuns motivat, continuitate, ascultare, expresie și reflecție. Pentru reciprocitate/ritm și cazuri ambigue se abține. Nu deduce personalitate, emoții ascunse sau compatibilitate.
- Chatul V2 îi livrează doar mesaje confirmate de server, după ce snapshot-ul camerei este confirmat și ambele granturi de analiză sunt active. Revocarea, schimbarea contului, editarea mesajelor și închiderea camerei invalidează observațiile candidate din memoria locală. Niciun text sau rezultat semantic nu este sincronizat în Firestore.
- Adapterul atribuie dovezile la ID-uri de mesaje din aceeași oportunitate și elimină textul, explicațiile libere și încrederea modelului din rezultat. Cele opt valori Analytics rămân `null`.

## Ce nu este încă validat

Acest evaluator pe reguli este un **baseline testabil**, nu un model semantic validat. Poate rata parafraze, ironie, negații complexe sau schimbări de limbă. Testele sintetice confirmă contractul, nu calitatea pe conversații reale. Pentru scoruri trebuie un set privat RO și EN adnotat independent, un evaluator/model contextual ales și verificat pentru limbile respective, raportul orb și pragurile din `docs/conversation-v2-acceptance-gates-2026-10-07.md`. Nu activăm scoruri dacă pragurile nu trec.

`tools/qa/run-local-contextual-eval.mjs` poate evalua un JSONL privat cu câmpurile `id`, `language`, `dimension`, `priorText`, `replyText`, `eligibleEvidenceIds` (două ID-uri), `gold` (`label` și `evidenceIds`). Comanda este `node tools/qa/run-local-contextual-eval.mjs C:\cale\privata\cazuri.jsonl`. Afișează doar metrici agregate și returnează cod 2 dacă poarta nu trece. Nu introduceți fragmentele private în repo.

## Verificări rămase înainte de final

1. Cazuri adnotate RO/EN și analiză de erori pe date independente; înlocuirea sau calibrarea baseline-ului dacă nu trece.
2. Test cu două conturi pentru consimțământ/ revocare, mesaje editate/șterse, offline, conversație închisă și aceeași versiune de rezultat în Home/Analytics.
3. Test negativ App Check (fără atestare validă) și verificare în browserele/mediile vizate.
4. Niciun deploy sau activare globală în acest pas. Batch-ul Discovery/Analytics marcat local-only și pilotul V2 rămân sub porțile existente.
