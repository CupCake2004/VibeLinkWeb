# VibeLink — publicarea structurală cu pilotul închis

Publicat pe 2 decembrie 2026 în `vibelink3-888ba`: pachetul
`structural-web-home-fix-AzU8Ys`, manifest SHA-256
`17743154c90536436426775564059042bee04e9d043de838bb283832d07d58ea`.
Hosting: `737e9c1edbc44d56` → `6a80d2a8275f4186`, 446 de fișiere;
25 adăugate, `home/home.script.js` înlocuit, niciun fișier șters.
Configurația Hosting a rămas identică. Cele 26 de fișiere din manifest și
șase fișiere Home/chat neschimbate au fost verificate pe CDN.

Cele șase funcții existente au fost actualizate numai la nivel de sursă;
reviziile actuale, sursele și setările au fost reconciliate fără redeploy
al celor finalizate. A șaptea funcție, `conversationStructuralWebV1`, este
activă cu sursa aprobată. Configurația separată de deploy a precizat
`CONVERSATION_V2_ENABLED=false` fără să adauge fișiere în arhiva sursă.
Preflight HTTP `204`; cererea fără Auth și App Check a primit `401`, fără
rezultat. Nu s-au modificat regulile sau granturile; pilotul structural
este închis și Analytics V1 rămâne oprit.

În browser, pe site-ul live, Home s-a încărcat într-o sesiune conectată.
Butonul obișnuit a deschis selectorul cu 15/30/45 min, apoi selectorul a
fost închis fără alegerea duratei. Verificarea nu a pornit asocierea cu
alt cont și nu a trimis mesaje.

Recepțiile backend, Hosting și CDN se găsesc în folderul pachetului.
Nu au fost reluate suitele offline. Pasul următor, cu aprobare separată:
două conturi sintetice și o fereastră de probă; măsurarea afișării bulei,
confirmării de server și recepției, apoi verificarea rezumatelor locale
pentru ambii participanți după reîncărcare. Analytics V1 rămâne oprit.
