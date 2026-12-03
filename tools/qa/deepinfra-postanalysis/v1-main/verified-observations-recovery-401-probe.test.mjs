import assert from 'node:assert/strict';
import test from 'node:test';
import {EventEmitter} from 'node:events';
import {once} from 'node:events';
import {request as localRequest} from 'node:http';
import vm from 'node:vm';
import {attachRecoveryRecorder,headerPresence,initStage,makeSingleRecoveryCheck,safeInitCode,RECOVERY_TARGET} from './verified-observations-recovery-401-probe.mjs';
import {allowQaEnterpriseAppCheckExchange} from './verified-observations-appcheck-route.mjs';
import {manualAppCheckPage,manualAppCheckServer} from './verified-observations-appcheck-manual.mjs';

const intended=RECOVERY_TARGET.url;
const request=(url,method='POST',headers={})=>({url:()=>url,method:()=>method,allHeaders:async()=>headers});

test('redaction: preserve presence and SDK codes, never token values or URL queries',()=>{
 assert.deepEqual(headerPresence({authorization:'Bearer PRIVATE',Cookie:'PRIVATE','x-firebase-appcheck':'PRIVATE'}),{
  Authorization:true,'X-Firebase-AppCheck':true});
 assert.deepEqual(headerPresence({Authorization:'Bearer PRIVATE'}),{Authorization:true,'X-Firebase-AppCheck':false});
 assert.equal(safeInitCode('Firebase App Check error key PRIVATE (appCheck/recaptcha-error).'),'appCheck/recaptcha-error');
 assert.equal(safeInitCode('unclassified private diagnostic PRIVATE'),null);
 assert.equal(initStage('https://firebaseappcheck.googleapis.com/v1/projects/test/apps/x:exchangeRecaptchaEnterpriseToken?key=PRIVATE'),'app-check-exchange');
});

test('preflight is not counted; one armed POST only; no other callable and no duplicate',async()=>{
 const page=new EventEmitter();let guard;
 page.route=async(_,fn)=>{guard=fn;};page.unroute=async()=>{};
 const recorder=await attachRecoveryRecorder(page);
 const dispatch=async req=>{
  let forwarded=null;
  await guard({request:()=>req,continue:async()=>{forwarded=true;},abort:async()=>{forwarded=false;}});
  return forwarded;
 };
 assert.equal(await dispatch(request(intended)),false);
 recorder.arm();
 assert.equal(await dispatch(request(intended,'OPTIONS')),true);
 assert.equal(await dispatch(request(intended.replace(RECOVERY_TARGET.name,'getConversationAnalysisPageV2'))),false);
 const req=request(intended,'POST',{authorization:'Bearer PRIVATE'});
 assert.equal(await dispatch(req),true);
 page.emit('response',{request:()=>req,status:()=>401});
 assert.equal(await dispatch(req),false);
 const sdkRequest=request('https://firebaseappcheck.googleapis.com/v1/projects/x:exchangeRecaptchaEnterpriseToken?key=PRIVATE');
 page.emit('response',{request:()=>sdkRequest,status:()=>403});
 const evidence=await recorder.stop();
 assert.equal(evidence.requests.length,1);assert.equal(evidence.requests[0].status,401);
 assert.deepEqual(evidence.requests[0].headers,{Authorization:true,'X-Firebase-AppCheck':false});
 assert.equal(evidence.duplicateBlocked,1);assert.equal(evidence.otherCallableBlocked,2);
 assert.deepEqual(evidence.init.map(x=>[x.step,x.status]),[['app-check-exchange',403]]);
 assert(!JSON.stringify(evidence).includes('PRIVATE'));
});

test('single check cannot be invoked twice, nor outside approved loopback',async()=>{
 let armed=0,invoked=0;
 const create=url=>makeSingleRecoveryCheck({url:()=>url,evaluate:async(_,target)=>{invoked++;return target.name;}},{arm(){armed++;}});
 const run=create(RECOVERY_TARGET.origin+'/diagnostic');assert.equal(await run(),RECOVERY_TARGET.name);
 await assert.rejects(run,/diagnostic-already-attempted/);
 await assert.rejects(create('https://example.org/diagnostic'),/wrong-diagnostic-origin/);
 assert.equal(armed,1);assert.equal(invoked,1);
});

test('content host permits only the approved QA Web app Enterprise exchange',()=>{
 const root='https://content-firebaseappcheck.googleapis.com/v1/projects/';
 const path=`${RECOVERY_TARGET.project}/apps/${RECOVERY_TARGET.appId}:exchangeRecaptchaEnterpriseToken`;
 const url=root+path+'?key=example';
 assert.equal(initStage(url),'app-check-exchange');
 assert(allowQaEnterpriseAppCheckExchange(url,'POST'));
 assert(allowQaEnterpriseAppCheckExchange(url.replace(RECOVERY_TARGET.project,'825874147388'),'OPTIONS'));
 assert(!allowQaEnterpriseAppCheckExchange(url,'GET'));
 assert(!allowQaEnterpriseAppCheckExchange(url.replace(RECOVERY_TARGET.appId,'another-app'),'POST'));
 assert(!allowQaEnterpriseAppCheckExchange(url.replace(RECOVERY_TARGET.project,'vibelink3-888ba'),'POST'));
 assert(!allowQaEnterpriseAppCheckExchange(url.replace('exchangeRecaptchaEnterpriseToken','exchangeDebugToken'),'POST'));
 assert(!allowQaEnterpriseAppCheckExchange(url.replace('https:','http:'),'POST'));
});

test('manual browser page compiles and measures header presence, without a credential or debug provider in the HTML',()=>{
 const page=manualAppCheckPage('/__example');
 assert.match(page,/Verifică App Check/);
 assert(!page.includes('DEBUG_TOKEN'));
 const code=page.match(/<script type="module">([\s\S]+)<\/script>/)?.[1];
 assert(code);
 assert.doesNotThrow(()=>new vm.Script(code));
 assert.match(code,/headers\.has\('X-Firebase-AppCheck'\)/);
});

test('localhost records milestones and accepts a blocked App Check result without opening access',async t=>{
 let openCount=0;
 const manual=manualAppCheckServer((_req,res)=>res.sendStatus(404),{stopped:()=>false,
  openP1:async()=>{openCount++;throw Error('test-must-not-open');}});
 const listener=manual.server.listen(0,'127.0.0.1');await once(listener,'listening');
 t.after(()=>new Promise(resolve=>listener.close(resolve)));
 const anchor=new URL(manual.entry);
 const call=(suffix='',body=null)=>new Promise((resolve,reject)=>{
  const req=localRequest({hostname:'127.0.0.1',port:listener.address().port,path:anchor.pathname+suffix,
   method:body?'POST':'GET',headers:{host:anchor.host,origin:anchor.origin,'sec-fetch-site':'same-origin',
    'content-type':'application/json'}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});
  req.on('error',reject);req.end(body?JSON.stringify(body):undefined);
 });
 assert.equal(await call(),200);
 for(const stage of ['script-loaded','clicked','provider-started'])assert.equal(await call('/progress',{stage}),204);
 assert.equal(await call('/access',{}),412);
 assert.equal(await call('/result',{phase:'app-check',code:'appCheck/qa-attestation-timeout',exchangeStatuses:[403],ignored:'private'}),200);
 assert.equal(openCount,0);
 const evidence=await manual.result;
 assert.equal(evidence.code,'appCheck/qa-attestation-timeout');
 assert(!JSON.stringify(evidence).includes('private'));
 assert.deepEqual(manual.activity().map(x=>x.stage),['page-requested','script-loaded','clicked','provider-started','result-received']);
});
