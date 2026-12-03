# `reflection` — candidat `postanalysis-branched-2`, offline

În acest contract `reflection` este **explicația fiecărei celule, pentru toate șase centrele**. Reflecția rămâne separat unul dintre centre. Contractul v1, cererile înghețate, rezultatul de 1/72 și cele 71 de explicații goale nu sunt rescrise sau reevaluate. Niciun apel nou, deploy, scor activat sau schimbare în runtime.

## Contract și limitele verificării

- Promptul cere o explicație concretă, nevidă, de 1–160 puncte de cod Unicode după eliminarea spațiilor de la capete, în limba conversației. În conversațiile mixte, limba turei evaluate. Pentru `support/counter`, explică legătura cu fragmentele selectate; pentru `abstain`, explică de ce lipsește baza unui verdict. `missing` numește lipsa concretă. Nu sunt suficiente numele centrului, verdictul sau o reformulare a lor. Rubricile, rolurile și ambele ramuri `anyOf` rămân intacte, inclusiv ramura unică de abținere pentru Continuitate și Ascultare la deschidere.
- Schema candidată păstrează proprietatea obligatorie în fiecare ramură și adaugă numai `minLength: 1` pe `reflection`. Respinge șirul literal gol; nu exprimă `trim()`, limita după trim sau relevanța. `maxLength: 160` ar respinge și un text de 160 de caractere cu spații la capete, deci nu este folosit. **Compatibilitatea schemei cu noul keyword la DeepInfra nu este verificată.** Schema testată anterior nu conținea `minLength`.
- Validatorul face trim doar pe copia de lucru a explicației, nu inventează, nu trunchiază și nu completează text. Respinge lipsa câmpului, tipul incorect, șirurile goale/albe, substituenții evidenți și lungimea peste 160 după trim. Recunoaște inclusiv nume/etichete simple și coduri ale verdictelor folosite ca explicație întreagă. Limba, parafrazele fără motiv și relația explicație–dovezi sunt verificate la relectură, nu deduse dintr-o listă de cuvinte.

## Relectură, înaintea oricărei interpretări a scorului

`review-reflection-contract.mjs` produce o fișă per țintă/centru și totaluri separat pe centru. Acordul verdictului se calculează față de referința fixată; nu este validare independentă. Pentru celulele tehnic valide, relectorul consemnează cu o notă:

- `evidenceSufficient`: dovezile alese susțin suficient comportamentul observat, nu doar conțin ID-uri corecte; inaplicabil la abțineri.
- `explanationCorrect` și `explanationInLanguage`: justificarea este specifică, corectă și în limba cerută; se judecă separat.
- `abstainLackReal`: lipsa invocată este reală în contextul permis; inaplicabil la observații. Un verdict de abținere poate coincide cu referința și totuși să invoce o lipsă greșită.

Celulele respinse/indisponibile nu devin abțineri sau omisiuni semantice. O observație cu verdict greșit ori dovezi insuficiente este raportată ca nejustificată. Un comportament observat în referință, nerecunoscut de o celulă validă, este raportat ca omis. Aceste categorii pot coincide la un verdict opus. Corectitudinea integrală cere verdict corect, explicație corectă în limba cerută și dovezi suficiente sau, la abținere, o lipsă reală. Verdicturile corecte cu dovezi insuficiente nu primesc credit integral. Judecățile neefectuate sunt marcate separat; nu sunt false și nu sunt aprobări.

## Ce ar verifica o probă viitoare pe `NEW-RO-02`

Pe aceleași 12 ture/72 celule, proba ar separa: acceptarea schemei extinse de endpoint, finalizarea răspunsului, numărul explicațiilor utilizabile mecanic și calitatea verdictelor, dovezilor, explicațiilor și abținerilor. Dacă se îmbunătățește completarea câmpului, schimbarea comună a promptului și schemei nu identifică singură care a contribuit. Chiar și un rezultat complet ar rămâne o probă de dezvoltare, în română, pe un caz deja inspectat, fără referințe `counter`. Nu verifică negative naturale, engleza, generalizarea sau lansarea. Orice cerere ar avea corp și hash noi și ar necesita manifest și aprobare separate.
