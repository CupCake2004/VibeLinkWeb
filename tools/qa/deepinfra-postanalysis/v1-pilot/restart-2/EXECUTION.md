# Pilot direct — reluare tehnică versionată 2

Nu este alt model, prompt sau experiment de arhitectură. Aceleași rubrici,
aceeași schemă minimală `analysis`, Llama direct și parser v3. Corecția este
locală: recuperarea metadatelor acordului, mesajul corect al indisponibilității
și folosirea aceluiași timp original al envelope-ului la ambele capete.

Manifestul original și addendumul rămân intacte. Manifestul nou este separat:
`output/private-evaluation/2026-11-16-direct-pilot-restart-2/manifest.json`.
Fișierele actuale sunt verificate față de acesta; nu se ocolește verificatorul
vechi și nu se rescriu rezultatele sau sursele istorice.

## Ce este demonstrat și ce nu

Defectul de timestamp este reprodus offline cu SDK/callable simulate și
WebCrypto real. Codul SDK inclus a fost inspectat: pentru string, receiptul
conține timpul serverului, în timp ce destinatarul primește timpul original.
Nu am comparat câmp cu câmp snapshoturile din camera veche; nu afirmăm că
aceasta era singura lor diferență. O nouă cameră rămâne o verificare tehnică
de dezvoltare, nu acceptare semantică pentru produs.

Controlul automat al browserului nu este disponibil în acest chat. Nu
confundăm testele offline cu verificarea UI în browserul utilizatorului.

## Buget

Read-only: registrul cloud are `reservedMicroUSD=3332761`,
`capMicroUSD=3368401`; camera veche nu are job. Rezerva de 35.640 microUSD
nu a fost încă consumată sau alocată unui job. Înlocuirea propusă nu mărește
plafonul și nu eliberează nicio rezervare istorică sau cost necunoscut.

La tariful standard reverificat de 0,10 USD / milion input și 0,32 USD /
milion output, guard maxim 16.384, output 2.304, factor 1,25:
`ceil(1.25 * (16384 * .10 + 2304 * .32)) = 2970 microUSD / apel`.
Cel mult 12 apeluri: **0,035640 USD**. Plafon comun **3,368401 USD**.
Firebase/build nu sunt incluse în această rezervă.

Sursa: https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo

## 1. Retrage numai camera veche

În PowerShell, o singură comandă:

```powershell
& "C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb\tools\qa\deepinfra-postanalysis\v1-pilot\restart-2\Start-Pilot.ps1" -Phase retire
```

Scriptul cere `APROB` înaintea modificărilor. Verifică din nou în tranzacție
camera, configurația, bugetul și absența jobului. Dezactivează numai politica
veche, golește acordurile și cheile publice ale lor și creează un tombstone
care împiedică orice analiză a camerei vechi. Nu șterge contabilitatea și nu
modifică secretul, granturile, conturile sau alte camere. Dacă există un job,
o modificare concurentă ori altă nepotrivire, se oprește fără retry.

Pentru tranzacție se folosesc numai mecanisme REST documentate: beginTransaction,
GET-uri cu parametrul transaction, commit atomic și currentDocument. Nu există
o constrângere `verify` inventată în operațiile Write.

## 2. Încarcă fixul în ambele file și creează noua cameră fictivă

Numai după ce retragerea a reușit, reîncarcă deliberat ambele file VibeLink
(Ctrl+Shift+R). Nu este necesar logout/login în Codex sau schimbarea conturilor
QA. Nu reseta identitățile E2EE și nu șterge stocarea browserului.

Același URL în cele două profiluri separate, cu UID-uri QA diferite:

http://127.0.0.1:5501/frontend/app/app.html?conversationV2Pilot=1&e2eePilot=1&semanticHead=stable-v1&directPilot=1

Folosește exact textele din:
`output/private-evaluation/2026-11-16-direct-pilot-execution-ready-1/scenario.md`.
Alternanță: contul Codex 1/3/5/7/9/11, contul Chrome 2/4/6/8/10/12.
Nu trimite mesaje suplimentare. Încheie prin controlul normal după confirmarea
celui de-al doisprezecelea mesaj. Nu da refresh după captura nouă.

Filtrul de activare cere o cameră creată după retragere, încheiată, E2EE,
cu exact cele două UID-uri aprobate și 12 mesaje. Nu migrează sursa sau
digesturile vechi și nu le reconstruiește din fixture.

## 3. Aprobă separat noua cameră, fără pornire automată

```powershell
& "C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb\tools\qa\deepinfra-postanalysis\v1-pilot\restart-2\Start-Pilot.ps1" -Phase activate
```

Introduci ID-ul exact al camerei NOI și confirmi cu `APROB` noua aprobare
limitată și plafonul neschimbat. Nu se refolosesc automat aprobarea sau
acordurile vechi. Înlocuirea este atomică, cere tombstone-ul vechi, bugetul
neschimbat și absența oricărui job/acord al camerei noi. O a doua execuție
identică nu reînnoiește accesul și nu goleşte acordurile deja date.

Nu se face deploy: backendul neschimbat este deja publicat. Nu se cere cheia
DeepInfra și nu se modifică secrete sau granturi. Această operație nu apelează
furnizorul și nu rezervă a doua oară bani.

## 4. Acordurile și verificarea înainte de unicul Start

În ambele file: verifică noul ID, bifează acordul și apasă Confirmă acordul meu.
Pentru același ID, rulează apoi:

```powershell
& "C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb\tools\qa\deepinfra-postanalysis\v1-pilot\restart-2\Start-Pilot.ps1" -Phase ready
```

Numai `sameDigest:true` și `readyForManualStart:true` permit trecerea la clickul
manual al UNUI participant. Backendul callable reverifică efectiv Auth, App
Check, generația E2EE, granturile, accesul, bugetul și digestul; citirea
administrativă de status nu le înlocuiește. Nicio comandă de aici nu poate
porni inferența. Fără retry, fallback sau altă cameră automată.

Dacă digesturile diferă, nu le copia și nu porni altă cameră pentru a ascunde
problema. Păstrează filele, raportează metadatele și oprește proba.

## 5. Status și curățare

Statusul nu creează sau retrimite un job:

```powershell
& "C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb\tools\qa\deepinfra-postanalysis\v1-pilot\restart-2\Start-Pilot.ps1" -Phase status
```

Păstrează separat complet/invalid/eșec tehnic/netrimis/incert și costurile
cunoscute/necunoscute. Job 510 s, furnizor 390 s, finalizare 10 s, callable
540 s, client 550 s. Nu se scurtează automat limita și nu se promit 12 răspunsuri.

După salvarea dovezilor și relectură:

```powershell
& "C:\Users\MIHAI\Documents\Proiect\VibeLinkWeb\tools\qa\deepinfra-postanalysis\v1-pilot\restart-2\Start-Pilot.ps1" -Phase cleanup
```

Cere `APROB`; păstrează contabilitatea și tombstone-ul, șterge relay-ul și
metadatele sensibile ale camerei noi și dezactivează politica. Ștergerea locală
se încearcă separat în fiecare cont. Copiile exportate nu pot fi retrase.

Dacă trimiterea unui commit administrativ are rezultat necunoscut, se păstrează
lockul local și un receipt. Nu există retry. Folosește status și cere verificare;
nu șterge lockul și nu relansa automat operația.
