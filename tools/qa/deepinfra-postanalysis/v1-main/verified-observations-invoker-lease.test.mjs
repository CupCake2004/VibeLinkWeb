import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContext,runInContext} from 'node:vm';
import {deployedTarget,readPublishedZip} from './verified-observations-deployed-proof.mjs';
import {enableInvoker,restoreInvoker,hasPublicInvoker,withTemporaryInvoker,withoutTemporaryInvoker,makeInvokerAdmin,policyFingerprint,checkQaCors}
 from './verified-observations-invoker-lease.mjs';
import {negativeObservationPassed} from './verified-observations-attended.mjs';
import {observeVerifiedQaTransport} from '../../../../frontend/analysis/indicators/verified-observations-trace.mjs';

const held={role:'roles/run.invoker',members:['serviceAccount:already-approved@example.invalid']};
const unrelated={role:'roles/run.viewer',members:['group:other@example.invalid']};
const policy={version:1,etag:'test-etag-1',bindings:[held,unrelated]};
const now=1_800_000_000_000;
const prepare=(before=policy)=>({project:deployedTarget.project,service:deployedTarget.service,role:'roles/run.invoker',member:'allUsers',
 beforeSha256:policyFingerprint(before),startsAtMs:now-1000,expiresAtMs:now+1000});

test('single targeted allUsers delta; cleanup never rewrites concurrent unrelated bindings',async()=>{
 let current=structuredClone(policy), writes=0;
 const admin={getPolicy:async()=>structuredClone(current),replaceBindings:async planned=>{
  assert.equal(planned.etag,current.etag);
  current=structuredClone({...planned,etag:'test-etag-'+(++writes+1)});return current;
 }};
 const receipt=prepare();
 assert.deepEqual(await enableInvoker(admin,receipt,()=>now),{applied:true,initialPolicySha256:receipt.beforeSha256});
 assert(hasPublicInvoker(current));
 assert.deepEqual(withoutTemporaryInvoker(current).bindings,policy.bindings);
 const concurrent={role:'roles/run.developer',members:['group:concurrent@example.invalid']};
 current.bindings.push(concurrent);
 assert.deepEqual(await restoreInvoker(admin,receipt,{confirmedApply:true}),
  {removedByThisProcess:true,publicInvokerAbsent:true,initialPolicyRestored:false});
 assert.deepEqual(current.bindings,[held,unrelated,concurrent]);assert.equal(writes,2);
});

test('drift, foreign target, stale window and uncertain grant fail before a write; exact uncertain delta can be rolled back',async()=>{
 const receipt=prepare(), proposed=withTemporaryInvoker(policy);
 let current={...proposed,bindings:[...proposed.bindings,{role:'roles/run.editor',members:['group:other@example.invalid']}]},writes=0;
 const admin={getPolicy:async()=>current,replaceBindings:async next=>(writes++,current=next)};
 await assert.rejects(enableInvoker(admin,{...receipt,service:'wrong-resource'},()=>now),{code:'qa-iam-rollback-receipt-invalid'});
 await assert.rejects(enableInvoker(admin,receipt,()=>now+2000),{code:'qa-iam-window-expired'});
 await assert.rejects(enableInvoker(admin,receipt,()=>now),{code:'qa-iam-baseline-drift'});
 await assert.rejects(restoreInvoker(admin,receipt,{mayHaveApplied:true}),{code:'qa-iam-unproven-binding-ownership'});
 assert.equal(writes,0);
 current=proposed;
 assert.deepEqual(await restoreInvoker(admin,receipt,{mayHaveApplied:true}),
  {removedByThisProcess:true,publicInvokerAbsent:true,initialPolicyRestored:true});
 assert.equal(writes,1);
});

test('IAM mutation is service-specific and CAS-bound; organization refusal is a stop, not a fallback',async()=>{
 const urls=[];
 const mock=makeInvokerAdmin({tokenFor:async()=>'dummy-for-mock-only',request:async (url,opts)=>{
  urls.push(url);
  if(opts.method==='GET')return new Response(JSON.stringify(policy));
  const payload=JSON.parse(opts.body);
  assert.equal(payload.policy.etag,policy.etag);assert.equal(payload.updateMask,'bindings,etag');
  return new Response(JSON.stringify({error:{details:[{violations:[{type:'iam.allowedPolicyMemberDomains'}]}]}}),{status:400});
 }});
 const receipt=prepare();
 await assert.rejects(enableInvoker(mock,receipt,()=>now),{code:'qa-iam-organization-policy-refused'});
 const restored=await restoreInvoker(mock,receipt);
 assert.deepEqual(restored,{removedByThisProcess:false,publicInvokerAbsent:true,initialPolicyRestored:true});
 assert(urls.every(url=>url.startsWith('https://run.googleapis.com/v2/'+deployedTarget.service+':')));
 assert.equal(urls.filter(url=>url.endsWith(':setIamPolicy')).length,1);
});

test('CORS verifies exact temporary target and caps the negative gate to one missing credential at a time',async()=>{
 const accepted=await checkQaCors(async (url,opts)=>{
  assert.match(url,/us-central1-vibelink-structural-qa-7c92\.cloudfunctions\.net\/getVerifiedConversationObservationsQaV1$/);
  assert.equal(opts.method,'OPTIONS');assert.equal(opts.credentials,'omit');
  assert.deepEqual(opts.headers,{Origin:'http://127.0.0.1:5542','Access-Control-Request-Method':'POST',
   'Access-Control-Request-Headers':'authorization,content-type,x-firebase-appcheck'});
  return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':'http://127.0.0.1:5542',
   'Access-Control-Allow-Methods':'GET, POST','Access-Control-Allow-Headers':'authorization, content-type, x-firebase-appcheck'}});
 });
 assert.deepEqual(accepted,{http:204,pass:true});
 const noAuth={http:401,unauthenticated:true,hasAuth:false,hasAppCheck:true}, noAppCheck={http:401,unauthenticated:true,hasAuth:true,hasAppCheck:false};
 assert(negativeObservationPassed({noAuth,noAppCheck}));
 assert(!negativeObservationPassed({noAuth:{...noAuth,hasAppCheck:false},noAppCheck}));
 assert(!negativeObservationPassed({noAuth:{...noAuth,http:403},noAppCheck}));
 assert(!negativeObservationPassed({noAuth,noAppCheck:{...noAppCheck,unauthenticated:false}}));
});

test('published source parser rejects unbounded or unrecognized inputs without writing files',()=>{
 assert.throws(()=>readPublishedZip(Buffer.alloc(0)),{code:'published-zip-size-invalid'});
 assert.throws(()=>readPublishedZip(Buffer.alloc(24)),{code:'published-zip-directory-missing'});
});

test('early QA hook captures an SDK-bound fetch; only the approved POST status reaches the auditable log',async()=>{
 const host=createContext({location:{origin:deployedTarget.origin,pathname:'/frontend/app/app.html',search:'?verifiedObservationsOnlineQa=1'},
  URLSearchParams,fetch:async ()=>new Response(null,{status:200})});
 runInContext(await readFile(new URL('./verified-observations-fetch-hook.js',import.meta.url),'utf8'),host);
 const attached=runInContext('globalThis',host);
 const bound=attached.fetch.bind(attached); // same lifetime as Firebase SDK registration
 const rows=[];
 await observeVerifiedQaTransport(()=>bound('https://us-central1-vibelink-structural-qa-7c92.cloudfunctions.net/getVerifiedConversationObservationsQaV1',
  {method:'POST',headers:{Authorization:'never-read'}}),(...args)=>rows.push(args),attached);
 assert.deepEqual(rows,[['network','fetch-invoked'],['network','http-200']]);
});
