# VibeLink Premium — Sandbox securizat și plan Live separat

Stare la 6 septembrie 2026: catalogul Stripe Sandbox, Checkout, Portal, webhook-ul și sincronizarea Firebase au fost configurate, publicate și testate end-to-end fără bani reali. Planurile de test sunt lunar (`price_1UCOPuLpZ6u7FotKaZwtctXD`) și anual (`price_1UCOSSLpZ6u7FotKtmCujAsd`). Backendul rămâne exclusiv Sandbox; cheile și evenimentele Live sunt respinse. Accesul la Checkout Sandbox este restricționat la administratori, conturi cu claim-ul `billingSandboxTester`, documente aprobate server-side sau conturile care au participat deja la testarea de dinaintea restricției.

## Ce este implementat

- Premium: un singur produs, 19,99 RON/lună sau 199,99 RON/an, cu experiență fără reclame. Economia anuală este aproximativ 16,63%, rotunjită la 17%.
- Navigație Premium ↔ Current Subscription ↔ Manage Subscription, inclusiv revenirea din Stripe și cele cinci destinații în Search.
- Premium are două carduri egale și independente, iar fiecare dintre cele patru destinații de facturare are o structură proprie: rezumat de abonament, card mascat, registru de tranzacții cu scroll intern și controlul reînnoirii. Toate folosesc același controller de stare, ascultători Firestore și resetare la schimbarea contului. Sunt reprezentate stările Free, încărcare, activ, plată în așteptare/eșuată, anulare programată, expirare și eroare.
- Checkout și Customer Portal sunt callable functions autentificate, cu App Check. Prețurile se aleg pe server și se verifică suma, moneda, intervalul și modul de test.
- Blocare per cont, chei Stripe de idempotency și reutilizarea Checkout-ului deschis. Un abonament existent, inclusiv cu plată restantă, blochează alt abonament.
- Webhook verificat pe `req.rawBody`. Numai webhook-ul scrie entitlement; parametrul `billing_return` doar navighează. Procesarea recitește starea Stripe curentă și scrie atomic un marker de eveniment, astfel încât evenimentele întârziate sau repetate să nu reactiveze o stare veche.
- Payment Methods arată doar marca, ultimele patru cifre și expirarea metodei implicite. Istoricul afișează ultimele 50 de facturi/rambursări sincronizate; arhiva mai veche este în portal.
- `charge.dispute.created` și `radar.early_fraud_warning.created` suspendă imediat beneficiile Premium, opresc abonamentul și blochează un Checkout nou. `charge.dispute.closed` păstrează blocarea dacă disputa este pierdută și o ridică dacă este câștigată. Evenimentele de risc sunt păstrate într-o colecție server-only.
- Reclamele așteaptă confirmarea serverului pentru entitlement și sunt eliminate când apare `adFree`. Dacă citirea billing eșuează, reclamele rămân blocate.
- Solicitarea ștergerii contului expiră sesiunile Checkout deschise și oprește reînnoirea. Ștergerea definitivă anulează orice abonament rămas înainte de eliminarea datelor/Auth. Eșecul Stripe oprește ștergerea, pentru retry. Anularea solicitării de ștergere permite din nou administrarea billing, fără reînnoire automată.
- Dezactivarea temporară avertizează că abonamentul continuă.

## Limita intenționată a acestei versiuni

`BILLING_SANDBOX_ENABLED` este `false` implicit și este `true` numai în configurația proiectului actual de test. Chiar activat, un cont public nou nu poate deschide Checkout fără autorizarea server-side. Backendul acceptă exclusiv `sk_test_…` și evenimente cu `livemode: false`. Schimbarea cheii cu una live este respinsă.

Schema separată pentru viitorul mediu Live este definită în `functions/billing.environments.js`: secrete, prețuri, endpoint și colecții cu nume distincte. `LIVE_BILLING_CODE_ENABLED=false` este o blocare explicită de release. Valorile Live nu există încă și nu sunt inventate sau copiate din Sandbox.

## Configurare pentru testarea reală în Sandbox

Folosește preferabil un proiect Firebase de staging separat. Nu amesteca entitlements de test cu utilizatori comerciali.

1. Creează un Stripe Sandbox și produsul **VibeLink Premium**. Adaugă două prețuri recurente RON: 1999 bani lunar și 19999 bani anual, ambele cu interval count 1. Configurează prețurile pe același produs.
2. Configurează Stripe Customer Portal în Sandbox: metode de plată și facturi, schimbarea între cele două prețuri, anulare la sfârșitul perioadei și reluarea anulării programate. Stabilește și verifică politica de proratare în portal.
3. Configurează exclusiv prin Firebase Secret Manager:

   ```powershell
   firebase functions:secrets:set STRIPE_SECRET_KEY --project <staging-project-id>
   firebase functions:secrets:set STRIPE_WEBHOOK_SECRET --project <staging-project-id>
   ```

   Introdu valorile în prompturile CLI. Nu le trimite în conversație și nu le salva în fișiere frontend sau Git. Pentru emulator se pot utiliza secrete locale ignorate de Git, conform fluxului Firebase.

4. Configurează parametrii neconfidențiali pentru proiectul de staging:

   ```dotenv
   BILLING_SANDBOX_ENABLED=true
   BILLING_APP_ORIGIN=https://<staging-project-id>.web.app
   STRIPE_MONTHLY_PRICE_ID=price_1UCOPuLpZ6u7FotKaZwtctXD
   STRIPE_ANNUAL_PRICE_ID=price_1UCOSSLpZ6u7FotKtmCujAsd
   ```

   Identificatorii de preț sunt deja valorile implicite din cod și nu sunt secrete; parametrii de mediu îi pot suprascrie pentru un proiect de staging separat. `BILLING_APP_ORIGIN` nu trebuie să conțină cale, query sau fragment. Clientul Firebase existent trebuie configurat pentru același proiect de staging. App Check trebuie să accepte domeniul respectiv.

5. Publică în staging regulile Firestore, frontendul și funcțiile `getBillingConfiguration`, `createCheckoutSession`, `createBillingPortalSession`, `billingWebhook`, plus funcțiile de ștergere actualizate. Funcțiile de ștergere declară acum dependența de `STRIPE_SECRET_KEY`, inclusiv dacă billing este dezactivat; pregătește secretul înainte de orice deploy al acestor funcții.
6. Creează endpoint-ul Stripe pentru URL-ul HTTPS al funcției `billingWebhook` returnat de Firebase. Configurează versiunea API compatibilă cu SDK-ul fixat în `functions/package-lock.json`. Folosește secretul de semnare al acelui endpoint, nu pe cel al unui endpoint diferit sau al CLI-ului.
După publicarea funcțiilor, setează `BILLING_BACKEND_DEPLOYED=true` în `frontend/billing/billing.config.js` și publică frontendul. Valoarea implicită false evită apelurile către un backend încă nepublicat.

7. Selectează toate cele 16 evenimente din `EVENTS` în `functions/billing.webhook.js`: Checkout completed/expired, subscription created/updated/deleted, invoice paid/payment_failed/payment_action_required/updated, payment_method attached/detached, customer updated, charge refunded, charge dispute created/closed și Radar early fraud warning created.

## Verificări obligatorii în staging înainte de lansare

- Checkout lunar/anual, anularea Checkout-ului, refuz de card, autentificare 3DS și două apăsări simultane.
- Plata apare prin webhook, inclusiv dacă utilizatorul nu revine în aplicație. Parametrul de succes introdus manual nu activează Premium.
- Reînnoire, plată eșuată, recuperarea plății, schimbare de plan, anulare la termen și reluare, folosind Test Clocks unde sunt aplicabile.
- Webhook duplicat, semnătură greșită, eveniment vechi, întrerupere după cererea Stripe și retry Firebase. Verifică răspunsurile 5xx și redelivery.
- Actualizarea cardului implicit, facturi, rambursare parțială/integrală. Rambursările sunt înregistrate separat; rambursarea nu anulează automat abonamentul.
- Regulile Firestore în emulator: proprietarul activ poate citi, alt cont nu poate citi, niciun client nu poate scrie, colecțiile interne nu pot fi accesate.
- Schimbare de cont și sign-out în timpul Checkout/Portal; oprirea reclamelor după entitlement; eroarea de citire nu permite reclame.
- Ștergere cerută în timpul Checkout, eșec Stripe, anularea solicitării, ștergere definitivă și evenimente Stripe întârziate după ștergere.

## Date și retenție

| Colecție | Acces client | Scop |
| --- | --- | --- |
| `billing_accounts/{uid}` | Niciunul | Customer ID, sesiune/idempotency, blocare și starea ștergerii |
| `billing_sandbox_testers/{uid}` | Niciunul | Allowlist server-side pentru conturile care pot deschide Checkout Sandbox |
| `subscription_entitlements/{uid}` | Citire doar pentru proprietarul activ | Stare, perioadă, adFree, metodă de plată mascată |
| `billing_transactions/{uid}/items/{id}` | Citire doar pentru proprietarul activ | Facturi/rambursări și linkuri Stripe validate |
| `billing_webhook_events/{eventId}` | Niciunul | Marker de procesare idempotentă |
| `billing_risk_events/{uid}/items/{eventId}` | Niciunul | Audit server-only pentru dispute și avertizări de fraudă |

Entitlement-ul se șterge la eliminarea definitivă a contului; webhook-urile ulterioare nu îl recreează. Mapping-ul Stripe și înregistrările financiare nu intră în ștergerea generică a datelor. Pentru lansare trebuie stabilită cu contabilul/juristul politica exactă de retenție, minimizare și acces, apoi implementat termenul de purjare potrivit. Această versiune nu presupune un termen legal universal și nu are purjare automată a înregistrărilor financiare.

## Referința exactă pentru forma de organizare

[Stripe Services Agreement — Romania, General Terms, §1.1 Eligibility](https://stripe.com/legal/ssa/ro#general-terms) spune că pot aplica afacerile, inclusiv sole proprietors, și organizațiile nonprofit din România. §1.3 tratează răspunderea sole proprietor; §4.4 pune în sarcina comerciantului determinarea și gestionarea taxelor.

Așadar, „persoană fizică” simplă nu trebuie confundată cu o activitate economică autorizată. Pentru VibeLink, alegerea practică între PFA și SRL și obligațiile de facturare/TVA se stabilesc cu un contabil, iar eligibilitatea exactă se confirmă la onboarding Stripe. Nu este doar un contract generic încheiat pe numele unei persoane.

Documentație tehnică: [Subscriptions and webhooks](https://docs.stripe.com/billing/subscriptions/webhooks), [Checkout Session creation](https://docs.stripe.com/api/checkout/sessions/create), [Customer Portal](https://docs.stripe.com/customer-management/integrate-customer-portal), [Subscription object](https://docs.stripe.com/api/subscriptions/object).

## Verificare locală

```powershell
cd functions
npm test
```

Pentru previzualizare UI cu date exclusiv sintetice, din rădăcina proiectului:

```powershell
node tools/qa/billing-preview.server.mjs
```

Deschide `http://127.0.0.1:4182`. Parametrii `screen` și `state` permit verificarea paginilor și stărilor `free`, `active`, `scheduled`, `past_due`, `loading`, `error`. Serverul local înlocuiește exclusiv clientul billing pentru previzualizare; nu face apeluri de plată.

Rezultatul verificării locale: 288 de teste trecute, inclusiv 23 de teste billing. Previzualizările Free/Premium, anulare programată, card mascat, istoric și eroare au fost inspectate în browser; Premium și Payment Methods au fost verificate și la 390 px, fără overflow orizontal. Verificarea folosește date sintetice, fără conturi sau plăți reale.
