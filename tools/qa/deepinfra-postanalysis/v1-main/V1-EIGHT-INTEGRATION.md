# Analiza V1 — integrarea celor opt centre

**Gata cap-coadă în emulator, nu activată pentru utilizatori.** Home încheie
camerele fictive; Analytics folosește recepțiile contului din
`getConversationAnalysisPageV2`. Primele trei sunt distincte, ordonate după
`endedAtMs` și ID, cu `messageCount > 0`. O cameră deschisă, goală, repetată
sau a altui cont nu înlocuiește una dintre cele trei. Sinapsa și cardurile
folosesc aceeași proiecție; progresul nu depinde de rezultatul unui centru.

## Ce intră în calculator

- **Reciprocitate:** ponderea turelor proprii din totalul adunat, din
  rezumatele criptate ale exact acelor camere și ale aceluiași cont.
- **Ritm:** mediana comună a intervalelor din interiorul camerelor, în
  secunde, nu în procente. Opțiunea QA scrie în rezumatul criptat doar
  lista sortată și versiunea ei, fără text, ore absolute sau sincronizare.
  Stocarea intervalelor pentru utilizatori rămâne oprită. Lipsa unei liste
  nu scade progresul și nu afectează Reciprocitatea.
- **Semantică:** contractul `analysis-v1-observations-1` are un lot legat de
  cameră, cont, revizie și digestul snapshotului. Fiecare observație are
  centrul, contul, contribuția, verdictul, sursele (`messageId`, `author`,
  `role: a|b|history`) și justificarea. Legătura se verifică pe planul
  imutabil, inclusiv autorii, ordinea, apartenența la A/B, prefixul fără
  viitor și duplicatele. Un vot cere B; la Continuitate și Ascultare cere
  și A. Clarificarea și Reflecția pot avea dovada în B însuși.
  Confirmarea sensului este un pas separat, injectat de sursa de evaluare;
  în lipsa ei, un verdict cu referințe valide rămâne `inconclusive`.
  `abstain`, `inconclusive`, rezultat lipsă și rezultat invalid sunt
  distincte. `A₀` cere declararea explicită, cu B și confirmarea sensului;
  o abținere generică nu intră în numitorul Exprimării. Nu există `counter`
  la Exprimare. Proza `analysis` și parserul v3 nu alimentează calculatorul.

Se reutilizează pragul de trei observații și regula de completitudine per
centru. Cele cinci bare folosesc Laplace; Exprimarea folosește `S/(S+A₀)`;
brutul, Bayes și Wilson rămân verificabile separat. Se adună numărătorile
înainte de calcul. UI nu primește proza, justificările sau citatele QA.
În emulator doar, feedul este limitat la camere încheiate pe fixture-urile
recunoscute și răspunde numai pentru contul autentificat. Folosește
referințele AI istorice fixate, nu predicțiile Llama. Cazurile disputate
sunt neconcludente în această proiecție; originalele rămân neschimbate.
Referințele istorice nu declară `A₀`, de aceea **100% la Exprimare în acest
fixture** se referă numai la contribuțiile din numitor, nu la toate turele.
Comportamentul cu `A₀` explicit este verificat separat offline.

## Reproducere

```powershell
node tools/qa/deepinfra-postanalysis/v1-main/start.mjs
```

În două profiluri de browser, deschide [aplicația în emulator](http://127.0.0.1:5520/frontend/app/app.html?directEmulator=1&conversationV2Pilot=1&analyticsV1=1&analyticsV1IntegratedQa=1).
Alege P1 și P2, apoi încheie pe rând `NEW-RO-02`, `FRESH-EN-02` și
`CA-NEW-RO-01` din Home. La `3/3` deschide Analytics și selectează nodurile.
Folosește un emulator curat pentru reproducerea acelorași valori:

```powershell
node tools/qa/deepinfra-postanalysis/v1-main/synapse-check.mjs 'C:/Users/MIHAI/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.js' --v1-integrated
```

Chrome a verificat progresul `0/3 → 3/3`, finalizarea duplicată, o cameră
goală, reîncărcarea, IndexedDB și ștergerea transcriptului în ambele
profiluri. Cele opt noduri și carduri au rămas prezente. P1/P2 au avut
**50% Reciprocitate (15/30 ture fiecare)**; Ritm **19,5 s / 12 intervale**
la P1, **18 s / 15 intervale** la P2, în acord cu calculul independent.
Ascultarea pe referințe QA a arătat **90,9%** la P1 și **76,9%** la P2;
Reflecția P2 a rămas vizibilă fără bară, din lipsa unui număr suficient
de observații. O citire semantică întreruptă a lăsat `3/3` și cele două
valori structurale vizibile; reîncărcarea după restabilire a redat valorile
semantice QA. Un profil nou vede `3/3` și referințele QA ale contului său,
dar nu vede valori structurale fără rezumatele locale. Nu s-au făcut cereri
externe din browser. 84 teste Node au trecut separat.

## Online: ce știm și ce nu

Proba structurală anterioară a confirmat ambele conturi la `3/3` și
`3/3` rezumate, Reciprocitatea și afișarea Ritmului; recalcularea independentă
online a acoperit doar camera C. În pilotul ulterior, P2 a păstrat afișarea
obișnuită. La P1, rămâne de observat **56,3% pe nod și card, după reload și
dispariția după revocare individuală**. Fereastra este închisă; orice nouă
fereastră QA se aprobă separat și folosește aceleași trei conversații dacă
rezumatele încă există în profil. Nu se regenerează pachetul expirat.
Acesta este un test structural, nu validarea celor șase centre.

## Fișa unică pentru aprobarea etapei următoare — nimic pornit

1. **Cazuri semantice noi.** [Lotul fixat](semantic-holdout.mjs) conține
   4 conversații fictive (2 RO, 2 EN), 16 contribuții și 96 celule, dintre
   care o dispută predeclarată, raportată separat. SHA‑256 al datelor și
   referințelor serializate: `92b200738d49b08765f83eda87620fa9efdac1dba2edd95111ccb54588e0a16e`.
   Referințele AI nu intră în cereri. Raport per centru și limbă: cont,
   autor, contribuție, cronologie, verdict, relevanța/suficiența dovezii,
   justificare, abținere, fals negativ atribuit fără dovadă și omisiune.
   Erorile tehnice nu sunt abțineri. Niciun vot acceptat cu autor/rol/moment
   greșit, sursă irelevantă sau `counter` fără comportament demonstrat.
   În cele două ferestre fixate, comparăm separat bara și textul fiecărui
   cont cu referința, inclusiv diferența în puncte procentuale și orice
   apariție/dispariție a barei. Un vot nedovedit sau o diferență de afișare
   provocată de interpretare blochează propunerea de activare. În testul
   offline al ferestrei fixate, o clasificare `counter → abstain` ridică
   Ascultarea P2 de la 50% la 60%; dacă aceeași celulă lipsește tehnic,
   bara dispare în loc să primească un procent calculat pe un subset.
   Rezultatul lotului nu validează singur lansarea. Pentru rulare se aprobă
   în prealabil adaptorul exact, manifestul și plafonul; fără relansarea
   bazei și fără schimbarea modelului.
2. **Procesare externă.** Separat de testul fictiv: trebuie aprobate
   destinația, datele și limitele exacte, acordul ambilor participanți pe
   același snapshot și digest, retenția, revocarea și comportamentul la
   indisponibilitate. Datele E2EE nu devin automat accesibile serverului.
   Activarea stocării locale a intervalelor de Ritm este și ea o decizie
   explicită, fără completarea retrospectivă din transcript.
3. **Livrare criptată în cloud pentru ambii participanți.** Emulatorul
   confirmă livrarea separată și reîncărcarea. În proba live istorică
   s-a observat afișarea doar la P2; P1 nu a fost verificat, iar pachetul
   său a expirat. Cu un rezultat autorizat și disponibil trebuie probată
   recuperarea, decriptarea, izolarea și redeschiderea pentru P1 și P2,
   inclusiv fără inițiator și fără a porni încă un job. Se aprobă durata și
   accesul la relay înainte de probă. Nu este aceeași verificare cu pilotul
   structural de Reciprocitate.

Nicio inferență, autorizare cloud, activare a utilizatorilor sau publicare
în producție în această livrare.
