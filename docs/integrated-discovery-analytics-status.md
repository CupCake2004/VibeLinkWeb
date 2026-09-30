# Integrare Discovery / Analytics — checkpoint 28 septembrie 2026

Notă de structură (30 septembrie 2026): modulul neural complet a fost mutat
din `frontend/graphics/neural/` în `frontend/analytics/neural/`, fără schimbarea
fișierelor grafice. Căile din lista istorică de mai jos descriu locația de la
checkpoint-ul inițial. Analytics și instrumentele de ambalare folosesc acum noua cale.

## Stare și autorizație

**Numai local. Niciun deploy în această etapă.** Proprietarul a ales explicit
„Nu, păstrează doar local”, apoi a cerut oprire imediată la 2% utilizare.
Verificarea de siguranță oprise anterior încercarea read-only de pregătire Hosting;
scriptul nu a rulat. Nu s-au schimbat date/configurații remote prin deploy.
Preferințele locale de test au fost readuse la tema luminoasă / contrast standard.

## Implementat

- Realizări: exteriorul, filtrele, panoul de detalii și progresul folosesc paleta
  existentă `--card-bg`, `--text-main`, `--nav-icon-active`. Harta cosmică rămâne
  întunecată; dimensiunea CSS de bază 650px și ancorarea badge-urilor nu s-au schimbat.
- Discovery: un singur formular, șase informații, ajutor restrâns într-un disclosure,
  fără „Only for you”, „A few things about you” sau mesaj persistent de salvare.
  Confirmarea este temporară pe buton. Drepturile/private path nu sunt relaxate.
- Analytics: conținutul vechi al rutei reale a fost înlocuit cu modulul neural
  existent, opt centre stabile, click, pan, zoom, reset și pauză. Nu există un
  shell/router/ThemeProvider nou și nu se aplică filtre CSS peste scenă.
  Motorul vechi `analytics.engine.js` a rămas pe disc, dar nu mai este încărcat
  de aplicație sau de noul ecran; niciun fallback cu scoruri demonstrative.
- Home / Discovery / Analytics: legături prin routerul existent. Readiness-ul
  Discovery conține doar UID + număr de câmpuri permise confirmate, în memorie,
  nu răspunsuri. Home nu activează jocuri pe baza lui. Chatul vechi emite doar
  notificări de invalidare după confirmarea trimiterii/încheierii.
- Proiecția DOM și camera grafică folosesc aceleași coordonate. Testul mobil a
  descoperit offsetul de crop adăugat greșit la fiecare focalizare; a fost reparat.
  Toate cele opt centre sunt acum focalizate exact la 50% / 50% când sunt selectate.
- Backend local: `getConversationOverviewV2` citește numai metadata din cel mult
  25 cereri proprii și sesiuni v2 încheiate. Nu citește mesaje sau răspunsuri private,
  nu scrie și nu produce scoruri. Este coverage dintr-o fereastră recentă, nu
  statistică lifetime; mesajele includ ambii participanți.

## Ce NU este activat / verificat

`ANALYSIS_SOURCE_ENABLED = false` și `CONVERSATION_V2_ENABLED = false`.
Home folosește încă chatul legacy. Nu am activat noul backend, evaluatorul
contextual, jocurile, Time Bank v2 sau progresul autoritativ al realizărilor.
Harta poate fi explorată, dar rezultatele lipsă sunt afișate ca date insuficiente.

Discovery real este blocat local de `appCheck/recaptcha-error`. Salvarea cu un cont
real și testul complet între două conturi nu au fost confirmate. Nu am dezactivat
App Check, nu am înregistrat debug tokens și nu am introdus secrete. Formularul a
fost testat funcțional cu adaptorul în memorie, separat de aplicația reală.

## Verificări la oprire

- 101/101 teste relevante trec: integrare, session/account guards, catalog, v2,
  Discovery, Realizări, Profil, geometrie/cameră neurală.
- Suita functions completă: 405 teste, 404 trec. Eșecul rămas, preexistent, este
  `functions/test/people_search.test.js:55`: aserțiune CSS pentru lățimea căutării.
  Nu am schimbat CSS-ul căutării sau testul ca să ascund eșecul.
- Verificări de sintaxă pentru modulele modificate; scriptul de deploy a fost
  verificat sintactic, nu executat.
- Aplicația reală locală: Home → Discovery, Analytics, setări, Realizări, revenire
  între pagini; un singur view vizibil, fără overflow orizontal desktop.
- Dark/light și contrast maxim apoi restaurat: panoul Realizări citește exact
  `--card-bg`, nu alb fix. Analytics folosește tema pentru exterior și detalii.
- Pan/zoom/reset/pauză/selectarea centrelor: verificate în fixture; selecția mobilă
  și cleanup-ul canvasului la navigare verificate și în aplicația reală la 390px.
- La 390px, shell-ul existent păstrează sidebarul fix, deci coloana de conținut
  rămâne îngustă. Nu am schimbat global sidebarul în această etapă. Nu este o
  certificare a ergonomiei mobile a întregii aplicații.
- Ajustările minore de wrap pentru Discovery și hintul Analytics au fost
  reverificate la reluarea din 30 septembrie; rezultatul este descris mai jos.

## Capturi

Aplicația reală, nu fixture:

- `artifacts/analytics-integrated-dark-actual-local.png`
- `artifacts/analytics-integrated-light-actual-local.png`
- `artifacts/achievements-theme-dark-actual-local.png`
- `artifacts/discovery-integrated-actual-local.png` (formular în încărcare, nu salvare verificată)
- `artifacts/analytics-mobile-actual-local.png`
- `artifacts/analytics-final-checked-local-20260930.png`

Fixture cu date simulate: `artifacts/analytics-mobile-fixture.png` și
`artifacts/analytics-integrated-light-local.png`. Nu le interpreta ca verificare Firebase.

## Fișiere modificate în această continuare

Frontend:

- `frontend/app/app.html`
- `frontend/app/app.script.js`
- `frontend/achievements/achievements.style.css`
- `frontend/home/home.html`
- `frontend/home/home.css`
- `frontend/home/home.script.js`
- `frontend/home/chat.script.js`
- `frontend/conversation-flow.runtime.mjs` (nou)
- `frontend/discovery/discovery.html`
- `frontend/discovery/discovery.style.css`
- `frontend/discovery/discovery.script.js`
- `frontend/analytics/analytics.html`
- `frontend/analytics/analytics.style.css`
- `frontend/analytics/analytics.script.js`
- `frontend/analytics/analytics.model.mjs` (nou)
- `frontend/analytics/analytics.session.mjs` (nou)
- `frontend/analytics/analytics.source.mjs` (nou)
- `frontend/graphics/neural/config.js`
- `frontend/graphics/neural/generate.js`
- `frontend/graphics/neural/index.js`
- `frontend/graphics/neural/renderer.js`
- `frontend/graphics/neural/viewport.js` (nou)

Backend și teste:

- `functions/conversation.analysis.js` (nou)
- `functions/conversation.service.js`
- `functions/conversation.functions.js`
- `functions/test/analytics_integration.test.mjs` (nou)
- `functions/test/conversation_contract.test.js`
- `functions/test/conversation_catalog.test.mjs`
- `functions/test/fixtures/conversation-firestore.cjs`
- `frontend/graphics/neural/tests/viewport.test.mjs` (nou)

Instrumente, memorie și dovezi:

- `tools/qa/discovery-shell.server.mjs`
- `tools/qa/deploy-integrated-analysis.mjs` (nou, neexecutat; necesită autorizație nouă)
- `docs/conversation-server-foundation-status.md`
- `docs/integrated-discovery-analytics-status.md` (acest fișier)
- `AGENTS.md`
- Capturile enumerate mai sus.

Restul worktree-ului era deja modificat. Nu l-am resetat și nu am inclus lucrările
nelegate într-un deploy. Fișierele Discovery model/session adăugate în etapa
precedentă sunt dependențe, nu rescrieri noi în această continuare.

## Reluare

1. Re-verifică ultimele wrap/hint CSS, consola și capturile light/dark după reload.
2. Rezolvă configurația App Check pentru mediul aprobat și testează Discovery real
   cu conturi de test autorizate. Nu ocoli verificările sau extrage credențiale.
3. Emulator / reguli / tranzacții reale v2, politica Time Bank, adaptorul Home/chat
   și testul cu două conturi. Numai apoi activarea v2 și a sursei Analytics.
4. Jocuri și observații fiabile → evaluator contextual → agregare individuală cu
   dovezi/incertitudine → realizări/profil. Nu trata metadata sau alegerile private
   ca trăsături măsurate.
5. Publicare numai după o cerere nouă explicită a proprietarului. Scriptul pregătit
   verifică dependențe și clonează versiunea live; nu publica funcții/reguli împreună
   cu acest batch de interfață. Nu s-a verificat încă planul față de Hosting live.

## Verificări finalizate — 30 septembrie 2026

Această verificare a rămas **exclusiv locală**; nu a existat deploy, scriere în
Firestore sau schimbare de setări ale contului.

- La inițializarea Home am găsit un `TypeError` în
  `getDiscoveryReadiness(undefined)`: când și identitatea, și starea partajată
  erau absente, comparația considera valorile egale și citea `enabledCount` din
  `null`. Am adăugat un guard și două aserțiuni de regresie. După reload,
  eroarea nu s-a mai repetat; Home și navigarea au pornit normal.
- Discovery, la 390px: linkurile și antetul folosesc `flex-wrap`, cele șase
  câmpuri se așază într-o singură coloană, fără overflow orizontal.
- Analytics, la 390px: hintul de jos se suprapunea peste eticheta Reflecție.
  A fost ascuns doar la breakpointul îngust; opt opțiuni accesibile și controalele
  de zoom rămân disponibile. După reload, `display:none`, opt opțiuni, un canvas,
  un singur view vizibil și zero overflow orizontal. Selectarea Reflecție
  poziționează eticheta la 50% / 50%. Viewportul temporar a fost restaurat.
- Pe desktop: zoomul a modificat proiecția, resetul a restaurat-o; filtrul
  Realizări „În progres”/„Toate” și panoul colorat în tema luminoasă au funcționat.
  La navigare din Analytics, canvasul a fost eliminat.
- 101/101 teste relevante, sintaxa JS și `git diff --check` trec.
  Suita functions completă: 405 teste, 404 trec; rămâne doar aserțiunea
  preexistentă `people_search.test.js:55` pentru CSS-ul căutării, neatinsă.
- Consola după corecție: nicio nouă excepție `TypeError`/`ReferenceError`/
  `SyntaxError` din integrare. Au rămas avertismente App Check/reCAPTCHA și
  un avertisment privind două instanțe Three.js. Au apărut și erori de rețea
  Firestore local. În sesiunea verificată, formularul Discovery a ajuns editabil,
  dar salvarea/reîncărcarea reală nu a fost încercată; nu revendicăm integrarea
  backend ca verificată. Nu s-a ocolit App Check.
- Shell-ul existent păstrează un sidebar fix la 390px, astfel conținutul
  disponibil rămâne îngust. Aceasta este o limitare mai amplă a layoutului mobil,
  nu a fost schimbat sidebarul prin această verificare țintită.

La următoarea etapă: decizie de reproiectare a shell-ului mobil, diagnosticarea
configurației App Check într-un mediu aprobat și testarea reală cu două conturi,
apoi evaluarea backendului v2 înainte de orice activare. Publicarea batchului
local necesită o cerere nouă explicită.
