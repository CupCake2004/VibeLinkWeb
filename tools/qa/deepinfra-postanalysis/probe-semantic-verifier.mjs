// One owner-started fictional QA run. Preparation/status never read credentials or call the API.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mechanicalScan,DEST as MECHANICAL} from './audit-final-reflection.mjs';
import {RUN as BASE} from './probe-fresh-paired-eight.mjs';
import {LOCK,LIMITS,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {assessFree} from './probe-free-explanation.mjs';
import {CENTERS,RUBRICS,SYSTEM,schemaFor,validateVerification} from './semantic-verifier-contract.mjs';

const SELF=fileURLToPath(import.meta.url),ROOT=resolve('output/private-evaluation');
export const RUN=join(ROOT,'2026-11-09-postanalysis-semantic-verifier-2');
const CAP=1690239,REQUESTS=46,OUTPUT=1536,TOTAL=REQUESTS*LIMITS.total+20000;
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const record=(path,bytes)=>({path,bytes:bytes.length,sha256:sha(bytes)});
const names={listening:'Ascultare',expression:'Exprimare'};
export const RULE={
 pass:'All 89 dispatched-for-verification cells must have valid results; three predeclared parser gaps remain unavailable. More than 7 well-supported kept, no center/language loses a well-supported count versus mechanical, no center/language increases false kept versus mechanical (0/0 Listening RO/EN, 0/1 Expression RO/EN), no original abstention relabeled as a behavior, no output on unresolved/inconclusive original interpretation. Never claim a win from missing cells.',
 wellSupported:'Frozen agreement AND grounded explanation AND relevant and sufficient evidence, regardless of original quotation formatting. Original sections are the unit of display. Review newly selected sections for omitted/distorted claims and actual semantic relevance of returned evidence separately before a product decision.',
 weak:'Right verdict with deficient explanation/evidence is a separate category, never counted as a useful recovery. Report acceptance, rejection and losses. Unsupported original sections must not be repaired.',
 admission:'Accept a whole original section only if every listed claim is supported and locally valid with required evidence roles. Missing claim enumeration, interpretation and relevance are not certified by the validator. no_behavior never publishes. No content from the verifier is presented as a new observation.',
 limitation:'Same model as the generator, independent request but not independent model; correlated errors possible. Same inspected fictional data and same AI review; no product or generalization claim.',
 scope:'92 previously measured cells, all inventoried before predictions, 89 automatically delimited for verification. Three gaps are not sent and cannot publish. The four unmeasured focus cells (12 across all centers) are not part of quality comparison. No manual delimiters or selection by verdict.',
 preview:'One QA example after inference: FRESH-RO-02 P1, preregistered without evaluating verifier output. Reproduce only admitted original sections, show attributed fragments, local Reciprocitate/Ritm and clearly general suggestions; no confirmation UI. Empty means no verified observation, not an assessment of the person.'
};

async function budget(held=null){
 try{const l=await json(LOCK);assert(held&&l.token===held,'another-qa-run-is-active');}catch(e){if(e.code!=='ENOENT')throw e;}
 const entries=[];
 for(const d of await readdir(ROOT,{withFileTypes:true}))if(d.isDirectory()&&join(ROOT,d.name)!==RUN){
  const path=join(ROOT,d.name,'attempt.json');
  try{const b=await readFile(path),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))entries.push({...record(path,b),capMicroUSD:a.capMicroUSD});}
  catch(e){if(e.code!=='ENOENT')throw e;}
 }
 entries.sort((a,b)=>a.path.localeCompare(b.path));
 assert.equal(Math.max(...entries.map(e=>e.capMicroUSD)),CAP,'budget-needs-reconciliation');
 assert.equal((await json(join(BASE,'attempt.json'))).capMicroUSD,CAP);return entries;
}
export async function assemble(held=null){
 const previousAttemptCaps=await budget(held),scan=await mechanicalScan(),files={},sources=[];
 const load=async p=>{const b=await readFile(p);sources.push(record(p,b));return b;};
 const source=JSON.parse(await load(join(BASE,'manifest.json'))),targetList=JSON.parse(await load(join(BASE,'targets.json')));
 assert(source.qaOnly&&source.realConversations===false&&scan.conversations.every(c=>c.closed&&c.timestampProvenance==='synthetic-send-times-not-real-session'));
 const savedScan=JSON.parse(await load(join(MECHANICAL,'technical-decisions.json')));assert.deepEqual(savedScan,scan);
 const model=source.model,endpoint=source.endpoint;
 assert.equal(model,'meta-llama/Llama-3.3-70B-Instruct-Turbo');assert.equal(endpoint,'https://api.deepinfra.com/v1/openai/chat/completions');
 for(const [path,hash]of Object.entries(scan.sourceSha256).sort(([a],[b])=>a.localeCompare(b)))sources.push({path:join(BASE,path),sha256:hash});
 for(const file of ['semantic-verifier-contract.mjs','test-semantic-verifier.mjs','evaluate-semantic-verifier.mjs','audit-final-reflection.mjs','final-reflection-mechanical-gate.mjs',
  'full-eight-parser-v2.mjs','literal-citations.mjs','prepare-paired-details.mjs','probe-transport-continuation.mjs','probe-free-explanation.mjs'])
  await load(fileURLToPath(new URL('./'+file,import.meta.url)));
 await load(SELF);
 const inventory=[],inputs={},requests=[];
 for(const d of scan.decisions){
  const t=targetList.find(t=>t.key===d.target);
  const statuses=CENTERS.map(c=>({id:d.target+':'+c,center:c,target:d.target,author:d.author,language:d.language,
   baseRequest:d.request,status:d.status!=='parsed'?'base-unmeasured':d.centers[c].status==='attributed'?'send':'parser-gap',
   reason:d.status==='parsed'?d.centers[c].status:d.status}));
  inventory.push(...statuses);
  const cs=statuses.filter(s=>s.status==='send').map(s=>s.center);if(!cs.length)continue;
  const input={turn:t.id,author:t.author,A:t.A[0]??null,B:t.B[0],prefix:t.prefix.map(m=>({id:m.id,author:m.author,text:m.parts.map(p=>p.text).join('')})),
   sections:Object.fromEntries(cs.map(c=>[c,d.centers[c].section.text]))};
  assert.deepEqual(input.prefix.map(m=>m.id),t.eligible_ids);assert.equal(input.prefix.at(-1).id,input.B);
  const semanticInput={...input,rubrics:Object.fromEntries(cs.map(c=>[c,RUBRICS[c]]))};
  const body={model,temperature:0,top_p:1,n:1,stream:false,max_tokens:OUTPUT,
   messages:[{role:'system',content:SYSTEM},{role:'user',content:JSON.stringify(semanticInput)}],
   response_format:{type:'json_schema',json_schema:{name:'verifica_observatii_v1',strict:true,schema:schemaFor(cs,input.prefix.map(m=>m.id))}}};
  const bytes=Buffer.from(JSON.stringify(body)),id=String(requests.length+1).padStart(2,'0'),path='request-'+id+'.json',inputGuard=bytes.length+4096;
  assert(inputGuard<98304);files[path]=bytes;inputs[id]=input;
  requests.push({id,target:d.target,language:d.language,author:d.author,baseRequest:d.request,centers:cs,body:record(path,bytes),inputGuard,outputMaximum:OUTPUT,
   reservationMicroUSD:Math.ceil((inputGuard*10+OUTPUT*32)*125/10000)});
 }
 assert.equal(inventory.filter(i=>i.status==='send').length,89);assert.equal(inventory.filter(i=>i.status==='parser-gap').length,3);
 assert.equal(inventory.filter(i=>i.status==='base-unmeasured').length,4);assert.equal(requests.length,REQUESTS);
 const reserve=requests.reduce((n,q)=>n+q.reservationMicroUSD,0);
 files['inventory.json']=pretty(inventory);files['inputs.json']=pretty(inputs);files['system.txt']=Buffer.from(SYSTEM);files['protocol.json']=pretty(RULE);
 const manifest={version:'listening-expression-verifier-v1',state:'prepared-owner-approval-required',model,endpoint,method:'POST',qaOnly:true,realConversations:false,
  generatorUnchanged:true,parser:source.parser,productIntegration:false,paidCalls:0,requestedCalls:REQUESTS,retry:false,fallback:false,serial:true,
  scope:{measured:92,submitted:89,parserGaps:3,baseUnmeasuredExcluded:4},order:'existing chronological target order by conversation (RO/EN interleaved), one call per B; no response from another target used',
  schemaCompatibility:'Simple object, required, closed properties, array/items and enum; this exact combined verifier schema remains untested against endpoint. Stop on HTTP/schema failure. No extra capability call.',
  generation:{temperature:0,top_p:1,n:1,stream:false,max_tokens:OUTPUT},
  limitsMs:{perRequest:LIMITS,total:TOTAL},responseBytesMaximum:source.responseBytesMaximum,requests,sources,artifacts:Object.entries(files).map(([p,b])=>record(p,b)),
  budgetMicroUSD:{priorReserved:CAP,currentApprovedCap:CAP,currentAvailable:0,requestedReservation:reserve,requestedCumulativeCap:CAP+reserve,newReservationApproved:false,
   retainAllReservations:true,basis:source.budgetMicroUSD.basis,previousAttemptCaps}};
 return{manifest,files,inputs,inventory};
}

async function exclusive(path,data){const f=await open(path,'wx');try{await f.writeFile(data);await f.sync();}finally{await f.close();}}
const save=(name,x)=>exclusive(join(RUN,name),pretty(x));
export function verifyApproval(args,m,hash){
 assert.deepEqual(args,['--paid-qa','--manifest-sha256='+hash,'--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'exact-manifest-and-cap-required');
}
async function verifyFrozen(held=null){
 const c=await assemble(held),names=await readdir(RUN),mb=await readFile(join(RUN,'manifest.json'));
 assert(!names.includes('attempt.json'),'already-attempted-no-retry');assert.deepEqual(mb,pretty(c.manifest),'manifest-changed');
 assert.deepEqual(names.sort(),['manifest.json',...Object.keys(c.files)].sort(),'unexpected-run-files');
 for(const [p,b]of Object.entries(c.files))assert.deepEqual(await readFile(join(RUN,p)),b,'request-or-artifact-changed');
 return{...c,manifestSha256:sha(mb)};
}
export async function execute(c,key,{send,attempt,result,deadline}){
 const results=[];let stopped=null;
 for(const q of c.manifest.requests){
  if(performance.now()>=deadline-LIMITS.total){stopped='batch-deadline';break;}
  const b=c.files[q.body.path];assert.equal(sha(b),q.body.sha256);await attempt(q);
  const until=Math.min(performance.now()+LIMITS.total,deadline-LIMITS.save);
  const response=await send(b,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:c.manifest.responseBytesMaximum,networkUntil:until-LIMITS.save});
  const r=assessFree(response,q,c.manifest.model,key);
  const validation=r.completeReply?validateVerification(r.reply,c.inputs[q.id]):{status:'not-measured',cells:{}};
  const receipt={...r,validation,id:q.id,target:q.target,author:q.author,centers:q.centers,requestSha256:q.body.sha256,manifestSha256:c.manifestSha256,noRetry:true};
  await result(receipt,until);results.push(receipt);
  if(r.transport.error||!r.completeReply||!r.usage||r.outsideReservation===true){
   stopped=r.transport.error??(!r.completeReply?'incomplete-reply':!r.usage?'usage-missing-reserve-retained':'budget-guard-exceeded');break;
  }
 }
 return{results,stopped};
}
async function paid(args,key){
 assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-key-missing-or-invalid');
 const start=performance.now(),deadline=start+TOTAL,token=randomUUID();let owns=false;
 const watchdog=(ms,why)=>setTimeout(()=>{console.error(why);process.exit(1);},ms);
 const hard=watchdog(TOTAL,'batch-deadline-no-retry');let phase=watchdog(LIMITS.prepare,'preparation-timeout-no-dispatch');
 try{
  await exclusive(LOCK,pretty({token,pid:process.pid,run:RUN}));owns=true;
  const c=await verifyFrozen(token),m=c.manifest,b=m.budgetMicroUSD;verifyApproval(args,m,c.manifestSha256);
  assert(performance.now()-start<LIMITS.prepare,'preparation-deadline-no-dispatch');
  await save('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha256,capMicroUSD:b.requestedCumulativeCap,
   priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,callsMaximum:REQUESTS,noRetry:true});
  clearTimeout(phase);phase=null;
  const run=await execute(c,key,{send:receive,deadline,attempt:async q=>{
   await save('attempt-'+q.id+'.json',{request:q.id,target:q.target,requestSha256:q.body.sha256,manifestSha256:c.manifestSha256,at:new Date().toISOString(),noRetry:true});
   console.log(q.id+'/'+REQUESTS+' — '+q.target+'; nu relansa.');
  },result:async(r,until)=>{
   phase=watchdog(Math.max(0,Math.min(LIMITS.save,Math.ceil(until-performance.now()))),'receipt-timeout-no-retry');
   await save('result-'+r.id+'.json',r);clearTimeout(phase);phase=null;
  }});
  const done={planned:REQUESTS,attempted:run.results.length,complete:run.results.filter(r=>r.completeReply).length,stopped:run.stopped,
   elapsedMs:performance.now()-start,estimatedKnownUSD:run.results.reduce((n,r)=>n+(r.providerEstimatedCostUSD??0),0),
   unknownCostRequests:run.results.filter(r=>r.providerEstimatedCostUSD===null).map(r=>r.id),actualInvoiceUSD:null,semanticReview:'pending-offline',noRetry:true};
  await save('completion.json',done);return done;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(hard);}}
}
const status=c=>({state:'prepared-not-dispatched',manifestSha256:c.manifestSha256,requests:REQUESTS,submitted:c.manifest.scope.submitted,
 reserve:c.manifest.budgetMicroUSD.requestedReservation,cap:c.manifest.budgetMicroUSD.requestedCumulativeCap,paidCalls:0});
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{
 const args=process.argv.slice(2);
 if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(args.length===1&&args[0]==='--prepare'){
  const c=await assemble();await mkdir(RUN);
  for(const [p,b]of Object.entries(c.files))await exclusive(join(RUN,p),b);
  await save('manifest.json',c.manifest);console.log(JSON.stringify(status(await verifyFrozen())));
 }else if(!args.length)console.log(JSON.stringify(status(await verifyFrozen())));
 else throw Error('one-explicit-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,130}$/.test(e.message)?e.message:'local-verification-failed');process.exitCode=1;}}
