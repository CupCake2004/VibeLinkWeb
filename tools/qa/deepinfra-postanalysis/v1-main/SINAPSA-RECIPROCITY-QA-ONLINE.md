# Reciprocitate V1 — manifest pentru verificarea online în QA

**Stare: probă închisă, cu verificare în browser incompletă pentru P1.**
Prima parte descrie manifestul anterior execuției. Proiectul este
`vibelink-structural-qa-7c92`, aplicația web QA deja configurată cu App
Check reCAPTCHA Enterprise. Regulile existente coincid cu pachetul
publicat al proiectului și nu permit schimbarea granturilor din browser.
Funcția actuală `getConversationAnalysisPageV2` este activă. Noua funcție,
controlul pilotului și granturile de Reciprocitate nu există în cloud.

## Reutilizarea datelor

Recitirea administrativă confirmă pentru ambele conturi exact aceleași
trei recepții distincte, încheiate, ordonate identic, cu **6, 5 și 8
mesaje**. Ambele conturi sunt dezactivate, iar cele patru granturi V2/E2EE
ale probei vechi sunt revocate. Serverul local al probei vechi nu răspunde.

Ultima verificare în browser a arătat `3/3` rezumate în fiecare profil,
dar acestea sunt criptate local și nu pot fi recitite prin Firebase Admin.
Nu se declară că există încă înaintea unei recitiri în profilurile
autentificate. Noul mod folosește **aceeași origine**,
`http://127.0.0.1:5542/frontend/app/app.html?reciprocityOnlineQa=1`, aceeași
aplicație Firebase și același UID pe fiecare profil. Setarea publică
furnizată pe loopback are `mode: isolated-firebase-reciprocity-qa`;
`trialId` preia ID-ul execuției structurale din recepția locală, doar pentru
recitirea vechiului registru A/B/C, fără a redeschide acea execuție.
`startsAtMs` și `expiresAtMs` se fixează la pornirea noii ferestre.

La login, ambele profiluri trec pe ruta reală cu App Check, compară
exact cele trei ID-uri cu registrul existent și verifică decriptarea
rezumatului pentru fiecare ID. Dacă ceva lipsește, proba se oprește fără
să creeze, să substituie sau să recupereze mesaje. P1 rămâne în browserul
Codex, P2 în profilul Chrome folosit anterior; nu se folosesc profiluri
noi sau incognito. Interfața QA deschide ruta existentă Analytics, nu Home,
iar serverul nu oferă pagina chatului în acest mod. Ritmul nu este activat.

## Schimbările online propuse — numai după aprobare

1. **Publicare:** exact `getConversationReciprocityPageV1`, în codebase-ul
   nou `reciprocity-qa`, Node 22, regiunea `us-central1`, App Check
   obligatoriu, 0 instanțe minime, 1 maximă și timeout 15 s. Funcția nu
   folosește secrete. Nicio altă funcție, regulă, index, setare de App
   Check, configurație globală V2, IAM ori Hosting nu se publică/modifică.
   Nu se schimbă comutatorul de produs din frontend. Pachetul exact este
   `output/private-evaluation/reciprocity-qa-functions-0wSdb5`; se
   reverifică fișierele din manifest și lockfile-ul înainte de publicare.
2. **Acces:** fereastră de **30 de minute de la pornirea manuală**, după
   ce funcția este activă și ambele profiluri sunt pregătite. Activează
   temporar doar `qa-structural-p1-7c92` (P1, Codex) și
   `qa-structural-p2-7c92` (P2, Chrome), fără să schimbi parolele,
   adresele ori verificarea e-mailului. Pentru aceeași bază de comparație,
   ambele primesc același grant standard V2: documentele existente
   `conversation_v2_pilots/{uid}` cu `enabled: true` și aceeași expirare
   `T0 + 30 min`. Se salvează starea anterioară a celor două documente
   pentru restaurare condiționată. Grantul standard V2 nu este, în sine,
   un rol doar de citire; proba folosește numai ruta Analytics, nu
   celelalte funcții V2 existente. Granturile E2EE rămân dezactivate.
3. **Cohortă:** creează `conversation_analytics_rollout/v1_reciprocity`
   cu `schemaVersion: 1`, `enabled: true` și `rolloutId` nou pentru
   această fereastră. Numai
   `conversation_reciprocity_pilots/qa-structural-p1-7c92` primește
   `schemaVersion: 1`, `uid`, `enabled: true`, același `rolloutId` și
   expirarea comună. P2 nu primește grant de Reciprocitate. Se deschide
   local modul de citire după verificarea acestor stări.

Comanda pregătită, **neexecutată**:

```powershell
firebase deploy --only functions:reciprocity-qa --project vibelink-structural-qa-7c92 --config "output/private-evaluation/reciprocity-qa-functions-0wSdb5/firebase.json" --non-interactive
```

SHA-256: manifest `8d5ee825cca50ac7493d37e6a1b336a10db9f9ec7181c80148b263dd231e2776`;
lockfile `c03e92d79bf84c8dfdff38d5483940baf94b6000eef714c096c4896b8b52bd0f`.
Dacă există un avertisment post-deploy despre curățarea imaginilor,
se verifică starea funcției; nu se repetă deploy-ul automat și nu se
modifică politica Artifact Registry.

## Verificare și închidere

- P1: după verificarea rezumatelor, `3/3`; 9/16 ture = **56,25%** la
  calcul, aceeași valoare rotunjită pe nod și pe card, inclusiv după reload.
  P2: App Check și citirea standard V2 trebuie să treacă, dar noua rută
  refuză grantul de Reciprocitate, iar Analytics rămâne în starea obișnuită.
- În timp ce P1 are Analytics deschis, revocă doar grantul lui de
  Reciprocitate. Nu închide întâi sesiunea Auth și nu opri controlul general:
  se verifică efectul revocării individuale. Așteaptă revalidarea (normal
  la cel mult 30 s în prim-plan, sau la revenirea în pagină; expirare
  locală de maximum 60 s) și confirmă dispariția valorii și revenirea la
  Analytics obișnuit. Confirmă și după reload.
- Închidere chiar dacă proba eșuează: oprește controlul și grantul P1,
  restaurează cele două granturi V2 la starea anterioară (revocate),
  dezactivează ambele conturi și revocă sesiunile, oprește serverul local
  și recitește stările din cloud. Funcția poate rămâne publicată, dar nu
  are cohortă activă. Nu se șterg camere, recepții sau rezumate.

**Verificat offline:** 66 teste trecute; pachetul instalat din cache a
expus exact funcția declarată și hashurile au fost verificate. Fără
conversații noi, Llama, deploy sau producție. App Check din browser pe
noua funcție rămâne de verificat după aprobare.

## Execuție aprobată · 20 noiembrie 2026

Au fost verificate hashurile, apoi a fost publicată exclusiv
`getConversationReciprocityPageV1` în codebase-ul QA `reciprocity-qa`.
CLI-ul a raportat crearea reușită și apoi avertismentul despre politica
Artifact Registry; nu s-a repetat deploy-ul și nu s-a schimbat politica.
Recitirea din Cloud Functions a confirmat funcția `ACTIVE` și limitele
aprobate. Cererea tehnică fără Auth și App Check a primit
`401 UNAUTHENTICATED`; aceasta nu înlocuiește verificarea pozitivă din browser.

Operatorul `reciprocity-cloud-ops.mjs` a confirmat fereastra până la
**20:04:34, ora București**, cu P1 și P2 activi, V2 valabil la amândoi,
E2EE oprit și designarea de Reciprocitate exclusiv la P1. Parolele nu au
fost schimbate. Controlul așteaptă autentificarea în profilurile originale,
apoi se fac verificările de afișare, reload și revocare. Starea terminală se
consemnează numai după verificare. Proba nu creează conversații și nu
apelează un model.

### Rezultat la închiderea ferestrei

- **P2 (Chrome, fără grant):** captura din Analytics arată modul obișnuit,
  fără procent pe nod sau pe card. Numărătorile locale rămân vizibile:
  7/9 ture (16 în total), 8/11 mesaje (19 în total), 3 conversații încheiate.
  Acesta este comportamentul așteptat pentru controlul negativ.
- **P1 (Codex, cu grant în fereastra aprobată):** în jurnalul funcției s-au
  observat răspunsuri 200 și 403 pentru cereri cu Auth și App Check valide,
  dar acestea nu confirmă ce a afișat fila. Nu s-a confirmat vizual
  `3/3` cu **56,3%** pe nod și card, nici după reload și nici dispariția
  valorii după revocare individuală. La ultima verificare după expirare,
  fila din Codex era o căutare Google, nu aplicația QA.
- **Închidere verificată:** la 20:10, ora București, citirea din cloud a
  confirmat expirarea, ambele conturi dezactivate, controlul general și
  grantul P1 oprite, V2 și E2EE dezactivate pentru ambele conturi. Portul
  local `5542` nu mai asculta. Nu s-a reactivat accesul. Funcția rămâne
  publicată numai în proiectul QA, fără cohortă activă.

Nu s-au creat conversații noi și nu s-a apelat niciun model. Ritmul și
scorurile semantice au rămas dezactivate.
