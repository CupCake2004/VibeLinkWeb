# Funcționarea chatului live — o singură fereastră nouă

La verificare, fereastra anterioară era expirată și revocată, fără cameră asociată. P1 și P2 erau dezactivate, cele patru granturi erau închise, iar Analytics V1 era oprit. Nu am recreat conturile și nu am șters recepția precedentă. Hostingul și cele șapte revizii publicate corespund manifestului. Nu s-au făcut scrieri în cloud în pregătire.

## Comanda

Manifest: `structural-web-qa-window-2.manifest.json`, SHA-256 `007078a35452db04a593059a35d5df88dc50356bc84657fc6dc300e62d94f592`. Din rădăcina proiectului, în PowerShell:

```powershell
node .\tools\qa\deepinfra-postanalysis\v1-main\structural-web-qa-window-2.mjs --run 007078a35452db04a593059a35d5df88dc50356bc84657fc6dc300e62d94f592
```

Comanda nu reia vechea probă. Verifică în citire versiunea și starea exactă a ferestrei vechi. Introdu mascat două parole noi, diferite, din exact 10 caractere (de exemplu: 7 cifre, o literă mare, o literă mică și punct sau virgulă), apoi scrie `APROB PILOT`. La `access-open` începe lucrul în browser; scriptul lasă maximum 25 min de la activare. Pornește camera de 15 minute în primele zece minute. Acces numai pentru P1/P2 și o singură cameră, fără deploy, modele, reguli sau Analytics V1. Nu închide terminalul.

## Browser și verificarea că nu e chatul obișnuit

1. În **Codex**, autentifică-te cu `qa.structural.web.p1@vibelink-release.example`. În **Chrome** folosește un profil separat, cu `qa.structural.web.p2@vibelink-release.example`. [Login](https://vibelink3-888ba.web.app/login/index.html). După autentificare, deschide [același link pilot](https://vibelink3-888ba.web.app/app/app.html?structuralChat=1) în ambele. Nu apăsa butonul obișnuit „Începe conversația”. Dacă lipsește panoul „Conversație criptată”, oprește proba; nu trimite nimic.
2. Doar P1 apasă „Pornește sau reia”; confirmă starea „Așteptăm celălalt participant…”. Apoi apasă și în P2. În terminal, tastează `VERIFICA` **înainte de mesaje**. Trebuie să vezi `room-proof`, `status:"active"`, `e2ee:true`, `messageCount:0`. `not-created` sau altă eroare înseamnă stop. `serverPassed:true` e așteptat doar după încheiere, nu acum. Compară local codurile E2EE dacă aplicația o cere; nu le copia în jurnal.
3. Configurează diagnosticul `structural-web-live-browser.js` în ambele file înainte de mesaje, apoi trimite aceleași trei replici din manifestul deja fixat. Urmează [pașii de măsurare](STRUCTURAL-WEB-LIVE-TRIAL-20261202.md) pentru bulă, confirmare și recepție. Folosește **numai comanda nouă** din acest document, nu comanda veche din fișa de măsurare.
4. P1 încheie conversația. `VERIFICA` trebuie să arate `ended`, trei mesaje criptate, `serverPassed:true` și recepții P1/P2. Verifică rezumatul propriu în ambele profiluri, inclusiv după reload. Nu reface camera sau mesajele dacă lipsește o măsurare.
5. Scrie `INCHIDE` și așteaptă `qa-window-revocation` cu `confirmed:true`. Comanda încearcă revocarea și la Ctrl+C, expirare sau eroare. Dacă terminalul a fost omorât forțat ori confirmarea lipsește, accesul la pilot și granturile expiră separat, dar dezactivarea conturilor Auth trebuie confirmată. Nu relansa `--run`; folosește:

```powershell
node .\tools\qa\deepinfra-postanalysis\v1-main\structural-web-qa-window-2.mjs --close 007078a35452db04a593059a35d5df88dc50356bc84657fc6dc300e62d94f592
```

Controlul și granturile vechi se actualizează împreună numai dacă versiunile citite nu s-au schimbat. Recepția nouă se salvează înaintea scrierii și blochează o a doua pornire; nu conține mesaje, parole sau tokenuri. La final rămân documentele dezactivate, recepțiile QA și datele permise de aplicație. Simularea locală a verificat citirea camerei, refuzul unui scope diferit, oprirea după o actualizare concurentă și revocarea după eșecul activării lui P2. Preflight-ul pe Firebase a trecut în regim de citire. Conectarea, timpii și stocarea locală rămân de verificat în fereastra aprobată.
