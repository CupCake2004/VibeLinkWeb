import assert from 'node:assert/strict';
import test from 'node:test';
import {deviceFixtureMetadata,deviceFixtureSource} from './device-observation-fixtures.mjs';
import {buildDeviceProofPlan,createDeviceObservationResolver} from '../../../../frontend/analysis/indicators/device-demonstrated-observations.mjs';
import {verifyFactResponse,VERSION} from '../../../../functions/postanalysis-adaptive/attributed-facts-qa.mjs';
import {prepareDirect} from '../../../../functions/postanalysis-direct/plan.mjs';
import {summarizeDemonstratedFixture} from '../../../../functions/postanalysis-direct/demonstrated-observations-qa.mjs';

const resolve=createDeviceObservationResolver({verifyFactResponse,version:VERSION});
const at=1701000000000,roomId='qa_device_room_1',pair=['qa-device-P1','qa-device-P2'];
const cases=deviceFixtureMetadata();
function input(index,owner=pair[0]){
 const source=deviceFixtureSource(cases[index].id,at);
 const messages=source.messages.map(m=>({id:m.id,roomId,body:m.parts[0].text,
  senderUid:pair[m.author==='P1'?0:1],sentAtMs:m.sentAtMs}));
 return {owner,roomId,expectedParticipants:pair,messages,room:{roomId,participants:pair,status:'ended',
  developmentOnly:true,observationsOnly:true,deviceObservations:true,externalAllowed:false,encryptionMode:'e2ee-v1',
  messageCount:messages.length,contentRevision:messages.length,startedAtMs:at,endedAtMs:at+1000}};
}
test('new RO/EN recordings project only own existing proof codes and agree with the original verifier',()=>{
 const expected=[[['receipt-only'],['offered-choice']],[['clarified-meaning','own-choice'],[]],[[],[]]];
 for(const [index,item] of cases.entries()){
  const fixture={...deviceFixtureSource(item.id,at),status:'ended',mode:'fictional-replay'};
  const snapshotDigest=prepareDirect(fixture).source.snapshotDigest;
  for(const [role,owner] of pair.entries()){
   const result=resolve(input(index,owner));
   assert.deepEqual(result,{version:1,owner,roomId,codes:expected[index][role]});
   assert.deepEqual(result,summarizeDemonstratedFixture({fixture,roomId,owner,participant:'P'+(role+1),snapshotDigest}));
  }
 }
});
test('local body drives the result, not the fixture identity or outputs from the fixture',()=>{
 const original=input(0,pair[1]);
 const localChange={...original,messages:original.messages.map((m,i)=>i===1?{...m,body:'Nora a ales alb.'}:m)};
 assert.deepEqual(resolve(localChange).codes,[]);
 assert.deepEqual(resolve(original).codes,['offered-choice']);
});
test('incomplete, unreadable, foreign, duplicate or unconfirmed sources are never an empty confirmed result',()=>{
 const base=input(0);
 for(const value of [
  {...base,messages:[]},{...base,messages:base.messages.slice(1)},
  {...base,owner:'unrelated-owner'},{...base,room:{...base.room,status:'active'}},{...base,room:{...base.room,deviceObservations:false}},
  {...base,room:{...base.room,contentRevision:0}},
  {...base,messages:[{...base.messages[0],senderUid:'unrelated-author'},...base.messages.slice(1)]},
  {...base,messages:[{...base.messages[0],roomId:'different-room'},...base.messages.slice(1)]},
  {...base,messages:[base.messages[1],...base.messages.slice(1)]},
  {...base,messages:[{...base.messages[0],sentAtMs:base.room.endedAtMs+1},...base.messages.slice(1)]},
  {...base,messages:[{...base.messages[0],body:null},...base.messages.slice(1)]},
 ])assert.equal(resolve(value),null);
 assert.deepEqual(resolve(input(2)).codes,[]);
});
test('proof plans keep earlier prefixes, temporal sorting and whole turns',()=>{
 const baseline=input(0);
 const plan=buildDeviceProofPlan({...baseline,messages:[...baseline.messages].reverse()});
 assert.deepEqual(plan.targets.map(t=>t.author),[pair[0],pair[1],pair[0]]);
 assert.deepEqual(plan.targets.map(t=>t.eligibleIds.length),[1,2,3]);
 assert.deepEqual(plan.targets[1].A,[baseline.messages[0].id]);
 const adjacent=baseline.messages.map(m=>({...m,senderUid:pair[0]}));
 const one=buildDeviceProofPlan({...baseline,messages:adjacent}).targets;
 assert.equal(one.length,1);
 assert.equal(one[0].B.length,3);
});
