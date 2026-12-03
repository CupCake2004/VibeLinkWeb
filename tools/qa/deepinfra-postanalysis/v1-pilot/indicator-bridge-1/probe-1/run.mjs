import assert from 'node:assert/strict';
import {readFile,open,mkdir,unlink,access} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {receive} from '../../../probe-transport-continuation.mjs';
import {firebaseReadAccess,PROJECT} from '../../cloud-readonly.mjs';
import {B,C} from '../../restart-3/ops.mjs';
import {assessListeningCandidate} from '../contract.mjs';
import {OUT,COMMON,LOCK,LIMITS,VERSION_RUN,digest,pretty,verifyFrozen,assertLocalInventory} from './plan.mjs';

const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function matchesFrozenSchema(schema,x){
  if(schema.anyOf)return schema.anyOf.some(s=>matchesFrozenSchema(s,x));
  if(schema.enum&&!schema.enum.includes(x))return false;
  switch(schema.type){
    case 'null':return x===null;
    case 'string':return typeof x==='string';
    case 'integer':return Number.isInteger(x);
    case 'object':return record(x)&&schema.required.every(k=>Object.hasOwn(x,k))&&Object.entries(x).every(([k,v])=>
      Object.hasOwn(schema.properties,k)?matchesFrozenSchema(schema.properties[k],v):schema.additionalProperties!==false);
    default:throw Error('unexpected-frozen-schema-keyword');
  }
}

function auditLocators(q, typed){
  if(!record(typed))return null;
  return Object.fromEntries(['a','b','context'].map(role=>{
    const x=typed[role];if(x===null)return [role,{declared:false}];
    const message=q.target.prefix.find(m=>m.id===x?.messageId),part=message?.parts.find(p=>p.id===x?.partId);
    const inA=q.target.A.includes(message?.id),inB=q.target.B.includes(message?.id);
    const range=part&&Number.isSafeInteger(x?.start)&&Number.isSafeInteger(x?.end)&&x.start>=0&&x.end>x.start&&x.end<=part.text.length;
    return [role,{declared:true,messageId:message?.id??null,author:message?.author??null,eligible:Boolean(message),
      roleCorrect:Boolean(message&&(role==='a'?inA&&message.author!==q.target.author:role==='b'?inB&&message.author===q.target.author:!inA&&!inB)),
      rangeExact:Boolean(range),wholeFirstPart:Boolean(range&&part===message.parts[0]&&x.start===0&&x.end===part.text.length),
      evidence:range?part.text.slice(x.start,x.end):null,semanticRelevance:'requires-offline-review'}];
  }));
}

export function assessTransport(transport,slot,q,secret){
  const {raw:wire,...details}=transport;
  const r={request:slot.id,requestSha256:slot.sha256,target:q.binding.target,owner:q.binding.owner,transport:details,
    rawEnvelope:null,responseId:null,finishReason:null,usage:null,costMicroUSD:null,providerEstimatedUSD:null,actualInvoiceUSD:null,
    stopReason:details.error||null,complete:false,exactJsonSchemaValid:null,locators:null,adapter:null,semanticReview:'not-measured',productScoresEnabled:false};
  if(typeof wire!=='string'){r.stopReason??='response-not-received';return r;}
  if(wire.includes(secret)){r.transport.error='credential-echo-withheld';r.stopReason=r.transport.error;return r;}
  r.rawEnvelope=wire;
  let envelope;try{envelope=JSON.parse(wire);}catch{r.stopReason??='invalid-provider-envelope';return r;}
  if(JSON.stringify(envelope).includes(secret)){r.rawEnvelope=null;r.transport.error='credential-echo-withheld';r.stopReason=r.transport.error;return r;}
  if(typeof envelope?.id==='string'&&/^[a-z0-9_.:-]{1,160}$/i.test(envelope.id))r.responseId=envelope.id;
  const u=envelope?.usage;
  if(Number.isFinite(u?.estimated_cost)&&u.estimated_cost>=0)r.providerEstimatedUSD=u.estimated_cost;
  if([u?.prompt_tokens,u?.completion_tokens].every(n=>Number.isSafeInteger(n)&&n>=0)){
    r.usage={input:u.prompt_tokens,output:u.completion_tokens};
    r.costMicroUSD=Math.max(Math.ceil((u.prompt_tokens*10+u.completion_tokens*32)/100),Math.ceil((r.providerEstimatedUSD??0)*1e6));
    if(u.prompt_tokens>slot.inputGuard||u.completion_tokens>slot.outputMaximum||r.costMicroUSD>slot.reserveMicroUSD)r.stopReason??='usage-outside-reservation';
  }
  if(r.stopReason)return r;
  const choice=envelope?.choices?.[0];
  r.finishReason=typeof choice?.finish_reason==='string'?choice.finish_reason:null;
  if(envelope?.model!==q.body.model){r.stopReason='provider-model-mismatch';return r;}
  if(envelope?.choices?.length!==1||r.finishReason!=='stop'||typeof choice?.message?.content!=='string'){
    r.stopReason='incomplete-or-nontext-provider-response';return r;
  }
  r.complete=true;
  if(r.usage===null)r.stopReason='unknown-usage';
  const text=choice.message.content;
  let value;try{value=JSON.parse(text);}catch{value=undefined;}
  r.exactJsonSchemaValid=matchesFrozenSchema(q.body.response_format.json_schema.schema,value);
  r.locators=auditLocators(q,value?.observations?.listening);
  // Exact schema, branch/locator checks and semantic review are different outputs.
  r.adapter=assessListeningCandidate(q,text);
  return r;
}

export function verifyCloudState(recorded,fresh){
  assert.equal(fresh.heldMicroUSD,recorded.heldMicroUSD,'pilot-budget-held-changed');
  assert.equal(fresh.capMicroUSD,recorded.capMicroUSD,'pilot-budget-cap-changed');
  assert.equal(fresh.controlEnabled,recorded.controlEnabled,'pilot-control-changed');
  assert.equal(fresh.controlExpiryMs,recorded.controlExpiryMs,'pilot-lease-changed');
  assert.equal(fresh.pilotLeaseExpired,true,'pilot-lease-still-active');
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
  const controlExpiryMs=Number(c?.approvalExpiresAtMs?.integerValue),controlEnabled=c?.enabled?.booleanValue;
  assert(Number.isSafeInteger(controlExpiryMs)&&typeof controlEnabled==='boolean','pilot-control-not-readable');
  return {at:new Date().toISOString(),capMicroUSD:Number(b?.capMicroUSD?.integerValue),heldMicroUSD:Number(b?.reservedMicroUSD?.integerValue),
    controlEnabled,controlExpiryMs,pilotLeaseExpired:controlExpiryMs<=Date.now()};
}

export async function executeSerial(v,{secret,load,dispatch,save,send,clock=()=>performance.now()}){
  const planned=v.manifest.requests.length,until=clock()+LIMITS.runMs,rows=[];let stop=null,attempted=0;
  assert.equal(planned,3);
  for(const [i,slot] of v.manifest.requests.entries()){
    const {q,bytes:expected}=v.prepared[i];
    if(until-clock()<LIMITS.requestMs+LIMITS.saveReserveMs){stop='batch-time-budget';break;}
    const bytes=await load(slot);
    assert.deepEqual(bytes,expected,'request-bytes-changed-before-dispatch');assert.equal(digest(bytes),slot.sha256,'request-digest-changed-before-dispatch');
    await dispatch(slot);++attempted;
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

async function exclusive(path,value){
  const handle=await open(path,'wx');
  try{await handle.writeFile(pretty(value),'utf8');await handle.sync();}finally{await handle.close();}
}
async function rejectExistingAttempt(){
  try{await access(join(OUT,'attempt.json'));throw Error('batch-already-attempted-no-retry');}
  catch(e){if(e.code!=='ENOENT')throw e;}
}

export function assertOwnerApproval(sha,cap,approvedSha,expectedCap){
  assert(/^[a-f0-9]{64}$/.test(approvedSha||'')&&sha===approvedSha,'explicit-manifest-approval-required');
  assert.equal(typeof cap==='string'&&/^\d+$/.test(cap)?Number(cap):null,expectedCap,'explicit-cumulative-cap-approval-required');
}

async function runPaid(sha,cap){
  const v=await verifyFrozen(sha);
  assertOwnerApproval(v.manifestSha256,cap,sha,v.manifest.budget.cumulativeCapMicroUSD);
  await rejectExistingAttempt();
  const secret=(process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY||'').trim();
  assert(secret.length>=16,'setup-blocker-key-missing-in-this-process');
  await mkdir(COMMON,{recursive:true});
  const lock=await open(LOCK,'wx');
  try{
    await lock.writeFile(pretty({kind:VERSION_RUN,manifestSha256:sha,at:new Date().toISOString()}));await lock.sync();
    await rejectExistingAttempt();await assertLocalInventory(v.manifest.frozenLedger);
    const fresh=await liveBudget();verifyCloudState(v.manifest.cloudPreflight.snapshot,fresh);
    const b=v.manifest.budget;
    await exclusive(join(OUT,'attempt.json'),{at:new Date().toISOString(),kind:VERSION_RUN,manifestSha256:sha,approval:'manual-owner-cap',
      capMicroUSD:b.localChainCapAfterAttemptMicroUSD,capMicroUSDScope:'local-attempt-chain-not-aggregate',
      approvedCumulativeCapMicroUSD:b.cumulativeCapMicroUSD,priorCombinedHeldMicroUSD:b.priorCombinedHeldMicroUSD,
      reservedMicroUSD:b.reserveMicroUSD,maxCalls:3,priorPilotBudgetRecheck:fresh,retries:0,fallback:false,reservationHeldOnUnknown:true});
    const summary=await executeSerial(v,{secret,send:receive,load:slot=>readFile(join(OUT,slot.file)),
      dispatch:async slot=>{
        await exclusive(join(OUT,'dispatch-'+slot.id+'.json'),{at:new Date().toISOString(),target:slot.binding.target,sha256:slot.sha256,
          reserveMicroUSD:slot.reserveMicroUSD,dispatchMarkerBeforeSend:true,outcomeUntilReceipt:'uncertain',manifestSha256:sha});
        console.log(slot.id+' — solicitare unică; nu relansa.');
      },
      save:(slot,r)=>exclusive(join(OUT,'result-'+slot.id+'.json'),{...r,manifestSha256:sha})});
    const {rows,...small}=summary;
    await exclusive(join(OUT,'execution-summary.json'),{...small,manifestSha256:sha,semanticReview:'pending-offline',
      reservedMicroUSD:b.reserveMicroUSD,productScoresEnabled:false});
    return small;
  }finally{await lock.close();await unlink(LOCK);}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const args=process.argv.slice(2);
    if(args.length===1&&args[0]==='--verify'){
      const v=await verifyFrozen();console.log(JSON.stringify({verified:true,manifestSha256:v.manifestSha256,planned:v.manifest.maxCalls,
        reserveMicroUSD:v.manifest.budget.reserveMicroUSD,approvalRequired:true,providerCalls:0}));
    }else{
      assert(args.length===5&&args[0]==='--paid-qa'&&args[1]==='--expected-manifest-sha256'&&args[3]==='--approved-cap-microusd',
        'explicit-owner-approval-and-manifest-required');
      console.log(JSON.stringify(await runPaid(args[2],args[4])));
    }
  }catch(e){console.error(/^[a-z0-9-]+$/i.test(e.message)?e.message:'diagnostic-stopped-no-secret-logged');process.exitCode=1;}
}
