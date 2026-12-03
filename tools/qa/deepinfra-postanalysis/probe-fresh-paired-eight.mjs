// Owner-launched paired QA. Default/status/prepare do not dispatch or read an API key.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {LOCK,LIMITS,sha} from './prepare-paired-details.mjs';
import {receive} from './probe-transport-continuation.mjs';
import {SCHEMA,assessMinimal} from './probe-minimal-analysis.mjs';
import {auditLiteralCitations} from './literal-citations.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';
import {presentAllV2,presentationMarkdownV2,VERSION as PARSER} from './full-eight-parser-v2.mjs';
import {BASE as OLD_BASE,RUN as OLD_CANDIDATE,candidateBody,BASE_SHA} from './probe-full-eight-grounding.mjs';
import {freshFixtures} from './fresh-paired-fixtures.mjs';
import {ARMS,RULE,blankCell} from './fresh-paired-comparison.mjs';

const ROOT=resolve('output/private-evaluation'),SELF=fileURLToPath(import.meta.url);
export const RUN=join(ROOT,'2026-11-09-postanalysis-fresh-paired-eight-1');
export const CURRENT_CAP=1474649,REQUESTS=96,TOTAL_MS=REQUESTS*LIMITS.total+20000;
const OLD_CANDIDATE_SHA='3c6e00db86a87254eca21ce4675280471e933c1bfd67a78a2ed53c40ed90ee4d';
const PARSER_SHA='acf4f04888fe04695cd914f814a7c2e9b4678615fd10b2e86e4a8a709ff6149b';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const pretty=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const info=(path,b)=>({path,bytes:b.length,sha256:sha(b)});
const model='meta-llama/Llama-3.3-70B-Instruct-Turbo',endpoint='https://api.deepinfra.com/v1/openai/chat/completions';
const history=[
 '2026-10-30-deepinfra-postanalysis-3/conversations.json','2026-10-31-deepinfra-fewshot-comparison-1/conversations.json',
 '2026-11-01-observation-extractor-1/conversations.json','2026-11-01-observation-extractor-2/conversations.json','2026-11-02-separated-centers-1/conversations.json',
 '2026-11-05-postanalysis-cr-ro-en-1/corpus.json','2026-11-07-postanalysis-four-centers-1/corpus.json','2026-11-07-postanalysis-four-centers-delimited-1/corpus.json',
 '2026-11-08-postanalysis-evidence-first-comparison-1/corpus.json','2026-11-08-postanalysis-criterion-check-1/corpus.json','2026-11-08-postanalysis-full-eight-1/conversations.json'
];

async function ledger(held){
 try{const x=await json(LOCK);assert(held&&x.token===held,'another-qa-run-is-active');}catch(e){if(e.code!=='ENOENT')throw e;}
 const caps=[];for(const d of await readdir(ROOT,{withFileTypes:true}))if(d.isDirectory()){
  const p=join(ROOT,d.name,'attempt.json');if(p===join(RUN,'attempt.json'))continue;
  try{const b=await readFile(p),a=JSON.parse(b);if(Number.isSafeInteger(a.capMicroUSD))caps.push({...info(p,b),capMicroUSD:a.capMicroUSD});}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 caps.sort((a,b)=>a.path.localeCompare(b.path));assert.equal(Math.max(...caps.map(x=>x.capMicroUSD)),CURRENT_CAP,'budget-needs-reconciliation');return caps;
}
const normalize=x=>x.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const collect=(obj,out)=>{if(obj&&typeof obj==='object'){
 if(typeof obj.author==='string'&&typeof obj.id==='string'){
  const t=typeof obj.text==='string'?obj.text:Array.isArray(obj.parts)?obj.parts.map(p=>p.text).join(''):null;
  if(t)out.add(normalize(t));
 }
 for(const v of Object.values(obj))collect(v,out);
}};
async function overlap(conversations,load){
 const known=new Set();for(const p of history)collect(JSON.parse(await load(join(ROOT,p))),known);
 assert(known.size>100,'historical-overlap-scan-empty');
 const longDuplicates=[],sharedShortControls=[];
 for(const c of conversations)for(const m of c.sourceMessages){const n=normalize(m.text);if(known.has(n))(n.split(' ').length>5?longDuplicates:sharedShortControls).push({conversation:c.id,message:m.id});}
 assert.equal(longDuplicates.length,0,'new-fiction-reuses-historical-message');
 return{families:conversations.map(({id,language,family,context,constructedChallenge})=>({id,language,family,context,constructedChallenge})),checkedCorpusFiles:history,
  historicalNormalizedMessages:known.size,longDuplicates,sharedShortControls,manualContextCheck:'Different scene families from the inspected corpora; common pragmatic contrasts are intentional. RO/EN are not translations. This check does not certify provider-training novelty or natural data.',
  mechanicalScope:'Exact normalized whole-message overlap. Short generic controls may recur; no semantic independence claim from string matching.'};
}
export function userText(t,task){
 const lines=t.prefix.map(m=>'['+m.id+' | '+m.author+' | '+(t.B.includes(m.id)?'B':t.A.includes(m.id)?'A':'istoric')+']\n'+m.parts.map(p=>'['+p.id+'] '+p.text).join('\n'));
 return 'Conversație fictivă încheiată: '+t.conversationId+'\nȚintă: '+t.id+'\nAutorul contribuției B: '+t.author+
  '\nIntervenția A: '+(t.A.length?t.A.join(', '):'absentă — contribuție inițială')+'\nContribuția B: '+t.B.join(', ')+
  '\n\n<conversatie>\n'+lines.join('\n\n')+'\n</conversatie>\n\n'+task;
}
export function order(targets){
 const out=[];for(let i=0;i<4;i++)for(const l of ['ro','en']){
  const conv='FRESH-'+l.toUpperCase()+'-0'+(i+1),tt=targets.filter(t=>t.conversationId===conv);assert.equal(tt.length,6);
  for(const t of tt){const first=(i+t.ordinal+(l==='en'?1:0))%2;out.push({target:t.key,arms:[ARMS[first],ARMS[1-first]]});}
 }
 return out;
}

export async function assemble(held=null){
 const caps=await ledger(held),f=freshFixtures(),files={},sources=new Map();
 const load=async p=>{const b=await readFile(p);sources.set(p,info(p,b));return b;};
 const bm=await load(join(OLD_BASE,'manifest.json')),cm=await load(join(OLD_CANDIDATE,'manifest.json'));
 assert.equal(sha(bm),BASE_SHA);assert.equal(sha(cm),OLD_CANDIDATE_SHA);
 const base=JSON.parse(bm),candidate=JSON.parse(cm),templates={};
 for(const [arm,dir,m]of [['base',OLD_BASE,base],['candidate',OLD_CANDIDATE,candidate]]){
  const q=m.requests[0],b=await load(join(dir,q.body.path)),r=JSON.parse(await load(join(dir,'result-'+q.id+'.json')));
  assert.equal(sha(b),q.body.sha256);assert.equal(r.requestSha256,q.body.sha256);assert.equal(r.manifestSha256,arm==='base'?BASE_SHA:OLD_CANDIDATE_SHA);assert(r.usableAnalysis);
  assert.equal(m.endpoint,endpoint);assert.equal(m.method,'POST');assert.deepEqual(m.limitsMs.perRequest,LIMITS);
  templates[arm]=JSON.parse(b);assert.equal(templates[arm].model,model);assert.deepEqual(templates[arm].response_format.json_schema.schema,SCHEMA);
 }
 assert.deepEqual(candidateBody(templates.base),templates.candidate,'frozen-prompt-pair-mismatch');
 const task=(await load(join(OLD_BASE,'task.txt'))).toString('utf8');assert(templates.base.messages[1].content.endsWith(task));
 const oldProof=JSON.parse(await load(join(OLD_CANDIDATE,'verification.json'))),oldSum=await load(join(OLD_CANDIDATE,'summary.json'));
 assert.equal(sha(oldSum),oldProof.outputs.find(x=>x.path==='summary.json').sha256);
 const old=JSON.parse(oldSum),oldAttempt=JSON.parse(await load(join(OLD_CANDIDATE,'attempt.json')));
 assert.equal(oldAttempt.capMicroUSD,CURRENT_CAP);assert.equal(old.decision.advance,false);
 const historical={run:OLD_CANDIDATE_SHA,summarySha256:sha(oldSum),status:'closed-candidate-did-not-advance-on-known-material',decision:old.decision,
  integral:{base:old.aggregate.base.fullySupported,candidate:old.aggregate.candidate.fullySupported},appliesToFreshComparison:false};
 assert.deepEqual(historical.integral,{base:113,candidate:123});
 files['historical-decision.json']=pretty(historical);
 files['fresh-decision.json']=pretty({state:'pending-no-fresh-predictions',historicalDecisionUnchanged:true,explicitOwnerDecisionRequired:true});
 files['novelty-audit.json']=pretty(await overlap(f.conversations,load));
 for(const [n,data]of Object.entries(f))files[n+'.json']=pretty(data);
 const pairs=order(f.targets),requests=[];
 for(const [i,p]of pairs.entries())for(const [j,arm]of p.arms.entries()){
  const t=f.targets.find(t=>t.key===p.target),body=structuredClone(templates[arm]);body.messages[1].content=userText(t,task);
  const b=Buffer.from(JSON.stringify(body)),id=String(requests.length+1).padStart(2,'0'),path='request-'+id+'.json',inputGuard=b.length+4096;
  assert(inputGuard<=98304);files[path]=b;
  requests.push({id,pair:i+1,withinPair:j+1,arm,target:t.key,turnId:t.id,conversationId:t.conversationId,author:t.author,inputLanguage:t.language,
   ordinal:t.ordinal,A:t.A,B:t.B,visibleMessages:t.eligible_ids,body:info(path,b),inputGuard,outputMaximum:body.max_tokens,reservationMicroUSD:Math.ceil((inputGuard*10+body.max_tokens*32)*125/10000)});
 }
 assert.equal(requests.length,REQUESTS);
 for(const arm of ARMS)files[arm+'-system.txt']=Buffer.from(templates[arm].messages[0].content);
 files['order.json']=pretty({strategy:'adjacent serial pairs; balance within each family, language and participant; families interleave RO/EN',pairs});
 const inventory=Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(SEMANTIC.map(c=>{const rows=f.references.filter(r=>r.language===l&&r.center===c);
  const counts=rs=>Object.fromEntries((c==='expression'?['support','abstain']:['support','counter','abstain']).map(k=>[k,rs.filter(r=>r.label===k).length]));
  const undisputed=counts(rows.filter(r=>!r.referenceBoundary));assert(Object.values(undisputed).every(n=>n>0),'missing-undisputed-class');
  return[c,{all:counts(rows),undisputed,disputed:rows.filter(r=>r.referenceBoundary).length}];}))]));
 files['inventory.json']=pretty(inventory);
 files['review-blank.json']=pretty({state:'frozen-blank-before-predictions',provenance:'Rubric review after inference; AI-assisted, not independent human gold. Use raw UTF-16 spans and check exact relevant quote against eligible B, no repairs.',
  rows:requests.flatMap(q=>SEMANTIC.map(center=>({id:q.target+':'+center,arm:q.arm,request:q.id,...blankCell})))});
 files['protocol.json']=pretty({version:'fresh-paired-eight-v1',scope:'Eight new fictional families, four per language, six turns each. 48 targets × 2 = 96 calls; 288 paired semantic cells / 576 judgments. 16 participant views per arm. Reciprocitate/Ritm local and out of semantic denominators.',
  comparison:RULE,limitations:'One constructed clarity counter per language; other counter classes also sparse. Not powered for statistical equivalence or a product release. Turns/centers within a conversation are correlated, not independent samples. AI-written and reviewed; no empirical false-positive rate claim for real conversations.',
  review:'Preserve each raw reply. For semantic review, store response hash and exact UTF-16 span(s); use the same parser v2. Record manual localization separately. A/B labels remain evaluator metadata, never included in provider bodies. Inspect exactness mechanically and relevance/sufficiency separately; no normalization, translation or completion of quotations.',
  reporting:'Use compareFresh after complete rubric review, all cells, per center/language and per participant, plus by-family/sensitivity and constructed cases. Report raw detected/eligible exact quote counts separately from judged relevance. Separate technical unavailable from omitted present behaviors or abstentions. Report estimated cost/usage/latency and all unattempted requests. All original artifacts immutable.',
  execution:'Fixed serial adjacent pairs, no retries, fallback, response reuse or previous outputs in input. Keep complete invalid minimal JSON and continue; stop on HTTP/auth/transport, incomplete response, provider mismatch, integrity, deadlines or guard exceedance. Save all attempted evidence before stopping. No real chats, product integration, deploy or training.'});
 for(const p of [SELF,...['fresh-paired-fixtures.mjs','fresh-paired-comparison.mjs','test-fresh-paired-eight.mjs','full-eight-parser-v2.mjs','full-eight-presentation.mjs','probe-full-eight-grounding.mjs','prepare-paired-details.mjs','probe-transport-continuation.mjs','probe-minimal-analysis.mjs','probe-free-explanation.mjs','literal-citations.mjs','finalize-full-eight.mjs'].map(n=>resolve('tools/qa/deepinfra-postanalysis',n)),
  ...['frontend/analysis/e2ee-ephemeral-facts.mjs','frontend/analysis/structural-observations.mjs','frontend/analysis/dialogue-observations.mjs','tools/qa/structural-arithmetic-reference.mjs','functions/conversation.postanalysis.contract.mjs'].map(p=>resolve(p))]){
  const b=await load(p);if(p.endsWith('full-eight-parser-v2.mjs'))assert.equal(sha(b),PARSER_SHA);
 }
 const reserve=requests.reduce((n,q)=>n+q.reservationMicroUSD,0);
 const manifest={version:'fresh-paired-eight-v1',state:'prepared-NOT-approved-NOT-dispatched',qaOnly:true,developmentOnly:true,realConversations:false,deploy:false,productAccepted:false,
  model,endpoint,method:'POST',schema:SCHEMA,generation:base.generation,parser:{version:PARSER,sha256:PARSER_SHA},historicalDecision:historical,
  scope:{conversations:8,families:8,participants:16,targets:48,pairedSemanticCells:288,semanticJudgments:576,structuralIncludedInSemanticDenominator:false,reusedReplies:0},
  requestedCalls:REQUESTS,paidCalls:0,serial:true,retries:0,fallback:false,redirects:false,limitsMs:{perRequest:LIMITS,total:TOTAL_MS},responseBytesMaximum:base.responseBytesMaximum,
  prompts:{base:sha(files['base-system.txt']),candidate:sha(files['candidate-system.txt'])},requests,sourceArtifacts:[...sources.values()],artifacts:Object.entries(files).map(([p,b])=>info(p,b)),
  budgetMicroUSD:{priorReserved:CURRENT_CAP,currentApprovedCap:CURRENT_CAP,currentAvailable:0,requestedReservation:reserve,requestedCumulativeCap:CURRENT_CAP+reserve,newReservationApproved:false,
   retainAllPreviousReservations:true,basis:base.budgetMicroUSD.basis,previousAttemptCaps:caps}};
 return{manifest,files,...f};
}

async function exclusive(p,b){const f=await open(p,'wx');try{await f.writeFile(b);await f.sync();}finally{await f.close();}}
const receipt=(n,x)=>exclusive(join(RUN,n),pretty(x));
export function verifyApproval(args,m,h){assert.deepEqual(args,['--paid-qa','--manifest-sha256='+h,'--approved-cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap],'exact-manifest-and-new-cap-approval-required');}
export async function verifyFrozen(held=null){
 const names=(await readdir(RUN)).sort();assert(!names.includes('attempt.json'),'batch-already-attempted-no-retry');
 const c=await assemble(held),mb=await readFile(join(RUN,'manifest.json'));assert.deepEqual(mb,pretty(c.manifest),'manifest-bytes-changed');
 assert.deepEqual(names,['manifest.json',...Object.keys(c.files)].sort(),'prepared-directory-changed');
 for(const f of c.manifest.artifacts)assert.deepEqual(await readFile(join(RUN,f.path)),c.files[f.path],'artifact-bytes-changed');return{...c,manifestSha:sha(mb)};
}
export function participantViews(c,results,finished){
 return Object.fromEntries(ARMS.map(arm=>[arm,presentAllV2(c.conversations,c.targets,c.manifest.requests.filter(q=>q.arm===arm),results.filter(r=>r.arm===arm),c.structural,
  {finished,sourceDirectory:RUN.replace(/\\/gu,'/')})]));
}
export async function executeSerial(c,key,{send,saveAttempt,saveResult,deadline}){
 const results=[];let stopped=null;
 for(const q of c.manifest.requests){
  if(performance.now()>=deadline-LIMITS.total){stopped='insufficient-time-for-next-request';break;}
  const bytes=c.files[q.body.path];assert.equal(sha(bytes),q.body.sha256,'request-integrity-before-send');await saveAttempt(q);
  const until=Math.min(performance.now()+LIMITS.total,deadline-LIMITS.save);
  const outcome=await send(bytes,key,{headerMs:LIMITS.headers,bodyMs:LIMITS.body,maxBytes:c.manifest.responseBytesMaximum,networkUntil:until-LIMITS.save});
  const r=assessMinimal(outcome,q,c.manifest.model,key),t=c.targets.find(t=>t.key===q.target);
  const record={...r,request:q.id,pair:q.pair,withinPair:q.withinPair,arm:q.arm,target:q.target,conversationId:q.conversationId,targetId:q.turnId,participant:q.author,inputLanguage:q.inputLanguage,
   requestSha256:q.body.sha256,manifestSha256:c.manifestSha,citationAudit:auditLiteralCitations(r.usableAnalysis?r.analysis:null,t.prefix),noRetry:true};
  await saveResult(record,until);results.push(record);
  if(r.transport.error||!r.completeReply||r.outsideReservation===true){stopped=r.transport.error||(r.outsideReservation?'budget-or-usage-guard-exceeded':'incomplete-or-empty-raw-reply');break;}
 }
 return{results,stopped};
}
export function transportSummary(requests,results){
 const sumKnown=(rows,get)=>{const values=rows.map(get).filter(Number.isFinite);return{known:values.length,unknown:rows.length-values.length,sumKnown:values.length?values.reduce((s,v)=>s+v,0):null};};
 return{planned:requests.length,receipts:results.length,unattempted:requests.filter(q=>!results.some(r=>r.request===q.id)).map(q=>q.id),
  complete:results.filter(r=>r.completeReply).length,conforming:results.filter(r=>r.jsonValidation.status==='valid').length,usable:results.filter(r=>r.usableAnalysis).length,
  elapsedMs:sumKnown(results,r=>r.transport.timing?.elapsedMs),inputTokens:sumKnown(results,r=>r.usage?.input),outputTokens:sumKnown(results,r=>r.usage?.output),
  providerEstimatedCostUSD:sumKnown(results,r=>r.providerEstimatedCostUSD),actualInvoicedCostUSD:null,
  rawQuotedOccurrences:results.reduce((n,r)=>n+r.citationAudit.occurrences.length,0),
  rawExactQuotedOccurrences:results.reduce((n,r)=>n+r.citationAudit.occurrences.filter(q=>q.exact).length,0)};
}
async function paid(args,key){
 assert(typeof key==='string'&&/^[A-Za-z0-9._~+/-]+=*$/.test(key),'setup-blocker-key-missing-or-invalid-in-this-process');
 const start=performance.now(),deadline=start+TOTAL_MS,prep=start+LIMITS.prepare,token=randomUUID();
 const timer=(until,why)=>setTimeout(()=>{console.error(why);process.exit(1);},Math.max(0,Math.ceil(until-performance.now())));
 const watchdog=timer(deadline,'batch-deadline-reservation-kept-no-retry');let phase=timer(prep,'preparation-deadline-no-dispatch'),owns=false;
 console.log('Verific hashurile și bugetul; niciun apel trimis încă.');
 try{await exclusive(LOCK,JSON.stringify({token,pid:process.pid,run:RUN}));owns=true;
  const c=await verifyFrozen(token),m=c.manifest,b=m.budgetMicroUSD;verifyApproval(args,m,c.manifestSha);assert(performance.now()<prep,'preparation-deadline-no-dispatch');
  await receipt('attempt.json',{at:new Date().toISOString(),manifestSha256:c.manifestSha,callsMaximum:REQUESTS,retries:0,fallback:false,
   priorReservedMicroUSD:b.priorReserved,reservationMicroUSD:b.requestedReservation,capMicroUSD:b.requestedCumulativeCap,ownerApproval:'Explicit exact manifest and new cumulative cap CLI flags'});
  clearTimeout(phase);phase=null;
  const {results,stopped}=await executeSerial(c,key,{send:receive,deadline,saveAttempt:async q=>{
   await receipt('attempt-'+q.id+'.json',{at:new Date().toISOString(),request:q.id,arm:q.arm,target:q.target,requestSha256:q.body.sha256,manifestSha256:c.manifestSha,reservationPartOfBatchMicroUSD:q.reservationMicroUSD,noRetry:true});
   console.log(q.id+'/'+REQUESTS+' '+q.target+' — '+q.arm+'; nu relansa.');
  },saveResult:async (r,until)=>{
   phase=timer(Math.min(performance.now()+LIMITS.save,until),'receipt-deadline-reservation-kept-no-retry');
   await receipt('result-'+r.request+'.json',r);if(r.reply!==null)await exclusive(join(RUN,'reply-'+r.request+'.txt'),r.reply);if(r.analysis!==null)await exclusive(join(RUN,'analysis-'+r.request+'.txt'),r.analysis);
   clearTimeout(phase);phase=null;
  }});
  phase=timer(Math.min(performance.now()+LIMITS.save,deadline),'completion-deadline-reservation-kept-no-retry');
  const views=participantViews(c,results,true);await receipt('participant-presentations.json',views);
  for(const arm of ARMS)await exclusive(join(RUN,'participant-'+arm+'.md'),Buffer.from(presentationMarkdownV2(views[arm])));
  const done={at:new Date().toISOString(),elapsedMs:performance.now()-start,plannedRequests:REQUESTS,attemptedRequests:results.length,plannedSemanticCellsPerArm:288,
   arms:Object.fromEntries(ARMS.map(arm=>[arm,{...views[arm].coverage,transport:transportSummary(m.requests.filter(q=>q.arm===arm),results.filter(r=>r.arm===arm))}])),
   stopped,noNextRun:true,semanticReview:'pending-not-automatically-scored',decision:'pending-explicit-owner-after-review',capMicroUSD:b.requestedCumulativeCap};
  await receipt('completion.json',done);return done;
 }finally{try{if(owns&&(await json(LOCK)).token===token)await unlink(LOCK);}finally{clearTimeout(phase);clearTimeout(watchdog);}}
}
function status(c){const b=c.manifest.budgetMicroUSD;return{state:'verified-not-dispatched',manifestSha256:c.manifestSha,requests:REQUESTS,paidCalls:0,
 priorReserved:b.priorReserved,newReservation:b.requestedReservation,requestedCumulativeCap:b.requestedCumulativeCap};}
if(process.argv[1]&&resolve(process.argv[1])===SELF){try{const args=process.argv.slice(2);
 if(args[0]==='--paid-qa'&&args.length===3)console.log(JSON.stringify(await paid(args,process.env.DEEPINFRA_QA_TOKEN||process.env.DEEPINFRA_API_KEY)));
 else if(args.length===1&&args[0]==='--prepare'){const c=await assemble();await mkdir(RUN);for(const[n,b]of Object.entries(c.files))await exclusive(join(RUN,n),b);
  await receipt('manifest.json',c.manifest);console.log(JSON.stringify(status(await verifyFrozen())));}
 else if(!args.length)console.log(JSON.stringify(status(await verifyFrozen())));
 else throw Error('one-explicit-mode-required');
}catch(e){console.error(/^[a-z0-9-]{1,140}$/.test(e.message)?e.message:'local-check-failed');process.exitCode=1;}}
