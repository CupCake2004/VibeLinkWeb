# VibeLink — pașii până la lansare

Actualizat: 6 septembrie 2026. Stripe Sandbox este configurat și testat; acest document separă mediul de test de activarea comercială Live. Nu reprezintă un audit complet al aplicației.

## 1. Ce trebuie să furnizeze proprietarul

- Acces la un cont Stripe cu Sandbox. Crearea contului, acceptarea condițiilor și verificarea identității se finalizează de proprietar.
- Alegerea formei de organizare cu contabilul: PFA/SRL sau altă formă eligibilă. Confirmă obligațiile de facturare, TVA și raportare pentru modelul de vânzare și țările vizate.
- Datele comerciale finale: denumire, adresă, identificatori fiscali, contact de suport și cont de încasare pentru onboarding Stripe live.
- Politica de anulare/rambursare și tratamentul schimbării de plan: când se aplică schimbarea și dacă se calculează diferențe de preț.
- Domeniul final, dacă se dorește unul propriu. În prezent aplicația folosește `vibelink3-888ba.web.app`.

Referință pentru eligibilitate: [Stripe România §1.1](https://stripe.com/legal/ssa/ro). „Sole proprietor” nu înseamnă că orice persoană fizică neautorizată poate încasa comercial.

## 2. Cele două secrete Stripe necesare

| Nume Firebase Secret Manager | De unde vine | Unde este folosit |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | Stripe Sandbox → API keys, cheia secretă `sk_test_…` | Checkout, Portal, sincronizare și oprirea abonamentelor la ștergere |
| `STRIPE_WEBHOOK_SECRET` | Endpoint-ul webhook din Stripe, signing secret `whsec_…` | Verificarea autenticității evenimentelor trimise către `billingWebhook` |

Cheia publicabilă `pk_test_…` nu este necesară pentru fluxul actual: browserul primește URL-ul Checkout găzduit, fără Stripe.js și fără formular local de card.

Valorile se introduc direct în prompturile Firebase CLI, nu în conversație:

```powershell
npx --yes firebase-tools functions:secrets:set STRIPE_SECRET_KEY --project vibelink3-888ba
npx --yes firebase-tools functions:secrets:set STRIPE_WEBHOOK_SECRET --project vibelink3-888ba
```

Nu folosi `functions:secrets:access` pentru verificare. Nu crea o cheie falsă pentru a trece deploy-ul. Secretul webhook este specific endpoint-ului: cel primit de la `stripe listen` este pentru listenerul CLI.

Surse: [Stripe API keys](https://docs.stripe.com/keys), [Stripe webhooks](https://docs.stripe.com/webhooks), [Firebase secrets](https://firebase.google.com/docs/functions/config-env#secret_parameters).

## 3. Ce conectăm în Sandbox

1. Un produs **VibeLink Premium**, două prețuri recurente RON: **19,99/lună** și **199,99/an**.
2. Copiem ID-urile `price_…` în `STRIPE_MONTHLY_PRICE_ID` și `STRIPE_ANNUAL_PRICE_ID`. Aceste ID-uri sunt configurație, nu secrete.
3. Setăm `BILLING_APP_ORIGIN` la originea HTTPS a mediului ales. Preferăm staging separat înainte de utilizatori comerciali.
4. Configurăm Customer Portal: actualizare plată, facturi, schimbare lunar/anual, anulare la finalul perioadei și reluare. Stabilim proratarea.
5. Configurăm endpoint-ul Stripe `https://us-central1-vibelink3-888ba.cloudfunctions.net/billingWebhook` pentru proiectul actual; confirmăm URL-ul după deploy. Copiem signing secret în Firebase. Crearea endpoint-ului poate preceda deploy-ul; livrarea se verifică după publicarea funcției.
6. Publicăm funcțiile getBillingConfiguration/Checkout/Portal/Webhook și funcțiile de ștergere actualizate, apoi verificăm livrarea webhook-urilor. După succes, setăm `BILLING_BACKEND_DEPLOYED=true` în `frontend/billing/billing.config.js` și publicăm frontendul. Până atunci, acesta afișează Coming soon fără apeluri la funcții inexistente.
7. Activăm `BILLING_SANDBOX_ENABLED=true` numai în mediul de test ales, facem redeploy și testăm cu carduri Stripe de test. Codul actual respinge cheile și evenimentele live.

Lista evenimentelor și configurația completă sunt în [billing-integration.md](billing-integration.md).

## 4. Verificări înainte de plăți reale

- Flux complet cu un utilizator autentic: lunar, anual, card refuzat, 3DS, revenire din Checkout și închiderea ferestrei înainte de revenire.
- Reînnoire, plată restantă și recuperare, anulare la termen, reluare, schimbare plan și rambursări.
- Evenimente repetate/întârziate și întreruperi: fără abonamente duplicate și fără activare din URL.
- Metoda de plată și factura apar pentru proprietarul corect. Alt cont nu poate citi sau modifica billing.
- Ștergerea și dezactivarea contului funcționează conform mesajelor afișate, inclusiv dacă Stripe este temporar indisponibil.
- Eliminarea reclamelor se verifică pe un abonament confirmat; o eroare de citire nu generează reclame.
- Politică finală de retenție a facturilor și datelor de billing, plus implementarea purjării la termen. Nu există încă purjare automată a înregistrărilor financiare.
- Texte comerciale și juridice finale: preț, periodicitate, taxe, reînnoire, anulare, rambursare, datele comerciantului, termeni și confidențialitate. Verificare de specialitate înainte de publicare comercială.
- Verificare lingvistică EN/RO: noile ecrane billing au momentan texte proprii în engleză; traducerea completă trebuie finalizată înainte de lansarea în română.
- Alertare operațională pentru webhook-uri eșuate, erori Cloud Functions, cheltuieli și procedură de reconciliere/suport.

## 5. Restul aplicației înainte de lansare publică

- AdSense: aprobarea site-ului, mesajul de consimțământ publicat și verificat, politicile finale Privacy/Cookies și moderarea conținutului. Indicatorii de activare rămân opriți până la îndeplinirea condițiilor. Vezi [adsense-integration.md](adsense-integration.md).
- Feed: verificarea strictă a proprietății postărilor/comentariilor și a operațiunilor permise de Firestore; documentația existentă semnalează reguli permisive care necesită întărire înainte de acces public larg.
- Firebase: testarea regulilor în emulator, verificarea App Check pe domeniul final, autentificare/recuperare cont, e-mailuri și fluxurile de ștergere/export.
- Test pe mobil și desktop al navigației, accesibilității, stărilor offline și al mesajelor de eroare.
- Revizuirea dependențelor și a vulnerabilităților raportate de npm, backup/recovery, jurnale și bugete. Nu aplicăm automat schimbări majore de pachete fără verificare.

## 6. Activarea comercială, ultima etapă

Schema separată test/live este pregătită în `functions/billing.environments.js`, cu nume distincte pentru secrete, parametri, endpointuri și colecții. După onboarding-ul fiscal/comercial trebuie create valorile reale, configurate portalul și endpointul Live, conectată schema la funcțiile Live, rulat testul comercial controlat și abia apoi schimbat `LIVE_BILLING_CODE_ENABLED`. Simpla înlocuire a `sk_test_…` cu `sk_live_…` nu funcționează și nu constituie lansare completă.

După fiecare implementare: teste relevante → deploy al componentelor pregătite → verificare online → raport cu ce este publicat și ce mai rămâne de făcut.

## Deploy confirmat

Hosting, regulile Firestore și funcțiile Sandbox au fost publicate și testate end-to-end pe 6 septembrie 2026. Restricția testerilor și procesarea automată a disputelor/avertizărilor de fraudă sunt publicate; endpointul HTTP răspunde corect cu 405 la GET și 400 la un POST fără semnătură. Activarea Live rămâne blocată de valorile comerciale și secretele Live lipsă.
