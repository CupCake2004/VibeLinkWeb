import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStructuralCloudServer, validateApprovedStructuralTrial } from './structural-cloud-serve.mjs';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const example = JSON.parse(await readFile(new URL('./structural-cloud-config.example.json', import.meta.url), 'utf8'));
const {projectId: PROJECT, appId, messagingSenderId} = example.firebase;
assert.equal(PROJECT, 'vibelink-structural-qa-7c92');
const pair = example.accounts.map(({uid}) => uid);
const id = 'https://identitytoolkit.googleapis.com/v1/projects/' + PROJECT;
const db = 'projects/' + PROJECT + '/databases/(default)/documents';
const firestore = 'https://firestore.googleapis.com/v1/' + db;
const rules = 'https://firebaserules.googleapis.com/v1/';
const hash = source => createHash('sha256').update(source).digest('hex');
const rulesHash = '10125f1ba3e52cdfe2fc61fc672de57721d0b70faa38338224bc3aa4635b0188';
const grantPaths = pair.flatMap(uid => ['v2','e2ee'].map(kind => [uid,`conversation_${kind}_pilots/${uid}`]));
const getUsers = id + '/accounts:batchGet?maxResults=3&fields=users(localId%2Cemail%2CemailVerified%2Cdisabled)%2CnextPageToken';
const getSignup = 'https://identitytoolkit.googleapis.com/admin/v2/projects/' + PROJECT + '/config';
const sdkUrl = `https://firebase.googleapis.com/v1beta1/projects/${PROJECT}/webApps/${appId}/config`;
const attestation = `https://firebaseappcheck.googleapis.com/v1/projects/${messagingSenderId}/apps/${appId}/recaptchaEnterpriseConfig`;
const stateDirectory = join(root,'output','private-evaluation','structural-qa-online-1');
const activationPath = join(stateDirectory,'activation.json');
const encode = data => Object.fromEntries(Object.entries(data).map(([k,v]) =>
  [k,typeof v === 'number' ? {integerValue:String(v)} : typeof v === 'boolean' ? {booleanValue:v} : {stringValue:v}]));
const field = (doc,key) => doc?.fields?.[key]?.stringValue;
const boolean = (doc,key) => doc?.fields?.[key]?.booleanValue;
const listRooms = firestore + '/conversation_sessions?pageSize=1&mask.fieldPaths=status';
const sources = uid => firestore + `/conversation_memberships/${uid}/analysis_sources?pageSize=1&mask.fieldPaths=messageCount`;

export async function getToken() {
  const localRequire = createRequire(import.meta.url);
  let library;
  try { library = localRequire.resolve('firebase-tools/lib/auth.js'); }
  catch { library = join(process.env.APPDATA || '', 'npm/node_modules/firebase-tools/lib/auth.js'); }
  const req = createRequire(library);
  const account = req('./auth.js').getProjectDefaultAccount(root);
  await req('./requireAuth.js').requireAuth({project:PROJECT,projectRoot:root,...(account || {})});
  return req('./apiv2.js').getAccessToken;
}

function permitted(url, body) {
  if (body !== undefined) return url === id + '/accounts:update?fields=localId' || url === firestore + ':commit';
  return [getUsers,getSignup,attestation,sdkUrl,listRooms,...pair.map(sources),...grantPaths.map(([,path]) => firestore+'/'+path),
    rules + 'projects/' + PROJECT + '/releases/cloud.firestore'].includes(url) ||
    new RegExp('^'+rules.replaceAll('.','\\.')+'projects/'+PROJECT+'/rulesets/[a-zA-Z0-9-]+$').test(url);
}

export function cloudTransport(tokenForRequest, request = fetch) {
  assert.equal(typeof tokenForRequest,'function','firebase-cli-auth-required');
  return async (url, body) => {
    assert(permitted(url,body),'cloud-operation-out-of-scope');
    const token = await tokenForRequest();
    const r = await request(url,{method:body === undefined ? 'GET' : 'POST',
      redirect:'error',signal:AbortSignal.timeout(15_000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      ...(body === undefined ? {} : {body:JSON.stringify(body)})});
    if (r.status === 404 && grantPaths.some(([,path]) => url === firestore+'/'+path)) return null;
    if (!r.ok) throw Error('qa-cloud-http-'+r.status);
    return r.json();
  };
}

async function users(api) {
  const all = await api(getUsers);
  assert(!all.nextPageToken && all.users?.length === 2,'qa-project-must-contain-only-the-two-accounts');
  return pair.map(uid => {
    const user = all.users.find(u => u.localId === uid);
    assert(user && typeof user.email === 'string' && /@[^@]+\.example$/u.test(user.email),'not-the-expected-synthetic-pair');
    return user;
  });
}
const grants = api => Promise.all(grantPaths.map(([,path]) => api(firestore+'/'+path)));
const accountChange = (api,body) => api(id+'/accounts:update?fields=localId', body);
const commit = (api,writes) => api(firestore+':commit', {writes});
const isDisabled = user => user.disabled === true;

export async function preflight(api) {
  const [owners,current,sdk,recaptcha,signup,release,...history] = await Promise.all([
    users(api),grants(api),api(sdkUrl),api(attestation),api(getSignup),
    api(rules+'projects/'+PROJECT+'/releases/cloud.firestore'),
    api(listRooms),...pair.map(uid => api(sources(uid))),
  ]);
  assert(owners.every(isDisabled),'qa-accounts-already-active');
  assert(current.every(doc => !doc),'qa-grants-already-exist-no-restart');
  assert(history.every(r => !r.nextPageToken && !r.documents?.length),'qa-history-not-empty');
  assert(signup.client?.permissions?.disabledUserSignup === true &&
    signup.signIn?.email?.enabled === true && signup.signIn.email.passwordRequired === true,
    'unexpected-identity-configuration');
  assert(/^projects\/[a-z0-9-]+\/rulesets\/[a-zA-Z0-9-]+$/.test(release.rulesetName),'invalid-rules-release');
  const ruleId = release.rulesetName.split('/').at(-1);
  const installed = await api(rules+'projects/'+PROJECT+'/rulesets/'+ruleId);
  assert(installed.source?.files?.length === 1 &&
    hash(installed.source.files[0].content) === rulesHash,'deployed-qa-rules-do-not-match');
  const now = Date.now();
  // Only Firebase's public web configuration and the public Enterprise site key are served.
  validateApprovedStructuralTrial({...example, firebase:{...example.firebase,...sdk}, appCheckSiteKey:recaptcha.siteKey,
    startsAtMs:now, expiresAtMs:now+90*60_000}, now);
  return { owners, firebase:{...example.firebase,...sdk}, siteKey:recaptcha.siteKey };
}

export function newTrial(ready, now = Date.now(), trialId = randomUUID()) {
  return validateApprovedStructuralTrial({...example, trialId, startsAtMs:now,expiresAtMs:now+90*60_000,
    firebase:ready.firebase,appCheckSiteKey:ready.siteKey}, now);
}

function validatePasswords(input) {
  assert(Array.isArray(input) && input.length === 2 && input[0] !== input[1] &&
    input.every(p => typeof p === 'string' && /^[!-~]{16,64}$/.test(p)),'choose-two-different-qa-passwords-of-16-to-64-ascii-characters');
}

export async function activate(api, config, passwords) {
  validatePasswords(passwords);
  await commit(api, grantPaths.map(([uid,path]) => ({
    update:{name:db+'/'+path,fields:encode({uid,schemaVersion:1,enabled:true,
      expiresAtMs:config.expiresAtMs,trialId:config.trialId})},currentDocument:{exists:false},
  })));
  for (const [i,localId] of pair.entries())
    await accountChange(api,{localId,password:passwords[i],emailVerified:true,disableUser:false});
  passwords.fill(null);
  const [owners,current] = await Promise.all([users(api),grants(api)]);
  assert(owners.every(u => !isDisabled(u) && u.emailVerified === true) &&
    current.every((doc,i) => field(doc,'trialId') === config.trialId && field(doc,'uid') === grantPaths[i][0] &&
      boolean(doc,'enabled') === true && Number(doc.fields.expiresAtMs?.integerValue) === config.expiresAtMs),
    'activation-not-confirmed');
}

export async function revoke(api, trialId, now = Date.now()) {
  await users(api);
  const current = await grants(api);
  assert(current.every((doc,i) => !doc ||
    (field(doc,'uid') === grantPaths[i][0] && field(doc,'trialId') === trialId)),'other-grant-present-do-not-alter');
  const writes = current.flatMap((doc,i) => !doc || boolean(doc,'enabled') === false ? [] : [{
    update:{name:db+'/'+grantPaths[i][1],fields:encode({enabled:false})}, updateMask:{fieldPaths:['enabled']},
    currentDocument:{updateTime:doc.updateTime},
  }]);
  const disabled = await Promise.allSettled(pair.map(localId => accountChange(api,{
    localId,disableUser:true,validSince:String(Math.floor(now/1000)),
  })));
  // Independently revoke the grants even if disabling an account fails.
  if (writes.length) await commit(api,writes);
  const [checked, owners] = await Promise.all([grants(api),users(api)]);
  assert(disabled.every(d => d.status === 'fulfilled') && owners.every(isDisabled) &&
    checked.every(doc => !doc || (field(doc,'trialId') === trialId && boolean(doc,'enabled') === false)),
    'cleanup-incomplete-use-stop');
}

async function main(action) {
  assert(['preflight','start','stop'].includes(action),'expected-preflight-start-or-stop');
  let passwords;
  if (action === 'start') {
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk;
      assert(input.length <= 1024,'invalid-password-input');
    }
    passwords = JSON.parse(input);
    input = '';
    validatePasswords(passwords);
  }
  const api = cloudTransport(await getToken());
  if (action === 'stop') {
    const receipt = JSON.parse(await readFile(activationPath,'utf8'));
    assert(receipt.project === PROJECT && /^[a-f0-9-]{36}$/.test(receipt.trialId),'invalid-local-trial-receipt');
    await revoke(api,receipt.trialId);
    console.log('Cele patru granturi sunt oprite, iar cele doua conturi QA sunt inactive.');
    return;
  }
  const ready = await preflight(api);
  if (action === 'preflight') {
    console.log(JSON.stringify({project:PROJECT,rulesVerified:true,qaAccountsDisabled:2,
      eligibleRooms:0,grants:0,appCheckConfig:true,browserAttestationVerified:false,cloudWrites:0}));
    return;
  }
  const config = newTrial(ready);
  const {server} = createStructuralCloudServer(config);
  let available = false, requestedStop = false, touched = false;
  const listener = createServer((req,res) => {
    if (available && !requestedStop) server(req,res);
    else { res.statusCode=503; res.end('QA window is not ready or is closing.'); }
  });
  let finish;
  const stopped = new Promise(resolve => { finish=resolve; });
  const stop = () => { requestedStop=true; finish(); };
  process.on('SIGINT',stop);
  process.on('SIGTERM',stop);
  if (process.platform === 'win32') process.on('SIGBREAK',stop);
  let timer;
  try {
    listener.listen(5542,'127.0.0.1');
    await once(listener,'listening');
    await mkdir(stateDirectory,{recursive:true});
    await writeFile(activationPath,JSON.stringify({project:PROJECT,trialId:config.trialId,
      startsAtMs:config.startsAtMs,expiresAtMs:config.expiresAtMs}),{flag:'wx'});
    if (requestedStop) return;
    touched = true; // A mutating request with a lost response still needs cleanup.
    await activate(api,config,passwords);
    if (requestedStop || Date.now() >= config.expiresAtMs) return;
    available = true;
    for (const [i,user] of ready.owners.entries()) console.log(`P${i+1}: ${user.email}`);
    console.log('http://127.0.0.1:5542/ - aceeasi adresa in doua profiluri de browser.');
    console.log(`Expira la ${new Date(config.expiresAtMs).toLocaleString('ro-RO',{timeZone:'Europe/Bucharest'})} (Bucuresti). Ctrl+C la final.`);
    timer = setTimeout(stop,Math.max(0,config.expiresAtMs-Date.now()));
    await stopped;
  } finally {
    passwords.fill(null);
    clearTimeout(timer);
    available = false;
    if (listener.listening) await new Promise(resolve => listener.close(resolve));
    try {
      if (touched) {
        await revoke(api,config.trialId);
        console.log('Inchis: granturile au fost revocate si conturile QA dezactivate.');
      }
    } finally {
      process.removeListener('SIGINT',stop);
      process.removeListener('SIGTERM',stop);
      if (process.platform === 'win32') process.removeListener('SIGBREAK',stop);
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv[2]).catch(error => {
    const message = String(error?.message || '');
    // Do not log HTTP bodies, interactive passwords or SDK/OAuth data.
    console.error(/^[a-z][a-z0-9-]{1,100}$/.test(message) ? message : 'qa-operation-failed-check-status');
    process.exitCode = 1;
  });
}
