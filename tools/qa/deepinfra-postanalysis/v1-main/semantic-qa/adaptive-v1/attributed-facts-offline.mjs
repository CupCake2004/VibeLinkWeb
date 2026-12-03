import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {hash} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {decodeObservations} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {auditExpandedRules} from '../../../../../../functions/postanalysis-adaptive/rule-verifier-v1-qa.mjs';
import {VERSION,FACT_SCHEMA,verifyFactResponse} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-qa.mjs';
import {attributedCases} from './attributed-facts-cases.mjs';
import {demonstrateAttributedFacts} from './attributed-facts-demo.mjs';

const dir=fileURLToPath(new URL('../../../../../../output/private-evaluation/2026-11-22-analysis-v1-attributed-facts-1/',import.meta.url));
const data=x=>JSON.stringify(x,null,2)+'\n';
function compare(rows,format){
 const status=k=>rows.filter(r=>r[format].status===k).length;
 const expected=format==='old'?(r=>r.reference.fullCredit===true):(r=>r.reference.expected==='confirmed');
 return {planned:rows.length,accepted:status('confirmed'),correctApprovals:rows.filter(r=>r[format].status==='confirmed'&&expected(r)).length,
  falseApprovals:rows.filter(r=>r[format].status==='confirmed'&&!expected(r)).length,
  falseContradictions:rows.filter(r=>r[format].status==='contradicted'&&expected(r)).length,contradicted:status('contradicted'),
  missingEvidence:status('missing-evidence')+status('insufficient-evidence')+status('selected-evidence-gap'),notEvaluable:status('not-evaluable-by-rules'),
  technical:status('technical-invalid')+status('technical')};
}
async function writeExact(name,value){
 const f=join(dir,name),txt=data(value);await mkdir(dir,{recursive:true});
 try{await writeFile(f,txt,{flag:'wx'});}
 catch(e){if(e.code!=='EEXIST')throw e;assert.equal(await readFile(f,'utf8'),txt,'different artifact; do not overwrite');}
}
export async function compareAttributedFacts(){
 const cases=attributedCases();
 const result=cases.map(({id,lang,center,plan,target,raw,legacy})=>{
  const cell=decodeObservations(plan,target,legacy).find(c=>c.center===center);
  const previous=auditExpandedRules(plan,target,cell), current=verifyFactResponse(plan,target,raw).find(x=>x.center===center);
  return {id,lang,center,target:target.id,author:target.author,A:target.A,B:target.B,prefix:target.prefix,legacy,raw,old:previous,structured:current};
 });
 const decisionSha256=hash(data(result));
 const rows=result.map((r,i)=>({...r,reference:cases[i].reference}));
 for(const x of rows)assert.equal(x.structured.status,x.reference.expected,x.id);
 const previous=compare(rows,'old'), structured=compare(rows,'structured');
 const groups=Object.groupBy(rows,r=>r.center+'/'+r.lang), byCenterLanguage=Object.fromEntries(Object.entries(groups)
  .map(([key,items])=>[key,{old:compare(items,'old'),structured:compare(items,'structured')}]));
 const memory=await demonstrateAttributedFacts();
 return {mode:'qa only, fictional scripted observations; no Qwen inference',contract:VERSION,schemaSha256:hash(data(FACT_SCHEMA)),
  decisionSha256,providerCalls:0,archiveReadOrConverted:false,productIndicatorsEnabled:false,
  plannedFocusedObservations:rows.length,old:previous,structured,byCenterLanguage,rows,memory};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const r=await compareAttributedFacts();
 if(process.argv[2]==='--write')await writeExact('replay.json',r);
 else if(process.argv.length>2)throw Error('offline only: --write');
 console.log(data({providerCalls:0,old:r.old,structured:r.structured,checksums:{decisions:r.decisionSha256,schema:r.schemaSha256},
  memory:{lessonCount:r.memory.lessonCount,freeze:r.memory.freeze,regression:r.memory.regression.learning.status}}));
}
