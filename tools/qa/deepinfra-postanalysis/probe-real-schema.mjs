// ONE approved fictional request. No retry, cloud application, training or new examples.
import {readFile,writeFile,mkdir,readdir,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import provider from '../../../functions/conversation.postanalysis.transport-v2.js';
import {decode} from '../../../functions/conversation.postanalysis.contract.mjs';
import {budget} from './run-extractor.mjs';
import {verify as verifySymbolic} from './probe-branches.mjs';
export const RUN=resolve('output/private-evaluation/2026-11-02-postanalysis-flow-2');
const PREVIOUS=resolve('output/private-evaluation/2026-11-02-separated-centers-1'),SYMBOLIC=resolve('output/private-evaluation/2026-11-02-branch-compatibility-2'),COMMON=resolve('output/private-evaluation/deepinfra-qa-budget-1');
const json=async p=>JSON.parse(await readFile(p,'utf8')),hash=x=>createHash('sha256').update(x).digest('hex');
const put=(p,x)=>writeFile(p,JSON.stringify(x,null,2)+'\n',{flag:'wx'});
async function historical(){await verifySymbolic();const prior=await budget(PREVIOUS,budget),attempt=await json(join(SYMBOLIC,'attempt.json')),result=await json(join(SYMBOLIC,'result.json'));
 const reservedMicroUSD=Math.round(prior.reservedUSD*1e6)+Math.max(Math.ceil(attempt.reservedUSD*1e6),Math.ceil((result.provider?.costUSD||0)*1e6));
 assert.equal(reservedMicroUSD,987348,'historical-budget-changed');return{reservedMicroUSD,unknownCostAttempts:prior.unknownCostAttempts+(result.provider?0:1)};
}
export async function prepare(){
 const corpus=await json('tools/qa/deepinfra-postanalysis/corpus-fewshot.json'),c=corpus.conversations.find(c=>c.id==='NEW-RO-02');assert(c);
 const source={schemaVersion:1,id:c.id,owner:'P1',language:c.language,messages:c.rows.map((text,i)=>({id:'m'+String(i).padStart(4,'0'),author:i%2?'P2':'P1',text,sentAtMs:1000+i*1000}))},p=await provider.plan(source),prior=await historical();
 const refs=(await json(join(PREVIOUS,'references.json'))).filter(r=>r.conversationId===c.id);assert.equal(refs.length,72);
 const plan={version:'real-schema-probe-1',scope:'one-existing-RO-development-conversation',sourceId:c.id,calls:1,retries:0,approvedCommonCapMicroUSD:1010000,prior,newReservationMicroUSD:p.reservedMicroUSD,totalReservedMicroUSD:prior.reservedMicroUSD+p.reservedMicroUSD,schemaBytes:p.size.schemaBytes,bodyBytes:Buffer.byteLength(JSON.stringify(p.body)),inputGuard:p.inputGuard,maximumOutput:provider.LIMITS.output,timeoutMs:provider.LIMITS.providerMs,plannedTargets:12,plannedCells:72,requestHash:hash(JSON.stringify(p.body)),semanticAcceptance:false};
 assert(plan.totalReservedMicroUSD<=plan.approvedCommonCapMicroUSD,'budget');assert.equal(plan.newReservationMicroUSD,16703,'approved-shape-changed');
 await mkdir(RUN,{recursive:true});await put(join(RUN,'job.json'),{source,plan,body:p.body,references:refs});
 const paths=[fileURLToPath(import.meta.url),'functions/conversation.postanalysis.contract.mjs','functions/conversation.postanalysis.transport-v2.js','functions/conversation.postanalysis.deepinfra.js',join(RUN,'job.json')];
 await put(join(RUN,'probe-lock.json'),{files:await Promise.all(paths.map(async path=>({path,sha256:hash(await readFile(path))}))),paidCalls:0});return plan;
}
export async function verify(){const lock=await json(join(RUN,'probe-lock.json'));for(const f of lock.files)assert.equal(hash(await readFile(f.path)),f.sha256,'frozen-source-changed');const job=await json(join(RUN,'job.json'));assert.equal(hash(JSON.stringify(job.body)),job.plan.requestHash);await historical();return job;}
export async function paid(){const job=await verify(),key=process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY;assert(key,'setup-blocker-key-missing-in-this-process');
 const lock=join(COMMON,'active-run.lock'),token=randomUUID();await put(lock,{token,pid:process.pid});
 try{assert(!(await readdir(RUN)).includes('attempt-real.json'),'already-attempted-no-retry');await historical();
  await put(join(RUN,'attempt-real.json'),{id:'NEW-RO-02',at:new Date().toISOString(),requestHash:job.plan.requestHash,reservedMicroUSD:job.plan.newReservationMicroUSD,approvedCapMicroUSD:1010000});
  const p=await provider.plan(job.source);assert.equal(hash(JSON.stringify(p.body)),job.plan.requestHash);let raw=null,httpStatus=null,out={plan:job.plan,paidAttempts:1,retries:0,semanticReview:'pending-not-gold',productScoresEnabled:false};
  try{const result=await provider.send(p,key,{fetchImpl:async(url,options)=>{const r=await fetch(url,options);httpStatus=r.status;const reader=r.body.getReader(),chunks=[];let size=0;while(true){const v=await reader.read();if(v.done)break;size+=v.value.length;if(size>1048576){await reader.cancel();throw Error('provider-response-too-large');}chunks.push(v.value);}raw=Buffer.concat(chunks).toString('utf8');return new Response(raw,{status:r.status});}});out.result=result;out.metering={usage:result.usage,costMicroUSD:result.costMicroUSD,timing:result.timing};}
  catch(e){out.error=/^[a-z0-9-]+$/.test(e.code||'')?e.code:'provider-unavailable';out.metering=e.metering||null;}
  out.httpStatus=httpStatus;out.rawEnvelope=raw?.includes(key)?'[withheld: credential echoed by provider]':raw;
  if(raw&&!raw.includes(key)){try{const e=JSON.parse(raw),choice=e.choices?.[0];out.validation=decode(choice?.message?.content||'',p.prepared,{complete:choice?.finish_reason==='stop'});}catch{out.validation={status:'invalid',cells:[]};}}
  const cells=out.validation?.cells||out.result?.decoded?.cells||[];out.review=job.references.map(r=>{const c=cells.find(c=>c.targetId===r.targetId&&c.center===r.dimension);return{reference:r,prediction:c||null,labelMatches:c?.valid?c.value.label===r.label:null,evidenceReview:'pending',explanationReview:'pending',missedPresentBehavior:r.label!=='abstain'&&c?.value?.label!==r.label};});
  out.budget={totalReservedMicroUSD:job.plan.totalReservedMicroUSD,knownCostMicroUSD:out.metering?.costMicroUSD??null,unknownCost:!out.metering};await put(join(RUN,'result-real.json'),out);await put(join(RUN,'completion-real.json'),{at:new Date().toISOString(),received:raw!==null,status:out.validation?.status||'unavailable',noNextRun:true});
  return{received:raw!==null,httpStatus,status:out.validation?.status||'unavailable',validCells:cells.filter(c=>c.valid).length,plannedCells:72,metering:out.metering||null,review:'pending'};
 }finally{assert.equal((await json(lock)).token,token);await unlink(lock);}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{const mode=process.argv[2];assert(process.argv.length<=3&&[undefined,'--prepare','--paid-qa'].includes(mode),'one-explicit-mode');console.log(JSON.stringify(mode==='--prepare'?await prepare():mode==='--paid-qa'?await paid():(await verify()).plan));}catch(e){console.error(/^[\w-]+$/.test(e.message)?e.message:'local-check-failed');process.exitCode=1;}}
