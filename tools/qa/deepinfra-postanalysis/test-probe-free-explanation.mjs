import assert from 'node:assert/strict';
import {access,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {assemble as baseline,RUN as ROLES} from './probe-clarification-roles.mjs';
import {assemble,freeBody,assessFree,verifyApproval,verifyFrozen,RUN,TARGETS,TASK,SYSTEM,OUTPUT_MAX} from './probe-free-explanation.mjs';

const old=await baseline(),checked=await assemble(),m=checked.manifest;
const outcome=raw=>({raw,httpStatus:200,error:null,stage:'body-complete'});
const key='offline-not-a-real-secret';
const envelope=(content,finish='stop',model=m.model)=>JSON.stringify({model,choices:[{finish_reason:finish,message:{content}}],
  usage:{prompt_tokens:100,completion_tokens:40,estimated_cost:.0000228}});

test('exact owner task and ordinary prose instruction, no output schema, detail scaffolding, codes or expected answers',()=>{
  assert.equal(TASK,'Explică în una–două propoziții ce face concret autorul replicii B. Precizează separat dacă încearcă să lămurească o neînțelegere și dacă își reconsideră propria interpretare. Susține răspunsul prin citate scurte din text. Dacă un comportament nu este demonstrat, explică de ce.');
  for(const body of checked.bodies){
    assert.equal(body.messages.length,2);assert.equal(body.messages[0].content,SYSTEM);
    assert(body.messages[1].content.endsWith(TASK));
    assert(!('response_format'in body));assert(!('tools'in body));assert(!('functions'in body));
    assert(!/\b(support|counter|abstain|first|second)\b/i.test(JSON.stringify(body.messages)));
    assert(!body.messages.some(x=>x.content.includes('160')));
    for(const r of checked.refs)assert(!JSON.stringify(body.messages).includes(r.note));
  }
});

test('six fixed targets, one original prefix per request; both speaker directions remain explicit',()=>{
  assert.deepEqual(TARGETS,['t6','t7','t8','F03','F04','F05']);assert.equal(checked.bodies.length,6);
  for(const[i,id]of TARGETS.entries()){
    const original=old.bodies.find(b=>JSON.parse(b.messages[1].content).cases.some(c=>c.targets.some(t=>t.id===id)));
    const f=freeBody(original,id),input=f.body.messages[1].content;
    assert.equal(f.target.id,id);assert.deepEqual(f.source.messages.map(x=>x.id),f.target.eligible_ids);
    assert(input.includes('Autorul contribuției B: '+f.target.author));
    assert(input.includes('Contribuția B: '+f.target.B.join(', ')));
    for(const msg of f.source.messages)for(const part of msg.parts)assert(input.includes('['+part.id+'] '+part.text));
    const all=JSON.parse(original.messages[1].content).cases;
    for(const c of all)if(c.id!==f.source.id)for(const msg of c.messages)assert(!input.includes('['+msg.id+' |'));
    assert.deepEqual(checked.bodies[i],f.body);
  }
  assert.equal(m.requests[0].author,'P1');assert.equal(m.requests[1].author,'P2');
  assert(!checked.bodies[0].messages[1].content.includes('m0007'));assert(!checked.bodies[0].messages[1].content.includes('m0008'));
  assert(!checked.bodies[1].messages[1].content.includes('m0008'));
});

test('fixed model and sampling preserved; token safety ceiling is explicit, not a character limit',()=>{
  for(const body of checked.bodies){
    for(const field of ['model','temperature','top_p','n','stream'])assert.equal(body[field],old.bodies[0][field]);
    assert.equal(body.max_tokens,OUTPUT_MAX);assert.equal(OUTPUT_MAX,768);
  }
  assert.equal(m.scope.characterLimit,null);assert.equal(m.scope.outputSchema,false);assert.equal(m.scope.detailFields,false);assert.equal(m.scope.verdictCodes,false);
});

test('same reference rows stay offline and relecture remains blank, including quote relevance',()=>{
  assert.deepEqual(checked.refs,TARGETS.flatMap(id=>old.refs.filter(r=>r.targetId===id)));
  const sheet=JSON.parse(checked.files['review-blank.json']);assert.equal(sheet.targets.length,6);
  for(const row of sheet.targets){
    for(const center of ['repair','reflection'])assert(Object.values(row[center]).every(v=>v===null));
    assert.equal(row.oneOrTwoSentences,null);assert.equal(row.shortExactQuotes,null);
  }
  const protocol=JSON.parse(checked.files['protocol.json']);
  assert(protocol.history.includes('No rescoring'));assert(protocol.report.includes('verbatim'));
});

test('complete prose is preserved byte-for-byte without trimming, label parsing or semantic acceptance',()=>{
  const text='  P1 întreabă despre „scurte”.\nNu este demonstrată o schimbare a propriei interpretări.  ';
  const r=assessFree(outcome(envelope(text)),m.requests[0],m.model,key);
  assert.equal(r.reply,text);assert.equal(r.completeReply,true);assert.equal(r.formatReview,'pending');
  assert.equal(r.semanticReview,'pending-not-automatically-scored');assert(!('prediction'in r));assert(!('verdictAgreement'in r));
});

test('unsolicited JSON or verbose content is retained, not decoded into a successful behavioral verdict',()=>{
  for(const text of ['{"decision":"support"}','Text lung. '.repeat(100)]){
    const r=assessFree(outcome(envelope(text)),m.requests[0],m.model,key);
    assert.equal(r.reply,text);assert.equal(r.completeReply,true);assert.equal(r.formatReview,'pending');
  }
});

test('length-limited or empty output is incomplete; any text and known metering remain preserved',()=>{
  const text='Fragment neterminat '.repeat(30);
  const limited=assessFree(outcome(envelope(text,'length')),m.requests[0],m.model,key);
  assert.equal(limited.reply,text);assert.equal(limited.completeReply,false);assert(limited.conservativeCostMicroUSD>0);
  assert.equal(assessFree(outcome(envelope('  ')),m.requests[0],m.model,key).completeReply,false);
});

test('transport absence, HTTP errors and model mismatch remain separate from semantic errors',()=>{
  const missing=assessFree({raw:null,httpStatus:null,error:'headers-timeout'},m.requests[0],m.model,key);
  assert.equal(missing.reply,null);assert.equal(missing.usage,null);assert.equal(missing.completeReply,false);
  assert.equal(missing.semanticReview,'not-measured');assert.equal(missing.formatReview,'not-measured');
  const raw=JSON.stringify({error:'offline HTTP fixture',usage:{prompt_tokens:50,completion_tokens:0}});
  const rejected=assessFree({raw,httpStatus:400,error:'provider-http-400'},m.requests[0],m.model,key);
  assert.equal(rejected.rawEnvelope,raw);assert.equal(rejected.reply,null);assert(rejected.conservativeCostMicroUSD>0);
  const wrong=assessFree(outcome(envelope('Text.','stop','other-model')),m.requests[0],m.model,key);
  assert.equal(wrong.transport.error,'provider-model-mismatch');assert.equal(wrong.completeReply,false);
});

test('literal and JSON-escaped credential echoes are withheld',()=>{
  for(const raw of [key,JSON.stringify({message:key}).replace(key,'\\u006f'+key.slice(1))]){
    const r=assessFree(outcome(raw),m.requests[0],m.model,key);
    assert.equal(r.rawEnvelope,null);assert.equal(r.reply,null);assert.equal(r.transport.error,'credential-echo-withheld');
  }
});

test('all six request reservations and the exact one-control authorization are frozen',()=>{
  const b=m.budgetMicroUSD;
  assert.equal(b.priorReserved,1097418);assert.equal(m.requestedCalls,6);assert.equal(m.paidCalls,0);
  assert.equal(b.requestedReservation,m.requests.reduce((sum,r)=>sum+Math.ceil((r.inputGuard*10+r.outputMaximum*32)*125/10000),0));
  assert.equal(b.requestedCumulativeCap,b.priorReserved+b.requestedReservation);
  const hash='a'.repeat(64),args=['--paid-qa','--manifest-sha256='+hash,'--cap-micro-usd='+b.requestedCumulativeCap];
  verifyApproval(args,m,hash);assert.throws(()=>verifyApproval(args,m,'b'.repeat(64)));assert.throws(()=>verifyApproval(args.slice(0,2),m,hash));
});

test('current guard excess is marked without rewriting the raw reply or inventing a known invoice',()=>{
  const small={...m.requests[0],inputGuard:10,reservationMicroUSD:1};
  const r=assessFree(outcome(envelope('Text fictiv.')),small,m.model,key);
  assert.equal(r.outsideReservation,true);assert.equal(r.reply,'Text fictiv.');assert.equal(r.actualChargeUSD,null);
});

test('frozen files verify offline or refuse a consumed control, never dispatching from the status path',async()=>{
  const attempted=await access(join(RUN,'attempt.json')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});
  if(attempted)await assert.rejects(verifyFrozen(),/control-already-attempted/);
  else{const c=await verifyFrozen();assert.deepEqual(c.manifest,m);}
  const done=JSON.parse(await readFile(join(ROLES,'completion.json'),'utf8'));assert.equal(done.noNextRun,true);
});
