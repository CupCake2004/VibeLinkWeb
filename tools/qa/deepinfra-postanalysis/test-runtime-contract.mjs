// OFFLINE ONLY: injected HTTP and Firestore doubles. Never reads a secret or calls a service.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {webcrypto} from 'node:crypto';
import {loadOrCreateLocalContentKey} from '../../../frontend/crypto/local-conversation-store.mjs';
import {createPreparedPostanalysisVault} from '../../../frontend/crypto/postanalysis-vault.prepared.mjs';
import {createPreparedPostanalysisClient} from '../../../frontend/analysis/postanalysis-client.prepared.mjs';
import {VERSION,CENTERS,RUBRICS,prepareContract,schemaErrors,decode} from '../../../functions/conversation.postanalysis.contract.mjs';
import {buildConversation,PROMPT as OLD_PROMPT} from './contract-v3.mjs';
const require=createRequire(import.meta.url);
const transport=require('../../../functions/conversation.postanalysis.transport-v2.js');
const {POLICY,createPostanalysisService}=require('../../../functions/conversation.postanalysis.service.js');
import {MemoryDb,fixture,seed,request,stubResult,delivery,VERSION as FLOW_VERSION} from './flow-support.mjs';
import {digestPostanalysisSnapshot} from '../../../frontend/analysis/postanalysis-client.prepared.mjs';
const source={schemaVersion:1,id:'UNIT',owner:'P1',language:'ro',messages:[
 {id:'m0',author:'P1',text:'Ce alegi: roșu sau verde?',sentAtMs:1000},
 {id:'m1',author:'P2',text:'Verde. 🙂 Așa prefer eu.',sentAtMs:2000},
 {id:'m2',author:'P1',text:'Am înțeles.',sentAtMs:3000}]};
const p=prepareContract(source);
function output(prepared=p){return{targets:Object.fromEntries(prepared.targets.map(t=>[t.id,{centers:Object.fromEntries(CENTERS.map(c=>[c,{decision:!t.A.length&&['continuity','listening'].includes(c)?'abstain_no_opportunity':'abstain_insufficient_evidence',reflection:'Nu este demonstrat aici.',missing:'Lipsește comportamentul specific.'}]))}]))};}
function observe(raw,center='clarity',target='t1',relational=false){raw.targets[target].centers[center]={decision:'support_observed',reflection:'Răspuns inteligibil.',primary_B:'m1s0',more_B:[],...(relational?{primary_A:'m0s0',more_A:[]}:{context:[]})};return raw;}
test('literal rubrics unchanged; turn construction and lossless Unicode locator parity with v3',()=>{
 for(const r of RUBRICS)assert(OLD_PROMPT.includes(r));
 const old=buildConversation(source);assert.deepEqual(p.targets,old.targets);assert.deepEqual(p.segments,old.segments);
 assert.deepEqual(prepareContract(JSON.parse(JSON.stringify(source))),p);
 assert.equal(decode(JSON.stringify(output()),JSON.parse(JSON.stringify(p))).status,'complete');
 for(const s of p.segments)assert.equal(Array.from(source.messages.find(m=>m.id===s.messageId).text).slice(s.start,s.end).join(''),s.text);
});
test('all abstain branches closed; exact target coverage; no evidence in abstain',()=>{
 const raw=output();assert.equal(decode(JSON.stringify(raw),p).status,'complete');
 raw.targets.t1.centers.listening.primary_B='m1s0';assert(schemaErrors(raw,p.schema).length);
 assert.equal(decode(JSON.stringify(raw),p).cells.find(c=>c.targetId==='t1'&&c.center==='listening').value,null);
 delete raw.targets.t1.centers.listening.primary_B;delete raw.targets.t2;assert(schemaErrors(raw,p.schema).length);
 assert.equal(decode('null',p).status,'invalid');assert.equal(decode('{',p).status,'invalid');
});
test('observed scalar B required; relational A required; B-only clarity allowed',()=>{
 let raw=observe(output());assert.equal(decode(JSON.stringify(raw),p).status,'complete');
 delete raw.targets.t1.centers.clarity.primary_B;assert(schemaErrors(raw,p.schema).length);
 raw=observe(output(),'listening','t1',true);assert.equal(decode(JSON.stringify(raw),p).status,'complete');
 delete raw.targets.t1.centers.listening.primary_A;assert(schemaErrors(raw,p.schema).length);
});
test('role swaps, future evidence, expression counter, duplicate and altered locators rejected',()=>{
 for(const change of [r=>r.targets.t1.centers.listening.primary_B='m0s0',r=>r.targets.t1.centers.listening.primary_A='m1s0',r=>r.targets.t1.centers.listening.context=['m2s0']]){
  const r=observe(output(),'listening','t1',true);change(r);assert.equal(decode(JSON.stringify(r),p).status,'invalid');
 }
 let r=observe(output(),'expression');r.targets.t1.centers.expression.decision='counter_observed';assert(schemaErrors(r,p.schema).length);
 r=observe(output());r.targets.t1.centers.clarity.more_B=['m1s0'];assert.equal(decode(JSON.stringify(r),p).status,'invalid');
 const altered=structuredClone(p);altered.source.messages[1].text='Changed';assert.equal(decode(JSON.stringify(observe(output())),altered).status,'invalid');
 const range=structuredClone(p);range.segments.find(s=>s.id==='m1s0').start=-1;assert.equal(decode(JSON.stringify(observe(output())),range).status,'invalid');
});
test('opening explicit self-repair/reconsideration may use B; no invented A for continuity/listening',()=>{
 const raw=output();raw.targets.t0.centers.reflection={decision:'support_observed',reflection:'Explicație numai pentru testul mecanic.',primary_B:'m0s0',more_B:[]};
 assert.equal(decode(JSON.stringify(raw),p).status,'complete'); // NOT a semantic assertion about this fixture.
 raw.targets.t0.centers.continuity={...raw.targets.t0.centers.reflection};assert(schemaErrors(raw,p.schema).length);
});
test('local text/placeholder checks remain separate from schema; incomplete is not accepted',()=>{
 const r=output();r.targets.t1.centers.expression.missing='MISSING EVIDENCE';assert.equal(schemaErrors(r,p.schema).length,0);
 assert.equal(decode(JSON.stringify(r),p).status,'invalid');assert.equal(decode(JSON.stringify(output()),p,{complete:false}).status,'incomplete');
});
test('one invalid center does not conceal valid cells, but the entire result remains unavailable',()=>{
 const r=observe(output());delete r.targets.t1.centers.clarity.primary_B;const d=decode(JSON.stringify(r),p);
 assert.equal(d.status,'invalid');assert.equal(d.cells.filter(c=>c.valid).length,17);assert.equal(d.cells.filter(c=>!c.valid).length,1);
});
test('real body measured; fixed endpoint/model/limits; bounded response and no retry',async()=>{
 const plan=await transport.plan(source);assert.equal(plan.body.model,transport.MODEL);assert.equal(plan.body.temperature,0);
 assert(plan.size.schemaBytes>0);assert.equal(plan.size.plannedCells,18);assert.equal(plan.inputGuard,Buffer.byteLength(JSON.stringify(plan.body))+4096);
 let calls=0;const fetchImpl=async(url,opts)=>{calls++;assert.equal(url,transport.URL);assert.equal(opts.redirect,'error');return new Response(JSON.stringify({model:transport.MODEL,usage:{prompt_tokens:100,completion_tokens:100},choices:[{finish_reason:'stop',message:{content:JSON.stringify(output(plan.prepared))}}]}));};
 const result=await transport.send(plan,'unit-fake-key',{fetchImpl});assert.equal(result.decoded.status,'complete');assert.equal(calls,1);
 await assert.rejects(transport.send(plan,'unit-fake-key',{fetchImpl:async()=>{calls++;return new Response('secret-error',{status:402});}}),/provider-http-402/);assert.equal(calls,2);
 const ctrl=new AbortController();ctrl.abort();await assert.rejects(transport.send(plan,'unit-fake-key',{fetchImpl,signal:ctrl.signal}),/cancelled/);assert.equal(calls,2);
 await assert.rejects(transport.send(plan,'unit-fake-key',{fetchImpl:async()=>new Response(JSON.stringify({model:transport.MODEL,usage:{prompt_tokens:1,completion_tokens:1},choices:[{finish_reason:'length',message:{content:'{}'}}]}))}),/incomplete/);
 await assert.rejects(transport.send(plan,'unit-fake-key',{fetchImpl:async()=>new Response('x'.repeat(transport.LIMITS.responseBytes+1))}),/too-large/);
});
test('input limits reject without truncating or materializing an unbounded schema',async()=>{
 const many={...source,messages:Array.from({length:13},(_,i)=>({id:'x'+i,author:i%2?'P1':'P2',sentAtMs:i+1,text:'A message.'}))};
 await assert.rejects(transport.plan(many),/input-invalid-or-too-large/);
 const segmented=structuredClone(source);segmented.messages[0].text='x.'.repeat(257);
 await assert.rejects(transport.plan(segmented),/input-invalid-or-too-large/);
});
// The protocol changed deliberately; old source/tests remain in the previous code snapshot.
class MetaDb{
 constructor(){this.values=new Map();}
 transaction(){const tx={pending:0};let timer;const schedule=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!tx.pending)tx.oncomplete?.();},0);};
  const s={get:k=>{const r={};tx.pending++;setTimeout(()=>{r.result=structuredClone(this.values.get(k));r.onsuccess?.();tx.pending--;schedule();},0);return r;},put:(v,k)=>{this.values.set(k,structuredClone(v));schedule();},add:(v,k)=>s.put(v,k),delete:k=>{this.values.delete(k);schedule();}};tx.objectStore=()=>s;schedule();return tx;
 }
}
async function setup(sendOverride,options={}){
 const db=new MemoryDb(),f=await fixture();await seed(db,f);let calls=0;
 const service=createPostanalysisService({db,historicalReserve:987348,getSecret:()=>'unit-key-not-real',send:async(...args)=>{calls++;return sendOverride?sendOverride(...args):stubResult(args[0]);},...options});
 const stores={},clients={};
 for(const uid of ['qa_alice','qa_bob']){const database=new MetaDb(),key=await loadOrCreateLocalContentKey(database,webcrypto),vault=createPreparedPostanalysisVault({database,key,uid,webCrypto:webcrypto});
  stores[uid]={database,vault};clients[uid]=createPreparedPostanalysisClient({uid,vault,isCurrent:()=>true,eventTarget:new EventTarget(),invoke:async data=>({data:await service.handle(request(uid,data))})});}
 await clients.qa_alice.consent(f.roomId,true,f.messages);const c=await clients.qa_bob.consent(f.roomId,true,f.messages);
 db.values.get('conversation_sessions/'+f.roomId).status='ended';return{db,f,service,stores,clients,revision:c.revision,calls:()=>calls};
}
test('full controlled two-client flow; one provider call; encrypted relay; same result and no plaintext',async()=>{
 const x=await setup(),{f,clients}=x;
 const a=await clients.qa_alice.run({...f,ended:true,consentRevision:x.revision}),b=await clients.qa_bob.receive(f.roomId);
 assert.equal(a.version,FLOW_VERSION);assert.equal(a.snapshotDigest,b.snapshotDigest);assert.equal(a.audience,'qa_alice');assert.equal(b.audience,'qa_bob');assert.equal(x.calls(),1);
 assert(a.analysis.cells.some(c=>c.value.label==='support'));assert(b.analysis.cells.some(c=>c.value.label==='counter'));assert(a.analysis.cells.some(c=>c.value.evidence.length>0));
 assert(a.analysis.cells.every(c=>c.author===a.participantRoles.qa_alice));assert(b.analysis.cells.every(c=>c.author===b.participantRoles.qa_bob));
 const j=[...x.db.values].find(([p])=>p.startsWith('postanalysis_jobs/'))[1];assert(j.envelope.recipients.qa_alice.wrappedKeys.qa_alice);assert(j.envelope.recipients.qa_bob.wrappedKeys.qa_bob);
 assert(!JSON.stringify([...x.db.values]).includes(f.messages[0].text));assert(!JSON.stringify([...x.stores.qa_alice.database.values]).includes('Technical stub;'));
 assert(x.db.reads<100,'no per-second full authorization polling');
 await assert.rejects(clients.qa_bob.run({...f,ended:true,consentRevision:x.revision}),/already-saved/);assert.equal(x.calls(),1);
});
test('cancel arriving before job creation prevents reservation and dispatch',async()=>{
 const x=await setup();await x.service.handle(request('qa_bob',{action:'cancel',roomId:x.f.roomId}));
 await assert.rejects(x.clients.qa_alice.run({...x.f,ended:true,consentRevision:x.revision}),/cancelled-before-start/);
 assert.equal(x.calls(),0);assert.equal(x.db.values.get('postanalysis_control/qa_budget').reservedMicroUSD,987348);
});
test('mismatched snapshot is rejected, not silently reassembled',async()=>{
 const x=await setup(),changed=structuredClone(x.f.messages);changed[0].text+=' Alteration.';
 await assert.rejects(x.clients.qa_alice.run({...x.f,messages:changed,ended:true,consentRevision:x.revision}),/snapshot-content-mismatch/);assert.equal(x.calls(),0);
 assert.equal(await digestPostanalysisSnapshot(x.f.roomId,x.f.messages),delivery.snapshotDigest(x.f.roomId,x.f.messages));
});
test('bilateral mismatch, expiry, App Check, participant and active-room gates prevent dispatch',async()=>{
 for(const mode of ['digest','expired','app','outsider','active']){
  const x=await setup(),r=request('qa_alice',{action:'analyse',...x.f,consentRevision:x.revision});
  if(mode==='digest')x.db.values.get('postanalysis_consents/'+x.f.roomId).grants.qa_bob.snapshotDigest='0'.repeat(64);
  if(mode==='expired')x.db.values.get('postanalysis_consents/'+x.f.roomId).grants.qa_bob.expiresAtMs=1;
  if(mode==='app')delete r.app;if(mode==='outsider')r.auth.uid='outsider';
  if(mode==='active')x.db.values.get('conversation_sessions/'+x.f.roomId).status='active';
  await assert.rejects(x.service.handle(r));assert.equal(x.calls(),0);
 }
});
test('known metering survives incomplete or invalid response rejection',async()=>{
 const plan=await transport.plan(source);
 for(const content of [null,'{}']){try{await transport.send(plan,'unit-key',{fetchImpl:async()=>new Response(JSON.stringify({model:transport.MODEL,usage:{prompt_tokens:100,completion_tokens:20},choices:[{finish_reason:content===null?'length':'stop',message:{content}}]}))});assert.fail('must reject');}
  catch(e){assert.equal(e.metering.usage.input,100);assert(e.metering.costMicroUSD>0);}}
 const x=await setup(async()=>{throw Object.assign(Error('provider-result-invalid'),{metering:{usage:{input:100,output:20},costMicroUSD:17,timing:{completeMs:4}}});});
 await assert.rejects(x.clients.qa_alice.run({...x.f,ended:true,consentRevision:x.revision}));
 const j=[...x.db.values].find(([p])=>p.startsWith('postanalysis_jobs/'))[1];assert.equal(j.metering.costMicroUSD,17);assert.equal(j.costUnknown,false);
});
test('listener revocation aborts in-flight provider; known usage and tombstone remain',async()=>{
 let enter,finish;const started=new Promise(r=>enter=r),release=new Promise(r=>finish=r);
 const x=await setup(async(p,k,{signal})=>{enter();await release;assert(signal.aborted);return stubResult(p);});
 const running=x.clients.qa_alice.run({...x.f,ended:true,consentRevision:x.revision});await started;
 await x.clients.qa_bob.revoke(x.f.roomId,x.revision);finish();await assert.rejects(running);
 const j=[...x.db.values].find(([p])=>p.startsWith('postanalysis_jobs/'))[1];assert.equal(j.envelope,null);assert.equal(j.status,'revoked');
});
test('initiator detach does not create second payment; peer and reloaded initiator recover encrypted result',async()=>{
 let enter,finish;const started=new Promise(r=>enter=r),release=new Promise(r=>finish=r);
 const x=await setup(async p=>{enter();await release;return stubResult(p);});
 const running=x.clients.qa_alice.run({...x.f,ended:true,consentRevision:x.revision});await started;x.clients.qa_alice.detach();finish();
 await assert.rejects(running,/not-bound/);const b=await x.clients.qa_bob.receive(x.f.roomId),a=await x.clients.qa_alice.receive(x.f.roomId);
 assert.equal(a.snapshotDigest,b.snapshotDigest);assert.equal(a.audience,'qa_alice');assert.equal(b.audience,'qa_bob');assert.equal(x.calls(),1);
});
test('server revoke and local cleanup are attempted independently',async()=>{
 for(const failSide of ['local','server']){let server=0,local=0;const c=createPreparedPostanalysisClient({uid:'u',isCurrent:()=>true,vault:{revokePostanalysis:async()=>{local++;if(failSide==='local')throw Error('local');}},invoke:async()=>{server++;if(failSide==='server')throw Error('server');return{data:{}};}});
  const r=await c.revoke('qa_room_postanalysis_0001',1);assert.equal(server,1);assert.equal(local,1);assert.equal(r[failSide],'rejected');}
});
test('delivery key is nonextractable; peer key/wrong AAD cannot open ciphertext',async()=>{
 const x=await setup();await x.clients.qa_alice.run({...x.f,ended:true,consentRevision:x.revision});
 const j=[...x.db.values].find(([p])=>p.startsWith('postanalysis_jobs/'))[1],e=structuredClone(j.envelope.recipients.qa_alice);e.aad+='x';
 await assert.rejects(x.stores.qa_alice.vault.openPostanalysisDelivery(x.f.roomId,e,x.revision));
 const pair=[...x.stores.qa_alice.database.values.values()].find(v=>v?.privateKey);assert.equal(pair.privateKey.extractable,false);
 await x.clients.qa_alice.revoke(x.f.roomId,x.revision);assert.equal(await x.stores.qa_alice.vault.getPostanalysis(x.f.roomId),null);
 assert.equal([...x.db.values].find(([p])=>p.startsWith('postanalysis_jobs/'))[1].envelope,null);
});
test('registration is explicit emulator-only; production export absent; timeouts ordered',async()=>{
 const {registerPostanalysisQa}=require('../../../functions/conversation.postanalysis.registration.js');const target={};
 assert.equal(registerPostanalysisQa(target),false);assert.throws(()=>registerPostanalysisQa(target,{enabled:true}),/test-only/);
 assert(registerPostanalysisQa(target,{enabled:true,emulator:true,projectId:'demo-qa'}));assert.equal(typeof target.postanalyseConversationPrepared,'function');
 const index=await readFile('functions/index.js','utf8');assert(!index.includes('conversation.postanalysis.functions'));
 assert(transport.LIMITS.providerMs<transport.LIMITS.backendSeconds*1000);assert(transport.LIMITS.backendSeconds*1000<CALLABLE_TIMEOUT());
});
test('concurrent initiators share one reservation and one dispatch',async()=>{
 const x=await setup(),args={...x.f,ended:true,consentRevision:x.revision};
 const outcomes=await Promise.allSettled([x.clients.qa_alice.run(args),x.clients.qa_bob.run(args)]);
 assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);assert.equal(x.calls(),1);
 assert.equal([...x.db.values.keys()].filter(k=>k.startsWith('postanalysis_jobs/')).length,1);
 assert([...x.db.listeners.values()].every(s=>s.size===0),'listeners released');
});
test('preparation time consumes the same overall deadline; no late dispatch',async()=>{
 let now=Date.now();const x=await setup(undefined,{now:()=>now,makePlan:async source=>{now+=131000;return{source,reservedMicroUSD:1};}});
 await assert.rejects(x.clients.qa_alice.run({...x.f,ended:true,consentRevision:x.revision}),/deadline-before-start/);assert.equal(x.calls(),0);
 const afterAuth=createPostanalysisService({db:x.db,historicalReserve:987348,now:()=>now,startedAtMs:now-131000,getSecret:()=>'unit',send:async()=>assert.fail('no late dispatch')});
 await assert.rejects(afterAuth.handle(request('qa_alice',{action:'analyse',...x.f,consentRevision:x.revision})),/deadline-before-start/);
 const p=await transport.plan(source);for(const ms of [0,120001])await assert.rejects(transport.send(p,'unit',{timeoutMs:ms}),/deadline-before-start/);
});
test('late encryption cannot resurrect a locally revoked result',async()=>{
 const x=await setup(),record=await x.clients.qa_alice.run({...x.f,ended:true,consentRevision:x.revision}),database=x.stores.qa_alice.database,key=database.values.get('content-key');
 let enter,finish;const started=new Promise(r=>enter=r),wait=new Promise(r=>finish=r);
 const vault=createPreparedPostanalysisVault({database,key,uid:'qa_alice',webCrypto:{getRandomValues:a=>webcrypto.getRandomValues(a),subtle:{encrypt:async(...args)=>{enter();await wait;return webcrypto.subtle.encrypt(...args);}}}});
 const saving=vault.savePostanalysis(x.f.roomId,record,()=>true);await started;await vault.revokePostanalysis(x.f.roomId,x.revision);finish();await assert.rejects(saving,/revoked-before-save/);
});
test('the shared cap blocks a concurrent second room, without dispatch or reservation loss',async()=>{
 const x=await setup(),f2=await fixture('qa_room_postanalysis_0002');x.db.values.set('conversation_sessions/'+f2.roomId,{schemaVersion:2,participants:['qa_alice','qa_bob'],status:'ended',encryptionMode:'e2ee-v1'});
 await x.clients.qa_alice.consent(f2.roomId,true,f2.messages);const c=await x.clients.qa_bob.consent(f2.roomId,true,f2.messages);
 const outcomes=await Promise.allSettled([x.clients.qa_alice.run({...x.f,ended:true,consentRevision:x.revision}),x.clients.qa_bob.run({...f2,ended:true,consentRevision:c.revision})]);
 assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);assert(outcomes.some(x=>x.status==='rejected'&&/budget-unavailable/.test(x.reason.message)));assert.equal(x.calls(),1);
 assert(x.db.values.get('postanalysis_control/qa_budget').reservedMicroUSD<=1010000);
});
test('runtime default includes the newly attempted paid probe; stale ledger cannot dispatch',async()=>{
 const x=await setup();let calls=0;const current=createPostanalysisService({db:x.db,getSecret:()=>'unit',send:async()=>{calls++;}});
 const command=request('qa_alice',{action:'analyse',...x.f,consentRevision:x.revision});
 await assert.rejects(current.handle(command),/budget-unavailable/);
 x.db.values.get('postanalysis_control/qa_budget').reservedMicroUSD=1004051;
 await assert.rejects(current.handle(command),/budget-unavailable/);assert.equal(calls,0);
});
test('separate RO/EN UI dictionaries have identical keys and QA uses LanguageProvider',async()=>{
 const ro=(await import('../../../frontend/analysis/postanalysis.copy.ro.mjs')).default,en=(await import('../../../frontend/analysis/postanalysis.copy.en.mjs')).default;
 assert.deepEqual(Object.keys(ro).sort(),Object.keys(en).sort());assert(Object.values(ro).every(Boolean));assert(Object.values(en).every(Boolean));
 const panel=await readFile('tools/qa/deepinfra-postanalysis/flow-panel.mjs','utf8');assert(panel.includes('lp.getText('));
});
function CALLABLE_TIMEOUT(){return 200000;}
