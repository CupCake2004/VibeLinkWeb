# E2EE/Firebase — progres local, 12 octombrie 2026

Acest pas **nu activează chatul E2EE** și nu schimbă ruta normală V2. Nu s-a
făcut deploy. Modelul semantic Qwen și cele opt scoruri rămân pilot local,
respectiv neutre, până la validarea RO/EN pe date adnotate independente.

## Implementat în acest pas

- `conversation_e2ee_accounts/{uid}` păstrează numai identitatea publică,
  metadatele dispozitivului unic și prekey-urile publice. Cheile private rămân
  exclusiv în browser. Cheile semnate sunt verificate cu SDK-ul fixat la
  `@open-e2ee/signal-protocol-sdk@10.1.0`; cheia publică de identitate nu
  poate fi înlocuită silențios. Prekey-urile de unică folosință sunt consumate
  atomic în tranzacție, cu rezervă last-resort KEM.
- `conversation_sessions/{roomId}/e2ee_envelopes` primește numai plicuri
  opace pentru cei doi membri ai camerei `e2ee-v1`, de la dispozitive
  înregistrate, cu limită de mărime/rată, ID idempotent și confirmare de
  primire de către destinatar. Firestore Rules permit citirea doar de către
  destinatar și interzic scrierea directă de către client.
- Nouă funcții callable pentru potrivire, chei și livrare cer Firebase Auth, App Check,
  grantul V2 existent **și** un grant separat, server-owned și expiring în
  `conversation_e2ee_pilots/{uid}`. Pentru operații către un partener se
  verifică și grantul lui. Nu există granturi create automat.
- Potrivirea E2EE are o coadă diferită de potrivirea plaintext. Serverul
  verifică ambele granturi și dispozitivele cu prekey-uri semnate active
  înainte să creeze camera `encryptionMode=e2ee-v1`; o cerere normală nu poate
  alege acest mod din payload. Coada este inclusă în export/ștergere.
- Ruta veche refuză mesaje, editări, jocuri și prompturi în camerele marcate
  E2EE. Proiecția camerei indică explicit `encryptionMode`, iar UI-ul local
  nu deschide o cameră E2EE cu controlerul de text în clar. Firestore Rules
  ascund mesajele și jocurile plaintext chiar dacă ar apărea accidental într-o
  astfel de cameră; citirea lor în camerele vechi rămâne permisă participanților.
- Exportul contului include cheile **publice**, plicurile proprii și
  confirmările proprii; ștergerea contului include registrul E2EE și grantul
  pilot. Ștergerea unei sesiuni comune șterge și subcolecțiile ei criptate.

## Probe efectuate

- Suita funcțiilor: **539/539** teste trecute.
- Emulator Firestore `demo-vibelink`: **3/3 probe trecute**, rulate serial
  deoarece proba de reguli golește emulatorul. Au acoperit potrivirea E2EE,
  regulile destinatarului, consumarea atomică a prekey-urilor, livrarea
  idempotentă și confirmarea unui plic. Erorile `PERMISSION_DENIED` din proba
  negativă sunt intenționate. Emulatorul a fost oprit după probă.
- `node --check` pentru fișierele server schimbate; verificare diff.
- `npm audit --omit=dev` a găsit 12 advisori în dependențele funcțiilor:
  **1 critic, 4 ridicate, 7 moderate**. Pachetele critice/ridicate sunt
  `proxy-addr`, `@fastify/busboy`, `@grpc/grpc-js`, `brace-expansion` și
  `nodemailer`. Actualizarea lor trebuie izolată și retestată; acest pas nu a
  rulat `npm audit fix`. Niciun advisory afișat pentru SDK-ul E2EE nu
  înseamnă audit criptografic independent.

## Porți rămase înainte de activare/deploy

1. Adaptor complet browser ↔ relay pentru SDK, criptare/decriptare reală,
   atașarea camerei la conținutul autentificat, verificarea schimbării
   identității, pierderea stocării locale, reconectare și replay. În prezent
   `e2eePilot=1` rămâne blocat la local-key preflight.
2. Curățarea efectivă a plicurilor neconfirmate și a receipt-urilor după
   retenția decisă; câmpul `expiresAtMs` singur **nu** este o politică TTL
   configurată în Firestore. Politica de recuperare și rotație a dispozitivului
   este încă nedefinită.
3. Jocurile și răspunsurile ascunse trebuie reproiectate pentru E2EE înainte
   de a fi disponibile în camerele criptate. Acum sunt blocate acolo.
4. Test end-to-end cu două conturi pe emulator și apoi pe pilot real, teste
   negative App Check, audit independent al bibliotecii și al integrării,
   revizuire CSP/origine/supply-chain.
5. Pentru semantică: set RO/EN adnotat independent, evaluare oarbă pe fiecare
   limbă și dimensiune, calibrare a incertitudinii, apoi decizie explicită
   privind afișarea scorurilor. Embeddings sau trecerea testelor sintetice nu
   reprezintă această validare.
6. Remedierea advisoriilor de dependențe înainte de deploy, cu teste pentru
   e-mail, Auth/App Check, funcțiile V2 și regulile de date.

Nu se poate numi criptare cap-la-cap funcțională doar pe baza backendului de
mai sus. Firebase nu primește chei private în acest flux, dar V2-ul normal
încă folosește mesaje plaintext și **nu** trebuie etichetat E2EE.
