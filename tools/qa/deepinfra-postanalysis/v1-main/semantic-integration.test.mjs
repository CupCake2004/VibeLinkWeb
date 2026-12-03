import test from 'node:test';
import assert from 'node:assert/strict';
import {hash,prepareDirect} from '../../../../functions/postanalysis-direct/plan.mjs';
import {A0,SEMANTIC,calculateIndicators} from '../../../../frontend/analysis/indicators/calculator.mjs';
import {inspectSemanticRoom,OBSERVATION_VERSION} from '../../../../frontend/analysis/indicators/semantic-observations.mjs';
import {projectAccountAnalysis} from '../../../../frontend/analysis/indicators/structural-window.mjs';
import {deriveE2eeLocalFacts} from '../../../../frontend/analysis/e2ee-ephemeral-facts.mjs';
import {analyticsV1IntegratedQa,analyticsV1RhythmEnabled} from '../../../../frontend/analytics/analytics.v1.mjs';
import {readOnlineQaWindow} from '../../../../frontend/analytics/analytics.account-window.mjs';
import {corpus} from '../v1-local/fixtures.mjs';
import {referenceSemanticRoom} from './semantic-reference-feed.mjs';
import {HOLDOUT,materializeHoldout} from './semantic-holdout.mjs';
import {presentIndicator} from '../../../../frontend/analysis/indicators/presentation.mjs';

const {cases,c}=await corpus();
const fixture=cases.find(x=>x.source.id==='NEW-RO-02').source;
const owner='qa_direct_P2',participant='P2',roomId='demo-current-room',plan=prepareDirect(fixture);
const scope={roomId,owner,participant,plan};
const batch=observations=>({version:OBSERVATION_VERSION,conversationId:roomId,owner,revision:plan.source.revision,
 snapshotDigest:plan.source.snapshotDigest,observations});
const ref=(messageId,author,role)=>({messageId,author,role});
const support={center:'listening',owner,contributionId:'t1',verdict:'support',abstainReason:null,
 sources:[ref('m0','P1','a'),ref('m1','P2','b')],justification:'Întrebarea despre înregistrare pleacă de la metoda de a explica cu voce tare.'};
const accepted={confirmMeaning:()=>true};
const assess=(rows,opts)=>inspectSemanticRoom(scope,batch(rows),opts);
const only=(x)=>x.input.observations[0];

test('contract: an exact actor/role binding alone cannot vote; accepted meaning can',()=>{
 assert.equal(only(assess([support])).outcome,'inconclusive');
 assert.equal(only(assess([support],accepted)).outcome,'support');
 assert.equal(only(assess([{...support,verdict:'counter'}])).outcome,'inconclusive');
 const initial={...support,owner:'qa_direct_P1',contributionId:'t0',sources:[ref('m0','P1','b')]};
 const first={...scope,owner:initial.owner,participant:'P1'};
 const read=row=>inspectSemanticRoom(first,{...batch([row]),owner:initial.owner},accepted);
 assert.equal(only(read(initial)).outcome,'technical-invalid');
 assert.equal(only(read({...initial,center:'clarity'})).outcome,'support');
 assert.equal(only(read({...initial,center:'reflection'})).outcome,'support','no requirement to fabricate an A; semantic review controls credit');
});

test('wrong room, revision, digest, account, source role/author/order and duplicates cannot vote',()=>{
 for(const patch of [{conversationId:'different-room'},{owner:'other'},{revision:12},{snapshotDigest:'other'}]){
  const result=inspectSemanticRoom(scope,{...batch([support]),...patch},accepted);
  assert.equal(result.issues[0].reason,'invalid-semantic-batch-binding');
  assert(result.input.observations.every(x=>x.outcome==='technical-invalid'));
 }
 for(const [row,reason] of [
  [{...support,owner:'other'},'invalid-observation-shape-or-binding'],
  [{...support,sources:[ref('m0','P1','a'),ref('m2','P1','b')]},'outside-eligible-prefix'],
  [{...support,sources:[ref('m0','P2','a'),ref('m1','P2','b')]},'wrong-message-author'],
  [{...support,sources:[ref('m0','P1','history'),ref('m1','P2','b')]},'wrong-evidence-role'],
  [{...support,sources:[ref('m0','P1','a')]},'required-role-missing'],
 ]){
  const result=assess([row],accepted);
  assert.equal(only(result).outcome,'technical-invalid');assert.equal(result.issues[0].reason,reason);
 }
 const brokenPlan=structuredClone(plan);
 brokenPlan.targets.find(t=>t.id==='t1').prefix[0].position=2;
 assert.equal(inspectSemanticRoom({...scope,plan:brokenPlan},batch([support]),accepted).issues[0].reason,'wrong-source-order');
 assert.equal(only(assess([support,support],accepted)).outcome,'technical-invalid');
 const other=assess([{...support,contributionId:'t0'}],accepted);
 assert.equal(other.issues[0].reason,'unexpected-contribution-or-center');assert.deepEqual(other.input.observations,[]);
});

test('abstention, explicit A₀, nonconclusive, absent and invalid are distinct',()=>{
 const absent=inspectSemanticRoom(scope,null).input;
 const base={...support,center:'expression',verdict:'abstain',sources:[],justification:'Nu este identificată o poziție proprie.'};
 assert.equal(absent.observations.length,0);
 assert.equal(only(assess([base],accepted)).outcome,'abstain');
 assert.equal(only(assess([{...base,verdict:'inconclusive'}])).outcome,'inconclusive');
 const a0={...base,abstainReason:A0,sources:[ref('m1','P2','b')]};
 assert.equal(only(assess([a0])).outcome,'inconclusive');
 assert.equal(only(assess([a0],accepted)).abstainReason,A0);
 assert.equal(only(assess([{...a0,verdict:'counter'}],accepted)).outcome,'technical-invalid');
 assert.equal(only(assess([{...base,sources:a0.sources}],accepted)).outcome,'technical-invalid');
 const raw=calculateIndicators({...assess([a0],accepted).input,turns:null}).centers.expression;
 assert.equal(raw.values.raw,0);assert.equal(raw.counts.a0,1);assert.equal(raw.status,'incomplete');assert.equal(raw.value,null);
 const neutral=calculateIndicators({...assess([base],accepted).input,turns:null}).centers.expression;
 assert.equal(neutral.counts.a0,0);assert.equal(neutral.values.raw,null);
});

const fixtures=['NEW-RO-02','FRESH-EN-02','CA-NEW-RO-01'].map(id=>cases.find(x=>x.source.id===id).source);
const roomIds=fixtures.map(x=>x.id),sources=fixtures.map((x,i)=>({roomId:x.id,endedAtMs:i+1,messageCount:x.messages.length,
 completedPulseRounds:0,sharedPulseChoices:0,completedDiscoveryRounds:0,firstTryDiscoveries:0,afterHintDiscoveries:0}));
const batches=fixtures.map(f=>{
 const {input,issues}=referenceSemanticRoom({roomId:f.id,owner,participant,fixture:f,references:c.references});
 assert.equal(issues.length,0);assert.equal(input.observations.length,input.contributions.length*6);return input;
});
const facts=fixtures.map(f=>deriveE2eeLocalFacts({roomId:f.id,ownerUid:owner,messages:f.messages.filter(x=>x.kind==='text').map(m=>
 ({id:'fixture_'+m.id,roomId:f.id,senderUid:m.author===participant?owner:'partner',sentAtMs:m.sentAtMs,body:m.parts.map(p=>p.text).join('')}))}));

test('one matched room/account window, sums before formula, one incomplete center does not block the rest',()=>{
 const progress={roomIds};
 const view=projectAccountAnalysis(progress,facts,{semantic:{owner,batches}});
 assert.equal(view.completed,3);
 assert.deepEqual(Object.keys(view.result.centers),[...SEMANTIC,'reciprocity','rhythm']);
 const {listening,reflection,reciprocity,expression}=view.result.centers;
 assert.deepEqual([listening.counts.support,listening.counts.counter,listening.counts.abstain,listening.counts.inconclusive],[9,2,2,2]);
 assert.equal(listening.value,1000/13);assert.equal(reciprocity.value,50);
 assert.equal(expression.counts.a0,0);assert.equal(reflection.status,'insufficient');assert.equal(reflection.value,null);
 const partial=structuredClone(batches);partial[0].observations=partial[0].observations.filter(x=>!(x.contributionId==='t1'&&x.center==='listening'));
 const incomplete=projectAccountAnalysis(progress,facts,{semantic:{owner,batches:partial}}).result.centers;
 assert.deepEqual([incomplete.listening.status,incomplete.listening.counts.missing,incomplete.listening.value],['incomplete',1,null]);
 assert.equal(incomplete.clarity.value,view.result.centers.clarity.value);
 for(const bad of [[batches[0],batches[1],batches[1]],[batches[0],batches[1],{...batches[2],owner:'other'}],
  [batches[0],batches[1],{...batches[2],conversationId:'fourth'}],[batches[0],batches[1],null]]){
  const centers=projectAccountAnalysis(progress,facts,{semantic:{owner,batches:bad}}).result.centers;
  assert.equal(centers.clarity.status,'unavailable');assert.equal(centers.reciprocity.value,50);
 }
});

test('authenticated loading uses only the first three receipt IDs; no substitution or stale account result',async()=>{
 let current=true;
 const fetches=[];
 const messageSources=[{...sources[0],roomId:'empty',endedAtMs:0,messageCount:0},...sources.slice().reverse(),
  sources[0],{...sources[0],roomId:'fourth',endedAtMs:5}];
 const options={owner,isCurrent:()=>current,ownerAllowed:uid=>uid===owner,fetchPage:async()=>({schemaVersion:2,window:'page',
    source:'conversation-service-v2',generation:1,sources:messageSources,examinedSources:messageSources.length,hasMore:false}),
  openStore:async uid=>{assert.equal(uid,owner);return {getFacts:async id=>facts.find(f=>f.roomId===id),close(){}};},
  fetchSemanticRoom:async({roomId})=>{fetches.push(roomId);return batches.find(x=>x.conversationId===roomId);}};
 const result=await readOnlineQaWindow(options);
 assert.deepEqual(result.roomIds,roomIds);assert.deepEqual(fetches,roomIds);assert.equal(result.view.result.centers.listening.value,1000/13);
 const missing=await readOnlineQaWindow({...options,fetchSemanticRoom:async()=>{throw Error('read-failed');}});
 assert.equal(missing.view.completed,3);assert.equal(missing.view.result.centers.clarity.status,'unavailable');
 assert.equal(missing.view.result.centers.reciprocity.value,50);
 await assert.rejects(readOnlineQaWindow({...options,fetchSemanticRoom:async()=>{current=false;return null;}}),/qa-owner-not-current/);
});

test('one explicit emulator flag enables reference feed and timing; not release or reciprocity pilot',()=>{
 const emulator={qaOnly:true,projectId:'demo-vibelink-direct-v1',externalCallable:false};
 const origin='http://127.0.0.1:5520/frontend/app/app.html?directEmulator=1&analyticsV1=1&analyticsV1IntegratedQa=1';
 for(const mode of [analyticsV1IntegratedQa,analyticsV1RhythmEnabled]){
  assert(mode(new URL(origin),emulator));
  for(const url of [origin+'&analyticsV1Pilot=1',origin.replace('&analyticsV1=1',''),origin.replace('127.0.0.1:5520','example.invalid')])
   assert(!mode(new URL(url),emulator));
  assert(!mode(new URL(origin),null));
 }
});

test('the four fixed RO/EN cases cover 96 bound cells without past data, future evidence or repairs',()=>{
 assert.equal(hash(HOLDOUT),'92b200738d49b08765f83eda87620fa9efdac1dba2edd95111ccb54588e0a16e');
 assert.deepEqual(HOLDOUT.cases.map(x=>x.language),['ro','ro','en','en']);
 const all=[];
 for(const f of HOLDOUT.cases){
  const {source,reference}=materializeHoldout(f),plan=prepareDirect(source);
  assert.equal(plan.targets.length,4);assert.equal(reference.length,24);
  for(const role of source.participants){
   const rows=reference.filter(x=>x.owner===role);
   const {input,issues}=inspectSemanticRoom({roomId:f.id,owner:role,participant:role,plan},
    {version:OBSERVATION_VERSION,conversationId:f.id,owner:role,revision:source.revision,
      snapshotDigest:plan.source.snapshotDigest,observations:rows},accepted);
   assert.deepEqual(issues,[]);
   assert.equal(input.observations.length,12);
   all.push(...input.observations);
  }
 }
 assert.equal(all.length,96);assert.equal(all.filter(x=>x.outcome==='inconclusive').length,1);
 assert(all.some(x=>x.abstainReason===A0));
 for(const center of SEMANTIC){
  assert(all.some(x=>x.center===center&&x.outcome==='support'));
  if(center!=='expression')assert(all.some(x=>x.center===center&&x.outcome==='counter'));
 }
 const owner='P2',roomIds=HOLDOUT.windows[0];
 const source=all.filter(x=>x.owner===owner);
 const make=rows=>roomIds.map(id=>({version:OBSERVATION_VERSION,conversationId:id,owner,contributions:['t1','t3'],
   observations:rows.filter(x=>x.conversationId===id)}));
 const metric=rows=>projectAccountAnalysis({roomIds},[],{semantic:{owner,batches:make(rows)}}).result.centers.listening;
 const changed=outcome=>source.map(x=>x.conversationId===roomIds[0]&&x.contributionId==='t3'&&x.center==='listening'?{...x,outcome}:x);
 const before=metric(source),after=metric(changed('abstain'));
 assert.deepEqual([before.value,after.value,after.value-before.value],[50,60,10]);
 assert.notEqual(presentIndicator(before,'ro').description,presentIndicator(after,'ro').description);
 assert.equal(presentIndicator(metric(changed('technical-invalid')),'en').bar,null);
});
