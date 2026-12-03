# VibeLink — perechea sintetică pentru proba web în producție

## Crearea, confirmată; accesul rămâne închis

| Rol | UID planificat | Adresă de test, fără inbox real |
| --- | --- | --- |
| P1 | `qa-structural-web-p1-20261202` | `qa.structural.web.p1@vibelink-release.example` |
| P2 | `qa-structural-web-p2-20261202` | `qa.structural.web.p2@vibelink-release.example` |

Preflight în citire a confirmat că ambele UID-uri și ambele adrese sunt libere în `vibelink3-888ba`, furnizorul email este disponibil, nu sunt configurate hookuri de creare, cele patru granturi sunt absente, versiunea live este `6a80d2a8275f4186`, iar pilotul structural și Analytics V1 sunt închise. Hookul existent `beforeSignIn` rămâne neschimbat; comanda nu autentifică nicio identitate.

Manifest: `structural-web-qa-identities.manifest.json`; SHA-256 `bac056a2b6de99abf3145d58ceb20d73f3f9f5a3b393ce6728c8b12d8ddd66b0`.
Din rădăcina proiectului, în PowerShell:

```powershell
node .\tools\qa\deepinfra-postanalysis\v1-main\structural-web-qa-identities.mjs --create-disabled bac056a2b6de99abf3145d58ceb20d73f3f9f5a3b393ce6728c8b12d8ddd66b0
```

Comanda reverifică starea, apoi așteaptă `APROB CONTURI`. Creează cel mult cele două înregistrări Firebase Auth, dezactivate, neconfirmate ca adresă, fără parolă sau email trimis. Nu creează profiluri de aplicație, nu acceptă termeni, nu scrie în Firestore, nu atribuie roluri, nu face deploy. Păstrează ieșirea `created-disabled` pentru ambele. Dacă apare o eroare după `create-intent`, nu relansa comanda: întâi se reconciliază în citire UID-ul indicat. Fără ștergere automată sau suprascriere a unui cont.

Recepția furnizată de proprietar conține `created-disabled` pentru P1 și P2 și `identities-created`. Nu repeta comanda. Preflight-ul pentru fereastra de mai jos a reconfirmat în producție că ambele sunt încă dezactivate, neverificate și fără granturi, chei de dispozitiv sau camere.

## Activarea, aprobare distinctă

Proprietarul a confirmat folosirea marcajului administrativ de verificare numai pentru aceste două identități fictive. Nu se verifică inboxuri. Fereastra nu a fost pornită. Manifestul actualizat `structural-web-qa-window.manifest.json` are SHA-256 `947d5e30f1a1834800d49f4749b4f297581145eecbf793eddf850a6503cdab2f`. Scriptul cere exact 10 caractere pentru această probă. Politica Firebase Auth din producție este obligatorie și cere majusculă, minusculă, cifră și simbol, cu 6–20 de caractere; nu este modificată.

Pregătește două profiluri de browser separate cu [pagina normală de autentificare](https://vibelink3-888ba.web.app/login/index.html), înainte să pornești cronometrul. Nu utiliza conturile personale. Din rădăcina proiectului:

```powershell
node .\tools\qa\deepinfra-postanalysis\v1-main\structural-web-qa-window.mjs --run 947d5e30f1a1834800d49f4749b4f297581145eecbf793eddf850a6503cdab2f
```

1. Alege două parole temporare diferite, fiecare din exact 10 caractere, fără spații. Poți folosi șapte cifre alese aleatoriu, o literă mare, o literă mică și un simbol: punct (`.`), virgulă (`,`), sau unul din `!@#$%&*?_`. Promptul afișează punctul și virgula în paranteză ca exemple, nu tastezi parantezele. Introdu parolele doar la prompturile mascate; nu le copia în chat și nu le salva în browser.
2. Scrie `APROB PILOT`; după verificarea perechii, scriptul activează cele patru granturi și cele două conturi. Când scriptul cere aprobarea camerei, scrie și `APROB`. Așteaptă `access-open`. Nu porni sau relansa scriptul vechi separat. Fereastra granturilor este de maximum 35 min, iar fereastra camerei este de maximum 25 min și nu se poate întinde dincolo de cea dintâi.
3. Autentifică-te cu Email/Password și adresele din tabel. Nu folosi Google și nu crea conturi noi prin UI. După autentificare, deschide [linkul pilotului](https://vibelink3-888ba.web.app/app/app.html?structuralChat=1) în ambele profiluri. Continuă numai dacă vezi „Conversație criptată” în ambele profiluri. Vezi pașii camerei, diagnosticul și mesajele exacte în [fișa probei live](STRUCTURAL-WEB-LIVE-TRIAL-20261202.md).
4. După verificări, scrie `INCHIDE` și așteaptă `qa-window-revocation` cu `confirmed:true`. Dacă terminalul a fost întrerupt după pornire sau confirmarea de revocare lipsește, **nu** relansa proba. Folosește comanda de mai jos în același proiect. Ea reconciliază numai fereastra consemnată în recepția locală:

```powershell
node .\tools\qa\deepinfra-postanalysis\v1-main\structural-web-qa-window.mjs --close 947d5e30f1a1834800d49f4749b4f297581145eecbf793eddf850a6503cdab2f
```

Verificări locale: hashul greșit a fost refuzat înainte de conectare, iar simularea întreruperii în timpul activării lui P2 a închis ambele conturi și cele patru granturi. Un control care aparține altei perechi nu a fost modificat. Aceste verificări nu confirmă încă autentificarea, livrarea E2EE sau rezumatele din browser. Dacă procesul terminalului e omorât forțat, numai granturile și accesul la cameră expiră automat pe server; dezactivarea celor două conturi și revocarea sesiunilor trebuie confirmate cu `--close`.

Fără această etapă, UID-urile nu sunt utilizabile cu runnerul conversației. Regulile Firebase, Auth și App Check nu se editează. Autentificarea în aplicație folosește hookul normal de sesiune.

După decizia privind autentificarea, configurația propusă limitează baza de documente la patru granturi noi: `conversation_v2_pilots/{uid}` și `conversation_e2ee_pilots/{uid}` pentru fiecare UID din manifest, cu `schemaVersion:1`, UID-ul propriu, `enabled:true` și același `expiresAtMs`. Propunere: max. 35 minute pentru verificarea autentificării și pornire, incluzând cele 25 minute ale pilotului `conversation_structural_web/v1`; pornirea rămâne blocată dacă granturile nu mai acoperă întreaga fereastră. Camera rămâne una singură, de 15 minute, cu numai replicile fictive din manifestul existent. Nu se folosește matchmaking obișnuit sau date ale altor utilizatori.

La sfârșitul ferestrei, inclusiv la eșec: oprește scope-ul, revocă cele patru granturi temporare, dezactivează ambele identități și revocă sesiunile conform Firebase. Expirarea granturilor închide traseul pilotului, dar nu este echivalentă cu dezactivarea Auth; confirmă separat ambele. Niciun cont existent nu se modifică. Zero apeluri la modele; zero rezervă de inferență.
