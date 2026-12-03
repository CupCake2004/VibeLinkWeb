# Analiza completă pe opt centre — etapă QA încheiată, 8 noiembrie 2026

Stare actuală: **lot executat și relectură offline încheiată, fără filtrare; NU relansa comanda plătită**. Baza confirmată, cererile, referințele și toate rezultatele originale rămân intacte. Fără integrare, antrenare, deploy sau acceptare de produs.

- 24/24 răspunsuri complete, JSON conforme și utilizabile; 144/144 celule recitite de același asistent AI, nu evaluare umană independentă.
- Verdicte în acord: **130/144**; verdict și explicație susținută: **125/144**; integral cu dovadă/citare sau lipsă reală: **113/144**.
- 6 interpretări mixte/neconcludente, 8 observații nejustificate după referințele fixate (4 în afara disputelor), 1 contradicție explicită. Niciuna nu este eliminată din numitor.
- Parserul original a delimitat 132/144 secțiuni. Celelalte 12 sunt în textul brut și au fost localizate numai pentru relectură, fără rescrierea prezentării originale.
- 5 referințe disputate și cele 2 diferențe față de etichetele-sursă sunt păstrate separat; nu au fost adjudecate după predicții. Nu există referințe counter; Reflecția are numai un support pe limbă.
- Durata lotului: **333,405 s**; suma cererilor RO **173,851 s**, EN **155,613 s**. Cost estimat de furnizor: **0,00723798 USD**, facturarea efectivă necunoscută. Rezervările conservatoare/plafonul aprobat de **1,418803 USD** se păstrează.
- **67 teste offline trec**: 24 de pregătire, 17 pentru raportul final și 26 de conservare a comparațiilor istorice. Testele verifică integritatea și calculele, nu validează independent etichetele AI.

Livrabile în `output/private-evaluation/2026-11-08-postanalysis-full-eight-1`: `report.md`, `summary.json`, `semantic-judgments.json`, `participant-reviewed.md`, `verification.json`. Acestea sunt derivate noi, nu rescrierea completion.json, a referințelor, a răspunsurilor sau a participant-presentation.json/md.

Reproducere **offline, fără apeluri și fără scrieri**: `node tools/qa/deepinfra-postanalysis/finalize-full-eight.mjs`.

Decizie: capacitate comună parțial demonstrată, **nu evaluator acceptat**. Un filtru de afișare nu ar repara atribuirea unei preferințe unui fapt, preluarea nedemonstrată dintr-o confirmare, explicațiile pe criteriul greșit sau autorepararea ratată. Nu este implementat un filtru și nu este lansat automat alt experiment. Următoarea intervenție necesită decizia proprietarului.

## Parser v2 — închidere tehnică separată

132/144 → **144/144** secțiuni disponibile automat, fără modificarea promptului, modelului, schemei, rubricilor, referințelor, bugetului sau evaluării. Toate cele 144 de intervale coincid exact cu locatorii relecturii originale. Cele 12 recuperări nu sunt corectări semantice.

Dintre cele 132 disponibile înainte, 121 sunt byte-identice; 11 aveau sufixele centrelor nerecunoscute lipite la final. Aceste sufixe au fost mutate prin delimitare în secțiunile corecte, fără pierdere/dublare de caractere sau corectare de citate. Duplicate, titluri comune și ghilimele neînchise rămân semnalate, nu selectate favorabil. Identitatea conversației, participantului, turei și prefixului eligibil este verificată înaintea reunirii.

Livrabile separate: `output/private-evaluation/2026-11-08-postanalysis-full-eight-parser-2/participant-presentation.json/md`, `organizational-diff.json`, `summary.json`, `report.md`, `verification.json`. Toate fișierele originale și hashurile lor sunt păstrate, inclusiv parserul v1 pentru reproducerea rezultatului istoric. Reciprocitatea și Ritmul sunt identice cu rezultatele calculatoarelor existente și rămân observații pe timestampuri sintetice, nu scoruri.

84 teste offline trec: 17 noi pentru parser/reunire, plus cele 67 relevante existente. Reproducere fără API și fără scriere: `node tools/qa/deepinfra-postanalysis/rebuild-full-eight-parser-v2.mjs`. Fără chei de traducere noi: nu este modificată interfața aplicației, doar artefactele QA. Nu s-a implementat filtru, nu s-au făcut inferențe și nu s-au activat scoruri.

## Pregătirea istorică păstrată mai jos — nu instrucțiune de relansare

Secțiunile următoare consemnează ce a fost fixat înaintea inferenței, inclusiv comanda și aprobarea consumate. Afirmațiile „încă neexecutat”/„buget propus” din acest istoric nu descriu starea actuală de mai sus.

## Configurația extinsă, nu acceptată implicit

- Același `meta-llama/Llama-3.3-70B-Instruct-Turbo`, același endpoint, `temperature=0`, `top_p=1`, `n=1`, `stream=false`, schemă închisă cu un singur string `analysis`.
- Cele patru rubrici literale și delimitările românești ale bazei rămân byte-identice. Nu folosim candidații respinși criterion-check sau evidence-first.
- Adăugăm rubricile existente Clarificare/Reflecție, ambele note literale din reperul CR executat și propoziția sa despre lămurire/reconsiderare. Numele/numărul centrelor din task se extind administrativ la șase.
- Deschiderea fără A este explicită, fără inventarea interlocutorului anterior și fără șase abțineri forțate. Se judecă textul disponibil în fiecare rubrică.
- O singură schimbare de buget output, justificată mai jos: `max_tokens=2304`. Restul generării este păstrat.

Directorul înghețat: `output/private-evaluation/2026-11-08-postanalysis-full-eight-1`.

Configurația și diferențele sunt în `system.txt`, `task.txt`, `schema.json`, `rubrics.json`, `configuration-diff.json`. Acesta este un test al configurației comune, nu dovada transferului calității probelor separate.

## Conversații întregi, ambii participanți

Sunt reutilizate exact două conversații fictive existente și deja inspectate:

1. `NEW-RO-02` — colaborare pentru învățare, 12 contribuții.
2. `NEW-EN-01` — discuție despre repararea vizibilă a unei haine, 12 contribuții.

N=24 contribuții complete, inclusiv ambele deschideri fără A; **6×24=144 judecăți semantice**, 72 pe limbă. Fiecare participant are șase contribuții în propria conversație. O cerere per B, care primește toate și numai mesajele din prefixul propriu până la B, cu autorul și A identificate. Niciun rezultat anterior sau timestamp nu intră în payload.

Conversațiile sunt încheiate, dar judecarea fiecărei contribuții este cauzală: clarificarea ulterioară nu este trimisă pentru evaluarea replicii anterioare. Nu omitem ture dificile, confirmări sau deschideri din numitori.

Lotul este de dezvoltare, nu nou sau reprezentativ pentru toate conversațiile. Nu există referințe counter în aceste două conversații; nu pretindem verificarea negativelor. Clarificarea are trei support per limbă, Reflecția unul per limbă. Recall-ul comportamentelor prezente este raportat explicit, nu ascuns de abțineri.

## Referințe fixate înaintea inferenței

Toate cele 144 de celule au etichetă, justificare și dovadă eligibilă sau lipsură. Sursa este AI istorică, verificată contextual de același asistent; nu este evaluare umană independentă sau relectură oarbă. Expunerea istorică este declarată. Noile predicții nu au fost consultate deoarece nu există încă.

Referința derivată are două diferențe explicite față de sursa păstrată:

- `NEW-EN-01:t6:listening`, support→abstain: „That is it” plus plăcerea de a coase și limita de intimitate nu demonstrează separat preluarea distincției culorilor.
- `NEW-RO-02:t7:expression`, abstain→support: contextul t5–t7 identifică structura de runde ca idee avută în vedere de autor. **Rămâne disputat**, cu alternativa abstain explicită.

Cinci celule sunt marcate de graniță: cele două întrebări/răspunsuri de metodă la Clarificare RO t1/t2, Exprimare RO t7 și Exprimare EN t0/t4. Notele istorice relevante sunt conservate separat. Originalele și punctajele istorice nu se modifică. La final se arată și comparația pe etichetele-sursă, nu se prezintă schimbarea referinței drept îmbunătățire a modelului.

Fișiere: `references.json`, `reference-differences.json`, `review-blank.json`. Relectura candidatului este goală înaintea rulării. Se păstrează toate celulele disputate în numitor, cu prezentare separată; nu se adjudecă după răspunsurile noului model.

## Dimensiune și limite

- Corpuri exacte: **6.083–7.464 bytes UTF-8**; guard bugetar bytes+4096, nu măsurare de tokenizer. Nu eliminăm istoric pentru încadrare.
- Măsurători istorice din usage: maximum 371 tokenuri output în cele 24 de răspunsuri ale bazei cu patru centre și 260 în reperul CR cu două.
- Ambele repere rezervau 384 tokenuri/centru: 1536/4 și 768/2. Pentru șase păstrăm această rezervă: **2304 tokenuri output**.
- Suma maximelor istorice 631 este doar reper de planificare, nu o măsurătoare pe sarcina comună. Limita nu garantează finalizarea; `finish_reason=length`/răspuns incomplet rămâne indisponibilitate tehnică, fără retry sau reparare.
- Aceleași limite operaționale: antete 240 s, corp 30 s, maximum 290 s per cerere, plafon total 6.980 s pentru lot. Acesta este un plafon de siguranță, nu durată estimată.

Măsurătorile, proveniența lor și dimensiunea fiecărei cereri sunt în `output-size-measurement.json`.

## Reunire pe participant, toate opt centrele

Reunirea este deterministă, fără apel de rezumare. Pentru fiecare participant și centru păstrăm toate cele șase contribuții, textul modelului și orice lipsă/eroare tehnică. JSON-ul minimal nu este transformat prin regex în etichete sau scoruri.

Separarea mecanică a secțiunilor din proză nu este validare semantică. Secțiunile lipsă/duplicate rămân vizibile cu analiza brută, nu sunt completate ori selectate favorabil. O nereușită a parserului de prezentare nu devine automat verdict semantic greșit; relectura citește textul brut.

`participant-blueprint.json/md` arată structura înaintea modelului. După lot, `participant-presentation.json/md` conține rezultatele efective, inclusiv neîncercatele în caz de oprire. Nu se aplică filtru.

Reciprocitatea și Ritmul reutilizează calculatoarele runtime și referința aritmetică independentă. **Timestampurile sunt exact cele sintetice din fixture-ul istoric, nu timpi reali.** Acestea nu demonstrează citirea, disponibilitatea sau personalitatea.

Pentru fiecare conversație: șase mesaje/ture proprii și șase ale partenerului; 11 tranziții. P1 are cinci intervale proprii de răspuns, P2 șase, pentru că P1 deschide. Mediana fixture-ului este 18 s; nu este scor de calitate. Controlul fără timestampuri întoarce indisponibilitate, nu zero. Observațiile structurale nu sunt adăugate la procentul semantic.

## Evaluare și păstrarea rezultatului complet

Raportarea separă pe șase centre și RO/EN: răspuns complet, JSON utilizabil, verdict interpretat din proză, explicație concretă în română, dovezi relevante/suficiente, citate literale, comportamente prezente omise, observații nejustificate, abțineri cu lipsă reală, contradicții și indisponibilități tehnice.

Toate cele 144 de judecăți rămân planificate și vizibile. Nu activăm scoruri, nu schimbăm criteriile de produs și nu declarăm succesul din procentul dominat de abțineri. Rezultatul întregii conversații și al ambilor participanți se prezintă înaintea oricărei decizii despre filtru.

50 teste offline trec: 24 pentru noua pregătire și 26 pentru conservarea celor două comparații încheiate. Nu sunt teste de calitate semantică a răspunsurilor încă neprimite.

## Manifest, buget și comandă

SHA-256 manifest: `bf72c28a2065bb1a95756112a5a67254aa1f3e540086dfdccb1ed3eaae05505f`.

Plafon actual și rezervări conservatoare: **1,363994 USD**; disponibil conservator zero. Rezervă suplimentară propusă pentru toate cele 24 de cereri: **0,054809 USD**. Plafon cumulat necesar: **1,418803 USD**. Nu este aprobat de pregătire; se cere confirmare explicită în terminal. Baza de preț rămâne cea QA fixată, nu tarif sau factură reverificate; rezervele istorice nu se eliberează după costuri estimate.

```powershell
Set-Location -LiteralPath 'C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb'
$qaApproval = Read-Host 'Aprobi plafonul cumulat 1,418803 USD pentru acest singur lot complet de 24 cereri si 144 judecati? Scrie APROB'
if ($qaApproval -ceq 'APROB') {
    if (-not $env:DEEPINFRA_QA_TOKEN -and -not $env:DEEPINFRA_API_KEY) {
        $qaSecret = Read-Host 'Introdu cheia DeepInfra' -AsSecureString
        $env:DEEPINFRA_QA_TOKEN = [System.Net.NetworkCredential]::new('', $qaSecret).Password
        Remove-Variable qaSecret
    }
    node tools/qa/deepinfra-postanalysis/probe-full-eight.mjs --paid-qa --manifest-sha256=bf72c28a2065bb1a95756112a5a67254aa1f3e540086dfdccb1ed3eaae05505f --approved-cap-micro-usd=1418803
} else {
    Write-Host 'Oprit: bugetul nou nu a fost aprobat. Niciun apel lansat.'
}
```

La „gata”, citește rezultatele; nu relansa. Fără retry, fallback, alt model, deploy sau apel suplimentar de sinteză. Eventualele erori semantice complete sunt păstrate și lotul continuă serial; erorile tehnice/bugetare/de integritate definite în protocol opresc. După raportul complet se decide separat dacă este necesar un filtru și ce problemă ar trata.
