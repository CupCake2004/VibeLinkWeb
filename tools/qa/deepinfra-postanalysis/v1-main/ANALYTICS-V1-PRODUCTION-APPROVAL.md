# Analytics V1 — un singur pachet pentru aprobare

Pregătit local la 30 noiembrie 2026 pentru `vibelink3-888ba`.
**Neaprobat și neaplicat:** nicio funcție publicată, nicio versiune Hosting
creată, niciun grant scris. Verificarea din browser a rulat local.

## Ce acoperă aprobarea

| Componentă | Artefact și diferență exactă |
|---|---|
| Backend | [`function-only/manifest.json`](../../../../output/private-evaluation/2026-11-30-analytics-v1-production-pilot/function-only/manifest.json), SHA-256 `b03bf7c26537c668fd224aa12fd6dc7a6e46ba412c9f11c05672988c2c47924c`. Un singur export nou: `getConversationReciprocityPageV1`, `us-central1`, Node 22, callable cu Firebase Auth și App Check. Nu înlocuiește funcții, reguli sau configurări existente. |
| Frontend | [`frontend-uIuprA/manifest.json`](../../../../output/private-evaluation/2026-11-30-analytics-v1-production-pilot/frontend-uIuprA/manifest.json), SHA-256 `ac0de8bb8105c57c9495ed89c6083eeeea789d4331f3567c8775f74894f13f38`. Bază `c8df7ea70c0f2186`, **1 fișier modificat, 27 adăugate, 0 șterse**. Inventarul rezultat are 418 fișiere și aceeași configurație Hosting. Se publică numai fișierele enumerate din `overlay/`; `reference/`, dovezile, sursele de pregătire și fișierele proiectului local nu fac parte din publicare. |
| Acces | Un UID pilot furnizat în aprobare, cu acces V2 deja valabil și expirare exactă furnizată de proprietar. Celălalt cont din verificare nu primește grant. |

Singurul fișier modificat este `analytics/analytics.script.js`: se adaugă
un import și se leagă cele două funcții globale (`initCharts` și
`disposeConversationAnalytics`) la adaptor. Tot corpul vechi este identic.
Diferența completă a intrării este în
[`entry-diff.json`](../../../../output/private-evaluation/2026-11-30-analytics-v1-production-pilot/frontend-uIuprA/entry-diff.json).
Cele 27 de fișiere noi sunt toate sub `analytics/v1-release/`. Flagul
`ANALYTICS_V1_RELEASE_ENABLED` este **true numai în pachet**; sursa din repo
rămâne false. Conturile neaprobate montează și păstrează modulul vechi.
Ecranul și citirea rezumatelor V1 se încarcă numai după acordul callable.
Nu se publică fișiere QA, replay, evaluatoare sau worker de model. Firebase
SDK, Three.js și imaginea de rezervă reutilizează aceleași fișiere existente.
Rezumatul se citește și se decriptează numai local; fără deschiderea tabelei
de mesaje, crearea de chei, actualizarea sau scrierea bazei de date.

## Dovada locală

1. Inventarul și configurația au fost citite din Hosting; bytes publici ai
   fiecărei dependențe din bază au fost comparați cu hashul versiunii active.
2. Importurile relative, stilurile și imaginea de rezervă se rezolvă din
   baza înghețată sau din overlay; SDK-ul păstrează URL-urile live existente.
   Chrome a încărcat artefactul fără resurse lipsă sau erori de pagină.
3. Cu Auth și callable simulate, contul neaprobat a avut același Analytics
   ca versiunea activă și după reload nu a încărcat ecranul V1 sau citit IDB.
   Contul pilot la `3/3` a avut `60% · 6 din 10 ture` în datele fictive,
   aceeași valoare pe nod și bară înainte și după reload. Au fost folosite
   criptare AES-GCM și IndexedDB reale. Ritmul indisponibil nu a ascuns
   Reciprocitatea. Observațiile au separat cele trei stări fără scoruri.
   În profilul fără rezumate nu a apărut o bază nouă ori o valoare inventată.
   La revocarea simulată, ecranul a revenit la modul obișnuit.

[`browser-verification.json`](../../../../output/private-evaluation/2026-11-30-analytics-v1-production-pilot/frontend-uIuprA/browser-verification.json).
Acestea verifică pachetul construit, nu accesul sau procentul unui cont real.
Nu au fost reluate testele offline anterioare.

## Ordinea după aprobare

1. **Preflight în citire.** Verifică SHA-256 ale celor două manifeste și
   fișierele lor, versiunea Hosting activă, proiectul, starea funcției și
   controlul V1 închis. Verifică numai contul aprobat: activ, e-mail
   verificat, neanonim și `conversation_v2_pilots/{uid}` valabil până la
   expirarea propusă. Nu extinde V2. Dacă baza, fișierele, controlul sau
   eligibilitatea diferă, oprește înainte de scrieri.
2. **Publică doar funcția** cu comanda țintită din
   [planul backend](ANALYTICS-V1-PRODUCTION-PILOT.md). Verifică faptul că
   funcția este `ACTIVE` și că nu servește date fără Auth/App Check. Niciun
   grant deschis. Dacă deploy-ul raportează eroare, verifică starea fără
   relansare automată înainte să continui.
3. **Hostează numai overlay-ul.** Clonează exact versiunea aprobată ca draft
   (`versions:clone`, `finalize:false`), suprapune cele 28 de intrări din
   manifest prin `populateFiles` și încarcă numai hashurile cerute. Înainte
   de eliberare, compară inventarul complet (418 fișiere), configurația și
   starea live încă pe baza aprobată. Finalizează și publică doar dacă toate
   coincid. Controlul V1 rămâne închis; un cont neaprobat păstrează Analytics.
   [Clone](https://firebase.google.com/docs/reference/hosting/rest/v1beta1/sites.versions/clone)
   · [Populate Files](https://firebase.google.com/docs/reference/hosting/rest/v1beta1/sites.versions/populateFiles).
4. **Deschide doar la UID-ul și expirarea aprobate.** Scrie împreună
   `conversation_analytics_rollout/v1_reciprocity` = `{schemaVersion:1, enabled:true, rolloutId}`
   și `conversation_reciprocity_pilots/{uid}` =
   `{schemaVersion:1, uid, enabled:true, rolloutId, expiresAtMs}`. Folosește
   un ID unic de fereastră și data aprobată convertită în Unix ms; cel mult
   30 de zile și nu mai târziu decât expirarea aprobării V2. Nu schimba reguli,
   secrete, IAM manual sau accesul altui cont.
5. **Verifică un singur parcurs live.** În profilul cu rezumatele deja
   existente pe originea live, confirmă `3/3` și aceeași pondere personală
   de ture pe bară, nod și card, înainte și după reload. În celălalt cont
   verifică Analytics obișnuit. Ritmul și textul confirmat apar numai când
   au date eligibile locale. Nu importa date de QA și nu crea conversații
   ca să completezi proba. Notează procentul real, UID-ul aprobat, versiunea
   publicată și data/ora expirării.

**Oprire:** setează `enabled:false` pe documentul de control sau pe grantul
individual. Serverul refuză imediat accesul nou, iar ecranul revine la cel
obișnuit la revalidare, în limita ferestrei de afișare de 60 de secunde.
Dacă proba live nu trece, închide controlul și consemnează cauza. În caz de
problemă cu Hosting, revenirea la baza înghețată nu trebuie să suprascrie o
publicare concurentă. Nicio modificare a formulelor, Omega, colectării
intervalelor, generării de observații sau scorurilor semantice.
