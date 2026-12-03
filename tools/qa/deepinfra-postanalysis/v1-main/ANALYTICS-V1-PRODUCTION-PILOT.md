# Analytics V1 — pregătirea pilotului din producție

Stare la 30 noiembrie 2026 (București): **nicio publicare și niciun acces acordat**.
Verificările comportamentale deja trecute nu au fost reluate.

**Actualizare:** pachetul frontend a fost ulterior înghețat și verificat.
Pentru aprobare folosește [pachetul unic backend + frontend](ANALYTICS-V1-PRODUCTION-APPROVAL.md),
nu aprobarea separată din această etapă de pregătire. Secțiunea frontend de
mai jos descrie constatarea inițială, înainte de construirea overlay-ului.

## Ce există în `vibelink3-888ba`

| Verificare numai în citire | Rezultat |
|---|---|
| Funcția `getConversationReciprocityPageV1`, `us-central1` | Cloud Functions Gen 2: `404 NOT_FOUND`. Protecțiile V1 sunt confirmate în sursă, nu pe o funcție live. |
| Funcția `getConversationAnalysisPageV2`, `us-central1` | `200 ACTIVE`. Asta nu dovedește accesul V2 sau datele unui anumit cont. |
| Controlul `conversation_analytics_rollout/v1_reciprocity` | Firestore: document inexistent. Codul V1 respinge accesul în acest caz. |
| Reguli Firestore | Versiunea publicată se termină cu refuz implicit pentru colecții nemapate. Nicio potrivire care să permită citirea/scrierea în cele două colecții V1 din client. Nu propunem modificări la reguli. |
| Firebase Web SDK | Clientul public inițializează Auth și App Check. Atașarea și validarea ambelor la noua funcție rămân de verificat după o publicare aprobată. |
| Hosting | Versiunea activă `c8df7ea70c0f2186`, cu 391 de fișiere, din 28 noiembrie, 20:28 ora București. |

## Pachetul backend — înghețat local

`output/private-evaluation/2026-11-30-analytics-v1-production-pilot/function-only/manifest.json`

SHA-256: `b03bf7c26537c668fd224aa12fd6dc7a6e46ba412c9f11c05672988c2c47924c`.
Pachetul are un singur export și un lockfile independent, fără dependențe `file:`.
`npm ci --omit=dev --ignore-scripts --no-audit --no-fund` a instalat 262 de
pachete. Importul în Node 22 a confirmat exportul unic callable, regiunea,
timeoutul de 15 s și maximum două instanțe. Nu a fost inițiată nicio inferență.

Wrapperul impune `enforceAppCheck: true`. Handlerul cere un UID din Firebase
Auth, e-mail verificat și cont neanonim; verifică starea contului, grantul
V1 și grantul V2 valabile. Interoghează doar recepțiile titularului derivat
din Auth. Nu acceptă UID ca parametru. Configurația pachetului nu include
Hosting, reguli, secrete sau granturi. Nu se schimbă IAM manual.

Comanda **numai pentru funcție**, după aprobare și reverificarea manifestului:

```powershell
$AnalyticsFunctionStage = 'C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb\output\private-evaluation\2026-11-30-analytics-v1-production-pilot\function-only'
Push-Location -LiteralPath $AnalyticsFunctionStage
try {
    $AnalyticsExpectedSha = 'b03bf7c26537c668fd224aa12fd6dc7a6e46ba412c9f11c05672988c2c47924c'
    if ((Get-FileHash -LiteralPath 'manifest.json' -Algorithm SHA256).Hash.ToLowerInvariant() -cne $AnalyticsExpectedSha) { throw 'Manifest modificat' }
    $AnalyticsDeployManifest = Get-Content -LiteralPath 'manifest.json' -Raw | ConvertFrom-Json
    foreach ($AnalyticsFile in $AnalyticsDeployManifest.files) {
        if ((Get-FileHash -LiteralPath $AnalyticsFile.path -Algorithm SHA256).Hash.ToLowerInvariant() -cne $AnalyticsFile.sha256) { throw 'Fisier din pachet modificat' }
    }
    $AnalyticsExpectedCloud = @($AnalyticsDeployManifest.files | ForEach-Object { $_.path } | Where-Object { $_ -like 'cloud/*' } | ForEach-Object { $_.Substring(6) })
    $AnalyticsActualCloud = @(Get-ChildItem -LiteralPath 'cloud' -Force | Where-Object { $_.Name -cne 'node_modules' } | ForEach-Object { $_.Name })
    if (Compare-Object -ReferenceObject $AnalyticsExpectedCloud -DifferenceObject $AnalyticsActualCloud -CaseSensitive) { throw 'Inventarul functiei s-a schimbat' }
    firebase deploy --project vibelink3-888ba --config firebase.json --only 'functions:analytics-v1-reciprocity:getConversationReciprocityPageV1' --non-interactive
    if ($LASTEXITCODE -ne 0) { throw 'Oprit: verifica ACTIVE in citire inainte de orice alta actiune; nu relansa automat.' }
} finally { Pop-Location }
```

Pachetul are codebase dedicată; la viitoarele publicări, nu declara același
export în două codebase-uri. Nu se folosește deploy-ul general din repo.

## Frontend — schimbarea funcțională exactă, încă nepublicabilă separat

`frontend/analytics/analytics.v1.mjs`:

```diff
-export const ANALYTICS_V1_RELEASE_ENABLED = false;
+export const ANALYTICS_V1_RELEASE_ENABLED = true;
```

**Flagul singur nu este un pachet Hosting.** În versiunea activă lipsesc
chiar `analytics/analytics.v1.mjs`, `analytics/analytics.account-window.mjs`,
`analysis/indicators/presentation.mjs` și `crypto/local-conversation-store.mjs`.
Scanarea statică a importurilor din ecranul local găsește și trasee de
replay, identificatori QA și un worker de model; nu este o listă de fișiere
aprobată pentru publicare. Copierea întregului frontend ar include și
modificări nelegate de pilot. Păstrăm flagul `false` în fișierul de lucru.

Cel mai mic pachet frontend sigur păstrează loaderul, Firebase config și
Analytics-ul live pentru conturile neaprobate. Încarcă separat implementarea
V1 testată de Synapsă, proiecție și citire a rezumatelor, numai după verificarea
cohortei. Ecranul găzduit are deja elementele DOM cerute de Sinapsa V1.
Artefactul restrâns trebuie verificat pe baza Hosting activă: importuri și
resurse complete, nicio funcție de QA sau model încărcat, niciun alt fișier
modificat. Apoi se poate clona versiunea live într-un draft, suprapune doar
fișierele din inventarul aprobat și confirma diferența înainte de publicare.
Nu se pregătește o suprascriere a întregului Hosting și nu se creează draft acum.

## Acces, verificare și oprire

După aprobarea pachetului complet: publică și verifică funcția; publică
frontendul cu controlul V1 încă închis; abia apoi scrie documentele V1.

| Document, administrativ | Conținut pentru aprobare |
|---|---|
| `conversation_reciprocity_pilots/{uid}` | `schemaVersion: 1`, `uid: <UID aprobat>`, `enabled: true`, `rolloutId: <ID unic al ferestrei aprobate>`, `expiresAtMs: <dată/ora aprobată în Unix ms>` |
| `conversation_analytics_rollout/v1_reciprocity` | `schemaVersion: 1`, `enabled: true`, același `rolloutId` |

Verifică numai UID-urile propuse: cont activ, neanonim, cu e-mail verificat,
`conversation_v2_pilots/{uid}` deja activ, fără a-l crea sau prelungi. Grantul
V1 nu depășește 30 de zile sau expirarea grantului V2. Scrie controlul împreună
cu granturile aprobate, nu deschide accesul cu UID-uri sau termen nespecificate.

Pentru verificarea cu valoare reală, alege un cont din cohortă la `3/3` cu
rezumate locale eligibile pentru exact cele trei camere alese. Browserul trebuie
să fie în profilul și **originea live** care dețin acele rezumate. IndexedDB din
`localhost`, din alt proiect sau alt profil nu se transferă la Hosting. Fără
cele trei rezumate, confirmăm progresul, dar nu putem confirma o bară reală.
Un cont din afara cohortei păstrează Analytics-ul obișnuit. Verifică aceeași
pondere reală pe bară/nod/card înainte și după reload, Ritmul și observațiile
doar dacă există local și păstrarea Reciprocității când acestea lipsesc.

**Oprire imediată pe server**: `enabled:false` pe control pentru cohortă
sau pe grant pentru un cont. În browser rezultatul dispare la revalidare,
în limita permisiunii de afișare de cel mult 60 s (verificată și la
revenirea în filă). Nu se șterg rezumatele și nu se modifică V2. Flagul
poate reveni la `false` printr-o publicare frontend separată. La expirarea
grantului V1 sau V2, backendul refuză accesul fără o scriere suplimentară.

Formulele, Omega, scrierea intervalelor, generarea observațiilor și
procentele semantice nu fac parte din acest pilot.
