// One symbolic compatibility request, not semantic evaluation. No retries or repairs.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,readdir,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {MODEL,digest} from './contract-v3.mjs';
import {RUN as PREVIOUS,verify as verifyPrevious,dispatch} from './separate-centers.mjs';
import {budget} from './run-extractor.mjs';
export const RUN=resolve('output/private-evaluation/2026-11-02-branch-compatibility-2');
const COMMON=resolve('output/private-evaluation/deepinfra-qa-budget-1');
const SELF=fileURLToPath(import.meta.url),json=async p=>JSON.parse(await readFile(p,'utf8'));
const put=(p,x)=>writeFile(p,JSON.stringify(x,null,2)+'\n',{flag:'wx'});
const names=async p=>readdir(p).catch(e=>{if(e.code==='ENOENT')return[];throw e;});
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const str={type:'string'},choices=['support_observed','counter_observed'];
const reasons=['abstain_no_opportunity','abstain_unresolved_reference','abstain_generic_reply','abstain_insufficient_evidence'];
export function schema(){
 const target=(a,b)=>({anyOf:[object({decision:{type:'string',enum:choices},reflection:str,evidence_B:{type:'string',enum:[b]},...(a?{evidence_A:{type:'string',enum:[a]}}:{})}),object({decision:{type:'string',enum:reasons},reflection:str,missing:str})]});
 return object({support:target('aS','bS'),counter:target('aC','bC'),abstain:target('aN','bN'),initial:target(null,'bI')});
}
const wanted={support:'support_observed',counter:'counter_observed',abstain:'abstain_insufficient_evidence',initial:'support_observed'};
export function body(){return{model:MODEL,messages:[{role:'system',content:'This is a symbolic JSON-schema compatibility check, not conversation analysis. Return only the supplied schema. In support use support_observed, in counter use counter_observed, in abstain use abstain_insufficient_evidence and describe missing symbolic information. In initial use support_observed with B only. Use each object\'s own role IDs. Write short nonempty reflection/missing strings. Do not invent other fields.'}],temperature:0,top_p:1,n:1,stream:false,max_tokens:512,response_format:{type:'json_schema',json_schema:{name:'vibelink_branch_compatibility_1',strict:true,schema:schema()}}};}
// Complete validator for precisely the six schema keywords used here; not a full JSON Schema library.
export function errors(value,s,path='$'){
 const allowed=['type','properties','required','additionalProperties','enum','anyOf'];
 for(const k of Object.keys(s))assert(allowed.includes(k),'unsupported-local-schema-keyword:'+k);
 const out=[];
 if(s.anyOf&&!s.anyOf.some(b=>errors(value,b,path).length===0))out.push(path+':anyOf');
 if(s.type==='string'&&typeof value!=='string')out.push(path+':type');
 if(s.enum&&!s.enum.some(x=>JSON.stringify(x)===JSON.stringify(value)))out.push(path+':enum');
 if(s.type==='object'){
  if(!value||typeof value!=='object'||Array.isArray(value))return[...out,path+':type'];
  for(const k of s.required??[])if(!Object.hasOwn(value,k))out.push(path+'.'+k+':required');
  for(const [k,v]of Object.entries(value)){if(Object.hasOwn(s.properties,k))out.push(...errors(v,s.properties[k],path+'.'+k));else if(s.additionalProperties===false)out.push(path+'.'+k+':additionalProperties');}
 }
 return out;
}
export function validate(raw,s){
 let x;try{x=JSON.parse(raw);}catch{return{schemaValid:false,errors:['invalid-json'],objects:null};}
 return{schemaValid:errors(x,s).length===0,errors:errors(x,s),objects:Object.fromEntries(Object.keys(s.properties).map(k=>[k,{schemaValid:errors(x?.[k],s.properties[k],'$.'+k).length===0,requestedDecisionMatches:x?.[k]?.decision===wanted[k],localNonemptyTexts:typeof x?.[k]?.decision==='string'&&typeof x?.[k]?.reflection==='string'&&!!x[k].reflection.trim()&&(x[k].decision.startsWith('abstain_')?typeof x[k].missing==='string'&&!!x[k].missing.trim():true)}]))};
}
export function selfTest(){
 const x={support:{decision:choices[0],reflection:'symbolic support',evidence_A:'aS',evidence_B:'bS'},counter:{decision:choices[1],reflection:'symbolic counter',evidence_A:'aC',evidence_B:'bC'},abstain:{decision:reasons[3],reflection:'symbolic absence',missing:'symbolic information'},initial:{decision:choices[0],reflection:'B only',evidence_B:'bI'}};
 assert(validate(JSON.stringify(x),schema()).schemaValid);let tests=1;
 const mutations=[y=>delete y.support.evidence_B,y=>delete y.counter.evidence_A,y=>y.support.evidence_B='bC',y=>y.counter.evidence_A='aS',y=>y.abstain.evidence_B='bN',y=>y.initial.evidence_A='aS',y=>y.support.extra=true,y=>delete y.abstain.missing,y=>y.extra=true];
 for(const mutate of mutations){const y=structuredClone(x);mutate(y);assert(!validate(JSON.stringify(y),schema()).schemaValid);tests++;}
 const empty=structuredClone(x);empty.abstain.missing='';assert(validate(JSON.stringify(empty),schema()).schemaValid);assert(!validate(JSON.stringify(empty),schema()).objects.abstain.localNonemptyTexts);tests++;
 assert(!JSON.stringify(schema()).includes('minLength'));
 const incomplete=structuredClone(x);delete incomplete.support.decision;assert(!validate(JSON.stringify(incomplete),schema()).schemaValid);assert(!validate('{',schema()).schemaValid);return tests+2;
}
async function prior(){return budget(PREVIOUS,budget);}
export async function prepare(){
 await verifyPrevious();assert.equal((await names(RUN)).length,0,'no-overwrite');const tests=selfTest(),b=body(),inputGuard=Buffer.byteLength(JSON.stringify(b),'utf8')+4096;
 assert(inputGuard<=8192,'input-guard-over-approved-limit');const p=await prior();assert.equal(Math.round(p.reservedUSD*1e6),986119,'prior-budget-changed');
 const j={body:b,inputUpper:8192,measuredInputGuard:inputGuard,bodyBytes:Buffer.byteLength(JSON.stringify(b),'utf8'),outputMaximum:512,reservedUSD:.001229,timeoutMs:60000,responseBytesMaximum:1048576,requestDigest:digest(JSON.stringify(b))};
 assert(Math.round(p.reservedUSD*1e6)+1229<=1000000,'common-budget');await mkdir(RUN,{recursive:true});
 await put(join(RUN,'job.json'),j);await put(join(RUN,'lock.json'),{code:digest(await readFile(SELF)),job:digest(JSON.stringify(j)),prior:p,selfTestsPassed:tests,paidCalls:0});return j;
}
export async function verify(){await verifyPrevious();const l=await json(join(RUN,'lock.json')),j=await json(join(RUN,'job.json'));assert.equal(digest(await readFile(SELF)),l.code);assert.equal(digest(JSON.stringify(j)),l.job);assert.equal(digest(JSON.stringify(j.body)),j.requestDigest);selfTest();return j;}
export async function paid(j,key){
 assert(key,'setup-blocker-key-missing-in-this-process');assert(!(await names(RUN)).includes('attempt.json'),'single-request-already-attempted-no-retry');
 const token=randomUUID(),lock=join(COMMON,'active-run.lock');await put(lock,{token,pid:process.pid});
 try{await verify();const p=await prior();assert.equal(Math.round(p.reservedUSD*1e6),986119,'prior-budget-changed');assert(p.reservedUSD+j.reservedUSD<=1,'common-budget');
  await put(join(RUN,'attempt.json'),{at:new Date().toISOString(),reservedUSD:j.reservedUSD,requestDigest:j.requestDigest,prior:p});
  let result={requestDigest:j.requestDigest},http=null;
  try{result.provider=await dispatch(j,key,{fetchImpl:async(url,options)=>{const r=await fetch(url,options);if(!r.ok){const reader=r.body.getReader(),chunks=[];let n=0;while(true){const v=await reader.read();if(v.done)break;n+=v.value.length;if(n>16384){await reader.cancel();break;}chunks.push(v.value);}const raw=Buffer.concat(chunks).toString('utf8');http={status:r.status,raw:raw.includes(key)?'[withheld: credential echoed by provider]':raw};return new Response('',{status:r.status});}return r;}});
   result.validation=validate(result.provider.text,j.body.response_format.json_schema.schema);
   result.compatibilityObserved=result.provider.status==='complete'&&result.provider.usageWithinGuard&&result.provider.costUSD<=j.reservedUSD&&result.validation.schemaValid&&Object.values(result.validation.objects??{}).every(x=>x.requestedDecisionMatches);
  }catch(e){result.error=/^(provider-[\w-]+|aborted-or-timeout-charge-uncertain|transport-failed-charge-uncertain)$/.test(e.message)?e.message:'local-check-failure';if(e.rawEnvelope)result.rawEnvelope=e.rawEnvelope.includes(key)?'[withheld: credential echoed by provider]':e.rawEnvelope;result.compatibilityObserved=false;}
  result.httpError=http;result.budget={commonCapUSD:1,reservedUSD:p.reservedUSD+j.reservedUSD,costUSD:result.provider?.costUSD??null,unknownCost:!result.provider};result.retries=0;result.semanticValidation=false;
  await put(join(RUN,'result.json'),result);await put(join(RUN,'completion.json'),{at:new Date().toISOString(),compatibilityObserved:result.compatibilityObserved,nextExperimentStarted:false});return result;
 }finally{assert.equal((await json(lock)).token,token);await unlink(lock);}
}
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{const a=process.argv.slice(2);assert(a.length<=1&&a.every(x=>['--prepare','--self-test','--paid-qa'].includes(x)),'one-explicit-mode');
 if(a[0]==='--self-test')console.log(JSON.stringify({offlineTests:selfTest(),paidCalls:0}));
 else{const j=a[0]==='--prepare'?await prepare():await verify();if(a[0]==='--paid-qa')console.log(JSON.stringify(await paid(j,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));else console.log(JSON.stringify({status:'ready-one-manual-request',bodyBytes:j.bodyBytes,inputGuard:j.measuredInputGuard,outputMaximum:512,reservedUSD:j.reservedUSD,paidCalls:0}));}
 }catch(e){console.error(/^[\w:./ -]+$/.test(e.message)?e.message:'local-check-failed-no-secret-output');process.exitCode=1;}}
