// Manual, serial, fictional-only QA. Importing/default status never calls API.
import {readFile,writeFile,mkdir,readdir,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import provider from '../../../functions/conversation.postanalysis.deepinfra.js';
import {checkSemanticOutput,VERSION} from './contract.mjs';
import {reportSemanticAcceptance} from '../report-semantic-acceptance.mjs';
const RUN=resolve('output/private-evaluation/2026-10-28-deepinfra-postanalysis-1');
const hash=x=>createHash('sha256').update(x).digest('hex');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const exclusiveJSON=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
export async function verifyFrozenRun(){
 const lock=await json(resolve(RUN,'lock.json'));
 for(const f of lock.artifacts)assert.equal(hash(await readFile(resolve(RUN,f.path))),f.sha256,f.path);
 for(const f of lock.code)assert.equal(hash(await readFile(resolve(f.path))),f.sha256,f.path);
 const plan=await json(resolve(RUN,'plan.json')),fixtures=await json(resolve(RUN,'fixtures.json'));
 assert.equal(plan.model,provider.MODEL);assert.equal(plan.approvedBudgetUSD,1);assert.equal(fixtures.length,34);
 for(const f of fixtures)assert(f.qaOnly&&f.sourceKind==='existing-AI-fictional-fragment');
 return{plan,fixtures,prompt:await readFile(resolve(RUN,'prompt.txt'),'utf8'),schema:await json(resolve(RUN,'schema.json'))};
}
async function report(plan,fixtures){
 const names=await readdir(RUN),attempts=[],results=[],rows=[],references=await json(resolve(RUN,'local-reference.json'));
 for(const name of names.filter(n=>/^attempt-.*\.json$/.test(n)))attempts.push(await json(resolve(RUN,name)));
 for(const name of names.filter(n=>/^result-.*\.json$/.test(n)))results.push(await json(resolve(RUN,name)));
 for(const r of results.filter(r=>r.validation?.valid)){
  const ref=references.find(x=>x.id===r.id),pred=r.validation.value.targets[0].centers[ref.dimension];
  rows.push({id:r.id,language:ref.language,dimension:ref.dimension,eligibleEvidenceIds:ref.eligibleEvidenceIds,
   gold:{label:ref.label,evidenceIds:ref.evidenceIds,annotation:{conversationGroupId:ref.conversationGroupId,
    adjudicated:false,annotatorIds:[],split:'development'}},
   prediction:{label:pred.label,evidenceIds:[...new Set(pred.evidence.map(q=>q.id))],modelVersion:VERSION}});
 }
 const numeric=rows.length?reportSemanticAcceptance(rows,{expectedIds:rows.map(r=>r.id)}):null;
 const metrics=results.filter(r=>r.provider).map(r=>({id:r.id,costUSD:r.provider.costUSD,...r.provider.timing}));
 const receipt={version:VERSION,qaOnly:true,productScoresEnabled:false,planned:fixtures.length,attempted:attempts.length,
  notAttempted:fixtures.length-attempts.length,valid:rows.length,invalidOrIncomplete:results.length-rows.length,
  uncertainOrInterrupted:attempts.length-results.length,reservedUSD:attempts.length*plan.reservationUSDPerAttempt,
  knownCostUSD:metrics.reduce((s,r)=>s+r.costUSD,0),costOfFailuresWithoutUsage:'unknown-reservation-retained',metrics,
  conditionalExistingReport:numeric,
  metricScope:'Existing evaluator on contract-valid reference-backed cells only; failures and all planned denominators shown separately above. Other five verdicts/case are NOT scored as correct.',
  semanticEvidenceCorrectness:null,explanationCorrectness:null,reviewStatus:'pending-local-review-not-proven-by-exact-quotes',
  outputs:results,structural:{calculatorUnchanged:true,timestampsAvailable:false,qualityInterpretationAccepted:false}};
 // Generated presentation only; immutable attempts/results remain the source.
 await writeFile(resolve(RUN,'results.json'),JSON.stringify(receipt,null,2)+'\n');return receipt;
}
async function main(){
 const frozen=await verifyFrozenRun(),{plan,fixtures,prompt,schema}=frozen;
 const paid=process.argv.includes('--paid-qa');
 const key=process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY;
 if(!paid){console.log(JSON.stringify({status:'ready-manual-start-required',fixtures:fixtures.length,
  secretConfigured:!!key,approvedCapUSD:plan.approvedBudgetUSD,paidCalls:0}));return;}
 if(!key)throw new Error('setup-blocker-DEEPINFRA_API_KEY-or-QA_TOKEN-not-configured');
 const only=process.argv.indexOf('--one');
 const jobs=only<0?fixtures:fixtures.filter(f=>f.id===process.argv[only+1]);
 assert(jobs.length,'unknown-fixture-no-arbitrary-input');
 await mkdir(RUN,{recursive:true});const runLock=resolve(RUN,'active-run.lock');
 await writeFile(runLock,JSON.stringify({pid:process.pid,at:new Date().toISOString()}),{flag:'wx'});
 const controller=new AbortController(),stop=()=>controller.abort();process.once('SIGINT',stop);
 try{
  for(const fixture of jobs){
   if(controller.signal.aborted)break;
   const names=await readdir(RUN),attemptName='attempt-'+fixture.id+'.json';
   if(names.includes(attemptName))continue; // No automatic retry, even after crash.
   const attempts=names.filter(n=>/^attempt-.*\.json$/.test(n)).length;
   if((attempts+1)*plan.reservationUSDPerAttempt>plan.approvedBudgetUSD)throw new Error('qa-budget-reservation-exhausted');
   await exclusiveJSON(resolve(RUN,attemptName),{id:fixture.id,at:new Date().toISOString(),reservedUSD:plan.reservationUSDPerAttempt,
    requestDigest:hash(JSON.stringify({fixture,prompt,schema,configuration:plan.configuration})),status:'reserved-before-dispatch'});
   let record;
   try{
    const response=await provider.runFictionalPostanalysis({fixture,prompt,schema,key,approved:true,signal:controller.signal});
    const validation=response.status==='complete'?checkSemanticOutput(response.text,fixture.payload):{valid:false,errors:['provider-incomplete'],value:null};
    record={id:fixture.id,provider:response,validation};
   }catch(e){record={id:fixture.id,status:'technical-failure-charge-uncertain',code:e instanceof provider.DeepInfraQaError?e.code:'local-failure',validation:{valid:false,errors:['technical-failure'],value:null}};}
   await exclusiveJSON(resolve(RUN,'result-'+fixture.id+'.json'),record);
   console.log(JSON.stringify({id:fixture.id,valid:record.validation.valid,costUSD:record.provider?.costUSD??null}));
   await report(plan,fixtures);
   // Schema failure, semantic contract failure, usage anomaly or transport error
   // stops the pass. No second prompt or automatic provider/model fallback.
   if(!record.validation.valid||!record.provider?.usageWithinGuard)break;
  }
  const receipt=await report(plan,fixtures);
  console.log(JSON.stringify({attempted:receipt.attempted,valid:receipt.valid,reservedUSD:receipt.reservedUSD,knownCostUSD:receipt.knownCostUSD}));
 }finally{process.removeListener('SIGINT',stop);await unlink(runLock);}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
