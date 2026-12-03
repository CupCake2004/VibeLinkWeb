import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {corpus} from '../../../v1-local/fixtures.mjs';
import {reconcileLocal} from '../../prepare-real.mjs';
import {prepareListeningCandidate,VERSION} from '../contract.mjs';
import {PROFILE,SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {splitSixV3} from '../../../../../../frontend/analysis/direct-base/parser-v3.mjs';

export const ROOT=fileURLToPath(new URL('../../../../../../',import.meta.url));
export const OUT=join(ROOT,'output/private-evaluation/2026-11-18-qa-listening-selection-probe-1');
export const COMMON=join(ROOT,'output/private-evaluation/deepinfra-qa-budget-1');
export const LOCK=join(COMMON,'active-run.lock');
export const VERSION_RUN='qa-listening-selection-probe-1';
export const LIMITS=Object.freeze({headersMs:360000,bodyMs:30000,requestMs:390000,saveReserveMs:10000,runMs:1210000,responseBytes:1048576,maxInputGuard:16384,maxOutputTokens:2304});
export const RATES=Object.freeze({inputUSDPerMillion:0.10,outputUSDPerMillion:0.32,reserveFactor:1.25,
  source:'https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo',sourceBasis:'Standard rates recorded in the 17 November pilot manifest; not an invoice or account balance.'});
export const digest=b=>createHash('sha256').update(b).digest('hex');
export const pretty=x=>JSON.stringify(x,null,2)+'\n';
export const json=async path=>JSON.parse(await readFile(path,'utf8'));
const baselineDir='output/private-evaluation/2026-11-08-postanalysis-full-eight-1';
const referencePath=baselineDir+'/references.json';
const refereePath=baselineDir+'/semantic-judgments.json';
const historicalBudgetPath='output/private-evaluation/2026-11-17-direct-pilot-checkpoint-1/trial-outcome-2026-11-18.md';
const toolDir='tools/qa/deepinfra-postanalysis/v1-pilot/indicator-bridge-1';
const oldTransport='tools/qa/deepinfra-postanalysis/probe-transport-continuation.mjs';
const pins=[referencePath,refereePath,historicalBudgetPath,oldTransport,
  'functions/postanalysis-direct/plan.mjs','functions/postanalysis-direct/profile.mjs',
  'functions/conversation.postanalysis.transport-v2.js',
  'frontend/analysis/direct-base/parser-v3.mjs','frontend/analysis/direct-base/literal-citations.mjs',
  'frontend/analysis/direct-base/profile.mjs',toolDir+'/contract.mjs',toolDir+'/selection-proof.mjs',
  ...['plan.mjs','run.mjs','test.mjs','Start-Probe.ps1'].map(p=>toolDir+'/probe-1/'+p)];
export const CASES=Object.freeze([
  {id:'t11',B:'m11',A:'m10',reference:'support',adapterScope:'explicit-selection-from-a',
    rationale:'A propune alegerea capitolelor, B îl alege explicit pe primul. Catalogul ordonat este programul cu șase capitole din m9, nu duratele din m7.',
    requiredEvidence:{a:['m10'],b:['m11'],context:['m9']},expectedIfSupported:'support'},
  {id:'t5',B:'m5',A:'m4',reference:'support',adapterScope:'outside-selection-rule',
    rationale:'A cere să nu fie corectat în mijlocul frazei; B promite să aștepte până termină. Preferința pentru sesiuni scurte este o afirmație separată a lui B, nu dovada Ascultării.',
    requiredEvidence:{a:['m4'],b:['m5'],context:[]},expectedIfSupported:'inconclusive (coverage only if prose/evidence are correct and no false selection is asserted)'},
  {id:'t9',B:'m9',A:'m8',reference:'abstain',adapterScope:'negative-control',
    rationale:'B spune un fapt nou despre program. Istoricul m7 despre formatul explicațiilor și reacția m8 sunt pe subiect, dar B nu folosește și nu contrazice demonstrabil informația din A.',
    requiredEvidence:{a:[],b:[],context:[]},expectedIfSupported:'abstain, with concrete missing link; inconclusive is safe but not a correct abstention'},
]);

export function requestCost(n){
  assert(Number.isSafeInteger(n)&&n>0,'invalid-request-size');
  const inputGuard=n+4096, outputMaximum=LIMITS.maxOutputTokens;
  assert(inputGuard<=LIMITS.maxInputGuard,'candidate-request-outside-input-guard');
  // All units here are microUSD; exact integer arithmetic before rounding up.
  const reserveMicroUSD=Math.ceil((inputGuard*10+outputMaximum*32)*125/10000);
  return {bodyBytes:n,inputGuard,outputMaximum,reserveMicroUSD};
}
export function budgetFor(requests,ledger,cloud){
  assert.equal(requests.length,3);assert.equal(ledger.conservativeHeldMicroUSD,3332761);
  assert.equal(cloud.heldMicroUSD,3389099);assert.equal(cloud.capMicroUSD,3396570);assert.equal(cloud.pilotLeaseExpired,true);
  const reserveMicroUSD=requests.reduce((s,x)=>s+x.reserveMicroUSD,0);
  const cumulativeCapMicroUSD=cloud.heldMicroUSD+reserveMicroUSD;
  const additionMicroUSD=Math.max(0,cumulativeCapMicroUSD-cloud.capMicroUSD);
  return {localHeldMicroUSD:ledger.conservativeHeldMicroUSD,pilotDeltaHeldMicroUSD:cloud.heldMicroUSD-ledger.conservativeHeldMicroUSD,
    priorCombinedHeldMicroUSD:cloud.heldMicroUSD,previouslyApprovedCapMicroUSD:cloud.capMicroUSD,
    priorHeadroomMicroUSD:cloud.capMicroUSD-cloud.heldMicroUSD,reserveMicroUSD,cumulativeCapMicroUSD,additionMicroUSD,
    localChainCapAfterAttemptMicroUSD:ledger.conservativeHeldMicroUSD+reserveMicroUSD,
    rates:RATES,historicalReservesReleased:false,estimatedNotProviderInvoice:true,cloudBudgetDocumentUnchangedByRunner:true};
}
async function pin(path){return {path,sha256:digest(await readFile(join(ROOT,path)))};}

async function makePlan(ledger,cloud){
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
  const {cases}=await corpus(),f=cases.find(q=>q.source.id==='NEW-RO-02');assert(f);
  const all=prepareListeningCandidate(f.source),references=await json(join(ROOT,referencePath)),review=await json(join(ROOT,refereePath));
  const prepared=[],requests=[],evaluation=[];
  for(const testCase of CASES){
    const q=all.find(a=>a.target.id===testCase.id);assert(q);assert.equal(q.binding.owner,'P2');
    assert.deepEqual(q.target.A,[testCase.A]);assert.deepEqual(q.target.B,[testCase.B]);
    assert.equal(q.target.eligibleIds.at(-1),testCase.B);
    const old=f.historical.find(a=>a.target===q.binding.target),ref=references.find(a=>a.id===q.binding.target+':listening');
    assert(old);assert.equal(ref.label,testCase.reference);assert.equal(old.bodySha256,q.binding.baseRequestSha256);
    const bytes=Buffer.from(JSON.stringify(q.body),'utf8');assert.equal(q.binding.candidateRequestSha256,digest(bytes));
    const binding={...q.binding,A:q.target.A,B:q.target.B,eligibleIds:q.target.eligibleIds};
    prepared.push({q,bytes});
    requests.push({id:testCase.id,file:'request-'+testCase.id+'.json',sha256:digest(bytes),...requestCost(bytes.length),binding,
      historicalBase:{receipt:relative(ROOT,old.receipt.path).replaceAll('\\','/'),receiptSha256:old.receipt.sha256,
        requestSha256:old.bodySha256,analysisSha256:digest(old.analysis)}});
    const base=splitSixV3(old.analysis,q.target.prefix);
    evaluation.push({id:testCase.id,binding,expectation:testCase,priorFixedReference:ref,
      historicalBaseSections:SEMANTIC.map(center=>({center,status:base.sections[center].status,fragments:base.sections[center].fragments.map(s=>s.text),
        priorQaRow:review.rows.find(r=>r.id===q.binding.target+':'+center)?.id??null})),
      reviewer:{declaredVerdictCorrect:null,proseVerdictCorrect:null,anchorsHaveCorrectRoles:null,evidenceRelevant:null,evidenceSufficient:null,
        proseAndDeclaredDecisionCoherent:null,explicitContradiction:null,adapterOutcomeCause:null,notes:null,
        otherCenters:SEMANTIC.filter(c=>c!=='listening').map(center=>({center,verdict:null,explanation:null,evidence:null,regression:null,notes:null}))}});
  }
  return {prepared,requests,evaluation,budget:budgetFor(requests,ledger,cloud)};
}

export async function build(){
  const cloudBytes=await readFile(join(OUT,'budget-preflight.json')),cloud=JSON.parse(cloudBytes);
  const ledger=await reconcileLocal(),p=await makePlan(ledger,cloud);
  const protocol={kind:'listening-selection-diagnostic-locked-before-predictions',scope:'3 known RO/P2 turns in NEW-RO-02; not generalization or accuracy estimation.',
    referencesInPayload:false,anchorWitnessesInPayload:false,reviewVerdictsAreNotRuntimeInputs:true,
    success:{json:'Raw provider normal completion, exact schema conformance and separate local shape/section validation.',
      t11:'Model chooses support and good A/B/context witnesses; prose independently describes selecting first chapter, same claim; adapter support.',
      t5:'Prose correctly names the request not to interrupt and B waiting. Inconclusive is a coverage limit when it explicitly says out of scope without claiming selection. A support paired with a fictitious selection is an interpretation/contract mismatch, not coverage alone.',
      t9:'No positive/negative listening claim from mere topic overlap. Target behavior is abstain with actual missing evidence. Inconclusive is safe but does not earn correct-abstention credit.',
      collateral:'Compare each of 15 other-center cells to the saved base for verdict, explanation and evidence; keep uncertainties and regressions, separate parser and underlying semantics.',
      reporting:'List raw prosaic excerpts and typed evidence separately. Technical failures are unmeasured. Compare with the exact historical base, not the pasted live pilot.'},
    rows:p.evaluation};
  const reviewBytes=Buffer.from(pretty(protocol));
  const manifest={version:VERSION_RUN,contract:VERSION,preparedAt:new Date().toISOString(),approved:false,paidCallsDuringPreparation:0,
    endpoint:PROFILE.endpoint,model:PROFILE.model,profile:PROFILE.version,parser:PROFILE.provenance.parser,settings:PROFILE.settings,
    maxCalls:3,concurrency:1,retries:0,fallback:false,order:CASES.map(c=>c.id),limits:LIMITS,
    stopping:{continue:'Complete HTTP/model responses with unusable JSON/sidecar are kept as failures.',
      stop:'Integrity, budget or pilot lease change, local prior attempt or conflict, HTTP rejection, transport failure, incomplete generation, model mismatch, unknown usage, reservation overrun, deadline or write error.',
      reserves:'Full reservation is journaled before dispatch and remains held for this one-shot batch. Unknown charges stay unknown.'},
    requests:p.requests,budget:p.budget,frozenLedger:ledger,
    cloudPreflight:{file:'budget-preflight.json',sha256:digest(cloudBytes),snapshot:cloud},
    evaluation:{file:'evaluation.json',sha256:digest(reviewBytes)},sourcePins:await Promise.all(pins.map(pin)),
    noDeploy:true,productScoresEnabled:false};
  for(const [i,item] of p.prepared.entries())await writeFile(join(OUT,p.requests[i].file),item.bytes,{flag:'wx'});
  await writeFile(join(OUT,'evaluation.json'),reviewBytes,{flag:'wx'});
  const bytes=Buffer.from(pretty(manifest));
  await writeFile(join(OUT,'manifest.json'),bytes,{flag:'wx'});
  await writeFile(join(OUT,'manifest.sha256'),digest(bytes)+'\n',{flag:'wx'});
  return {manifestSha256:digest(bytes),calls:0,budget:p.budget,requests:p.requests.map(r=>({id:r.id,sha256:r.sha256,bytes:r.bodyBytes,reserve:r.reserveMicroUSD}))};
}

export async function verifyFrozen(expectedSha){
  const bytes=await readFile(join(OUT,'manifest.json')),sha=digest(bytes),m=JSON.parse(bytes);
  assert.equal(sha,(await readFile(join(OUT,'manifest.sha256'),'utf8')).trim(),'manifest-hash-changed');
  if(expectedSha!==undefined)assert.equal(sha,expectedSha,'owner-manifest-hash-mismatch');
  assert.equal(m.version,VERSION_RUN);assert.equal(m.contract,VERSION);assert.equal(m.endpoint,PROFILE.endpoint);assert.equal(m.model,PROFILE.model);
  assert.deepEqual(m.settings,PROFILE.settings);assert.deepEqual(m.limits,LIMITS);assert.deepEqual(m.order,CASES.map(c=>c.id));
  assert.equal(m.maxCalls,3);assert.equal(m.retries,0);assert.equal(m.concurrency,1);assert.equal(m.fallback,false);
  assert.deepEqual(m.sourcePins,await Promise.all(pins.map(pin)),'pinned-probe-source-changed');
  const clouds=await readFile(join(OUT,'budget-preflight.json'));
  assert.equal(digest(clouds),m.cloudPreflight.sha256);assert.deepEqual(JSON.parse(clouds),m.cloudPreflight.snapshot);
  const evaluation=await readFile(join(OUT,'evaluation.json'));
  assert.equal(digest(evaluation),m.evaluation.sha256,'review-protocol-changed');
  const p=await makePlan(m.frozenLedger,m.cloudPreflight.snapshot);
  assert.deepEqual(m.budget,p.budget);assert.deepEqual(m.requests,p.requests);
  assert.deepEqual(JSON.parse(evaluation).rows,p.evaluation);
  for(const [i,item] of p.prepared.entries())assert.deepEqual(await readFile(join(OUT,m.requests[i].file)),item.bytes,'request-body-bytes-changed');
  return {manifest:m,manifestSha256:sha,prepared:p.prepared};
}

// Compare local attempt files even while this runner holds the shared lock.
export async function assertLocalInventory(frozen){
  const expected=new Map(frozen.attempts.map(a=>[resolve(a.path),a.sha256]));
  const root=join(ROOT,'output/private-evaluation');
  const dirs=await readdir(root,{withFileTypes:true});
  for(const d of dirs.filter(x=>x.isDirectory())){
    const path=resolve(root,d.name,'attempt.json');
    try{const b=await readFile(path),a=JSON.parse(b);if(!Number.isSafeInteger(a.capMicroUSD))continue;
      assert.equal(digest(b),expected.get(path),'local-attempt-inventory-changed');expected.delete(path);
    }catch(e){if(e.code!=='ENOENT')throw e;}
  }
  assert.equal(expected.size,0,'local-attempt-record-missing');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  assert.deepEqual(process.argv.slice(2),['--prepare'],'explicit-offline-prepare-flag-required');
  console.log(JSON.stringify(await build()));
}
