# Conversații v2: revizii și ștergere de mesaje — 6 octombrie 2026

**Stare: implementare locală, gate-ul v2 rămâne oprit. Nu este verificare de producție și nu s-a făcut deploy.** Continuă [contractul Home → Analytics](./home-conversation-analysis-final-contract.md) și [indexul factual](./home-analysis-implementation-status-2026-10-05.md).

## Implementat

- Două comenzi autentificate, `editConversationMessageV2` și `deleteConversationMessageV2`, moștenesc App Check și `CONVERSATION_V2_ENABLED=false`. Doar expeditorul poate modifica mesajul său text într-o sesiune încă activă; orice mutație cere `clientMessageId` (nu ID-ul documentului Firestore), `expectedRevision` și un `operationId` stabil. O revizie depășită este respinsă. Retrimiterea aceleiași operații nu dublează evenimentul sau contoarele; reutilizarea ID-ului cu alt conținut este respinsă.
- Editarea înlocuiește textul și crește revizia. Ștergerea înlocuiește textul cu un tombstone (`text: ''`, `deletedAtMs`) și scade numărul mesajelor text vizibile. Camera crește `contentRevision` la trimitere, editare și ștergere; recipisa privată a sesiunii încheiate păstrează revizia finală. După încheiere nu se acceptă mutații noi.
- Un eveniment tipizat `message_edited`/`message_deleted` consemnează ID-ul, autorul și revizia, fără textul vechi sau nou. Recipisele de retry, inclusiv amprenta trimiterii originale, sunt în `message_operations` și sunt inaccesibile direct clientului. Exportul contului include numai propriile recipise în `conversations/my-message-operations-v2.json`; ștergerea recursivă a sesiunii le elimină. Regulile le refuză explicit citirea/scrierea clientului.
- Analizorul local și indicele exploratoriu al cardului de chat aleg mai întâi revizia cea mai nouă. Un tombstone invalidează copia mai veche indiferent de ordinea intrării; mesajele șterse nu contribuie la observații. UI-ul v2, când va fi activat, afișează un marcaj localizat „Mesaj șters”, nu textul anterior.
- Mutațiile au o fereastră separată de rate limit, maximum 120/minut per autor. Aceasta limitează creșterea documentelor de eveniment/recipisă; valoarea este o limită operațională, nu un parametru al analizei.

## Verificări și limite

- Teste țintite: proprietate, validare, revizie depășită, concurență, retry, redactare, export/reguli și invalidarea observațiilor trec. Verificările de sintaxă și `git diff --check` trec.
- Suita completă: **458/459 trecute**. Singurul eșec este testul Search preexistent pentru `--search-drawer-width: 100vw`, într-un CSS Search nemodificat de acest lot.
- Nu am pornit emulatorul și nu am făcut acceptanță cu două conturi ori App Check local. Nu există încă butoane de editare/ștergere în interfața activă; fluxul v2 și Analytics rămân dezactivate. Nu pretindem scoruri validate sau criptare cap-la-cap.
- Trimiterile v2 vechi, create înainte de recipisa privată, nu pot valida perfect retry-ul original după o editare; nu există migrare automată. V2 nu a fost activat pentru utilizatori, dar un eventual backfill trebuie verificat înainte de cutover dacă apar date de test păstrate.

## În continuare

Trebuie definite oportunitățile și observațiile versionate peste aceste revizii, inclusiv invalidarea cache-ului personal pe cameră. Evaluatorul contextual RO/EN rămâne neales/nevalidat; cele opt centre nu primesc valori artificiale. Înainte de activare: teste de reguli în emulator, două conturi reale, App Check, export/ștergere, Time Bank, mobil/desktop și cutover controlat al UI-ului.
