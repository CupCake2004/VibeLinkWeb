// QA only. A paid run requires the exact SHA/cap and creates a single durable attempt.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir, open, readFile, readdir, unlink} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {receive} from './probe-transport-continuation.mjs';
import {verifyApproval} from './probe-reflection-full-compatible.mjs';
import {assemble, validate, RUN, LOCK, LIMITS, sha} from './prepare-paired-details.mjs';

const FIXED = ['manifest.json','references.json','request-body.json','review-blank.json'];
const json = async path => JSON.parse(await readFile(path,'utf8'));
const now = () => performance.now();
async function exclusive(path,data) {
  const f=await open(path,'wx');
  try { await f.writeFile(data); await f.sync(); } finally { await f.close(); }
}
const receipt = (name,value) => exclusive(join(RUN,name),JSON.stringify(value,null,2)+'\n');

export async function verifyFrozen(heldLockToken=null) {
  assert.deepEqual((await readdir(RUN)).sort(),FIXED,'probe-already-attempted-or-directory-changed');
  const [checked,manifest]=await Promise.all([assemble(heldLockToken),json(join(RUN,'manifest.json'))]);
  assert.deepEqual(checked.manifest,manifest,'manifest-changed');
  const bytes=await readFile(join(RUN,manifest.requestBody.path));
  for (const [entry,saved] of [[manifest.requestBody,bytes],[manifest.references,await readFile(join(RUN,manifest.references.path))],
    [manifest.blankReview,await readFile(join(RUN,manifest.blankReview.path))]]) {
    assert.equal(sha(saved),entry.sha256,'artifact-sha256-mismatch');
    assert.deepEqual(saved,checked.files[entry.path],'artifact-bytes-mismatch');
  }
  return {...checked,bytes};
}

export function assess(outcome,checked,key) {
  const {raw,...transport}=outcome;
  const r={transport,rawEnvelope:null,usage:null,providerEstimatedCostUSD:null,conservativeCostMicroUSD:null,
    actualChargeUSD:null,outsideReservation:null,finishReason:null,validation:null,productScoresEnabled:false};
  if (raw===null) return r;
  if (raw.includes(key)) { transport.error??='credential-echo-withheld'; return r; }
  let envelope;
  try { envelope=JSON.parse(raw); } catch { r.rawEnvelope=raw; transport.error??='invalid-http-envelope'; return r; }
  if (JSON.stringify(envelope).includes(key)) { transport.error??='credential-echo-withheld'; return r; }
  r.rawEnvelope=raw;
  const u=envelope?.usage, m=checked.manifest;
  if (Number.isFinite(u?.estimated_cost)&&u.estimated_cost>=0) r.providerEstimatedCostUSD=u.estimated_cost;
  if ([u?.prompt_tokens,u?.completion_tokens].every(v=>Number.isSafeInteger(v)&&v>=0)) {
    r.usage={input:u.prompt_tokens,output:u.completion_tokens};
    r.conservativeCostMicroUSD=Math.ceil(Math.max(r.usage.input*.10+r.usage.output*.32,(r.providerEstimatedCostUSD??0)*1e6));
    r.outsideReservation=r.usage.input>m.inputGuard||r.usage.output>m.outputMaximum||r.conservativeCostMicroUSD>m.budgetMicroUSD.requestedReservation;
  }
  if (transport.error) return r;
  if (envelope?.model!==m.model) { transport.error='provider-model-mismatch'; return r; }
  const choice=envelope.choices?.[0], content=choice?.message?.content;
  r.finishReason=typeof choice?.finish_reason==='string'?choice.finish_reason:null;
  r.validation=validate(typeof content==='string'?content:'',checked,r.finishReason==='stop'&&typeof content==='string');
  return r;
}

async function paid(args,key) {
  assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-blocker-key-missing-or-invalid-in-this-process');
  const start=now(), stop=start+LIMITS.total, prep=start+LIMITS.prepare, token=randomUUID();
  const stopAt=(at,reason)=>setTimeout(()=>{console.error(reason);process.exit(1);},Math.max(0,Math.ceil(at-now())));
  const watchdog=stopAt(stop,'total-deadline-reservation-if-attempted-kept-no-retry');
  let phase=stopAt(prep,'preparation-deadline-no-dispatch'), owns=false;
  try {
    await exclusive(LOCK,JSON.stringify({token,pid:process.pid,run:RUN})); owns=true;
    const checked=await verifyFrozen(token), m=checked.manifest, b=m.budgetMicroUSD;
    verifyApproval(args,m);
    assert.deepEqual(m.limitsMs,LIMITS);
    const approval={calls:1,retries:0,fallback:false,requestSha256:m.requestBody.sha256,
      priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap};
    assert(now()<prep,'preparation-deadline-no-dispatch');
    await receipt('attempt.json',{at:new Date().toISOString(),...approval,limitsMs:LIMITS,qaOnly:true});
    console.log('Încercare unică înregistrată. Aștept antetele până la 240 s. Nu relansa comanda.');
    assert.equal(sha(checked.bytes),approval.requestSha256,'request-integrity-before-send');
    assert(now()<prep,'preparation-deadline-no-dispatch-reservation-kept');
    clearTimeout(phase);
    const preparationMs=now()-start;
    const outcome=await receive(checked.bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,
      maxBytes:m.responseBytesMaximum,networkUntil:stop-LIMITS.save});
    phase=stopAt(Math.min(now()+LIMITS.save,stop),'receipt-deadline-reservation-kept-no-retry');
    const result=assess(outcome,checked,key);
    await receipt('result.json',{...result,preparationMs,approval,meteringUnknown:result.conservativeCostMicroUSD===null,noNextRun:true});
    const summary={at:new Date().toISOString(),elapsedMs:now()-start,stage:outcome.stage,error:result.transport.error,httpStatus:outcome.httpStatus,
      status:result.validation?.status??'not-measured',technicallyValid:result.validation?.technicallyValid??null,
      verdictAgreement:result.validation?.verdictAgreement??null,evidenceAndExplanationReview:result.validation?'pending':'not-measured',
      providerEstimatedCostUSD:result.providerEstimatedCostUSD,noNextRun:true};
    await receipt('completion.json',summary);
    return summary;
  } finally {
    try { if (owns&&(await json(LOCK)).token===token) await unlink(LOCK); }
    finally { clearTimeout(phase); clearTimeout(watchdog); }
  }
}

if (process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const args=process.argv.slice(2);
    if (args[0]==='--paid-qa'&&args.length===3) console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
    else if (args.length===1&&args[0]==='--prepare') {
      const c=await assemble(); await mkdir(RUN);
      for (const [n,data] of Object.entries(c.files)) await exclusive(join(RUN,n),data);
      await receipt('manifest.json',c.manifest); await verifyFrozen(); console.log(JSON.stringify(c.manifest,null,2));
    } else if (!args.length) {
      const {manifest:m}=await verifyFrozen();
      console.log(JSON.stringify({status:'verified-not-dispatched',requestSha256:m.requestBody.sha256,budgetMicroUSD:m.budgetMicroUSD,paidCalls:0}));
    } else throw new Error('one-explicit-mode-required');
  } catch (e) {
    console.error(/^[a-z0-9-]{1,140}$/.test(e.message)?e.message:'local-check-failed');process.exitCode=1;
  }
}
