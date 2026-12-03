import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { request } from 'node:http';
import test from 'node:test';
import { createStructuralCloudServer, validateApprovedStructuralTrial } from './structural-cloud-serve.mjs';
import { RECIPROCITY_QA_MODE } from '../../../../frontend/app/structural-cloud-qa.mjs';

const expected = JSON.parse(await readFile(new URL('./structural-cloud-config.example.json', import.meta.url), 'utf8'));
const instant = 1_800_000_000_000;
const config = {
  ...expected, startsAtMs:instant, expiresAtMs:instant + 90 * 60_000,
  firebase:{...expected.firebase, apiKey:'AIza' + 'x'.repeat(35)},
  appCheckSiteKey:'dummy_'.repeat(8),
};

test('cloud configuration does not allow an alternate web app or account pair', () => {
  assert.throws(() => validateApprovedStructuralTrial(expected, instant), /invalid-structural/);
  assert.equal(validateApprovedStructuralTrial(config,instant).firebase.projectId,'vibelink-structural-qa-7c92');
  assert.throws(() => validateApprovedStructuralTrial({...config, accounts:[config.accounts[0],
    {...config.accounts[1],uid:'another-qa-account'}]},instant), /target-not-approved/);
  assert.throws(() => validateApprovedStructuralTrial({...config,
    firebase:{...config.firebase,appId:'1:825874147388:web:different-app'}},instant), /target-not-approved/);
});

test('loopback serves isolated login, restores app flags, and stops serving config at expiry', async t => {
  let clock = instant;
  const {server} = createStructuralCloudServer({...config,password:'not-served'}, () => clock);
  const listener = server.listen(0,'127.0.0.1');
  t.after(() => new Promise(resolve => listener.close(resolve)));
  await once(listener, 'listening');
  const call = (path, {method='GET',host='127.0.0.1:5542'}={}) => new Promise((resolve,reject) => {
    const req = request({hostname:'127.0.0.1',port:listener.address().port,path,method,headers:{host}}, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', part => { body += part; });
      res.on('end', () => resolve({status:res.statusCode,headers:res.headers,body}));
    });
    req.on('error',reject);
    req.end();
  });
  const app = await call('/frontend/app/app.html');
  assert.equal(app.status,302);
  assert.equal(app.headers.location,
    '/frontend/app/app.html?conversationV2Pilot=1&e2eePilot=1&onlineAnalysisQa=1&structuralOnlineQa=1&structuralQa=1');
  assert.equal((await call(app.headers.location)).status,200);
  const login = await call('/frontend/login/index.html');
  assert.equal(login.headers.location,'/frontend/app/structural-cloud-login.html');
  const page = await call(login.headers.location);
  assert.equal(page.status,200);
  assert.match(page.body,/type="password"/);
  assert.equal((await call('/frontend/app/structural-cloud-login.mjs')).status,200);
  const sdk = await call('/__structural-qa/config');
  assert.equal(sdk.status,200);
  assert.equal(sdk.headers['cache-control'],'no-store');
  assert.equal(Object.hasOwn(JSON.parse(sdk.body),'password'),false);
  assert.equal((await call('/__structural-qa/config',{method:'POST'})).status,403);
  assert.equal((await call('/__structural-qa/config',{host:'example.test'})).status,403);
  assert.equal((await call('/firebase.json')).status,404);
  clock = config.expiresAtMs;
  assert.equal((await call('/__structural-qa/config')).status,410);
});

test('reciprocity-only server uses the same origin and rewrites obsolete chat URLs to the read-only route', async t => {
  const active={...config,mode:RECIPROCITY_QA_MODE,expiresAtMs:instant+30*60_000};
  const {server,appUrl}=createStructuralCloudServer(active,()=>instant);
  const listener=server.listen(0,'127.0.0.1');
  t.after(()=>new Promise(resolve=>listener.close(resolve)));
  await once(listener,'listening');
  const call=(path,method='GET')=>new Promise((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port:listener.address().port,path,method,headers:{host:'127.0.0.1:5542'}},res=>{
      res.resume();res.on('end',()=>resolve(res));
    });
    req.on('error',reject);req.end();
  });
  const entry='/frontend/app/app.html?reciprocityOnlineQa=1';
  assert.equal(appUrl,entry);
  assert.equal((await call('/')).headers.location,entry);
  assert.equal((await call('/frontend/app/app.html?structuralOnlineQa=1&e2eePilot=1')).headers.location,entry);
  assert.equal((await call(entry)).statusCode,200);
  assert.equal((await call('/frontend/home/home.html')).statusCode,404);
  assert.equal((await call('/tools/qa/structural-live-capture.mjs')).statusCode,404);
  assert.equal((await call(entry,'POST')).statusCode,403);
});
