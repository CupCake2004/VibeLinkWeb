import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {hash} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {decodeObservations} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {auditRuleCoverage} from '../../../../../../functions/postanalysis-adaptive/rule-coverage.mjs';
import {auditExpandedRules} from '../../../../../../functions/postanalysis-adaptive/rule-verifier-v1-qa.mjs';
import {readSealedPair} from './run-pair.mjs';
import {ruleQaCases} from './rule-v1-qa-cases.mjs';
import {exerciseExpandedRuleMemory} from './rule-v1-qa-memory.mjs';

const folder=id=>fileURLToPath(new URL('../../../../../../output/private-evaluation/'+id+'/',import.meta.url));
const dir=folder('2026-11-22-analysis-v1-expanded-rules-1');
const oldDir=folder('2026-11-22-analysis-v1-rule-coverage-1');
const proofDir=folder('2026-11-21-analysis-v1-proof-verifier-1');
const json=x=>JSON.stringify(x,null,2)+'\n';
const counter=x=>x.filter(r=>r.reference.score===1&&r.observation?.verdict==='counter');
const groups=(rows,key)=>Object.fromEntries([...new Set(rows.map(key))].sort().map(k=>[k,rows.filter(r=>key(r)===k)]));
async function onlyWrite(file,body){
 const out=join(dir,file), data=json(body);
 await mkdir(dir,{recursive:true});
 try{await writeFile(out,data,{flag:'wx'});}
 catch(e){if(e.code!=='EEXIST')throw e;assert.equal(await readFile(out,'utf8'),data,'artifact differs; preserve the original');}
}
async function preparation(){
 const bytes=await readFile(join(proofDir,'manifest.json'),'utf8');
 assert.equal(hash(bytes),'61f9d27fdf2be7236d967be673460afa4e9d5d7cd6aa521d520c6584ad7fa4d2');
 const thresholds=JSON.parse(bytes).thresholds,cases=ruleQaCases();
 const ceiling=Object.entries(groups(cases,r=>r.center+'/'+r.language)).map(([stratum,rows])=>({stratum,planned:rows.length,
  integral:rows.filter(r=>r.reference.score===1).length,min:Math.ceil(rows.length*thresholds.coverageMinPerCenterLanguage)}));
 assert.equal(cases.length,48);assert.equal(ceiling.length,12);
 assert(ceiling.every(x=>x.integral>=x.min));
 const good=ceiling.reduce((s,x)=>s+x.integral,0), needed=Math.ceil(cases.length*thresholds.coverageMin);
 assert(good>=needed);
 const negatives=cases.filter(x=>x.reference.negative).length;
 assert(negatives>0);
 return {mode:'offline QA comparison only; these controls share constructions, not the exact prior inputs',
  thresholds,providerCalls:0,archive:'sealed Qwen; no new generation',archiveCells:192,authoredCells:cases.length,
  eligibility:{good,needed,negatives,negativeRetentionReachable:true,reachabilityWithZeroFalseApprovals:true,ceiling},
  inputSha256:hash(json(cases.map(c=>[c.id,c.plan.source.snapshotDigest,c.raw]))),
  referenceSha256:hash(json(cases.map(c=>[c.id,c.reference]))),omega:false};
}
const count=(rows,side)=>{
 const n=f=>rows.filter(f).length,s=x=>x[side].status;
 const correct=n(x=>s(x)==='confirmed'&&x.reference.score===1), wrong=n(x=>s(x)==='confirmed'&&x.reference.score!==1);
 const negatives=counter(rows);
 return {planned:rows.length,correct,wrong,falseRejections:n(x=>s(x)==='contradicted'&&x.reference.score===1),
  contradicted:n(x=>s(x)==='contradicted'),insufficient:n(x=>s(x)==='insufficient-evidence'),
  omittedSource:n(x=>s(x)==='selected-evidence-gap'),unevaluable:n(x=>s(x)==='not-evaluable-by-rules'),
  technical:n(x=>s(x)==='technical'),coverage:(correct+wrong)/rows.length,risk:correct+wrong?wrong/(correct+wrong):null,
  negativesRetained:negatives.filter(x=>s(x)==='confirmed').length,negativeOpportunities:negatives.length};
};
const comparative=rows=>({before:count(rows,'before'),after:count(rows,'after'),
 byCenterLanguage:Object.fromEntries(Object.entries(groups(rows,r=>r.center+'/'+r.language)).map(([key,rs])=>[key,{before:count(rs,'before'),after:count(rs,'after')}]))});
const cause=(old)=>{
 const {center,reference}=old, reason=reference.reason.toLowerCase();
 if(old.verification.independentVerdict)return 'verdict-found-prose-unsupported';
 if(center==='repair'||center==='reflection')
  return /abțin|nu (?:se|există)|nu arată|nu identifică/.test(reason)?center+'-missing-relationship-phrase':center+'-specific-relationship-not-parsed';
 if(center==='expression')return /preferin|alegere|poziți|a₀|atribui/.test(reason)?'expression-owner-scope-or-a0':'expression-other-unparsed-act';
 if(center==='listening')return 'listening-information-condition-versus-topic';
 if(center==='continuity')return 'continuity-thread-and-source-link';
 return 'clarity-intelligibility-versus-extra-claim';
};
export async function runExpandedRulesQa(manifest){
 const sealed=await readSealedPair();
 assert.equal(sealed.sealSha256,'9500878710770dd00f743d2815d26d8b14b24b409fa82c875967575ebe5ea553');
 // Evaluate all observations before looking up editorial credit.
 const actual=sealed.p.parts.flatMap(({target,plan,slot})=>{
  const raw=JSON.parse(sealed.receipts.get(slot.key).rawEnvelope).choices[0].message.content;
  return decodeObservations(plan,target,raw).map(cell=>({id:[slot.arm,slot.analysisId,target.id,cell.center].join('/'),
   language:slot.language,center:cell.center,observation:cell.observation,after:auditExpandedRules(plan,target,cell)}));
 });
 const controlDecisions=ruleQaCases().map(({id,target,plan,raw,center,language})=>{
  const cell=decodeObservations(plan,target,raw).find(c=>c.center===center);
  return {id,language,center,observation:cell.observation,before:auditRuleCoverage(plan,target,cell),after:auditExpandedRules(plan,target,cell)};
 });
 const decisionsSha256=hash(json([actual,controlDecisions]));
 const prior=JSON.parse(await readFile(join(oldDir,'replay.json'),'utf8'));
 assert.equal(prior.decisionsSha256,'7f9efb3ee11cfeec0a471df9f6c64af8f0ff62cd0df10851cff0452fb4e755ae');
 const historical=new Map(prior.qwen.rows.map(r=>[r.id,r]));
 const archived=actual.map(r=>{
  const hr=historical.get(r.id);assert(hr);
  return {...r,reference:hr.reference,before:hr.verification,priorGap:hr.verification.status==='not-evaluable-by-rules'?cause(hr):null};
 });
 const refs=new Map(ruleQaCases().map(c=>[c.id,c.reference]));
 const authored=controlDecisions.map(r=>({...r,reference:refs.get(r.id)}));
 const caps=manifest.thresholds, comparison=comparative(authored), t=comparison.after;
 const passes=t.risk!==null&&t.risk<=caps.riskMax&&t.coverage>=caps.coverageMin&&t.negativesRetained/t.negativeOpportunities>=caps.supportedNegativeRetentionMin&&
  Object.values(comparison.byCenterLanguage).every(x=>x.after.coverage>=caps.coverageMinPerCenterLanguage);
 const missing=archived.filter(r=>r.priorGap!==null);
 assert.equal(missing.length,168);
 const memory=await exerciseExpandedRuleMemory();
 return {manifestSha256:hash(json(manifest)),decisionsSha256,providerCalls:0,omega:false,
  archive:comparative(archived),authored:{...comparison,passes},previousCoverageGaps:Object.fromEntries(Object.entries(groups(missing,r=>r.priorGap))
   .map(([k,rs])=>[k,{before:rs.length,stillUnevaluable:rs.filter(x=>x.after.status==='not-evaluable-by-rules').length,
    transitioned:count(rs,'after'),ids:rs.map(r=>r.id)}])),
  runtimeMemory:{scriptedGenerator:true,actualVerifier:true,persistentProductWrites:0,
   statuses:Object.fromEntries(Object.entries(memory.scenarios).map(([id,x])=>[id,x.learning.status])),freezeVersion:memory.freeze.version},
  archivedRows:archived,authoredRows:authored,memory};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const cmd=process.argv[2], manifest=await preparation();
 if(cmd==='--freeze'){await onlyWrite('manifest.json',manifest);console.log(json(manifest));}
 else if(cmd==='--write'||!cmd){
  assert.equal(await readFile(join(dir,'manifest.json'),'utf8'),json(manifest),'freeze this exact fixture before replay');
  const r=await runExpandedRulesQa(manifest);
  if(cmd)await onlyWrite('replay.json',r);
  console.log(json({providerCalls:0,archive:[r.archive.before,r.archive.after],authored:[r.authored.before,r.authored.after],
   authoredPasses:r.authored.passes,memory:r.runtimeMemory}));
 }else throw Error('offline only');
}
