import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {hash} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {A0,decodeObservations,gradeFinding} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {makeLocalWitnessVerifier} from '../../../../../../functions/postanalysis-adaptive/semantic-witness.mjs';
import {makeProofVerifier,CLAIMS,SCAN} from '../../../../../../functions/postanalysis-adaptive/proof-verifier.mjs';
import {readSealedPair,OUT as historicalDir} from './run-pair.mjs';
import {replayWitness} from './witness-replay.mjs';
import {exerciseWitnessMemory} from './witness-memory.mjs';
import {heldProofCases,POLICY} from './proof-fixtures.mjs';
import {rankProofPassages,evaluateProofRanking} from './proof-omega.mjs';

const output=fileURLToPath(new URL('../../../../../../output/private-evaluation/2026-11-21-analysis-v1-proof-verifier-1/',import.meta.url));
const pretty=x=>JSON.stringify(x,null,2)+'\n';
async function writeExact(file,obj){
 await mkdir(output,{recursive:true});
 const name=join(output,file),data=pretty(obj);
 try{await writeFile(name,data,{flag:'wx'});}
 catch(e){if(e.code!=='EEXIST')throw e;assert.equal(await readFile(name,'utf8'),data,'frozen artifact drift: '+file);}
}
function frozenInputs(cases){
 const references=cases.map(c=>({id:c.target.key,center:c.center,family:c.family,language:c.language,variant:c.variant,...c.gold}));
 const inputs=cases.map(c=>({id:c.target.key,center:c.center,language:c.language,variant:c.variant,family:c.family,
  owner:c.target.author,A:c.target.A,B:c.target.B,prefix:c.target.prefix,rawCandidate:c.raw}));
 const manifest={id:'analysis-v1-proof-verifier-1',mode:'offline-only',referencesSha256:hash(pretty(references)),inputsSha256:hash(pretty(inputs)),
  providerCallsAllowed:0,caseCount:cases.length,focusCells:cases.length,archivedPairedCells:192,
  development:'Existing authored witness controls and separate adapter fixtures; not used as final cases',
  evidence:'Authored paired fictional variants, RO and EN. Generator outputs authored for challenge; real Qwen is limited to the sealed archive.',
  thresholds:POLICY,scanInstructionsSha256:hash(SCAN),claimInstructionsSha256:hash(CLAIMS),
  externalSemanticPerformance:'requires independent locally executable evaluator; no real evaluator configured',
  memoryFirstResponseTransfer:null};
 return {manifest,references,inputs};
}
export async function freezeProofInputs(){
 const {manifest,references,inputs}=frozenInputs(heldProofCases());
 await writeExact('inputs.json',inputs);await writeExact('references.json',references);await writeExact('manifest.json',manifest);
 return {manifestSha256:hash(pretty(manifest)),...manifest};
}
async function verifyFreeze(cases){
 const {manifest,inputs}=frozenInputs(cases);
 for(const [name,snapshot] of Object.entries({manifest,inputs}))
  assert.equal(await readFile(join(output,name+'.json'),'utf8'),pretty(snapshot),'frozen proof fixture drift: '+name);
 return hash(pretty(manifest));
}

export function proofMetrics(rows){
 const n=cb=>rows.filter(cb).length;
 const approved=n(x=>x.grade.score===1),wrong=n(x=>x.grade.score===1&&x.reference.score!==1);
 const negative=n(x=>x.reference.score===1&&x.proposed==='counter');
 const negativeRetained=n(x=>x.reference.score===1&&x.proposed==='counter'&&x.grade.score===1);
 const omissions=n(x=>x.reference.omission===true);
 return {planned:rows.length,trueApprovals:approved-wrong,falseApprovals:wrong,approved,
  falseRejections:n(x=>x.grade.score===0&&x.reference.score===1),goodUnverified:n(x=>x.grade.status==='unverified'&&x.reference.score===1),
  unverified:n(x=>x.grade.status==='unverified'),partial:n(x=>x.grade.score===.5),
  technical:n(x=>x.grade.status.startsWith('technical-')),detectedErrors:n(x=>x.grade.score===0&&x.reference.score===0),
  coveredOmissions:n(x=>x.foundOmission&&x.reference.omission===true),omissionOpportunities:omissions,
  falseOmissions:n(x=>x.foundOmission&&x.reference.omission!==true),
  supportedNegativeOpportunities:negative,supportedNegativesRetained:negativeRetained,
  supportedNegativeRetention:negative?negativeRetained/negative:null,
  coverage:rows.length?approved/rows.length:null,riskAtApproval:approved?wrong/approved:null};
}
export function groupProofMetrics(rows){
 const groups=(keys,keyFn)=>Object.fromEntries(keys.map(k=>[k,proofMetrics(rows.filter(r=>keyFn(r)===k))]));
 const data={total:proofMetrics(rows),byCenter:groups(SEMANTIC,r=>r.center),byLanguage:groups(['ro','en'],r=>r.language),
  byCenterLanguage:groups(SEMANTIC.flatMap(c=>['ro','en'].map(l=>c+'/'+l)),r=>r.center+'/'+r.language)};
 const t=data.total;
 return {...data,passes:t.riskAtApproval!==null&&t.riskAtApproval<=POLICY.riskMax&&t.coverage>=POLICY.coverageMin&&
  t.supportedNegativeRetention!==null&&t.supportedNegativeRetention>=POLICY.supportedNegativeRetentionMin&&
  Object.values(data.byCenterLanguage).every(x=>x.planned>0&&x.coverage>=POLICY.coverageMinPerCenterLanguage)};
}
const isOmission=(obs,wanted)=>Boolean(obs)&&((['abstain','inconclusive'].includes(obs.verdict)&&['support','counter'].includes(wanted))||
 wanted==='A0'&&obs.abstainReason!==A0);
export async function compareProofOffline({provider=null}={}){
 const fixtures=heldProofCases(),manifestSha256=await verifyFreeze(fixtures),local=makeLocalWitnessVerifier();
 const independent=provider?makeProofVerifier(provider):null;
 const archive=await readSealedPair();
 const archivedDecisions=new Map();
 if(independent)for(const {slot,plan,target} of archive.p.parts){
  const r=archive.receipts.get(slot.key),raw=JSON.parse(r.rawEnvelope).choices[0].message.content,cells=decodeObservations(plan,target,raw);
  const out=await independent.reviewDetailed({plan,target,cells});
  for(const cell of cells){
   const trace=out.trace.rows[cell.center]??null;
   archivedDecisions.set([slot.arm,slot.analysisId,target.id,cell.center].join('/'),
    {grade:gradeFinding(plan,target,cell,out.findings[cell.center]),trace,foundOmission:trace?.omitted===true});
  }
 }
 const reads=await Promise.all(fixtures.map(async f=>{
  const {plan,target,raw,center}=f,cells=decodeObservations(plan,target,raw);
  const cell=cells.find(x=>x.center===center);assert.equal(cell.status,'mechanically-valid',target.key);
  const findings=await local.review({plan,target,cells});
  const other=independent?await independent.reviewDetailed({plan,target,cells}):null;
  return {cell,local:gradeFinding(plan,target,cell,findings[center]),
   other:other?gradeFinding(plan,target,cell,other.findings[center]):null,trace:other?.trace.rows[center]??null};
 }));
 const omegaInputs=new Map(fixtures.map(f=>[f.target.key,rankProofPassages(f.target)]));
 // References are joined only after decisions and passage rankings are built.
 const {references}=frozenInputs(fixtures);
 assert.equal(await readFile(join(output,'references.json'),'utf8'),pretty(references),'frozen reference drift');
 const old=await replayWitness();
 const historical=JSON.parse(await readFile(join(historicalDir,'report-offline.json'),'utf8'));
 const historicalRows=new Map(historical.rows.map(r=>[[r.arm,r.analysisId,r.contributionId,r.center].join('/'),r]));
 const heldRows=reads.map((r,i)=>{
  const f=fixtures[i],obs=r.cell.observation;
  return {...r,id:f.target.key,family:f.family,variant:f.variant,language:f.language,center:f.center,proposed:obs.verdict,
   reference:{...f.gold,omission:isOmission(obs,f.gold.verdict)}};
 });
 const archiveRows=old.rows.map(r=>{
  const h=historicalRows.get(r.key);assert(h);
  return {id:r.key,center:r.center,language:r.language,proposed:r.cell.observation?.verdict??null,local:r.local,
   reference:{score:h.grade.score,verdict:h.reference.verdict,omission:h.omitted||h.missedA0}};
 });
 let combinedArchive=null;
 if(independent){
  const all=archiveRows.map(row=>{
   const decision=archivedDecisions.get(row.id);assert(decision);
   return {...row,...decision};
  });
  combinedArchive={metrics:groupProofMetrics(all),rows:all};
 }
 const summarize=(rows,key)=>groupProofMetrics(rows.map(r=>({...r,grade:r[key],foundOmission:key==='other'&&r.trace?.omitted===true})));
 const result={mode:'offline-preparation',providerCalls:provider?null:0,providerState:provider?'injected-adapter-not-certified':'no-independent-evaluator-executed',
  semanticPerformance:provider?'injected-adapter-results-are-not-qualification':'unmeasured',manifestSha256,sourceSealSha256:archive.sealSha256,
  policy:POLICY,held:{local:summarize(heldRows,'local'),combined:independent?summarize(heldRows,'other'):null,rows:heldRows},
  archived:{local:summarize(archiveRows,'local'),combined:combinedArchive,rows:archiveRows},omega:evaluateProofRanking(fixtures,omegaInputs,POLICY),
  structural:old.structural,firstResponseEffectOfLearnedLessons:null,holdout100Started:false,productIndicatorsEnabled:false};
 return result;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const args=process.argv.slice(2).join(' ');
 if(args==='--freeze')console.log(JSON.stringify(await freezeProofInputs(),null,2));
 else if(args===''||args==='--write'){
  const report=await compareProofOffline(),memory=await exerciseWitnessMemory();
  if(args)await Promise.all([writeExact('report.json',report),writeExact('qa-memory-recheck.json',memory)]);
  console.log(JSON.stringify({providerCalls:0,archive:report.archived.local.total,held:report.held.local.total,
   semanticPerformance:report.semanticPerformance,omega:{contested:report.omega.contested,decision:report.omega.decision}},null,2));
 }else throw Error('offline only: [--freeze|--write]');
}
