# Time Bank și streak — implementare locală, 2026-10-07

## Actualizare locală 2026-10-10 — regula proprietarului (înlocuiește debitarea descrisă mai jos)

- Fiecare conversație primește gratuit durata aleasă la pornire: 15, 30 sau 45 minute, indiferent de câte conversații pornește utilizatorul. Căutarea și durata inițială nu consumă Time Bank.
- Cele 30 minute inițiale din Time Bank sunt credit pentru prelungiri. Inițiatorul poate cere un număr întreg de minute până la soldul său disponibil; partenerul trebuie să accepte în timpul conversației. Abia acceptarea prelungește ora de final și retrage provizoriu minutele din contul inițiatorului. La încheiere, serviciul păstrează numai minutele suplimentare efectiv folosite și returnează restul; refuzul, anularea și cererea expirată nu retrag minute.
- Portofelele V1 cu minute consumate pentru durata inițială sunt migrate idempotent la schema 2; `spentMinutes` V1 revine în `availableMinutes`, fără a importa soldul legacy editabil din Home. Rezervările V1 încă active sunt returnate la ieșirea din coadă sau la închiderea camerei.
- `Descoperă-mă` permite două ghiciri fără indiciu. Primul răspuns greșit nu dezvăluie răspunsul corect; a doua încercare este imediată.
- Testele unitare acoperă inclusiv acceptarea concurentă, returul minutelor nefolosite și prelungiri plătite alternativ de cei doi parteneri. Testul real cu două conturi pentru noua politică rămâne de făcut. V2 rămâne limitat la pilot; nu a fost activat global și nu s-a publicat acest batch.

## Verificare 2026-10-11

Java 25 LTS a fost găsit la `C:\Program Files\Java\jdk-25.0.4.1`. Cu acest JDK în PATH-ul procesului, emulatorul Firestore pe `demo-vibelink` a trecut 7/7 teste. Testul integrat include acum o cerere de 10 minute, acceptarea de către partener, debitarea inițiatorului și restituirea integrală când conversația se încheie înainte de folosirea prelungirii. `npm test` trece 514/514. Blocajul Java consemnat mai sus nu mai este actual; rămân testul real cu două conturi pentru această politică și App Check înainte de publicare/activare.

Restul documentului consemnează implementarea istorică din 7 octombrie și nu mai descrie politica actuală de debitare.

## Regulă implementată în Conversation V2

- Soldul V2 este `conversation_wallets/{uid}`, scris numai de serviciul autentificat. Pornește cu 30 minute pentru un utilizator fără portofel V2; **nu importă automat** câmpul vechi `home.timeBank`, care este editabil de client.
- O căutare rezervă 15/30/45 minute numai dacă soldul disponibil este suficient. Retry-ul cu același `requestId` nu rezervă încă o dată. Anularea sau expirarea căutării returnează integral rezerva.
- După potrivire, aceeași rezervă rămâne blocată. Închiderea camerei consumă timpul dintre începutul și sfârșitul confirmate de server, rotunjit în sus la minut (minim 1, maxim durata aleasă), iar restul se întoarce. Închiderea repetată nu debitează din nou.
- Jurnalul zilnic V2 acordă 5 minute o singură dată pe zi UTC, prin callable și receipt pe server. O completare deja înregistrată în Home în aceeași zi nu poate dubla recompensa.
- Streak-ul V2 se acordă o singură dată pe zi UTC după o conversație încheiată cu cel puțin un mesaj text de la fiecare participant, sau când o cameră activă atinge 5 minute. O singură replică ori jurnalul nu acordă streak. Zilele consecutive cresc numărul; o pauză îl repornește la 1.
- Regulile Firestore permit proprietarului să citească portofelul și receipts, dar interzic orice scriere de pe client. Datele noi sunt incluse în exportul și ștergerea contului.

## Interfață și compatibilitate

- Când cutover-ul V2 va fi activat, Home și selectorul de durată citesc soldul serverului; opțiunile peste sold sunt dezactivate. Jurnalul va folosi callable-ul nou. Acum `CHAT_V2_UI_ENABLED=false`, deci chatul și Time Bank-ul legacy rămân calea vizibilă.
- În legacy, jurnalul nu mai poate declanșa streak. O conversație cu mesaje text în ambele sensuri îl poate declanșa la încheiere, iar o cameră activă îl poate declanșa după 5 minute. Această cale rămâne **client-editabilă** și nu este considerată dovadă autoritară pentru V2.

## Înainte de activarea V2

1. Stabiliți politica de migrare/reconciliere pentru minutele câștigate în `home.timeBank`. Copierea automată ar permite importul unui sold editat de client. Nu am făcut-o.
2. Finalizați acceptanța cu două conturi pe V2, App Check, Time Bank și potrivire. Testul real anterior a folosit chatul legacy.
3. Păstrați evaluatorul contextual și scorurile dezactivate până la validarea separată RO/EN. Acest patch nu schimbă `CONVERSATION_V2_ENABLED`, `CHAT_V2_UI_ENABLED` ori `ANALYSIS_SOURCE_ENABLED`.

Nu există deploy pentru acest batch local.

Verificare locală: `npm test` — 489/489; Firestore Emulator — 4/4, rulate
secvențial deoarece testul regulilor golește baza emulatorului. `git diff --check`
nu a găsit erori de whitespace.
