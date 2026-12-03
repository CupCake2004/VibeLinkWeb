# Ultima comparație QA: șase specialiști independenți

Șase configurații de prompt pentru același Llama prin DeepInfra. **252 de cereri
noi**, nu șase. O contribuție B întreagă, cu prefixul eligibil, pentru fiecare
centru. Fără Jarvis, unelte, conversații între agenți sau apel de sinteză.

`contract.mjs` selectează literal rubrica și delimitările existente ale centrului
din baza executată. Numai direcționarea sarcinii este adaptată. Fișierele
`diff-*.json` prezintă toate liniile păstrate, eliminate sau specializate.
Parametrii și schema minimală a bazei sunt copiate, inclusiv output2304.

`run.mjs` verifică proveniența celor42 repere, generează și îngheață252 corpuri,
ține rezervarea comună și operează un pool fix de3 apeluri. Metadatele cererii
asociază fiecare răspuns cu participantul, contribuția și centrul. Niciun antet
din proză nu este folosit pentru asociere, niciun cuvânt-cheie pentru verdict.
Cheia există numai în mediul procesului Node; nu în frontend sau în artefacte.

`review.mjs` organizează determinist rezultatele și cele două calculatoare locale
pe participant, fără model suplimentar. Relectura atomică este AI, cu referințe
vizibile. Nu este clasificare semantică automată sau validare independentă.
Definiția creditului rămâne cea istorică. Referințele și calificativele sunt
excluse din cererile modelelor. Un răspuns despre alt centru nu este mutat.

Din rădăcina proiectului:

```powershell
node --test tools/qa/deepinfra-postanalysis/center-specialists/test.mjs
node tools/qa/deepinfra-postanalysis/center-specialists/run.mjs --prepare
node tools/qa/deepinfra-postanalysis/center-specialists/run.mjs
```

Aceste comenzi nu citesc cheia și nu pornesc inferențe. Execuția plătită cere
separat `--paid-qa`, hashul exact al manifestului și noul plafon aprobat de owner.
Nu reutilizăm aprobări sau rezerve consumate. `--prepare` nu suprascrie un lot.

Stop tehnic, bugetar sau Ctrl+C: nu se mai expediază cereri noi; cele deja în
curs sunt așteptate în limitele fixate și salvate. Oprirea clientului nu dovedește
anularea upstream sau facturare zero. Rezerva întregului lot rămâne reținută.
Nu există retry, resume, fallback, mărire adaptivă sau auto-reformulare.

După rezultate se completează o copie separată a fișei interne. Cu relectură
completă, `--report <cale-absolută-review>` scrie un raport nou offline. Nu sunt
modificate proza, citatele, referințele sau calificativele istorice ale bazei.

Avansare QA numai cu >132/147 integral,36/36 importante,≤26 afirmații
nesusținute și252/252 rezultate complete/atribuibile tehnic. Proporțiile și
regresiile rămân vizibile, fără praguri ajustate după rezultate. După raport
se închide explorarea arhitecturilor: specialiști dacă trec toate criteriile,
altfel baza directă. Fluxul V1 și acceptarea produsului sunt ulterioare.

Nicio integrare, schimbare Analytics, conversație reală, deploy sau activare de
scoruri. Toate cele patru conversații sunt material de dezvoltare deja inspectat.
