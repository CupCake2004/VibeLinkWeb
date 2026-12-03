// This entry point has no network imports and no paid mode.
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ROOT,pretty,digest} from '../plan.mjs';
import {writeJson} from '../correction-memory/extension/guided-batch.mjs';
import {buildFirstResponsePlans} from './first-response-plans.mjs';
import {demonstrate} from './demo.mjs';
import {auditArchived} from './audit-archive.mjs';

const out=join(ROOT,'output/private-evaluation/2026-11-21-analysis-v1-adaptive-offline-1');
const [arg,...extra]=process.argv.slice(2);assert(['--write-offline','--verify-offline'].includes(arg)&&!extra.length);
const [d,a,p]=await Promise.all([demonstrate(),auditArchived(),buildFirstResponsePlans()]);
const files={'demonstratie.json':d,'audit-grila.json':a,'paired-manifest.json':p.paired.manifest,
 'paired-references.json':p.paired.evaluation,'paired-requests.json':p.paired.requests,
 'holdout-100-manifest.json':p.final.manifest,'holdout-100-references.json':p.final.evaluation,'holdout-100-requests.json':p.final.requests};
const pins=Object.fromEntries(Object.entries(files).map(([f,v])=>[f,digest(pretty(v))]));
files['offline-hashes.json']={providerCalls:0,paidApproved:false,files:pins,notProductRelease:true};
if(arg==='--write-offline'){
 await mkdir(out,{recursive:true});for(const [f,v] of Object.entries(files))await writeJson(out,f,v);
}else{
 for(const [f,v] of Object.entries(files))assert.equal(await readFile(join(out,f),'utf8'),pretty(v),'offline-file-mismatch:'+f);
}
console.log(JSON.stringify({providerCalls:0,qaAnalyses:d.analysesExecuted,qaAnalysesVerified:d.analysesVerified,lessons:d.lessonsAdded,
 history:192,pairedCalls:p.paired.requests.length,finalAnalyses:p.final.evaluation.length,finalCalls:p.final.requests.length,
 pairedReserveMicroUSD:p.paired.manifest.reserveEstimateMicroUSD,finalReserveMicroUSD:p.final.manifest.reserveEstimateMicroUSD}));
