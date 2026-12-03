import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ROOT,assertLocalInventory,digest} from '../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';
import {verifyCloudState} from '../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';
import {firebaseReadAccess,PROJECT} from '../../v1-pilot/cloud-readonly.mjs';
import {B,C} from '../../v1-pilot/restart-3/ops.mjs';

const OLD='output/private-evaluation/2026-11-18-qa-listening-selection-probe-2';
const OLD_MANIFEST='56fe7edd9a92d4fb8ba2327adac2cde1fbfbc4596a9a521ea76d992bf4c3b504';
export const RATES={inputUSDPerMillion:.10,outputUSDPerMillion:.32,reserveFactor:1.25,
 source:'https://deepinfra.com/pricing',modelPage:'https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo',
 standardNotFlex:true,providerInvoice:false};

export async function readPilotLedger(){
 const token=await firebaseReadAccess();
 async function read(path,fields){
  const url=new URL('https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents/'+path);
  for(const field of fields)url.searchParams.append('mask.fieldPaths',field);
  const r=await fetch(url,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(20000)});
  assert(r.ok,'pilot-ledger-read-http-'+r.status);return (await r.json()).fields;
 }
 const [b,c]=await Promise.all([read(B,['capMicroUSD','reservedMicroUSD']),read(C,['enabled','approvalExpiresAtMs'])]);
 const capMicroUSD=Number(b?.capMicroUSD?.integerValue),heldMicroUSD=Number(b?.reservedMicroUSD?.integerValue),
  controlEnabled=c?.enabled?.booleanValue,controlExpiryMs=Number(c?.approvalExpiresAtMs?.integerValue);
 assert([capMicroUSD,heldMicroUSD,controlExpiryMs].every(x=>Number.isSafeInteger(x)&&x>=0)&&typeof controlEnabled==='boolean','pilot-ledger-not-readable');
 return {at:new Date().toISOString(),capMicroUSD,heldMicroUSD,controlEnabled,controlExpiryMs,pilotLeaseExpired:Date.now()>=controlExpiryMs};
}

export async function reconcileBeforeRun(){
 const bytes=await readFile(join(ROOT,OLD,'manifest.json'));
 assert.equal(digest(bytes),OLD_MANIFEST,'previous-manifest-changed');
 const old=JSON.parse(bytes);
 const path=join(ROOT,OLD,'attempt.json'),attemptBytes=await readFile(path),a=JSON.parse(attemptBytes);
 assert.equal(a.manifestSha256,OLD_MANIFEST);
 assert.equal(a.reservedMicroUSD,old.budget.reserveMicroUSD);
 assert.equal(a.approvedCumulativeCapMicroUSD,old.budget.cumulativeCapMicroUSD);
 const prev=old.frozenLedger;
 const attempts=[...prev.attempts,{path,sha256:digest(attemptBytes),capMicroUSD:a.capMicroUSD,reservedMicroUSD:a.reservedMicroUSD}];
 let held=prev.baseMicroUSD;
 for(const row of attempts){
  assert(Number.isSafeInteger(row.reservedMicroUSD)&&row.reservedMicroUSD>0);
  held+=row.reservedMicroUSD;assert.equal(held,row.capMicroUSD,'local-ledger-gap');
 }
 const ledger={...prev,attempts,conservativeHeldMicroUSD:held,reservationsAfterBaseMicroUSD:held-prev.baseMicroUSD};
 await assertLocalInventory(ledger);
 verifyCloudState(old.cloud.snapshot,a.priorPilotBudgetRecheck);
 return {ledger,cloud:a.priorPilotBudgetRecheck,approvedCumulativeCapMicroUSD:a.approvedCumulativeCapMicroUSD,
  pilotDeltaHeldMicroUSD:old.budget.pilotDeltaHeldMicroUSD};
}

export function stageBudget(requests,{ledger,cloud,pilotDeltaHeldMicroUSD,approvedCumulativeCapMicroUSD},fresh){
 if(fresh)verifyCloudState(cloud,fresh);
 const heldMicroUSD=ledger.conservativeHeldMicroUSD+pilotDeltaHeldMicroUSD;
 assert.equal(heldMicroUSD,approvedCumulativeCapMicroUSD,'combined-ledger-changed');
 const reserveMicroUSD=requests.reduce((n,r)=>n+r.reserveMicroUSD,0);
 return {rates:RATES,localHeldMicroUSD:ledger.conservativeHeldMicroUSD,pilotDeltaHeldMicroUSD,
  priorCombinedHeldMicroUSD:heldMicroUSD,previouslyApprovedCapMicroUSD:approvedCumulativeCapMicroUSD,reserveMicroUSD,
  additionMicroUSD:reserveMicroUSD,cumulativeCapMicroUSD:heldMicroUSD+reserveMicroUSD,
  localChainCapAfterAttemptMicroUSD:ledger.conservativeHeldMicroUSD+reserveMicroUSD,
  actualInvoiceUSD:null,historicalReservationsReleased:false};
}
