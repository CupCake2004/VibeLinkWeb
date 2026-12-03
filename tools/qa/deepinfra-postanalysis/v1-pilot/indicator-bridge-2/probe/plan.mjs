import assert from 'node:assert/strict';
import {access,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {PROFILE,SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {splitSixV3} from '../../../../../../frontend/analysis/direct-base/parser-v3.mjs';
import {corpus} from '../../../v1-local/fixtures.mjs';
import {ROOT,OUT as OLD,LOCK,COMMON,LIMITS,RATES,CASES,digest,pretty,requestCost,verifyFrozen as verifyOld,
  assertLocalInventory} from '../../indicator-bridge-1/probe-1/plan.mjs';
import {VERSION,prepareListeningIdsCandidate,OUTSIDE_RELATION} from '../contract.mjs';
import {RELATION} from '../../indicator-bridge-1/contract.mjs';

export {ROOT,LOCK,COMMON,LIMITS,RATES,digest,pretty,assertLocalInventory};
export const OUT=join(ROOT,'output/private-evaluation/2026-11-18-qa-listening-selection-probe-2');
export const RUN='qa-listening-selection-probe-2';
const OLD_SHA='b283e0b44284dcf7b9b7ca92cc6c76673980d6daa98609e9378ef0903b8b3dd7';
const PRIOR_ATTEMPT_SHA='95a6c1d8e817dcbb3637389b8750f1db412ca62903eb939bcea98528c5365bfc';
const refsPath='output/private-evaluation/2026-11-08-postanalysis-full-eight-1/references.json';
const oldDir=relative(ROOT,OLD).replaceAll('\\','/');
const dir='tools/qa/deepinfra-postanalysis/v1-pilot/indicator-bridge-2';
const read=async path=>JSON.parse(await readFile(path));
const pin=async path=>({path,sha256:digest(await readFile(join(ROOT,path)))});
const pins=[refsPath,dir+'/contract.mjs',...['plan.mjs','run.mjs','test.mjs','Start-Probe.ps1'].map(p=>dir+'/probe/'+p),
  'tools/qa/deepinfra-postanalysis/v1-pilot/cloud-readonly.mjs','tools/qa/deepinfra-postanalysis/v1-pilot/restart-3/ops.mjs',
  ...['manifest.json','attempt.json','execution-summary.json','outcome-offline.md','message-ids-replay-offline.md','result-t11.json','result-t5.json','result-t9.json'].map(p=>oldDir+'/'+p)];

const expectations={
  t11:{typed:{decision:'support',relation:RELATION,a:'m10',b:'m11',context:'m9',reason:null},adapter:{state:'support',countableVote:'support',voteCount:1},
    prose:'Numește alegerea explicită a primului capitol făcută de P2 și leag-o de oferta lui P1 și de catalogul din m9. Nu atribui vechile durate lui B; nu le folosi drept dovadă a alegerii.'},
  t5:{typed:{decision:'support',relation:OUTSIDE_RELATION,a:'m4',b:'m5',context:null,reason:'Concret: B spune că așteaptă până termină A, ca răspuns la cererea de a nu interveni în mijlocul frazei.'},
    adapter:{state:'inconclusive',reason:'relation-outside-selection-rule',countableVote:null,voteCount:0},
    prose:'Leagă cererea lui P1 de a nu interveni în mijlocul frazei de faptul că P2 spune că va aștepta. Nu descrie acțiunea ca selecție și nu confunda promisiunea cu un rezultat demonstrat ulterior.'},
  t9:{typed:{decision:'abstain',relation:null,a:null,b:null,context:null,reason:'Concret: faptul nou despre cele șase capitole nu arată că B a folosit informația ori reacția din A.'},
    adapter:{state:'abstain',countableVote:null,voteCount:0},
    prose:'Absența unei legături demonstrate cu A, nu absența unei alegeri. Nu spune că B a aplicat informația din A ori a demonstrat Ascultare.'},
};

async function previous(){
  const old=await verifyOld(OLD_SHA);
  const path=join(OLD,'attempt.json'),bytes=await readFile(path),sha256=digest(bytes),a=JSON.parse(bytes);
  assert.equal(sha256,PRIOR_ATTEMPT_SHA,'prior-attempt-changed');
  assert.equal(a.manifestSha256,old.manifestSha256);
  const prior=old.manifest.budget,chain=old.manifest.frozenLedger;
  assert.equal(a.capMicroUSDScope,'local-attempt-chain-not-aggregate');
  assert.equal(a.reservedMicroUSD,prior.reserveMicroUSD);
  assert.equal(a.capMicroUSD,chain.conservativeHeldMicroUSD+a.reservedMicroUSD);
  assert.equal(a.approvedCumulativeCapMicroUSD,prior.cumulativeCapMicroUSD);
  const cloud=a.priorPilotBudgetRecheck;
  assert.equal(cloud.heldMicroUSD,prior.priorCombinedHeldMicroUSD);
  assert.equal(cloud.capMicroUSD,prior.previouslyApprovedCapMicroUSD);
  assert.equal(cloud.pilotLeaseExpired,true);
  const attempts=[...chain.attempts,{path,sha256,capMicroUSD:a.capMicroUSD,reservedMicroUSD:a.reservedMicroUSD}];
  let held=chain.baseMicroUSD;
  for(const row of attempts){
    assert(Number.isSafeInteger(row.reservedMicroUSD)&&row.reservedMicroUSD>0);
    assert.equal(held+row.reservedMicroUSD,row.capMicroUSD,'local-reservation-chain-changed');held=row.capMicroUSD;
  }
  const pilotDeltaHeldMicroUSD=cloud.heldMicroUSD-chain.conservativeHeldMicroUSD;
  assert.equal(held+pilotDeltaHeldMicroUSD,a.approvedCumulativeCapMicroUSD);
  return {old,cloud,pilotDeltaHeldMicroUSD,previousApprovedCapMicroUSD:a.approvedCumulativeCapMicroUSD,
    ledger:{...chain,attempts,reservationsAfterBaseMicroUSD:held-chain.baseMicroUSD,conservativeHeldMicroUSD:held}};
}

async function makePlan(preparedAt){
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
  assert.equal(new Date(preparedAt).toISOString(),preparedAt);
  const p=await previous();
  const {cases}=await corpus(),f=cases.find(x=>x.source.id==='NEW-RO-02');
  assert(f&&f.source.participants.includes('P2'));
  const candidates=prepareListeningIdsCandidate(f.source),refs=await read(join(ROOT,refsPath));
  const prepared=[],requests=[],rows=[];
  for(const [i,c] of CASES.entries()){
    const q=candidates.find(x=>x.target.id===c.id),v1=p.old.prepared[i].q;
    assert(q);assert.deepEqual(q.target,v1.target);assert.equal(q.binding.owner,'P2');
    assert.equal(q.binding.baseRequestSha256,v1.binding.baseRequestSha256);
    assert.deepEqual(q.target.A,[c.A]);assert.deepEqual(q.target.B,[c.B]);
    assert.equal(q.target.eligibleIds.at(-1),c.B);
    const hist=f.historical.find(r=>r.target===q.binding.target),ref=refs.find(r=>r.id===q.binding.target+':listening');
    assert(hist);assert.equal(hist.bodySha256,q.binding.baseRequestSha256);assert.equal(ref.label,c.reference);
    const bytes=Buffer.from(JSON.stringify(q.body),'utf8');assert.equal(digest(bytes),q.binding.candidateRequestSha256);
    assert.equal(q.body.max_tokens,LIMITS.maxOutputTokens);assert.equal(q.body.model,PROFILE.model);
    prepared.push({q,bytes});
    const binding={...q.binding,A:q.target.A,B:q.target.B,eligibleIds:q.target.eligibleIds};
    requests.push({id:c.id,file:'request-'+c.id+'.json',sha256:digest(bytes),...requestCost(bytes.length),binding,
      historicalBase:{receipt:relative(ROOT,hist.receipt.path).replaceAll('\\','/'),receiptSha256:hist.receipt.sha256,
        requestSha256:hist.bodySha256,analysisSha256:digest(hist.analysis)}});
    const base=splitSixV3(hist.analysis,q.target.prefix);
    rows.push({id:c.id,binding,reference:ref,expectation:expectations[c.id],
      historicalBaseSections:SEMANTIC.map(center=>({center,status:base.sections[center].status,fragments:base.sections[center].fragments.map(s=>s.text)})),
      review:{exactSchema:null,rolesAndAuthors:null,relationSupported:null,concreteReason:null,analysisConsistent:null,adapterExpected:null,fullCasePass:null,notes:null,
        otherCenters:SEMANTIC.filter(x=>x!=='listening').map(center=>({center,verdict:null,explanation:null,evidence:null,regression:null,notes:null}))}});
  }
  const evaluation={version:RUN,scope:'Three already inspected RO/P2 development cases; not generalization.',referencesInPayload:false,
    responseExamplesInPayload:false,priorPredictionsInPayload:false,historicalProbe1FullPasses:'0/3; unchanged',
    criteria:'A full case requires complete usable JSON, the exact declared decision/relation/role IDs, the stated interpretation in prose, a concrete reason when applicable (not exact verbal matching), and the specified adapter outcome. Review prose and evidence separately; do not infer semantic success from labels or parsing. Compare the other five sections against the same historical direct base without changing frozen scores. Technical absence is not abstain.',
    rows};
  const evaluationBytes=Buffer.from(pretty(evaluation));
  const reserveMicroUSD=requests.reduce((n,q)=>n+q.reserveMicroUSD,0);
  const priorCombinedHeldMicroUSD=p.ledger.conservativeHeldMicroUSD+p.pilotDeltaHeldMicroUSD;
  const cumulativeCapMicroUSD=priorCombinedHeldMicroUSD+reserveMicroUSD;
  const budget={rates:RATES,rateSourceRecheckedOnline:false,actualInvoiceUSD:null,localHeldMicroUSD:p.ledger.conservativeHeldMicroUSD,
    pilotDeltaHeldMicroUSD:p.pilotDeltaHeldMicroUSD,priorCombinedHeldMicroUSD,previouslyApprovedCapMicroUSD:p.previousApprovedCapMicroUSD,
    reserveMicroUSD,cumulativeCapMicroUSD,additionMicroUSD:cumulativeCapMicroUSD-p.previousApprovedCapMicroUSD,
    localChainCapAfterAttemptMicroUSD:p.ledger.conservativeHeldMicroUSD+reserveMicroUSD,historicalReservesReleased:false};
  const manifest={version:RUN,contract:VERSION,preparedAt,approved:false,providerCallsDuringPreparation:0,fixture:'NEW-RO-02',participant:'P2',
    endpoint:PROFILE.endpoint,model:PROFILE.model,profile:PROFILE.version,settings:PROFILE.settings,parser:PROFILE.provenance.parser,
    maxCalls:3,order:CASES.map(x=>x.id),concurrency:1,retries:0,fallback:false,limits:LIMITS,
    stopping:{continue:'Complete model responses failing JSON, schema or local interpretation are saved and do not trigger retry.',
      stop:'Changed integrity/approval, local inventory or cloud budget/lease; existing attempt; deadline; transport/provider/usage errors; write failure.',
      reserve:'Full batch held before the first dispatch; a durable marker precedes each send; uncertain costs are not released; no resume.'},
    frozenLedger:p.ledger,budget,cloud:{snapshot:p.cloud,verifiedDuringPreparation:false,readOnlyRecheckRequiredBeforePaidStart:true},
    requests,evaluation:{file:'evaluation.json',sha256:digest(evaluationBytes)},sourcePins:await Promise.all(pins.map(pin)),
    previousManifestSha256:OLD_SHA,noDeploy:true,productScoresEnabled:false};
  return {manifest,prepared,evaluationBytes};
}

export async function prepare(){
  const p=await makePlan(new Date().toISOString());
  try{await access(LOCK);throw Error('another-qa-run-active-or-unclosed');}catch(e){if(e.code!=='ENOENT')throw e;}
  await assertLocalInventory(p.manifest.frozenLedger);
  await mkdir(OUT); // Never overwrite an existing preparation or result.
  for(const [i,request] of p.manifest.requests.entries())await writeFile(join(OUT,request.file),p.prepared[i].bytes,{flag:'wx'});
  await writeFile(join(OUT,'evaluation.json'),p.evaluationBytes,{flag:'wx'});
  const bytes=Buffer.from(pretty(p.manifest)),sha=digest(bytes);
  await writeFile(join(OUT,'manifest.json'),bytes,{flag:'wx'});
  await writeFile(join(OUT,'manifest.sha256'),sha+'\n',{flag:'wx'});
  return sha;
}

export async function verify(expected){
  const bytes=await readFile(join(OUT,'manifest.json')),sha=digest(bytes),manifest=JSON.parse(bytes);
  assert.equal(sha,(await readFile(join(OUT,'manifest.sha256'),'utf8')).trim(),'manifest-hash-changed');
  if(expected!==undefined)assert.equal(sha,expected,'manifest-approval-mismatch');
  const p=await makePlan(manifest.preparedAt);
  assert.deepEqual(manifest,p.manifest,'frozen-plan-changed');
  assert.deepEqual(await readFile(join(OUT,manifest.evaluation.file)),p.evaluationBytes,'evaluation-bytes-changed');
  for(const [i,slot] of manifest.requests.entries()){
    const body=await readFile(join(OUT,slot.file));
    assert.deepEqual(body,p.prepared[i].bytes,'request-body-bytes-changed');assert.equal(digest(body),slot.sha256);
  }
  return {...p,manifestSha256:sha};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  assert.deepEqual(process.argv.slice(2),['--prepare']);console.log(JSON.stringify({manifestSha256:await prepare(),paidCalls:0}));
}
