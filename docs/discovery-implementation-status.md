# Descoperă-mă — implementare și reluare

Actualizat: 2026-09-28. Cerință clarificată de proprietar: după **Jurnal**, meniul principal deschide profilul privat **Descoperă-mă**. Biblioteca de întrebări rămâne în **Home**, nu ocupă această intrare.

Publicat cu succes la 07:20 UTC, versiunea Hosting `32a5ae01e8ee7276`: 16 fișiere verificate byte-cu-byte după release. Modulele `.mjs` au fost verificate suplimentar ca `text/javascript`. Nicio modificare a regulilor Firestore sau a funcțiilor cloud în acest release.

## Etapa locală din 28 septembrie — nepublicată

- Noul `discovery.session.mjs` leagă fiecare citire/salvare de cont și de montarea
  care le-a început. Un răspuns întârziat al contului vechi nu poate popula formularul
  contului nou sau debloca salvarea acestuia. Hook-ul de autentificare golește
  formularul înaintea schimbării contului; callback-urile se leagă de sesiunea montată.
- Citirea este `getDocFromServer`, nu un fallback la cache. După 15 secunde fără
  răspuns se afișează eroarea cu reîncercare, iar rezultatul citirii vechi se ignoră.
  La salvare lentă se așteaptă confirmarea fără a permite o a doua tranzacție.
- Tranzacția verifică contul înainte și după citire, inclusiv la retry. Reviziile
  corupte/nesigure sunt refuzate; conflictul cere reîncărcare înaintea salvării.
- Routerul distruge sesiunea la ieșire și o remontează la revenire în modulul cache-uit.
  Încărcarea Realizărilor păstrează reinițializarea existentă.
- 13 teste Discovery trec: șase existente plus șapte comportamentale noi.
- Browser cu adaptor în memorie: salvarea unui hobby/permisiuni și Home → Discovery
  păstrează alegerea la revenire, un singur ecran este vizibil, fără overflow orizontal
  la 1280 px. Captură: `artifacts/discovery-session-local-20260928.png`.
- Verificarea la 390 px a arătat că fixture-ul păstrează sidebarul desktop și
  lasă formularului prea puțin spațiu. Acest test nu certifică experiența mobilă
  autentificată; fixture-ul nu încarcă controlerele de layout ale aplicației reale.
- În aplicația reală locală, App Check produce `appCheck/recaptcha-error` și citirea
  Discovery nu este confirmată. Nu s-au salvat date de test în producție, nu s-au
  extras credențiale și nu s-a dezactivat App Check. Rămâne necesară configurarea
  autorizată a mediului de dezvoltare și testul cu două conturi.
  Starea de eroare, formularul dezactivat și butonul de reîncercare au fost confirmate
  în browserul real: `artifacts/discovery-appcheck-local-20260928.png`.
- Fundația backend a conversației a început separat și este dezactivată implicit.
  Detalii, verificări, fișiere și continuare: `conversation-server-foundation-status.md`.

## Implementat

- Modul `frontend/discovery/`: șase informații opționale, permisiune individuală pentru ghicire, previzualizare a câmpurilor permise, salvare reală Firestore, stări de încărcare/eroare/autentificare și protecție împotriva suprascrierii din două ferestre prin tranzacție și revision.
- Calea `users/{uid}/private/discovery` folosește regula existentă owner-only. Conține exclusiv date declarate/editabile de proprietar; nu constituie identitate verificată sau stare de joc validată. Nu se scrie în `users_profile` și nu se memorează răspunsurile în localStorage.
- Exportul existent al subcolecțiilor users și ștergerea recursivă existentă includ această cale, fără noi funcții cloud.
- App și Settings determină rădăcina asseturilor din URL-ul modulului, nu din hostname. Sunt suportate atât `/app/app.html`, cât și `/frontend/app/app.html` local.
- CSS Home/chat este limitat prin `@scope (#home-view)`, inclusiv selectorii generali de carduri/butoane. Regula globală body din chat a fost eliminată. Biblioteca are clase proprii, iar selectorul de buton dezactivat este limitat la Home.
- Bibliotecă: 64 întrebări în opt colecții RO/EN, previzualizare, amestecare Fisher–Yates, preferință pentru întrebări nevăzute recent pe același dispozitiv. Invitațiile trimise au ID determinist per cameră; o tranzacție comună previne repetarea de către clienții aplicației și la trimiteri simultane. După epuizare nu se reciclează automat întrebările trimise în aceeași cameră.
- Invitațiile au `kind: conversation_prompt` și `isSystem: true`, astfel încât analiza existentă să nu trateze textul predefinit ca limbaj spontan al utilizatorului. Nu se acordă XP pentru invitații.
- Mesajul rămâne în editor dacă trimiterea eșuează; emoji se numără după confirmarea trimiterii, pe grafeme. Indicatorii ficși de compatibilitate/calitate și premiul acordat prin potrivire de cuvinte pozitive au fost retrase din Home. Nu se mai afirmă E2EE fără implementare.

## Verificări și limite

- 51 teste relevante: catalog, concurență/retry simulat, erori de trimitere, calendar, permisiuni, conflicte, trasee și regresiile Analytics/Realizări/Profil.
- Browser: structură reală a meniului și fragmente/CSS reale, cu adaptor Firestore în memorie exclusiv pentru formularul Discovery. Schimbare Home → Analytics → Realizări → Profil → Jurnal → Descoperă-mă; un singur ecran vizibil, lățime sidebar constantă, formular păstrat. Acest mediu nu verifică integrările backend ale celorlalte ecrane.
- Catalogul a fost verificat vizual pe desktop și la lățime de telefon în etapa anterioară.
- Regulile Firebase publicate au fost citite, fără modificare. Ruleset `c988504d-2984-4534-aa6f-1917def3d584`: calea users este owner-only, inclusiv subcolecții. Diferențele față de fișierul local țin numai de validarea Jurnalului; nu se publică/regresează reguli din această etapă. Raport: `artifacts/discovery-privacy-check.json`.
- Nu s-a testat încă salvarea cu un cont real în interfața autentificată sau conversația între două conturi reale. Nu au fost create identități ori date personale fictive în producție.
- Publicarea folosește manifestul explicit din `tools/qa/deploy-home-catalog.mjs`: clonă a versiunii live, fișierele fără legătură și configurația păstrate, control de deploy concurent, verificare byte-cu-byte după release. Rezultatul efectiv este în `artifacts/home-catalog-deploy-report.json` numai după reușită.

## Continuarea dezvoltării totale

1. Corectarea autorizării și a lifecycle-ului conversației: matchmaking server atomic, reguli doar pentru participanți, timer comun, reluare/anulare/expirare, blocări și raportări persistate. Aceste probleme din audit nu sunt rezolvate de biblioteca nouă.
2. Motor server pentru ghicire: citește și validează profilul privat, fixează răspunsul rundei, verifică încercări și limite, produce rezultate idempotente și o proiecție vizibilă numai când permisiunea permite. Nu trimite profilul privat partenerului. Butoanele Detective/Reveal rămân dezactivate până atunci.
3. Data nașterii veche din profilul public de înregistrare necesită migrare separată, cu actualizarea eligibilității Community. Noul formular nu importă și nu elimină automat acea valoare.
4. Analiză deterministă + evaluator contextual + agregator, cu dovezi atribuite corect și incertitudine; apoi opt centre automate. Nu prezenta fallback-ul demonstrativ al Analytics ca analiză validată.
5. Acordare de realizări pe server și proiecție unică în Profil. Totalurile client-side existente nu devin autoritative prin acest deploy.

Separarea este intenționată: datele declarate din Descoperă-mă pot pregăti jocurile, dar nu trebuie transformate în scoruri despre personalitate sau calitatea omului.
