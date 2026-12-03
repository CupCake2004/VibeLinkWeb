import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT,LOCK,digest,pretty,missing} from '../../plan.mjs';
import {MEMORY} from '../memory.mjs';
import {compareTrial} from '../evaluate.mjs';
import {exclusive} from '../trial.mjs';
import {verifyProtocol} from './guided-novel.mjs';
import {OUT as GUIDED,verifyGuided,beforeGuidedLedger,appendAttempt,budgetFor,pinFiles,oneSlot,LIMITS,ENDPOINT,qwen,
 writeJson,exact,loadManifest,print,runPaid} from './guided-batch.mjs';
import {loadCandidate} from './guided-lessons.mjs';
import {loadRun,template,unblindReviews,rollupRun} from './guided-review.mjs';
import {RETRIEVAL,inspectLexical,retrieve,requestWithRetrieval} from './situational-retrieval.mjs';
import {DEVELOPMENT,devPlan} from './retrieval-dev.mjs';
import {assertLocalInventory} from '../../../../v1-pilot/indicator-bridge-1/probe-1/plan.mjs';

const ID='analysis-v1-guided-novel-situational-1';
export const OUT=join(ROOT,'output/private-evaluation/2026-11-21-'+ID);
export const SUPERSEDED=join(ROOT,'output/private-evaluation/2026-11-21-analysis-v1-guided-novel-first-1');
const OLD_SHA='978871562f432091cf23bea83417d830b7bb00cab744508d39a856f2ec17cf72';
const CANDIDATE_SHA='49c6d6c2f2f9a00851921762b10237ec8d46a0b1b73c3496633a9cac5becb352';
const GUIDED_REPORT='9a97a8fe9fe5cf0fbdcae9c009867cf0b44c7feeb9098d3d42193e2bc5f1882c';
const focus=['cm2-ro-listening-context','cm3-en-sense-versus-rupture','cm3-en-specific-refusal'];
const files=['retrieval-experiment.mjs','situational-retrieval.mjs','retrieval-tokens.mjs','retrieval-dev.mjs',
 'retrieval-experiment.test.mjs','Start-RetrievalNovel.ps1','guided-batch.mjs','guided-novel.mjs','guided-review.mjs','guided-lessons.mjs'];

export async function retrieveInputs(){
 const old=await loadManifest(SUPERSEDED,OLD_SHA),protocol=await verifyProtocol();
 assert.equal(old.manifest.protocolSha256,protocol.sha);
 assert.equal(old.manifest.candidateLibrarySha256,CANDIDATE_SHA);
 const report=JSON.parse(await exact(GUIDED,'review-offline.json',GUIDED_REPORT));
 const guided=await verifyGuided(),run=await loadRun(guided);
 assert.equal(run.sealSha,report.sealSha256);assert.equal(run.seal.stop,null);
 return {old,protocol,guided,report,candidate:await loadCandidate(GUIDED,CANDIDATE_SHA,report)};
}

export function developmentAudit(candidate){
 const rows=[];
 for(const d of DEVELOPMENT){
  const {plan,target}=devPlan(d);
  for(const [arm,library] of [['v1',MEMORY],['candidate',candidate]]){
   const offered=new Set(library.lessons.map(l=>l.id)),opportunity=d.relevant.filter(s=>offered.has(s)).length>0;
   for(const method of ['lexical','situation']){
    const r=retrieve(plan,target,library,{method});
    const selected=r.packed.map(({lesson,marginalProxyTokens})=>({id:lesson.id,marginalProxyTokens,relevant:d.relevant.includes(lesson.id)}));
    rows.push({target:d.id,language:d.lang,arm,method,opportunity,emptyControl:!d.relevant.length,relevanceReason:d.reason,
     selected,extraProxyTokens:r.extraProxyTokens,clues:r.clues});
   }
  }
 }
 const summarize=rows=>{
  const opportunity=rows.filter(x=>x.opportunity),selected=rows.flatMap(x=>x.selected);
  const relevant=selected.filter(x=>x.relevant).length;
  return {targets:rows.length,opportunity:opportunity.length,covered:opportunity.filter(x=>x.selected.some(s=>s.relevant)).length,
   relevant,irrelevant:selected.length-relevant,precision:selected.length?relevant/selected.length:null,
   emptyControls:rows.filter(x=>x.emptyControl).length,emptyControlsThatRetrieved:rows.filter(r=>r.emptyControl&&r.selected.length>0).length,
   totalProxyTokens:rows.reduce((n,r)=>n+r.extraProxyTokens,0)};
 };
 const summary=Object.fromEntries(['v1','candidate'].map(arm=>[arm,Object.fromEntries(['lexical','situation'].map(method=>
  [method,summarize(rows.filter(x=>x.arm===arm&&x.method===method))]))]));
 for(const arm of Object.values(summary)){
  assert(arm.situation.covered>=arm.lexical.covered&&arm.situation.irrelevant<arm.lexical.irrelevant&&
   arm.situation.emptyControlsThatRetrieved===0,'situation-retrieval-did-not-meet-dev-gate');
 }
 return {provenance:'Separate fictional development cases; editorial lesson applicability (not model predictions, not independent accuracy).',
  developmentCases:DEVELOPMENT,selectionGate:'no loss of covered opportunities in either library; less noise; no lesson on negative controls',
  summary,rows,configuration:RETRIEVAL};
}

function noDevelopmentOverlap(prepared,candidate){
 const norm=s=>s.normalize('NFKC').trim().toLowerCase();
 const old=new Set([...DEVELOPMENT.flatMap(x=>[x.a,x.b]),...candidate.lessons.flatMap(x=>[x.example.a,x.example.b,x.contrast.a,x.contrast.b])]
  .filter(x=>x!==null).map(norm));
 for(const {target} of prepared)for(const m of target.prefix)for(const {text} of m.parts)
  assert(!old.has(norm(text)),'test-message-in-development-or-lesson');
}
export async function buildSituational(src){
 const {candidate,old,protocol}=src,v=protocol.p,prepared=v.prepared,parts=[],rows=[],legacy=[];
 noDevelopmentOverlap(prepared,candidate);
 for(const {plan,target} of prepared){
  const pair=[],priorPair=[];
  for(const [arm,library] of [['control',MEMORY],['memory',candidate]]){
   const r=requestWithRetrieval(plan,target,library),p=oneSlot({key:arm+'-'+target.key.replace(':','-'),arm,plan,target,body:r.body});
   const oldSlot=old.manifest.requests.find(s=>s.arm===arm&&s.target===target.key);assert(oldSlot);
   const original=inspectLexical(plan,target,library);
   assert.deepEqual(original.original,oldSlot.selected.map(x=>x.id),'old-lexical-audit-does-not-replay');
   const oldBody=JSON.parse(await exact(SUPERSEDED,oldSlot.file,oldSlot.sha256));
   const strip=({messages:[system,user],...options})=>({roles:[system.role,user.role],user,options});
   assert.deepEqual(strip(oldBody),strip(r.body),'new-change-outside-memory-content');
   assert.equal(r.sha256,p.slot.sha256);assert(r.extraProxyTokens<=RETRIEVAL.maxExtraProxyTokens);
   p.slot.libraryVersion=library.version;p.slot.selected=r.selected;p.slot.extraProxyTokens=r.extraProxyTokens;
   p.slot.situationClues=r.clues;p.slot.previousRequestSha256=oldSlot.sha256;
   const ref=v.evaluation.cells.filter(x=>x.roomId===plan.source.id&&x.contributionId===target.id);
   assert(ref.every(x=>x.justification.length<24||r.body.messages.every(y=>!y.content.includes(x.justification))),'frozen-reference-leak');
   assert.equal(r.body.messages.length,2);
   assert(!r.body.messages[0].content.includes('CM-NOVEL-'));
   parts.push(p);pair.push({arm,selected:r.selected,skipped:r.skipped,clues:r.clues,extraProxyTokens:r.extraProxyTokens,
    bodySha256:p.slot.sha256,requestBytes:p.slot.bodyBytes});
   priorPair.push({arm,selected:original.original,sha256:oldSlot.sha256,trace:original.trace});
  }
  const status=pair[0].bodySha256===pair[1].bodySha256?'identical':'different-lessons';
  rows.push({target:target.key,language:plan.source.language,group:status,arms:pair});
  legacy.push({target:target.key,language:plan.source.language,group:priorPair[0].sha256===priorPair[1].sha256?'identical':'different-lessons',arms:priorPair});
 }
 assert.equal(parts.length,32);assert.equal(rows.length,16);
 const exposed=rows.filter(x=>x.group==='different-lessons').map(x=>x.target),identical=rows.filter(x=>x.group==='identical').map(x=>x.target);
 const legacyExposed=legacy.filter(x=>x.group==='different-lessons').length;assert.equal(legacyExposed,5);
 const reasons=Object.fromEntries(focus.map(id=>{
  const ts=legacy.map(row=>row.arms[1].trace.find(x=>x.id===id)).filter(Boolean);
  return [id,Object.fromEntries([...new Set(ts.map(x=>x.reason))].map(r=>[r,ts.filter(x=>x.reason===r).length]))];
 }));
 return {parts,v,selection:{exposed,identical,rows,legacyExposed,legacy,reasons,providerCalls:0,
  note:'Routing traces were computed from eligible raw text, not frozen assessment or reference labels.'}};
}
async function priorLedger(){
 await missing(join(SUPERSEDED,'attempt.json'));
 const guided=await verifyGuided(),h=await beforeGuidedLedger();
 const run=await loadRun(guided);assert.equal(run.seal.stop,null);assert.equal(run.receipts.size,6);
 return appendAttempt(h,{dir:GUIDED,manifest:guided.manifest,sha:guided.sha});
}
const pins=()=>pinFiles(files);
const summary=(p,m,sha)=>({...print(m,sha),exposed:p.selection.exposed.length,identical:p.selection.identical.length});

export async function prepareRetrieval(){
 await missing(LOCK);await missing(OUT);await missing(join(SUPERSEDED,'attempt.json'));
 const src=await retrieveInputs(),dev=developmentAudit(src.candidate),p=await buildSituational(src),h=await priorLedger();
 await assertLocalInventory(h.ledger);
 const m={id:ID,state:'prepared-not-approved',model:qwen,endpoint:ENDPOINT,maxCalls:32,concurrency:2,
  retry:false,fallback:false,feedback:false,firstAnswerOnly:true,omega:false,limits:LIMITS,retrieval:RETRIEVAL,
  supersedesSha256:OLD_SHA,protocolSha256:src.protocol.sha,candidateLibrarySha256:CANDIDATE_SHA,controlLibrarySha256:digest(pretty(MEMORY)),
  sourcePins:await pins(),evaluationSha256:digest(pretty(p.v.evaluation)),devAuditSha256:digest(pretty(dev)),
  selectionSha256:digest(pretty(p.selection)),targetGroups:{exposed:p.selection.exposed,identical:p.selection.identical},requests:p.parts.map(x=>x.slot),
  frozenLedger:h.ledger,lastCloudReceipt:h.cloud,budget:budgetFor(p.parts,h)};
 const bytes=pretty(m),sha=digest(bytes);await mkdir(OUT);
 for(const x of p.parts)await exclusive(join(OUT,x.slot.file),x.bytes);
 for(const [f,v] of [['library-v1.json',MEMORY],['library-candidate.json',src.candidate],['fixed-evaluation.json',p.v.evaluation],
  ['dev-retrieval-audit.json',dev],['selection-audit.json',p.selection]])await writeJson(OUT,f,v);
 await exclusive(join(OUT,'manifest.json'),bytes);await exclusive(join(OUT,'manifest.sha256'),sha+'\n');
 return summary(p,m,sha);
}
export async function verifyRetrieval(expected){
 const {manifest:m,sha}=await loadManifest(OUT,expected),src=await retrieveInputs(),p=await buildSituational(src);
 assert.equal(m.id,ID);assert.equal(m.endpoint,ENDPOINT);assert.equal(m.model,qwen);
 for(const k of ['retry','fallback','feedback','omega'])assert.equal(m[k],false);
 assert.equal(m.firstAnswerOnly,true);assert.equal(m.maxCalls,32);assert.equal(m.concurrency,2);
 assert.deepEqual(m.retrieval,RETRIEVAL);assert.deepEqual(m.limits,LIMITS);
 assert.equal(m.supersedesSha256,OLD_SHA);assert.equal(m.protocolSha256,src.protocol.sha);assert.equal(m.candidateLibrarySha256,CANDIDATE_SHA);
 assert.deepEqual(m.sourcePins,await pins());assert.deepEqual(m.requests,p.parts.map(x=>x.slot));
 assert.deepEqual(m.targetGroups,{exposed:p.selection.exposed,identical:p.selection.identical});
 const dev=developmentAudit(src.candidate);
 for(const [f,v,h] of [['library-v1.json',MEMORY,m.controlLibrarySha256],['library-candidate.json',src.candidate,m.candidateLibrarySha256],
  ['fixed-evaluation.json',p.v.evaluation,m.evaluationSha256],['dev-retrieval-audit.json',dev,m.devAuditSha256],
  ['selection-audit.json',p.selection,m.selectionSha256]]){
  assert.equal(h,digest(pretty(v)));
  await exact(OUT,f,h);
 }
 for(const x of p.parts)await exact(OUT,x.slot.file,x.slot.sha256);
 return {...p,dir:OUT,manifest:m,sha};
}

export function groupComparisons(report,{exposed,identical}){
 return Object.fromEntries([['different-lessons',exposed],['identical',identical]].map(([name,targets])=>{
  const included=new Set(targets),rows=r=>r.filter(x=>included.has(x.roomId+':'+x.contributionId)&&!x.disputed);
  return [name,{targets,byArm:Object.fromEntries(Object.entries(report.rows).map(([arm,r])=>{
   const s=rows(r),metric=c=>({planned:c.length,technical:c.filter(x=>x.status!=='mechanically-valid').length,full:c.filter(x=>x.fullCorrect).length,
    verdict:c.filter(x=>x.verdictCorrect).length,omissions:c.filter(x=>x.behaviorOmitted).length,
    unsupportedCounter:c.filter(x=>x.counterWithoutEvidence||x.counterOnReferenceAbsence).length});
   return [arm,{total:metric(s),byCenterLanguage:Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(
    ['clarity','continuity','listening','expression','repair','reflection'].map(c=>[c,metric(s.filter(x=>x.language===l&&x.center===c))]))]))}];
  }))}];
 }));
}
async function editorial(cmd){
 const p=await verifyRetrieval(),r=await loadRun(p);
 if(cmd==='--template')await writeJson(OUT,'review-template.json',template(p,r));
 else{
  const manual=await readFile(join(OUT,'editorial-review.json')),pair=unblindReviews(p,r,JSON.parse(manual)),transport=rollupRun(p,r);
  const report=compareTrial(p.v,pair.preds,pair.judgments,{meters:transport.meters,seal:r.seal,elapsedMs:transport.wallMs});
  const groups=groupComparisons(report,p.manifest.targetGroups);
  await writeJson(OUT,'report-offline.json',{...report,groups,scope:'Same retriever and context limit; includes identical prompts, not an isolated test of every lesson.',
   manualReviewSha256:digest(manual),sealSha256:r.sealSha,manifestSha256:p.sha,omega:false,autoPromotion:false});
 }
 return {providerCalls:0};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert.equal(resolve('.'),resolve(ROOT),'run-from-project-root');
  const [cmd,...a]=process.argv.slice(2);let r;
  if(cmd==='--prepare-offline'&&!a.length)r=await prepareRetrieval();
  else if(cmd==='--verify'&&a.length<=1){const p=await verifyRetrieval(a[0]);r=summary(p,p.manifest,p.sha);}
  else if(['--template','--report'].includes(cmd)&&!a.length)r=await editorial(cmd);
  else{
   assert(cmd==='--paid-qa'&&a.length===4&&a[0]==='--expected-manifest-sha256'&&a[2]==='--approved-cap-microusd',
    'explicit-owner-approval-and-final-manifest-required');
   r=await runPaid(await verifyRetrieval(a[1]),a[1],a[3],priorLedger);
  }
  console.log(JSON.stringify(r));
 }catch(e){console.error(/^[a-z0-9:-]+$/i.test(e.message)?e.message:'retrieval-stopped-no-credential-logged');process.exitCode=1;}
}
