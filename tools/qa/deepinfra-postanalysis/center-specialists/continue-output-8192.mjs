// Owner-requested, separately approved technical continuation. Never retries a paid call automatically.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir,mkdir,open,unlink} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {frozen as parentFrozen,readResults,execute,sections,RUN as PARENT,ENDPOINT,MAX_BYTES,pretty} from './run.mjs';
import {MODEL,SETTINGS,CONCURRENCY,NAMES} from './contract.mjs';
import {template,presentation} from './review.mjs';
import {reserve,RATES} from '../probe-ca-comparison.mjs';
import {LIMITS} from '../probe-terminal-ceiling.mjs';
import {sha,LOCK} from '../prepare-paired-details.mjs';

const SELF=fileURLToPath(import.meta.url),ROOT=resolve('output/private-evaluation');
export const RUN=join(ROOT,'2026-11-15-llama-six-specialists-continuation-8192-1');
export const VERSION='llama-specialists-continuation-8192-1',OUTPUT=8192,COUNT=22,PRIOR_CAP=3238240;
export const PARENT_SHA='9857a366946ad5cfe5668b0302e61b89462e9870da4f18808e4cf1ad9c9b05ff';
export const TOTAL_MS=(Math.ceil(COUNT/CONCURRENCY)+1)*LIMITS.total+30000;
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
async function exclusive(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const save=(n,v)=>exclusive(join(RUN,n),pretty(v));

export const PROTOCOL={version:VERSION,scope:'Exactly21 never-started requests plus the one length-incomplete request207, selected only by original mechanical status. Reuse230 usable replies without semantic selection or regeneration.',
 change:'Only max_tokens2304→8192 in22 new bodies. Same model,endpoint,system,user prefix,target,rubric,analysis schema,temperature0,top_p1,n1,nonstream. No new examples,fixes,tools or feedback.',
 evidence:'Original207 reached output2304 and finish_reason=length. Its raw content contains an unfinished string followed by extensive whitespace. This does not demonstrate that a coherent analysis needed more tokens.8192 is a ceiling,not a guarantee of completion.',
 accounting:'Original231 attempts,230 usable results and stop remain immutable. New22-call manifest and receipts are separate. Consolidation retains both attempt histories and marks230 old2304 outputs versus up to22 new8192 outputs. Not a homogeneous reproduction of the initial252-call protocol.',
 evaluation:'Original comparison failed252/252 and is not retroactively passed. A supplemented comparison uses unchanged147 behaviors,36 important,controls,disputes,AI credit and gates, with mixed output-ceiling provenance explicitly reported. No semantic judgments or expected answers enter payloads. No outcome-based selection among usable replies.',
 stopping:'Same fixed3 concurrency and410s per-request limits. No retry,resume,fallback or automatic increase. On technical/budget/incomplete-output failure stop new dispatches and save in-flight replies. A complete invalid answer is retained without repair. No further run authorized automatically.',
 budget:'Retain original entire0.473231USD reservation plus all older reservations. Add the full22-call output8192 reservation,with input guards and25% margin; do not reuse unused reserves. Exact new manifest SHA and cumulative cap approval required.',
 closure:'This is an explicitly requested technical continuation,not a new architecture. No app integration,deploy,real conversations or score activation. No guarantee that raising the ceiling repairs degeneration or semantic errors.'};

export async function ledger(held=null){
 try{const x=await json(LOCK);assert(held&&x.token===held,'another-qa-run-active');}catch(e){if(e.code!=='ENOENT')throw e;}
 const rows=[];for(const d of (await readdir(ROOT,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name)))if(d.isDirectory()&&join(ROOT,d.name)!==RUN){const p=join(ROOT,d.name,'attempt.json');try{const b=await readFile(p),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))rows.push({...info(p,b),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}}
 assert.equal(Math.max(...rows.map(r=>r.capMicroUSD)),PRIOR_CAP,'shared-budget-needs-reconciliation');return rows;
}
async function closure(path,load,seen=new Set()){
 path=resolve(path);if(seen.has(path))return;seen.add(path);const b=await load(path);for(const m of b.toString().matchAll(/(?:from\s*|import\s*|require\(\s*)['"]([^'"]+)['"]/gu))if(m[1].startsWith('.')&&/\.(mjs|js|json)$/u.test(m[1]))await closure(resolve(dirname(path),m[1]),load,seen);
}
export function selection(parent,rs){
 assert.equal(parent.manifestSha256,PARENT_SHA);assert.equal(rs.length,231);assert.equal(rs.filter(r=>r.usableAnalysis).length,230);
 const prior=rs.filter(r=>!r.usableAnalysis);assert.equal(prior.length,1);assert.equal(prior[0].request,'207');assert.equal(prior[0].finishReason,'length');assert.equal(prior[0].usage.output,2304);
 const chosen=parent.manifest.requests.filter(q=>!rs.some(r=>r.request===q.id&&r.usableAnalysis));assert.equal(chosen.length,COUNT);assert.equal(chosen.filter(q=>!rs.some(r=>r.request===q.id)).length,21);
 return chosen;
}
export function changeBody(original){assert.equal(original.model,MODEL);assert.equal(original.max_tokens,2304);const b=structuredClone(original);b.max_tokens=OUTPUT;assert.deepEqual({...b,max_tokens:2304},original);return b;}
export async function assemble(){
 const parent=await parentFrozen(),rs=await readResults(parent),chosen=selection(parent,rs),prior=await ledger();const sources=new Map(),load=async path=>{path=resolve(path);const b=await readFile(path);sources.set(path,info(path,b));return b;};
 for(const s of parent.manifest.sources){assert.equal(sha(await load(s.path)),s.sha256);}
 for(const d of await readdir(PARENT,{withFileTypes:true}))if(d.isFile())await load(join(PARENT,d.name));
 const files={},requests=[];for(const q of chosen){const original=JSON.parse(parent.files[q.body.path]),b=Buffer.from(JSON.stringify(changeBody(original))),inputGuard=b.length+4096;assert(inputGuard+OUTPUT<=RATES[MODEL].context);files[q.body.path]=b;requests.push({...q,body:info(q.body.path,b),originalBodySha256:q.body.sha256,inputGuard,outputMaximum:OUTPUT,reservationMicroUSD:reserve(MODEL,inputGuard,OUTPUT),selectionReason:rs.some(r=>r.request===q.id)?'explicit-new-attempt-after-length-incomplete':'never-started'});}
 files['protocol.json']=pretty(PROTOCOL);files['parent-completion-copy.json']=await readFile(join(PARENT,'completion.json'));
 files['selection.json']=pretty(requests.map(q=>({id:q.id,target:q.target,center:q.center,reason:q.selectionReason,original:q.originalBodySha256,next:q.body.sha256})));
 for(const p of [SELF,join(dirname(SELF),'test-continue-output-8192.mjs')])await closure(p,load);
 const reservation=requests.reduce((n,q)=>n+q.reservationMicroUSD,0),manifest={version:VERSION,state:'prepared-owner-new-cap-approval-required',qaOnly:true,model:MODEL,endpoint:ENDPOINT,parentDirectory:PARENT,parentManifestSha256:PARENT_SHA,
  parent:{attempted:231,usable:230,incomplete:1,notStarted:21,originalTechnicalGatePassed:false},plannedCalls:COUNT,concurrency:CONCURRENCY,retries:0,resume:false,fallback:false,settings:{...SETTINGS,max_tokens:OUTPUT},onlyWireChange:'max_tokens2304→8192',
  limitsMs:{perRequest:LIMITS,total:TOTAL_MS},responseBytesMaximum:MAX_BYTES,requests,protocol:PROTOCOL,advanceCriteriaUnchanged:parent.manifest.advance,
  budgetMicroUSD:{priorReserved:PRIOR_CAP,requestedReservation:reservation,requestedCumulativeCap:PRIOR_CAP+reservation,retainAllReservations:true,previousAttemptCaps:prior},sources:[...sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),artifacts:[],paidCalls:0,productScoresEnabled:false,appIntegration:false,deploy:false};
 files['manifest-readable.md']=Buffer.from(['# Continuare tehnică — plafon8192','',
  '22 de apeluri NOI:21 nepornite și nouă încercare explicită pentru207. Cele230 rezultate utilizabile nu se refac. Originalul231/252 trimise,230/252 utilizabile rămâne intact.',
  'Schimbarea unică a payloadului: max_tokens2304→8192. Mesajele system/user,schema,modelul și ceilalți parametri sunt identici. Nu sunt incluse predicțiile sau evaluările anterioare.',
  'Răspunsul207 a epuizat2304 tokenuri cu text neîncheiat și multe spații/linii goale. Nu avem dovada că numai spațiul disponibil a împiedicat o analiză coerentă. Noul plafon nu garantează reușita.',
  `Rezervări anterioare:${(PRIOR_CAP/1e6).toFixed(6)}USD. Rezervă nouă:${(reservation/1e6).toFixed(6)}USD. Plafon necesar:${((PRIOR_CAP+reservation)/1e6).toFixed(6)}USD. Toate rezervele vechi rămân reținute.`,
  'Tarif standard folosit:0,10USD/milion input și0,32USD/milion output;input guard=bytes UTF8+4096,output8192,marjă25%. Nu este costul așteptat sau factura.',
  'Concurență3,maximum410s/cerere;plafon de siguranță62minute pentru continuare,nu estimare de durată. Aceleași opriri tehnice,fără retry,fallback,resume,mărire automată sau reparație.',
  'Raportare separată a lotului inițial și a continuării. Rezultatul consolidat va avea230 plafoane2304 și până la22 plafoane8192;nu este prezentat ca probă uniformă la2304. Criteriile semantice nu sunt relaxate.',
  'Pornirea cere hashul nou și aprobarea noului plafon. Nu se autorizează automat altă continuare,integrare,deploy sau scoruri.',''].join('\n'));
 manifest.artifacts=Object.entries(files).map(([p,b])=>info(p,b));return {manifest,files,parent,priorResults:rs};
}
export async function verify({beforeRun=false,held=null}={}){
 const bytes=await readFile(join(RUN,'manifest.json')),m=JSON.parse(bytes);assert.equal(m.version,VERSION);assert.equal(m.parentManifestSha256,PARENT_SHA);assert.equal(m.plannedCalls,COUNT);assert.equal(m.concurrency,3);assert.equal(m.model,MODEL);assert.equal(m.endpoint,ENDPOINT);assert.deepEqual(m.protocol,PROTOCOL);assert.deepEqual(m.settings,{...SETTINGS,max_tokens:OUTPUT});assert.deepEqual(m.limitsMs,{perRequest:LIMITS,total:TOTAL_MS});const files={};
 for(const s of m.sources){const b=await readFile(s.path);assert.equal(sha(b),s.sha256,'continuation-source-changed');assert.equal(b.length,s.bytes);}for(const a of m.artifacts){const b=await readFile(join(RUN,a.path));assert.equal(sha(b),a.sha256,'continuation-artifact-changed');assert.equal(b.length,a.bytes);files[a.path]=b;}
 const parent=await parentFrozen(),rs=await readResults(parent),chosen=selection(parent,rs);assert.deepEqual(m.advanceCriteriaUnchanged,parent.manifest.advance);assert.equal(m.requests.length,COUNT);
 for(const [i,q]of m.requests.entries()){const old=chosen[i],b=files[q.body.path];assert.equal(q.id,old.id);assert.equal(q.originalBodySha256,old.body.sha256);assert.equal(q.body.sha256,sha(b));assert.deepEqual(JSON.parse(b),changeBody(JSON.parse(parent.files[old.body.path])));for(const k of ['target','center','participant','conversationId','prefixSha256','A','B','eligibleIds'])assert.deepEqual(q[k],old[k]);assert.equal(q.inputGuard,b.length+4096);assert.equal(q.outputMaximum,OUTPUT);assert.equal(q.reservationMicroUSD,reserve(MODEL,q.inputGuard,OUTPUT));}
 assert.equal(m.budgetMicroUSD.priorReserved,PRIOR_CAP);assert.equal(m.budgetMicroUSD.requestedReservation,m.requests.reduce((n,q)=>n+q.reservationMicroUSD,0));assert.equal(m.budgetMicroUSD.requestedCumulativeCap,PRIOR_CAP+m.budgetMicroUSD.requestedReservation);
 if(beforeRun){assert.deepEqual((await readdir(RUN)).sort(),['manifest.json',...m.artifacts.map(a=>a.path)].sort(),'continuation-already-consumed');assert.deepEqual(await ledger(held),m.budgetMicroUSD.previousAttemptCaps,'shared-ledger-changed');}
 return {manifest:m,manifestSha256:sha(bytes),files,targets:parent.targets,parent,priorResults:rs};
}
export function approval(args,c){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+c.manifestSha256,'--approved-cap-micro-usd='+c.manifest.budgetMicroUSD.requestedCumulativeCap],'exact-continuation-sha-and-cap-required');}
export function combine(c,rs){
 const oldRows=sections(c.parent,c.priorResults),newRows=sections(c,rs),combined=oldRows.map(row=>{const next=newRows.find(r=>r.id===row.id);if(row.text!==null){assert(!next,'usable-parent-must-not-be-regenerated');return {...row,outputCeiling:2304,attemptOrigin:'original'};}return {...(next??row),outputCeiling:next?8192:2304,attemptOrigin:next?'explicit-continuation':'original-unavailable'};});
 assert.equal(combined.length,252);assert.equal(new Set(combined.map(r=>r.id)).size,252);return combined;
}
async function paid(args,key){
 assert(typeof key==='string'&&key.length>=16&&/^[A-Za-z0-9._~+/-]+=*$/u.test(key),'setup-key-missing-or-invalid-in-this-process');const start=performance.now(),token=randomUUID();let held=false,interrupted=false;
 const stop=()=>{interrupted=true;console.error('Oprire: nu mai pornesc cereri noi; salvez apelurile deja în curs. Nu relansa.');};process.on('SIGINT',stop);process.on('SIGTERM',stop);
 const watchdog=setTimeout(()=>{console.error('continuation-deadline-reserve-retained');process.exit(1);},TOTAL_MS);
 try{console.log('Verific cele22 corpuri;cele230 rezultate utilizabile NU se refac. Niciun apel trimis încă.');await exclusive(LOCK,pretty({token,pid:process.pid,run:RUN}));held=true;const c=await verify({beforeRun:true,held:token});approval(args,c);assert(performance.now()-start<LIMITS.prepare,'preparation-timeout-no-send');
  await save('attempt.json',{version:VERSION,at:new Date().toISOString(),manifestSha256:c.manifestSha256,capMicroUSD:c.manifest.budgetMicroUSD.requestedCumulativeCap,previousReservedMicroUSD:PRIOR_CAP,reservedMicroUSD:c.manifest.budgetMicroUSD.requestedReservation,maximumCalls:COUNT,concurrency:3,consumed:true,noRetry:true,ownerRequestedSeparateContinuation:true});
  const run=await execute(c,key,{stopRequested:()=>interrupted,deadline:start+TOTAL_MS-20000,dispatch:async q=>{await save('dispatch-'+q.id+'.json',{at:new Date().toISOString(),request:q.id,requestSha256:q.body.sha256,manifestSha256:c.manifestSha256,markerBeforeSend:true});console.log(q.id+' — '+q.target+' / '+NAMES[q.center]+';output8192,o singură cerere.');},record:async(r,until)=>{assert(performance.now()<until);await save('result-'+r.request+'.json',r);if(r.reply!==null)await exclusive(join(RUN,'reply-'+r.request+'.txt'),r.reply);assert(performance.now()<until);console.log(JSON.stringify({request:r.request,complete:r.completeReply,usable:r.usableAnalysis,finishReason:r.finishReason,providerEstimatedUSD:r.providerEstimatedCostUSD}));}});
  const rows=combine(c,run.results);await save('combined-sections.json',rows);await save('combined-review-blank.json',template(c.parent,rows,c.manifestSha256));await save('participant-preview-unreviewed.json',presentation(c.parent,rows));
  const done={plannedNewCalls:COUNT,started:run.started.length,received:run.results.length,complete:run.results.filter(r=>r.completeReply).length,usable:run.results.filter(r=>r.usableAnalysis).length,stopped:run.stopped,elapsedMs:performance.now()-start,providerEstimatedKnownUSD:run.results.reduce((n,r)=>n+(r.providerEstimatedCostUSD??0),0),costFromUsageKnownMicroUSD:run.results.reduce((n,r)=>n+(r.conservativeCostMicroUSD??0),0),unknownCosts:run.results.filter(r=>r.conservativeCostMicroUSD===null).map(r=>r.request),actualInvoiceUSD:null,
   original:{calls:231,usable:230,technicalGatePassed:false},combined:{planned:252,available:rows.filter(r=>r.text!==null).length,originalOutputCeiling:2304,continuationOutputCeiling:8192,mixedOutputCeilings:true},semanticReview:'pending-offline-AI',noNextRun:true};await save('completion.json',done);return done;
 }finally{clearTimeout(watchdog);process.off('SIGINT',stop);process.off('SIGTERM',stop);if(held&&(await json(LOCK)).token===token)await unlink(LOCK);}
}
if(process.argv[1]&&resolve(process.argv[1])===SELF)try{const args=process.argv.slice(2);
 if(args.length===1&&args[0]==='--prepare'){const c=await assemble();await mkdir(RUN);for(const[n,b]of Object.entries(c.files))await exclusive(join(RUN,n),b);await save('manifest.json',c.manifest);console.log(JSON.stringify({state:'prepared-no-calls',manifestSha256:sha(pretty(c.manifest)),calls:COUNT,budgetMicroUSD:{priorReserved:PRIOR_CAP,requestedReservation:c.manifest.budgetMicroUSD.requestedReservation,requestedCumulativeCap:c.manifest.budgetMicroUSD.requestedCumulativeCap}},null,2));}
 else if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(!args.length){const c=await verify();console.log(JSON.stringify({state:'offline-status-no-calls',manifestSha256:c.manifestSha256,calls:COUNT,budgetMicroUSD:{priorReserved:PRIOR_CAP,reservation:c.manifest.budgetMicroUSD.requestedReservation,cap:c.manifest.budgetMicroUSD.requestedCumulativeCap}}));}
 else throw Error('one-explicit-continuation-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,170}$/u.test(e.message)?e.message:'continuation-verification-failed-no-retry');process.exitCode=1;}
