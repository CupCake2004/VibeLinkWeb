# Calea pilot direct — pregătită, nu activată

Această livrare adaugă calea pentru cele două UID-uri QA existente pe serverul
local **5501**, nu înlocuiește emulatorul 5520 și nu activează automat cloudul.

După aprobarea separată și verificarea configurării, selectorul este:

`http://127.0.0.1:5501/frontend/app/app.html?conversationV2Pilot=1&e2eePilot=1&semanticHead=stable-v1&directPilot=1`

`directPilot=1` nu este autorizație. Callable-ul `postanalyseDirectQaPilot` rămâne
închis fără politica completă, camera aprobată, registrul comun, acces și acord
explicit de la ambii participanți pentru același snapshot. Nu trimite cheia în
chat; `DEEPINFRA_API_KEY` este numai secretul backend existent.

## Implementare

- Home/ChatV2Controller: drain → snapshot imutabil → finalizare/ștergere →
  așteptare acorduri → o pornire manuală. Nu se folosesc vechile clasificatoare.
- Clientul păstrează inputul numai în RAM. Refresh înaintea pornirii îl pierde;
  după dispatch există numai recuperare status, fără o nouă generare.
- Serverul fixează Llama direct, profilul evaluat și schema `analysis`.
  Ramura anyOf nu este folosită. Un B întreg per cerere, prefix fără viitor.
- Auth, App Check, participanți, conturi, ambele granturi, generație E2EE, acord
  bilateral, buget comun, rezervare atomică, anulare și livrare personală criptată.
- Stările sunt pending/processing/partial/complete/unavailable/cancelled.
  Lipsurile tehnice nu se transformă în abțineri.
- Analytics folosește parserul v3, proza originală și calculatoarele structurale.
  Toate opt centrele sunt vizibile; valorile semantice și scorul global rămân neutre.

`tools/build-direct-pilot-runtime.mjs` ambalează mecanic cele șapte module comune
în `functions/postanalysis-direct/runtime`, fără schimbarea niciunui octet.
Aceasta evită importuri în afara directorului care ar fi trimis la Firebase.

## Verificări fără cost

```powershell
node tools/build-direct-pilot-runtime.mjs --check
node --test tools/qa/deepinfra-postanalysis/v1-pilot/test.mjs
```

`browser-check.mjs` folosește Chrome izolat, HTML/CSS Home și componentele reale,
IndexedDB/criptare reale, dar Auth și callable **simulate**. Nu dovedește Auth,
App Check, E2EE peer, callable cloud ori furnizor real.

Manifestul și recepția: `output/private-evaluation/2026-11-16-direct-pilot-prepared-1`.
Documentul separă configurările propuse de cele aprobate și include limitele de
retenție: expirarea accesului nu șterge fizic relay-ul. Revocarea explicită șterge
ciphertextul, amprentele și acordurile, nu copia deja livrată altui dispozitiv.

## Încă neautorizat/neconfirmat

- Niciun deploy sau document/grant/secret Firebase modificat în această etapă.
- Granturile reale pot fi expirate; nu au fost citite sau reînnoite aici.
- Bugetul, camera efectivă, intervalul de acord/acces și curățarea la finalul QA
  necesită aprobarea propunerii. Documentele complete lipsă blochează orice plată.
- Promptul/schema/parametrii/parserul și rezultatele istorice sunt păstrate.
  Cele 26 de afirmații nesusținute nu sunt ascunse sau reparate prin conectare.
