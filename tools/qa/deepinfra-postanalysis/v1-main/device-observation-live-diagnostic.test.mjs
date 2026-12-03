import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
import {request} from 'node:http';
import {accounts,lines,ORIGIN,MODE,TRIAL,WINDOW_MS} from './device-observation-live-scenario.mjs';
import {createDeviceObservationDiagnosticServer,safeDeviceDiagnostic} from './device-observation-live-server-diagnostic.mjs';
import {DEVICE_OBSERVATIONS_QA_QUERY} from '../../../../frontend/app/structural-cloud-qa.mjs';

const template=JSON.parse(await readFile(new URL('./structural-cloud-config.example.json',import.meta.url),'utf8'));
const at=1700000000000, roomId='qa_diagnostic_room', firstVisit='11111111-1111-4111-8111-111111111111',
 nextVisit='22222222-2222-4222-8222-222222222222';
const config={...template,schemaVersion:1,mode:MODE,trialId:TRIAL,accounts,startsAtMs:at,
 expiresAtMs:at+WINDOW_MS,firebase:{...template.firebase,apiKey:'AIza'+'x'.repeat(35)},appCheckSiteKey:'dummy_'.repeat(8)};
const initial={fetch:7,xhr:0,beacon:0,socket:0,relay:0,relay200:0,ack200:0,recovery200:1,authAndAppCheck:1,blocked:0};
const sent={...initial,fetch:226,beacon:1,relay:1,relay200:1,ack200:1};
const empty={plaintextMarker:0,forbiddenIntegration:0,unlistedCallable:0,invalidEnvelope:0,
 invalidEnvelopeEncoding:0,plaintextInEnvelope:0,cspConnectBlocked:0};
const local=codes=>({messages:0,exactFields:true,noText:true,encrypted:true,codes});

async function serve(run){
 const calls=[];
 const h=createDeviceObservationDiagnosticServer({config,enable:async role=>({email:role,password:'synthetic-test-only'}),
  verifyRoom:async (...args)=>{calls.push(args);return true;},now:()=>at+1,diagnosticGraceMs:500});
 const server=h.server.listen(0,'127.0.0.1');await once(server,'listening');
 const wire=(path,data)=>new Promise((resolve,reject)=>{
  const req=request({hostname:'127.0.0.1',port:server.address().port,path,method:data?'POST':'GET',
   headers:{Host:'127.0.0.1:5542',Origin:ORIGIN,'Sec-Fetch-Site':'same-origin',
    ...(data?{'Content-Type':'application/json'}:{})}},res=>{
   let body='';res.setEncoding('utf8');res.on('data',s=>body+=s);
   res.on('end',()=>resolve({status:res.statusCode,body,headers:res.headers}));
  });
  req.on('error',reject);req.end(data?JSON.stringify(data):undefined);
 });
 const route=role=>new URL(h.entries[role]).pathname;
 const record=(role,fields,audit=initial,categories=empty)=>wire(route(role)+'/record',{...fields,audit,categories});
 const state=role=>wire(route(role)+'/state').then(r=>JSON.parse(r.body));
 async function open(){
  for(const [role,profile] of [['P1',firstVisit],['P2',nextVisit]]){
   assert.equal((await wire(route(role)+'/access',{profile,appCheck:true})).status,200);
   assert.equal((await record(role,{step:'ready'})).status,204);
  }
  for(const role of ['P1','P2'])assert.equal((await record(role,{step:'room',roomId})).status,204);
  assert.deepEqual(calls,[[roomId,'active']]);
  for(const role of ['P1','P2'])assert.equal((await record(role,{step:'firestore',roomReadable:true,inboxReadable:true})).status,204);
 }
 try{await run({h,wire,record,state,open,route});}finally{h.abort();server.close();}
}

test('diagnostics reject unrecognized fields or inconsistent totals; CSP is counted separately',()=>{
 const row=safeDeviceDiagnostic({...sent,blocked:2},{...empty,unlistedCallable:2,cspConnectBlocked:1});
 assert.deepEqual(row,{blocked:2,categories:{...empty,unlistedCallable:2,cspConnectBlocked:1}});
 assert.equal(safeDeviceDiagnostic({...sent,blocked:2},{...empty,unlistedCallable:1,cspConnectBlocked:1}),null);
 assert.equal(safeDeviceDiagnostic(sent,{...empty,url:'must-not-be-accepted'}),null);
 assert.equal(safeDeviceDiagnostic(sent,{...empty,cspConnectBlocked:-1}),null);
 assert.equal(safeDeviceDiagnostic(sent,{...empty,cspConnectBlocked:2}).blocked,0);
});

test('served guide wires the diagnostic before app startup and preserves successful seal/reload',()=>serve(async({h,open,wire,state,record})=>{
 await open();
 const app=await wire('/frontend/app/app.html'+DEVICE_OBSERVATIONS_QA_QUERY);
 assert.equal(app.status,200);
 assert(app.body.indexOf('/__device-observation-live/audit.js')<app.body.indexOf('app.entry.mjs'));
 const audit=await wire('/__device-observation-live/audit.js'), guide=await wire('/__device-observation-live/browser.mjs');
 assert.equal(audit.status,200);assert.equal(guide.status,200);
 assert.match(audit.body,/__VIBELINK_DEVICE_LIVE_AUDIT_DIAGNOSTIC__/);
 assert.match(guide.body,/audit:audit\(\),categories:categories\(\)/);
 assert.deepEqual((await state('P2')).lines,lines);
 for(const role of ['P1','P2']){
  assert.equal((await record(role,{step:'matched',messages:2},sent,{...empty,cspConnectBlocked:1})).status,204);
 }
 for(const [role,codes] of [['P1',[]],['P2',['offered-choice']]])
  assert.equal((await record(role,{step:'sealed',visit:firstVisit,local:local(codes)},sent,{...empty,cspConnectBlocked:1})).status,204);
 for(const [role,codes] of [['P1',[]],['P2',['offered-choice']]])
  assert.equal((await record(role,{step:'reload',visit:nextVisit,local:local(codes)},sent,{...empty,cspConnectBlocked:1})).status,204);
 assert.equal(await h.result,true);
 assert.deepEqual(h.evidence.P1.reload.codes,[]);
 assert.deepEqual(h.evidence.P2.reload.codes,['offered-choice']);
 assert.equal(h.evidence.P2.reload.localMessages,0);
 assert.equal(h.evidence.P2.diagnostics.categories.cspConnectBlocked,1);
}));

test('two audit blocks stop at matched; a peer can report, no stage can advance, and only counts remain',()=>serve(async({h,open,state,record})=>{
 await open();
 const attempted=await record('P2',{step:'matched',messages:2,unused:'must-not-persist'},
  {...sent,blocked:2},{...empty,unlistedCallable:1,forbiddenIntegration:1,cspConnectBlocked:8});
 assert.equal(attempted.status,409);
 assert.deepEqual(JSON.parse(attempted.body),{code:'network-audit-blocked'});
 const failure={role:'P2',stage:'matched',code:'network-audit-blocked'};
 assert.deepEqual(await state('P1'),{failure}); // No more fixture lines or end authorization.
 assert.equal((await record('P1',{step:'diagnostic'},sent,{...empty,cspConnectBlocked:3})).status,204);
 assert.equal((await record('P2',{step:'matched',messages:2},sent)).status,409);
 assert.equal(await h.result,false);
 assert.deepEqual(h.failure(),failure);
 assert.equal(h.evidence.P2.diagnostics.blocked,2);
 assert.equal(h.evidence.P2.diagnostics.categories.unlistedCallable,1);
 assert.equal(h.evidence.P2.diagnostics.categories.forbiddenIntegration,1);
 assert.equal(h.evidence.P1.diagnostics.categories.cspConnectBlocked,3);
 assert.equal(h.evidence.P2.received,undefined);
 assert(!JSON.stringify(h.evidence).includes('must-not-persist'));
}));

test('early Auth/App Check failure records its step without enabling an account',()=>serve(async({h,record,wire,route})=>{
 assert.equal((await record('P1',{step:'diagnostic',clientFailure:'app-check'})).status,204);
 assert.equal((await wire(route('P1')+'/access',{profile:firstVisit,appCheck:true})).status,409);
 assert.equal(await h.result,false);
 assert.deepEqual(h.failure(),{role:'P1',stage:'preflight',code:'client-app-check-failed'});
}));
