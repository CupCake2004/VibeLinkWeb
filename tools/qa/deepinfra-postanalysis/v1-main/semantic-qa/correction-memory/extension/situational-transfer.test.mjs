import assert from 'node:assert/strict';
import test from 'node:test';
import {compareTrial} from '../evaluate.mjs';
import {DRAFTS,buildVerifiedV4} from './situational-transfer-lessons.mjs';
import {protocolInputs,transferBodies,transferDecision} from './situational-transfer.mjs';

const v=await protocolInputs();
const mock=(accepted=new Set(DRAFTS.map(x=>x.id)))=>({type:'guided-batch-editorial-review',reviewer:{status:'verified'},
 rows:DRAFTS.map(d=>({id:d.source,before:{status:d.kind==='technical-repair'?'technical-invalid':'mechanically-valid',fullCorrect:false,disputed:false},
  after:{fullCorrect:accepted.has(d.id),disputed:false},category:'corrected',regressionInAnyPreviouslyCorrectDimension:false,
  changeExplained:true,concreteChangeReasonVerified:true}))});

test('four novel RO/EN rooms, eligible prefixes and ninety-six frozen judgments without using the prior material',()=>{
 assert.equal(v.evaluation.rooms.length,4);assert.equal(v.evaluation.cells.length,96);assert.equal(v.prepared.length,16);
 assert.deepEqual(v.evaluation.rooms.map(x=>x.language),['ro','ro','en','en']);
 assert(v.prepared.every(p=>p.target.eligibleIds.length===Number(p.target.id.slice(1))+1));
 const referenceOnly=compareTrial(v,{control:new Map(),memory:new Map()},{control:new Map(),memory:new Map()});
 assert(referenceOnly.display.reference.every(x=>Object.keys(x.centers).length===8));
});

test('unverified, regressed, disputed and unexplained revisions cannot become lessons; v3 is unchanged',()=>{
 const draft=mock();draft.rows[0].concreteChangeReasonVerified=false;draft.rows[1].after.fullCorrect=false;
 draft.rows[2].after.disputed=true;draft.rows[3].regressionInAnyPreviouslyCorrectDimension=true;
 const x=buildVerifiedV4(v.base,draft);
 assert.equal(x.sources.length,2);assert.equal(x.rejected.length,4);assert.equal(x.library.lessons.length,v.base.lessons.length+2);
 assert.deepEqual(x.library.lessons.slice(0,v.base.lessons.length),v.base.lessons);
 assert.equal(buildVerifiedV4(v.base,mock(new Set())).library,null);
});

test('every mock-verified draft reaches a predeclared relevant request under common limits; no feedback or answer key travels',()=>{
 const x=buildVerifiedV4(v.base,mock()),p=transferBodies(v,x.library);
 assert.equal(p.parts.length,32);assert(p.audit.bothLanguages);assert(p.audit.exposure.every(x=>x.demonstrated));
 assert(p.audit.exposed.length+p.audit.identical.length===16);
 for(const {bytes,slot} of p.parts){
  const data=JSON.parse(bytes);assert.equal(data.messages.length,2);assert.equal(data.max_tokens,2304);
  assert(slot.extraProxyTokens<=560);assert(slot.selected.every(s=>s.marginalProxyTokens>0));
  assert(!data.messages[0].content.includes('CM-TRANSFER-'));
 }
 const single=buildVerifiedV4(v.base,mock(new Set(['cm4-ro-receipt-not-use'])));
 assert.throws(()=>transferBodies(v,single.library),/both-languages/);
});

test('80/96 fails and 81/96 cannot override unsupported negatives, omissions or loss of prior support',()=>{
 const good={fullCorrect:81,measured:96,falseCounters:3,omissions:2,missedA0:0},before={...good,fullCorrect:76};
 const make=(memory,md={})=>({stats:{control:before,memory},memoryDecision:{lostCounters:[],lostImportant:[],bucketRegression:[],...md}});
 assert(transferDecision(make(good)).passesThisQAOnly);
 assert(!transferDecision(make({...good,fullCorrect:80})).passesThisQAOnly);
 assert(!transferDecision(make({...good,falseCounters:4,omissions:3})).passesThisQAOnly);
 assert(!transferDecision(make(good,{lostCounters:['case']})).passesThisQAOnly);
});
