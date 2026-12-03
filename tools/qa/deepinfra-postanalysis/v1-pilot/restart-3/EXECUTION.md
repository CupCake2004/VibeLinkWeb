# Pilot direct, DataMessage — operații separate, versiunea 3

**Pregătire blocată momentan de reautentificarea Firebase CLI.** Vezi
`output/private-evaluation/2026-11-17-direct-pilot-restart-3/checkpoint.md`.
Nu există încă manifest executabil și nu este autorizată o pornire automată.

Primul pas al proprietarului:

```powershell
firebase login --reauth
```

Folosește contul Google care administrează Firebase; nu trimite cheia sau
codurile de autentificare în chat. După reautentificare, asistentul repetă
numai verificarea read-only și finalizează manifestul dacă toate condițiile
corespund. Apoi publică pașii și comenzile efective.

Helperul nou păstrează verificarea integrității și proveniența DataMessage,
Llama direct și parser v3. Nu ocolește verificatorul vechi. Nu expune acțiuni
de inferență, deploy, secrete, reînnoire de granturi sau retry.

Același URL în două profiluri separate, după finalizarea manifestului:

http://127.0.0.1:5501/frontend/app/app.html?conversationV2Pilot=1&e2eePilot=1&semanticHead=stable-v1&directPilot=1

UID-urile QA din protocolul existent (de reverificat în file):

- Codex: `1OzPncDoQHcwNTF8LKkDu8dJABj1` — mesajele impare.
- Chrome, proprietarul: `gOJVrerFVNQnqiMVJenJXLO6Nhu2` — mesajele pare.

Nu schimba conturile, nu reseta identitățile E2EE și nu șterge stocarea.
Conversația existentă rămâne păstrată, cu digesturile originale diferite.
Nu o reutiliza pentru noul Start.
