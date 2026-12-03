import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT,LOCK,digest,pretty,missing} from '../../plan.mjs';
import {prepareDirect} from '../../../../../../../functions/postanalysis-direct/plan.mjs';
import {inspectSemanticRoom} from '../../../../../../../frontend/analysis/indicators/semantic-observations.mjs';
import {semanticBatch} from '../../adapter.mjs';
import {compareTrial} from '../evaluate.mjs';
import {exclusive,verifyWindows} from '../trial.mjs';
import {DEVELOPMENT} from './retrieval-dev.mjs';
import {retrieveInputs,groupComparisons,verifyRetrieval} from './retrieval-experiment.mjs';
import {ledgerBeforeRevision,reviewedRevision,verify as verifyRevision,PRIOR_SHA} from './situational-revision.mjs';
import {LIMITS,ENDPOINT,oneSlot,budgetFor,reserve,qwen,writeJson,pinFiles,loadManifest,exact,appendAttempt,print,runPaid} from './guided-batch.mjs';
import {loadRun,template,unblindReviews,rollupRun} from './guided-review.mjs';
import {FIXTURES,WINDOWS,IMPORTANT,materializeHoldout} from './situational-transfer-fixtures.mjs';
import {DRAFTS,buildVerifiedV4,packTransfer,TRANSFER_RETRIEVAL} from './situational-transfer-lessons.mjs';
import {assertLocalInventory} from '../../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';

const ID='analysis-v1-memory-transfer-new-1';
export const PROTOCOL=join(ROOT,'output/private-evaluation/2026-11-21-'+ID+'-protocol');
export const OUT=join(ROOT,'output/private-evaluation/2026-11-21-'+ID);
const pins=()=>pinFiles(['situational-transfer.mjs','situational-transfer-fixtures.mjs','situational-transfer-lessons.mjs',
 'situational-transfer.test.mjs','Start-SituationalTransfer.ps1','situational-retrieval.mjs','retrieval-tokens.mjs','../evaluate.mjs']);
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const texts=xs=>xs.flatMap(l=>[l.example.a,l.example.b,l.contrast.a,l.contrast.b]);
const criteria={minFullyCorrect:81,strictlyMoreThanV3:true,fullyMechanicalBoth:true,noSupportedCounterLost:true,
 noMoreFalseCounters:true,noMoreOmissions:true,noMoreMissedA0:true,noCenterLanguageRegression:true,noImportantLoss:true,
 minDifferentTargetsPerLanguage:1,eachAdmittedLessonMustReachAPredeclaredRelevantTarget:true,review:'AI editorial, scored against frozen references after raw seal'};

export async function protocolInputs(){
 const inputs=await retrieveInputs(),previous=await verifyRetrieval(PRIOR_SHA),base=inputs.candidate;
 const blockedTexts=new Set([...DEVELOPMENT.flatMap(x=>[x.a,x.b]),...texts(base.lessons),...texts(DRAFTS),
  ...[...previous.parts,...inputs.guided.v.prepared].flatMap(p=>p.target.prefix.flatMap(m=>m.parts.map(part=>part.text)))].filter(Boolean).map(normalize));
 const prepared=[],cells=[],rooms=[];
 for(const fixture of FIXTURES){
  assert(fixture.rows.every(([s])=>!blockedTexts.has(normalize(s))),'transfer-text-already-used-in-memory-or-development');
  const {source,reference}=materializeHoldout(fixture),plan=prepareDirect(source);
  rooms.push({id:source.id,language:source.language});
  for(const owner of source.participants)assert.deepEqual(inspectSemanticRoom({roomId:source.id,owner,participant:owner,plan},
   semanticBatch(plan,owner,reference.filter(r=>r.owner===owner)),{confirmMeaning:()=>true}).issues,[]);
  prepared.push(...plan.targets.map(target=>({plan,target})));
  cells.push(...reference.map(r=>({...r,roomId:source.id,language:source.language,disputed:false})));
 }
 assert.equal(prepared.length,16);assert.equal(cells.length,96);assert.equal(new Set(cells.map(r=>r.center)).size,6);
 assert(IMPORTANT.every(id=>cells.some(r=>r.roomId+':'+r.contributionId+':'+r.center===id)));
 return {prepared,evaluation:{version:'situational-transfer-1',provenance:'Four new fictitious RO/EN rooms, AI-authored references frozen before revisions and before any holdout prediction.',
  rooms,cells,windows:WINDOWS,important:IMPORTANT},base};
}

export function transferBodies(v,lib,{requireExposure=true}={}){
 const parts=[],audit=[];
 for(const {plan,target} of v.prepared){
  const arms=[];
  for(const [arm,library] of [['control',v.base],...(lib?[['memory',lib]]:[])]){
   const r=packTransfer(plan,target,library);
   const p=oneSlot({key:arm+'-'+target.key.replace(':','-'),arm,plan,target,body:r.body});
   const refs=v.evaluation.cells.filter(x=>x.roomId===plan.source.id&&x.contributionId===target.id);
   assert(refs.every(x=>x.justification.length<24||r.body.messages.every(y=>!y.content.includes(x.justification))),'no-evaluation-in-payload');
   assert.deepEqual(r.body.messages.map(x=>x.role),['system','user']);
   assert(!r.body.messages[0].content.includes('CM-TRANSFER-'));
   assert(r.extraProxyTokens<=TRANSFER_RETRIEVAL.maxExtraProxyTokens);
   p.slot.selected=r.selected;p.slot.extraProxyTokens=r.extraProxyTokens;p.slot.libraryVersion=library.version;
   parts.push(p);arms.push({arm,selected:r.selected,extraProxyTokens:r.extraProxyTokens,requestSha256:p.slot.sha256,body:r.body});
  }
  if(lib){
   const [a,b]=arms;
   const strip=({messages:[_s,user],...config})=>({user,config});assert.deepEqual(strip(a.body),strip(b.body));
  }
  audit.push({target:target.key,language:plan.source.language,different:lib?aDifferent(arms):null,arms:arms.map(({body:_body,...x})=>x)});
 }
 const exposed=audit.filter(x=>x.different).map(x=>x.target),identical=audit.filter(x=>x.different===false).map(x=>x.target);
 const additions=lib?.lessons.filter(l=>l.id.startsWith('cm4-'))??[];
 const exposure=additions.map(l=>{
  const draft=DRAFTS.find(x=>x.id===l.id);assert(draft);
  const found=audit.filter(r=>r.arms[1]?.selected.some(s=>s.id===l.id)).map(x=>x.target);
  const predeclaredRelevant=draft.desired.map(x=>'CM-TRANSFER-'+x);
  return {lessonId:l.id,language:l.language,actualTargets:found,predeclaredRelevant,demonstrated:found.some(k=>predeclaredRelevant.includes(k))};
 });
 const bothLanguages=['ro','en'].every(l=>exposure.some(x=>x.language===l&&x.demonstrated));
 if(lib&&requireExposure){assert(exposure.length&&exposure.every(x=>x.demonstrated),'new-lesson-not-recovered-on-relevant-case');
  assert(bothLanguages,'no-demonstrated-memory-contrast-in-both-languages');}
 return {parts,audit:{rows:audit,exposed,identical,exposure,bothLanguages,providerCalls:0}};
}
function aDifferent([a,b]){return a.requestSha256!==b.requestSha256;}

async function protocolState(){
 const v=await protocolInputs(),b=transferBodies(v,null),m={id:ID+'-protocol',state:'awaiting-sealed-reviewed-revision',runnable:false,
  model:qwen,endpoint:ENDPOINT,maxPlannedCalls:32,callsPerArm:16,firstAnswerOnly:true,feedback:false,referenceInPayload:false,
  omega:false,limits:LIMITS,retrieval:TRANSFER_RETRIEVAL,criteria,windows:await verifyWindows(v.evaluation),
  evaluationSha256:digest(pretty(v.evaluation)),baseLibrarySha256:digest(pretty(v.base)),draftsSha256:digest(pretty(DRAFTS)),
  controlRequests:b.parts.map(x=>x.slot),sourcePins:await pins(),
  provisionalReserveUpperMicroUSD:b.parts.reduce((s,p)=>s+p.slot.reserveMicroUSD,0)+16*reserve(LIMITS.inputGuardLimit,LIMITS.outputMaximum),
  finalManifestSha256:null,exactCumulativeCapMicroUSD:null};
 return {v,b,m};
}
export async function prepareProtocol(){
 await missing(PROTOCOL);const p=await protocolState(),bytes=pretty(p.m),sha=digest(bytes);
 await mkdir(PROTOCOL);await writeJson(PROTOCOL,'fixed-evaluation.json',p.v.evaluation);await writeJson(PROTOCOL,'proposed-lessons-not-for-inference.json',DRAFTS);
 await writeJson(PROTOCOL,'library-v3.json',p.v.base);
 for(const x of p.b.parts)await exclusive(join(PROTOCOL,x.slot.file),x.bytes);
 await exclusive(join(PROTOCOL,'manifest.json'),bytes);await exclusive(join(PROTOCOL,'manifest.sha256'),sha+'\n');
 return {sha,runnable:false,maxPlannedCalls:32,reserveUpperMicroUSD:p.m.provisionalReserveUpperMicroUSD,providerCalls:0};
}
async function verifyProtocol(){
 const {manifest,sha}=await loadManifest(PROTOCOL),p=await protocolState();assert.deepEqual(manifest,p.m);
 for(const [f,h] of [['fixed-evaluation.json',manifest.evaluationSha256],['library-v3.json',manifest.baseLibrarySha256],
  ['proposed-lessons-not-for-inference.json',manifest.draftsSha256]])await exact(PROTOCOL,f,h);
 for(const x of p.b.parts)await exact(PROTOCOL,x.slot.file,x.slot.sha256);
 return {...p,sha};
}
async function ledgerBeforeTransfer(){
 const previous=await verifyRevision(),h=await ledgerBeforeRevision();
 return appendAttempt(h,{dir:previous.dir,manifest:previous.manifest,sha:previous.sha});
}
async function transferState(){
 const protocol=await verifyProtocol(),{p,r,report}=await reviewedRevision();
 assert.equal(r.seal.attempted.length,6);assert.equal(r.receipts.size,6);assert.equal(r.seal.stop,null);
 await exact(p.dir,'report-offline.json',digest(pretty(report)));
 const v=protocol.v,saved=buildVerifiedV4(v.base,report),lib=saved.library;
 assert(lib,'no-new-lessons-verified');const b=transferBodies(v,lib);
 return {v,lib,...b,receipt:{baseLibrarySha256:protocol.m.baseLibrarySha256,protocolSha256:protocol.sha,revisionSealSha256:r.sealSha,
  revisionReviewSha256:digest(pretty(report)),librarySha256:digest(pretty(lib)),sources:saved.sources,rejected:saved.rejected,
  promoted:false,defaultUnchanged:true}};
}
export async function prepareTransfer(){
 await missing(OUT);await missing(LOCK);const p=await transferState(),h=await ledgerBeforeTransfer();await assertLocalInventory(h.ledger);
 const m={id:ID,state:'prepared-not-approved',model:qwen,endpoint:ENDPOINT,firstAnswerOnly:true,maxCalls:32,concurrency:2,
  retry:false,fallback:false,feedback:false,omega:false,criteria,retrieval:TRANSFER_RETRIEVAL,limits:LIMITS,
  sourcePins:await pins(),protocolSha256:p.receipt.protocolSha256,libraryV4Sha256:p.receipt.librarySha256,
  libraryReceiptSha256:digest(pretty(p.receipt)),selectionSha256:digest(pretty(p.audit)),requests:p.parts.map(x=>x.slot),
  frozenLedger:h.ledger,lastCloudReceipt:h.cloud,budget:budgetFor(p.parts,h)};
 const bytes=pretty(m),sha=digest(bytes);await mkdir(OUT);
 for(const x of p.parts)await exclusive(join(OUT,x.slot.file),x.bytes);
 for(const [f,value] of [['library-v4-qa-candidate.json',p.lib],['library-v4.receipt.json',p.receipt],['selection-audit.json',p.audit]])await writeJson(OUT,f,value);
 await exclusive(join(OUT,'manifest.json'),bytes);await exclusive(join(OUT,'manifest.sha256'),sha+'\n');
 return {...print(m,sha),exposed:p.audit.exposed.length,identical:p.audit.identical.length};
}
async function verifyTransfer(sha){
 const {manifest:m,sha:h}=await loadManifest(OUT,sha),p=await transferState();
 assert.equal(m.id,ID);assert.equal(m.endpoint,ENDPOINT);assert.equal(m.model,qwen);assert.equal(m.firstAnswerOnly,true);
 assert.equal(m.maxCalls,32);assert.equal(m.concurrency,2);for(const x of ['retry','fallback','feedback','omega'])assert.equal(m[x],false);
 assert.deepEqual(m.limits,LIMITS);assert.deepEqual(m.criteria,criteria);assert.deepEqual(m.retrieval,TRANSFER_RETRIEVAL);
 assert.deepEqual(m.sourcePins,await pins());assert.deepEqual(m.requests,p.parts.map(x=>x.slot));assert.equal(m.protocolSha256,p.receipt.protocolSha256);
 assert.equal(m.libraryV4Sha256,p.receipt.librarySha256);assert.equal(m.libraryReceiptSha256,digest(pretty(p.receipt)));
 assert.equal(m.selectionSha256,digest(pretty(p.audit)));
 for(const [f,h] of [['library-v4-qa-candidate.json',m.libraryV4Sha256],['library-v4.receipt.json',m.libraryReceiptSha256],['selection-audit.json',m.selectionSha256]])await exact(OUT,f,h);
 for(const x of p.parts)await exact(OUT,x.slot.file,x.slot.sha256);
 return {...p,manifest:m,sha:h,dir:OUT};
}
export function transferDecision(r){
 const [a,b]=['control','memory'].map(k=>r.stats[k]);
 const failed=[
  ...(b.fullCorrect>=criteria.minFullyCorrect?[]:['less-than-81-integrally-correct']),
  ...(b.fullCorrect>a.fullCorrect?[]:['not-better-than-v3']),
  ...(a.measured===96&&b.measured===96?[]:['mechanical-coverage-incomplete']),
  ...(r.memoryDecision.lostCounters.length?['supported-counter-lost']:[]),
  ...(b.falseCounters>a.falseCounters?['more-false-counters']:[]),
  ...(b.omissions>a.omissions?['more-omissions']:[]),
  ...(b.missedA0>a.missedA0?['more-missed-explicit-a0']:[]),
  ...(r.memoryDecision.bucketRegression.length?['center-language-regression']:[]),
  ...(r.memoryDecision.lostImportant.length?['important-decision-lost']:[]),
 ];
 return {criteria,failed,passesThisQAOnly:failed.length===0,doesNotApproveProduct:true,autoPromote:false};
}
async function editorial(cmd){
 const p=await verifyTransfer(),r=await loadRun(p);
 if(cmd==='--template')await writeJson(OUT,'review-template.json',template(p,r));
 else{
  const manual=await readFile(join(OUT,'editorial-review.json')),m=unblindReviews(p,r,JSON.parse(manual)),t=rollupRun(p,r);
  const raw=compareTrial(p.v,m.preds,m.judgments,{meters:t.meters,seal:r.seal,elapsedMs:t.wallMs});
  // Use the canonical manifest slot key; historical compareTrial uses a different delimiter.
  for(const stats of [...Object.values(raw.transport.byArm),...Object.values(raw.transport.byRoom).flatMap(x=>Object.values(x))])
   stats.missingReceiptUnknownCost=stats.missingReceiptUnknownCost.filter(x=>!r.receipts.has(x));
  await writeJson(OUT,'report-offline.json',{...raw,groups:groupComparisons(raw,p.audit),transferDecision:transferDecision(raw),
   manualReviewSha256:digest(manual),sealSha256:r.sealSha,manifestSha256:p.sha,omega:false,autoPromotion:false});
 }
 return {providerCalls:0};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT));const [cmd,...a]=process.argv.slice(2);let r;
  if(cmd==='--freeze-protocol-offline'&&!a.length)r=await prepareProtocol();
  else if(cmd==='--verify-protocol'&&!a.length){const p=await verifyProtocol();r={sha:p.sha,runnable:false,targets:p.v.prepared.length,providerCalls:0};}
  else if(cmd==='--prepare-after-review'&&!a.length)r=await prepareTransfer();
  else if(cmd==='--verify'&&a.length<=1){const p=await verifyTransfer(a[0]);r=print(p.manifest,p.sha);}
  else if(['--template','--report'].includes(cmd)&&!a.length)r=await editorial(cmd);
  else{
   assert(cmd==='--paid-qa'&&a.length===4&&a[0]==='--expected-manifest-sha256'&&a[2]==='--approved-cap-microusd','explicit-owner-approval-required');
   r=await runPaid(await verifyTransfer(a[1]),a[1],a[3],ledgerBeforeTransfer);
  }
  console.log(JSON.stringify(r));
 }catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'situational-transfer-stopped-no-credential-logged');process.exitCode=1;}
}
