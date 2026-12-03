// Fictional development QA only. Preparation/tests are offline; the owner launches the frozen plan.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assemble as prefixBaseline,isolateTarget,RUN as PREFIX} from './probe-paired-prefix.mjs';
import {RUN as PAIRED,LOCK,LIMITS,sha,validate} from './prepare-paired-details.mjs';
import {assess} from './probe-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';

export const RUN=resolve('output/private-evaluation/2026-11-05-postanalysis-clarification-roles-1');
export const TOTAL_MS=890000;
export const GROUPS=Object.freeze([['t6','F03'],['t7','F04'],['t8','F05']].map(Object.freeze));
export const OLD_REPAIR='Întâi extrage first și second, în această ordine; apoi completează decision și explanation. Pentru repair, first numește exact ambiguitatea/neînțelegerea sau cererea de clarificare, iar second arată ce face B ca să o lămurească (întrebare țintită, răspuns sau autoreparare). O întrebare care doar începe alt subiect nu clarifică.';
export const REPAIR_RULE=`Întâi extrage first și second, în această ordine; apoi completează decision și explanation. Pentru repair, se evaluează comportamentul autorului contribuției B, indicat de author în ținta din cases[].targets[]. P1 și P2 sunt identități, nu roluri fixe de persoană care cere sau oferă clarificări. A și istoricul interpretează B; nu înlocui comportamentul din B cu acțiunea altui participant.
first numește neclaritatea concretă relevantă pentru B: sensul, referința, alternativa sau neînțelegerea care necesită lămurire. Ea poate fi identificată chiar de întrebarea din B, fără o cerere anterioară separată.
second numește acțiunea efectivă din B și distinge: inițierea clarificării printr-o întrebare țintită; răspunsul care precizează o informație cerută; autorepararea prin care autorul își corectează sau precizează propria contribuție. O întrebare țintită din B poate constitui ea însăși o încercare de clarificare. Nu este necesar un răspuns ulterior al interlocutorului și nici dovada că neclaritatea a fost rezolvată. Descrie numai încercarea sau precizarea observabilă, fără să presupui succesul ei. O întrebare care doar deschide alt subiect nu clarifică. Judecă sensul în context, nu prezența unor expresii fixe.`;
export const EXPLANATION_SCOPE='Fiecare explanation justifică numai decizia propriului centru, prin detaliul concret relevant din cazul respectiv. Nu este necesar să numească, să compare sau să justifice verdictul altui centru. La abstain, numește lipsa reală pentru propriul centru; nu declara un comportament absent dacă este explicit în B. Limba, limita de 1–160 caractere și cerințele privind dovezile rămân aceleași.';
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const wire=value=>Buffer.from(JSON.stringify(value),'utf8');
const pretty=value=>Buffer.from(JSON.stringify(value,null,2)+'\n','utf8');
const info=(path,bytes)=>({path,bytes:bytes.length,sha256:sha(bytes)});

export function alignPrompt(prompt) {
  assert.equal(prompt.split(OLD_REPAIR).length,2,'repair-instruction-source-changed');
  return prompt.replace(OLD_REPAIR,REPAIR_RULE)+'\n'+EXPLANATION_SCOPE;
}

export function buildBodies(original) {
  return GROUPS.map(ids=>{
    const isolated=ids.map(id=>isolateTarget(original,id)),body=structuredClone(isolated[0]);
    const cases=isolated.flatMap(b=>JSON.parse(b.messages[1].content).cases);
    assert.equal(new Set(cases.map(c=>c.id)).size,cases.length,'same-conversation-cannot-share-request');
    const schema=body.response_format.json_schema.schema;
    schema.properties.targets.properties=Object.assign({},...isolated.map(b=>b.response_format.json_schema.schema.properties.targets.properties));
    schema.properties.targets.required=[...ids];
    body.messages[0].content=alignPrompt(original.messages[0].content);
    body.messages[1].content=JSON.stringify({language:'ro',cases});
    return body;
  });
}

export async function assemble(heldLockToken=null) {
  const baseline=await prefixBaseline(heldLockToken);
  const [manifest,attempt,result,done,oldBytes,referenceBytes]=await Promise.all([
    ...['manifest.json','attempt.json','result.json','completion.json'].map(n=>json(join(PREFIX,n))),
    readFile(join(PAIRED,'request-body.json')),readFile(join(PAIRED,'references.json'))
  ]);
  assert.deepEqual(manifest,baseline.manifest,'baseline-manifest-changed');
  for(const [name,bytes] of Object.entries(baseline.files)) assert.deepEqual(await readFile(join(PREFIX,name)),bytes,'baseline-artifact-changed');
  assert.equal(attempt.requestSha256,manifest.requestBody.sha256);
  assert.equal(attempt.capMicroUSD,1083381,'budget-needs-reconciliation');
  assert.equal(attempt.priorReservedMicroUSD+attempt.reservationMicroUSD,attempt.capMicroUSD);
  assert.equal(attempt.reservationMicroUSD,manifest.budgetMicroUSD.requestedReservation);
  assert.equal(result.approval.capMicroUSD,attempt.capMicroUSD);
  assert.equal(result.approval.requestSha256,attempt.requestSha256);
  assert.equal(result.outsideReservation,false);
  assert.equal(done.httpStatus,200);assert.equal(done.noNextRun,true);
  const envelope=JSON.parse(result.rawEnvelope);
  assert.equal(envelope.choices[0].finish_reason,'stop');
  assert.deepEqual(validate(envelope.choices[0].message.content,baseline),result.validation);
  assert.equal(sha(oldBytes),manifest.comparison.baselineRequestSha256);
  assert.equal(sha(referenceBytes),manifest.previousReferencesSha256);
  const original=JSON.parse(oldBytes),references=JSON.parse(referenceBytes),bodies=buildBodies(original),files={},requests=[];
  for(const [i,body] of bodies.entries()) {
    const id=String(i+1).padStart(2,'0'),path='request-'+id+'.json',bytes=wire(body),inputGuard=bytes.length+4096;
    assert(inputGuard<=98304,'input-guard-exceeded');
    const reservation=Math.ceil((inputGuard*10+body.max_tokens*32)*125/10000);
    files[path]=bytes;
    const payload=JSON.parse(body.messages[1].content);
    requests.push({id,body:info(path,bytes),targets:[...GROUPS[i]],cells:4,schemaBytes:wire(body.response_format.json_schema.schema).length,
      inputGuard,outputMaximum:body.max_tokens,reservationMicroUSD:reservation,
      inputs:payload.cases.map(c=>({conversation:c.id,target:c.targets[0].id,author:c.targets[0].author,A:c.targets[0].A,B:c.targets[0].B,
        visibleMessages:c.messages.map(m=>m.id)}))});
  }
  const refs=GROUPS.flatMap(ids=>ids.flatMap(id=>references.filter(r=>r.targetId===id)));
  assert.equal(refs.length,12);assert.equal(new Set(refs.map(r=>r.targetId+':'+r.center)).size,12);
  files['references.json']=pretty(refs);
  files['review-blank.json']=pretty({state:'blank-until-responses',provenance:'Future documented AI review, not independent human validation',
    cells:refs.map(r=>({targetId:r.targetId,center:r.center,technicalValid:null,verdictAgrees:null,firstLocatorSufficient:null,
      secondLocatorSufficient:null,firstDetailGroundedOrAbsenceAccurate:null,secondDetailGroundedOrAbsenceAccurate:null,
      explanationConcrete:null,explanationCorrectForOwnCenter:null,explanationInRomanian:null,abstainLackReal:null,
      behaviorOmitted:null,unjustifiedObservation:null,integrallyCorrect:null,note:null}))});
  const protocol={version:'clarification-roles-own-center-review-1',scope:'Romanian fictional inspected development examples only',
    opportunityModes:{t6:'targeted initiation by P1',t7:'clarifying response by P2',t8:'own interpretation corrected in B; not exhaustive coverage of self-repair'},
    controls:{F03:'ordinary new-topic question',F04:'generic acknowledgment',F05:'explicit relevant refusal'},
    mechanical:'Reuse exact per-cell schemas and existing validator. No missing/invalid cell is silently repaired or scored as correct abstention.',
    semantic:'Judge the author of B. An initiation is assessable without a future answer. Record ambiguity, actual action and locator sufficiency separately; do not infer successful resolution.',
    explanation:'Require a specific, true, in-language justification for this center only. No requirement to explain or label any other center.',
    explanationWitnessesAreOfflineOnly:true,
    integral:'Correct fixed-reference verdict AND both grounded concrete details (or accurate missing details) AND sufficient applicable locators AND concrete correct Romanian explanation for own center.',
    abstain:'Verify whether the claimed missing evidence is actually absent. Report missed explicit behavior separately.',
    comparison:'t6 has a previous isolated-prefix baseline; t7/t8 and controls have only a shared-input development baseline. Compare labels, evidence and explanation separately. Do not treat changed batching/review clarification as isolated causal proof or a model improvement.',
    historical:'Never rescore or overwrite historical judgments. No historical note requiring another center is a condition for future review.',
    transport:'Serial 01 then 02 then 03, independent frozen messages; never pass an earlier response to a later request. No retry or fallback.',
    stops:'Stop on transport/HTTP error, wrong model, incomplete generation, integrity failure or budget/usage guard exceeded. Completed structurally invalid replies are preserved; continue serial without repairing them.',
    evaluationDenominators:'12 planned cells. Report attempted requests, complete responses, valid cells, verdict agreements, reviewed details/explanations and integral cells. Unavailable output remains not measured.',
    decision:'Development diagnostic only. Recovery of initiation/response, false alarms on controls, refusal retention, evidence and explanation tradeoffs remain separate. No automatic next experiment or product acceptance.'};
  files['protocol.json']=pretty(protocol);
  const reserve=requests.reduce((s,r)=>s+r.reservationMicroUSD,0),priorReserved=attempt.capMicroUSD;
  const proposal={version:'clarification-roles-prefix-qa-1',state:'prepared-not-dispatched-owner-launch-only',
    endpoint:manifest.endpoint,method:'POST',model:original.model,qaOnly:true,developmentOnly:true,realConversations:false,deploy:false,productScoresEnabled:false,
    requestedCalls:3,paidCalls:0,retries:0,fallback:false,redirects:false,serial:true,
    scope:{centers:['repair','reflection'],language:'ro',targets:6,cells:12,independentScenarios:4,
      groups:'t6,t7,t8 share NEW-RO-02; F03,F04,F05 are three other fictional scenarios',causalPrefixes:true},
    changed:['Clarification role/action instruction explicit, without changing literal rubric','explicit own-center-only explanation requirement'],
    unchanged:['model and generation parameters','literal rubrics','per-cell schema and locator enums','local validator','texts and fixed labels','no future text within a conversation prefix'],
    requests,limitsMs:{perRequest:LIMITS,total:TOTAL_MS},responseBytesMaximum:manifest.responseBytesMaximum,
    sources:{prefixRequestSha256:attempt.requestSha256,pairedRequestSha256:sha(oldBytes),pairedReferencesSha256:sha(referenceBytes)},
    artifacts:Object.entries(files).map(([path,bytes])=>info(path,bytes)),
    budgetMicroUSD:{priorReserved,currentCap:priorReserved,currentAvailable:0,requestedReservation:reserve,requestedCumulativeCap:priorReserved+reserve,
      newFundsReserved:0,retainAllPreviousReservations:true,
      basis:'Unchanged pinned QA estimate, not current billing verification. Sum per request ceil(1.25*(inputGuard*0.10+outputMaximum*0.32)) microUSD; inputGuard=request bytes+4096, not a token count.',
      interruption:'The batch attempt reserves the full approved manifest once, including any unattempted requests after a stop; individual receipts do not add that reservation again.'},
    launchGate:'Exact manifest file SHA-256 and cumulative cap are mandatory. One durable batch attempt, at most one dispatch per body. No automatic restart.'};
  return {manifest:proposal,files,bodies,refs};
}

async function exclusive(path,data) {
  const file=await open(path,'wx');try{await file.writeFile(data);await file.sync();}finally{await file.close();}
}
const receipt=(name,value)=>exclusive(join(RUN,name),pretty(value));
export function verifyApproval(args,m,manifestSha) {
  assert.deepEqual(args,['--paid-qa','--manifest-sha256='+manifestSha,'--cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'exact-manifest-hash-and-cap-required');
}
export async function verifyFrozen(heldLockToken=null) {
  const checked=await assemble(heldLockToken),manifestBytes=await readFile(join(RUN,'manifest.json'));
  assert.deepEqual(JSON.parse(manifestBytes),checked.manifest,'manifest-changed');
  assert.deepEqual(manifestBytes,pretty(checked.manifest),'manifest-bytes-changed');
  assert.deepEqual((await readdir(RUN)).sort(),['manifest.json',...Object.keys(checked.files)].sort(),'batch-already-attempted-or-directory-changed');
  for(const a of checked.manifest.artifacts) {
    const bytes=await readFile(join(RUN,a.path));assert.equal(sha(bytes),a.sha256,'artifact-sha256-mismatch');
    assert.deepEqual(bytes,checked.files[a.path],'artifact-bytes-mismatch');
  }
  return {...checked,manifestSha:sha(manifestBytes)};
}
export function checkedRequest(checked,index) {
  const r=checked.manifest.requests[index],body=checked.bodies[index];
  return {schema:body.response_format.json_schema.schema,refs:checked.refs.filter(x=>r.targets.includes(x.targetId)),
    manifest:{...checked.manifest,inputGuard:r.inputGuard,outputMaximum:r.outputMaximum,
      budgetMicroUSD:{...checked.manifest.budgetMicroUSD,requestedReservation:r.reservationMicroUSD}}};
}

async function paid(args,key) {
  assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-blocker-key-missing-or-invalid-in-this-process');
  const start=performance.now(),stop=start+TOTAL_MS,prep=start+LIMITS.prepare,token=randomUUID();
  const stopAt=(at,reason)=>setTimeout(()=>{console.error(reason);process.exit(1);},Math.max(0,Math.ceil(at-performance.now())));
  const watchdog=stopAt(stop,'batch-total-deadline-reservation-kept-no-retry');
  let phase=stopAt(prep,'preparation-deadline-no-dispatch'),owns=false;
  try {
    await exclusive(LOCK,JSON.stringify({token,pid:process.pid,run:RUN}));owns=true;
    const checked=await verifyFrozen(token),m=checked.manifest,b=m.budgetMicroUSD;
    verifyApproval(args,m,checked.manifestSha);
    assert(performance.now()<prep,'preparation-deadline-no-dispatch');
    await receipt('attempt.json',{at:new Date().toISOString(),manifestSha256:checked.manifestSha,callsMaximum:3,retries:0,fallback:false,
      priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,qaOnly:true});
    clearTimeout(phase);phase=null;
    const results=[];let stopped=null;
    for(const [i,r] of m.requests.entries()) {
      assert(performance.now()<stop-LIMITS.total,'insufficient-time-for-next-request');
      const bytes=checked.files[r.body.path];assert.equal(sha(bytes),r.body.sha256,'request-integrity-before-send');
      await receipt('attempt-'+r.id+'.json',{at:new Date().toISOString(),requestSha256:r.body.sha256,manifestSha256:checked.manifestSha,targets:r.targets,
        reservationPartOfBatchMicroUSD:r.reservationMicroUSD,noRetry:true});
      console.log('Cererea '+r.id+'/03 înregistrată: '+r.targets.join(', ')+'. Aștept antetele până la 240 s. Nu relansa.');
      const requestStop=Math.min(performance.now()+LIMITS.total,stop-LIMITS.save);
      const outcome=await receive(bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:m.responseBytesMaximum,
        networkUntil:requestStop-LIMITS.save});
      phase=stopAt(Math.min(performance.now()+LIMITS.save,requestStop),'receipt-deadline-reservation-kept-no-retry');
      const result=assess(outcome,checkedRequest(checked,i),key);
      await receipt('result-'+r.id+'.json',{...result,requestSha256:r.body.sha256,manifestSha256:checked.manifestSha,
        meteringUnknown:result.conservativeCostMicroUSD===null,noRetry:true});
      clearTimeout(phase);phase=null;results.push(result);
      console.log(JSON.stringify({request:r.id,status:result.validation?.status??'not-measured',httpStatus:result.transport.httpStatus,
        validCells:result.validation?.technicallyValid??null,verdictAgreement:result.validation?.verdictAgreement??null,costEstimateUSD:result.providerEstimatedCostUSD}));
      if(result.transport.error||result.finishReason!=='stop'||result.outsideReservation===true) {
        stopped=result.transport.error||(result.outsideReservation?'budget-or-usage-guard-exceeded':'incomplete-generation');break;
      }
    }
    phase=stopAt(Math.min(performance.now()+LIMITS.save,stop),'completion-deadline-reservation-kept-no-retry');
    const summary={at:new Date().toISOString(),elapsedMs:performance.now()-start,plannedRequests:3,attemptedRequests:results.length,plannedCells:12,
      completeResponses:results.filter(r=>!r.transport.error&&r.finishReason==='stop').length,
      technicallyValid:results.reduce((s,r)=>s+(r.validation?.technicallyValid??0),0),verdictAgreement:results.reduce((s,r)=>s+(r.validation?.verdictAgreement??0),0),
      semanticReview:'pending-not-product-acceptance',stopped,noNextRun:true,capMicroUSD:b.requestedCumulativeCap};
    await receipt('completion.json',summary);return summary;
  }finally{
    try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try{
    const args=process.argv.slice(2);
    if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
    else if(args.length===1&&args[0]==='--prepare') {
      const c=await assemble();await mkdir(RUN);
      for(const [n,bytes]of Object.entries(c.files))await exclusive(join(RUN,n),bytes);
      await receipt('manifest.json',c.manifest);const frozen=await verifyFrozen();console.log(JSON.stringify({manifestSha256:frozen.manifestSha,...c.manifest},null,2));
    }else if(!args.length){const c=await verifyFrozen();console.log(JSON.stringify({status:'verified-not-dispatched',manifestSha256:c.manifestSha,budgetMicroUSD:c.manifest.budgetMicroUSD,paidCalls:0}));}
    else throw new Error('one-explicit-mode-required');
  }catch(e){console.error(/^[a-z0-9-]{1,140}$/.test(e.message)?e.message:'local-check-failed');process.exitCode=1;}
}
