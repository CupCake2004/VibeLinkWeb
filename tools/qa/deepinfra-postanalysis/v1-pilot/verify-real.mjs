// Relevant offline checks only; report preparation is not test execution in cloud.
import {spawnSync} from 'node:child_process';import {readFile,writeFile} from 'node:fs/promises';import {join} from 'node:path';
import {OUT,verifyPrepared} from './prepare-real.mjs';
const tests=['tools/qa/deepinfra-postanalysis/v1-main/test.mjs','tools/qa/deepinfra-postanalysis/v1-browser/test.mjs','tools/qa/deepinfra-postanalysis/v1-local/test.mjs','tools/qa/deepinfra-postanalysis/test-runtime-contract.mjs','functions/test/deepinfra_postanalysis.test.mjs','tools/qa/deepinfra-postanalysis/test.mjs','tools/qa/deepinfra-postanalysis/test-full-eight-parser-v3.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/test.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/test-ops.mjs'];
const m=await verifyPrepared(),p=spawnSync(process.execPath,['--test','--test-reporter=spec',...tests],{encoding:'utf8',windowsHide:true});await writeFile(join(OUT,'offline-tests.txt'),p.stdout+p.stderr);if(p.status!==0)throw Error('offline-verification-failed');
const n=Number(p.stdout.match(/tests (\d+)/)?.[1]);if(n!==143)throw Error('unexpected-tests-count');
const browser=JSON.parse(await readFile(join(OUT,'browser-component/checks.json'))),emulator=JSON.parse(await readFile(join(OUT,'emulator-regression/browser-checks.json')));if(browser.status!=='passed'||emulator.status!=='passed')throw Error('browser-regression-not-passed');
const cloud=JSON.parse(await readFile(join(OUT,'cloud-readonly-before-activation.json')));
const report={version:'direct-pilot-execution-preparation-verification-1',createdAt:new Date().toISOString(),manifestSha256:(await readFile(join(OUT,'manifest.sha256'),'utf8')).trim(),tests:n,pilotExecutionTests:33,operationsTests:4,priorRelevantTests:106,pilotComponentChecks:browser.checks.length,mainEmulatorChecks:emulator.checks.length,realCloudReadOnly:cloud,newPaidCalls:0,deployExecuted:false,grantsChanged:false,secretsChanged:false,cloudLedgerCreated:false,providerProbeRun:false,semanticsMeasured:false,cleanup:'Not yet applicable: no actual trial/job/relay was created. Owner-run cleanup phase is prepared; no preexisting data was deleted.',remainingPipelineGap:'analysis remains original per-contribution prose, organized by parser v3. No reliable typed semantic labels, automatic selection/synthesis or approved semantic indicator formula. QA annotations do not feed calculators.'};
await writeFile(join(OUT,'checks.json'),JSON.stringify(report,null,2));
await writeFile(join(OUT,'report.md'),`# Pilot direct — verificare de pregătire, nu probă cloud executată

**${n}/${n} teste offline și ${browser.checks.length+emulator.checks.length} controale browser trecute. Zero apeluri plătite, deploy, modificări de granturi/secrete sau activări cloud.**

## Corecții de execuție

1. Fereastră completă de 390 s + 10 s finalizare, verificată înaintea checkpointului, după commit și înainte de fetch. Jobul de 510 s include pregătirea; apelurile rămase se marchează netrimise, fără micșorarea timeoutului sau creșterea limitelor.
2. Jurnal durabil înaintea fiecărui dispatch, cu hash și rezervă. Fereastra trimitere–salvare rămâne incertă la întrerupere. După fiecare răspuns: usage/cost și ambele rezultate parțiale criptate. Răspunsurile brute complete, inclusiv cele invalide, rămân nemodificate în livrarea criptată a autorului țintei, nu în loguri/documente în clar.
3. Separare între complet, invalid, eșec tehnic, netrimis, incert și cost necunoscut. Niciunul nu devine abstain semantic. Recuperarea statusului nu creează job și nu retrimite. Un checkpoint parțial salvat în browser poate fi actualizat numai prin status, nu rămâne blocat ca rezultat final.

Testul de întrerupere a păstrat 1 rezultat primit, 1 cerere incertă și 10 netrimise; nu a făcut o nouă trimitere la recuperare. Testul ferestrei a păstrat primul rezultat și a oprit celelalte 11 ca netrimise. Timeoutul local nu este dovada anulării facturării furnizorului. Usage-ul produce cost estimat cunoscut la tariful fixat, nu factură confirmată.

## Configurație păstrată

${m.model}, profil ${m.profile}, schema minimală analysis, parametri ${JSON.stringify(m.settings)}, parser v3, B întreg cu prefix fără viitor. Prompturile/profilul și parserul au hashurile istorice neschimbate. Fără alte modele, anyOf, clasificatoare vechi, retry/fallback sau scor global. Calculatoarele structurale sunt neschimbate.

## Mediul real — read-only

Cele două conturi QA există în Auth și nu sunt disabled. Cele patru granturi există, dar sunt expirate. Configurația reCAPTCHA App Check există, dar sesiunea Auth și atestarea efectivă din browser nu sunt încă demonstrate. Noul callable, secretul DEEPINFRA_API_KEY, politica directă și registrul comun au răspuns 404. Acestea sunt blocaje reale; nu au fost create prin pregătire.

Auth/App Check/granturile/generația vor trebui să treacă efectiv în cele două apeluri de acord callable înaintea pornirii manuale. App Check nu este ocolit. Nu presupunem că simpla configurare sau testele cu stubs dovedesc cloudul.

## Artefact și buget pentru aprobare

Pachet izolat cu 23 fișiere, exportând numai postanalyseDirectQaPilot; nu trimitem functions/index.js al întregului worktree. Hashuri în manifest.json. Smoke testul local a încărcat numai exportul intenționat, fără rețea. Dependințele sunt fixate prin lockfile; instalarea și deploy-ul sunt numai după confirmarea proprietarului.

Registru local: 1.020.754 microUSD bază + 2.312.007 microUSD din 31 rezervări = 3.332.761 microUSD conservatori, fără goluri și fără eliberarea incertitudinilor. Registrul comun cloud nu există, deci crearea lui la același floor necesită aprobare explicită. Orice diferență găsită ulterior oprește activarea, nu este resetată.

La guard 16.384 și output 2.304, tarif standard 0,10/0,32 USD per milion și factor 1,25: 2.970 microUSD maximum per apel × 12 = **0,035640 USD** rezervă nouă. Plafon propus **3,368401 USD**. Costurile Firebase/build sunt separate și nu sunt declarate gratuite.

Job 510 s, apel 390 s, finalizare rezervată 10 s, callable 540 s, client 550 s. După aproximativ 110 s consumate nu mai există fereastra completă pentru următorul apel. Prin urmare un rezultat parțial este posibil și nu promitem toate cele 12.

## Execuție și închidere

Comenzile în ordine și toate acțiunile care cer aprobare sunt în tools/qa/deepinfra-postanalysis/v1-pilot/EXECUTION.md. Start-Pilot.ps1 are faze separate setup / activate / status / cleanup, fără lanț care pornește singur inferența. Prepararea este valabilă 24 h pentru activare; statusul și curățarea nu se blochează numai din cauza expirării bugetului pregătit.

După probă se salvează dovezile/relectura, se dezactivează politica, se elimină relay-ul, amprentele și cheile acordurilor; contabilitatea și tombstone-ul rămân. Fiecare browser șterge separat copia sa. Copiile exportate nu pot fi retrase și nu se promite suprascriere fizică. În această pregătire nu există job/relay real de curățat și nu am șters date preexistente.

## Ce rămâne între proză și produs

Pentru o conversație fictivă nouă, calea nu depinde de un fixture replay: poate construi prefixele și cererile din snapshotul nou și organiza rezultatele proprii pe opt centre. Aceasta este capacitate implementată/testată cu transport simulat, nu încă probă cloud încheiată.

Parserul organizează proza, nu validează sensul și nu extrage verdicte pentru indicatoare. Nu sunt încă demonstrate selecția automată a concluziilor, etichetele comportamentale fiabile sau formula indicatorilor semantici. R/R primesc fapte de ture/timp; nu alimentăm calculatoarele cu relectura QA. Cele 26 de afirmații nesusținute istorice rămân o limită semantică, neascunsă.
`);
console.log(JSON.stringify({status:'prepared-not-run',tests:n,browser:browser.checks.length+emulator.checks.length,paidCalls:0,manifestSha256:report.manifestSha256}));
