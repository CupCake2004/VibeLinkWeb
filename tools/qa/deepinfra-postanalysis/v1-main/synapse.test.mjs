import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {loadFactualOverview} from '../../../../frontend/analytics/analytics.factual.mjs';
import {createAccountAnalysisSession,onlineQaRequested,readOnlineQaWindow} from '../../../../frontend/analytics/analytics.account-window.mjs';
import {DIRECT_QA_UIDS} from '../../../../frontend/analysis/direct-base/pilot/gate.mjs';
import {deriveAccountWindowTiming,projectAccountAnalysis} from '../../../../frontend/analysis/indicators/structural-window.mjs';
import {deriveE2eeLocalFacts} from '../../../../frontend/analysis/e2ee-ephemeral-facts.mjs';
import {indicatorNode} from '../../../../frontend/analysis/indicators/synapse.mjs';
import {calculateIndicators} from '../../../../frontend/analysis/indicators/calculator.mjs';
import {mathControl} from '../v1-indicators/fixtures.mjs';

const {buildConversationFactsPage}=createRequire(new URL('../../../../functions/package.json',import.meta.url))('./conversation.analysis');
const entry=(uid,roomId,endedAtMs,messageCount=1,status='ended')=>({roomId,source:{schemaVersion:1,source:'conversation-service-v2',uid,roomId,endedAtMs,messageCount,status}});
const response=(uid,rows,extra={})=>buildConversationFactsPage(uid,rows,{examinedSources:rows.length,generation:1,...extra});

test('the real page projection excludes active and foreign-account receipts',()=>{
 for(const [owner,foreign] of [['P1','P2'],['P2','P1']]){
  const r=response(owner,[entry(owner,'own',50),entry(owner,'open',20,1,'active'),entry(foreign,'foreign',10)]);
  assert.deepEqual(r.sources.map(s=>s.roomId),['own']);
 }
});

test('loader keeps distinct IDs across pages; ends ascending, ID tie-break, exclusion of zero messages',async()=>{
 for(const owner of ['P1','P2']){
  const tied=entry(owner,owner+'-b',40);
  const pages=[response(owner,[entry(owner,owner+'-z',90),tied,entry(owner,owner+'-empty',1,0)],{nextCursor:'cursor',hasMore:true}),
    response(owner,[entry(owner,owner+'-a',40),entry(owner,owner+'-early',2),tied])];
  const calls=[];const o=await loadFactualOverview((cursor,generation)=>{calls.push([cursor,generation]);return pages.shift();});
  assert.deepEqual(calls,[[null,null],['cursor',1]]);
  assert.deepEqual(o.sources.map(s=>s.roomId),[owner+'-empty',owner+'-early',owner+'-a',owner+'-b',owner+'-z']);
  assert.deepEqual(o.roomIds,[owner+'-early',owner+'-a',owner+'-b']);
  assert.equal(o.coverage.completedSessions,5); // historical factual totals are unchanged
 }
});

test('conflicting duplicate receipts fail and a retried generation discards the first scan',async()=>{
 const conflict=[response('P1',[entry('P1','same',1)],{nextCursor:'old',hasMore:true}),response('P1',[entry('P1','same',9)])];
 await assert.rejects(loadFactualOverview(()=>conflict.shift()),/conflicting-factual-room/);
 const changed=[response('P1',[entry('P1','old',1)],{nextCursor:'old',hasMore:true}),response('P1',[],{generation:2}),
  response('P1',[entry('P1','new',9)],{generation:2})];
 assert.deepEqual((await loadFactualOverview(()=>changed.shift())).roomIds,['new']);
});

function factsFor(roomId,times,ownerUid){
 const messages=times.map(([senderUid,sentAtMs],i)=>({id:`message_${i}`,roomId,body:'Text fictiv',senderUid,sentAtMs}));
 const facts=deriveE2eeLocalFacts({roomId,ownerUid,messages});
 return {...facts,windowTiming:deriveAccountWindowTiming(messages,ownerUid,facts.structuralObservations)};
}
test('only own positive within-room intervals survive; medians alone cannot be averaged',()=>{
 const list=[factsFor('window_a',[['P1',1],['P2',2],['P1',2002],['P2',2002]],'P1'),
  factsFor('window_b',[['P2',9],['P1',4009]],'P1'),
  factsFor('window_c',[['P2',1],['P1',9001],['P2',1809002],['P1',1810002]],'P1')];
 const progress={roomIds:list.map(f=>f.roomId)},out=projectAccountAnalysis(progress,list);
 assert.deepEqual(list.map(f=>f.windowTiming.selfIntervalsMs),[[2000],[4000],[1000,9000]]);
 assert.equal(out.result.centers.rhythm.value,3);assert.equal(out.result.centers.rhythm.samples,4);
 assert.equal(out.result.centers.clarity.status,'not-validated');
 const summariesOnly=list.map(({windowTiming,...f})=>f);
 assert.equal(projectAccountAnalysis(progress,summariesOnly).result.centers.rhythm.status,'unavailable');
 assert.equal(projectAccountAnalysis(progress,summariesOnly).result.centers.reciprocity.status,'visible');
 assert.equal(projectAccountAnalysis({roomIds:progress.roomIds.slice(0,2)},list).result,null);
 const newProfile=projectAccountAnalysis(progress,[]);
 assert(newProfile.unlocked&&newProfile.completed===3);
 for(const c of ['reciprocity','rhythm']){
  assert.equal(newProfile.result.centers[c].status,'unavailable');
  assert.equal(projectAccountAnalysis(progress,[...list.slice(1),{...list[0],roomId:'window_d'}]).result.centers[c].status,'unavailable');
 }
});

test('measured low percentage, missing and Rhythm are not the same node state',()=>{
 const node=codes=>indicatorNode(calculateIndicators(mathControl(codes)).centers.listening);
 assert.equal(node('CCC').status,'measured');assert.equal(node('CCC').tone,.2);
 assert.equal(node('CCC').value,20);assert.equal(node('SSM').tone,-2);assert.equal(node('SSM').value,null);
 const rhythm=indicatorNode({center:'rhythm',status:'visible',samples:3,value:18});
 assert.equal(rhythm.value,null);assert.match(rhythm.label,/18 s/);assert.equal(rhythm.status,'timing');
});

test('the online diagnostic requires loopback and excludes all replay and inference flags',()=>{
 const url='http://127.0.0.1:5501/frontend/analytics/qa-online.html?conversationV2Pilot=1&onlineAnalysisQa=1';
 assert.equal(onlineQaRequested(new URL(url)),true);
 for(const candidate of [url.replace('127.0.0.1','example.org'),url.replace('onlineAnalysisQa=1','onlineAnalysisQa=0'),
  ...['directPilot','directEmulator','directReplayDetails'].map(key=>url+'&'+key+'=1')]){
  assert.equal(onlineQaRequested(new URL(candidate)),false);
 }
});

test('authenticated online adapter preserves 3/3 without summaries and uses only the selected rooms and account',async()=>{
 for(const owner of DIRECT_QA_UIDS){
  const fetched=[], reads=[];let closed=0;
  const page=response(owner,[entry(owner,'ignored-zero',1,0),entry(owner,'first',2),
   entry(owner,'later',90),entry(owner,'third',3),entry(owner,'second',3)]);
  const result=await readOnlineQaWindow({owner,isCurrent:()=>true,fetchPage:async payload=>{fetched.push(payload);return page;},
   openStore:async uid=>{assert.equal(uid,owner);return {getFacts:async id=>{reads.push(id);return null;},close:()=>closed++};}});
  assert.deepEqual(fetched,[{cursor:null,generation:null}]);
  assert.deepEqual(reads,['first','second','third']);assert.deepEqual(result.roomIds,reads);
  assert.equal(result.receipts,5);assert.equal(result.eligible,4);assert.equal(result.localSummaries,0);assert.equal(closed,1);
  assert.equal(result.view.completed,3);assert.equal(result.view.unlocked,true);
  for(const center of ['reciprocity','rhythm'])assert.equal(result.view.result.centers[center].status,'unavailable');
 }
});

test('the online adapter does not publish a response that arrives after account change or call for a non-QA identity',async()=>{
 let current=true;
 const owner=DIRECT_QA_UIDS[0],openStore=()=>assert.fail('must not open after auth change');
 await assert.rejects(readOnlineQaWindow({owner,isCurrent:()=>current,openStore,fetchPage:async()=>{
  current=false;return response(owner,[entry(owner,'first',2)]);
 }}),/qa-owner-not-current/);
 await assert.rejects(readOnlineQaWindow({owner:'outside-qa',isCurrent:()=>true,
  fetchPage:()=>assert.fail('must not call for a non-QA identity'),openStore}),/qa-owner-not-current/);
});

test('the gated Analytics session clears old data on account change, coalesces reads and ignores the old response',async()=>{
 const [p1,p2]=DIRECT_QA_UIDS;
 let current=p1;
 const states=[],calls=[],stores=[];
 const session=createAccountAnalysisSession({getCurrentOwner:()=>current,onChange:s=>states.push(s),
  fetchPage:payload=>new Promise(resolve=>calls.push({owner:current,payload,resolve})),
  openStore:async owner=>{stores.push(owner);return {getFacts:async()=>null,close(){}};}});
 const first=session.setOwner(p1);
 session.refresh();assert.equal(calls.length,1);
 session.setOwner(null);assert.deepEqual(states.at(-1),{phase:'signed-out',result:null});
 current=p2;
 const second=session.setOwner(p2);
 assert.deepEqual(states.at(-1),{phase:'loading',result:null});
 assert.equal(calls.length,2);
 assert.deepEqual(calls.map(c=>c.payload),[{cursor:null,generation:null},{cursor:null,generation:null}]);
 calls[1].resolve(response(p2,[entry(p2,'p2-one',1),entry(p2,'p2-two',2),entry(p2,'p2-three',3)]));
 await second;
 calls[0].resolve(response(p1,[entry(p1,'p1-one',1)]));
 await first;
 assert.deepEqual(stores,[p2]);assert.equal(states.at(-1).phase,'ready');
 assert.deepEqual(states.at(-1).result.roomIds,['p2-one','p2-two','p2-three']);
 assert.equal(states.at(-1).result.view.completed,3);
 current='ordinary-account';session.setOwner(current);session.refresh();
 assert.deepEqual(states.at(-1),{phase:'denied',result:null});assert.equal(calls.length,2);
 session.destroy();session.setOwner(p1);assert.equal(calls.length,2);
});

test('server denial or transport failure is not shown as 0/3; explicit refresh recovers',async()=>{
 const owner=DIRECT_QA_UIDS[0],states=[];let calls=0;
 const session=createAccountAnalysisSession({getCurrentOwner:()=>owner,onChange:s=>states.push(s),
  openStore:()=>assert.fail('locked or failed progress must not open the store'),fetchPage:async()=>{
   calls++;
   if(calls===1)throw Object.assign(Error(),{details:{reason:'conversation-v2-disabled'}});
   if(calls===2)throw Error('transport-failed');
   return response(owner,[]);
  }});
 await session.setOwner(owner);assert.deepEqual(states.at(-1),{phase:'denied',result:null});
 await session.refresh();assert.deepEqual(states.at(-1),{phase:'error',result:null});
 await session.refresh();assert.equal(states.at(-1).phase,'ready');
 assert.equal(states.at(-1).result.view.completed,0);
 session.destroy();
});
