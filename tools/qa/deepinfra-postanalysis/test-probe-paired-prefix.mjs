import assert from 'node:assert/strict';
import {access,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {assemble as previous, validate, RUN as PRIOR} from './prepare-paired-details.mjs';
import {assemble,isolateTarget,verifyFrozen,RUN} from './probe-paired-prefix.mjs';
import {assess} from './probe-paired-details.mjs';
import {verifyApproval} from './probe-reflection-full-compatible.mjs';

const base=await previous(), original=JSON.parse(base.files['request-body.json']), oldPayload=JSON.parse(original.messages[1].content);
const checked=await assemble(), body=JSON.parse(checked.files['request-body.json']);
const json=async name=>JSON.parse(await readFile(join(PRIOR,name),'utf8'));

test('reproduces old raw validation without changing original judgments or counting absence as success',async()=>{
  const result=await json('result.json');
  assert.deepEqual(validate(JSON.parse(result.rawEnvelope).choices[0].message.content,base),result.validation);
  assert.equal(result.validation.technicallyValid,16);
  assert.equal(result.validation.verdictAgreement,15);
  assert.equal((await json('semantic-judgments.json')).length,18);
});

test('reproduces physical future exposure despite ineligible locator enums in old request',()=>{
  const group=oldPayload.cases[0], target=group.targets.find(t=>t.id==='t6');
  assert(group.messages.some(m=>m.id==='m0007'));
  assert(group.messages.some(m=>m.id==='m0008'));
  assert(!target.eligible_ids.includes('m0007'));
  assert(!JSON.stringify(original.response_format.json_schema.schema.properties.targets.properties.t6).includes('m0007'));
});

test('isolates t6, t7 and t8 prefixes offline without dropping eligible history or changing cell schemas',()=>{
  for (const [id,last] of [['t6',6],['t7',7],['t8',8]]) {
    const out=isolateTarget(original,id), payload=JSON.parse(out.messages[1].content), group=payload.cases[0];
    assert.equal(payload.cases.length,1);
    assert.deepEqual(group.targets,[oldPayload.cases[0].targets.find(t=>t.id===id)]);
    assert.deepEqual(group.messages,oldPayload.cases[0].messages.slice(0,last+1));
    assert.deepEqual(out.response_format.json_schema.schema.properties.targets.properties,
      {[id]:original.response_format.json_schema.schema.properties.targets.properties[id]});
    assert.deepEqual(out.response_format.json_schema.schema.properties.targets.required,[id]);
    assert.deepEqual({...out,messages:original.messages,response_format:original.response_format},original);
    assert.equal(out.messages[0].content,original.messages[0].content);
    for (const excluded of oldPayload.cases[0].messages.slice(last+1)) {
      assert(!out.messages[1].content.includes(excluded.id));
      for (const p of excluded.parts) assert(!out.messages[1].content.includes(p.text));
    }
  }
});

test('prevents future content hidden by another target or duplicate IDs and rejects noncausal eligibility',()=>{
  for (const mutate of [
    x=>{const p=JSON.parse(x.messages[1].content);p.cases[0].targets[0].eligible_ids.push('m0007');x.messages[1].content=JSON.stringify(p);},
    x=>{const p=JSON.parse(x.messages[1].content);p.cases[0].messages[0].id='m0001';x.messages[1].content=JSON.stringify(p);},
    x=>{const p=JSON.parse(x.messages[1].content);p.cases[0].targets[0].B=['absent'];x.messages[1].content=JSON.stringify(p);}
  ]) {
    const x=structuredClone(original);mutate(x);assert.throws(()=>isolateTarget(x,'t6'));
  }
  assert.throws(()=>isolateTarget(original,'unknown'));
});

test('schema permits concrete first/second details, same-turn reflection and explicit refusal; witnesses stay offline',()=>{
  const examples={
    t7:{repair:{first:{state:'present',detail:'Cinci minute pentru explicație sau pentru întreaga întâlnire?',primary:'m0006s0',more:[]},
      second:{state:'present',detail:'Cinci minute pe capitol și două pentru întrebări; pot urma alte runde.',primary:'m0007s0',more:['m0007s1']},
      decision:'support',explanation:'Cele cinci minute sunt pe capitol, nu limita întregii întâlniri.'}},
    t8:{reflection:{first:{state:'present',detail:'P1 credea că întreaga întâlnire durează cinci minute.',primary:'m0008s0',more:[]},
      second:{state:'present',detail:'P1 spune că înțelege structura în runde și o consideră mai utilă.',primary:'m0008s1',more:['m0007s0','m0007s1']},
      decision:'support',explanation:'P1 renunță la interpretarea de cinci minute în total și înțelege structura în runde.'}},
    F05:{repair:{first:{state:'present',detail:'Nu este stabilit dacă «curând» înseamnă azi sau săptămâna asta.',primary:'F05a',more:[]},
      second:{state:'refused',detail:'P2 refuză explicit să precizeze termenul.',primary:'F05b',more:[]},
      decision:'counter',explanation:'P2 refuză să delimiteze «curând» între azi și săptămâna asta.'}}
  };
  const result={targets:Object.fromEntries(base.refs.map(r=>[r.targetId,{}]))};
  for (const r of base.refs) result.targets[r.targetId][r.center]={first:{state:'missing',detail:'Lipsește primul detaliu în acest test de format.'},
    second:{state:'missing',detail:'Lipsește al doilea detaliu în acest test de format.'},decision:'abstain',explanation:'Test offline al structurii, fără predicție semantică.'};
  for (const [id,cells] of Object.entries(examples)) Object.assign(result.targets[id],cells);
  const v=validate(JSON.stringify(result),base);
  assert.equal(v.status,'complete');
  assert(!body.messages[0].content.includes(examples.t8.reflection.first.detail));
});

test('one t6 request, frozen reference rows, unchanged generation, blank relecture and exact budget arithmetic',async()=>{
  const m=checked.manifest, p=JSON.parse(body.messages[1].content);
  assert.equal(m.requestedCalls,1);assert.equal(m.scope.cells,2);assert.equal(m.paidCalls,0);
  assert.equal(p.cases.length,1);assert.deepEqual(p.cases[0].targets.map(t=>t.id),['t6']);
  assert.deepEqual(checked.refs,base.refs.filter(r=>r.targetId==='t6'));
  assert.equal(body.max_tokens,original.max_tokens);
  assert.equal(body.response_format.json_schema.name,original.response_format.json_schema.name);
  assert(!JSON.stringify(body).includes('minLength'));
  const b=m.budgetMicroUSD;
  assert.equal(b.priorReserved,1079358);
  assert.equal(b.requestedReservation,Math.ceil((m.inputGuard*10+m.outputMaximum*32)*125/10000));
  assert.equal(b.requestedCumulativeCap,b.priorReserved+b.requestedReservation);
  assert(JSON.parse(checked.files['review-blank.json']).cells.every(r=>Object.entries(r).every(([k,v])=>['targetId','center'].includes(k)||v===null)));
  const args=['--paid-qa','--sha256='+m.requestBody.sha256,'--cap-micro-usd='+b.requestedCumulativeCap];
  verifyApproval(args,m);assert.throws(()=>verifyApproval(args.slice(0,2),m));
  assert.throws(()=>verifyApproval([...args.slice(0,2),'--cap-micro-usd=1079358'],m));
  assert.throws(()=>verifyApproval([args[0],'--sha256='+ '0'.repeat(64),args[2]],m));
  const attempted=await access(join(RUN,'attempt.json')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});
  if(attempted)await assert.rejects(verifyFrozen(),/probe-already-attempted/);
  else {const frozen=await verifyFrozen();assert.deepEqual(frozen.bytes,checked.files['request-body.json']);}
});

test('free strings remain locally checked; temporal enums do not validate semantics or explanation truth',()=>{
  const targets={t6:{repair:{first:{state:'missing',detail:'Lipsește detaliul.'},second:{state:'missing',detail:'Lipsește detaliul.'},decision:'abstain',explanation:'Text generic de test.'},
    reflection:{first:{state:'missing',detail:'Lipsește detaliul.'},second:{state:'missing',detail:'Lipsește detaliul.'},decision:'abstain',explanation:'Text generic de test.'}}};
  assert.equal(validate(JSON.stringify({targets}),checked).technicallyValid,2);
  targets.t6.repair.explanation='P2 a explicat deja durata, text arbitrar neverificat semantic de validator.';
  assert.equal(validate(JSON.stringify({targets}),checked).technicallyValid,2);
  targets.t6.repair.explanation='   ';
  assert.equal(validate(JSON.stringify({targets}),checked).technicallyValid,1);
  const missing=assess({raw:null,error:'headers-timeout',httpStatus:null},checked,'unit-not-secret');
  assert.equal(missing.validation,null);assert.equal(missing.conservativeCostMicroUSD,null);
});
