import assert from 'node:assert/strict';
import {access} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {RUBRICS} from '../../../functions/conversation.postanalysis.contract.mjs';
import {assemble, validate, RUN} from './prepare-paired-details.mjs';
import {assess, verifyFrozen} from './probe-paired-details.mjs';
import {verifyApproval} from './probe-reflection-full-compatible.mjs';

const c=await assemble(), m=c.manifest, request=JSON.parse(c.files['request-body.json']);
const payload=JSON.parse(request.messages[1].content);
const branch=(r,k)=>c.schema.properties.targets.properties[r.targetId].properties[r.center].properties[k].anyOf[0];
const found=(r,k,state='present')=>({state,detail:'Detaliu fictiv pentru verificarea formatului.',primary:branch(r,k).properties.primary.enum[0],more:[]});
const missing=()=>({state:'missing',detail:'Nu există detaliu relevant în testul de format.'});
function fixture() {
  const targets={};
  for (const r of c.refs) {
    const abstain=r.label==='abstain';
    (targets[r.targetId]??={})[r.center]={first:abstain?missing():found(r,'first'),
      second:abstain?missing():found(r,'second',r.label==='counter'?'refused':'present'),
      decision:r.label,explanation:'Propoziție fictivă pentru verificarea formatului.'};
  }
  return {targets};
}
const validateWire = (obj,complete=true)=>validate(JSON.stringify(obj),c,complete);

test('covers 6 diagnostic, 8 fresh and 4 control cells with fixed rubrics and no answer leakage',()=>{
  assert.deepEqual(m.scope,{centers:['repair','reflection'],targets:9,cells:18,diagnostic:6,freshNonControl:8,controls:4});
  assert.deepEqual(payload.cases[0].targets.map(t=>t.id),['t6','t7','t8']);
  assert.equal(payload.cases[0].messages.at(-1).id,'m0008');
  assert.equal(payload.cases.find(x=>x.id==='F04').messages[1].parts[0].text,'Am înțeles.');
  assert(c.refs.filter(r=>r.cohort==='control').every(r=>r.label==='abstain'));
  assert(c.refs.some(r=>r.cohort==='fresh'&&r.center==='reflection'&&r.label==='counter'));
  assert(c.refs.some(r=>r.cohort==='fresh'&&r.center==='repair'&&r.label==='counter'));
  assert(RUBRICS.slice(-2).every(r=>request.messages[0].content.includes(r)));
  for (const r of c.refs) assert(!JSON.stringify(request.messages).includes(r.note));
  assert.deepEqual(Object.keys(c.schema.properties.targets.properties.t8.properties.reflection.properties),['first','second','decision','explanation']);
  assert(!JSON.stringify(request.response_format).includes('minLength'));
});

test('all branches can validate but agreement does not prefill evidence or explanation judgments',()=>{
  const v=validateWire(fixture());
  assert.equal(v.status,'complete');
  assert.equal(v.technicallyValid,18);
  assert.equal(v.verdictAgreement,18);
  assert(v.rows.every(r=>r.firstDetailGroundedOrAbsenceAccurate===null&&r.secondDetailGroundedOrAbsenceAccurate===null&&r.explanationCorrectInRomanian===null));
});

test('rejects unguided support/counter, empty or placeholder details, and locators on absent details',()=>{
  for (const mutate of [
    x=>{x.targets.F01.repair.second=missing();},
    x=>{x.targets.F05.repair.second.state='present';},
    x=>{x.targets.F01.repair.first.detail='TODO';},
    x=>{x.targets.F02.reflection.explanation='  ';},
    x=>{x.targets.F04.reflection.first.primary='F04b';}
  ]) { const x=fixture(); mutate(x); assert.equal(validateWire(x).status,'invalid'); }
});

test('rejects future, other-case and wrong-author locators; a refused action must point into B',()=>{
  for (const mutate of [
    x=>{x.targets.t7.repair.first.primary='m0008s0';},
    x=>{x.targets.F01.repair.first.primary='F02a';},
    x=>{x.targets.F02.reflection.first.primary='F02a';},
    x=>{x.targets.F05.repair.second.primary='F05a';},
    x=>{x.targets.F05.repair.second.more=['F05b'];}
  ]) { const x=fixture(); mutate(x); assert.equal(validateWire(x).status,'invalid'); }
});

test('incomplete results are not scored; transport absence and HTTP rejection remain separate',()=>{
  const missing=assess({raw:null,error:'headers-timeout',httpStatus:null},c,'unit-not-secret');
  assert.equal(missing.validation,null);
  assert.equal(missing.conservativeCostMicroUSD,null);
  const raw='{"error":"local HTTP fixture"}';
  const error=assess({raw,error:'provider-http-400',httpStatus:400},c,'unit-not-secret');
  assert.equal(error.rawEnvelope,raw);
  assert.equal(error.validation,null);
  const v=validateWire(fixture(),false);
  assert.equal(v.status,'incomplete');
  assert(v.rows.every(r=>r.verdictAgrees===null));
});

test('only the frozen SHA and exact one-call cap pass preflight',async()=>{
  const args=['--paid-qa','--sha256='+m.requestBody.sha256,'--cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap];
  verifyApproval(args,m);
  assert.throws(()=>verifyApproval(args.slice(0,2),m),/exact-hash-and-cap/);
  const attempted=await access(join(RUN,'attempt.json')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});
  if (attempted) await assert.rejects(verifyFrozen(),/probe-already-attempted/);
  else assert.deepEqual((await verifyFrozen()).bytes,c.files['request-body.json']);
});
