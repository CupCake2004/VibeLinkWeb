import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assemble,execute,assess,sections,approval,resourceSummary,PRIOR_CAP} from './run.mjs';
import {MODEL,SETTINGS,SEMANTIC,NAMES,SCHEMA,PROTOCOL,focusSystem,focusTask,decode} from './contract.mjs';
import {template,evaluate,presentation,gates} from './review.mjs';
import {sha} from '../prepare-paired-details.mjs';
const a=await assemble(),c={...a,manifestSha256:'offline-fixture-not-approval'};
const body=q=>JSON.parse(c.files[q.body.path]),key='offline-test-only-no-real-key';
const output=(content='Text de verificare mecanică, fără antet.',override={})=>({httpStatus:200,error:null,stage:'body-complete',receivedBytes:1000,requestId:'fixture',timing:{elapsedMs:5},raw:JSON.stringify({model:MODEL,choices:[{finish_reason:'stop',message:{content:typeof content==='string'?JSON.stringify({analysis:content}):content}}],usage:{prompt_tokens:100,completion_tokens:100,estimated_cost:.000042},...override})});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function run(send,extra={},context=c){const dispatches=[],receipts=[];const r=await execute(context,key,{send,dispatch:async q=>dispatches.push(q.id),record:async r=>receipts.push(r),...extra});return {r,dispatches,receipts};}
test('252 calls exactly:42 whole contributions ×6 centers,4 conversations,144RO/108EN',()=>{
 assert.equal(c.manifest.requests.length,252);assert.equal(new Set(c.manifest.requests.map(q=>q.target+':'+q.center)).size,252);assert.equal(new Set(c.manifest.requests.map(q=>q.body.sha256)).size,252);
 for(const t of c.targets){const qs=c.manifest.requests.filter(q=>q.target===t.key);assert.equal(qs.length,6);assert.deepEqual(qs.map(q=>q.center).sort(),[...SEMANTIC].sort());assert(qs.every(q=>q.participant===t.author));}
 assert.equal(c.manifest.requests.filter(q=>q.language==='ro').length,144);assert.equal(c.manifest.requests.filter(q=>q.language==='en').length,108);assert.equal(c.manifest.concurrency,3);
});
test('literal own rubric/delimitations, no other rubric, no examples or error-driven semantic additions',()=>{
 const base=c.files['base-system.txt'].toString(),lines=base.split('\n');for(const center of SEMANTIC){const f=focusSystem(base,center),own=lines.find(l=>l.startsWith(center+':')||center==='expression'&&l.startsWith('expression ('));assert(f.system.includes(own));assert(f.system.includes(lines.find(l=>l.startsWith(NAMES[center]+':'))));assert.equal(SEMANTIC.filter(k=>lines.some(l=>(l.startsWith(k+':')||k==='expression'&&l.startsWith('expression ('))&&f.system.includes(l))).length,1);assert.equal(f.system,c.files['system-'+center+'.txt'].toString());assert.equal(f.diff.filter(d=>d.action==='specialized-task-only').length,['repair','reflection'].includes(center)?2:1);}
});
test('exact original prefix,wholeB,A,history and authors are identical across all six calls; no future',()=>{
 const task=c.files['base-task.txt'].toString(),binds=JSON.parse(c.files['bindings.json']);for(const t of c.targets){const qs=c.manifest.requests.filter(q=>q.target===t.key),prefixes=qs.map(q=>body(q).messages[1].content.slice(0,-focusTask(task,q.center).length));assert(prefixes.every(p=>p===prefixes[0]));assert.equal(sha(prefixes[0]),binds.find(b=>b.target===t.key).unchangedPrefixSha256);
  for(const m of t.prefix)for(const part of m.parts)assert(prefixes[0].includes(part.text));const cv=c.conversations.find(cv=>cv.id===t.conversationId);for(const m of cv.messages.slice(t.ordinal+1))assert(!prefixes[0].includes('['+m.id+' | '));
  assert(qs.every(q=>JSON.stringify(q.A)===JSON.stringify(t.A)&&JSON.stringify(q.B)===JSON.stringify(t.B)&&JSON.stringify(q.eligibleIds)===JSON.stringify(t.eligible_ids)));
 }
});
test('all params and minimal response_format identical to Llama base; no tools,other model or assistant history',()=>{
 const format=JSON.parse(c.files['response-format.json']);for(const q of c.manifest.requests){const b=body(q);assert.equal(b.model,MODEL);assert.deepEqual(Object.fromEntries(Object.keys(SETTINGS).map(k=>[k,b[k]])),SETTINGS);assert.deepEqual(b.response_format,format);assert.deepEqual(b.response_format.json_schema.schema,SCHEMA);assert.deepEqual(b.messages.map(m=>m.role),['system','user']);assert(!('tools'in b));assert(!('top_k'in b));assert(!('thinking'in b));assert(!JSON.stringify(b).includes('Qwen/'));}
});
test('fixed references,relectures,scores and historical outputs never enter wire; schema only analysis',()=>{
 const sample=body(c.manifest.requests[0]);assert.deepEqual(Object.keys(sample).sort(),['model','messages','temperature','top_p','max_tokens','n','stream','response_format'].sort());assert.equal(Object.keys(SCHEMA.properties).join(','),'analysis');assert(!JSON.stringify(sample).includes('referenceDisputeIds'));assert(!JSON.stringify(sample).includes('verdictCorrect'));assert(!sample.messages[0].content.includes('132/147'));
 assert.equal(c.references.length,252);assert.equal(c.events.length,147);assert.equal(c.events.filter(e=>e.important).length,36);
});
test('unique old JSON replies and all42 source request/receipt bindings verified without regeneration',async()=>{
 const binds=JSON.parse(c.files['bindings.json']);assert.equal(binds.length,42);for(const b of binds){assert.equal(sha(await readFile(b.sourceBody.path)),b.sourceBody.sha256);const raw=await readFile(b.sourceReceipt.path);assert.equal(sha(raw),b.sourceReceipt.sha256);const r=JSON.parse(raw);assert.equal(decode(r.reply).status,'valid');assert.equal(sha(JSON.parse(r.reply).analysis),b.baseAnalysisSha256);assert.equal(b.noRegeneration,true);}
});
test('252 individual conservative reservations incl2304output each; latest cap is2.765009, no refund reuse',()=>{
 assert.equal(PRIOR_CAP,2765009);const b=c.manifest.budgetMicroUSD;assert.equal(b.priorReserved,PRIOR_CAP);assert.equal(b.retainAllReservations,true);for(const q of c.manifest.requests){assert.equal(q.inputGuard,c.files[q.body.path].length+4096);assert(q.inputGuard+2304<=131072);assert.equal(q.reservationMicroUSD,Math.ceil((q.inputGuard*10+2304*32)*125/10000));}assert.equal(b.requestedReservation,c.manifest.requests.reduce((n,q)=>n+q.reservationMicroUSD,0));assert.equal(b.requestedCumulativeCap,PRIOR_CAP+b.requestedReservation);
});
test('allocation rotation predeclared and balanced: each center at every planned position7 times',()=>{
 for(const center of SEMANTIC)for(let position=0;position<6;position++)assert.equal(c.manifest.requests.filter((q,i)=>i%6===position&&q.center===center).length,7);
});
test('exact new SHA and new cap approval necessary; no retry/resume flags accepted',()=>{
 const args=['--paid-qa','--manifest-sha256='+c.manifestSha256,'--approved-cap-micro-usd='+c.manifest.budgetMicroUSD.requestedCumulativeCap];approval(args,c);assert.throws(()=>approval([],c));assert.throws(()=>approval([args[0],'--manifest-sha256=consumed',args[2]],c));assert.throws(()=>approval([...args,'--retry'],c));assert.throws(()=>approval([args[0],args[1],'--approved-cap-micro-usd='+PRIOR_CAP],c));
});
test('headless,misnamed or missing prose heading never changes requested center/participant/B binding',async()=>{
 const x=await run(async()=>output('La Reflecție, text pentru test, nu clasificare.'));const rows=sections(c,x.r.results);assert.equal(rows.length,252);for(const q of c.manifest.requests){const row=rows.find(r=>r.request===q.id);assert.equal(row.center,q.center);assert.equal(row.participant,q.participant);assert.equal(row.target,q.target);assert.equal(row.source.headerParser,false);assert(row.text.startsWith('La Reflecție'));}
 const bad=structuredClone(x.r.results);bad[0].center='spoofed';assert.throws(()=>sections(c,bad));
});
test('simple schema validation rejects extras,empty,nonstring,duplicate keys without repairing content',()=>{
 assert.equal(decode('{"analysis":" fără antet "}').analysis,' fără antet ');for(const s of ['{}','{"analysis":""}','{"analysis":"  "}','{"analysis":1}','{"analysis":"a","center":"other"}','{"analysis":"a","analysis":"b"}','```json\n{}\n```'])assert.equal(decode(s).status,'invalid');
});
test('pool never exceeds3; all252 requests exactly once even when completion order differs',async()=>{
 let active=0,high=0,n=0;const x=await run(async()=>{n++;active++;high=Math.max(high,active);assert(active<=3);await wait(n%3===0?1:3);active--;return output();});assert.equal(n,252);assert.equal(high,3);assert.equal(new Set(x.r.started).size,252);assert.equal(x.r.results.length,252);assert.equal(x.r.stopped,null);assert(x.r.results.every(r=>r.usableAnalysis));
 const res=resourceSummary(c,x.r.results);assert.equal(res.actualCalls,252);assert.equal(res.byConversation.length,4);assert(res.byConversation.every(r=>r.sumEndpointMs>0&&r.wallSpanMs>=0));
});
test('HTTP/error stops NEW sends; in-flight siblings finish/save with known costs, no retry',async()=>{
 let n=0;const x=await run(async()=>{const i=++n;await wait(i===1?1:8);return i===1?{...output(),httpStatus:429,error:'provider-http-429'}:output();});assert.equal(n,3);assert.equal(x.r.results.length,3);assert.equal(x.r.stopped,'provider-http-429');assert.equal(x.r.results[0].conservativeCostMicroUSD,42);assert.equal(x.r.results.filter(r=>r.usableAnalysis).length,2);
});
test('complete invalid JSON remains failure and does not retry or stop semantic evaluation',async()=>{
 let n=0;const x=await run(async()=>{n++;const out=output();if(n===1){const env=JSON.parse(out.raw);env.choices[0].message.content='not JSON';out.raw=JSON.stringify(env);}return out;});assert.equal(n,252);assert.equal(x.r.results.filter(r=>r.usableAnalysis).length,251);assert.equal(x.r.stopped,null);assert.equal(x.r.results[0].reply,'not JSON');
});
test('incomplete,wrong model,unknown usage and budget failure halt without automatic substitutes',async()=>{
 for(const over of [{choices:[{finish_reason:'length',message:{content:'{"analysis":"partial"}'}}]},{model:'other'},{usage:{}},{usage:{prompt_tokens:9999999,completion_tokens:100}}]){let n=0;const x=await run(async()=>{n++;await wait(n===1?1:5);return output('fixture',over);});assert(n<=3);assert(x.r.stopped);assert.equal(new Set(x.r.started).size,n);}
});
test('credential echo withheld but numeric known usage/cost retained; unknown stays unknown',()=>{
 const q=c.manifest.requests[0],r=assess(output(key),q,key);assert.equal(r.transport.error,'credential-echo-withheld');assert.equal(r.rawEnvelope,null);assert.equal(r.analysis,null);assert.equal(r.usage.input,100);assert.equal(r.conservativeCostMicroUSD,42);
 const z=assess({raw:null,httpStatus:null,error:'headers-timeout',stage:'awaiting-headers',timing:{elapsedMs:360000}},q,key);assert.equal(z.usage,null);assert.equal(z.conservativeCostMicroUSD,null);
 const known=assess(output('fixture',{usage:{prompt_tokens:100,completion_tokens:100}}),q,key);assert.equal(known.providerEstimatedCostUSD,null);assert.equal(known.conservativeCostMicroUSD,42);const view=resourceSummary(c,[{...known,request:q.id,conversationId:q.conversationId,dispatchOffsetMs:0,finishOffsetMs:5}]);assert.equal(view.byConversation[0].unknownCostRequests.length,0);assert.equal(view.byConversation[0].unknownProviderEstimateRequests.length,1);assert.equal(view.byConversation[0].costFromUsageKnownMicroUSD,42);
});
test('interruption before sends and changed SHA cannot dispatch; marker is not proof of upstream send',async()=>{
 let calls=0;const stopped=await run(async()=>{calls++;return output();},{stopRequested:()=>true});assert.equal(calls,0);assert.equal(stopped.r.started.length,0);
 const bad={...c,files:{...c.files,[c.manifest.requests[0].body.path]:Buffer.from('{}')}};await assert.rejects(run(async()=>{calls++;return output();},{},bad));assert.equal(calls,0);
 let flag=false;const x=await run(async()=>{calls++;flag=true;await wait(2);return output();},{stopRequested:()=>flag});assert(x.r.started.length<=3);assert.equal(x.r.results.length,x.r.started.length);assert(x.r.stopped);
});
test('persistence failure/timeout stops scheduling while draining others; never paid regeneration',async()=>{
 let sends=0,records=0;await assert.rejects(run(async()=>{sends++;await wait(2);return output();},{record:async()=>{if(++records===1)throw Error('disk');}}));assert(sends<=3);
 sends=0;await assert.rejects(run(async()=>{sends++;return output();},{saveMs:2,record:async()=>{await wait(12);}}));assert(sends<=3);
 sends=0;await assert.rejects(run(async()=>{sends++;return output();},{prepareMs:2,dispatch:async()=>{await wait(12);}}));assert.equal(sends,0);
});
test('four frozen advancement gates, no new class quotas or extra retrospective criteria',()=>{
 assert.deepEqual(PROTOCOL.advance,{fullyRecoveredStrictlyGreaterThan:132,importantRecoveredExactly:36,unsupportedClaimsAtMost:26,completeResultsExactly:252,allRequired:true,productAccepted:false});assert(Object.values(gates(133,36,26,252)).every(Boolean));for(const v of [[132,36,26,252],[140,35,0,252],[140,36,27,252],[140,36,0,251]])assert(Object.values(gates(...v)).some(p=>!p));
});
test('blank review252 sections,147behaviors,105controls, no candidate verdicts prefilled',()=>{
 const r=template(c);assert.equal(r.sections.length,252);assert.equal(r.events.length,147);assert.equal(r.abstentionControls.length,105);assert.equal(r.completed,false);assert(r.sections.every(s=>s.claims===null));assert(r.events.every(e=>e.status===null&&e.verdictCorrect===null));
});
test('historical base replay as252 fixture strings reproduces132/147,36/36,26/260 without parser credit',()=>{
 // Test-only metadata adaptation, NEVER saved as new specialist predictions.
 const idMap=new Map(c.baselineClaims.map(cl=>[cl.id,'fixture:'+cl.id]));
 const rs=c.manifest.requests.map(q=>{const row=c.baselineSections.find(r=>r.target===q.target&&r.center===q.center);return {...assess(output(row.text),q,key),request:q.id,target:q.target,center:q.center,participant:q.participant,conversationId:q.conversationId,requestSha256:q.body.sha256,manifestSha256:c.manifestSha256,dispatchOffsetMs:0,finishOffsetMs:5};});
 const rows=sections(c,rs),review=template(c,rows,c.manifestSha256);review.completed=true;review.provenance='Test-only historical base replay, not new model output.';
 for(const s of review.sections){s.allAssertionsInspected=true;s.note='Preserved baseline annotation fixture.';s.claims=c.baselineClaims.filter(cl=>cl.target+':'+cl.center===s.id).map(cl=>({...cl.savedJudgment,...cl,id:idMap.get(cl.id)}));}
 review.events=c.baselineEvents.map(e=>({...e,claimIds:e.claimIds.map(id=>idMap.get(id)),meaningMatches:['partial','recovered'].includes(e.status),verdictCorrect:['partial','recovered'].includes(e.status),explanationCorrect:e.status==='recovered',evidenceSufficient:e.status==='recovered',actorAndSourceCorrect:e.status==='recovered',note:'Preserved historical event status.'}));review.abstentionControls.forEach(e=>{e.status='unclear';e.note='No new semantic control rating in historical fixture.';});
 const x=evaluate(c,rs,rows,review);assert.deepEqual([x.candidate.full,x.candidate.importantRecovered,x.candidate.unsupported,x.candidate.assertions],[132,36,26,260]);assert.equal(x.decision.advance,false);assert.equal(x.decision.chosenForSubsequentV1Work,'direct-Llama-parser-v3');assert(x.decision.architectureExplorationClosedAfterReport);
 const bad=structuredClone(review);bad.sections[0].claims[0].text+=' changed';assert.throws(()=>evaluate(c,rs,rows,bad));const rebound=structuredClone(review);rebound.sections[0].claims[0].center='other';assert.throws(()=>evaluate(c,rs,rows,rebound));const binary=structuredClone(review);binary.sections.find(s=>s.id.endsWith(':expression')).claims[0].polarity='counter';assert.throws(()=>evaluate(c,rs,rows,binary));
 assert.equal(presentation(c,rows).participants.length,8);assert(presentation(c,rows).participants.every(p=>Object.keys(p.centers).length===8));
});
