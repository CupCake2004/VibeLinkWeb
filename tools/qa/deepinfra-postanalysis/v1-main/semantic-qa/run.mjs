import assert from 'node:assert/strict';
import {mkdir,open,readFile,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {SEMANTIC,PROFILE} from '../../../../../functions/postanalysis-direct/profile.mjs';
import {receive} from '../../probe-transport-continuation.mjs';
import {assertOwnerApproval,verifyCloudState} from '../../v1-pilot/indicator-bridge-1/probe-1/run.mjs';
import {reconcileBeforeRun,readPilotLedger,stageBudget} from './budget.mjs';
import {decodeObservationReply} from './adapter.mjs';
import {OUT,COMMON,LOCK,LIMITS,RUN,digest,pretty,verify,missing} from './plan.mjs';

export function assessWire({raw,...transport},slot,prepared,secret){
 const receipt={id:slot.id,requestSha256:slot.sha256,transport,rawEnvelope:null,usage:null,estimatedCostMicroUSD:null,
  providerEstimatedUSD:null,actualInvoiceUSD:null,complete:false,stopReason:transport.error??null,status:'technical-missing',schemaValid:null,
  cells:SEMANTIC.map(center=>({center,status:'technical-missing'}))};
 const fail=(reason,status='technical-invalid')=>{
  receipt.stopReason=reason;receipt.status=status;receipt.cells=SEMANTIC.map(center=>({center,status,reason}));return receipt;
 };
 if(typeof raw!=='string')return fail(receipt.stopReason??'response-not-received','technical-missing');
 const withheld=()=>{receipt.rawEnvelope=null;return fail('credential-echo-withheld');};
 if(raw.includes(secret))return withheld();
 receipt.rawEnvelope=raw;
 let envelope;try{envelope=JSON.parse(raw);}catch{return fail(receipt.stopReason??'invalid-provider-envelope');}
 const content=envelope?.choices?.[0]?.message?.content;
 if(JSON.stringify(envelope).includes(secret)||typeof content==='string'&&content.includes(secret))return withheld();
 if(typeof content==='string')try{if(JSON.stringify(JSON.parse(content)).includes(secret))return withheld();}catch{/* malformed model text */}
 const {prompt_tokens:input,completion_tokens:output,estimated_cost:provider}=envelope?.usage??{};
 if(Number.isFinite(provider)&&provider>=0)receipt.providerEstimatedUSD=provider;
 if([input,output].every(n=>Number.isSafeInteger(n)&&n>=0)){
  receipt.usage={input,output};
  receipt.estimatedCostMicroUSD=Math.max(Math.ceil((input*10+output*32)/100),Math.ceil((receipt.providerEstimatedUSD??0)*1e6));
 }
 if(receipt.stopReason)return fail(receipt.stopReason);
 if(envelope?.model!==PROFILE.model)return fail('provider-model-mismatch');
 if(envelope.choices?.length!==1||envelope.choices[0].finish_reason!=='stop'||typeof content!=='string')return fail('incomplete-provider-response');
 receipt.complete=true;
 if(receipt.usage===null)return fail('unknown-usage');
 if(input>slot.inputGuard||output>slot.outputMaximum||receipt.estimatedCostMicroUSD>slot.reserveMicroUSD)return fail('usage-outside-reservation');
 try{return {...receipt,...decodeObservationReply(prepared.plan,prepared.target,content)};}
 catch{return fail('local-mechanical-decoder-error');}
}

export async function executeSerial(v,{secret,load,dispatch,save,send,clock=()=>performance.now()}){
 const receipts=[];let stop=null,attempted=0;
 const deadline=clock()+LIMITS.runMs,enough=()=>deadline-clock()>=LIMITS.requestMs+LIMITS.saveReserveMs;
 assert.equal(v.manifest.requests.length,16);
 for(const [i,slot] of v.manifest.requests.entries()){
  if(!enough()){stop='batch-time-budget';break;}
  const bytes=await load(slot);assert.deepEqual(bytes,v.prepared[i].bytes);assert.equal(digest(bytes),slot.sha256);
  if(!enough()){stop='batch-time-budget';break;}
  await dispatch(slot);
  if(!enough()){
   stop='batch-time-budget-after-marker';
   receipts.push(await save(slot,{id:slot.id,requestSha256:slot.sha256,notSent:true,stopReason:stop,
    cells:SEMANTIC.map(center=>({center,status:'technical-missing',reason:'not-sent'}))}));break;
  }
  attempted++;
  let t;try{t=await send(bytes,secret,{headerMs:LIMITS.headersMs,bodyMs:LIMITS.bodyMs,maxBytes:LIMITS.responseBytes,
   networkUntil:Math.min(deadline-LIMITS.saveReserveMs,clock()+LIMITS.requestMs)});}catch{t={raw:null,error:'transport-outcome-unknown'};}
  const receipt=assessWire(t,slot,v.prepared[i],secret);
  receipts.push(await save(slot,receipt));
  if(receipt.stopReason){stop=receipt.stopReason;break;}
 }
 return {planned:16,attempted,notSent:v.manifest.requests.slice(attempted).map(q=>q.id),stop,receipts};
}

async function exclusive(path,value){
 const file=await open(join(OUT,path),'wx');const bytes=pretty(value);
 try{await file.writeFile(bytes,'utf8');await file.sync();}finally{await file.close();}
 return {file:path,sha256:digest(bytes)};
}

async function runPaid(sha,approvedCap){
 const v=await verify(sha),b=v.manifest.budget;
 assertOwnerApproval(v.manifestSha256,approvedCap,sha,b.cumulativeCapMicroUSD);
 await missing(join(OUT,'attempt.json'));
 const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();
 assert(secret.length>=16,'setup-blocker-key-missing-in-process');
 await mkdir(COMMON,{recursive:true});const lock=await open(LOCK,'wx');
 try{
  await lock.writeFile(pretty({kind:RUN,manifestSha256:sha,at:new Date().toISOString()}));await lock.sync();
  await missing(join(OUT,'attempt.json'));
  const historic=await reconcileBeforeRun(),fresh=await readPilotLedger();
  verifyCloudState(v.manifest.cloudReadOnly,fresh);assert.deepEqual(historic.ledger,v.manifest.frozenLedger);
  assert.deepEqual(stageBudget(v.manifest.requests,historic,fresh),b);
  await exclusive('attempt.json',{at:new Date().toISOString(),kind:RUN,manifestSha256:sha,approval:'manual-owner-cap',
   capMicroUSD:b.localChainCapAfterAttemptMicroUSD,capMicroUSDScope:'local-attempt-chain-not-aggregate',
   approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,priorCombinedHeldMicroUSD:b.priorCombinedHeldMicroUSD,
   reservedMicroUSD:b.reserveMicroUSD,maxCalls:16,priorPilotBudgetRecheck:fresh,retries:0,fallback:false,reservationHeldOnUnknown:true});
  const seal=await executeSerial(v,{secret,send:receive,load:slot=>readFile(join(OUT,slot.file)),
   dispatch:async slot=>{
    await exclusive('dispatch-'+slot.id+'.json',{at:new Date().toISOString(),id:slot.id,requestSha256:slot.sha256,
     reservedMicroUSD:slot.reserveMicroUSD,manifestSha256:sha,outcomeUntilReceipt:'uncertain'});
    console.log(slot.id+' — trimitere unică, fără retry.');
   },save:(slot,receipt)=>exclusive('prediction-'+slot.id+'.json',{...receipt,manifestSha256:sha})});
  // No reference comparison or semantic relecture happens in the execution path.
  const write=await exclusive('predictions-seal.json',{...seal,manifestSha256:sha,at:new Date().toISOString(),
   semanticReview:'pending-offline',reservationsReleased:false,nextRun:false});
  console.log(JSON.stringify({attempted:seal.attempted,notSent:seal.notSent,stop:seal.stop,predictionsSealSha256:write.sha256,reviewPending:true}));
 }finally{await lock.close();await unlink(LOCK);}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const args=process.argv.slice(2);
  if(args[0]==='--verify'&&args.length<=2){
   const v=await verify(args[1]);console.log(JSON.stringify({verified:true,manifestSha256:v.manifestSha256,maxCalls:16,judgments:96,
    reserveMicroUSD:v.manifest.budget.reserveMicroUSD,cumulativeCapMicroUSD:v.manifest.budget.cumulativeCapMicroUSD,providerCalls:0}));
  }else{
   assert(args.length===5&&args[0]==='--paid-qa'&&args[1]==='--expected-manifest-sha256'&&args[3]==='--approved-cap-microusd',
    'explicit-owner-approval-and-manifest-required');await runPaid(args[2],args[4]);
  }
 }catch(e){console.error(/^[a-z0-9-]+$/i.test(e.message)?e.message:'run-stopped-no-credential-logged');process.exitCode=1;}
}
