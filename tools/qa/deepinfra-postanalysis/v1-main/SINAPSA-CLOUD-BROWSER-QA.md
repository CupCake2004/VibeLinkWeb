# Sinapsa — verificare autentificată din browser

19 noiembrie 2026 · pagina locală Analytics QA de pe portul 5501, cu
`getConversationAnalysisPageV2` din cloud. Aceasta nu este ruta Analytics
activă în producție.

În operația aprobată pentru conturile QA, s-a schimbat atomic doar
`expiresAtMs` în cele două granturi V2. Expirarea comună este **3 decembrie
2026, 20:17:54, ora București**. Recitirea ambelor documente a confirmat data
și că restul câmpurilor au rămas neschimbate. Nu s-au schimbat granturi E2EE,
reguli, configurații de inferență sau accesul global.

| Verificare | P1 · browser Codex | P2 · Chrome |
| --- | --- | --- |
| Recepții proprii confirmate; eligibile cu `messageCount > 0` | 16; 14 | 16; 14 |
| Progres înainte și după reîncărcarea paginii | `3/3 → 3/3` | `3/3 → 3/3` |
| Primele trei camere coincid cu selecția din recepțiile contului; ordinea rămâne identică după reload | Da | Da |
| Rezumate locale disponibile din selecție | `0/3` | `0/3` |
| Rezultat afișat | Opt carduri; Reciprocitatea și Ritmul indisponibile, nu zero | Opt carduri; Reciprocitatea și Ritmul indisponibile, nu zero |

Cele trei camere selectate sunt comune celor două conturi QA. Ordinea a fost
verificată față de recepțiile fiecărui cont: `endedAtMs` crescător, apoi ID-ul
camerei la egalitate. Sufixurile în ordine: `c50bcf85`, `e6ff5778`, `ef46cbba`.
Citirea online și starea fără rezumate sunt demonstrate pentru ambele conturi;
nu s-au măsurat valori structurale în aceste două profiluri.

Proba nu a pornit conversații sau inferențe și nu a deschis din nou pachetul
P1 expirat. Configurația live a aplicației nu a fost publicată sau schimbată.
Pentru continuare rămâne de legat această citire de ruta Analytics obișnuită,
cu activare controlată. Cele șase centre semantice nu primesc scoruri în probă.

## Continuare în ruta obișnuită Analytics · numai local

Deschide în fiecare profil QA existent, de pe același `127.0.0.1:5501`:

`http://127.0.0.1:5501/frontend/app/app.html?conversationV2Pilot=1&onlineAnalysisQa=1`

Alege **Analiză** în meniul aplicației. Modul local folosește aceleași
componente de progres, Sinapsă și carduri; **Reîncarcă progresul** nu repornește
aplicația și nu cere vreun pachet sau inferență. URL-ul obișnuit, fără
`onlineAnalysisQa=1`, păstrează comportamentul anterior. Au acces numai P1/P2
cu sesiune și grant valid. Opțiunile de replay și inferență nu se combină cu
modul nou.

Testul offline `synapse-route.test.mjs` execută inițializarea reală a rutei cu
Firebase și suprafața vizuală simulate. Verifică singurul callable folosit,
înlocuirea contului, `3/3` fără rezumate și curățarea la ieșirea din Analytics.
Verificarea cloud în browser consemnată mai sus privește pagina QA separată;
ea nu trebuie confundată cu o verificare live a noii legături din aplicație.
