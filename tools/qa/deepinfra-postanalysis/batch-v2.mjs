// One fixed fictional batch. No retries, fallback models or response repair.
import {readFile,writeFile,mkdir,readdir,unlink,rename} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import provider from '../../../functions/conversation.postanalysis.deepinfra.js';
import {verifyFrozenRun} from './run.mjs';
import {VERSION,SCHEMA_NAME,CENTERS,PROMPT,schemaFor,validateV2} from './contract-v2.mjs';
import {makeReport} from './report-v2.mjs';
export const V1=resolve('output/private-evaluation/2026-10-28-deepinfra-postanalysis-1');
export const RUN=resolve('output/private-evaluation/2026-10-29-deepinfra-postanalysis-2');
const COMMON=resolve('output/private-evaluation/deepinfra-qa-budget-1');
const hash=v=>createHash('sha256').update(v).digest('hex');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const textJSON=v=>JSON.stringify(v,null,2)+'\n';
const exclusive=(p,v)=>writeFile(p,textJSON(v),{flag:'wx'});
const names=async dir=>readdir(dir).catch(e=>{if(e.code==='ENOENT')return[];throw e;});
async function records(dir,prefix){return Promise.all((await names(dir)).filter(n=>n.startsWith(prefix)&&n.endsWith('.json')).sort().map(n=>json(join(dir,n))));}
const CODE=['contract-v2.mjs','report-v2.mjs','batch-v2.mjs','test-v2.mjs'].map(n=>'tools/qa/deepinfra-postanalysis/'+n);
CODE.push('functions/conversation.postanalysis.deepinfra.js','tools/qa/deepinfra-postanalysis/run.mjs',
 'tools/qa/deepinfra-postanalysis/contract.mjs','tools/qa/qwen3-4b-reflections/contract.mjs',
 'tools/qa/report-semantic-acceptance.mjs','tools/qa/evaluate-contextual-output.mjs',
 'frontend/analysis/dialogue-observations.mjs','frontend/analysis/structural-observations.mjs');
export async function buildPreparation(){
 const old=await verifyFrozenRun(),fixturesText=await readFile(join(V1,'fixtures.json'),'utf8');
 const referencesText=await readFile(join(V1,'local-reference.json'),'utf8');
 assert.equal(old.fixtures.length,34);assert.equal(old.plan.approvedBudgetUSD,1);
 const schemas=Object.fromEntries(old.fixtures.map(f=>[f.id,schemaFor(f.payload)]));
 for(const f of old.fixtures)assert(Buffer.byteLength(JSON.stringify({messages:[{role:'system',content:PROMPT},{role:'user',content:JSON.stringify(f.payload)}],schema:schemas[f.id]}))+4096<=32768);
 const history=[];
 for(const name of (await names(V1)).filter(n=>/^(?:attempt-|result-).*\.json$/.test(n)).sort())history.push({path:join(V1,name),sha256:hash(await readFile(join(V1,name)))});
 const plan={...old.plan,version:VERSION,inputVersion:old.plan.version,
  approvedFor:'Owner-approved whole v2 fictional batch, 2026-10-29; common consumption cap unchanged',
  protocol:{serial:true,retries:0,repair:false,continueCompleteInvalid:true,continueSemanticErrors:true,
   continueIncomplete:true,consecutiveTransientFailureStop:2,unknownCostReservationsRetained:true,
   schemaName:SCHEMA_NAME,priorHistory:history,sourceRun:V1},
  scope:{...old.plan.scope,plannedResponses:34,plannedJudgments:204,notProductValidation:true}};
 return{plan,fixtures:old.fixtures,references:JSON.parse(referencesText),schemas,
  files:{'fixtures.json':fixturesText,'local-reference.json':referencesText,'prompt.txt':PROMPT,
   'schemas.json':textJSON(schemas),'plan.json':textJSON(plan)}};
}
export async function prepare(){
 if((await names(RUN)).length)throw Error('v2-directory-not-empty-no-overwrite');
 const prepared=await buildPreparation();await mkdir(RUN,{recursive:true});await mkdir(COMMON,{recursive:true});
 const artifacts=[];
 for(const [path,text]of Object.entries(prepared.files)){await writeFile(join(RUN,path),text,{flag:'wx'});artifacts.push({path,sha256:hash(text)});}
 const code=[];for(const path of CODE)code.push({path,sha256:hash(await readFile(path))});
 await exclusive(join(RUN,'lock.json'),{version:VERSION,artifacts,code,paidCallsAtPreparation:0});
 return prepared;
}
export async function verify(){
 const lock=await json(join(RUN,'lock.json'));assert.equal(lock.version,VERSION);
 for(const f of lock.artifacts)assert.equal(hash(await readFile(join(RUN,f.path))),f.sha256,'artifact-integrity:'+f.path);
 for(const f of lock.code)assert.equal(hash(await readFile(resolve(f.path))),f.sha256,'code-integrity:'+f.path);
 const plan=await json(join(RUN,'plan.json'));
 for(const f of plan.protocol.priorHistory)assert.equal(hash(await readFile(f.path)),f.sha256,'v1-history-integrity');
 assert.deepEqual(plan.configuration,{temperature:0,top_p:1,max_tokens:4096,n:1,stream:false,timeoutMs:120000,serviceTier:'standard-default'});
 assert.equal(plan.model,provider.MODEL);assert.equal(plan.approvedBudgetUSD,1);
 const fixtures=await json(join(RUN,'fixtures.json')),references=await json(join(RUN,'local-reference.json'));
 assert.equal(fixtures.length,34);assert.equal(new Set(fixtures.map(f=>f.id)).size,34);assert.equal(references.length,34);
 assert.equal(hash(await readFile(join(RUN,'fixtures.json'))),hash(await readFile(join(V1,'fixtures.json'))));
 assert.equal(hash(await readFile(join(RUN,'local-reference.json'))),hash(await readFile(join(V1,'local-reference.json'))));
 const prompt=await readFile(join(RUN,'prompt.txt'),'utf8'),schemas=await json(join(RUN,'schemas.json'));
 assert.equal(prompt,PROMPT);
 for(const f of fixtures){assert(f.qaOnly&&f.sourceKind==='existing-AI-fictional-fragment');assert.deepEqual(schemas[f.id],schemaFor(f.payload));}
 return{plan,fixtures,references,prompt,schemas};
}
export function budgetFrom(runs){
 let reservedMicroUSD=0,knownCostUSD=0,unknownCostAttempts=0,attempted=0;
 for(const {attempts,results}of runs){
  const resultById=new Map(results.map(r=>[r.id,r])),seen=new Set();
  for(const a of attempts){
   assert(!seen.has(a.id),'duplicate-attempt');seen.add(a.id);
   const reservation=Math.round(a.reservedUSD*1e6);assert.equal(reservation,10000,'unexpected-reservation');
   const cost=resultById.get(a.id)?.provider?.costUSD;
   if(typeof cost==='number'){assert(Number.isFinite(cost)&&cost>=0);knownCostUSD+=cost;}else unknownCostAttempts++;
   reservedMicroUSD+=Math.max(reservation,Math.ceil((cost??0)*1e6));attempted++;
  }
 }
 return{capUSD:1,attempted,reservedMicroUSD,reservedUSD:reservedMicroUSD/1e6,knownCostUSD,unknownCostAttempts,
  remainingReservationUSD:(1000000-reservedMicroUSD)/1e6,
  note:'Known costs are included in their reservation, not added twice. All reservations are conservatively retained, including unknown costs; account funding is not the QA cap.'};
}
async function budget(){return budgetFrom(await Promise.all([V1,RUN].map(async dir=>({attempts:await records(dir,'attempt-'),results:await records(dir,'result-')}))));}
export function requestBody(fixture,prompt,schema){return{model:provider.MODEL,
 messages:[{role:'system',content:prompt},{role:'user',content:JSON.stringify(fixture.payload)}],
 temperature:0,top_p:1,max_tokens:4096,n:1,stream:false,
 response_format:{type:'json_schema',json_schema:{name:SCHEMA_NAME,strict:true,schema}}};}
export async function dispatch({fixture,prompt,schema,key,digest,signal,fetchImpl=globalThis.fetch}){
 let integrityFailure=false;
 try{return await provider.runFictionalPostanalysis({fixture,prompt,schema,key,approved:true,signal,
  fetchImpl:async(url,options)=>{
   const body=JSON.parse(options.body);body.response_format.json_schema.name=SCHEMA_NAME;
   if(url!=='https://api.deepinfra.com/v1/openai/chat/completions'||hash(JSON.stringify(body))!==digest){integrityFailure=true;throw Error('actual-request-integrity');}
   return fetchImpl(url,{...options,body:JSON.stringify(body)});
  }});
 }catch(error){if(integrityFailure)throw new provider.DeepInfraQaError('actual-request-integrity');throw error;}
}
export function errorPolicy(code){
 if(/^provider-http-5\d\d$/.test(code)||['transport-failed-charge-uncertain','aborted-or-timeout-charge-uncertain'].includes(code))return'transient';
 return'fatal'; // Auth/billing/400/422/429, integrity, envelope, model and usage.
}
export async function executeSerial({fixtures,reserve,send,save,checkpoint,signal}){
 let transient=0,stopReason=null;
 for(const fixture of fixtures){
  if(signal?.aborted){stopReason='owner-cancelled';break;}
  await reserve(fixture);let record;
  try{
   const response=await send(fixture);
   const validation=validateV2(response.text,fixture.payload);
   record={version:VERSION,id:fixture.id,provider:response,validation};
   transient=0;
   if(!response.usageWithinGuard||!Number.isFinite(response.costUSD)||response.costUSD<0||response.costUSD>.01)stopReason='provider-usage-or-cost-guard';
  }catch(error){
   const code=error instanceof provider.DeepInfraQaError?error.code:'local-implementation-or-integrity-failure';
   record={version:VERSION,id:fixture.id,status:'technical-failure-charge-uncertain',code};
   if(errorPolicy(code)==='fatal')stopReason=code;
   else if(++transient>=2)stopReason='two-consecutive-transient-failures';
  }
  if(signal?.aborted)stopReason='owner-cancelled';
  await save(record);await checkpoint(record,stopReason);
  if(stopReason)break;
 }
 return stopReason;
}
async function report(frozen,stopReason){
 const attempts=await records(RUN,'attempt-'),results=await records(RUN,'result-');
 const receipt=makeReport({...frozen,attempts,results,budget:await budget(),stopReason});
 const temporary=join(RUN,'results.json.tmp');await writeFile(temporary,textJSON(receipt));await rename(temporary,join(RUN,'results.json'));
 return receipt;
}
async function paid(frozen,key){
 if(!key)throw Error('setup-blocker-key-missing-in-this-terminal');
 if((await names(RUN)).includes('completion.json'))throw Error('batch-already-closed-no-automatic-restart');
 const token=randomUUID(),owned=[],controller=new AbortController(),stop=()=>controller.abort();
 process.once('SIGINT',stop);let stopReason=null;
 try{
  // Bridge the global lock to the immutable v1 runner's existing lock path.
  for(const path of [join(COMMON,'active-run.lock'),join(V1,'active-run.lock'),join(RUN,'active-run.lock')]){
   await exclusive(path,{pid:process.pid,at:new Date().toISOString(),token,version:VERSION});owned.push(path);
  }
  const attempted=new Set((await records(RUN,'attempt-')).map(a=>a.id));
  const jobs=frozen.fixtures.filter(f=>!attempted.has(f.id));
  const requests=new Map();
  stopReason=await executeSerial({fixtures:jobs,signal:controller.signal,
   reserve:async fixture=>{
    await verify();const b=await budget();if(b.reservedMicroUSD+10000>1000000)throw Error('common-budget-exhausted');
    const body=requestBody(fixture,frozen.prompt,frozen.schemas[fixture.id]),digest=hash(JSON.stringify(body));requests.set(fixture.id,digest);
    await exclusive(join(RUN,'attempt-'+fixture.id+'.json'),{version:VERSION,id:fixture.id,at:new Date().toISOString(),reservedUSD:.01,requestDigest:digest,status:'reserved-before-dispatch'});
   },
   send:fixture=>dispatch({fixture,prompt:frozen.prompt,schema:frozen.schemas[fixture.id],key,digest:requests.get(fixture.id),signal:controller.signal}),
   save:record=>exclusive(join(RUN,'result-'+record.id+'.json'),record),
   checkpoint:async(record,reason)=>{
    await report(frozen,reason);console.log(JSON.stringify({id:record.id,received:!!record.provider,complete:record.provider?.status==='complete',
     validCenters:Object.values(record.validation?.centers??{}).filter(c=>c.valid).length,
     windowValid:record.validation?.valid??false,costUSD:record.provider?.costUSD??null,stopReason:reason}));
   }});
  await exclusive(join(RUN,'completion.json'),{at:new Date().toISOString(),stopReason,automaticRetry:false});
 }catch{
  stopReason='local-integrity-budget-lock-or-storage-stop';
  if(owned.length===3&&!(await names(RUN)).includes('completion.json'))await exclusive(join(RUN,'completion.json'),{at:new Date().toISOString(),stopReason,automaticRetry:false});
  throw Error(stopReason);
 }
 finally{
  process.removeListener('SIGINT',stop);
  try{if(owned.length===3){const r=await report(frozen,stopReason);console.log(JSON.stringify({windows:r.windows,judgments:r.judgments,budget:r.budget,stopReason}));}}
  finally{for(const path of owned.reverse()){const lock=await json(path);if(lock.token!==token)throw Error('lock-ownership-changed-do-not-delete');await unlink(path);}}
 }
}
async function main(){
 const args=process.argv.slice(2);if(args.some(a=>!['--prepare','--paid-qa','--report'].includes(a))||args.length>1)throw Error('one-explicit-mode-only');
 if(args.includes('--prepare')){await prepare();console.log(JSON.stringify({prepared:RUN,planned:34,paidCalls:0}));return;}
 const frozen=await verify();
 if(args.includes('--report')){if((await names(COMMON)).includes('active-run.lock'))throw Error('batch-active');console.log(JSON.stringify((await report(frozen,null)).windows));return;}
 if(!args.includes('--paid-qa')){console.log(JSON.stringify({version:VERSION,status:'ready-manual-start-required',fixtures:34,
  secretConfigured:!!(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY),paidCalls:0,budget:await budget()}));return;}
 await paid(frozen,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
