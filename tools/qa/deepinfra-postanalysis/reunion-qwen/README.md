# Reunirea efectivă a analizelor — ultimul candidat QA din etapă

Izolat de aplicație. Numai fragmentele fictive existente. Nu este continuarea
Jarvis, un selector bazat pe referințe sau o integrare în produs.

## Fișiere

- `contract.mjs`: promptul nou de reunire, rubricile copiate literal din bază,
  formatul simplu P1/P2 × șase stringuri, intrări cu allowlist și criteriile fixate.
- `run.mjs`: proveniența tuturor celor 88 de analize reutilizate, manifest și
  corpuri înghețate; transportul existent DeepInfra; un singur lot de patru cereri,
  cu hash, buget comun, lock și marker durabil. Nu există retry sau resume.
- `review.mjs`: extragere mecanică și prezentare deterministă pe opt centre,
  fișă de relectură necompletată și evaluare offline separată. Nu judecă automat
  sensul prozei. Referințele și relectura nu intră în payload.
- `test.mjs`: verificări offline fără rețea de inferență; transport injectat cu
  răspunsuri fictive. Răspunsurile globale istorice sunt utilizate numai ca fixture
  pentru reproducerea metodei de inventariere, nu ca predicții ale reunirii.

## Moduri explicite

Din rădăcina proiectului:

```powershell
node --test tools/qa/deepinfra-postanalysis/reunion-qwen/test.mjs
node tools/qa/deepinfra-postanalysis/reunion-qwen/run.mjs --prepare
node tools/qa/deepinfra-postanalysis/reunion-qwen/run.mjs
```

Primele trei comenzi nu citesc cheia și nu trimit inferențe. `--prepare` scrie
numai într-un director nou, fără a suprascrie originalele. Statusul verifică
fișierele înghețate. Comanda plătită se oferă separat proprietarului, cu hashul
exact al manifestului și plafonul nou, după finalizarea testelor.

Singurul mod care poate trimite este `--paid-qa --manifest-sha256=...` împreună cu
`--approved-cap-micro-usd=...`. Cheia este citită numai din mediul procesului Node:
`DEEPINFRA_QA_TOKEN` sau `DEEPINFRA_API_KEY`; nu apare în corpuri, frontend sau
rapoarte. O eventuală reproducere a cheii în răspuns este reținută fără conținut,
dar metering-ul numeric cunoscut rămâne salvat.

La Ctrl+C se oprește expedierea de cereri noi, nu se retrimite cererea în curs și
nu se presupune că furnizorul a anulat factura. Rezerva întregului lot rămâne
consumată conservator chiar dacă procesul se oprește înainte de toate cererile.

După răspunsuri, se completează separat copia fișei de relectură. Cu relectură
completă, `--report <cale-absolută>` generează un raport nou offline. Afirmațiile
și citatele rămân nemodificate; fiecare clauză este inspectată, inclusiv absențe
false, calificări și generalități. Duplicate și predicate comune sunt tratate
conform metodei istorice, cu ancore și domenii semantice explicite.

## Limitări fixate

Patru conversații cunoscute, relectură AI cu referințe vizibile, fără validare
umană independentă. Schema simplă nu demonstrează adevărul observațiilor. Nu
echivalăm 48 de secțiuni cu 252 de celule sau 147 de comportamente. Trecerea celor
patru praguri aprobate înseamnă numai avansare QA. Nu autorizăm un alt model,
reformulare, lot, integrare, deploy, scor sau formulă Analytics.
