// One fictional QA target per request: later replies must be absent, not merely uncitable.
// Default and --prepare are offline. Paid mode needs the exact frozen SHA and cumulative cap.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir, open, readFile, readdir, unlink} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assemble as previous, validate, RUN as PRIOR, LOCK, LIMITS, sha} from './prepare-paired-details.mjs';
import {assess} from './probe-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {verifyApproval} from './probe-reflection-full-compatible.mjs';

export const RUN = resolve('output/private-evaluation/2026-11-05-postanalysis-paired-prefix-1');
const PRIOR_SHA = 'ac6fa750d630651f1a21b47d11d74ff18f76fcdcef8e11dfb44694b46b9e4cbf';
const FIXED = ['manifest.json','references.json','request-body.json','review-blank.json'];
const json = async path => JSON.parse(await readFile(path,'utf8'));
const wire = obj => Buffer.from(JSON.stringify(obj),'utf8');
const pretty = obj => Buffer.from(JSON.stringify(obj,null,2)+'\n','utf8');
const info = (path,bytes) => ({path,bytes:bytes.length,sha256:sha(bytes)});

export function isolateTarget(original, targetId) {
  const body = structuredClone(original), payload = JSON.parse(original.messages[1].content);
  const cases = payload.cases.filter(g=>g.targets.some(t=>t.id===targetId));
  assert.equal(cases.length,1,'target-must-belong-to-exactly-one-case');
  const source=cases[0], targets=source.targets.filter(t=>t.id===targetId);
  assert.equal(targets.length,1,'target-must-be-unique');
  const target=targets[0], messageIds=source.messages.map(m=>m.id);
  assert.equal(new Set(messageIds).size,messageIds.length,'message-ids-must-be-unique');
  assert(target.B.length>0,'target-needs-B');
  const positions=target.B.map(id=>messageIds.indexOf(id));
  assert(positions.every(i=>i>=0),'target-B-must-exist');
  const cutoff=Math.max(...positions), messages=source.messages.slice(0,cutoff+1);
  assert.deepEqual(messages.map(m=>m.id),target.eligible_ids,'eligible-ids-must-be-exact-prefix');
  assert(target.A.every(id=>messageIds.indexOf(id)>=0&&messageIds.indexOf(id)<Math.min(...positions)),'A-must-precede-B');
  assert(messages.filter(m=>target.B.includes(m.id)).every(m=>m.author===target.author),'target-author-mismatch');
  const schema=structuredClone(original.response_format.json_schema.schema);
  assert(schema.properties.targets.properties[targetId],'target-schema-missing');
  schema.properties.targets.properties={[targetId]:schema.properties.targets.properties[targetId]};
  schema.properties.targets.required=[targetId];
  body.response_format.json_schema.schema=schema;
  body.messages[1].content=JSON.stringify({...payload,cases:[{...source,messages,targets}]});
  const eligibleParts=new Set(messages.flatMap(m=>m.parts.map(p=>p.id)));
  function checkEnums(node) {
    if (!node||typeof node!=='object') return;
    if (node.properties?.primary) {
      for (const id of [...node.properties.primary.enum,...node.properties.more.items.enum]) {
        assert(eligibleParts.has(id),'locator-outside-physical-prefix');
      }
    }
    for (const value of Object.values(node)) if (value&&typeof value==='object') checkEnums(value);
  }
  checkEnums(schema);
  return body;
}

export async function assemble(heldLockToken=null) {
  const base=await previous(heldLockToken);
  const [manifest,attempt,result,done,referenceBytes]=await Promise.all([
    ...['manifest.json','attempt.json','result.json','completion.json'].map(n=>json(join(PRIOR,n))),
    readFile(join(PRIOR,'references.json'))
  ]);
  assert.deepEqual(base.manifest,manifest,'prior-manifest-changed');
  for (const [name,bytes] of Object.entries(base.files)) assert.deepEqual(await readFile(join(PRIOR,name)),bytes,'prior-artifact-changed');
  assert.equal(manifest.requestBody.sha256,PRIOR_SHA);
  assert.equal(attempt.requestSha256,PRIOR_SHA);
  assert.equal(attempt.capMicroUSD,1079358,'budget-needs-reconciliation');
  assert.equal(attempt.priorReservedMicroUSD+attempt.reservationMicroUSD,attempt.capMicroUSD);
  assert.equal(attempt.reservationMicroUSD,manifest.budgetMicroUSD.requestedReservation);
  assert.equal(result.approval.requestSha256,PRIOR_SHA);
  assert.equal(result.approval.capMicroUSD,attempt.capMicroUSD);
  assert.equal(result.outsideReservation,false);
  assert.equal(done.httpStatus,200);
  assert.equal(done.noNextRun,true);
  const parsed=JSON.parse(result.rawEnvelope);
  assert.equal(parsed.choices[0].finish_reason,'stop');
  assert.deepEqual(validate(parsed.choices[0].message.content,base),result.validation,'prior-validation-changed');
  assert.equal(sha(referenceBytes),manifest.references.sha256);
  const original=JSON.parse(base.files['request-body.json']), body=isolateTarget(original,'t6');
  const schema=body.response_format.json_schema.schema, refs=base.refs.filter(r=>r.targetId==='t6');
  assert.deepEqual(refs.map(r=>r.center),['repair','reflection']);
  const request=wire(body), inputGuard=request.length+4096;
  assert(inputGuard<=98304,'input-guard-exceeded');
  const reserve=Math.ceil((inputGuard*10+body.max_tokens*32)*125/10000), priorReserved=attempt.capMicroUSD;
  const references=pretty(refs), review=pretty({state:'blank-until-response',cells:refs.map(r=>({targetId:r.targetId,center:r.center,
    verdictAgrees:null,firstLocatorSufficient:null,secondLocatorSufficient:null,firstDetailGroundedOrAbsenceAccurate:null,
    secondDetailGroundedOrAbsenceAccurate:null,explanationCorrectInRomanian:null,explanationCompatibleWithEligibleText:null,
    unsupportedFutureClaim:null,integrallyCorrect:null,note:null}))});
  const proposal={version:'paired-details-single-prefix-qa-1',state:'prepared-not-dispatched-user-launch-only',
    model:body.model,endpoint:manifest.endpoint,method:'POST',stream:body.stream,qaOnly:true,developmentOnly:true,
    realConversations:false,deploy:false,productScoresEnabled:false,requestedCalls:1,paidCalls:0,retries:0,fallback:false,redirects:false,
    limitsMs:LIMITS,scope:{centers:['repair','reflection'],targets:1,cells:2,conversation:'NEW-RO-02',target:'t6',
      visibleMessages:['m0000','m0001','m0002','m0003','m0004','m0005','m0006'],historyMessages:5,A:'m0005',B:'m0006',
      laterConversationMessagesAbsent:true,wholeConversationAnalysis:false},
    unchanged:['system prompt bytes','per-cell schemas including locator enums','validator','rubrics','selected references',
      'model, temperature, top_p, max_tokens, n and stream','transport and stage limits'],
    changed:['one target and its exact causal prefix only; remove all other targets and unrelated cases from input/output'],
    comparison:{baselineRequestSha256:PRIOR_SHA,cells:['t6:repair','t6:reflection'],
      criteria:'Same verdict, detail grounding, locator sufficiency, concrete explanation and integral criteria. Separately classify vague-compatible, false and temporally unsupported explanations.',
      hypothesis:'Does the isolated eligible prefix avoid the observed claims about a later clarification and the false reflection at t6?',
      limits:'Target count and batch context also change necessarily. One known target cannot establish causal attribution, generalization, recovery of t7/t8, throughput or product acceptance.'},
    requestBody:info('request-body.json',request),references:info('references.json',references),blankReview:info('review-blank.json',review),
    previousReferencesSha256:manifest.references.sha256,schemaBytes:wire(schema).length,inputGuard,outputMaximum:body.max_tokens,
    responseBytesMaximum:manifest.responseBytesMaximum,
    budgetMicroUSD:{priorReserved,currentCap:priorReserved,currentAvailable:0,requestedReservation:reserve,
      requestedCumulativeCap:priorReserved+reserve,incrementAboveCurrentCap:reserve,newFundsReserved:0,retainAllPreviousReservations:true,
      basis:'Unchanged pinned QA estimate, not a live tariff/billing confirmation: ceil(1.25*(inputGuard*0.10 + outputMaximum*0.32)) microUSD. Input guard = request bytes + 4096, not tokenizer output.'},
    compatibility:'Same observed schema mechanisms; target subtree is byte-equivalent after parsing. This exact reduced request is untested; no fallback.',
    launchGate:'User runs the exact SHA and cap command. One persisted attempt only; no paid call during preparation/tests.'};
  return {manifest:proposal,schema,refs,files:{'request-body.json':request,'references.json':references,'review-blank.json':review}};
}

async function exclusive(path,data) {
  const f=await open(path,'wx');
  try { await f.writeFile(data); await f.sync(); } finally { await f.close(); }
}
const receipt=(name,value)=>exclusive(join(RUN,name),pretty(value));

export async function verifyFrozen(heldLockToken=null) {
  assert.deepEqual((await readdir(RUN)).sort(),FIXED,'probe-already-attempted-or-directory-changed');
  const expected=await assemble(heldLockToken), manifest=await json(join(RUN,'manifest.json'));
  assert.deepEqual(expected.manifest,manifest,'manifest-changed');
  for (const entry of [manifest.requestBody,manifest.references,manifest.blankReview]) {
    const saved=await readFile(join(RUN,entry.path));
    assert.equal(sha(saved),entry.sha256,'artifact-sha256-mismatch');
    assert.deepEqual(saved,expected.files[entry.path],'artifact-bytes-mismatch');
  }
  return {...expected,bytes:expected.files['request-body.json']};
}

async function paid(args,key) {
  assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-blocker-key-missing-or-invalid-in-this-process');
  const start=performance.now(), stop=start+LIMITS.total, prep=start+LIMITS.prepare, token=randomUUID();
  const stopAt=(at,reason)=>setTimeout(()=>{console.error(reason);process.exit(1);},Math.max(0,Math.ceil(at-performance.now())));
  const watchdog=stopAt(stop,'total-deadline-reservation-if-attempted-kept-no-retry');
  let phase=stopAt(prep,'preparation-deadline-no-dispatch'),owns=false;
  try {
    await exclusive(LOCK,JSON.stringify({token,pid:process.pid,run:RUN})); owns=true;
    const checked=await verifyFrozen(token), m=checked.manifest, b=m.budgetMicroUSD;
    verifyApproval(args,m);
    assert.deepEqual(m.limitsMs,LIMITS);
    const approval={calls:1,retries:0,fallback:false,requestSha256:m.requestBody.sha256,
      priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap};
    assert(performance.now()<prep,'preparation-deadline-no-dispatch');
    await receipt('attempt.json',{at:new Date().toISOString(),...approval,limitsMs:LIMITS,qaOnly:true});
    console.log('Încercare unică t6 înregistrată; fără replici ulterioare. Aștept antetele până la 240 s. Nu relansa.');
    assert.equal(sha(checked.bytes),approval.requestSha256,'request-integrity-before-send');
    assert(performance.now()<prep,'preparation-deadline-no-dispatch-reservation-kept');
    clearTimeout(phase);
    const preparationMs=performance.now()-start;
    const outcome=await receive(checked.bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,
      maxBytes:m.responseBytesMaximum,networkUntil:stop-LIMITS.save});
    phase=stopAt(Math.min(performance.now()+LIMITS.save,stop),'receipt-deadline-reservation-kept-no-retry');
    const result=assess(outcome,checked,key);
    await receipt('result.json',{...result,preparationMs,approval,meteringUnknown:result.conservativeCostMicroUSD===null,noNextRun:true});
    const summary={at:new Date().toISOString(),elapsedMs:performance.now()-start,stage:outcome.stage,error:result.transport.error,
      httpStatus:outcome.httpStatus,status:result.validation?.status??'not-measured',
      technicallyValid:result.validation?.technicallyValid??null,verdictAgreement:result.validation?.verdictAgreement??null,
      evidenceAndExplanationReview:result.validation?'pending':'not-measured',providerEstimatedCostUSD:result.providerEstimatedCostUSD,noNextRun:true};
    await receipt('completion.json',summary); return summary;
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
