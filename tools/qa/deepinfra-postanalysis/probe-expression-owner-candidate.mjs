// One prompt-only candidate, one owner-launched fictional QA batch; zero API in prepare/status.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUN as BASE,userText,executeSerial} from './probe-fresh-paired-eight.mjs';
import {RUN as DEVELOPMENT,expressionSection} from './probe-expression-context-pairs.mjs';
import {readRun as readDevelopment} from './score-expression-context-pairs.mjs';
import {LOCK,LIMITS,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {HOLDOUT,holdoutCase} from './expression-owner-holdout.mjs';

const ROOT=resolve('output/private-evaluation'),SELF=fileURLToPath(import.meta.url);
export const RUN=join(ROOT,'2026-11-10-postanalysis-expression-owner-candidate-1');
const BASE_SHA='18f3b6cf3d029ba66901e8b267e01c4c5a440145972ca0ae4db8605598791674';
const DEV_SHA='319cc198324f0d5605c2cbafd4007a3e1902d60ffc036638df4f89eb5569945c';
const DEV_REVIEW_SHA='5315f783f7930a2d1ec1be708196462a80f06b6611e47a16b6aaf3fe23a90f4f';
const CURRENT_CAP=1830847,CALLS=72,TOTAL=CALLS*LIMITS.total+20000;
const json=async p=>JSON.parse(await readFile(p,'utf8')),pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
export const ANCHOR='Exprimare: identifică ideea, preferința, trăirea, alegerea identificabilă sau limita proprie. Autoratul unui fapt, formularea la persoana întâi și relevanța conversațională nu sunt suficiente.';
export const ADDITION='Înainte de a atribui o opinie, preferință sau alegere lui B, identifică din intervenția A și din istoricul eligibil cui îi aparține. Dacă B reproduce alegerea altcuiva, nu i-o atribui lui B, chiar dacă formularea reprodusă este la persoana întâi. O alegere proprie poate fi exprimată și printr-un răspuns scurt sau prin citarea propriilor cuvinte. Dacă poziția proprie este identificabilă, numește în explicație indiciul care stabilește cui îi aparține. Dacă titularul nu poate fi stabilit, nu-l presupune.';
export const RULE={
 unit:'Exprimare policy 2 only is scored; six semantic centers still generated. For each case record verdict and whether explanation identifies the decisive owner/source cue. Both correct on both sides for a pair to pass; correct verdict with missing/wrong context never passes.',
 holdout:'Fresh 12 fictional pairs, six per language; A and B identical within every pair, exactly the earlier m0 changes. 24 identical inputs for both arms. Balanced first arm by language and reference side; no case IDs or references in provider payload. New test separated from old diagnostic.',
 technical:'At least 5/6 pairs per language jointly readable for all four sections. No decrease in automatic section coverage per language on either track and no loss of readability of a base-readable, correctly recognized own case. Parser gaps and missing responses are technical, never abstentions. A common comparable subset is used for effect sizes; all planned rows remain visible.',
 gains:'On the fresh comparable cases, strictly fewer false attributions and strictly more context-correct explanations with correct verdict and more fully resolved pairs, each overall and non-worse in either language. At least one false attribution must change specifically to abstain; unclear is not credit. No new false attribution on a case the base answered correctly, no extra unclear cases per language, and no loss of any base-recognized own position.',
 regression:'Regressions on the original 24 diagnostic inputs are compared only to their frozen historical base, never pooled with fresh outcomes. No new false attribution, no loss of a correctly recognized own case or an already fully correct (verdict and reason) case among jointly readable cells, no decline in readable counts per language; at least 8 jointly readable cases in each language. A historical gap cannot count as a candidate recovery.',
 outcome:'All gates required; passes means eligible for explicit owner review only. Incomplete coverage is inconclusive; no automatic promotion, repeat, tuning, prompt replacement, product integration or deploy.',
 uncertainty:'Fictional AI references, not independent human validation. Three long and three short pairs per language; sparse external-rule/fact strata. Historical base regression was run earlier, so not a time-controlled A/B comparison.'
};
export function candidateBody(base){
 const x=structuredClone(base),s=x.messages[0].content;
 assert.equal(s.split(ANCHOR).length,2);assert(!s.includes(ADDITION));
 x.messages[0].content=s.replace(ANCHOR,ANCHOR+' '+ADDITION);
 return x;
}
const sort=(xs,salt)=>[...xs].sort((a,b)=>sha(Buffer.from(salt+'\0'+a.id)).localeCompare(sha(Buffer.from(salt+'\0'+b.id))));
export function freshOrder(){
 const first=sort(HOLDOUT,'expression-owner-v1-order'),other=first.slice(5).concat(first.slice(0,5));
 const ownFirst=new Set(['ro','en'].flatMap(l=>sort(HOLDOUT.filter(p=>p.language===l),'expression-owner-v1-side').slice(0,3).map(p=>p.id)));
 const flipped=p=>ownFirst.has(p.id)?'other':'own';
 return [...first.map(p=>holdoutCase(p,ownFirst.has(p.id)?'own':'other')),...other.map(p=>holdoutCase(p,flipped(p)))];
}
async function ledger(held){
 try{const x=await json(LOCK);assert(held&&x.token===held,'qa-lock-in-use');}catch(e){if(e.code!=='ENOENT')throw e;}
 const caps=[];
 for(const d of await readdir(ROOT,{withFileTypes:true}))if(d.isDirectory()&&join(ROOT,d.name)!==RUN){
  const p=join(ROOT,d.name,'attempt.json');
  try{const b=await readFile(p),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))caps.push({...info(p,b),capMicroUSD:a.capMicroUSD});}
  catch(e){if(e.code!=='ENOENT')throw e;}
 }
 caps.sort((a,b)=>a.path.localeCompare(b.path));assert.equal(Math.max(...caps.map(x=>x.capMicroUSD)),CURRENT_CAP,'budget-needs-reconciliation');return caps;
}
export async function assemble(held=null){
 const previousAttemptCaps=await ledger(held),source=new Map(),files={};
 const load=async p=>{const b=await readFile(p);source.set(p,info(p,b));return b;};
 const sourceJson=async(d,n)=>JSON.parse(await load(join(d,n)));
 const b0=await load(join(BASE,'manifest.json'));assert.equal(sha(b0),BASE_SHA);
 const baseline=JSON.parse(b0),q0=baseline.requests[0],bt=await load(join(BASE,q0.body.path));assert.equal(sha(bt),q0.body.sha256);
 const template=JSON.parse(bt),orig=await sourceJson(BASE,'result-'+q0.id+'.json');
 assert.equal(orig.requestSha256,q0.body.sha256);assert.equal(orig.manifestSha256,BASE_SHA);assert(orig.usableAnalysis);
 assert.equal(template.model,'meta-llama/Llama-3.3-70B-Instruct-Turbo');assert.equal(baseline.endpoint,'https://api.deepinfra.com/v1/openai/chat/completions');
 assert.deepEqual(baseline.limitsMs.perRequest,LIMITS);
 const t0=(await sourceJson(BASE,'targets.json')).find(t=>t.key===q0.target);
 const end='</conversatie>\n\n',oldUser=template.messages[1].content;assert.equal(oldUser.split(end).length,2);
 const task=oldUser.split(end)[1];assert.equal(userText(t0,task),oldUser);
 const changed=candidateBody(template);
 const dev=await readDevelopment();assert.equal(dev.manifestSha256,DEV_SHA);assert.equal(dev.done.attempted,24);
 const dm=await sourceJson(DEVELOPMENT,'manifest.json'),dt=await sourceJson(DEVELOPMENT,'targets.json');
 const dr=await sourceJson(DEVELOPMENT,'references.json');
 const hBytes=await load(join(DEVELOPMENT,'offline-review-v1','summary.json'));assert.equal(sha(hBytes),DEV_REVIEW_SHA);
 const historical=JSON.parse(hBytes);assert.equal(historical.manifestSha256,DEV_SHA);
 assert.equal(historical.total.verdictCorrect,19);assert.equal(historical.total.reviewedCases,21);assert.equal(historical.total.fullyResolvedPairs,2);
 assert.deepEqual(dr,dev.references);
 for(const n of ['completion.json','expression-sections.json','review-offline.json'])await load(join(DEVELOPMENT,n));
 for(const n of ['expression-owner-holdout.mjs','test-expression-owner-candidate.mjs','score-expression-owner-candidate.mjs','probe-fresh-paired-eight.mjs',
  'probe-expression-context-pairs.mjs','score-expression-context-pairs.mjs','full-eight-parser-v2.mjs','full-eight-presentation.mjs','prepare-paired-details.mjs',
  'probe-transport-continuation.mjs','probe-minimal-analysis.mjs','probe-free-explanation.mjs','literal-citations.mjs']){
  const b=await load(fileURLToPath(new URL('./'+n,import.meta.url)));if(n==='full-eight-parser-v2.mjs')assert.equal(sha(b),baseline.parser.sha256);
 }
 await load(SELF);
 const requests=[],targets=[],refs=[],devRows=[],counter={};
 function put(track,arm,body,ref,t,oldRequest=null){
  const id=String(requests.length+1).padStart(2,'0'),path='request-'+id+'.json',b=Buffer.from(JSON.stringify(body)),inputGuard=b.length+4096;
  assert(inputGuard<=98304);files[path]=b;
  const targetKey=track+':'+arm+':'+t.key;
  targets.push({...t,key:targetKey});
  requests.push({id,track,arm,caseKey:t.key,target:targetKey,turnId:t.id,conversationId:t.conversationId,author:t.author,inputLanguage:t.language,ordinal:t.ordinal,
   A:t.A,B:t.B,visibleMessages:t.eligible_ids,oldRequest,body:info(path,b),inputGuard,outputMaximum:body.max_tokens,
   reservationMicroUSD:Math.ceil((inputGuard*10+body.max_tokens*32)*125/10000)});
 }
 for(const {target:t,ref}of freshOrder()){
  const group=ref.language+':'+ref.side,n=counter[group]??0;counter[group]=n+1;
  const order=n%2?['candidate','base']:['base','candidate'];refs.push(ref);
  for(const arm of order){
   const x=structuredClone(arm==='candidate'?changed:template);x.messages[1].content=userText(t,task);put('holdout',arm,x,ref,t);
  }
 }
 for(const [i,q]of dm.requests.entries()){
  const bytes=await load(join(DEVELOPMENT,q.body.path));assert.equal(sha(bytes),q.body.sha256);
  const x=JSON.parse(bytes),ref=dr[i],t=dt[i],old=historical.rows.find(r=>r.request===q.id);
  assert.equal(ref.request,q.id);assert.equal(t.key,q.target);assert(old);
  assert.deepEqual({...x,messages:[x.messages[0],template.messages[1]]},template);
  put('development','candidate',candidateBody(x),ref,t,q.id);devRows.push({oldRequest:q.id,caseKey:t.key,reference:ref,base:old});
 }
 assert.equal(requests.length,CALLS);assert.equal(new Set(targets.map(t=>t.key)).size,CALLS);
 files['holdout-pairs.json']=pretty(HOLDOUT);files['holdout-references.json']=pretty(refs);files['development-baseline.json']=pretty(devRows);
 files['targets.json']=pretty(targets);files['protocol.json']=pretty(RULE);
 files['prompt-diff.txt']=Buffer.from('Lângă delimitarea Exprimare existentă, se adaugă numai:\n'+ADDITION+'\n');
 files['base-system.txt']=Buffer.from(template.messages[0].content);files['candidate-system.txt']=Buffer.from(changed.messages[0].content);
 files['review-blank.json']=pretty(requests.map(q=>({request:q.id,interpretedLabel:null,contextReasonCorrect:null,note:null})));
 const reserve=requests.reduce((s,q)=>s+q.reservationMicroUSD,0),freshReserve=requests.filter(q=>q.track==='holdout').reduce((s,q)=>s+q.reservationMicroUSD,0);
 const manifest={version:'expression-owner-candidate-v1',state:'prepared-owner-approval-required',qaOnly:true,realConversations:false,productIntegration:false,
  baseManifestSha256:BASE_SHA,developmentManifestSha256:DEV_SHA,developmentEvaluationSha256:DEV_REVIEW_SHA,templateSha256:q0.body.sha256,
  model:template.model,endpoint:baseline.endpoint,method:'POST',schema:baseline.schema,parser:baseline.parser,generation:baseline.generation,
  scope:{holdoutPairs:12,holdoutInputs:24,holdoutCalls:48,developmentInputs:24,developmentCalls:24,centersGenerated:6,centersEvaluated:1},
  order:'Holdout first; adjacent A/B arms, balanced first arm within language/reference side. Development candidate only afterward; historical base untouched.',
  requestedCalls:CALLS,paidCalls:0,serial:true,retries:0,fallback:false,limitsMs:{perRequest:LIMITS,total:TOTAL},responseBytesMaximum:baseline.responseBytesMaximum,requests,
  sources:[...source.values()],artifacts:Object.entries(files).map(([p,b])=>info(p,b)),
  budgetMicroUSD:{priorReserved:CURRENT_CAP,currentApprovedCap:CURRENT_CAP,currentAvailable:0,requestedReservation:reserve,holdoutReservation:freshReserve,
   developmentReservation:reserve-freshReserve,requestedCumulativeCap:CURRENT_CAP+reserve,retainAllReservations:true,basis:baseline.budgetMicroUSD.basis,previousAttemptCaps}};
 return{manifest,files,targets,refs,devRows};
}
async function exclusive(path,b){const f=await open(path,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const save=(n,x)=>exclusive(join(RUN,n),pretty(x));
export function approval(args,m,h){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+h,'--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap]);}
async function frozen(held=null){
 const names=await readdir(RUN);assert(!names.includes('attempt.json'),'already-attempted-no-retry');
 const c=await assemble(held),b=await readFile(join(RUN,'manifest.json'));assert.deepEqual(b,pretty(c.manifest),'manifest-changed');
 assert.deepEqual(names.sort(),['manifest.json',...Object.keys(c.files)].sort(),'extra-files');
 for(const [p,v]of Object.entries(c.files))assert.deepEqual(await readFile(join(RUN,p)),v,'frozen-artifact-changed');
 return{...c,manifestSha:sha(b)};
}
async function paid(args,key){
 assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-key-missing-or-invalid');
 const start=performance.now(),deadline=start+TOTAL,token=randomUUID();let owns=false;
 const timer=(ms,msg)=>setTimeout(()=>{console.error(msg);process.exit(1);},ms);
 const watchdog=timer(TOTAL,'batch-deadline-no-retry');let phase=timer(LIMITS.prepare,'preparation-timeout-no-dispatch');
 try{
  await exclusive(LOCK,pretty({token,pid:process.pid,run:RUN}));owns=true;
  const c=await frozen(token),m=c.manifest,b=m.budgetMicroUSD;approval(args,m,c.manifestSha);
  assert(performance.now()-start<LIMITS.prepare,'preparation-deadline-no-dispatch');
  await save('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,
   capMicroUSD:b.requestedCumulativeCap,callsMaximum:CALLS,retries:0,fallback:false});
  clearTimeout(phase);phase=null;
  const run=await executeSerial(c,key,{send:async(...args)=>{
   const r=await receive(...args);
   if(!r.error&&r.raw){let raw;try{raw=JSON.parse(r.raw);}catch{}
    if(raw&&![raw.usage?.prompt_tokens,raw.usage?.completion_tokens].every(n=>Number.isSafeInteger(n)&&n>=0))return{...r,error:'usage-missing-reserve-retained'};}
   return r;
  },deadline,saveAttempt:async q=>{
   await save('attempt-'+q.id+'.json',{request:q.id,track:q.track,arm:q.arm,target:q.target,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,at:new Date().toISOString(),noRetry:true});
   console.log(q.id+'/'+CALLS+' — '+q.track+' / '+q.arm+'; nu relansa.');
  },saveResult:async(r,until)=>{
   phase=timer(Math.max(0,Math.min(LIMITS.save,Math.ceil(until-performance.now()))),'receipt-timeout-no-retry');
   await save('result-'+r.request+'.json',r);clearTimeout(phase);phase=null;
  }});
  const sections=m.requests.map((q,i)=>({request:q.id,...expressionSection(run.results.find(r=>r.request===q.id),c.targets[i])}));
  await save('expression-sections.json',sections);
  const done={planned:CALLS,attempted:run.results.length,complete:run.results.filter(r=>r.completeReply).length,parsedExpression:sections.filter(x=>x.status==='available').length,
   stopped:run.stopped,noRetry:true,elapsedMs:performance.now()-start,estimatedKnownUSD:run.results.reduce((s,r)=>s+(r.providerEstimatedCostUSD??0),0),
   unknownCost:run.results.filter(r=>r.providerEstimatedCostUSD===null).map(r=>r.request),actualInvoiceUSD:null,semanticReview:'pending-offline'};
  await save('completion.json',done);return done;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}
const status=c=>({state:'prepared-not-dispatched',manifestSha256:c.manifestSha,requests:CALLS,scope:c.manifest.scope,
 reserve:c.manifest.budgetMicroUSD.requestedReservation,cap:c.manifest.budgetMicroUSD.requestedCumulativeCap,paidCalls:0});
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{
 const args=process.argv.slice(2);
 if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(args.length===1&&args[0]==='--prepare'){
  const c=await assemble();await mkdir(RUN);for(const [n,b]of Object.entries(c.files))await exclusive(join(RUN,n),b);
  await save('manifest.json',c.manifest);console.log(JSON.stringify(status(await frozen())));
 }else if(!args.length)console.log(JSON.stringify(status(await frozen())));
 else throw Error('one-explicit-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,130}$/.test(e.message)?e.message:'local-verification-failed');process.exitCode=1;}}
