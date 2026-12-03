import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {sha} from './prepare-paired-details.mjs';
import {SEMANTIC} from './full-eight-presentation.mjs';
import {ARMS,LLAMA,QWEN,CA_SCHEMA,caBody,baseInput,parseCA,parseUniqueJSON,decode} from './ca-comparison-contract.mjs';
import {newFixtures,KNOWN} from './ca-comparison-fixtures.mjs';
import {assemble,reserve,assess,execute,approval,PRIOR_CAP,pretty} from './probe-ca-comparison.mjs';
import {records,presentation,blankReview,evaluate} from './ca-comparison-review.mjs';

const prepared=assemble();
const fixture=()=>Object.fromEntries(['P1','P2'].map(p=>[p,Object.fromEntries(SEMANTIC.map(c=>[c,p+' '+c+' — text original „Luna”.']))]));
const envelope=(model,reply,extra={})=>({raw:JSON.stringify({model,choices:[{message:{content:reply},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:100,estimated_cost:.000065},...extra}),httpStatus:200,error:null,stage:'complete',timing:{elapsedMs:10}});

test('fixed cohorts, all initial contributions, six references each, expression policy2',async()=>{
 const c=await prepared;assert.equal(c.conversations.length,4);assert.equal(c.conversations.filter(c=>c.cohort==='known').length,2);assert.equal(c.conversations.filter(c=>c.language==='ro').length,2);
 assert.equal(c.references.length,252);assert.equal(c.conversations.reduce((n,c)=>n+c.messages.length,0),42);assert.equal(c.manifest.requests.length,32);assert.equal(c.baseline.length,18);
 for(const conv of c.conversations){assert.equal(conv.messages.length,conv.targets.length);assert.deepEqual(conv.targets[0].A,[]);assert.equal(c.references.filter(r=>r.conversationId===conv.id).length,conv.messages.length*6);}
 assert(c.references.every(r=>r.center!=='expression'||r.label!=='counter'));assert(c.files['overlap-check.json']);
});
test('known base is byte-identical to18 actually executed requests, not terminal variant',async()=>{
 const c=await prepared,template=JSON.parse(c.files['request-05.json']),task=c.files['base-task.txt'].toString('utf8');
 assert.equal(template.model,LLAMA);assert.equal(template.max_tokens,2304);
 for(const b of c.baseline){const conv=c.conversations.find(x=>x.id===b.conversationId),t=conv.targets.find(t=>t.key===b.target),bytes=await readFile(join(b.source.directory,'request-'+b.source.request+'.json'));
  const rebuilt={...template,messages:[template.messages[0],{role:'user',content:baseInput(conv,t,task)}]};assert.deepEqual(Buffer.from(JSON.stringify(rebuilt)),bytes);assert.equal(sha(bytes),b.source.requestSha256);
 }
 assert.equal(KNOWN.length,2);assert(!c.files['base-system.txt'].toString().includes('BLOC_TERMINAL'));
});
test('each new base gets its original eligible prefix only; no output or reference input',async()=>{
 const c=await prepared;
 for(const q of c.manifest.requests.filter(q=>q.arm==='base')){const conv=c.conversations.find(c=>c.id===q.conversationId),t=conv.targets.find(t=>t.key===q.target),b=JSON.parse(c.files[q.body.path]),u=b.messages[1].content;
  assert.deepEqual(q.visibleMessages,conv.messages.slice(0,t.ordinal+1).map(m=>m.id));assert(u.includes('Autorul contribuției B: '+t.author));
  for(const m of conv.messages.slice(t.ordinal+1))assert(!u.includes(m.parts[0].text));assert(!u.includes('referenceBoundary'));assert(!u.includes('rationale'));
 }
});
test('candidate messages/schema identical between models; six literal definitions unchanged',async()=>{
 const c=await prepared;
 for(const conv of c.conversations){const qs=c.manifest.requests.filter(q=>q.conversationId===conv.id&&q.arm!=='base'),a=JSON.parse(c.files[qs[0].body.path]),b=JSON.parse(c.files[qs[1].body.path]);
  assert.deepEqual(a.messages,b.messages);assert.deepEqual(a.response_format,b.response_format);assert.equal(a.max_tokens,16384);assert.equal(b.max_tokens,16384);
  assert.equal(a.messages[0].content.split('\n').slice(2).join('\n'),c.files['base-system.txt'].toString().split('\n').slice(2).join('\n'));
  for(const m of conv.messages)for(const p of m.parts)assert(a.messages[1].content.includes('['+p.id+'] '+p.text));
  for(const x of [a,b])assert(!Object.keys(x).some(k=>/thinking/u.test(k)));
 }
});
test('references and evaluations cannot change any candidate body',async()=>{
 const c=await prepared,template=JSON.parse(c.files['request-05.json']),conv=structuredClone(c.conversations[2]),before=caBody(template,conv,'ca-llama');
 conv.references=[{label:'counter',expected:'fabricated sentinel'}];conv.predictions=['not to be sent'];assert.deepEqual(caBody(template,conv,'ca-llama'),before);
});
test('compact12 strings: exact preservation, closed objects, missing/type/empty rejection',()=>{
 const v=fixture(),wire=JSON.stringify(v),p=parseCA(wire);assert.equal(p.status,'all-twelve-available');assert.equal(p.sections.length,12);
 for(const s of p.sections)assert.equal(s.text,v[s.participant][s.center]);
 for(const value of [null,[],{}, {...v,extra:'x'}, {...v,P1:{...v.P1,other:'x'}}, {...v,P2:{...v.P2,repair:4}}, {...v,P2:{...v.P2,repair:' \n '}}])assert.notEqual(parseCA(JSON.stringify(value)).status,'all-twelve-available');
 assert.equal(CA_SCHEMA.properties.P1.additionalProperties,false);assert(!JSON.stringify(CA_SCHEMA).includes('anyOf'));assert(!JSON.stringify(CA_SCHEMA).includes('minLength'));
});
test('duplicate JSON keys, escaped duplicate keys, extra prose and truncation rejected without repair',()=>{
 for(const s of ['{"P1":{},"P1":{}}','{"P1":{},"P\\u0031":{}}','{"x":{"a":"b","a":"c"}}','{} trailing','{"P1":'])assert.throws(()=>parseUniqueJSON(s));
 assert.deepEqual(parseUniqueJSON('{"x":"quoted \\"P1\\": and \\u0219","z":[1,null,true]}'),{x:'quoted "P1": and ș',z:[1,null,true]});
});
test('center names inside quotes cannot change participant/center JSON attribution',()=>{
 const v=fixture();v.P1.clarity='Citat: „P2: Reflecție:”. Nu este un titlu nou.\nAscultare este aici un cuvânt în explicație.';
 const p=parseCA(JSON.stringify(v));assert.equal(p.status,'all-twelve-available');assert.equal(p.sections.find(s=>s.participant==='P1'&&s.center==='clarity').text,v.P1.clarity);
});
test('eligible causal reference evidence contains B and never future; structural arithmetic matches',async()=>{
 const c=await prepared;
 for(const r of c.references){if(r.label!=='abstain'){assert(r.evidence.some(e=>e.id==='m'+r.targetId.slice(1)));for(const e of r.evidence)assert(r.eligibleIds.includes(e.id));}}
 assert.equal(c.structural.length,8);for(const s of c.structural){assert(s.independentArithmeticAgreement);assert.equal(s.productScoresEnabled,false);assert.equal(s.interpretationAccepted,false);}
 const f=newFixtures();assert.equal(f.conversations[0].family===f.conversations[1].family,false);
});
test('input/output sizing, balanced CA order, exact budget entire ledger retained',async()=>{
 const c=await prepared,m=c.manifest;assert.equal(m.budgetMicroUSD.priorReserved,PRIOR_CAP);assert.equal(PRIOR_CAP,2249964);
 assert.equal(m.budgetMicroUSD.requestedReservation,m.requests.reduce((n,q)=>n+q.reservationMicroUSD,0));assert.equal(m.budgetMicroUSD.requestedCumulativeCap,PRIOR_CAP+m.budgetMicroUSD.requestedReservation);
 assert.equal(m.requests.filter(q=>q.arm==='ca-llama').length,4);assert.equal(m.requests.filter(q=>q.arm==='base').length,24);
 const firsts=c.conversations.map(conv=>m.requests.filter(q=>q.conversationId===conv.id&&q.arm!=='base')[0].arm);assert.equal(firsts.filter(a=>a==='ca-llama').length,2);
 for(const q of m.requests){assert.equal(q.inputGuard,q.body.bytes+4096);assert.equal(q.body.sha256,sha(c.files[q.body.path]));assert.equal(q.reservationMicroUSD,reserve(q.model,q.inputGuard,q.outputMaximum));}
});
test('actual approval binds manifest hash and exact cumulative cap; no vague or stale approval',async()=>{
 const c=await prepared,h=sha(pretty(c.manifest)),args=['--paid-qa','--manifest-sha256='+h,'--approved-cap-micro-usd='+c.manifest.budgetMicroUSD.requestedCumulativeCap];
 assert.doesNotThrow(()=>approval(args,c.manifest,h));assert.throws(()=>approval(args.slice(0,1),c.manifest,h));assert.throws(()=>approval(args,c.manifest,'different'));
});
test('Qwen metering uses its own tariff; known usage survives HTTP rejection',()=>{
 const q={model:QWEN,inputGuard:1000,outputMaximum:1000,reservationMicroUSD:10000},r=assess(envelope(QWEN,'{}'),q,'not-a-real-key');assert.equal(r.conservativeCostMicroUSD,65);
 const bad=envelope(QWEN,'{}');bad.error='http-status-400';bad.httpStatus=400;const rejected=assess(bad,q,'not-a-real-key');assert.equal(rejected.usage.output,100);assert.equal(rejected.providerEstimatedCostUSD,.000065);assert.equal(rejected.completeReply,false);
});
test('32 serial mocks, no retry; format-invalid complete response continues; partial preserved',async()=>{
 const c=await prepared;let active=0,max=0,calls=0;const saved=[],context={...c,manifestSha:sha(pretty(c.manifest))};
 const result=await execute(context,'not-a-real-key',{deadline:Infinity,saveAttempt:async()=>{},saveResult:async r=>saved.push(r),send:async bytes=>{
  active++;max=Math.max(max,active);calls++;const b=JSON.parse(bytes),reply=calls===1?'{}':b.max_tokens===2304?JSON.stringify({analysis:'Claritate: text.\nContinuitate: text.\nAscultare: text.\nExprimare: text.\nClarificare: text.\nReflecție: text.'}):JSON.stringify(fixture());active--;return envelope(b.model,reply);
 }});
 assert.equal(calls,32);assert.equal(max,1);assert.equal(result.stopped,null);assert.equal(saved[0].decoded.status,'invalid-shape');
 const rows=records(c,result.results),view=presentation(c,rows);assert.equal(rows.length,348);assert.equal(view.participants.length,24);for(const p of view.participants)assert.equal(Object.keys(p.centers).length,8);
 const blank=blankReview(context,rows);assert(blank.sections.every(s=>s.claims===null));assert.equal(blank.completed,false);assert.throws(()=>evaluate(context,rows,blank));
});
test('transport, model mismatch, unknown usage, incomplete reply or oversized usage stops once',async()=>{
 const c=await prepared,q=c.manifest.requests[0];
 for(const outcome of [{raw:null,error:'header-timeout',stage:'headers'},envelope('wrong-model','{}'),envelope(q.model,'{}',{usage:undefined}),envelope(q.model,'{}',{choices:[{message:{content:'{'},finish_reason:'length'}]}),envelope(q.model,'{}',{usage:{prompt_tokens:q.inputGuard+1,completion_tokens:1}})]){
  let calls=0;const r=await execute({...c,manifestSha:'test'},'not-a-real-key',{deadline:Infinity,saveAttempt:async()=>{},saveResult:async()=>{},send:async()=>{calls++;return outcome;}});assert.equal(calls,1);assert(r.stopped);
 }
});
test('manifest body hash mutation rejects before dispatch; no secret access or network',async()=>{
 const c=await prepared,files={...c.files},q=c.manifest.requests[0];files[q.body.path]=Buffer.from('{}');let calls=0;
 await assert.rejects(execute({...c,files},'not-a-real-key',{deadline:Infinity,saveAttempt:async()=>{},saveResult:async()=>{},send:async()=>{calls++;}}));assert.equal(calls,0);
});
test('complete report cannot treat omitted events as recovery, repair quotes, or skip nonempty sections',async()=>{
 const c=await prepared,context={...c,manifestSha:sha(pretty(c.manifest))},mock=await execute(context,'not-a-real-key',{deadline:Infinity,saveAttempt:async()=>{},saveResult:async()=>{},send:async bytes=>{
  const b=JSON.parse(bytes);return envelope(b.model,b.max_tokens===2304?JSON.stringify({analysis:'Claritate: text.\nContinuitate: text.\nAscultare: text.\nExprimare: text.\nClarificare: text.\nReflecție: text.'}):JSON.stringify(fixture()));
 }}),rows=records(context,mock.results),review=blankReview(context,rows);
 review.completed=true;
 for(const s of review.sections){const r=rows.find(r=>r.id===s.id);s.allAssertionsInspected=true;s.claims=r.text===null?[]:[{id:s.id+':test-claim',start:0,end:r.text.length,text:r.text,kind:'absence',polarity:'abstain',messageIds:[],referenceDisputeIds:[],correct:true,explanationCorrect:true,evidenceRelevant:true,evidenceSufficient:true,actorAndSourceCorrect:true,futureKnowledge:false,contradiction:false,detailLost:false,duplicateOf:null,note:'Synthetic test judgment, never a real semantic review.'}];}
 for(const e of review.events){const ref=c.events.find(r=>r.id===e.id),available=rows.some(r=>r.arm===e.arm&&r.conversationId===ref.conversationId&&r.participant===ref.participant&&r.center===ref.center&&r.text!==null&&(!r.target||r.target===ref.targetKey));e.status=available?'omitted':'unavailable';e.note='Synthetic omission for report unit test.';}
 for(const s of review.sequences){s.status='omitted';s.note='Synthetic sequence omission.';}
 const report=evaluate(context,rows,review);assert(report.decisions.every(d=>!d.advance));assert(report.events.every(e=>e.status!=='recovered'));assert.equal(report.participants.length,24);
 const broken=structuredClone(review),one=broken.sections.find(s=>s.claims.length);one.claims[0].text='Rewritten claim';assert.throws(()=>evaluate(context,rows,broken));
 one.claims=[];assert.throws(()=>evaluate(context,rows,broken));
 const promoted=structuredClone(review),event=promoted.events.find(e=>e.status==='omitted');event.status='recovered';event.meaningMatches=true;event.verdictCorrect=true;event.explanationCorrect=true;event.evidenceSufficient=true;event.actorAndSourceCorrect=true;
 assert.throws(()=>evaluate(context,rows,promoted));
});
