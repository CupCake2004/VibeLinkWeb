# Sinapsa — audit cloud read-only, 19 noiembrie 2026

Verificare la 19:48:50, ora București, cu identitatea Firebase CLI deja configurată.
Numai GET-uri de metadate. Niciun mesaj, pachet criptat, cheie sau secret citit;
niciun callable invocat, nicio schimbare de acces, inferență sau deploy.

## Sursa pentru 3/3

`getConversationAnalysisPageV2` este `ACTIVE` în cloud, în `us-central1`.
La finalizare, `closeRoom` scrie atomic în `conversation_memberships/{uid}/analysis_sources/{roomId}`
câte un receipt per participant, cu `roomId`, `status='ended'`, `endedAtMs` și
numărători, plus generația istoricului în `analysis_meta/index`. Ambele conturi
QA au **16 recepții distincte conforme** (generația 16, fără pagină următoare),
dintre care **14 cu mesaje confirmate**, inclusiv recepția cu 12 mesaje a camerei
pilotului. Aceasta confirmă că sursa există în cloud, nu că toate cele 16 camere
sunt eligibile pentru indicatori. Două încheieri pe cont au zero mesaje.

Callable-ul din repo leagă UID-ul de token, cere App Check, aplică accesul V2
și verifică autorizarea E2EE aplicabilă. GET-ul administrativ confirmă doar
metadatele și datele, nu executarea cu Auth/App Check din browser. Încărcătorul
Analytics validează paginile și deduplică după cameră, apoi returnează numai
agregatele de acoperire; pierde ID-urile necesare pentru legarea de rezumatele
locale. Traseul de citire este încă sub opțiunea pilotului local, nu deschis
în ruta normală de producție.

**Pas minim:** păstrează lanțul de citire existent și proiectează din el trei
ID-uri distincte, eligibile, încheiate, pentru contul autentificat, în ordine
deterministă compatibilă cu emulatorul. Propunere de filtru minim: cel puțin un
mesaj confirmat; dacă eligibilitatea cere și E2EE, pagina actuală nu proiectează
`encryptionMode` — eligibilitatea trebuie stabilită de server, nu ghicită în client.
Leagă ID-urile de rezumatele locale criptate ale aceluiași cont și reutilizează
`projectAccountAnalysis` + Sinapsa. Reciprocitatea are nevoie de numărătorile
de ture; Ritmul are nevoie de intervalele comparabile, al căror opt-in este
încă numai în emulator. Rezumatele istorice cu simple mediane nu pot fi
reconstituite din transcriptul șters sau prin media medianelor. Un rezultat
local lipsă nu reduce progresul confirmat de server și rămâne indisponibil.

## P1: pachetul istoric nu mai poate fi recuperat autorizat

Jobul era `complete`, **12/12** cereri trimise, fără anulare. Fereastra de
livrare s-a închis la **18.11.2026, 00:08:23**, iar aprobarea camerei a expirat
la **17.11.2026, 23:59:58**, ora București. `enabled=true` în documentul de
control nu prelungește perioada. Nu am invocat `status` pentru recuperare și
nu am descărcat pachetul. Proba istorică a confirmat afișarea pentru P2, nu
decriptarea și redeschiderea la P1. Expirarea accesului nu dovedește ștergerea.

În emulator sunt verificate separat `0/3 → 3/3`, recepția și decriptarea
rezultatului personal pentru ambii participanți, reloadul și ștergerea
transcriptului. În cloud, validarea cu clientul autentificat și dovada de
livrare P1 rămân deschise. Cele șase centre semantice au în continuare nevoie
de verdicte tipizate și validate pe cazuri noi; nici parserul v3, nici acest
audit nu furnizează scoruri. Datele fictive rămân în demo și QA.
