// Offline release gate. All transport responses are injected; no network or credentials.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {analyzePlanned,buildSource,planCalls,planProductCalls,scoreTargets} from '../../functions-semantic/analysis.mjs';
import {makeSender,reserveForCall} from '../../functions-semantic/deepinfra.mjs';
import {CONTROL,CONSENT_POLICY,consentPath,createSemanticService,sharedTranscriptDigest} from '../../functions-semantic/service.mjs';
import {smokeFixtureDigest,smokePlanDigest} from '../../functions-semantic/smoke.mjs';
import {SHARED_SEMANTIC_PROTOCOL,makeSharedSemanticTranscript,submitSharedSemanticTranscript} from '../../frontend/analysis/indicators/semantic-v2-summary.mjs';
import {projectSixCenters,readLatestSemanticFacts} from '../../frontend/analysis/indicators/six-centers.mjs';

const archive=resolve(process.argv[2]??'../Documentatii si teste/VibeLinkWeb');
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const qa='tools/qa/deepinfra-postanalysis/v1-main/semantic-qa/blind-v13';
const run='output/private-evaluation/2026-12-05-analysis-v1-blind-v13-1';
const corpus=await read(join(archive,qa,'corpus-blind.json'));
let oldCalls=0,keptCalls=0,targets=0;
for(const room of corpus.rooms){
 const {source}=buildSource(room.messages.map((m,i)=>({author:m.author==='P1'?'self':'other',text:m.text,sentAtMs:1800000000000+i*9000})));
 source.language=room.language;
 const previous=planCalls(source),next=planProductCalls(source),answers=new Map(),retained=new Map();
 const key=c=>[c.target,c.arm,c.sample].join('|');
 const nextKeys=new Set(next.calls.map(key));
 for(const c of previous.calls){
  const id=`V13-${room.id}-${c.target.split(':')[1]}-${c.arm}-${c.sample}`;
  const body=await readFile(join(archive,run,`request-${id}.json`));
  assert.ok(body.equals(Buffer.from(JSON.stringify(c.body))),id);
  const saved=await read(join(archive,run,`receipt-${id}.json`));
  const content=saved?.complete&&!saved.failure?JSON.parse(saved.rawEnvelope).choices[0].message.content:null;
  answers.set(key(c),content);
  if(nextKeys.has(key(c)))retained.set(key(c),content);
  else assert.equal(c.arm,'flexibility7','only Flexibility can be skipped');
 }
 for(const p of source.participants)assert.deepEqual(
  scoreTargets(previous.plan,previous.targets.filter(t=>t.author===p),answers),
  scoreTargets(next.plan,next.targets.filter(t=>t.author===p),retained));
 assert.deepEqual(next.calls,previous.calls.filter(c=>nextKeys.has(key(c))));
 oldCalls+=previous.calls.length;keptCalls+=next.calls.length;targets+=next.targets.length;
}
assert.equal(targets,80);
assert.equal(oldCalls,960);
assert.ok(keptCalls<oldCalls);
console.log(JSON.stringify({gate:'v13-parity',targets,oldCalls,keptCalls,skipped:oldCalls-keptCalls}));

const body={model:'qa-model'};
for(const mode of ['timeout',429,503]){
 let invocations=0;
 const send=makeSender({apiKey:'synthetic-key-not-for-network',fetchImpl:async()=>{
  invocations++;
  if(mode==='timeout')throw new Error('simulated deadline');
  return {ok:false,status:mode,json:async()=>({})};
 }});
 assert.deepEqual(await send(body),{content:null,costMicroUSD:null,httpStatus:mode==='timeout'?null:mode,finishReason:null});
 assert.equal(invocations,1);
}
const metered=makeSender({apiKey:'synthetic-key-not-for-network',fetchImpl:async()=>({
 ok:true,status:200,json:async()=>({model:body.model,choices:[{finish_reason:'stop',message:{content:'{}'}}],
  usage:{prompt_tokens:1000,completion_tokens:100}}),
})});
assert.deepEqual(await metered(body),{content:'{}',costMicroUSD:145,httpStatus:200,finishReason:'stop'});
console.log(JSON.stringify({gate:'transport',simulatedFailures:3,attemptsPerFailure:1}));

const P1='qa-owner-1',P2='qa-owner-2',OTHER='qa-outsider',id='qa_shared_room_id',time=1800000000000;
const room={roomId:id,participants:[P2,P1],status:'ended',encryptionMode:'e2ee-v1',productEncrypted:true,
 endedAtMs:time+10,messageCount:4,encryptedMessageCount:4};
const rows=['Shall we use green or blue?','I would use green.','Can you bring the small box?','Yes, I can bring it.'].map((body,i)=>({
 id:String(i).repeat(64),senderUid:i===1?P2:P1,body,semanticRelayAtMs:time+Math.floor(i/2),sentAtMs:time+i*10,
}));
const transcript=await makeSharedSemanticTranscript(room,rows,P1);
const fromPeer=await makeSharedSemanticTranscript(room,[...rows].reverse().map(m=>({...m,sentAtMs:m.sentAtMs+877})),P2);
assert.deepEqual(fromPeer,transcript);
assert.equal(transcript.digest,sharedTranscriptDigest(id,transcript.messages));
assert.equal(await makeSharedSemanticTranscript(room,rows.slice(1),P1),null);
assert.equal(await makeSharedSemanticTranscript(room,rows.map(r=>({...r,semanticRelayAtMs:undefined})),P1),null);

function dbMock(){
 const map=new Map(Object.entries({
  [CONTROL]:{schemaVersion:1,enabled:true,dailyBudgetMicroUSD:5000000,perUserDailyRooms:10},
  ['conversation_sessions/'+id]:room,
  [consentPath(P1)]:{policy:CONSENT_POLICY,enabled:true},
  [consentPath(P2)]:{policy:CONSENT_POLICY,enabled:true},
 }));
 const ref=key=>({key,get:async()=>({data:()=>structuredClone(map.get(key))})});
 let tail=Promise.resolve();
 return {map,doc:ref,runTransaction(fn){
  const task=tail.then(async()=>{
   const writes=new Map();
   const result=await fn({get:r=>{assert.equal(writes.size,0,'Firestore reads precede writes');return r.get();},
    set:(r,value,options)=>writes.set(r.key,options?.merge?{...(writes.get(r.key)??map.get(r.key)??{}),...structuredClone(value)}:structuredClone(value))});
   for(const [key,value] of writes)map.set(key,value);
   return result;
  });
  tail=task.catch(()=>{});
  return task;
 }};
}
const req=(uid,data,app={appId:'qa-fake'})=>({app,auth:{uid,token:{email_verified:true,firebase:{sign_in_provider:'password'}}},data});
const data=(op,fields={})=>({roomId:id,protocol:SHARED_SEMANTIC_PROTOCOL,op,...fields});
const att=(digest=transcript.digest)=>data('attest',{digest,count:4});
const rejected=(p,reason)=>assert.rejects(p,e=>e.reason===reason);
const normal={state:'waiting'};
const db=dbMock();let batches=0,modelCalls=0,expectedReserve=0;
const service=createSemanticService({db,now:()=>time+100,analyze:async opts=>{
 batches++;
 assert(opts.stopAfterConsecutiveFailures==null&&opts.onCall==null,'production must not use the smoke stop rule');
 expectedReserve=opts.planned.calls.reduce((sum,c)=>sum+reserveForCall(c.body),0);
 return analyzePlanned({...opts,send:async()=>{modelCalls++;return {content:'{}',costMicroUSD:null};}});
}});
const call=(uid,d)=>service.handle(req(uid,d));
await rejected(call(OTHER,att()),'not-participant');
await rejected(service.handle(req(P1,att(),null)),'app-check-required');
await rejected(call(P1,{roomId:id,messages:transcript.messages}),'client-update-required');
await rejected(service.consent(req(P1,{mode:'set',enabled:true})),'consent-notice-update-required');
assert.deepEqual(await call(P1,att()),normal);
assert.deepEqual(await call(P1,data('claim')),normal);
assert.equal((await call(P2,att())).state,'ready');
const claims=await Promise.all([call(P1,data('claim')),call(P2,data('claim'))]);
assert.deepEqual(claims.map(x=>x.state).sort(),['claimed','upload']);
const winner=claims[0].state==='upload'?P1:P2,loser=winner===P1?P2:P1;
const claim=claims.find(x=>x.state==='upload').claim;
const upload=data('submit',{claim,messages:transcript.messages});
await rejected(call(loser,upload),'upload-not-claimed');
const changed=transcript.messages.map((m,i)=>i===1?{...m,text:'I would use blue.'}:m);
await rejected(call(winner,data('submit',{claim,messages:changed})),'transcript-digest-mismatch');
assert.equal(batches,0);
const dispatch=await Promise.allSettled([call(winner,upload),call(winner,upload)]);
assert.equal(batches,1);
assert.ok(modelCalls>0);
for(const p of [P1,P2]){
 const status=await call(p,data('status'));
 assert.equal(status.state,'completed');assert.equal(status.result.ownTurns,p===P1?2:1);
}
assert.ok(dispatch.some(r=>r.status==='fulfilled'&&r.value.state==='completed'));
const snapshot=JSON.stringify([...db.map]);
for(const row of rows)assert.ok(!snapshot.includes(row.body));
assert.ok(!snapshot.includes(transcript.digest)&&!snapshot.includes(claim));
const budget=[...db.map].find(([k])=>k.startsWith('semantic_analysis_budget/'))[1];
assert.ok(expectedReserve>900*modelCalls,'the lower bound is not the reserve for these prompts');
assert.deepEqual(budget,{reservedMicroUSD:0,spentMicroUSD:expectedReserve});
const resultKeys=[...db.map.keys()].filter(k=>k.includes('/semanticJobs/'));
const k1=resultKeys.find(k=>k.startsWith('users/'+P1+'/'));
const saved=structuredClone(db.map.get(k1));
db.map.get(k1).result.ownTurns++;
assert.equal((await call(P1,data('status'))).state,'unavailable');
assert.equal((await call(P2,data('status'))).result.ownTurns,1);
db.map.set(k1,saved);
await call(P1,data('ack'));
assert.equal((await call(P1,data('status'))).state,'unavailable');
assert.equal((await call(P2,data('status'))).result.ownTurns,1);
await call(P2,data('ack'));
assert.ok(resultKeys.every(k=>db.map.get(k).result===undefined));

const conflictDb=dbMock(),conflict=createSemanticService({db:conflictDb,analyze:()=>assert.fail('unexpected inference')});
await conflict.handle(req(P1,att()));
assert.equal((await conflict.handle(req(P2,att('f'.repeat(64))))).state,'mismatch');
assert.equal((await conflict.handle(req(P2,data('claim')))).state,'mismatch');
conflictDb.map.set(consentPath(P2),{enabled:false,policy:CONSENT_POLICY});
await rejected(conflict.handle(req(P1,data('status'))),'consent-missing');
const tightDb=dbMock(),tight=createSemanticService({db:tightDb,analyze:()=>assert.fail('budget should block inference')});
tightDb.map.get(CONTROL).dailyBudgetMicroUSD=expectedReserve-1;
await tight.handle(req(P1,att()));await tight.handle(req(P2,att()));
const tightClaim=(await tight.handle(req(P1,data('claim')))).claim;
assert.equal((await tight.handle(req(P1,data('submit',{claim:tightClaim,messages:transcript.messages})))).state,'limit');
assert.equal((await tight.handle(req(P2,data('claim')))).state,'limit');
const scopedDb=dbMock(),utc=new Date(time).toISOString().slice(0,10),candidate=transcript.messages;
const planned=planProductCalls(buildSource(candidate.map(m=>({author:m.slot===0?'self':'other',text:m.text,sentAtMs:m.relayAtMs}))).source);
const digest=smokeFixtureDigest(candidate);
const pinned={planDigest:smokePlanDigest(planned.calls),calls:planned.calls.length,reserveMicroUSD:expectedReserve};
scopedDb.map.get(CONTROL).qaSmoke={schemaVersion:1,runId:'4'.repeat(64),day:utc,expiresAtMs:time+1000,
 uids:[P1,P2],fixtures:{[digest]:pinned,['a'.repeat(64)]:pinned,['b'.repeat(64)]:pinned}};
let scopedTime=time,scopedJobs=0;
const scoped=createSemanticService({db:scopedDb,now:()=>scopedTime,analyze:async opts=>{
 scopedJobs++;
 assert(opts.stopAfterConsecutiveFailures===3&&opts.concurrency===4&&typeof opts.onCall==='function','smoke options missing');
 return analyzePlanned({...opts,send:async()=>({content:'{}',costMicroUSD:0,httpStatus:200,finishReason:'stop'})});
}});
async function tryScoped(roomId,messages){
 const attestDigest=sharedTranscriptDigest(roomId,messages);
 const call=(uid,d)=>scoped.handle(req(uid,{...d,roomId}));
 await call(P1,att(attestDigest));await call(P2,att(attestDigest));
 const state=await call(P2,data('claim'));
 return call(P2,data('submit',{claim:state.claim,messages}));
}
const room2=id+'_new',room3=id+'_other';
for(const roomId of [room2,room3])scopedDb.map.set('conversation_sessions/'+roomId,{...room,roomId});
await rejected(tryScoped(room3,changed),'semantic-qa-transcript-not-approved');
assert.equal((await tryScoped(id,candidate)).state,'completed');
{
 const slotPath='semantic_analysis_smoke_runs/'+'4'.repeat(64)+'/fixtures/'+digest,slot=scopedDb.map.get(slotPath);
 assert(slot&&slot.roomId===id&&slot.calls===planned.calls.length&&slot.reserveMicroUSD===expectedReserve,'slot proof kept after merge');
 assert(slot.receipts===planned.calls.length&&slot.ok===planned.calls.length&&slot.failed===0&&slot.notSent===0&&slot.stoppedEarly===false);
 const calls=[...scopedDb.map.keys()].filter(k=>k.startsWith(slotPath+'/calls/'));
 assert.equal(calls.length,planned.calls.length,'one receipt per call');
 const one=scopedDb.map.get(calls[0]);
 assert.deepEqual(Object.keys(one).sort(),['arm','costMicroUSD','finishReason','httpStatus','index','outcome','sample','target']);
 assert(!JSON.stringify([...scopedDb.map.values()]).includes(candidate[0].text),'no transcript text in Firestore');
 console.log(JSON.stringify({gate:'smoke-receipts',receipts:calls.length,stopRule:3,concurrency:4}));
}
await rejected(tryScoped(room2,candidate),'semantic-qa-fixture-already-used');
scopedTime+=1500;
await rejected(scoped.handle(req(P1,data('status'))),'semantic-qa-window-restricted');
assert.equal(scopedJobs,1);
let http=[];
await assert.rejects(submitSharedSemanticTranscript({...transcript,roomId:id,isCurrent:()=>true,signal:new AbortController().signal,
 call:async d=>{
  http.push(d);
  if(d.op==='attest')return {state:'ready'};
  if(d.op==='claim')return {state:'upload',claim};
  throw new Error('uncertain network failure');
 }}));
assert.deepEqual(http.map(x=>x.op),['attest','claim','submit']);
assert.equal(http.filter(x=>'messages' in x).length,1);
console.log(JSON.stringify({gate:'shared-job',batches,simulatedModelCalls:modelCalls,cloudModelCalls:0,isolatedResults:2,acked:2,
 simulatedReserveMicroUSD:expectedReserve,guardedJobs:scopedJobs}));

const center={eligible:3,support:2,counter:1,a0:0,abstain:0,unavailable:0};
const facts=i=>{
 const roomId='qa_window_'+i;
 return {roomId,status:'factual-only',coverage:{messages:4},productSemanticV2:{
  version:2,engine:'semantic-product-v1',roomId,owner:i===6?P2:P1,ownTurns:3,
  centers:Object.fromEntries(['listening','expression','curiosity','flexibility'].map(c=>[c,center])),
 }};
};
const first=[1,2,3].map(i=>facts(i).roomId);
const sources=[5,4,3,7,6,2,1,7,8].map(i=>({roomId:facts(i).roomId,endedAtMs:time+i,messageCount:i===8?0:4}));
const semanticFacts=await readLatestSemanticFacts({sources,owner:P1,isCurrent:()=>true,getFacts:async id=>{
 const i=+id.split('_').at(-1);
 return i===7?null:facts(i);
}});
assert.deepEqual(semanticFacts.map(f=>f.roomId),[5,4,3].map(i=>facts(i).roomId));
const structural={reciprocity:{value:60},rhythm:{medianMs:5000}};
const v=projectSixCenters({result:{centers:structural}},{roomIds:first,owner:P1,localFacts:[],semanticFacts});
assert.equal(v.result.centers.listening.counts.support,6);
assert.equal(v.result.centers.reciprocity,structural.reciprocity);
assert.equal(v.result.centers.rhythm,structural.rhythm);
console.log(JSON.stringify({gate:'separate-windows',structural:first,semantic:semanticFacts.map(f=>f.roomId)}));
{
 // An unused upload right is released after STALE_CLAIM_MS; the other participant can send.
 const staleDb=dbMock();let t=time+100;
 const svc=createSemanticService({db:staleDb,now:()=>t,analyze:async opts=>analyzePlanned({...opts,
  send:async()=>({content:'{}',costMicroUSD:0,httpStatus:200,finishReason:'stop'})})});
 const c=(uid,d)=>svc.handle(req(uid,d));
 await c(P1,att());await c(P2,att());
 assert.equal((await c(P1,data('claim'))).state,'upload');
 assert.equal((await c(P2,data('claim'))).state,'claimed');
 t+=46000;
 const second=await c(P2,data('claim'));
 assert.equal(second.state,'upload','stale upload right released');
 assert.equal((await c(P2,data('submit',{claim:second.claim,messages:transcript.messages}))).state,'completed');
 console.log(JSON.stringify({gate:'stale-claim',releasedAfterMs:46000}));
}
