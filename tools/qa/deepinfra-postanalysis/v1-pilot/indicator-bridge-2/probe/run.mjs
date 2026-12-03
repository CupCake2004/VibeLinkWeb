import assert from 'node:assert/strict';
import {readFile,open,mkdir,unlink,access} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {receive} from '../../../probe-transport-continuation.mjs';
import {firebaseReadAccess,PROJECT} from '../../cloud-readonly.mjs';
import {B,C} from '../../restart-3/ops.mjs';
import {matchesFrozenSchema,assertOwnerApproval,verifyCloudState} from '../../indicator-bridge-1/probe-1/run.mjs';
import {assessListeningIdsCandidate} from '../contract.mjs';
import {OUT,COMMON,LOCK,LIMITS,RUN,digest,pretty,verify,assertLocalInventory} from './plan.mjs';

export function assessTransport({raw,...transport},slot,q,secret){
  const r={request:slot.id,requestSha256:slot.sha256,target:q.binding.target,owner:q.binding.owner,transport,
    rawEnvelope:null,responseId:null,finishReason:null,usage:null,costMicroUSD:null,providerEstimatedUSD:null,actualInvoiceUSD:null,
    stopReason:transport.error??null,complete:false,exactJsonSchemaValid:null,adapter:null,semanticReview:'not-measured',productScoresEnabled:false};
  if(typeof raw!=='string'){r.stopReason??='response-not-received';return r;}
  const withheld=()=>{r.rawEnvelope=null;r.stopReason=r.transport.error='credential-echo-withheld';return r;};
  if(raw.includes(secret))return withheld();
  r.rawEnvelope=raw;
  let envelope;try{envelope=JSON.parse(raw);}catch{r.stopReason??='invalid-provider-envelope';return r;}
  if(JSON.stringify(envelope).includes(secret)||(Array.isArray(envelope?.choices)&&envelope.choices.some(c=>{
    try{return JSON.stringify(JSON.parse(c?.message?.content)).includes(secret);}catch{return false;}
  })))return withheld();
  const u=envelope?.usage;
  if(typeof envelope?.id==='string'&&/^[a-z0-9_.:-]{1,160}$/i.test(envelope.id))r.responseId=envelope.id;
  if(Number.isFinite(u?.estimated_cost)&&u.estimated_cost>=0)r.providerEstimatedUSD=u.estimated_cost;
  if([u?.prompt_tokens,u?.completion_tokens].every(n=>Number.isSafeInteger(n)&&n>=0)){
    r.usage={input:u.prompt_tokens,output:u.completion_tokens};
    r.costMicroUSD=Math.max(Math.ceil((u.prompt_tokens*10+u.completion_tokens*32)/100),Math.ceil((r.providerEstimatedUSD??0)*1e6));
    if(u.prompt_tokens>slot.inputGuard||u.completion_tokens>slot.outputMaximum||r.costMicroUSD>slot.reserveMicroUSD)r.stopReason??='usage-outside-reservation';
  }
  if(r.stopReason)return r;
  const choice=envelope?.choices?.[0];r.finishReason=typeof choice?.finish_reason==='string'?choice.finish_reason:null;
  if(envelope?.model!==q.body.model){r.stopReason='provider-model-mismatch';return r;}
  if(!Array.isArray(envelope?.choices)||envelope.choices.length!==1||r.finishReason!=='stop'||typeof choice?.message?.content!=='string'){
    r.stopReason='incomplete-or-nontext-provider-response';return r;
  }
  r.complete=true;
  if(r.usage===null)r.stopReason='unknown-usage';
  const text=choice.message.content;
  let decoded;try{decoded=JSON.parse(text);}catch{decoded=undefined;}
  r.exactJsonSchemaValid=matchesFrozenSchema(q.body.response_format.json_schema.schema,decoded);
  r.adapter=assessListeningIdsCandidate(q,text);
  return r;
}

export async function executeSerial(v,{secret,load,dispatch,save,send,clock=()=>performance.now()}){
  const planned=v.manifest.requests.length,until=clock()+LIMITS.runMs,rows=[];let stop=null,attempted=0;
  assert.equal(planned,3);
  const enoughTime=()=>until-clock()>=LIMITS.requestMs+LIMITS.saveReserveMs;
  for(const [i,slot] of v.manifest.requests.entries()){
    if(!enoughTime()){stop='batch-time-budget';break;}
    const {q,bytes:expected}=v.prepared[i],bytes=await load(slot);
    assert.deepEqual(bytes,expected,'request-bytes-changed-before-dispatch');assert.equal(digest(bytes),slot.sha256,'request-digest-changed-before-dispatch');
    if(!enoughTime()){stop='batch-time-budget';break;}
    await dispatch(slot);
    if(!enoughTime()){
      stop='batch-time-budget-after-marker';
      await save(slot,{request:slot.id,requestSha256:slot.sha256,target:q.binding.target,owner:q.binding.owner,
        dispatchStatus:'not-sent',complete:false,exactJsonSchemaValid:null,costMicroUSD:null,stopReason:stop,semanticReview:'not-measured'});
      break;
    }
    ++attempted;
    let t;
    try{t=await send(bytes,secret,{headerMs:LIMITS.headersMs,bodyMs:LIMITS.bodyMs,maxBytes:LIMITS.responseBytes,
      networkUntil:Math.min(until-LIMITS.saveReserveMs,clock()+LIMITS.requestMs)});}
    catch{t={raw:null,error:'transport-outcome-unknown'};}
    const r=assessTransport(t,slot,q,secret);
    await save(slot,r);rows.push(r);if(r.stopReason){stop=r.stopReason;break;}
  }
  return {planned,attempted,received:rows.filter(r=>r.rawEnvelope!==null).length,complete:rows.filter(r=>r.complete).length,
    exactSchemaValid:rows.filter(r=>r.exactJsonSchemaValid===true).length,rows,stop,
    knownCostMicroUSD:rows.reduce((n,r)=>n+(r.costMicroUSD??0),0),unknownCost:rows.filter(r=>r.costMicroUSD===null).map(r=>r.request),
    notSent:v.manifest.requests.slice(attempted).map(q=>q.id),invoiceVerified:false,nextRun:false};
}

async function liveBudget(){
  const token=await firebaseReadAccess();
  async function read(path,fields){
    const url=new URL('https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents/'+path);
    for(const k of fields)url.searchParams.append('mask.fieldPaths',k);
    const r=await fetch(url,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(20000)});
    assert(r.ok,'pilot-budget-read-http-'+r.status);return (await r.json()).fields;
  }
  const [b,c]=await Promise.all([read(B,['capMicroUSD','reservedMicroUSD']),read(C,['enabled','approvalExpiresAtMs'])]);
  const controlExpiryMs=Number(c?.approvalExpiresAtMs?.integerValue),controlEnabled=c?.enabled?.booleanValue,
    capMicroUSD=Number(b?.capMicroUSD?.integerValue),heldMicroUSD=Number(b?.reservedMicroUSD?.integerValue);
  assert([controlExpiryMs,capMicroUSD,heldMicroUSD].every(Number.isSafeInteger)&&typeof controlEnabled==='boolean','pilot-budget-or-control-not-readable');
  return {at:new Date().toISOString(),capMicroUSD,heldMicroUSD,controlEnabled,controlExpiryMs,pilotLeaseExpired:controlExpiryMs<=Date.now()};
}

async function exclusive(path,value){
  const handle=await open(path,'wx');
  try{await handle.writeFile(pretty(value),'utf8');await handle.sync();}finally{await handle.close();}
}
async function rejectExistingAttempt(){
  try{await access(join(OUT,'attempt.json'));throw Error('batch-already-attempted-no-retry');}catch(e){if(e.code!=='ENOENT')throw e;}
}

async function runPaid(sha,cap){
  const v=await verify(sha),b=v.manifest.budget;
  assertOwnerApproval(v.manifestSha256,cap,sha,b.cumulativeCapMicroUSD);
  await rejectExistingAttempt();
  const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();
  assert(secret.length>=16,'setup-blocker-key-missing-in-this-process');
  await mkdir(COMMON,{recursive:true});
  const lock=await open(LOCK,'wx');
  try{
    await lock.writeFile(pretty({kind:RUN,manifestSha256:sha,at:new Date().toISOString()}));await lock.sync();
    await rejectExistingAttempt();await assertLocalInventory(v.manifest.frozenLedger);
    const fresh=await liveBudget();verifyCloudState(v.manifest.cloud.snapshot,fresh);
    assert.equal(v.manifest.frozenLedger.conservativeHeldMicroUSD+b.pilotDeltaHeldMicroUSD+b.reserveMicroUSD,b.cumulativeCapMicroUSD);
    await exclusive(join(OUT,'attempt.json'),{at:new Date().toISOString(),kind:RUN,manifestSha256:sha,approval:'manual-owner-cap',
      capMicroUSD:b.localChainCapAfterAttemptMicroUSD,capMicroUSDScope:'local-attempt-chain-not-aggregate',
      approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,priorCombinedHeldMicroUSD:b.priorCombinedHeldMicroUSD,
      reservedMicroUSD:b.reserveMicroUSD,maxCalls:3,priorPilotBudgetRecheck:fresh,retries:0,fallback:false,reservationHeldOnUnknown:true});
    const summary=await executeSerial(v,{secret,send:receive,load:slot=>readFile(join(OUT,slot.file)),
      dispatch:async slot=>{
        await exclusive(join(OUT,'dispatch-'+slot.id+'.json'),{at:new Date().toISOString(),target:slot.binding.target,sha256:slot.sha256,
          reserveMicroUSD:slot.reserveMicroUSD,dispatchMarkerBeforeSend:true,outcomeUntilReceipt:'uncertain',manifestSha256:sha});
        console.log(slot.id+' — solicitare unică; nu relansa.');
      },save:(slot,r)=>exclusive(join(OUT,'result-'+slot.id+'.json'),{...r,manifestSha256:sha})});
    const {rows,...small}=summary;
    await exclusive(join(OUT,'execution-summary.json'),{...small,manifestSha256:sha,semanticReview:'pending-offline',
      reservedMicroUSD:b.reserveMicroUSD,productScoresEnabled:false});
    return small;
  }finally{await lock.close();await unlink(LOCK);}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const args=process.argv.slice(2);
    if(args[0]==='--verify'&&args.length<=2){
      const v=await verify(args[1]);
      console.log(JSON.stringify({verified:true,manifestSha256:v.manifestSha256,planned:v.manifest.maxCalls,
        reserveMicroUSD:v.manifest.budget.reserveMicroUSD,cumulativeCapMicroUSD:v.manifest.budget.cumulativeCapMicroUSD,approvalRequired:true,providerCalls:0}));
    }else{
      assert(args.length===5&&args[0]==='--paid-qa'&&args[1]==='--expected-manifest-sha256'&&args[3]==='--approved-cap-microusd',
        'explicit-owner-approval-and-manifest-required');
      console.log(JSON.stringify(await runPaid(args[2],args[4])));
    }
  }catch(e){console.error(/^[a-z0-9-]+$/i.test(e.message)?e.message:'diagnostic-stopped-no-secret-logged');process.exitCode=1;}
}
