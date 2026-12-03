import assert from 'node:assert/strict';
import {access,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {RUN as PAIRED,validate} from './prepare-paired-details.mjs';
import {CENTERS,VERSION} from '../../../functions/conversation.postanalysis.contract-v2.mjs';
import {reviewReflectionContract} from './review-reflection-contract.mjs';
import {assess} from './probe-paired-details.mjs';
import {assemble,alignPrompt,buildBodies,checkedRequest,verifyApproval,verifyFrozen,RUN,OLD_REPAIR,REPAIR_RULE,EXPLANATION_SCOPE,GROUPS} from './probe-clarification-roles.mjs';

const original=JSON.parse(await readFile(join(PAIRED,'request-body.json'),'utf8'));
const oldReferences=JSON.parse(await readFile(join(PAIRED,'references.json'),'utf8'));
const oldPayload=JSON.parse(original.messages[1].content),checked=await assemble(),m=checked.manifest;

test('old instruction already allows targeted questions in B; schema never described fixed P1/P2 roles',()=>{
  assert(original.messages[0].content.includes(OLD_REPAIR));
  assert(OLD_REPAIR.includes('ce face B'));
  assert(OLD_REPAIR.includes('întrebare țintită, răspuns sau autoreparare'));
  assert(!JSON.stringify(original.response_format).includes('"description"'));
  for(const c of oldPayload.cases)for(const t of c.targets)assert.equal(c.messages.find(x=>t.B.includes(x.id)).author,t.author);
});

test('only requested instruction blocks change; literal rubrics, reflection rules and field descriptions remain',()=>{
  const prompt=alignPrompt(original.messages[0].content);
  assert.equal(prompt.replace(REPAIR_RULE,OLD_REPAIR).slice(0,-('\n'+EXPLANATION_SCOPE).length),original.messages[0].content);
  assert(prompt.includes('Nu este necesar un răspuns ulterior al interlocutorului'));
  assert(prompt.includes('nici dovada că neclaritatea a fost rezolvată'));
  assert(prompt.includes('inițierea clarificării'));
  assert(prompt.includes('răspunsul care precizează'));
  assert(prompt.includes('autorepararea'));
  assert(!prompt.includes('t6'));assert(!prompt.includes('cinci minute'));assert(!prompt.includes('curând'));
  assert.throws(()=>alignPrompt('source changed'),/repair-instruction-source-changed/);
});

test('both speaker directions and existing controls keep original texts, authors, labels and per-cell schemas',()=>{
  assert.deepEqual(GROUPS,[['t6','F03'],['t7','F04'],['t8','F05']]);
  for(const [i,body]of checked.bodies.entries()) {
    const payload=JSON.parse(body.messages[1].content);
    assert.deepEqual(payload.cases.map(c=>c.targets[0].id),GROUPS[i]);
    for(const c of payload.cases)for(const t of c.targets) {
      const oldCase=oldPayload.cases.find(c=>c.targets.some(x=>x.id===t.id));
      assert.deepEqual(t,oldCase.targets.find(x=>x.id===t.id));
      assert.deepEqual(c.messages,oldCase.messages.slice(0,oldCase.messages.findIndex(x=>x.id===t.B.at(-1))+1));
      assert.deepEqual(body.response_format.json_schema.schema.properties.targets.properties[t.id],original.response_format.json_schema.schema.properties.targets.properties[t.id]);
    }
    assert.deepEqual({...body,messages:original.messages,response_format:original.response_format},original);
    assert.equal(body.response_format.json_schema.name,original.response_format.json_schema.name);
  }
  const targets=checked.bodies.flatMap(b=>JSON.parse(b.messages[1].content).cases.flatMap(c=>c.targets));
  assert.equal(targets.find(t=>t.id==='t6').author,'P1');assert.equal(targets.find(t=>t.id==='t7').author,'P2');
  assert.deepEqual(checked.refs,GROUPS.flatMap(ids=>ids.flatMap(id=>oldReferences.filter(r=>r.targetId===id))));
});

test('no request exposes later same-conversation text through another target or case',()=>{
  for(const [i,body]of checked.bodies.entries()) {
    const payload=JSON.parse(body.messages[1].content),last=6+i;
    assert.equal(new Set(payload.cases.map(c=>c.id)).size,payload.cases.length);
    assert.equal(payload.cases.filter(c=>c.id==='NEW-RO-02').length,1);
    for(const msg of oldPayload.cases[0].messages.slice(last+1)) {
      assert(!body.messages[1].content.includes(msg.id));
      for(const part of msg.parts)assert(!body.messages[1].content.includes(part.text));
    }
  }
});

test('no target expectation or reference note is sent; all outputs start as pending judgments',()=>{
  for(const body of checked.bodies)for(const ref of checked.refs)assert(!JSON.stringify(body.messages).includes(ref.note));
  assert.equal(checked.refs.length,12);
  const sheet=JSON.parse(checked.files['review-blank.json']);
  assert(sheet.cells.every(row=>Object.entries(row).every(([k,v])=>['targetId','center'].includes(k)||v===null)));
  const protocol=JSON.parse(checked.files['protocol.json']);
  assert(protocol.explanation.includes('this center only'));assert(protocol.historical.includes('Never rescore'));
});

test('independent own-center review can pass while another center is wrong or unavailable',()=>{
  const prepared={version:VERSION,source:{id:'offline-own-center',language:'ro'},targets:[{id:'x',author:'P1'}]};
  const references=CENTERS.map(dimension=>({targetId:'x',dimension,conversationId:prepared.source.id,author:'P1',language:'ro',label:'abstain'}));
  const decoded={version:VERSION,status:'complete',cells:CENTERS.map(center=>({targetId:'x',center,valid:true,value:{label:'abstain',reflection:'Test offline fără verdict despre alte centre.',missing:'Test de independență a agregării.'}}))};
  const judgments=[{targetId:'x',center:'reflection',explanationCorrect:true,explanationInLanguage:true,abstainLackReal:true,
    note:'Manually supplied fixture only: this test proves aggregation independence, not semantic correctness.'}];
  const before=reviewReflectionContract(prepared,decoded,references,judgments).rows.find(r=>r.center==='reflection');
  decoded.cells.find(r=>r.center==='repair').valid=false;
  const after=reviewReflectionContract(prepared,decoded,references,judgments).rows.find(r=>r.center==='reflection');
  assert.equal(before.integrallyCorrect,true);assert.deepEqual(before,after);
});

test('mechanical validator accepts initiation, answer, and self-repair witnesses without any future response',()=>{
  for(const [i,id]of ['t6','t7','t8'].entries()) {
    const c=checkedRequest(checked,i),targets={};
    for(const ref of c.refs)(targets[ref.targetId]??={})[ref.center]={first:{state:'missing',detail:'Lipsește primul detaliu pentru acest test.'},
      second:{state:'missing',detail:'Lipsește al doilea detaliu pentru acest test.'},decision:'abstain',explanation:'Test exclusiv offline al formatului.'};
    const a=['m0005s1','m0006s0','m0008s0'][i],b=['m0006s0','m0007s0','m0008s1'][i];
    targets[id].repair={first:{state:'present',detail:'Sensul sau interpretarea concretă de lămurit în test.',primary:a,more:[]},
      second:{state:'present',detail:['Întrebarea autorului B delimitează două sensuri.','Răspunsul autorului B precizează informația cerută.','Autorul B își corectează propria interpretare.'][i],primary:b,more:[]},
      decision:'support',explanation:'Autorul B încearcă lămurirea; testul nu presupune un răspuns viitor.'};
    assert.equal(validate(JSON.stringify({targets}),c).status,'complete');
  }
});

test('planned classes, exact budget and three-body authorization are fixed without automatic calls',()=>{
  const counts=center=>Object.fromEntries(['support','counter','abstain'].map(label=>[label,checked.refs.filter(r=>r.center===center&&r.label===label).length]));
  assert.deepEqual(counts('repair'),{support:3,counter:1,abstain:2});
  assert.deepEqual(counts('reflection'),{support:1,counter:0,abstain:5});
  assert.equal(m.requestedCalls,3);assert.equal(m.paidCalls,0);assert.equal(m.scope.independentScenarios,4);
  assert.equal(m.budgetMicroUSD.priorReserved,1083381);
  assert.equal(m.budgetMicroUSD.requestedReservation,m.requests.reduce((sum,r)=>sum+Math.ceil((r.inputGuard*10+r.outputMaximum*32)*125/10000),0));
  assert.equal(m.budgetMicroUSD.requestedCumulativeCap,1083381+m.budgetMicroUSD.requestedReservation);
  const hash='a'.repeat(64),args=['--paid-qa','--manifest-sha256='+hash,'--cap-micro-usd='+m.budgetMicroUSD.requestedCumulativeCap];
  verifyApproval(args,m,hash);assert.throws(()=>verifyApproval(args,m,'b'.repeat(64)));assert.throws(()=>verifyApproval(args.slice(0,2),m,hash));
});

test('timeouts/incomplete replies keep metering separate; no semantic judgments are manufactured',()=>{
  const c=checkedRequest(checked,0),none=assess({raw:null,httpStatus:null,error:'headers-timeout'},c,'offline-not-secret');
  assert.equal(none.validation,null);assert.equal(none.conservativeCostMicroUSD,null);
  const incomplete=assess({raw:JSON.stringify({model:m.model,usage:{prompt_tokens:10,completion_tokens:5},choices:[{finish_reason:'length',message:{content:'{}'}}]}),
    httpStatus:200,error:null},c,'offline-not-secret');
  assert.equal(incomplete.validation.status,'incomplete');assert(incomplete.validation.rows.every(r=>r.prediction===null));
  assert(incomplete.conservativeCostMicroUSD>0);
});

test('frozen plan verifies offline or refuses an already consumed batch',async()=>{
  const attempted=await access(join(RUN,'attempt.json')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});
  if(attempted)await assert.rejects(verifyFrozen(),/batch-already-attempted/);
  else {const c=await verifyFrozen();assert.deepEqual(c.manifest,m);}
});
