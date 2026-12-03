# Consultare obligatorie — candidat QA separat

Fără model nou, integrare, deploy, filtre după referințe sau scoruri de produs.
Baza directă și brațul opțional rămân imuabile. Acest director reutilizează
runtime-ul, MCP-ul, transportul, validatorul, parserul v3 și calculatoarele
existente. Sursa Jarvis rămâne commitul din `../THIRD-PARTY-NOTICES.md`, MIT;
licența SDK este distinctă. Bridge-ul Jarvis nu este executat.

## Modificări și suport

Se înlocuiește blocul operațional opțional cu instrucțiunea obligatorie din
`contract.mjs`. System-ul semantic al bazei și user-ul sunt identice byte cu
byte. Prima cerere nativă Anthropic solicită unealta prin
`tool_choice: {type:"tool",name:"mcp__vibelink_source__lookup_messages"}`.
Rundele următoare OMIT acest câmp, pentru a permite finalizarea.

DeepInfra documentează câmpul `tool_choice` la endpointul Anthropic, dar nu
garantează în acea referință modul numit pentru modelul exact Llama. SDK-ul
Anthropic instalat definește acest mod, dar `query` din Agent SDK nu expune
direct parametrul. Gardianul existent adaugă solicitarea explicit în corpul
upstream; nu pretindem că este un parametru `query` suportat. Adaptarea este
verificată cu SDK și MCP reale, dar răspunsuri de provider FALSE, local.

**Compatibilitatea reală rămâne NECONFIRMATĂ.** Prima cerere a lotului aprobat
testează și acceptarea acestui mod, fără o probă suplimentară. O respingere
oprește lotul fără schimbarea cererii. Dacă modul este ignorat și vine direct
analiza, sesiunea nu îndeplinește condiția; nu este repetată. Nu trecem automat
la `auto`, la OpenAI transport sau la alt model. Acceptarea definiției uneltei
în proba anterioară nu dovedește forțarea sau un traseu real tool_result.

Surse oficiale pentru pregătire:

- https://docs.deepinfra.com/api-reference/chat-completions/anthropic-messages
- https://docs.deepinfra.com/api-reference/chat-completions/openai-chat-completions
- https://docs.deepinfra.com/chat/tool-calling
- https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo/api

## Ce înseamnă condiția îndeplinită

1. Providerul emite un `tool_use` structurat pentru unealta permisă.
2. MCP execută efectiv lectura și returnează mesajele originale eligibile.
3. Un `tool_result` identic apare într-o cerere ulterioară trimisă providerului.
4. Providerul acceptă acea cerere și generează ulterior finalul.

Uniunea mesajelor consultate cu succes ȘI trimise înapoi trebuie să conțină B
și A când există. Ordinea, autorii și textul se verifică față de prefixul
aplicației, nu față de gold. Modelul alege istoricul suplimentar; necesitatea,
relevanța și folosirea corectă a acestuia sunt evaluate separat, semantic.
Urma tehnică nu dovedește singură cum a raționat modelul.

«Am verificat» nu este apel. Un `tool_use` scris doar în text nu este executat
sau convertit automat. O eroare de unealtă nu este o lectură reușită. O analiză
directă rămâne salvată și poate fi descrisă separat, dar nu primește credit de
analiză CU consultare. În schimb, o analiză semantic greșită care a consultat
sursa NU este exclusă din comparație.

## Limite

Aceleași6 ținte,3RO+3EN,36 celule și două repere istorice deja salvate. Maximum
3 generații pe sesiune INCLUSIV finalul,18 apeluri totale,2 execuții locale ale
uneltei/sesiune și aceeași limită anterioară de un tool_use pe generație. Cererile
paralele rămân eșecuri de protocol, fără reunire sau execuție tacită. Niciun
retry de transport, nudge corectiv sau fallback. Modelul
poate face un al doilea apel de unealtă în aceleași3 runde, fără turnuri
suplimentare injectate de program. Un apel de unealtă în runda3 e salvat, dar
nu se execută și nu declanșează runda4.

Doar prefixul țintei este disponibil uneltei. Nu există acces la alte
conversații, viitor, gold, fișiere personale sau rețea. Se păstrează toate
limitele anterioare: output2304,răspuns1MiB,rezultat unealtă8192bytes,
headere360s/body30s/salvare10s,total410s/generație,1260s/sesiune,7580s/lot.
Nu se trunchiază și nu se măresc automat limitele. Secretul real există numai
în backend; SDK-ul primește un token local. Acestea sunt limite de rutare și
permisiuni, nu o promisiune de sandbox OS perfect pentru procesele aceluiași
utilizator Windows.

## Integritate, buget și comparație

`run.mjs` fără argumente verifică numai statusul/integritatea. `--prepare`
îngheață datele după `--offline-check`; niciuna nu citește cheia sau execută
inferență. `--paid-qa` cere hashul exact și noul plafon aprobat explicit.
Încercarea este consumată o singură dată. Nu relansa comanda după o oprire.

Rezerva păstrează plafonul conservator anterior2599976microUSD și adaugă
costul tuturor18 generațiilor. Se folosesc tariful standard0,10USD/M input și
0,32USD/M output,guard bytesJSON+4096 și marja1,25. Guardul NU este tokenizare
măsurată. Corpurile2/3 sunt adaptive și se salvează/hashază înainte de trimitere;
nu pretindem că hashurile lor pot fi cunoscute înainte de răspuns.

Relectura folosește unitățile și criteriile existente. Se raportează separat
planul36, textul brut disponibil, condiția îndeplinită și celulele eligibile
comune. Lipsurile nu devin abțineri. Concluzia, explicația, dovezile, atribuirea,
cronologia, citarea, afirmațiile nejustificate, omisiunile și comportamentele
importante rămân indicatori separați. Referințele/disputa sunt păstrate.
Nu selectăm retrospectiv câte un braț pe centru. Nu dăm credit semantic pentru
folosirea uneltei și nu transformăm exemplele cunoscute în test de produs.

Reciprocitatea/Ritmul păstrează observațiile locale existente, cu timpi
sintetici expliciți, în afara celor36 judecăți. Nu există formulă Analytics nouă.
