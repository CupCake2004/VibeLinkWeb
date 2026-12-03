# VibeLink — publicarea oprită la Home, 2 decembrie 2026

## Ce s-a executat în `vibelink3-888ba`

- Verificare hash: manifestul `4338f5216fa37858dbced4e606220e4b14516e676fdaf85291ba5647f19a5f0b`,
  cele 24 de fișiere backend și cele 26 de fișiere Hosting au corespuns.
  Baza `737e9c1edbc44d56` a corespuns inventarului de 421 de fișiere.
- Două actualizări limitate la `buildConfig.source` au fost deja acceptate
  de Google Cloud când s-a constatat defectul Home. Ulterior s-a confirmat:
  `startConversationE2eePilot` este `ACTIVE`, revizia
  `startconversatione2eepilot-00005-sir`; `sendConversationE2eeEnvelopePilot`
  este `ACTIVE`, revizia `sendconversatione2eeenvelopepilot-00004-sal`.
  Compararea reviziilor a confirmat că setările runtime au rămas aceleași.
  Nu se repetă aceste două deploy-uri dacă reviziile rămân aceleași.
- Celelalte patru funcții existente au rămas pe reviziile inițiale.
  `conversationStructuralWebV1` nu a fost creată. Nicio versiune Hosting
  nu a fost creată în această încercare. `737e9c1edbc44d56` e încă live;
  cele cinci fișiere CDN verificate (shell, Home și chatul obișnuit) au
  exact hashurile de dinainte. Nu s-a pornit o conversație autentificată.
- `conversation_structural_web/v1` este absent, iar controlul Analytics V1
  are `enabled:false`. Nu s-au scris granturi, nu s-a pornit proba live.

## Defect și corecție locală

Inițializarea reală a Home înlocuiește butonul `connect-now-btn` cu o
clonă pentru a-i lega handlerul de chat. Pachetul inițial captura butonul
vechi, apoi apela `wireStructuralHome(btn)` după ce acel nod fusese scos
din pagină. Testul integrat anterior monta direct adaptorul și nu
exercita această înlocuire. Un test nou și îngust a executat funcția
`initButtons` și pornirea din sursa Home: a reprodus legarea la nodul
deconectat pe pachetul inițial, a confirmat legarea la butonul prezent pe
varianta corectată și a păstrat deschiderea selectorului de durată legacy.
Nu s-au reluat suitele locale deja trecute.

Pachet corectat: `output/private-evaluation/2026-11-30-analytics-v1-production-pilot/structural-web-home-fix-AzU8Ys`.
SHA-256 manifest: `17743154c90536436426775564059042bee04e9d043de838bb283832d07d58ea`.
Singura diferență de conținut față de pachetul aprobat este apelul din
`home/home.script.js`: recitește butonul după inițializarea legacy.
Backendul este identic byte-cu-byte. Dovadă: `home-startup-verification.json`.
Pachetul original a rămas intact, iar comanda lui de publicare a fost blocată.

Pentru reluare este necesară aprobarea noului manifest. Reverifică baza și
reviziile, continuă numai funcțiile nepublicate, apoi publică overlay-ul
corectat cu accesul închis. Confirmă Home și selectorul de durată pe un
cont fără pilot. Cei doi participanți sintetici și fereastra rămân o
aprobare distinctă; fără ea nu se măsoară timpii și nu se creează o cameră.
