import express from 'express';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECIPROCITY_QA_MODE, STRUCTURAL_QA_ORIGIN, VERIFIED_OBSERVATIONS_QA_MODE, VERIFIED_OBSERVATIONS_QA_PAIR,
  VERIFIED_OBSERVATIONS_QA_QUERY, DEVICE_OBSERVATIONS_QA_MODE, DEVICE_OBSERVATIONS_QA_QUERY,
  validateStructuralQaConfig } from '../../../../frontend/app/structural-cloud-qa.mjs';

const origin = new URL(STRUCTURAL_QA_ORIGIN);
const root = new URL('../../../../', import.meta.url);
const uiEntry = '/frontend/app/app.html';
const flags = '?conversationV2Pilot=1&e2eePilot=1&onlineAnalysisQa=1&structuralOnlineQa=1&structuralQa=1';
const expected = JSON.parse(await readFile(new URL('./structural-cloud-config.example.json', import.meta.url), 'utf8'));

export function validateApprovedStructuralTrial(source, now = Date.now()) {
  const config = validateStructuralQaConfig(source, now);
  const isObservation=config.mode===VERIFIED_OBSERVATIONS_QA_MODE;
  if (['projectId', 'authDomain', 'messagingSenderId', 'appId'].some(key => config.firebase[key] !== expected.firebase[key]) ||
      config.accounts.some(({uid,role}, i) => uid !== (isObservation?VERIFIED_OBSERVATIONS_QA_PAIR[i]:expected.accounts[i].uid) || role !== expected.accounts[i].role))
    throw new Error('structural-qa-target-not-approved');
  return config;
}

export function createStructuralCloudServer(source, now = Date.now) {
  const configuration = validateApprovedStructuralTrial(source, now());
  const readOnly = configuration.mode === RECIPROCITY_QA_MODE;
  const observations = configuration.mode === VERIFIED_OBSERVATIONS_QA_MODE;
  const device = configuration.mode === DEVICE_OBSERVATIONS_QA_MODE;
  const appUrl = uiEntry + (readOnly ? '?reciprocityOnlineQa=1' : observations ? VERIFIED_OBSERVATIONS_QA_QUERY : device ? DEVICE_OBSERVATIONS_QA_QUERY : flags);
  const server = express();
  server.disable('x-powered-by');
  server.use((req, res, next) => {
    if (req.get('host') !== origin.host || !['GET', 'HEAD'].includes(req.method)) { res.sendStatus(403); return; }
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  server.get('/', (_req, res) => res.redirect(appUrl));
  // Keep auth on this origin and avoid the ordinary account onboarding and writes.
  server.get('/frontend/login/index.html', (_req, res) => res.redirect('/frontend/app/structural-cloud-login.html'));
  // Restore the isolated flags when QA sign-in returns to the app without a query.
  server.use(uiEntry, (req, res, next) => {
    if (readOnly || observations || device ? req.originalUrl !== appUrl : !req.query.structuralOnlineQa) res.redirect(appUrl);
    else next();
  });
  server.get('/__structural-qa/config', (_req, res) => {
    try { res.json(validateApprovedStructuralTrial(configuration, now())); }
    catch { res.status(410).json({ error: 'structural-qa-expired' }); }
  });
  for (const name of ['structural-live-capture.mjs', 'structural-arithmetic-reference.mjs']) {
    if (!readOnly && !observations && !device) server.get('/tools/qa/' + name, (_req, res) => res.type('text/javascript').sendFile(fileURLToPath(new URL('tools/qa/' + name, root))));
  }
  if (readOnly) server.get('/frontend/home/home.html', (_req,res)=>res.sendStatus(404));
  server.use('/frontend', express.static(fileURLToPath(new URL('frontend/', root)), {
    dotfiles: 'deny', index: false, cacheControl: false, setHeaders(res, path) {
      if (path.endsWith('.mjs')) res.type('text/javascript');
    },
  }));
  return { server, configuration, appUrl };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const trialArg = process.argv[2];
  if (process.argv.length !== 3 || !trialArg) throw new Error('usage: node structural-cloud-serve.mjs <approved-local-qa-config.json>');
  const source = JSON.parse(await readFile(resolve(trialArg), 'utf8'));
  const { server, configuration, appUrl } = createStructuralCloudServer(source);
  const listener = server.listen(Number(origin.port), origin.hostname, () => {
    console.log(`${origin.origin}${appUrl}`);
    console.log(`QA project: ${configuration.firebase.projectId} (no cloud provisioning or inference)`);
  });
  listener.on('error', error => { throw error; });
}
