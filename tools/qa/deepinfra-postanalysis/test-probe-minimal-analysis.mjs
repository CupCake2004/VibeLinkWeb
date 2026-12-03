import assert from 'node:assert/strict';
import {access,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {assemble as freeBaseline,RUN as FREE,assessFree,TARGETS} from './probe-free-explanation.mjs';
import {assemble,minimalBody,validateAnalysis,assessMinimal,verifyApproval,verifyFrozen,RUN,SCHEMA,OLD_SERIALIZATION,NEW_SERIALIZATION} from './probe-minimal-analysis.mjs';
import {sha} from './prepare-paired-details.mjs';

const base=await freeBaseline(),checked=await assemble(),m=checked.manifest;
const key='offline-not-a-real-secret',outcome=raw=>({raw,httpStatus:200,error:null,stage:'body-complete'});
const envelope=(content,finish='stop',model=m.model)=>JSON.stringify({model,choices:[{finish_reason:finish,message:{content}}],
  usage:{prompt_tokens:100,completion_tokens:40,estimated_cost:.0000228}});

test('baseline inventory pins executed bodies, raw replies and historical review without rescoring',async()=>{
  const inventory=JSON.parse(checked.files['baseline-inventory.json']);
  assert.equal(inventory.manifestSha256,'541bbbe6f6fb6396684894ffcb93db8a80dc02eb92e3340fc7de34752a09922e');
  assert.equal(inventory.recordedBaseline.behaviorClaimsInAgreement,12);assert.equal(inventory.recordedBaseline.strictlyExactQuotes,9);
  assert.equal(inventory.recordedBaseline.quotes,10);assert.equal(inventory.recordedBaseline.oneOrTwoSentenceReplies,2);
  for(const a of inventory.files)assert.equal(sha(await readFile(join(FREE,a.path))),a.sha256);
  assert(inventory.files.some(a=>a.path==='semantic-judgments.json'));
  assert(inventory.files.some(a=>a.path==='reply-02.txt'));
});

test('only serialization clause and response_format differ from each actual executed request',async()=>{
  for(const[i,q]of base.manifest.requests.entries()){
    const original=JSON.parse(await readFile(join(FREE,q.body.path),'utf8')),candidate=checked.bodies[i];
    assert.deepEqual(candidate,minimalBody(original));
    assert.deepEqual(candidate.messages[1],original.messages[1]);
    assert.equal(candidate.messages[0].content.replace(NEW_SERIALIZATION,OLD_SERIALIZATION),original.messages[0].content);
    assert(!candidate.messages[0].content.includes('nu în JSON'));
    const{response_format,...rest}=candidate;assert.deepEqual({...rest,messages:original.messages},original);
    assert(!/\b(support|counter|abstain|first|second)\b/i.test(JSON.stringify(candidate.messages)));
    for(const ref of checked.refs)assert(!JSON.stringify(candidate.messages).includes(ref.note));
  }
});

test('minimal schema is exactly one required string and closed object, without unrequested keywords',()=>{
  assert.deepEqual(SCHEMA,{type:'object',properties:{analysis:{type:'string'}},required:['analysis'],additionalProperties:false});
  for(const b of checked.bodies){
    assert.deepEqual(b.response_format.json_schema.schema,SCHEMA);assert.equal(b.response_format.type,'json_schema');
    assert(!/minLength|maxLength|anyOf|enum|description/.test(JSON.stringify(b.response_format)));
  }
});

test('generation, limits, target order, authors and exact prefix metadata stay identical',()=>{
  assert.deepEqual(m.generation,base.manifest.generation);assert.deepEqual(m.limitsMs,base.manifest.limitsMs);
  assert.deepEqual(m.requestOrder,TARGETS);assert.equal(m.requestedCalls,6);assert.equal(m.paidCalls,0);
  for(const[i,q]of m.requests.entries()){
    const old=base.manifest.requests[i];
    for(const k of ['target','author','A','B','conversation','visibleMessages','outputMaximum'])assert.deepEqual(q[k],old[k]);
    for(const k of ['model','temperature','top_p','max_tokens','n','stream'])assert.deepEqual(checked.bodies[i][k],base.bodies[i][k]);
  }
});

test('valid long analysis is decoded but never trimmed or rewritten; there is no character cap',()=>{
  const text='  Explicație în română. '.repeat(20)+'Citat: "cinci minute".\n';
  assert(text.length>160);
  const raw=JSON.stringify({analysis:text}),r=assessMinimal(outcome(envelope(raw)),m.requests[0],m.model,key);
  assert.equal(r.reply,raw);assert.equal(r.analysis,text);assert.equal(r.jsonValidation.status,'valid');assert.equal(r.usableAnalysis,true);
  assert.equal(r.semanticReview,'pending-not-automatically-scored');assert(!('prediction'in r));assert(!('verdictAgreement'in r));
});

test('absent, empty, whitespace, wrong type, extra properties, arrays and fenced/trailing JSON are rejected without repair',()=>{
  for(const raw of ['{}','{"analysis":""}','{"analysis":"  \\n\\t"}','{"analysis":1}','{"analysis":null}',
    '{"analysis":"Text.","score":1}','[]','null','"Text."','```json\n{"analysis":"Text."}\n```','{"analysis":"Text."} extra']){
    const v=validateAnalysis(raw);assert.equal(v.status,'invalid');assert.equal(v.analysis,null);
    const r=assessMinimal(outcome(envelope(raw)),m.requests[0],m.model,key);
    assert.equal(r.reply,raw);assert.equal(r.completeReply,true);assert.equal(r.usableAnalysis,false);
    assert.equal(r.semanticReview,'not-measured-no-usable-analysis');
  }
});

test('baseline capitalization error stays untouched; references are byte-identical and offline',async()=>{
  assert.deepEqual(checked.files['references.json'],base.files['references.json']);
  const reply=await readFile(join(FREE,'reply-02.txt'),'utf8');
  assert(reply.includes('"cinci minute pentru un capitol, apoi două pentru întrebări"'));
  const decoded=validateAnalysis(JSON.stringify({analysis:reply}));assert.equal(decoded.analysis,reply);
  const review=JSON.parse(await readFile(join(FREE,'semantic-judgments.json'),'utf8'));
  assert.equal(review.totals.strictlyExactQuotes,9);
});

test('incomplete generation can have valid JSON but never usable analysis; metering remains known',()=>{
  const raw=JSON.stringify({analysis:'Fragment păstrat integral.'});
  const r=assessMinimal(outcome(envelope(raw,'length')),m.requests[0],m.model,key);
  assert.equal(r.jsonValidation.status,'valid');assert.equal(r.analysis,'Fragment păstrat integral.');assert.equal(r.usableAnalysis,false);
  assert(r.conservativeCostMicroUSD>0);assert.equal(r.actualChargeUSD,null);
});

test('transport absence and HTTP error remain unavailable, not abstention or semantic failure',()=>{
  const missing=assessMinimal({raw:null,httpStatus:null,error:'headers-timeout'},m.requests[0],m.model,key);
  assert.equal(missing.jsonValidation.status,'not-measured');assert.equal(missing.analysis,null);assert.equal(missing.usableAnalysis,false);
  assert.equal(missing.conservativeCostMicroUSD,null);
  const raw=JSON.stringify({error:'offline rejection',usage:{prompt_tokens:50,completion_tokens:0}});
  const rejected=assessMinimal({raw,httpStatus:400,error:'provider-http-400'},m.requests[0],m.model,key);
  assert.equal(rejected.rawEnvelope,raw);assert.equal(rejected.analysis,null);assert(rejected.conservativeCostMicroUSD>0);
});

test('literal or nested JSON-escaped credential echoes are withheld, not emitted as analysis',()=>{
  const encoded=JSON.stringify({analysis:key}).replace(key,'\\u006f'+key.slice(1));
  for(const raw of [envelope(JSON.stringify({analysis:key})),envelope(encoded)]){
    const r=assessMinimal(outcome(raw),m.requests[0],m.model,key);
    assert.equal(r.rawEnvelope,null);assert.equal(r.reply,null);assert.equal(r.analysis,null);assert.equal(r.usableAnalysis,false);
    assert.equal(r.transport.error,'credential-echo-withheld');
  }
});

test('budget and exact authorization cover only six frozen requests; no old reservations released',()=>{
  const b=m.budgetMicroUSD;assert.equal(b.priorReserved,1103457);assert.equal(b.retainAllPreviousReservations,true);
  assert.equal(b.requestedReservation,m.requests.reduce((s,q)=>s+Math.ceil((q.inputGuard*10+q.outputMaximum*32)*125/10000),0));
  assert.equal(b.requestedCumulativeCap,b.priorReserved+b.requestedReservation);
  const hash='a'.repeat(64),args=['--paid-qa','--manifest-sha256='+hash,'--cap-micro-usd='+b.requestedCumulativeCap];
  verifyApproval(args,m,hash);assert.throws(()=>verifyApproval(args,m,'b'.repeat(64)));assert.throws(()=>verifyApproval(args.slice(0,2),m,hash));
});

test('frozen candidate verifies offline or refuses a consumed control; review fields are not prefilled',async()=>{
  const attempted=await access(join(RUN,'attempt.json')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});
  if(attempted)await assert.rejects(verifyFrozen(),/control-already-attempted/);
  else{const c=await verifyFrozen();assert.deepEqual(c.manifest,m);}
  const sheet=JSON.parse(checked.files['review-blank.json']);assert.equal(sheet.targets.length,6);
  for(const t of sheet.targets)for(const k of ['repair','reflection'])assert(Object.values(t[k]).every(v=>v===null));
});
