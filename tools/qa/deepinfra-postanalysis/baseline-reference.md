# Reper de dezvoltare confirmat de proprietar — 8 noiembrie 2026

**Păstrăm integral brațul `base` din comparația încheiată.** Candidatul „detaliu și dovadă înaintea concluziei” nu avansează. Nu combinăm variante pe centre, nu ștergem rezultate și nu activăm această configurație în produs.

Registrul exact este [baseline-reference.json](baseline-reference.json). Este un document de proveniență/decizie QA, nu o configurație runtime nouă și nu autorizează apeluri.

## Identitatea configurației executate

- Model: `meta-llama/Llama-3.3-70B-Instruct-Turbo`.
- Endpoint: `POST https://api.deepinfra.com/v1/openai/chat/completions`.
- Parametri expliciți: `temperature: 0`, `top_p: 1`, `max_tokens: 1536`, `n: 1`, `stream: false`. Nu inventăm valori pentru parametrii omiși din cerere.
- `response_format.type`: `json_schema`; nume: `vibelink_analysis_string_1`; `strict: true`.
- Schema minimală, fără `minLength`, limită de caractere, coduri de verdict sau ramuri:

```json
{"type":"object","properties":{"analysis":{"type":"string"}},"required":["analysis"],"additionalProperties":false}
```

- Validatorul local cere text nevid după trim; nu repară JSON, explicații sau citate. Conformitatea JSON nu demonstrează corectitudinea semantică.
- Promptul de sistem exact este extras din `request-01.json`, `/messages/0/content`, și inclus integral în registru. Este configurația cu delimitările celor patru centre, nu promptul anterior fără delimitări și nu promptul candidatului.
- Sarcina terminală exactă (`TASK`) este inclusă integral în registru. Prefixul variabil păstrează autorul lui B, ID-urile A/B/istoric, fără replici ulterioare sau rezultate ale altor cereri. Nu există un singur hash pentru toate corpurile, deoarece conversațiile diferă.
- Rubricile și politica 2 a Exprimării sunt neschimbate. Limitele de transport rămân cele înregistrate; fără retry/fallback/redirecturi.

Directorul comparației: `output/private-evaluation/2026-11-08-postanalysis-evidence-first-comparison-1`.

Hashuri **existente**, verificate byte-for-byte:

| Fișier | SHA-256 |
|---|---|
| Manifestul comparației | `7f1e1edb06fa5378682ad8a1b7d3e052c72a9195bd0c0b549129ba60da7df230` |
| Prima cerere executată a bazei, `request-01.json` | `3ad585592e5b6b752ff3211efc5348b6dd791825a7594da4f232f3d9fb9f7b86` |
| `rubrics.json` | `d045969fbfedccff40edd2fae4c334bdf836310dfb0a28f695c59fc12ebd8017` |
| `summary.json` final | `8367d9bc16c79fb641d5488d4c39e30c91421d5452147f3e3a75d7a328fc2f2e` |

Registrul identifică toate cele **24 de corpuri executate ale bazei**, cu hashurile originale ale cererilor și ale receiptelor, plus sursele formatterului/promptului/validatorului. Originea configurației este manifestul delimited `b96dc7398886af2aacfcb0010b1b2fab2364c4c82122924173a6661a2e8756c2`, fără relansare.

Hashuri de componentă **derivate acum**, nu prezentate ca artefacte istorice preexistente:

| Componentă și serializare | SHA-256 |
|---|---|
| Prompt de sistem, UTF-8 exact | `9ece7b6b362ce7a74f8ce3904842d73b2dc9dfaefbb18fdb5c4177c1a236de3c` |
| Sarcină terminală, UTF-8 exact | `eacc9fe5b20f01b22d0a3ee4f600deaae82f423cb1b75aac35e766aa3b1aacfe` |
| Schema, JSON compact în ordinea originală | `67cea723d2acff0f0adab38000c8ba6370ebcca5bf83193a3824a70c76a1189a` |
| Toate setările wire, fără messages, JSON compact | `dc2dadcf314b06fe2f2dfe988735ff592c1a6c885cf6ef03b2d79f2dcadcbb55` |

Fixăm cererea clientului. ID-ul modelului nu expune o revizie imuabilă a ponderilor sau determinismul intern al furnizorului; nu pretindem reproductibilitate bit-cu-bit a răspunsului.

## Câștigurile candidatului, păstrate separat

- Acordul verdictelor: 75→77/96; explicații susținute: 73→74/96; integral cu citare/lipsă reală: 65→74/96.
- Observațiile nejustificate, pe referințele fixe: 19→16 în total.
- Din câștigul net de nouă celule integrale, opt provin din eliminarea deficitului de citare. Nu sunt nouă comportamente semantice noi.
- Suporturile recunoscute rămân 46/52, iar cele cu explicație corectă 44/52, în ambele brațe. Cele opt counter reprezentate sunt recunoscute în ambele, cu limitele negativelor construite.
- Un câștig concret: separarea continuității de încălcarea restricției la propunerea apelului audio EN. Citatele și unele referințe nerezolvate sunt tratate mai bine.

## Regresiile și decizia, fără compensare prin total

- Șase regresii și opt corectări de verdict sunt păstrate în `comparison.json`, nu ascunse de total.
- Recuperarea comportamentelor cu explicație susținută la Claritate RO scade de la 9 la 7; aceasta este recuperare pe support/counter, nu totalul care include abțineri.
- La Ascultare, observațiile nejustificate din afara cazurilor de graniță cresc 2→3 în fiecare limbă.
- Exemple: notificarea RO este tratată drept neclaritate și Ascultare negativă; fraza RO incoerentă este tratată suplimentar ca deraiere. „Am notat”/„Noted” continuă să fie interpretate drept înțelegere în ambele brațe.

Prin criteriul predeclarat, candidatul **nu avansează**. Baza întreagă este reperul de continuare. Nu selectăm un braț pentru Claritate EN și altul pentru Ascultare. Toate cele 48 de cereri, răspunsuri și evaluări rămân păstrate.

## Punctul de plecare pentru continuare — nu o nouă intervenție

Registrul enumeră exact erorile **bazei**, nu doar pe cele ale candidatului:

- 21 de verdicte greșite/neconcludente pe referințele fixe; cazurile de graniță rămân marcate în sursa originală, nu sunt adjudicate.
- Două explicații suplimentare greșite deși verdictul este în acord: inteligibilitatea confirmării este corect identificată, dar modelul atribuie înțelegerea conținutului.
- Opt celule cu semantică potrivită, dar fără condiția de citare îndeplinită, separate de erorile de interpretare.
- Inventare de protecție: 54 de verdicturi corecte pe comportamente support/counter, dintre care 52 cu explicație susținută, plus cele 21 de abțineri justificate. Acestea sunt rezultate operaționale AI, nu gold independent; protecția nu aprobă fiecare propoziție emisă.

Priorități: notificare/confirmare versus preluare concretă; restricție încălcată versus deraiere; inteligibilitate versus adevăr/relevanță; referent indisponibil versus incoerență; poziție proprie versus fapt/relatare și alegere neidentificabilă.

Orice intervenție viitoare trebuie justificată prin aceste erori ale bazei și verificată fără pierderea comportamentelor deja recunoscute. Nu este autorizată aici o reformulare, un lot nou, alt model, o antrenare sau modificarea criteriilor.

## Cele opt centre și limitele rămase

Acest prompt exact privește Claritate, Continuitate, Ascultare și Exprimare. Reperul separat Clarificare/Reflecție rămâne neschimbat; nu îl combinăm tacit cu acest prompt. Analiza comună a celor șase centre și analiza completă pe participanți rămân nedemonstrate. Reciprocitatea și Ritmul păstrează calculatoarele locale existente.

Nu s-au făcut apeluri noi, modificări în aplicație, deploy, schimbări de buget sau activări de scoruri. Referințele, relectura AI și cazurile contestabile nu sunt transformate în validare umană independentă.
