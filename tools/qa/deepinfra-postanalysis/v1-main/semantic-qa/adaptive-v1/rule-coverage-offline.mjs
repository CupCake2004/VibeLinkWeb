import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {decodeObservations} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {hash} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {auditRuleCoverage} from '../../../../../../functions/postanalysis-adaptive/rule-coverage.mjs';
import {readSealedPair,OUT as archive} from './run-pair.mjs';
import {heldProofCases} from './proof-fixtures.mjs';

const output=fileURLToPath(new URL('../../../../../../output/private-evaluation/2026-11-22-analysis-v1-rule-coverage-1/',import.meta.url));
const fixed=fileURLToPath(new URL('../../../../../../output/private-evaluation/2026-11-21-analysis-v1-proof-verifier-1/',import.meta.url));
const status=['confirmed','contradicted','insufficient-evidence','selected-evidence-gap','not-evaluable-by-rules','technical'];
const key=(arm,source,t,center)=>[arm,source,t,center].join('/');
const pretty=x=>JSON.stringify(x,null,2)+'\n';
export function summarize(rows){
 const total=Object.fromEntries(status.map(s=>[s,rows.filter(x=>x.verification.status===s).length]));
 return {planned:rows.length,...total,evidenceLimited:total['insufficient-evidence']+total['selected-evidence-gap'],
  verdictOnly:rows.filter(x=>x.verification.status==='not-evaluable-by-rules'&&x.verification.independentVerdict!==null).length,
  gapsWithEditorialEvidence:rows.filter(x=>x.coverageGap!==null).length,
  falseConfirmations:rows.filter(x=>x.verification.status==='confirmed'&&x.reference.score!==1).length,
  contradictedButEditoriallyGood:rows.filter(x=>x.verification.status==='contradicted'&&x.reference.score===1).length};
}
function check(plan,target,cell){
 return {center:cell.center,technicalStatus:cell.status,observation:cell.observation,verification:auditRuleCoverage(plan,target,cell)};
}
function joinReview(r,reference){
 assert(reference,r.id);
 const v=r.verification;
 const provided=reference.proof??reference.passages?.map(p=>p.messageId)??[];
 const expected=reference.verdict, supported=reference.score===1||reference.score===.5;
 const provenIds=[...new Set(provided)];
 const evidence=v.eligibleInventory.filter(m=>provenIds.includes(m.id));
 const haveGap=v.status==='not-evaluable-by-rules'&&evidence.length>0;
 return {...r,reference,coverageGap:haveGap?{type:v.independentVerdict===null?'relation-not-covered':'whole-justification-not-covered',
  provenance:'existing editing/reference evidence, not input to rule',evidence,expected,editorialReason:reference.reason,fullCredit:supported&&reference.score===1}:null};
}
const group=(rows,keyFn)=>Object.fromEntries([...new Set(rows.map(keyFn))].sort().map(k=>[k,summarize(rows.filter(x=>keyFn(x)===k))]));
export async function evaluateBackendRules(){
 const manifestText=await readFile(join(fixed,'manifest.json'),'utf8');
 assert.equal(hash(manifestText),'61f9d27fdf2be7236d967be673460afa4e9d5d7cd6aa521d520c6584ad7fa4d2');
 const fixedManifest=JSON.parse(manifestText), inputs=await readFile(join(fixed,'inputs.json'),'utf8');
 assert.equal(hash(inputs),fixedManifest.inputsSha256);
 const byId=new Map(JSON.parse(inputs).map(x=>[x.id,x])), fixture=heldProofCases();
 const newer=fixture.map(({target,plan,raw,center,family,variant,language})=>{
  const fromManifest=byId.get(target.key);
  assert.equal(fromManifest.rawCandidate,raw);assert.equal(fromManifest.center,center);
  assert.deepEqual(fromManifest.prefix,target.prefix);assert.deepEqual(fromManifest.A,target.A);assert.deepEqual(fromManifest.B,target.B);
  assert.equal(language,fromManifest.language);assert.equal(family,fromManifest.family);assert.equal(variant,fromManifest.variant);
  const cells=decodeObservations(plan,target,raw);
  return {id:target.key,language,family,variant,rawObservation:JSON.parse(raw).observations[center],
   ...check(plan,target,cells.find(x=>x.center===center))};
 });
 const historic=await readSealedPair();
 assert.equal(historic.sealSha256,'9500878710770dd00f743d2815d26d8b14b24b409fa82c875967575ebe5ea553');
 const old=historic.p.parts.flatMap(({target,plan,slot})=>{
  const receipt=historic.receipts.get(slot.key), raw=JSON.parse(receipt.rawEnvelope).choices[0].message.content;
  return decodeObservations(plan,target,raw).map(cell=>({id:key(slot.arm,slot.analysisId,target.id,cell.center),arm:slot.arm,
   language:slot.language,rawObservation:JSON.parse(raw).observations[cell.center]??null,...check(plan,target,cell)}));
 });
 // All actual rule decisions are locked before reference lookup.
 const decisionsSha256=hash(pretty([newer,old]));
 const rawRef=await readFile(join(fixed,'references.json'),'utf8');
 const rawHistorical=await readFile(join(archive,'report-offline.json'),'utf8');
 assert.equal(hash(rawRef),fixedManifest.referencesSha256);
 assert.equal(hash(rawHistorical),'3b7ee2d864772a8482512c6d6e9a01d8d74b646cc8fc14f6f7411d28816ef917');
 const ref=new Map(JSON.parse(rawRef).map(x=>[x.id,x])), previous=new Map(JSON.parse(rawHistorical).rows.map(x=>[
  key(x.arm,x.analysisId,x.contributionId,x.center),{score:x.grade.score,reason:x.grade.reason,passages:x.grade.passages,verdict:x.reference.verdict}]));
 const fresh=newer.map(r=>joinReview(r,{...ref.get(r.id),reason:ref.get(r.id).detail}));
 const archived=old.map(r=>joinReview(r,previous.get(r.id)));
 const adjust=(part,extra)=>({summary:summarize(part),byCenterLanguage:group(part,x=>x.center+'/'+x.language),...extra,rows:part});
 const approvals=Object.values(Object.groupBy(fresh,x=>x.center+'/'+x.language)).map(rows=>({
  center:rows[0].center,language:rows[0].language,eligibleApprovals:rows.filter(r=>r.reference.score===1).length,planned:rows.length,
  needed:Math.ceil(rows.length*fixedManifest.thresholds.coverageMinPerCenterLanguage)
 }));
 return {method:'local rule expansion diagnostic, cases have been inspected; editorial grading unchanged',providerCalls:0,
  sourceSealSha256:historic.sealSha256,decisionsSha256,rulesOnly:true,omegaUsed:false,
  authored:adjust(fresh,{byFamily:group(fresh,x=>x.family),approvalCeiling:{correctApprovals:fresh.filter(r=>r.reference.score===1).length,
   minimum:Math.ceil(fresh.length*fixedManifest.thresholds.coverageMin),unreachableGroups:approvals.filter(x=>x.eligibleApprovals<x.needed)}}),
  qwen:adjust(archived,{byArm:group(archived,x=>x.arm)}),productIndicatorsEnabled:false,lessonsWritten:0};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const result=await evaluateBackendRules();
 if(process.argv[2]==='--write'){
  await mkdir(output,{recursive:true});
  const file=join(output,'replay.json'),text=pretty(result);
  try{await writeFile(file,text,{flag:'wx'});}
  catch(e){if(e.code!=='EEXIST')throw e;assert.equal(await readFile(file,'utf8'),text,'replay differs; preserve original');}
 }else if(process.argv.length>2)throw Error('offline only: --write');
 console.log(JSON.stringify({providerCalls:0,authored:result.authored.summary,ceiling:result.authored.approvalCeiling,qwen:result.qwen.summary},null,2));
}
