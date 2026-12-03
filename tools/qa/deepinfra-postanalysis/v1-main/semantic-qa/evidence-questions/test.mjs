import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareDirect,hash} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {candidateRequest} from '../adapter.mjs';
import {HOLDOUT} from '../../semantic-holdout.mjs';
import {buildQuestionCandidate,decodeObservationReply,SYSTEM} from './candidate.mjs';
import {CONTROLS,materializeControl} from './controls.mjs';

const readPrefix=text=>JSON.parse(text.split('Prefixul conversației (date JSON):\n')[1]);
const planFor=i=>prepareDirect(materializeControl(CONTROLS[i]));
const holdoutTexts=new Set(HOLDOUT.cases.flatMap(x=>x.rows.map(([text])=>text)));

test('only the two prompt messages change; base schema, model, sampling, decoder and formulas are reused',()=>{
 for(const [i] of CONTROLS.entries()){
  const plan=planFor(i);
  for(const [j,t] of plan.targets.entries()){
   const before=candidateRequest(plan.requests[j]).body,{body,sha256}=buildQuestionCandidate(plan,t.id);
   assert.deepEqual({...body,messages:before.messages},before);
   assert.notDeepEqual(body.messages,before.messages);
   assert.equal(sha256,hash(body));
   assert.equal(body.messages[0].content,SYSTEM);
  }
 }
});

test('only ordered eligible message IDs are offered; no part IDs, labels, or future; both parts of B survive',()=>{
 for(const [i,control] of CONTROLS.entries()){
  assert(!HOLDOUT.cases.some(x=>x.id===control.id));
  for(const text of control.lines.flat())assert(!holdoutTexts.has(text));
  const plan=planFor(i);
  for(const t of plan.targets){
   const {body}=buildQuestionCandidate(plan,t.id),u=body.messages[1].content,prefix=readPrefix(u);
   assert.deepEqual(prefix.map(x=>x.id),t.eligibleIds);
   assert(u.includes(`ID-uri de mesaj eligibile: ${t.eligibleIds.join(', ')}\n`));
   assert(!u.includes('part-hidden-'));
   assert(!u.includes('verdict'));
   assert.deepEqual(prefix,t.prefix.map(m=>({id:m.id,autor:m.author,rol:t.A.includes(m.id)?'A':t.B.includes(m.id)?'B':'istoric',
    text:m.parts.map(p=>p.text).join('\n')})));
  }
 }
 const p=planFor(0);
 assert(readPrefix(buildQuestionCandidate(p,'t1').body.messages[1].content)[1].text.includes('\nI will mount'));
 const first=buildQuestionCandidate(planFor(4),'t0').body.messages[1].content;
 assert(first.includes('absentă — contribuție inițială'));
 assert(!first.includes('lift')); // neither future message reaches t0
});

function mockReply(expected){
 return JSON.stringify({observations:Object.fromEntries(SEMANTIC.map(center=>{
  const x=expected[center]??{verdict:'abstain',ids:[]};
  return [center,{verdict:x.verdict,messageIds:x.ids,justification:'Răspuns-martor de format, nu o relectură semantică.',
   ...(center==='expression'?{abstainReason:x.abstainReason??'none'}:{})}];
 }))});
}

test('the frozen contract can express every control, including A₀, ordinary abstention and opposite ownership',()=>{
 for(const [i,control] of CONTROLS.entries()){
  const p=planFor(i);
  for(const [id,expected] of Object.entries(control.targets)){
   const r=decodeObservationReply(p,p.targets.find(t=>t.id===id),mockReply(expected));
   assert.equal(r.schemaValid,true);
   for(const [center,x] of Object.entries(expected)){
    const row=r.cells.find(c=>c.center===center);
    assert.equal(row.status,'mechanically-valid',control.id+':'+id+':'+center);
    assert.equal(row.shadowOutcome,x.verdict);
    assert.equal(row.shadowAbstainReason,x.abstainReason??null);
    if(x.verdict==='support'||x.verdict==='counter'||x.abstainReason)assert.equal(row.withoutSemanticApproval,'inconclusive');
   }
  }
 }
 assert.equal(CONTROLS[2].lines[1],CONTROLS[3].lines[1]);
});

test('the same decoder rejects fabricated part/future IDs and does not upgrade generic abstention',()=>{
 const p=planFor(4),t=p.targets[1];
 for(const wrong of ['part-hidden-1-0','m2']){
  const r=decodeObservationReply(p,t,mockReply({repair:{verdict:'support',ids:[wrong]}}));
  assert.equal(r.cells.find(c=>c.center==='repair').reason,'outside-eligible-prefix');
  const x=r.cells.find(c=>c.center==='expression');
  assert.equal(x.shadowOutcome,'abstain');assert.equal(x.shadowAbstainReason,null);
 }
});

test('only bound fictional input can construct a candidate',()=>{
 const p=planFor(0);
 assert.throws(()=>buildQuestionCandidate({...p,source:{...p.source,mode:'live'}},'t1'),/fictional-qa-only/);
 assert.throws(()=>buildQuestionCandidate(p,'t99'),/unknown-contribution/);
 p.targets[1].eligibleIds.push('not-in-prefix');
 assert.throws(()=>buildQuestionCandidate(p,'t1'),/invalid-qa-target-binding/);
});
