import assert from 'node:assert/strict';
import test from 'node:test';
import {verifyMain} from './run-attributed-facts-main.mjs';
import {verifyRelaunch} from './run-attributed-facts-relaunch.mjs';
import {assertOwnerApproval} from '../../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';

const prepared=verifyMain();
test('the new approval preserves the exact 16 requests, reference hash, memory and first-pair rules',async()=>{
 const p=await prepared, prior=await verifyRelaunch();
 assert.notEqual(p.sha,prior.sha);assert.equal(p.m.parentManifestSha256,prior.sha);
 for(const key of ['model','memory','evaluationSha256','requests','limits','firstPairGate'])assert.deepEqual(p.m[key],prior.m[key]);
 assert.equal(p.m.maxCalls,16);assert.equal(p.m.plannedCellsPerArm,48);assert.equal(p.m.firstPairGate.extraCalls,0);
 assert.equal(p.m.retry,false);assert.equal(p.m.fallback,false);
});
test('both prior reservations are retained, and the previous approval cannot run the new manifest',async()=>{
 const p=await prepared,b=p.m.budget;
 assert.equal(b.priorCombinedHeldMicroUSD,4158677);assert.equal(b.reserveMicroUSD,62610);
 assert.equal(b.cumulativeCapMicroUSD,4221287);
 assert.throws(()=>assertOwnerApproval(p.sha,String(b.cumulativeCapMicroUSD),p.m.parentManifestSha256,b.cumulativeCapMicroUSD));
 assert.throws(()=>assertOwnerApproval(p.sha,String(b.priorCombinedHeldMicroUSD),p.sha,b.cumulativeCapMicroUSD));
 assert.doesNotThrow(()=>assertOwnerApproval(p.sha,String(b.cumulativeCapMicroUSD),p.sha,b.cumulativeCapMicroUSD));
});
