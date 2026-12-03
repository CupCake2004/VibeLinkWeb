import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {assemble,approval,execute,assess,sections,PRIOR_CAP} from './run.mjs';
import {IDS,QWEN,SCHEMA,SETTINGS,PROTOCOL,payloadFor,bodyFor,decode} from './contract.mjs';
import {reviewTemplate,evaluate,presentation,advanceGates} from './review.mjs';
import {SEMANTIC} from '../full-eight-presentation.mjs';
import {sha} from '../prepare-paired-details.mjs';
const a=await assemble(),c={...a,manifestSha256:'offline-test-not-a-real-approval',baselineEvents:JSON.parse(a.files['baseline-events-parser-v3.json']),baselineClaims:JSON.parse(a.files['baseline-claims-parser-v3.json'])};
const wire=q=>JSON.parse(c.files[q.body.path]),input=q=>JSON.parse(wire(q).messages[1].content),key='offline-fixture-not-a-real-key';
const simple=()=>JSON.stringify(Object.fromEntries(['P1','P2'].map(p=>[p,Object.fromEntries(SEMANTIC.map(center=>[center,'Text fictiv numai pentru verificarea mecanică.']))])));
const outcome=(content=simple(),over={})=>({httpStatus:200,error:null,stage:'body-complete',requestId:'offline',receivedBytes:1000,timing:{elapsedMs:5},raw:JSON.stringify({model:QWEN,choices:[{finish_reason:'stop',message:{content}}],usage:{prompt_tokens:100,completion_tokens:100,estimated_cost:.000064},...over})});
async function run(send,changed=c,stopRequested=()=>false){const dispatches=[],receipts=[];const result=await execute(changed,key,{send,dispatch:async q=>dispatches.push(q.id),record:async r=>receipts.push(r),stopRequested});return {result,dispatches,receipts};}

test('exact four existing conversations,84 complete local proposals+4 complete global, no intermediate regeneration',()=>{
 assert.deepEqual(c.manifest.requestOrder,IDS);assert.equal(c.manifest.requests.length,4);let local=0,global=0;
 for(const q of c.manifest.requests){const p=input(q),cv=c.conversations.find(v=>v.id===q.conversationId);assert.equal(p.conversation.messages.length,cv.messages.length);assert.deepEqual(p.proposals.map(s=>s.source_id),['S1','S2','S3']);
  for(const s of p.proposals.slice(0,2)){assert.equal(s.items.length,cv.targets.length);local+=s.items.length;for(const item of s.items){const t=cv.targets.find(t=>t.B[0]===item.contribution_id);assert.equal(item.author,t.author);assert.deepEqual(item.eligible_message_ids,t.eligible_ids);assert.deepEqual(item.A,t.A);}}
  assert.equal(decode(p.proposals[2].raw_analysis_json).status,'all-twelve-available');global++;
  for(const [i,m]of p.conversation.messages.entries()){assert.equal(m.position,i);assert.deepEqual(m.parts,cv.messages[i].parts);assert.equal(m.author,cv.messages[i].author);}
 }assert.equal(local,84);assert.equal(global,4);
});
test('wire allowlists exclude QA ratings,references,metadata and historical decisions even when present on sources',()=>{
 for(const q of c.manifest.requests){const p=input(q);assert.deepEqual(Object.keys(p),['conversation','proposals']);assert.deepEqual(Object.keys(p.conversation),['id','language','participants','messages']);
  for(const item of p.proposals[0].items)assert.deepEqual(Object.keys(item),['contribution_id','author','A','eligible_message_ids','analysis']);
  assert(!wire(q).messages[0].content.includes('132/147'));assert(!wire(q).messages[0].content.includes('26 de afirmații'));assert(!wire(q).messages[0].content.includes('CA-NEW-RO-01:t10'));
  const cv=c.conversations.find(v=>v.id===q.conversationId),bb=p.proposals[0].items.map(item=>({target:cv.targets.find(t=>t.B[0]===item.contribution_id).key,participant:item.author,conversationId:cv.id,analysis:item.analysis,verdictCorrect:true,reference:'NEVER SEND'})),qq=structuredClone(bb);
  qq.forEach((v,i)=>v.analysis=p.proposals[1].items[i].analysis);const gg={conversationId:cv.id,reply:p.proposals[2].raw_analysis_json,review:'NEVER SEND'};
  assert.deepEqual(payloadFor({...cv,references:['NEVER SEND'],score:1},bb,qq,gg),p);
 }
});
test('all proposal text hashes match original complete saved outputs, not parsed/favorable snippets',()=>{
 const bindings=JSON.parse(c.files['bindings.json']);assert.equal(bindings.flatMap(b=>b.sources).length,88);
 for(const q of c.manifest.requests){const p=input(q),bind=bindings.find(b=>b.request===q.id);
  for(const s of p.proposals.slice(0,2))for(const item of s.items){const b=bind.sources.find(b=>b.neutral===s.source_id&&b.contribution.endsWith(':t'+item.contribution_id.slice(1)));assert.equal(sha(item.analysis),b.completeAnalysisSha256);}
  assert.equal(sha(p.proposals[2].raw_analysis_json),bind.sources.find(b=>b.neutral==='S3').completeRawAnalysisJSONSha256);
 }
});
test('rubrics and expression policy2 are byte-identical to base; new task and output container are declared',()=>{
 const system=c.files['system.txt'].toString();assert(system.includes('expression (policy 2; support or abstain ONLY)'));assert(system.includes('Acordul lor nu este dovadă suficientă'));
 for(const q of c.manifest.requests){const b=wire(q);assert.equal(b.model,QWEN);assert.deepEqual(Object.fromEntries(Object.keys(SETTINGS).map(k=>[k,b[k]])),SETTINGS);assert.deepEqual(b.response_format.json_schema.schema,SCHEMA);assert(!Object.keys(b).some(k=>/thinking|reasoning/u.test(k)));}
 assert.equal(JSON.stringify(SCHEMA).includes('anyOf'),false);assert.equal(JSON.stringify(SCHEMA).includes('minLength'),false);assert.equal(JSON.stringify(SCHEMA).includes('analysis'),false);
});
test('simple12 strings enforce participants/centers mechanically without inferring labels',()=>{
 assert.equal(decode(simple()).status,'all-twelve-available');assert.equal(decode(simple()).sections.length,12);
 const v=JSON.parse(simple());v.P1.clarity='   ';assert.equal(decode(JSON.stringify(v)).status,'invalid-shape');v.P1.clarity='x';v.P2.extra='x';assert.equal(decode(JSON.stringify(v)).status,'invalid-shape');
 assert.equal(decode('{"P1":{},"P1":{},"P2":{}}').status,'invalid-json');assert.equal(decode('```json\n'+simple()+'\n```').status,'invalid-json');
});
test('all real bodies fit the byte-based context guard and reserve maximum16384 output independently',()=>{
 for(const q of c.manifest.requests){assert.equal(q.body.sha256,sha(c.files[q.body.path]));assert.equal(q.inputGuard,c.files[q.body.path].length+4096);assert(q.inputGuard+16384<=262144);assert.equal(q.outputMaximum,16384);assert.equal(q.reservationMicroUSD,Math.ceil((q.inputGuard*9+16384*55)*125/10000));}
 assert.equal(c.manifest.budgetMicroUSD.priorReserved,PRIOR_CAP);assert.equal(PRIOR_CAP,2693303);assert.equal(c.manifest.budgetMicroUSD.requestedCumulativeCap,PRIOR_CAP+c.manifest.requests.reduce((n,q)=>n+q.reservationMicroUSD,0));assert.equal(c.manifest.budgetMicroUSD.retainAllReservations,true);
});
test('new explicit manifest hash+cap needed; consumed authorizations and status cannot dispatch',()=>{
 const args=['--paid-qa','--manifest-sha256='+c.manifestSha256,'--approved-cap-micro-usd='+c.manifest.budgetMicroUSD.requestedCumulativeCap];approval(args,c);
 assert.throws(()=>approval([],c));assert.throws(()=>approval([args[0],'--manifest-sha256=old-consumed',args[2]],c));assert.throws(()=>approval([args[0],args[1],'--approved-cap-micro-usd='+PRIOR_CAP],c));assert.throws(()=>approval([...args,'--retry'],c));
});
test('four mock completions execute strictly serially exactly once; no semantic success inferred',async()=>{
 let active=0,calls=0;const x=await run(async()=>{active++;assert.equal(active,1);calls++;await new Promise(r=>setTimeout(r,1));active--;return outcome();});
 assert.equal(calls,4);assert.deepEqual(x.dispatches,['01','02','03','04']);assert.equal(x.result.stopped,null);assert(x.receipts.every(r=>r.technicalComplete&&r.semanticReview.startsWith('pending')));
 assert.equal(sections(c,x.receipts).length,48);assert(presentation(c,sections(c,x.receipts)).participants.every(p=>Object.keys(p.centers).length===8));
});
test('complete invalidJSON is a recorded format failure and serial evaluation continues, without repair',async()=>{
 let n=0;const x=await run(async()=>outcome(++n===1?'not JSON':simple()));assert.equal(n,4);assert.equal(x.receipts[0].completeReply,true);assert.equal(x.receipts[0].technicalComplete,false);assert.equal(x.receipts[0].reply,'not JSON');assert.equal(x.result.stopped,null);
});
test('HTTP/schema rejection,incomplete,wrong model and unknown usage stop without retry',async()=>{
 for(const out of [{...outcome(),httpStatus:400,error:'provider-http-400'},outcome(simple(),{choices:[{finish_reason:'length',message:{content:simple()}}]}),outcome(simple(),{model:'wrong'}),outcome(simple(),{usage:{}})]){let n=0;const x=await run(async()=>{n++;return out;});assert.equal(n,1);assert(x.result.stopped);assert.equal(x.receipts.length,1);}
});
test('metering survives invalid format and credential echo without saving secret text',()=>{
 const q=c.manifest.requests[0],r=assess(outcome('invalid JSON'),q,key);assert.equal(r.usage.input,100);assert.equal(r.conservativeCostMicroUSD,64);
 const s=assess(outcome(key),q,key);assert.equal(s.transport.error,'credential-echo-withheld');assert.equal(s.rawEnvelope,null);assert.equal(s.reply,null);assert.equal(s.usage.input,100);assert.equal(s.conservativeCostMicroUSD,64);
});
test('changed request hash, exhausted budget or interruption cannot send a replacement request',async()=>{
 const changed={...c,files:{...c.files,[c.manifest.requests[0].body.path]:Buffer.from('{}')}};let sends=0;await assert.rejects(run(async()=>{sends++;return outcome();},changed));assert.equal(sends,0);
 const z=await run(async()=>{sends++;return outcome();},c,()=>true);assert.equal(sends,0);assert.equal(z.result.results.length,0);
 let n=0;const x=await run(async()=>{n++;return outcome(simple(),{usage:{prompt_tokens:9999999,completion_tokens:100}});});assert.equal(n,1);assert.equal(x.result.stopped,'budget-guard-exceeded');
});
test('advancement criteria are the four owner thresholds, with strict gain and all protections',()=>{
 assert.deepEqual(PROTOCOL.advance,{fullyRecoveredStrictlyGreaterThan:132,importantRecoveredExactly:36,unsupportedClaimsAtMost:26,completeConversationsExactly:4,allRequired:true,productAccepted:false});
 assert(Object.values(advanceGates(133,36,26,4)).every(Boolean));for(const args of [[132,36,26,4],[140,35,0,4],[140,36,27,4],[140,36,0,3]])assert(Object.values(advanceGates(...args)).some(v=>!v));
});
test('before-output review is blank: no candidate verdict,evidence,explanation or success prefilled',()=>{
 const r=reviewTemplate(c);assert.equal(r.sections.length,48);assert.equal(r.events.length,147);assert.equal(r.abstentionControls.length,105);assert.equal(r.completed,false);assert(r.sections.every(s=>s.claims===null&&s.allAssertionsInspected===null));assert(r.events.every(e=>e.status===null&&e.verdictCorrect===null));assert(r.abstentionControls.every(a=>a.status===null));
});
test('evaluator reproduces the historical global comparator without regrading:120/147,29/36,27/166',async()=>{
 // Replay historical global texts/annotations ONLY as an offline evaluator fixture.
 // These are not new merger predictions, do not enter its payload and are not saved as its results.
 const bind=JSON.parse(c.files['bindings.json']),rs=[];
 for(const q of c.manifest.requests){const b=bind.find(b=>b.request===q.id),r=JSON.parse(await readFile(b.sources.find(s=>s.neutral==='S3').receipt.path,'utf8'));rs.push({...r,request:q.id,technicalComplete:true});}
 const rows=sections(c,rs),review=reviewTemplate(c,rows,c.manifestSha256),old=JSON.parse(await readFile(resolve('output/private-evaluation/2026-11-13-postanalysis-ca-three-arm-1/offline-report-1/comparison.json'),'utf8'));
 review.completed=true;review.provenance='Offline historical evaluator fixture, not a new model result.';
 for(const s of review.sections){const cs=old.claims.filter(cl=>cl.arm==='ca-qwen'&&cl.conversationId+':'+cl.participant+':'+cl.center===s.id);s.allAssertionsInspected=true;s.claims=cs.map(cl=>({...cl}));s.note='Preserved historical QA annotations.';}
 review.events=old.events.filter(e=>e.arm==='ca-qwen').map(e=>({...e}));review.abstentionControls.forEach(a=>{a.status='unclear';a.note='No new control regrading in this evaluator fixture.';});
 const x=evaluate(c,rs,rows,review);assert.deepEqual([x.candidate.full,x.candidate.importantRecovered,x.candidate.unsupported,x.candidate.assertions],[120,29,27,166]);assert.equal(x.decision.advance,false);assert.equal(x.candidate.futureErrors,5);assert.equal(x.candidate.wrongAttribution,4);
 const bad=structuredClone(review);bad.sections[0].claims[0].text+=' repaired';assert.throws(()=>evaluate(c,rs,rows,bad));
 const skipped=structuredClone(review);skipped.sections[0].claims=[];assert.throws(()=>evaluate(c,rs,rows,skipped));
});
