import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT,LOCK,digest,pretty,missing} from '../../plan.mjs';
import {prepareDirect} from '../../../../../../../functions/postanalysis-direct/plan.mjs';
import {inspectSemanticRoom} from '../../../../../../../frontend/analysis/indicators/semantic-observations.mjs';
import {A0} from '../../../../../../../frontend/analysis/indicators/calculator.mjs';
import {semanticBatch} from '../../adapter.mjs';
import {MODELS,MEMORY,buildMemoryRequest} from '../memory.mjs';
import {compareTrial} from '../evaluate.mjs';
import {exclusive,verifyWindows} from '../trial.mjs';
import {NOVEL,WINDOWS,IMPORTANT,materializeHoldout} from './guided-novel-fixtures.mjs';
import {OUT as GUIDED,verifyGuided,beforeGuidedLedger,appendAttempt,budgetFor,pinFiles,oneSlot,LIMITS,ENDPOINT,reserve,
 writeJson,exact,loadManifest,print,runPaid} from './guided-batch.mjs';
import {loadRun,template,gradeGuided,unblindReviews,rollupRun} from './guided-review.mjs';
import {saveCandidate,loadCandidate,V2_SHA,LESSONS} from './guided-lessons.mjs';
import {assertLocalInventory} from '../../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';

const ID='analysis-v1-guided-novel-first-1';
export const PROTOCOL=join(ROOT,'output/private-evaluation/2026-11-21-'+ID+'-protocol');
const OUT=join(ROOT,'output/private-evaluation/2026-11-21-'+ID);
const qwen=MODELS.qwen;
const sourcePins=()=>pinFiles(['guided-novel.mjs','guided-novel-fixtures.mjs','guided-batch.mjs','guided-review.mjs','guided-lessons.mjs','guided-batch.test.mjs']);
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const examples=ls=>ls.flatMap(x=>[x.example.a,x.example.b,x.contrast.a,x.contrast.b]).map(normalize);
const criteria=[
 'Report verdict and full credit by center and language; include A0, incorrect holders, unsupported counter and technical coverage.',
 'High-level gains cannot override losses of previously supported counter or important cells on paired availability.',
 'Require fewer targeted mistakes, more fully correct cells, no worsening of meaningful omissions, and no center/language regression before considering a candidate.',
 'Freeze both libraries before dispatch. First response only; no feedback/correction, no reference in requests, no deployment or automatic promotion.',
];

export function buildNovel({candidate=null,developmentTexts=[]}={}){
 const parts=[],prepared=[],cells=[],rooms=[];
 const banned=new Set([...developmentTexts.map(normalize),...examples(MEMORY.lessons),...examples(LESSONS.map(x=>x.lesson)),
  ...(candidate?examples(candidate.lessons):[])]);
 for(const fixture of NOVEL){
  assert(fixture.rows.every(([s])=>!banned.has(normalize(s))),'novel-text-found-in-development-or-memory');
  const {source,reference}=materializeHoldout(fixture),plan=prepareDirect(source);
  rooms.push({id:source.id,language:source.language});
  cells.push(...reference.map(r=>({...r,roomId:source.id,language:source.language,disputed:r.verdict==='inconclusive'})));
  for(const o of source.participants){
   const ref=reference.filter(r=>r.owner===o);
   assert.deepEqual(inspectSemanticRoom({roomId:source.id,owner:o,participant:o,plan},semanticBatch(plan,o,ref),{confirmMeaning:()=>true}).issues,[]);
  }
  for(const target of plan.targets){
   const paired=[];
   for(const [arm,library] of [['control',MEMORY],['memory',candidate]]){
    if(!library)continue;
    const {body,selected}=buildMemoryRequest(plan,target,{model:'qwen',arm:'memory',library});
    assert.deepEqual(body.messages.map(m=>m.role),['system','user']);assert.equal(body.model,qwen);
    assert(!body.messages[0].content.includes('CM-NOVEL-'),'novel-prefix-or-reference-in-system');
    assert(reference.every(r=>r.justification.length<24||body.messages.every(m=>!m.content.includes(r.justification))),'novel-reference-in-wire');
    const p=oneSlot({key:arm+'-'+target.key.replace(':','-'),arm,plan,target,body});
    p.slot.libraryVersion=library.version;p.slot.selected=selected;
    parts.push(p);paired.push(body);
   }
   if(paired.length===2){
    const strip=({messages:[_system,user],...settings})=>({user,settings});
    assert.deepEqual(strip(paired[0]),strip(paired[1]),'first-response-diff-beyond-library');
   }
   prepared.push({plan,target});
  }
 }
 assert.equal(cells.length,96);assert.equal(prepared.length,16);
 assert.equal(parts.length,candidate?32:16);assert(IMPORTANT.every(id=>cells.some(r=>r.roomId+':'+r.contributionId+':'+r.center===id)));
 const evaluation={version:'guided-novel-first-v1',provenance:'Separate QA fictional fixtures and references prepared before any guided batch result.',
  rooms,cells,windows:WINDOWS,important:IMPORTANT};
 return {parts,prepared,evaluation};
}

async function oldTexts(){
 const g=await verifyGuided();
 return [...new Set(g.v.prepared.flatMap(x=>x.target.prefix.flatMap(m=>m.parts.map(p=>p.text))))];
}

// This manifest freezes the protocol and control bodies, not a not-yet-
// reviewed candidate. It has no paid entry point.
export async function prepareProtocol(){
 await missing(PROTOCOL);
 const p=buildNovel({developmentTexts:await oldTexts()}),controlReserved=p.parts.reduce((sum,x)=>sum+x.slot.reserveMicroUSD,0);
 const m={id:ID+'-protocol',state:'blocked-awaiting-guided-editorial-candidate',runnable:false,maxPlannedCalls:32,callsPerArm:16,
  model:qwen,endpoint:ENDPOINT,triesPerContributionPerArm:1,feedback:false,revisions:false,omega:false,referenceInPayload:false,
  keepV1Default:true,explicitSeedV2Sha256:V2_SHA,controlLibrarySha256:digest(pretty(MEMORY)),candidateLibrarySha256:null,
  evaluationSha256:digest(pretty(p.evaluation)),targets:p.parts.map(x=>x.slot.target),controlRequests:p.parts.map(x=>x.slot),
  limits:LIMITS,windows:await verifyWindows(p.evaluation),criteria,sourcePins:await sourcePins(),
  provisionalUpperReservationMicroUSD:controlReserved+16*reserve(LIMITS.inputGuardLimit,LIMITS.outputMaximum),
  exactCumulativeCapMicroUSD:null,notAnApprovalOrDispatchManifest:true};
 const sha=digest(pretty(m));await mkdir(PROTOCOL);
 for(const p0 of p.parts)await exclusive(join(PROTOCOL,p0.slot.file),p0.bytes);
 await writeJson(PROTOCOL,'fixed-evaluation.json',p.evaluation);
 await writeJson(PROTOCOL,'library-v1.json',MEMORY);
 await writeJson(PROTOCOL,'manifest.json',m);await exclusive(join(PROTOCOL,'manifest.sha256'),sha+'\n');
 return {sha,maxPlannedCalls:32,targets:p.prepared.length,reserveUpperMicroUSD:m.provisionalUpperReservationMicroUSD,runnable:false,providerCalls:0};
}

export async function verifyProtocol(){
 const {manifest:m,sha}=await loadManifest(PROTOCOL),p=buildNovel({developmentTexts:await oldTexts()});
 assert.equal(m.id,ID+'-protocol');assert.equal(m.runnable,false);assert.deepEqual(m.sourcePins,await sourcePins());
 assert.deepEqual(m.criteria,criteria);assert.deepEqual(m.controlRequests,p.parts.map(x=>x.slot));
 assert.deepEqual(m.windows,await verifyWindows(p.evaluation));assert.equal(m.candidateLibrarySha256,null);
 await exact(PROTOCOL,'library-v1.json',digest(pretty(MEMORY)));await exact(PROTOCOL,'fixed-evaluation.json',digest(pretty(p.evaluation)));
 for(const x of p.parts)await exact(PROTOCOL,x.slot.file,x.slot.sha256);
 return {manifest:m,sha,p};
}

async function guidedEditorial(){
 const p=await verifyGuided(),r=await loadRun(p),manual=await readFile(join(GUIDED,'editorial-review.json'));
 const report={...gradeGuided(p,r,JSON.parse(manual)),manualReviewSha256:digest(manual)};
 const saved=await readFile(join(GUIDED,'review-offline.json'),'utf8');
 assert.equal(saved,pretty(report),'guided-editorial-report-not-reproducible');
 return {p,run:r,report};
}

async function novelLedger(){
 const g=await guidedEditorial(),h=await beforeGuidedLedger();
 return appendAttempt(h,{dir:GUIDED,manifest:g.p.manifest,sha:g.p.sha});
}

async function fullInputs(sha){
 const base=await verifyProtocol(),g=await guidedEditorial(),candidate=await loadCandidate(GUIDED,sha,g.report);
 const p=buildNovel({candidate,developmentTexts:await oldTexts()});
 const v={prepared:p.prepared,evaluation:p.evaluation};
 assert.equal(digest(pretty(p.evaluation)),base.manifest.evaluationSha256);
 for(const prior of base.p.parts)assert.equal(p.parts.find(x=>x.slot.key===prior.slot.key)?.slot.sha256,prior.slot.sha256);
 return {...p,v,candidate,base};
}

async function freezePaidManifest(candidateSha){
 await missing(OUT);await missing(LOCK);
 const p=await fullInputs(candidateSha),h=await novelLedger();await assertLocalInventory(h.ledger);
 const m={id:ID,state:'prepared-not-approved',model:qwen,endpoint:ENDPOINT,maxCalls:32,concurrency:2,limits:LIMITS,
  feedback:false,retry:false,fallback:false,omega:false,referenceInPayload:false,protocolSha256:p.base.sha,candidateLibrarySha256:candidateSha,
  controlLibrarySha256:digest(pretty(MEMORY)),evaluationSha256:digest(pretty(p.evaluation)),requests:p.parts.map(x=>x.slot),
  sourcePins:await sourcePins(),budget:budgetFor(p.parts,h),lastCloudReceipt:h.cloud,frozenLedger:h.ledger};
 const sha=digest(pretty(m));await mkdir(OUT);
 for(const x of p.parts)await exclusive(join(OUT,x.slot.file),x.bytes);
 await writeJson(OUT,'library-v1.json',MEMORY);await writeJson(OUT,'library-candidate.json',p.candidate);
 await writeJson(OUT,'fixed-evaluation.json',p.evaluation);await writeJson(OUT,'manifest.json',m);
 await exclusive(join(OUT,'manifest.sha256'),sha+'\n');return print(m,sha);
}

async function verifyPaidManifest(expected){
 const {manifest:m,sha}=await loadManifest(OUT,expected),p=await fullInputs(m.candidateLibrarySha256);
 assert.equal(m.id,ID);assert.equal(m.endpoint,ENDPOINT);assert.equal(m.model,qwen);
 for(const k of ['feedback','retry','fallback','omega','referenceInPayload'])assert.equal(m[k],false);
 assert.equal(m.maxCalls,32);assert.equal(m.concurrency,2);
 assert.equal(m.protocolSha256,p.base.sha);assert.equal(m.evaluationSha256,digest(pretty(p.evaluation)));
 assert.deepEqual(m.limits,LIMITS);assert.deepEqual(m.sourcePins,await sourcePins());assert.deepEqual(m.requests,p.parts.map(x=>x.slot));
 await exact(OUT,'library-v1.json',m.controlLibrarySha256);await exact(OUT,'library-candidate.json',m.candidateLibrarySha256);
 await exact(OUT,'fixed-evaluation.json',m.evaluationSha256);
 for(const x of p.parts)await exact(OUT,x.slot.file,x.slot.sha256);
 return {...p,manifest:m,sha,dir:OUT};
}

function targeted(report){
 const tests={
  clarityMistakenForRupture:r=>r.center==='clarity'&&r.reference.verdict==='support'&&r.declared==='counter'&&r.status==='mechanically-valid',
  unsupportedCounter:r=>r.counterWithoutEvidence||r.counterOnReferenceAbsence,
  explicitRefusalMissed:r=>r.center==='repair'&&r.reference.verdict==='counter'&&r.behaviorOmitted,
  evaluableWithoutPositionMissed:r=>r.reference.abstainReason===A0&&r.status==='mechanically-valid'&&!r.declaredA0,
  attributionError:r=>r.wrongSourceOrPerson,
 };
 return Object.fromEntries(Object.entries(report.rows).map(([arm,rows])=>[arm,Object.fromEntries(['ro','en'].map(lang=>
  [lang,Object.fromEntries(Object.entries(tests).map(([k,f])=>[k,rows.filter(r=>!r.disputed&&r.language===lang&&f(r)).map(r=>r.id)]))]))]));
}

async function reviewNovel(command){
 const p=await verifyPaidManifest(),r=await loadRun(p);
 if(command==='--template'){await writeJson(OUT,'review-template.json',template(p,r));return {providerCalls:0};}
 const raw=await readFile(join(OUT,'editorial-review.json')),manual=JSON.parse(raw),x=unblindReviews(p,r,manual);
 const transport=rollupRun(p,r);
 const report=compareTrial(p.v,x.preds,x.judgments,{meters:transport.meters,seal:r.seal,elapsedMs:transport.wallMs});
 await writeJson(OUT,'report-offline.json',{...report,comparison:'default v1 vs staged candidate, first response only',
  targetedObservableErrors:targeted(report),note:'Clarity counter against intelligible reference is a proxy; review text to distinguish its cause.',
  manifestSha256:p.sha,sealSha256:r.sealSha,manualReviewSha256:digest(raw),omegaApplied:false,autoPromotion:false});
 return {providerCalls:0};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
  const [cmd,...a]=process.argv.slice(2);let r;
  if(cmd==='--prepare-protocol'&&!a.length)r=await prepareProtocol();
  else if(cmd==='--verify-protocol'&&!a.length){const v=await verifyProtocol();r={sha:v.sha,runnable:false,providerCalls:0};}
  else if(cmd==='--stage-candidate'&&a[0]==='STAGE_QA_ONLY'&&a.length>=3){
   const g=await guidedEditorial();r=await saveCandidate({dir:GUIDED,report:g.report,selected:a.slice(1),approval:a[0]});
  }else if(cmd==='--freeze-actual'&&a.length===1)r=await freezePaidManifest(a[0]);
  else if(cmd==='--verify'&&a.length<=1){const p=await verifyPaidManifest(a[0]);r=print(p.manifest,p.sha);}
  else if(['--template','--report'].includes(cmd)&&!a.length)r=await reviewNovel(cmd);
  else{
   assert(cmd==='--paid-qa'&&a.length===4&&a[0]==='--expected-manifest-sha256'&&a[2]==='--approved-cap-microusd',
    'explicit-owner-approval-and-final-manifest-required');
   r=await runPaid(await verifyPaidManifest(a[1]),a[1],a[3],novelLedger);
  }
  console.log(JSON.stringify(r));
 }catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'novel-stopped-no-credential-logged');process.exitCode=1;}
}
