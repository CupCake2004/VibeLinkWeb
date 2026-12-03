import assert from 'node:assert/strict';
import {join} from 'node:path';
import {ROOT} from '../plan.mjs';
import {writeJson} from '../correction-memory/extension/guided-batch.mjs';
import {materializeHoldout} from '../../semantic-holdout.mjs';
import {prepareDirect,hash} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {calculateIndicators} from '../../../../../../frontend/analysis/indicators/calculator.mjs';
import {deriveStructuralObservations} from '../../../../../../frontend/analysis/structural-observations.mjs';
import {createPilotReportService} from '../../../../../../functions/postanalysis-adaptive/pilot-report.mjs';
import {localAtomicMemoryStore} from '../../../../../../functions/postanalysis-adaptive/memory.mjs';
import {fixedFixtures} from './holdouts.mjs';
import {buildFirstResponsePlans} from './first-response-plans.mjs';

assert.deepEqual(process.argv.slice(2),['--write-offline']);
const out=join(ROOT,'output/private-evaluation/2026-11-21-analysis-v1-adaptive-offline-1');
const fixtures=fixedFixtures(),b=await buildFirstResponsePlans(),runs=[...b.paired.evaluation,...b.final.evaluation];
const byId=new Map([...fixtures.pairing,...fixtures.final].map(f=>[f.id,f]));
const structural=runs.map(u=>{
 const p=prepareDirect(materializeHoldout(byId.get(u.analysisId)).source);
 const facts=deriveStructuralObservations({ownerUid:u.owner,turns:p.structuralTurns}),e=u.structuralExpectation;
 const {centers}=calculateIndicators({conversationId:u.analysisId,owner:u.owner,contributions:u.contributions,observations:[],turns:p.structuralTurns});
 assert.equal(facts.reciprocity.ownTurnShare,e.reciprocityShare);assert.equal(centers.reciprocity.value,100*e.reciprocityShare);
 assert.equal(centers.reciprocity.ownTurns,e.ownTurns);assert.equal(centers.reciprocity.totalTurns,e.turns);
 assert.equal(facts.rhythm.selfReplyTiming.samples,e.replySamples);assert.equal(facts.rhythm.selfReplyTiming.medianMs,e.medianReplyMs);
 assert.equal(centers.rhythm.status,'insufficient');assert.equal(centers.rhythm.value,null);
 return {analysisId:u.analysisId,owner:u.owner,centers:{reciprocity:centers.reciprocity,rhythm:centers.rhythm},diagnosticMedianMs:e.medianReplyMs,timesSynthetic:true};
});
assert.equal(structural.length,108);
await writeJson(out,'structural-plan-checks.json',{runs:structural,ok:structural.length,providerCalls:0});

const cohort=Array.from({length:100},(_,i)=>({participantKey:hash(['fictitious-account',i]),analysisKey:hash(['fictitious-analysis',i])}));
let now=1_000;const store=localAtomicMemoryStore(),s=createPilotReportService({store,now:()=>now,authorize:p=>p==='qa-server'});
await s.initialize('qa-server',cohort,2_000);
const six=(first,otherwise)=>Array.from({length:6},(_,i)=>({grade:i===0?first:otherwise}));
const okay={score:1,status:'supported'},bad={score:0,status:'meaning-error'},unknown={score:null,status:'unverified'},invalid={score:null,status:'technical-invalid'};
for(const [i,item] of cohort.slice(0,96).entries()){
 const first=i<70?okay:i<80?bad:i<90?unknown:invalid,final=i<80?okay:first;
 await s.record('qa-server',{...item,memoryVersion:i<40?'qa-memory-1':'qa-memory-2',rows:[{first:six(first,okay),final:six(final,okay)}]});
}
now=2_000;const report=await s.scheduledClose('qa-server');
assert.equal(report.before.denominator,100);assert.equal(report.after.missingAnalyses,4);
assert.equal(report.before.integral,70);assert.equal(report.after.integral,80);assert(report.adaptive&&!report.latestVersionQualityEstablished);
await writeJson(out,'pilot-100-simulat.json',{realUsers:0,providerCalls:0,provenance:'fabricated grade summaries, not an inference, not 100 product users',report});
console.log(JSON.stringify({providerCalls:0,structuralVerified:108,testPilotDenominator:100,testPilotReceived:96}));
