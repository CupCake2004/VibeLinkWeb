// Prepared QA timing only. No cloud writes, provider calls or job continuation.
import assert from 'node:assert/strict';
import {checkPilotPolicy} from '../../../../../functions/postanalysis-direct/pilot-policy.mjs';
export const TIMING=Object.freeze({version:'direct-pilot-timing-20m-1',jobMs:1200000,providerMs:390000,finalizationMs:10000,callableSeconds:1230,clientMs:1240000});
export function prepareTimingPolicy(current){
 assert(checkPilotPolicy(current).ready,'existing-policy-invalid');
 const next={...current,totalTimeoutMs:TIMING.jobMs};
 assert.equal(next.providerTimeoutMs,TIMING.providerMs,'provider-window-must-remain-390s');
 assert(checkPilotPolicy(next).ready,'prepared-timing-invalid');
 return next;
}
export function continuationInventory(receipt){
 assert.equal(receipt.state,'partial','partial-receipt-required');
 assert.equal(receipt.costUnknown,false,'unknown-cost-stop');
 const rows=receipt.progress?.requests;assert(Array.isArray(rows)&&rows.length===12,'full-12-request-inventory-required');
 assert(rows.every((r,i)=>r.index===i&&typeof r.requestSha256==='string'&&/^[a-f0-9]{64}$/.test(r.requestSha256)&&Number.isSafeInteger(r.reservedMicroUSD)&&r.reservedMicroUSD>0),'invalid-request-inventory');
 const kept=rows.filter(r=>r.state==='complete'),pending=rows.filter(r=>r.state==='not-sent');
 assert.equal(kept.length,5,'expected-five-complete');assert.equal(pending.length,7,'expected-seven-never-sent');
 assert(pending.every(r=>r.costStatus==='not-incurred'&&r.reason==='not-sent-job-deadline'),'only-proven-never-sent-requests-eligible');
 const reserve=pending.reduce((n,r)=>n+r.reservedMicroUSD,0),b=receipt.budget;
 assert(Number.isSafeInteger(b?.capMicroUSD)&&Number.isSafeInteger(b?.reservedMicroUSD)&&b.reservedMicroUSD<=b.capMicroUSD,'budget-inventory-invalid');
 return{retained:kept.map(r=>({index:r.index,target:r.target,requestSha256:r.requestSha256})),neverSent:pending.map(r=>({index:r.index,target:r.target,requestSha256:r.requestSha256,reservedMicroUSD:r.reservedMicroUSD})),newConservativeReserveMicroUSD:reserve,currentHeadroomMicroUSD:b.capMicroUSD-b.reservedMicroUSD,additionalCapMicroUSD:Math.max(0,b.reservedMicroUSD+reserve-b.capMicroUSD),requiredCumulativeCapMicroUSD:b.reservedMicroUSD+reserve,originalReservationsReleased:false,exactBodiesAvailable:false,executable:false,reason:'Original immutable source and a separately approved one-shot continuation are required. Metadata hashes are not request bodies.'};
}
