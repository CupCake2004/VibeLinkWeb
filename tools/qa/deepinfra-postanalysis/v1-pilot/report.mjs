// Offline receipt only. Never activates policy, reads cloud credentials or calls a provider.
import {spawnSync} from 'node:child_process';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {PROFILE} from '../../../../functions/postanalysis-direct/profile.mjs';
import {packageRuntime} from '../../../build-direct-pilot-runtime.mjs';
import {corpus} from '../v1-local/fixtures.mjs';
const out=resolve('output/private-evaluation/2026-11-16-direct-pilot-prepared-1');
await mkdir(out,{recursive:true});
const tests=[
 'tools/qa/deepinfra-postanalysis/v1-main/test.mjs',
 'tools/qa/deepinfra-postanalysis/v1-browser/test.mjs',
 'tools/qa/deepinfra-postanalysis/v1-local/test.mjs',
 'tools/qa/deepinfra-postanalysis/test-runtime-contract.mjs',
 'functions/test/deepinfra_postanalysis.test.mjs',
 'tools/qa/deepinfra-postanalysis/test.mjs',
 'tools/qa/deepinfra-postanalysis/test-full-eight-parser-v3.mjs',
 'tools/qa/deepinfra-postanalysis/v1-pilot/test.mjs'
];
const run=spawnSync(process.execPath,['--test','--test-reporter=spec',...tests],{encoding:'utf8',windowsHide:true});
await writeFile(join(out,'offline-tests.txt'),run.stdout+run.stderr);
if(run.status!==0)throw Error('offline-checks-failed');
const n=Number(run.stdout.match(/tests (\d+)/)?.[1]);if(n!==129)throw Error('unexpected-test-count');
const component=JSON.parse(await readFile(join(out,'browser-component/checks.json')));
const emulator=JSON.parse(await readFile(join(out,'emulator-regression/browser-checks.json')));
if(component.status!=='passed'||emulator.status!=='passed')throw Error('browser-checks-required');
const sources=[
 'functions/postanalysis-direct/pilot-service.mjs','functions/postanalysis-direct/pilot-policy.mjs',
 'functions/postanalysis-direct/pilot-transport.mjs','functions/postanalysis-direct/pilot.functions.js',
 'functions/postanalysis-direct/relay.mjs','functions/index.js',
 'frontend/analysis/direct-base/pilot/gate.mjs','frontend/analysis/direct-base/pilot/client.mjs',
 'frontend/analysis/direct-base/pilot/runtime.mjs','frontend/analysis/direct-base/pilot/copy.ro.mjs',
 'frontend/analysis/direct-base/pilot/copy.en.mjs','frontend/analysis/direct-base/main-app/client.mjs',
 'frontend/analysis/direct-base/view.mjs','frontend/analysis/direct-base/browser-demo/result-view.mjs',
 'frontend/home/chat-v2.script.js','frontend/analytics/analytics.script.js','tools/build-direct-pilot-runtime.mjs',
 ...tests.slice(-1),'tools/qa/deepinfra-postanalysis/v1-pilot/browser-check.mjs',
 'tools/qa/deepinfra-postanalysis/v1-pilot/report.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/README.md'
];
const pins=await Promise.all(sources.map(async path=>{const b=await readFile(path);return{path,sha256:createHash('sha256').update(b).digest('hex'),bytes:b.length};}));
const {cases}=await corpus();let historicalElapsedMs=0;
for(const h of cases[0].historical){const r=JSON.parse(await readFile(h.receipt.path));historicalElapsedMs+=r.transport.timing.elapsedMs;}
const proposal={
 scope:'One ended fictional QA room, two existing QA UIDs. Bodies/hashes available only after room-end capture.',
 roomId:null,snapshotDigest:null,maxMessages:12,maxContributions:12,maxProviderRequests:12,
 concurrency:1,retry:0,fallback:false,maxInputGuard:16384,maximumOutputTokens:2304,
 providerTimeoutMs:390000,totalTimeoutMs:510000,callableTimeoutMs:540000,clientTimeoutMs:550000,
 consentLifetimeMs:3600000,deliveryAccessLifetimeMs:3600000,
 cleanup:'Explicit revoke after trial removes relay, snapshot/request fingerprints and both consent keys; retains accounting and anti-duplicate tombstone. Access expiry is NOT physical deletion.',
 prices:{inputUSDPerMillion:.10,outputUSDPerMillion:.32,source:'https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo',checkedDate:'2026-11-16',standardNotFlex:true},
 reserveFactor:1.25,maximumRequestReserveMicroUSD:2970,maximumNewReserveMicroUSD:35640,
 historicalFloorMicroUSD:3332761,proposedCumulativeCapMicroUSD:3368401,approved:false,actualBodiesFrozen:false
};
const manifest={
 version:'direct-pilot-prepared-1',createdAt:new Date().toISOString(),status:'local-code-tested-cloud-activation-blocked',
 profile:PROFILE.version,model:PROFILE.model,endpoint:PROFILE.endpoint,settings:PROFILE.settings,
 response_format:PROFILE.response_format,parser:'full-eight-section-parser-3',sources:pins,packagedRuntime:await packageRuntime(true),
 checks:{offline:n,pilotOffline:23,emulatorBrowser:emulator.checks.length,pilotComponentBrowser:component.checks.length},
 newPaidCalls:0,deploy:false,cloudDocumentsChanged:false,secretsChanged:false,qaGrantsReadOrChanged:false,
 actualPilotAuthTested:false,actualCloudCallableTested:false,semanticReevaluation:false,semanticAcceptance:false,globalScoresEnabled:false,
 proposalNotAuthorization:proposal,historicalTiming:{fixture:cases[0].source.id,requests:cases[0].historical.length,sumElapsedMs:historicalElapsedMs,predictionForNextRun:false},
 remaining:[
  'Owner approval of targeted callable deployment and QA-only activation/budget/retention terms.',
  'Read-only verification of real QA identities, both pilot grants, App Check, E2EE generation and existing secret; renew/configure only with authority.',
  'Bind one ended QA room and reconcile common server ledger; no reset or reuse of consumed authorizations.',
  'Cloud callable, provider and real-account two-party flow remain untested.',
  'Product consent/retention/scale limits and semantic acceptance remain separate.'
 ]
};
await writeFile(join(out,'manifest.json'),JSON.stringify(manifest,null,2));
await writeFile(join(out,'report.md'),`# Pilot direct — cod local verificat, activare încă blocată

Nu este o probă reușită cu conturile reale pe 5501. Zero inferențe, deploy, modificări de secrete/config/granturi sau relecturi semantice noi.

## Conectat în cod

Home/ChatV2Controller drenează operațiile, capturează mesajele originale din vault înaintea ștergerii, apoi păstrează snapshotul numai în RAM până la pornirea manuală. Ambii participanți calculează independent digestul. Serverul cere acorduri explicite pentru același digest, profil și aprobare. Checkboxul vechi pentru analiză locală nu autorizează DeepInfra. UI-ul pilot spune explicit că această transmitere nu este procesare exclusiv locală.

Noul callable postanalyseDirectQaPilot cere Auth, App Check, participant, stare activă a conturilor, ambele granturi v2/E2EE și generația E2EE curentă. Politica, camera unică și registrul comun trebuie configurate explicit. Lipsa lor blochează furnizorul. Callable-ul este înregistrat numai în sursă, nu publicat.

Modelul, promptul, schema minimală, parametrii și parserul v3 sunt neschimbate. Fiecare cerere tratează un B întreg cu prefix fără viitor. Hashul corpului se reverifică la dispatch. Nu există alte modele, retry, fallback sau decoder anyOf. Organizarea backend folosește copii byte-identice ale modulelor comune, ambalate în functions.

Rezultatele se separă pe participant, se criptează RSA-OAEP/AES-GCM pentru livrare și AES-GCM în IndexedDB. Analytics păstrează proza originală, citatele și toate opt centrele; nu filtrează semantic și nu derivă verdicte/scoruri din proză. Estimările vechilor clasificatoare nu se amestecă în pilot.

Jobul și rezerva sunt atomice. Două inițieri nu creează două joburi; status/reîncărcarea nu reîncep generarea. Anularea înaintea creării lasă tombstone. Schimbarea acordului, politicii, contului, grantului sau generației oprește continuarea. Abort local nu garantează anularea facturării la furnizor. Usage/costul cunoscut se păstrează inclusiv la respingerea rezultatului sau a livrării. Costul necunoscut nu eliberează rezerva.

Revocarea server și ștergerea locală se încearcă independent. Revocarea elimină relay-ul, amprentele snapshot/cereri și cheile ambelor acorduri; păstrează contabilitatea și tombstone-ul. Nu retrage copia deja salvată de celălalt participant. Expirarea accesului nu este ștergere fizică.

## Verificat efectiv

${n}/${n} teste offline: 106 de regresie + 23 noi. ${emulator.checks.length} controale browser ale aplicației principale cu Auth/Firestore Emulator și replay. ${component.checks.length} controale ale componentelor pilot cu HTML/CSS Home, Auth/callable simulate, dar IndexedDB și criptare reale.

Capturile browser-component sunt simulări declarate, nu dovada accesului cloud/DeepInfra. Verificarea App Check/generație din unit tests folosește contexte construite, nu atestare reală. Recuperarea după închiderea inițiatorului este verificată prin replay/emulator, nu încă prin cloud.

Originalele și rapoartele istorice nu sunt rescrise. Limitele semantice rămân: 132/147 integral, 10 parțiale, 5 omise, 36/36 importante, 26 afirmații nesusținute din 260. Succesul mecanic nu repară aceste erori.

## Propunere de activare — încă neaprobată

O cameră fictivă, maximum 12 mesaje și 12 contribuții, cel mult 12 apeluri seriale. Input guard 16.384, output 2.304 fix. Tarif standard verificat 0,10/0,32 USD per milion input/output, factor 1,25:

ceil(1,25 × (16.384 × 0,10 + 2.304 × 0,32)) = 2.970 microUSD/apel;
12 × 2.970 = 35.640 microUSD = 0,035640 USD rezervă nouă maximă.

Ultimul plafon istoric de 3,332761 USD este folosit conservator ca floor, NU drept cost facturat. Plafon propus 3,368401 USD. Registrul real se reconciliază înaintea activării, fără recuperarea rezervelor necunoscute. Soldul contului nu este aprobare. Manifestul propune limite, nu pretinde corpuri înghețate pentru o cameră care încă nu există.

Provider maximum 390 s; job 510 s, callable 540 s, client 550 s. Acord și acces relay propuse maximum o oră; revocare explicită la închiderea probei. Serializarea poate atinge deadline-ul înaintea tuturor contribuțiilor: rezultatul rămâne partial. În istoricul ${cases[0].source.id}, cele 12 durate însumează ${Math.round(historicalElapsedMs/1000)} s; nu este predicție pentru următoarea probă.

## Pașii pentru proba reală, după aprobare

1. Verificăm accesul/granturile, App Check și secretul existent; nu cerem cheia în chat. Deploy țintit numai al noului callable, fără schimbarea activării globale.
2. Folosim cele două conturi QA pe 5501 cu selectorul directPilot=1. Numai replici fictive, încheiere confirmată, apoi acord explicit de la fiecare participant și o pornire manuală. Configurația se leagă de acea cameră, nu de orice conversație.
3. Dacă pagina se închide înainte de dispatch, snapshotul numai-RAM se pierde: nu refacem transcriptul și nu lansăm automat cereri. După dispatch, recuperarea cere numai status. Întreruperea procesului cloud este indisponibilitate, fără plată nouă.
4. Raportăm separat disponibilitatea, semantica, durata și costul; revocăm/ștergem relay-ul la sfârșit. Nicio acceptare automată pentru produs.
`);
console.log(JSON.stringify({status:manifest.status,tests:n,browser:manifest.checks,newPaidCalls:0,manifest:join(out,'manifest.json')}));
