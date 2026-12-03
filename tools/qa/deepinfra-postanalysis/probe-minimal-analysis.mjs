// Minimal JSON wrapper control, derived from exact executed free-prose bytes. QA only.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assemble as freeBaseline,assessFree,RUN as FREE,TARGETS,TOTAL_MS} from './probe-free-explanation.mjs';
import {LOCK,LIMITS,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';

export const RUN=resolve('output/private-evaluation/2026-11-05-postanalysis-minimal-analysis-1');
export const SCHEMA=Object.freeze({type:'object',properties:{analysis:{type:'string'}},required:['analysis'],additionalProperties:false});
export const OLD_SERIALIZATION='Răspunde în română obișnuită, nu în JSON și fără coduri de verdict.';
export const NEW_SERIALIZATION='Răspunde în română obișnuită și fără coduri de verdict. Plasează explicația în câmpul analysis al unui singur obiect JSON, fără text în afara obiectului.';
const BASELINE_SHA='541bbbe6f6fb6396684894ffcb93db8a80dc02eb92e3340fc7de34752a09922e';
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const wire=value=>Buffer.from(JSON.stringify(value),'utf8');
const pretty=value=>Buffer.from(JSON.stringify(value,null,2)+'\n','utf8');
const info=(path,bytes)=>({path,bytes:bytes.length,sha256:sha(bytes)});

export function minimalBody(executed) {
  const body=structuredClone(executed);
  assert(!('response_format'in body),'baseline-already-has-output-format');
  assert.equal(body.messages[0].role,'system');
  assert.equal(body.messages[0].content.split(OLD_SERIALIZATION).length,2,'baseline-serialization-clause-changed');
  body.messages[0].content=body.messages[0].content.replace(OLD_SERIALIZATION,NEW_SERIALIZATION);
  body.response_format={type:'json_schema',json_schema:{name:'vibelink_analysis_string_1',strict:true,schema:structuredClone(SCHEMA)}};
  const {response_format,...rest}=body;
  assert.deepEqual({...rest,messages:executed.messages},executed,'unexpected-request-change');
  assert.deepEqual(body.messages[1],executed.messages[1],'semantic-input-changed');
  return body;
}

export function validateAnalysis(content) {
  let value;try{value=JSON.parse(content);}catch{return{status:'invalid',errors:['invalid-json'],analysis:null};}
  const errors=[];
  if(value===null||typeof value!=='object'||Array.isArray(value))errors.push('root-must-be-object');
  else{
    if(!Object.hasOwn(value,'analysis'))errors.push('analysis-required');
    if(Object.keys(value).some(k=>k!=='analysis'))errors.push('additional-property');
    if(Object.hasOwn(value,'analysis')){
      if(typeof value.analysis!=='string')errors.push('analysis-must-be-string');
      else if(value.analysis.trim().length===0)errors.push('analysis-empty-after-trim');
    }
  }
  return{status:errors.length?'invalid':'valid',errors,analysis:errors.length?null:value.analysis};
}

export function assessMinimal(outcome,request,model,key) {
  const result=assessFree(outcome,request,model,key);
  result.jsonValidation=result.reply===null?{status:'not-measured',errors:[],analysis:null}:validateAnalysis(result.reply);
  result.analysis=result.jsonValidation.analysis;
  // Standard JSON decoding is not repair. Keep the original JSON reply and decoded string separately.
  if(result.analysis!==null&&result.analysis.includes(key)){
    result.rawEnvelope=null;result.reply=null;result.analysis=null;result.completeReply=false;
    result.transport.error='credential-echo-withheld';result.jsonValidation={status:'not-measured',errors:[],analysis:null};
  }
  result.usableAnalysis=result.completeReply&&result.jsonValidation.status==='valid';
  result.formatReview=result.usableAnalysis?'pending-for-analysis-text':'not-measured-no-usable-analysis';
  result.semanticReview=result.usableAnalysis?'pending-not-automatically-scored':'not-measured-no-usable-analysis';
  return result;
}

export async function assemble(heldLockToken=null) {
  const base=await freeBaseline(heldLockToken);
  const [manifestBytes,attempt,done,reviewBytes]=await Promise.all([
    readFile(join(FREE,'manifest.json')),json(join(FREE,'attempt.json')),json(join(FREE,'completion.json')),readFile(join(FREE,'semantic-judgments.json'))
  ]);
  assert.deepEqual(manifestBytes,pretty(base.manifest),'baseline-manifest-bytes-changed');
  assert.equal(sha(manifestBytes),BASELINE_SHA);assert.equal(attempt.manifestSha256,BASELINE_SHA);
  assert.equal(attempt.capMicroUSD,1103457,'budget-needs-reconciliation');
  assert.equal(attempt.priorReservedMicroUSD+attempt.reservationMicroUSD,attempt.capMicroUSD);
  assert.equal(attempt.reservationMicroUSD,base.manifest.budgetMicroUSD.requestedReservation);
  assert.equal(done.attemptedRequests,6);assert.equal(done.completeReplies,6);assert.equal(done.stopped,null);assert.equal(done.noNextRun,true);
  for(const[name,bytes]of Object.entries(base.files))assert.deepEqual(await readFile(join(FREE,name)),bytes,'baseline-artifact-changed');
  for(const q of base.manifest.requests){
    const [result,a,reply]=await Promise.all([json(join(FREE,'result-'+q.id+'.json')),json(join(FREE,'attempt-'+q.id+'.json')),readFile(join(FREE,'reply-'+q.id+'.txt'),'utf8')]);
    assert.equal(a.requestSha256,q.body.sha256);assert.equal(result.requestSha256,q.body.sha256);assert.equal(result.manifestSha256,BASELINE_SHA);
    assert.equal(result.completeReply,true);assert.equal(result.outsideReservation,false);assert.equal(reply,result.reply);
    const reproduced=assessFree({...result.transport,raw:result.rawEnvelope},q,base.manifest.model,'offline-baseline-verification-key-never-sent');
    for(const[k,v]of Object.entries(reproduced))assert.deepEqual(result[k],v,'baseline-receipt-changed');
  }
  const review=JSON.parse(reviewBytes);
  assert.equal(review.manifestSha256,BASELINE_SHA);
  assert.equal(review.totals.behaviorClaimsInAgreement,12);assert.equal(review.totals.strictlyExactQuotes,9);
  assert.equal(review.totals.quotes,10);assert.equal(review.totals.repliesWithOneOrTwoSentences,2);
  const inventory=[];
  for(const name of (await readdir(FREE)).sort())inventory.push(info(name,await readFile(join(FREE,name))));
  const files={},bodies=[],requests=[],diffs=[];
  for(const[i,q]of base.manifest.requests.entries()){
    assert.equal(q.target,TARGETS[i],'baseline-order-changed');
    const executed=JSON.parse(await readFile(join(FREE,q.body.path),'utf8'));
    const body=minimalBody(executed),bytes=wire(body),inputGuard=bytes.length+4096;
    assert(inputGuard<=98304,'input-guard-exceeded');
    const reservation=Math.ceil((inputGuard*10+body.max_tokens*32)*125/10000);
    files[q.body.path]=bytes;bodies.push(body);
    requests.push({...q,body:info(q.body.path,bytes),inputGuard,reservationMicroUSD:reservation,baselineBodySha256:q.body.sha256,
      schemaBytes:wire(SCHEMA).length});
    diffs.push({target:q.target,baselineRequestSha256:q.body.sha256,candidateRequestSha256:sha(bytes),
      changedPaths:['messages[0].content: serialization clause only','response_format: add one-string closed object schema'],
      userMessageByteIdentical:true,allOtherParametersIdentical:true,
      oldSystem:executed.messages[0].content,newSystem:body.messages[0].content});
  }
  files['references.json']=base.files['references.json'];
  files['baseline-inventory.json']=pretty({directory:FREE,manifestSha256:BASELINE_SHA,files:inventory,
    recordedBaseline:{behaviorJudgments:12,behaviorClaimsInAgreement:12,quotes:10,strictlyExactQuotes:9,oneOrTwoSentenceReplies:2,replies:6,
      semanticReviewSha256:sha(reviewBytes),provenance:review.provenance}});
  files['request-diff.json']=pretty(diffs);
  files['review-blank.json']=pretty({state:'blank-until-responses',provenance:'Future documented AI review, not independent human validation',
    targets:TARGETS.map(targetId=>({targetId,responseComplete:null,JSONConforms:null,analysisUsable:null,RomanianProse:null,oneOrTwoSentences:null,shortExactQuotes:null,
      repair:{claimAsWritten:null,agreesWithFixedReference:null,quotesRelevantAndSufficient:null,concreteCorrectExplanation:null,behaviorOmitted:null,unjustifiedObservation:null,note:null},
      reflection:{claimAsWritten:null,agreesWithFixedReference:null,quotesRelevantAndSufficient:null,concreteCorrectExplanation:null,behaviorOmitted:null,unjustifiedObservation:null,note:null}}))});
  const freeProtocol=JSON.parse(base.files['protocol.json']);
  files['protocol.json']=pretty({...freeProtocol,version:'minimal-analysis-wrapper-diagnostic-1',
    prompt:'Same semantic task and instructions. Replace only the no-JSON clause with placing the ordinary-language explanation in analysis, with no text outside the JSON object.',
    wrapper:'Object with exactly one required string property analysis, additionalProperties false. No minLength, maxLength, enum, anyOf, detail fields, verdict fields, locators or scores.',
    mechanical:'JSON.parse without extracting fenced text, then exact root/type/property checks and nonempty string after trim. Preserve raw JSON and the untrimmed decoded analysis. Valid JSON alone is not semantic correctness.',
    completeness:'No usable analysis is not abstention. Preserve incomplete or invalid raw output; report response completeness, JSON conformity and usable-analysis counts independently.',
    causality:'Only the wrapper schema and serialization clause differ from the exact executed six-request free control. Success would apply to this minimal schema on these cases, not any schema or a claim that anyOf alone caused prior errors.',
    report:'Show all six actual analysis texts with per-target comparison to the preserved free baseline; show raw output for any unusable result. Separate JSON, meaning, quotations, explanations and sentence counts.',
    execution:'Same serial order and operational limits; no retry/fallback. Stop on transport/HTTP error, wrong model, incomplete/empty raw reply, integrity or usage/cost guard excess. A complete nonempty reply with invalid JSON is retained and the next fixed request proceeds without repair.'});
  const reserve=requests.reduce((s,r)=>s+r.reservationMicroUSD,0),priorReserved=attempt.capMicroUSD;
  const manifest={version:'minimal-analysis-wrapper-six-target-control-1',state:'prepared-not-dispatched-owner-launch-only',
    model:base.manifest.model,endpoint:base.manifest.endpoint,method:'POST',qaOnly:true,developmentOnly:true,realConversations:false,deploy:false,productScoresEnabled:false,
    requestedCalls:6,paidCalls:0,retries:0,fallback:false,redirects:false,serial:true,
    scope:{language:'ro',targets:6,behaviors:12,independentScenarios:4,centers:['repair','reflection'],characterLimit:null},
    requestOrder:TARGETS,requests,generation:base.manifest.generation,limitsMs:base.manifest.limitsMs,responseBytesMaximum:base.manifest.responseBytesMaximum,
    schema:SCHEMA,changed:['messages[0].content serialization clause only','response_format only'],
    preserved:'Exact executed baseline user messages, prefixes, authors, IDs, request order, semantic task, sampling parameters, max_tokens and operational limits; references remain offline.',
    sourceBaseline:{directory:FREE,manifestSha256:BASELINE_SHA,recordedSemanticAgreement:'12/12',recordedExactQuotes:'9/10',recordedSentenceConformity:'2/6',
      note:'Quoted historical AI review, not re-adjudication, not independent human/product validation.'},
    artifacts:Object.entries(files).map(([path,bytes])=>info(path,bytes)),
    compatibility:'Object/required/string/closed-object mechanisms were already used at this endpoint; this exact candidate has not yet been sent. No minLength and no fallback.',
    budgetMicroUSD:{priorReserved,currentCap:priorReserved,currentAvailable:0,requestedReservation:reserve,requestedCumulativeCap:priorReserved+reserve,
      newFundsReserved:0,retainAllPreviousReservations:true,
      basis:'Unchanged pinned QA estimate, not a live tariff/invoice confirmation: sum ceil(1.25*(inputGuard*0.10+outputMaximum*0.32)) microUSD; inputGuard=request bytes+4096.',
      interruption:'Reserve the complete manifest once at durable batch start and retain it on interruption; individual receipts do not reserve twice.'},
    launchGate:'Exact manifest SHA and cap required. One durable batch attempt, one dispatch per frozen body; no automatic next control.'};
  return{manifest,files,bodies,refs:base.refs};
}

async function exclusive(path,data){const f=await open(path,'wx');try{await f.writeFile(data);await f.sync();}finally{await f.close();}}
const receipt=(name,value)=>exclusive(join(RUN,name),pretty(value));
export function verifyApproval(args,m,manifestSha){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+manifestSha,'--cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'exact-manifest-hash-and-cap-required');}
export async function verifyFrozen(heldLockToken=null){
  const c=await assemble(heldLockToken),bytes=await readFile(join(RUN,'manifest.json'));
  assert.deepEqual(bytes,pretty(c.manifest),'manifest-bytes-changed');
  assert.deepEqual((await readdir(RUN)).sort(),['manifest.json',...Object.keys(c.files)].sort(),'control-already-attempted-or-directory-changed');
  for(const a of c.manifest.artifacts){const b=await readFile(join(RUN,a.path));assert.equal(sha(b),a.sha256,'artifact-sha256-mismatch');assert.deepEqual(b,c.files[a.path],'artifact-bytes-mismatch');}
  return{...c,manifestSha:sha(bytes)};
}

async function paid(args,key){
  assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-blocker-key-missing-or-invalid-in-this-process');
  const start=performance.now(),stop=start+TOTAL_MS,prep=start+LIMITS.prepare,token=randomUUID();
  const stopAt=(at,reason)=>setTimeout(()=>{console.error(reason);process.exit(1);},Math.max(0,Math.ceil(at-performance.now())));
  const watchdog=stopAt(stop,'control-total-deadline-reservation-kept-no-retry');
  let phase=stopAt(prep,'preparation-deadline-no-dispatch'),owns=false;
  try{
    await exclusive(LOCK,JSON.stringify({token,pid:process.pid,run:RUN}));owns=true;
    const c=await verifyFrozen(token),m=c.manifest,b=m.budgetMicroUSD;verifyApproval(args,m,c.manifestSha);
    assert.deepEqual(m.limitsMs,{perRequest:LIMITS,total:TOTAL_MS});
    assert(performance.now()<prep,'preparation-deadline-no-dispatch');
    await receipt('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,callsMaximum:6,retries:0,fallback:false,
      priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,qaOnly:true});
    clearTimeout(phase);phase=null;const results=[];let stopped=null;
    for(const q of m.requests){
      assert(performance.now()<stop-LIMITS.total,'insufficient-time-for-next-request');
      const bytes=c.files[q.body.path];assert.equal(sha(bytes),q.body.sha256,'request-integrity-before-send');
      await receipt('attempt-'+q.id+'.json',{at:new Date().toISOString(),requestSha256:q.body.sha256,manifestSha256:c.manifestSha,target:q.target,
        reservationPartOfBatchMicroUSD:q.reservationMicroUSD,noRetry:true});
      console.log('JSON minimal '+q.id+'/06, '+q.target+': cerere unică trimisă; nu relansa.');
      const until=Math.min(performance.now()+LIMITS.total,stop-LIMITS.save);
      const outcome=await receive(bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:m.responseBytesMaximum,networkUntil:until-LIMITS.save});
      phase=stopAt(Math.min(performance.now()+LIMITS.save,until),'receipt-deadline-reservation-kept-no-retry');
      const r=assessMinimal(outcome,q,m.model,key);
      await receipt('result-'+q.id+'.json',{...r,target:q.target,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,meteringUnknown:r.conservativeCostMicroUSD===null,noRetry:true});
      if(r.reply!==null)await exclusive(join(RUN,'reply-'+q.id+'.txt'),r.reply);
      if(r.analysis!==null)await exclusive(join(RUN,'analysis-'+q.id+'.txt'),r.analysis);
      console.log('\n--- '+q.target+(r.usableAnalysis?' — analysis exact ---\n'+r.analysis:' — rezultat brut / indisponibil ---\n'+(r.reply??'[fără răspuns]'))+'\n--- sfârșit ---');
      clearTimeout(phase);phase=null;results.push(r);
      console.log(JSON.stringify({target:q.target,httpStatus:r.transport.httpStatus,completeReply:r.completeReply,JSONStatus:r.jsonValidation.status,
        usableAnalysis:r.usableAnalysis,costEstimateUSD:r.providerEstimatedCostUSD}));
      if(r.transport.error||!r.completeReply||r.outsideReservation===true){stopped=r.transport.error||(r.outsideReservation?'budget-or-usage-guard-exceeded':'incomplete-or-empty-raw-reply');break;}
    }
    phase=stopAt(Math.min(performance.now()+LIMITS.save,stop),'completion-deadline-reservation-kept-no-retry');
    const summary={at:new Date().toISOString(),elapsedMs:performance.now()-start,plannedRequests:6,attemptedRequests:results.length,
      completeReplies:results.filter(r=>r.completeReply).length,JSONConforming:results.filter(r=>r.jsonValidation.status==='valid').length,
      usableAnalyses:results.filter(r=>r.usableAnalysis).length,plannedBehaviorJudgments:12,
      semanticReview:results.some(r=>r.usableAnalysis)?'pending-for-usable-analyses-only':'not-measured',stopped,noNextRun:true,capMicroUSD:b.requestedCumulativeCap};
    await receipt('completion.json',summary);return summary;
  }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const args=process.argv.slice(2);
    if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
    else if(args.length===1&&args[0]==='--prepare'){
      const c=await assemble();await mkdir(RUN);for(const[n,bytes]of Object.entries(c.files))await exclusive(join(RUN,n),bytes);
      await receipt('manifest.json',c.manifest);const frozen=await verifyFrozen();console.log(JSON.stringify({manifestSha256:frozen.manifestSha,...c.manifest},null,2));
    }else if(!args.length){const c=await verifyFrozen();console.log(JSON.stringify({status:'verified-not-dispatched',manifestSha256:c.manifestSha,budgetMicroUSD:c.manifest.budgetMicroUSD,paidCalls:0}));}
    else throw new Error('one-explicit-mode-required');
  }catch(e){console.error(/^[a-z0-9-]{1,140}$/.test(e.message)?e.message:'local-check-failed');process.exitCode=1;}
}
