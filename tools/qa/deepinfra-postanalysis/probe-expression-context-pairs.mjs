// Owner-launched QA only; default and --prepare do not read secrets or call an API.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RUN as BASE,userText,executeSerial} from './probe-fresh-paired-eight.mjs';
import {LOCK,LIMITS,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {splitSixV2} from './full-eight-parser-v2.mjs';
import {PAIRS,caseFor} from './expression-context-pairs-fixtures.mjs';

const ROOT=resolve('output/private-evaluation'),SELF=fileURLToPath(import.meta.url);
export const RUN=join(ROOT,'2026-11-10-postanalysis-expression-context-pairs-1');
const BASE_SHA='18f3b6cf3d029ba66901e8b267e01c4c5a440145972ca0ae4db8605598791674';
const CAP=1778173,CALLS=24,TOTAL=CALLS*LIMITS.total+20000;
const json=async p=>JSON.parse(await readFile(p,'utf8')),pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
const rank=(key,salt)=>sha(Buffer.from(salt+'\0'+key));
const sorted=(xs,salt)=>[...xs].sort((a,b)=>rank(a.id,salt).localeCompare(rank(b.id,salt)));
export const CRITERIA={
 unit:'Only Exprimare on final B is scored. Same full six-center prompt, settings, schema and parser as the executed base; other centers stay in raw responses.',
 pair:'Both independent cases must have the right verdict and identify their decisive contextual relation, including the holder of the position or source of the rule/fact. Generic agreement, label agreement with wrong or missing reason, or correct content assigned to the wrong speaker do not resolve a pair. No literal quote required for this semantic metric; citation quality can be noted separately.',
 isolated:'Same reply bytes, authors, roles and number of turns within each pair; exactly one contextual message differs. Ten contrasts in A; two in earlier history, with A and B identical. No later turn, partner variant, expected label, pair ID or reference in the payload.',
 scoring:'Manually interpret only the unique automatic Exprimare section. Score verdict and reason separately before comparison to the frozen references; raw ambiguous label is unclear, not abstain. Missing/invalid response or missing/ambiguous section is technical-unavailable, never an abstention or a semantic miss. Keep denominators 24 cases / 12 pairs and denominators actually reviewable. Report own misses, external misattributions by subtype and right verdict with wrong/missing contextual reason, by language.',
 researchAfter:'If a repeated source-ownership confusion is demonstrated, propose one narrow ownership distinction guided by definitions and contrasting cases, with old longer conversations and unseen pairs as guards for valid personal choices and mixed utterances. If pairs work, do not change the prompt; compare clean question/quote/history contrast with the previously observed mixed longer context, indirect rule application or competing voices. Do not run a second experiment automatically.',
 scope:'Development diagnostic on designed fiction, not evidence of product acceptance, not human-independent gold.'
};
export function shuffledCases(){
 const firstSides=new Map(['ro','en'].flatMap(l=>sorted(PAIRS.filter(p=>p.language===l),'ex-context-v1-arm').map((p,i)=>[p.id,i<3?'own':'other'])));
 const first=sorted(PAIRS,'ex-context-v1-order'),second=first.slice(5).concat(first.slice(0,5));
 return [...first.map(p=>caseFor(p,firstSides.get(p.id))),...second.map(p=>caseFor(p,firstSides.get(p.id)==='own'?'other':'own'))];
}
async function ledger(held){
 try{const x=await json(LOCK);assert(held&&x.token===held,'qa-lock-in-use');}catch(e){if(e.code!=='ENOENT')throw e;}
 const rows=[];for(const d of await readdir(ROOT,{withFileTypes:true}))if(d.isDirectory()&&join(ROOT,d.name)!==RUN){
  const p=join(ROOT,d.name,'attempt.json');
  try{const b=await readFile(p),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))rows.push({...info(p,b),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 rows.sort((a,b)=>a.path.localeCompare(b.path));assert.equal(Math.max(...rows.map(r=>r.capMicroUSD)),CAP,'budget-needs-reconciliation');return rows;
}
export async function assemble(held=null){
 const previousAttemptCaps=await ledger(held),sources=[],files={};
 const load=async p=>{const b=await readFile(p);sources.push(info(p,b));return b;};
 const loadBase=async n=>JSON.parse(await load(join(BASE,n)));
 const mBytes=await load(join(BASE,'manifest.json'));assert.equal(sha(mBytes),BASE_SHA);
 const base=JSON.parse(mBytes),q0=base.requests[0],templateBytes=await load(join(BASE,q0.body.path));
 assert.equal(q0.arm,'base');assert.equal(sha(templateBytes),q0.body.sha256);
 const template=JSON.parse(templateBytes),original=await loadBase('result-'+q0.id+'.json'),tt=await loadBase('targets.json');
 assert(original.usableAnalysis);assert.equal(original.manifestSha256,BASE_SHA);assert.equal(original.requestSha256,q0.body.sha256);
 assert.deepEqual(base.limitsMs.perRequest,LIMITS);
 const marker='</conversatie>\n\n',origInput=template.messages[1].content;assert.equal(origInput.split(marker).length,2);
 const task=origInput.split(marker)[1];assert.equal(userText(tt.find(x=>x.key===q0.target),task),origInput);
 assert.equal(template.messages[0].content,(await load(join(BASE,'base-system.txt'))).toString('utf8'));
 assert.equal(template.model,'meta-llama/Llama-3.3-70B-Instruct-Turbo');assert.equal(base.endpoint,'https://api.deepinfra.com/v1/openai/chat/completions');
 const paths=['expression-context-pairs-fixtures.mjs','test-expression-context-pairs.mjs','score-expression-context-pairs.mjs',
  'probe-fresh-paired-eight.mjs','prepare-paired-details.mjs','probe-transport-continuation.mjs','probe-minimal-analysis.mjs',
  'probe-free-explanation.mjs','literal-citations.mjs','full-eight-parser-v2.mjs','full-eight-presentation.mjs'];
 for(const n of paths){const b=await load(fileURLToPath(new URL('./'+n,import.meta.url)));if(n==='full-eight-parser-v2.mjs')assert.equal(sha(b),base.parser.sha256);}
 await load(SELF);
 const targets=[],references=[],requests=[];
 for(const [i,{target,reference}]of shuffledCases().entries()){
  const id=String(i+1).padStart(2,'0'),path='request-'+id+'.json',body=structuredClone(template);
  body.messages[1].content=userText(target,task);const bytes=Buffer.from(JSON.stringify(body)),inputGuard=bytes.length+4096;
  assert(inputGuard<=98304);files[path]=bytes;targets.push(target);references.push({request:id,...reference});
  requests.push({id,arm:'base',target:target.key,turnId:target.id,conversationId:target.conversationId,author:target.author,inputLanguage:target.language,ordinal:target.ordinal,
   A:target.A,B:target.B,visibleMessages:target.eligible_ids,body:info(path,bytes),inputGuard,outputMaximum:body.max_tokens,
   reservationMicroUSD:Math.ceil((inputGuard*10+body.max_tokens*32)*125/10000)});
 }
 assert.equal(requests.length,CALLS);assert.equal(new Set(Object.values(files).map(sha)).size,CALLS);
 files['pairs.json']=pretty(PAIRS);files['references.json']=pretty(references);files['targets.json']=pretty(targets);
 files['protocol.json']=pretty(CRITERIA);files['review-blank.json']=pretty(references.map(r=>({request:r.request,interpretedLabel:null,contextReasonCorrect:null,note:null})));
 const reserve=requests.reduce((s,q)=>s+q.reservationMicroUSD,0);
 const manifest={version:'expression-context-pairs-v1',state:'prepared-owner-approval-required',qaOnly:true,realConversations:false,productIntegration:false,
  baseManifestSha256:BASE_SHA,templateRequestSha256:q0.body.sha256,model:template.model,endpoint:base.endpoint,method:'POST',generation:base.generation,
  schema:base.schema,parser:base.parser,scope:{pairs:12,ro:6,en:6,cases:24,centersGenerated:6,centersEvaluated:1},
  limitsMs:{perRequest:LIMITS,total:TOTAL},responseBytesMaximum:base.responseBytesMaximum,serial:true,retries:0,fallback:false,paidCalls:0,requests,sources,
  artifacts:Object.entries(files).map(([p,b])=>info(p,b)),
  budgetMicroUSD:{priorReserved:CAP,currentApprovedCap:CAP,currentAvailable:0,requestedReservation:reserve,requestedCumulativeCap:CAP+reserve,
   retainAllReservations:true,basis:base.budgetMicroUSD.basis,previousAttemptCaps}};
 return{manifest,files,targets,references};
}
async function exclusive(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const save=(n,x)=>exclusive(join(RUN,n),pretty(x));
export function approval(args,m,hash){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+hash,'--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap]);}
async function frozen(held=null){
 const names=await readdir(RUN);assert(!names.includes('attempt.json'),'already-attempted-no-retry');
 const c=await assemble(held),b=await readFile(join(RUN,'manifest.json'));assert.deepEqual(b,pretty(c.manifest),'manifest-changed');
 assert.deepEqual(names.sort(),['manifest.json',...Object.keys(c.files)].sort(),'extra-files');
 for(const [p,body]of Object.entries(c.files))assert.deepEqual(await readFile(join(RUN,p)),body,'frozen-artifact-changed');
 return{...c,manifestSha:sha(b)};
}
export function expressionSection(r,target){
 if(!r?.usableAnalysis)return{status:r?'technical-unavailable':'not-attempted',section:null};
 const s=splitSixV2(r.analysis,target.prefix).sections.expression;
 return{status:s.status,section:s.status==='available'?s.fragments[0]:null};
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
   // Treat a complete response with unavailable usage as a conservative stop.
   if(!r.error&&r.raw){let raw;try{raw=JSON.parse(r.raw);}catch{}
    if(raw&&![raw.usage?.prompt_tokens,raw.usage?.completion_tokens].every(n=>Number.isSafeInteger(n)&&n>=0))return{...r,error:'usage-missing-reserve-retained'};}
   return r;
  },deadline,saveAttempt:async q=>{
   await save('attempt-'+q.id+'.json',{request:q.id,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,at:new Date().toISOString(),noRetry:true});
   console.log(q.id+'/'+CALLS+' — diagnostic Exprimare; nu relansa.');
  },saveResult:async(r,until)=>{
   phase=timer(Math.max(0,Math.min(LIMITS.save,Math.ceil(until-performance.now()))),'receipt-timeout-no-retry');
   await save('result-'+r.request+'.json',r);clearTimeout(phase);phase=null;
  }});
  const sections=m.requests.map((q,i)=>({request:q.id,...expressionSection(run.results.find(r=>r.request===q.id),c.targets[i])}));
  await save('expression-sections.json',sections);
  const done={planned:CALLS,attempted:run.results.length,complete:run.results.filter(r=>r.completeReply).length,usable:run.results.filter(r=>r.usableAnalysis).length,
   parsedExpression:sections.filter(x=>x.status==='available').length,stopped:run.stopped,noRetry:true,elapsedMs:performance.now()-start,
   estimatedKnownUSD:run.results.reduce((s,r)=>s+(r.providerEstimatedCostUSD??0),0),unknownCost:run.results.filter(r=>r.providerEstimatedCostUSD===null).map(r=>r.request),
   actualInvoiceUSD:null,semanticReview:'pending-offline'};
  await save('completion.json',done);return done;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}
const status=c=>({state:'prepared-not-dispatched',manifestSha256:c.manifestSha,requests:CALLS,pairs:12,reserve:c.manifest.budgetMicroUSD.requestedReservation,
 cap:c.manifest.budgetMicroUSD.requestedCumulativeCap,paidCalls:0});
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{
 const args=process.argv.slice(2);
 if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(args.length===1&&args[0]==='--prepare'){
  const c=await assemble();await mkdir(RUN);for(const [n,b]of Object.entries(c.files))await exclusive(join(RUN,n),b);
  await save('manifest.json',c.manifest);console.log(JSON.stringify(status(await frozen())));
 }else if(!args.length)console.log(JSON.stringify(status(await frozen())));
 else throw Error('one-explicit-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,130}$/.test(e.message)?e.message:'local-verification-failed');process.exitCode=1;}}
