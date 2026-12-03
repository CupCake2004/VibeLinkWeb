// Preparation only. There is deliberately no dispatch, credential access or paid mode.
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {VERSION,MODEL,CENTERS,PROMPT,buildConversation,schema} from './extractor.mjs';
import {digest} from './contract-v3.mjs';
import {RUN as SOURCE,verify as verifySource,budget} from './compare-fewshot.mjs';
import {reserveUSD} from './batch-v3.mjs';
export const RUN=resolve('output/private-evaluation/2026-11-01-observation-extractor-2');
const ROOT='tools/qa/deepinfra-postanalysis/';
const CODE=['extractor.mjs','prepare-extractor.mjs','test-extractor.mjs'].map(n=>ROOT+n);
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const serial=x=>JSON.stringify(x,null,2)+'\n';
const bytes=x=>Buffer.byteLength(typeof x==='string'?x:JSON.stringify(x),'utf8');
export function body(job){return{model:MODEL,messages:[{role:'system',content:PROMPT},{role:'user',content:JSON.stringify(job.payload)}],temperature:0,top_p:1,n:1,stream:false,max_tokens:32768,
 response_format:{type:'json_schema',json_schema:{name:'vibelink_observations_1',strict:true,schema:job.schema}}};}
export function eventInventory(references,nominations){
 const disputed=new Set(nominations.map(n=>n.key));
 return references.filter(r=>r.label!=='abstain').map(r=>({id:r.id,conversationId:r.conversationId,participant:r.author,target:r.targetId,center:r.dimension,label:r.label,
  meaning:r.rationale,evidence:r.evidence,eligibleIds:r.eligibleIds,language:r.language,cohort:r.cohort,family:r.family,
  referenceStatus:disputed.has(r.id)?'fixed-development-contested':'fixed-development',provenance:r.provenance}));
}
export async function prepare(){
 const source=await verifySource();assert.equal((await readdir(RUN).catch(e=>{if(e.code==='ENOENT')return[];throw e;})).length,0,'no-overwrite');
 assert.equal((await json(join(SOURCE,'final-closing-receipt.json'))).comparisonClosed,true,'source-comparison-not-closed');
 const nominations=await json(join(SOURCE,'final-reference-review-nominations.json')),events=eventInventory(source.references,nominations);
 assert.equal(events.length,501);const uncertaintyReferences=source.references.filter(r=>r.label==='abstain'&&r.reason==='unresolved_reference');assert.equal(uncertaintyReferences.length,4);
 const jobs=[];
 for(const c of source.conversations){const built=buildConversation(c.source),payload={version:VERSION,conversation_id:c.id,language:c.language,snapshot:built.snapshot,targets:built.targets,messages:built.messages,history_omitted:[]};
  const job={id:c.id+'-extract',conversationId:c.id,language:c.language,cohort:c.cohort,payload,schema:schema(built),outputMaximum:32768,timeoutMs:300000,responseBytesMaximum:2097152};
  job.inputUpper=bytes({messages:body(job).messages,schema:job.schema})+4096;assert(job.inputUpper<=32768,'input-envelope');
  // Size-only neutral prototype: all possible center/turn observations plus one uncertainty per turn. Never supplied to model.
  const prototype={observations:built.targets.flatMap(t=>CENTERS.map(center=>({id:t.id+'-'+center,participant:t.author,target:t.id,center,label:'support',claim:'A specific observable contribution in its context.',
   evidence:built.segments.filter(s=>[...t.A,...t.B].includes(s.messageId)).map(s=>s.id).slice(0,6),explanation:'The selected original contribution and its relevant context establish this particular observation.'}))),
   uncertainties:built.targets.map(t=>({id:t.id+'-u',participant:t.author,target:t.id,center:'listening',label:'abstain',hypothesis:'A specific potentially relevant information uptake.',reason:'insufficient_evidence',missing:'The available contribution does not establish this specific candidate observation.'}))};
  job.outputPrototypeBytes=bytes(prototype);job.outputEstimate=Math.ceil(job.outputPrototypeBytes/2*1.5+256);assert(job.outputEstimate<=32768,'output-prototype-over-envelope');
  assert(job.inputUpper+job.outputMaximum<=131072,'context-envelope');job.reservedUSD=reserveUSD(job.inputUpper,job.outputMaximum);job.requestDigest=digest(JSON.stringify(body(job)));jobs.push(job);
 }
 assert.equal(jobs.length,12);const prior=await budget(),additional=jobs.reduce((n,j)=>n+Math.round(j.reservedUSD*1e6),0)/1e6;assert(prior.reservedUSD+additional<=1,'whole-manifest-budget');
 const census=Object.fromEntries(CENTERS.flatMap(center=>['ro','en'].map(language=>[center+':'+language,{support:events.filter(e=>e.center===center&&e.language===language&&e.label==='support').length,counter:events.filter(e=>e.center===center&&e.language===language&&e.label==='counter').length,
  contested:events.filter(e=>e.center===center&&e.language===language&&e.referenceStatus.endsWith('contested')).length}])));
 const protocol={version:VERSION,status:'prepared-awaiting-manifest-and-budget-approval',paidCalls:0,model:MODEL,source:SOURCE,
  scope:{conversations:12,families:12,ro:6,en:6,main:8,challenge:4,turns:144,referenceEvents:501,concreteUncertaintyReferences:4,census,developmentOnly:true,newGeneralizationTest:false},
  referencePolicy:'Original labels unchanged. Primary full fixed inventory; secondary preflagged uncontested inventory, never used to hide primary failures. Existing disputes remain unadjudicated.',
  matching:'A reviewer must explicitly confirm participant, center, contribution and meaning. candidatePairs is anchor filtering only, never semantic matching. Alternate sufficient quotes are valid; quote identity with reference is not required. One observation can match at most one event.',
  duplicates:'Semantic claim keys and matched event IDs form groups. First record is canonical, not the best after scoring. Repeats remain in denominators, never add recovery. Conflicting judgments on the same claim/event, including support plus abstain, recover nothing; distinct meanings need distinct reviewed claim keys/events. Raw potential conflicts stay visible.',
  uncertainty:'Only concrete target-specific cases. No obligatory absence rows. Explicit uncertainty, not_reported and technical unavailable are distinct. Empty complete output has undefined precision and zero recovery if reference events exist.',
  review:'Every emitted record needs review: first blind correctness/evidence/explanation review without fixed labels, then explicit anchor-and-meaning matching to the locked inventory. No extra paid model judge. Disclose AI/human provenance. Unexpected justified observations are possible reference gaps, not automatic gold changes.',
  metrics:'Per center, RO/EN, participant and main/challenge: unique justified observations/all emitted; strict recovered reference events/all reference events separately support/counter; wrong verdict/evidence/explanation/missing claims; duplicate/conflict/invalid counts. Invalid and unavailable outcomes are not dropped.',
  diagnosticTargets:{justificationPrecisionMinimum:.90,strictRecallMinimumPerRepresentedClass:.80,concreteUncertaintyCorrectnessMinimum:.90,allCriteriaRequiredPerCenterLanguage:true,technicalFailuresMaximum:0,missingClass:'not-covered; not a passed capability',smallSamples:'Exact counts only; no product validation claim',scope:'Predeclared development continuation targets for represented classes, not changes to existing product acceptance criteria'},
  clarity:'All reference support/counter contributions remain opportunities; presentation grouping must retain individual targets and evidence. No exceptional-only clarity subset.',
  execution:{requests:12,order:jobs.map(j=>j.id),serial:true,retries:0,paidRepair:false,extraSummaryCalls:0,split:false,truncation:false,incomplete:'Preserve raw; mark partial/unavailable, never absence; no continuation/retry. Continue planned requests unless stop policy applies.',stop:'Auth/billing/schema incompatibility/rate-limit/integrity/usage/budget or two consecutive transient failures. No automatic new model, reduced lot or changed criteria.'},
  limits:{inputGuardMaximum:32768,outputMaximum:32768,contextEnvelope:131072,timeoutMs:300000,responseBytesMaximum:2097152,endpointOutputCapAcceptance:'Not verified by offline checks; first incompatibility must stop the later approved probe.'},
  estimates:'Input UTF8 serialization plus 4096 guard and neutral output UTF8/2*1.5+256 are conservative size heuristics, not tokenizer measurements or completion guarantees.',
  pricing:{inputPerMillionUSD:.10,outputPerMillionUSD:.32,reserveMargin:1.25,checked:'2026-11-01',source:'https://deepinfra.com/meta-llama/Llama-3.3-70B-Instruct-Turbo/api'},
  budget:{capUSD:1,prior,wholeManifestReservationUSD:additional,maximumCombinedUSD:prior.reservedUSD+additional,remainingUSD:1-prior.reservedUSD-additional,reservedOrSpentByPreparation:false},
  comparability:'Old matrix percentages have different output denominators; do not call their difference an extraction improvement without an equivalently reviewed event mapping. No per-center retrospective arm selection.',
  causalLimit:'Eligible-locator validation cannot prove that a model seeing the whole conversation did not mentally use later text.',
  structural:'Existing factual calculators unchanged; fixture timestamps synthetic, not reading/availability evidence.',realConversations:false,productAcceptance:false,productScoresEnabled:false,integration:false,deploy:false,training:false};
 await mkdir(RUN,{recursive:true});const artifacts=[];
 for(const [path,v]of Object.entries({'conversations.json':source.conversations.map(c=>({id:c.id,language:c.language,cohort:c.cohort,source:c.source})),'reference-events.json':events,'uncertainty-references.json':uncertaintyReferences,'jobs.json':jobs,'protocol.json':protocol,'prompt.txt':PROMPT})){
  const s=typeof v==='string'?v:serial(v);await writeFile(join(RUN,path),s,{flag:'wx'});artifacts.push({path,sha256:digest(s)});
 }
 const sources=[];for(const path of [...CODE,join(SOURCE,'references.json'),join(SOURCE,'final-reference-review-nominations.json'),join(SOURCE,'completion.json')])sources.push({path,sha256:digest(await readFile(path))});
 await writeFile(join(RUN,'lock.json'),serial({version:VERSION,artifacts,sources}),{flag:'wx'});return verify();
}
export async function verify(){
 await verifySource();const lock=await json(join(RUN,'lock.json'));assert.equal(lock.version,VERSION);
 for(const p of lock.artifacts)assert.equal(digest(await readFile(join(RUN,p.path))),p.sha256,'artifact:'+p.path);
 for(const p of lock.sources)assert.equal(digest(await readFile(p.path)),p.sha256,'source:'+p.path);
 const jobs=await json(join(RUN,'jobs.json'));for(const j of jobs)assert.equal(digest(JSON.stringify(body(j))),j.requestDigest,'request-digest');
 return{jobs,protocol:await json(join(RUN,'protocol.json'))};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const args=process.argv.slice(2);assert(args.length<=1&&args.every(a=>['--prepare','--verify'].includes(a)),'preparation-only-no-paid-mode');const f=args[0]==='--prepare'?await prepare():await verify();
  console.log(JSON.stringify({status:f.protocol.status,paidCalls:0,jobs:f.jobs.length,budget:f.protocol.budget}));
 }catch(e){console.error(e.message);process.exitCode=1;}
}
