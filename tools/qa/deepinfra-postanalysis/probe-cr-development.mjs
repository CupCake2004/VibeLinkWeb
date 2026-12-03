// One frozen bilingual fictional development batch. No automatic next prompt, data expansion or retry.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assemble as minimalBaseline,assessMinimal,RUN as MINIMAL} from './probe-minimal-analysis.mjs';
import {TASK} from './probe-free-explanation.mjs';
import {LOCK,LIMITS,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {entries} from './cr-development-fixtures.mjs';

export const RUN=resolve('output/private-evaluation/2026-11-05-postanalysis-cr-ro-en-1');
export const TOTAL_MS=6980000;
export const CLARIFICATION_NOTE='Clarificare: include întrebarea țintită care identifică o ambiguitate, răspunsul care lămurește acea întrebare și autorepararea explicită. Nu este necesară o afirmație falsă anterioară; poate exista incertitudine între mai multe sensuri. O întrebare despre un subiect nou nu devine automat Clarificare.';
export const REFLECTION_NOTE='Reflecție: criteriul este reconsiderarea propriei perspective. Prezența sau absența justificării unui refuz nu demonstrează, singură, reconsiderarea. Nici exprimarea îndoielii nu este obligatorie dacă schimbarea este explicită.';
const BASELINE_SHA='12641fa495546c41ee6521ffaa77d682c2ccff881698f2274e0a68eb0769761a';
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const wire=value=>Buffer.from(JSON.stringify(value),'utf8');
const pretty=value=>Buffer.from(JSON.stringify(value,null,2)+'\n','utf8');
const info=(path,bytes)=>({path,bytes:bytes.length,sha256:sha(bytes)});
const overlapPath=new URL('./cr-development-overlap.json',import.meta.url);

export function buildBody(template,entry){
  const body=structuredClone(template),t=entry.target;
  assert.deepEqual(entry.messages.map(m=>m.id),t.eligible_ids,'prefix-must-be-complete');
  assert.deepEqual(t.B,[entry.messages.at(-1).id]);assert.deepEqual(t.A,[entry.messages.at(-2).id]);
  assert.equal(entry.messages.at(-1).author,t.author);
  const lines=entry.messages.map(m=>{
    const role=t.B.includes(m.id)?'B':t.A.includes(m.id)?'A':'istoric';
    return '['+m.id+' | '+m.author+' | '+role+']\n'+m.parts.map(p=>'['+p.id+'] '+p.text).join('\n');
  });
  body.messages[0].content=template.messages[0].content+'\n'+CLARIFICATION_NOTE+'\n'+REFLECTION_NOTE;
  body.messages[1].content='Țintă: '+t.id+'\nAutorul contribuției B: '+t.author+'\nIntervenția A: '+t.A.join(', ')+
    '\nContribuția B: '+t.B.join(', ')+'\n\n<conversatie>\n'+lines.join('\n\n')+'\n</conversatie>\n\n'+TASK;
  assert.deepEqual({...body,messages:template.messages},template,'configuration-other-than-input-changed');
  return body;
}

export async function assemble(heldLockToken=null){
  const base=await minimalBaseline(heldLockToken);
  const[manifestBytes,attempt,done,overlapBytes]=await Promise.all([readFile(join(MINIMAL,'manifest.json')),json(join(MINIMAL,'attempt.json')),
    json(join(MINIMAL,'completion.json')),readFile(overlapPath)]);
  assert.deepEqual(manifestBytes,pretty(base.manifest));assert.equal(sha(manifestBytes),BASELINE_SHA);
  assert.equal(attempt.manifestSha256,BASELINE_SHA);assert.equal(attempt.capMicroUSD,1109738,'budget-needs-reconciliation');
  assert.equal(attempt.priorReservedMicroUSD+attempt.reservationMicroUSD,attempt.capMicroUSD);
  assert.equal(attempt.reservationMicroUSD,base.manifest.budgetMicroUSD.requestedReservation);
  assert.equal(done.attemptedRequests,6);assert.equal(done.usableAnalyses,6);assert.equal(done.stopped,null);assert.equal(done.noNextRun,true);
  for(const[n,b]of Object.entries(base.files))assert.deepEqual(await readFile(join(MINIMAL,n)),b,'baseline-artifact-changed');
  for(const q of base.manifest.requests){
    const[r,a,raw,analysis]=await Promise.all([json(join(MINIMAL,'result-'+q.id+'.json')),json(join(MINIMAL,'attempt-'+q.id+'.json')),
      readFile(join(MINIMAL,'reply-'+q.id+'.txt'),'utf8'),readFile(join(MINIMAL,'analysis-'+q.id+'.txt'),'utf8')]);
    assert.equal(a.requestSha256,q.body.sha256);assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,BASELINE_SHA);
    assert.equal(r.usableAnalysis,true);assert.equal(r.outsideReservation,false);assert.equal(raw,r.reply);assert.equal(analysis,r.analysis);
    const reproduced=assessMinimal({...r.transport,raw:r.rawEnvelope},q,base.manifest.model,'offline-baseline-verification-key-never-sent');
    for(const[k,v]of Object.entries(reproduced))assert.deepEqual(r[k],v,'baseline-receipt-changed');
  }
  const corpus=entries(),overlap=JSON.parse(overlapBytes);
  assert.equal(corpus.length,24);assert.equal(sha(wire(corpus)),overlap.fixturesSha256,'overlap-audit-dataset-mismatch');
  assert.equal(overlap.exactMatches.length,0);assert.equal(overlap.nearMatches.length,0);
  const inventory=[];for(const name of(await readdir(MINIMAL)).sort())inventory.push(info(name,await readFile(join(MINIMAL,name))));
  const files={},bodies=[],requests=[];
  for(const[i,entry]of corpus.entries()){
    const body=buildBody(base.bodies[0],entry),id=String(i+1).padStart(2,'0'),path='request-'+id+'.json',bytes=wire(body),inputGuard=bytes.length+4096;
    assert(inputGuard<=98304,'input-guard-exceeded');
    const reservation=Math.ceil((inputGuard*10+body.max_tokens*32)*125/10000);
    files[path]=bytes;bodies.push(body);
    requests.push({id,target:entry.id,family:entry.family,inputLanguage:entry.language,outputLanguage:'ro',author:entry.target.author,
      body:info(path,bytes),inputGuard,outputMaximum:body.max_tokens,reservationMicroUSD:reservation,
      visibleMessages:entry.target.eligible_ids,A:entry.target.A,B:entry.target.B,behavior:entry.behavior,constructedChallenge:entry.constructedChallenge});
  }
  const refs=corpus.flatMap(e=>e.references);
  const inventoryClasses=Object.fromEntries(['ro','en'].map(language=>[language,Object.fromEntries(['repair','reflection'].map(center=>[center,
    Object.fromEntries(['support','counter','abstain'].map(label=>[label,refs.filter(r=>r.language===language&&r.center===center&&r.label===label).length]))]))]));
  files['corpus.json']=pretty(corpus);files['references.json']=pretty(refs);files['overlap-check.json']=overlapBytes;
  files['baseline-inventory.json']=pretty({directory:MINIMAL,manifestSha256:BASELINE_SHA,files:inventory,historicalScoresUnchanged:true});
  files['review-blank.json']=pretty({state:'blank-until-responses',provenance:'Future documented AI review, not independent human validation',
    targets:corpus.map(e=>({targetId:e.id,family:e.family,inputLanguage:e.language,outputLanguage:'ro',responseComplete:null,JSONConforms:null,
      analysisUsable:null,RomanianProse:null,oneOrTwoSentences:null,shortExactQuotes:null,
      repair:{claimAsWritten:null,agreesWithFixedReference:null,quotesRelevantAndSufficient:null,concreteCorrectExplanation:null,behaviorOmitted:null,unjustifiedObservation:null,contradiction:null,note:null},
      reflection:{claimAsWritten:null,agreesWithFixedReference:null,quotesRelevantAndSufficient:null,concreteCorrectExplanation:null,behaviorOmitted:null,unjustifiedObservation:null,contradiction:null,note:null}}))});
  files['protocol.json']=pretty({version:'cr-ro-en-development-1',scope:'One new development batch: 24 targets, 48 judgments, 12 scenario families. Not final product validation.',
    provenance:'Texts and fixed references authored by Codex AI; EN is adaptation of RO. Same-author offline consistency/translation check only, no independent blind/human validation.',
    grouping:'RO and EN stay in the same scenario family and development partition. Do not count translations as independent scenarios. No use for training.',
    novelty:'AI scenes newly authored for this batch. Bounded textual overlap snapshot with nine source artifacts is frozen; this is not proof of semantic or pretraining independence.',
    prompt:'Keep prior minimal analysis schema and semantic task. Append only the two owner-specified Clarification/Reflection notes, without examples or expected labels.',
    language:'RO/EN denotes input language. All outputs remain Romanian as in the existing prompt; this tests EN input comprehension, not EN output generation.',
    input:'One target per request, its exact eligible prefix only; authors/IDs and A/B explicit. No future or preceding model results in any request.',
    references:'Fixed before predictions. A later disputed reference stays distinct from a model error and cannot be silently relabeled; any adjudication is a separate derived version.',
    mechanical:'Reuse exact minimal-object validator; report response completeness, JSON validity and nonempty analysis independently. Invalid/unavailable results are not abstentions.',
    semantic:'Apply existing rubrics to prose, separately by center/language/behavior. Judge author B, targeted initiation, clarifying answer, explicit self-repair and own reconsideration. Do not substitute presence/absence of refusal justification or doubt for the Reflection criterion.',
    explanation:'Concrete correct in-language explanation for its own center; no old detail-field/mandatory-locator/character-cap obligations.',
    evidence:'Quote accuracy separate from semantic relevance and sufficiency. Count quote occurrences and distinct target+quote pairs; duplication adds no behavioral coverage.',
    contradiction:'Retain conflicting claims. Do not select only the favorable clause or force a contradictory claim into abstain; report it separately.',
    reporting:'All 24 planned requests and 48 judgments remain denominators. Report usable analyses, agreement, concrete explanations, evidence, contradictions, omissions, false attributions and technical failures by center and input language. Report the explicit constructed refusal challenge separately. Keep full raw text per target.',
    caution:'Only two support and one counter Reflection reference per input language, and translations are grouped; no reliable product-performance estimate. CRD-08 tests re-evaluation without communicative ambiguity; preserve any disagreement over this boundary explicitly.',
    causal:'This batch evaluates the clarified candidate on new development scenes. It is not a randomized prompt comparison; changes in scores versus the old six examples cannot establish an improvement caused by the notes.',
    execution:'Serial family order, RO then EN; one frozen dispatch per body. No retry/fallback/rewording or reference edits after results. Stop on transport/HTTP error, wrong model, incomplete/empty raw reply, integrity or usage/cost guard excess. Complete invalid JSON is retained and the next fixed request proceeds without repair.',
    next:'No automatic data expansion, prompt/model change, integration, deploy or product scores.'});
  const reserve=requests.reduce((s,r)=>s+r.reservationMicroUSD,0),priorReserved=attempt.capMicroUSD;
  const manifest={version:'cr-ro-en-minimal-analysis-development-1',state:'prepared-not-dispatched-owner-launch-only',
    model:base.manifest.model,endpoint:base.manifest.endpoint,method:'POST',qaOnly:true,developmentOnly:true,realConversations:false,deploy:false,productScoresEnabled:false,
    requestedCalls:24,paidCalls:0,retries:0,fallback:false,redirects:false,serial:true,
    scope:{targets:24,judgments:48,inputLanguages:['ro','en'],outputLanguage:'ro',independentScenarioFamilies:12,translatedAdaptations:12,centers:['repair','reflection'],partition:'development'},
    classInventory:inventoryClasses,requestOrder:requests.map(r=>r.target),requests,generation:base.manifest.generation,
    limitsMs:{perRequest:LIMITS,total:TOTAL_MS},responseBytesMaximum:base.manifest.responseBytesMaximum,schema:base.manifest.schema,
    addedInstructions:[CLARIFICATION_NOTE,REFLECTION_NOTE],changed:['Append exactly two rubric clarifications to system prompt','Use one new frozen bilingual development lot'],
    preserved:'Minimal analysis schema/validator, semantic task, output language, sampling and per-request operational limits; all historical configurations and scores.',
    sourceBaseline:{directory:MINIMAL,manifestSha256:BASELINE_SHA},artifacts:Object.entries(files).map(([path,bytes])=>info(path,bytes)),
    budgetMicroUSD:{priorReserved,currentCap:priorReserved,currentAvailable:0,requestedReservation:reserve,requestedCumulativeCap:priorReserved+reserve,
      newFundsReserved:0,retainAllPreviousReservations:true,basis:'Same pinned QA estimate: sum ceil(1.25*(inputGuard*0.10+outputMaximum*0.32)) microUSD; inputGuard=request bytes+4096. Not a live tariff or invoice confirmation.',
      interruption:'The batch attempt reserves the full manifest once, retained on interruption; per-request receipts do not reserve twice.'},
    launchGate:'Exact manifest SHA and cumulative cap required. One durable batch attempt; no automatic restart or next experiment.'};
  return{manifest,files,bodies,refs,corpus};
}

async function exclusive(path,data){const f=await open(path,'wx');try{await f.writeFile(data);await f.sync();}finally{await f.close();}}
const receipt=(name,value)=>exclusive(join(RUN,name),pretty(value));
export function verifyApproval(args,m,manifestSha){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+manifestSha,'--cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'exact-manifest-hash-and-cap-required');}
export async function verifyFrozen(heldLockToken=null){
  const c=await assemble(heldLockToken),bytes=await readFile(join(RUN,'manifest.json'));assert.deepEqual(bytes,pretty(c.manifest),'manifest-bytes-changed');
  assert.deepEqual((await readdir(RUN)).sort(),['manifest.json',...Object.keys(c.files)].sort(),'batch-already-attempted-or-directory-changed');
  for(const a of c.manifest.artifacts){const b=await readFile(join(RUN,a.path));assert.equal(sha(b),a.sha256,'artifact-sha256-mismatch');assert.deepEqual(b,c.files[a.path],'artifact-bytes-mismatch');}
  return{...c,manifestSha:sha(bytes)};
}

async function paid(args,key){
  assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-blocker-key-missing-or-invalid-in-this-process');
  const start=performance.now(),stop=start+TOTAL_MS,prep=start+LIMITS.prepare,token=randomUUID();
  const stopAt=(at,reason)=>setTimeout(()=>{console.error(reason);process.exit(1);},Math.max(0,Math.ceil(at-performance.now())));
  const watchdog=stopAt(stop,'batch-total-deadline-reservation-kept-no-retry');let phase=stopAt(prep,'preparation-deadline-no-dispatch'),owns=false;
  try{
    await exclusive(LOCK,JSON.stringify({token,pid:process.pid,run:RUN}));owns=true;
    const c=await verifyFrozen(token),m=c.manifest,b=m.budgetMicroUSD;verifyApproval(args,m,c.manifestSha);
    assert(performance.now()<prep,'preparation-deadline-no-dispatch');
    await receipt('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,callsMaximum:24,retries:0,fallback:false,
      priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,qaOnly:true});
    clearTimeout(phase);phase=null;const results=[];let stopped=null;
    for(const q of m.requests){
      assert(performance.now()<stop-LIMITS.total,'insufficient-time-for-next-request');
      const bytes=c.files[q.body.path];assert.equal(sha(bytes),q.body.sha256,'request-integrity-before-send');
      await receipt('attempt-'+q.id+'.json',{at:new Date().toISOString(),requestSha256:q.body.sha256,manifestSha256:c.manifestSha,target:q.target,
        family:q.family,inputLanguage:q.inputLanguage,reservationPartOfBatchMicroUSD:q.reservationMicroUSD,noRetry:true});
      console.log('Lot nou '+q.id+'/24, '+q.target+': cerere unică trimisă; nu relansa.');
      const until=Math.min(performance.now()+LIMITS.total,stop-LIMITS.save);
      const outcome=await receive(bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:m.responseBytesMaximum,networkUntil:until-LIMITS.save});
      phase=stopAt(Math.min(performance.now()+LIMITS.save,until),'receipt-deadline-reservation-kept-no-retry');
      const r=assessMinimal(outcome,q,m.model,key);
      await receipt('result-'+q.id+'.json',{...r,target:q.target,family:q.family,inputLanguage:q.inputLanguage,requestSha256:q.body.sha256,
        manifestSha256:c.manifestSha,meteringUnknown:r.conservativeCostMicroUSD===null,noRetry:true});
      if(r.reply!==null)await exclusive(join(RUN,'reply-'+q.id+'.txt'),r.reply);
      if(r.analysis!==null)await exclusive(join(RUN,'analysis-'+q.id+'.txt'),r.analysis);
      console.log('\n--- '+q.target+' ---\n'+(r.usableAnalysis?r.analysis:r.reply??'[fără răspuns]')+'\n--- sfârșit ---');
      clearTimeout(phase);phase=null;results.push(r);
      console.log(JSON.stringify({target:q.target,httpStatus:r.transport.httpStatus,JSONStatus:r.jsonValidation.status,usableAnalysis:r.usableAnalysis,costEstimateUSD:r.providerEstimatedCostUSD}));
      if(r.transport.error||!r.completeReply||r.outsideReservation===true){stopped=r.transport.error||(r.outsideReservation?'budget-or-usage-guard-exceeded':'incomplete-or-empty-raw-reply');break;}
    }
    phase=stopAt(Math.min(performance.now()+LIMITS.save,stop),'completion-deadline-reservation-kept-no-retry');
    const summary={at:new Date().toISOString(),elapsedMs:performance.now()-start,plannedRequests:24,attemptedRequests:results.length,
      completeReplies:results.filter(r=>r.completeReply).length,JSONConforming:results.filter(r=>r.jsonValidation.status==='valid').length,
      usableAnalyses:results.filter(r=>r.usableAnalysis).length,plannedBehaviorJudgments:48,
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
