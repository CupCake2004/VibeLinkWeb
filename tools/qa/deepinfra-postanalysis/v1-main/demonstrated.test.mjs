import assert from 'node:assert/strict';
import test from 'node:test';
import {prepareDirect} from '../../../../functions/postanalysis-direct/plan.mjs';
import {summarizeDemonstratedFixture} from '../../../../functions/postanalysis-direct/demonstrated-observations-qa.mjs';
import {readDemonstratedSummary,projectDemonstratedRooms} from '../../../../frontend/analysis/indicators/demonstrated-observations-v1.mjs';
import {demonstratedFixtures} from './demonstrated-fixtures.mjs';

const roomId='qa_room_example', result=(fixture,participant,digest=prepareDirect(fixture).source.snapshotDigest)=>
 summarizeDemonstratedFixture({fixture,roomId,owner:'owner-'+participant,participant,snapshotDigest:digest});

test('the three fictional rooms demonstrate own choice, clarification and receipt without votes or text in the envelope',()=>{
 const fixtures=demonstratedFixtures().map(f=>f.source);
 assert.deepEqual(fixtures.map(x=>result(x,'P1').codes),[['offered-choice'],['receipt-only'],[]]);
 assert.deepEqual(fixtures.map(x=>result(x,'P2').codes),[[],['clarified-meaning'],[]]);
 assert.deepEqual(Object.keys(result(fixtures[0],'P1')).sort(),['codes','owner','roomId','version']);
 assert.equal(result(fixtures[0],'P1','wrong digest'),null);
 assert.equal(result(fixtures[0],'P3'),null);
 assert.throws(()=>result({...fixtures[0],mode:'production'},'P1',null),/real-processing-disabled/);
});

test('privacy boundary rejects foreign or free-text summaries; empty and missing are distinct',()=>{
 const fixture=demonstratedFixtures()[0].source,good=result(fixture,'P1'),empty=result(fixture,'P2');
 assert.equal(readDemonstratedSummary(good,{roomId,owner:'owner-P2'}),null);
 assert.equal(readDemonstratedSummary({...good,quote:'forbidden'},{roomId,owner:good.owner}),null);
 assert.equal(readDemonstratedSummary({...good,codes:['unknown']},{roomId,owner:good.owner}),null);
 assert.deepEqual(projectDemonstratedRooms('owner-P2',[roomId,'second','third'],[
  {roomId,status:'factual-only',demonstrated:empty},
  {roomId:'second',status:'factual-only',demonstrated:{...good,roomId:'second'}},
 ]).map(r=>r.status),['none','unavailable','unavailable']);
});
