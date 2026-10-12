# Home → Analytics: contract factual și indexul sesiunilor încheiate

Data: 5 octombrie 2026. **Local, inactiv în producție.** Această tranșă implementează contracte și observații factuale; nu livrează încă un evaluator semantic validat și nu modifică flagurile de activare.

## Ce este implementat

- `getConversationAnalysisPageV2`: callable autentificat, App Check obligatoriu și același gate `CONVERSATION_V2_ENABLED` ca restul v2. Citește câte 20 de înregistrări private, imuabile, din `conversation_memberships/{uid}/analysis_sources`, ordonate după ID-ul documentului. Astfel, chiar și o înregistrare fără `endedAtMs` este examinată, nu omisă de `orderBy`; dacă proiecția o respinge, clientul oprește raportarea totalului incomplet. Cursorul aparține contului autentificat; contractul de pagină v2 cere și generația indexului personal, pentru a detecta închideri noi între pagini. Pagina întoarce numai contoarele factuale permise. Nu returnează partenerul, mesaje ori răspunsuri ascunse. `getConversationOverviewV2` rămâne disponibil cu vechiul său contract, limitat la 25 de cereri recente.
- La închiderea unei sesiuni v2, serviciul scrie tranzacțional câte o înregistrare de sursă pentru fiecare participant, cu ID-ul camerei. Repetarea comenzii de închidere nu produce duplicate. O cameră fără activitate poate apărea ca sesiune încheiată cu zero mesaje; zero este acoperire factuală, nu evaluare a calității conversației.
- `buildConversationFactsPage`: proiecție factuală server-side din camerele confirmate; deduplicare pe pagină, contoare de mesaje și runde/dezvăluiri. Un mesaj nou v2 poartă `revision: 1` pentru invalidarea ulterioară a observațiilor; retry-ul idempotent nu schimbă revizia.
- `loadFactualOverview`: Analytics parcurge toate paginile până la sfârșit și deduplică camerele între pagini. Un cursor ciclic, un răspuns invalid, o sursă exclusă ori două recipise contradictorii pentru aceeași cameră sau limita de 100 de pagini produce eroare, **nu** un total parțial afișat ca complet. Acoperirea este etichetată „sesiuni v2 încheiate”. Sursa de analiză rămâne dezactivată, deci ecranul public nu cere încă aceste pagini.
- Exportul contului include `conversations/my-analysis-sources-v2.json`. Ștergerea recursivă existentă a `conversation_memberships/{uid}` acoperă și această subcolecție; regulile Firestore nu acordă clientului acces direct la ea.
- `dialogue-observations.mjs`: modul pur local pentru mesaje text v2 confirmate. Elimină duplicatele și mesajele șterse/de sistem, detectează euristic RO/EN/mixte/necunoscut, grupează turele, observă semnele de întrebare, cererile explicite de clarificare, recunoștința explicită și distribuția intervalelor active. Oferă Jaccard numai pentru mulțimi de alegeri **cunoscute**, o funcție de ponderare temporală și formula LSM numai pentru frecvențe de categorii deja calculate dintr-o resursă lingvistică licențiată/evaluată. LSM rămâne `research-only`, neconectat la UI. Fiecare observație păstrează referințe la mesaje, nu textul brut. Cele opt centre sunt `null`: aceste semnale de suprafață nu dovedesc claritate, ascultare sau compatibilitate.
- `analysis-session.runtime.mjs`: cache privat numai în memorie, legat de UID; îl golește la schimbarea contului și păstrează maximum 32 de camere. Controllerul Home v2 publică observațiile sale aici. Agregarea personală deduplică camerele și păstrează centrele necunoscute. Analytics poate citi numai numărul de ture locale din acest cache, etichetat explicit „în acest browser”, după activarea sursei; nu îl transformă într-un centru/scor. Chatul legacy continuă separat și nu este acceptat drept dovadă v2.

## Verificări

- Testele țintite pentru paginare, contractul callable, izolarea contului, RO/EN și algoritmii de bază trec.
- `node --check` pe modulele schimbate trece; `git diff --check` fără erori de whitespace.
- Suita completă: **451 trecute, 1 eșec** (452 teste). Eșecul este `people_search.test.js` pentru expresia CSS `--search-drawer-width: 100vw`, într-un fișier Search nemodificat de această tranșă. Nu am schimbat Search în cadrul acestei sarcini.
- Nu a fost pornit Firestore Emulator sau un alt emulator. Nu există acceptanță cu două conturi reale, App Check local ori verificare a unui rezultat publicat.

## De ce nu este activat sau publicat încă

`CONVERSATION_V2_ENABLED`, `CHAT_V2_UI_ENABLED` și `ANALYSIS_SOURCE_ENABLED` rămân false. Endpointul nou depinde de codul v2 local existent, care fusese lăsat explicit *local-only*; o publicare izolată ar include o parte din acea tranșă neverificată. Înainte de activare sunt necesare regulile testate în emulator, acceptanța cu două conturi, politica Time Bank și verificarea App Check. Nu au fost schimbate regulile Firestore sau configurația remote.

## Continuarea necesară

1. Comenzile server-side de editare/ștergere și tombstone-urile sunt implementate local în [tranșa de revizii din 6 octombrie](./conversation-message-revisions-status-2026-10-06.md). [Continuarea locală pentru rezultatele jocurilor dezvăluite](./conversation-revealed-events-status-2026-10-06.md) a adăugat un proiector versionat și invalidarea snapshotului; rămân contractul complet pentru jocuri și verificarea integrată. Sesiunile v2 deja încheiate înainte de introducerea indexului nu sunt migrate automat; înainte de activare trebuie decis un backfill server-side verificabil, dacă există astfel de date.
2. Alegerea, licențierea și evaluarea unui evaluator contextual care rulează local pe RO/EN/code-switching. Până la validare nu transformăm markerii de suprafață în scoruri ale celor opt centre sau într-o „compatibilitate”.
3. Verificarea în emulator și cu două conturi reale, inclusiv App Check, exportul/ștergerea datelor și paginarea în timp ce se închid conversații. Nu am pornit emulatorul în această tranșă.
4. Conectarea snapshotului personal complet la Home și Analytics după verificarea v2; Analytics primește deja numai totalurile factuale de la noua cale pregătită. Urmează agregarea per utilizator pe ferestre, incertitudine și explicații permise.

Contractul de ansamblu rămâne în [home-conversation-analysis-final-contract.md](./home-conversation-analysis-final-contract.md).
