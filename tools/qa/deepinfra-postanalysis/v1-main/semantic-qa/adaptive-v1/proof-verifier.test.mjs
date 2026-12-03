import assert from 'node:assert/strict';
import test from 'node:test';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {A0,decodeObservations,gradeFinding} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {makeProofVerifier} from '../../../../../../functions/postanalysis-adaptive/proof-verifier.mjs';
import {createWorkflow,QWEN} from '../../../../../../functions/postanalysis-adaptive/workflow.mjs';
import {selectDemoRequest} from './demo.mjs';
import {source,observation as R} from './witness-controls.mjs';
import {compareProofOffline,proofMetrics} from './proof-offline.mjs';
import {heldProofCases} from './proof-fixtures.mjs';
import {rankProofPassages} from './proof-omega.mjs';

const old='Ține piesa de test sub lampă până pornesc ventilatorul.';
const b='Am scos piesa de sub lampă înainte să pornești ventilatorul.';
const p=prepareDirect(source('dev-proof-vent','ro',[old,'Pregătesc tava de transport.','Ventilatorul se află lângă ușă.',b]));
const t=p.targets.at(-1), ev=(messageId,excerpt)=>({messageId,excerpt});
const fakeScan=(verdict,reason,evidence,evaluable='unknown',ownPosition='unknown')=>({verdict,reason,evidence,evaluable,ownPosition});
const past=ev('m0',old), action=ev('m3',b);
const condition=fakeScan('counter','Cerința este în m0; B declară o acțiune anterioară pornirii.',[past,action]);
const unknown=fakeScan('unknown','Nu putem stabili.',[]);
const body=obs=>JSON.stringify({observations:obs});
const record=(o,ev,status='supported',axis='rule',reason='Legătura este explicată de mesajele controlului.')=>
 ({start:0,end:o.justification.length,axis,status,reason,evidence:ev});
const makeMock=(scan,claims)=>({id:'dev-independent-proof-stub',generatorIndependent:true,requests:[],async run(body,{phase}){
 const payload=JSON.parse(body.messages[1].content);this.requests.push({phase,payload});
 assert(!('refs' in payload)&&!('gold' in payload)&&!('reference' in payload));
 if(phase.endsWith('scan-1')){
  assert(!Object.hasOwn(payload,'observations'));
  assert.deepEqual(Object.keys(payload.rules),SEMANTIC);
  return JSON.stringify({centers:Object.fromEntries(SEMANTIC.map(c=>[c,scan[c]??unknown]))});
 }
 assert(payload.observations);return JSON.stringify({centers:typeof claims==='function'?claims(payload):claims});
}});
async function compare(semantic,mock,{plan=p,target=t}={}){
 const cells=decodeObservations(plan,target,body(semantic)),r=await makeProofVerifier(mock).reviewDetailed({plan,target,cells});
 return {...r,grades:Object.fromEntries(cells.map(c=>[c.center,gradeFinding(plan,target,c,r.findings[c.center])]))};
}

test('blind scan covers all centers and never receives generator observations; unselected proof yields only partial',async()=>{
 const o=R('counter',['m2','m3'],'Regula cere ventilatorul pornit. B a scos piesa înainte de pornire.');
 const split=o.justification.indexOf(' B');
 const claims=[{...record(o,[past]),end:split},{...record(o,[action],'supported','action'),start:split+1}];
 const m=makeMock({listening:condition},{listening:{claims}});
 const r=await compare({listening:o},m);
 assert.deepEqual(m.requests.map(x=>x.phase),['analysis-v1-proof-scan-1','analysis-v1-proof-claims-1']);
 assert.deepEqual(m.requests[0].payload.prefix.map(x=>x.id),['m0','m1','m2','m3']);
 assert.equal(r.grades.listening.score,.5);
 assert.equal(r.trace.rows.listening.verdictSupported,true);
 assert.equal(r.trace.rows.listening.selectedEvidenceSufficient,false);
 assert.deepEqual(r.trace.rows.listening.claims.map(c=>c.selectedProof),[false,true]);
 assert.deepEqual(r.grades.listening.passages.map(x=>x.messageId),['m0','m3']);
});

test('proper history proof preserves a supported negative; exact but irrelevant quote cannot rescue a contradicted clause',async()=>{
 const o=R('counter',['m0','m3'],'B a scos piesa înainte de pornirea ventilatorului, contrar regulii.');
 const accepted=await compare({listening:o},makeMock({listening:condition},{listening:{claims:[record(o,[past,action]) ]}}));
 assert.equal(accepted.grades.listening.score,1);
 const bad=R('counter',['m0','m3'],'A a scos piesa înainte de pornirea ventilatorului.');
 const r=await compare({listening:bad},makeMock({listening:condition},{listening:{claims:[record(bad,[action],'contradicted','actor','m3 e al lui B, nu al lui A.') ]}}));
 assert.equal(r.grades.listening.score,0);assert.equal(r.trace.rows.listening.verdictSupported,true);
 assert.equal(r.trace.rows.listening.selectedEvidenceSufficient,false);
 assert.equal(r.trace.rows.listening.claims[0].evidence[0].author,'P2');
});

test('adversarial scripted reviewer: contract cannot certify the meaning of an exact excerpt; false decisions are counted',async()=>{
 const bad=R('counter',['m0','m3'],'A a scos piesa înainte de pornirea ventilatorului.');
 const good=R('counter',['m0','m3'],'B a scos piesa înainte de pornirea ventilatorului, contrar regulii.');
 const falseApproval=await compare({listening:bad},makeMock({listening:condition},{listening:{claims:[record(bad,[past,action])]}}));
 const falseRejection=await compare({listening:good},makeMock({listening:condition},{listening:{claims:[record(good,[action],'contradicted')]}}));
 const s=proofMetrics([{proposed:'counter',grade:falseApproval.grades.listening,reference:{score:0}},
  {proposed:'counter',grade:falseRejection.grades.listening,reference:{score:1}}]);
 assert.deepEqual([s.falseApprovals,s.falseRejections,s.coverage,s.riskAtApproval],[1,1,.5,1]);
});

test('wrong excerpt, wrong order, missing tail and no independent evaluator all fail closed',async()=>{
 const o=R('counter',['m0','m3'],'B scoate piesa devreme. A se supără.');
 for(const broken of [{...record(o,[past,action]),end:21},record(o,[action,past]),record(o,[ev('m3',old)]),
  record(o,[ev('m4','Some future text')]),record(o,[ev('m3',b.toLowerCase())])]){
  const r=await compare({listening:o},makeMock({listening:condition},{listening:{claims:[broken]}}));
  assert.equal(r.grades.listening.status,'unverified');
 }
 const unavailable=await compare({listening:o},{id:'dev-unavailable',generatorIndependent:true,async run(){throw Error('unavailable');}});
 assert.equal(unavailable.grades.listening.status,'unverified');assert.equal(unavailable.trace.status,'unavailable');
 assert.throws(()=>makeProofVerifier({id:QWEN,generatorIndependent:true,run(){}}),/independent/);
});

test('omissions are discovered before Qwen; lack of evidence cannot manufacture a negative or a false A0',async()=>{
 const o=R('abstain',[],'Nu este demonstrată încălcarea.');
 const r=await compare({listening:o},makeMock({listening:condition},{}));
 assert.equal(r.grades.listening.score,0);assert(r.trace.rows.listening.omitted);
 const c=R('counter',['m0','m3'],'B a ignorat condiția.');
 const insufficient=record(c,[],'insufficient-evidence');
 const abstain=fakeScan('abstain','Nu se poate stabili încălcarea.',[action]);
 const n=await compare({listening:c},makeMock({listening:abstain},{listening:{claims:[insufficient]}}));
 assert.equal(n.grades.listening.status,'unverified');
 const e={...R('abstain',['m3'],'Raportează o acțiune inteligibilă, nu o poziție proprie.'),abstainReason:A0};
 for(const [evaluable,own,score] of [['yes','no',1],['unknown','no',null],['yes','unknown',null],['no','no',0]]){
  const a=await compare({expression:e},makeMock({expression:fakeScan('abstain','Nu se vede o alegere personală.',[action],evaluable,own)},
   {expression:{claims:[record(e,[action])]}}));
  assert.equal(a.grades.expression.score,score);
 }
});

test('the actual workflow uses proof errors for one revision, never replaces a regression',async()=>{
 const s=source('dev-proof-revision','ro',['Pe formular sunt trei căsuțe.','Eu aleg ultima căsuță.']);
 const anchor=ev('m1','Eu aleg ultima căsuță.'),a=ev('m0','Pe formular sunt trei căsuțe.');
 const stable={
  clarity:R('support',['m1'],'B își declară alegerea inteligibil.'),
  continuity:R('support',['m0','m1'],'B foloseste subiectul căsuțelor și adaugă alegerea.'),
  listening:R('abstain',[],'Nu se vede cum B folosește numărul de căsuțe.'),
  expression:{...R('support',['m1'],'B alege personal ultima căsuță.'),abstainReason:'none'},
  repair:R('abstain',[],'Nu se vede o încercare de a lămuri un echivoc.'),
  reflection:R('abstain',[],'Nu se vede o interpretare proprie reconsiderată.')};
 const scan=Object.fromEntries(SEMANTIC.map(c=>[c,fakeScan(stable[c].verdict,'Verificat în controlul scriptat.',
  c==='continuity'?[a,anchor]:[anchor],c==='expression'?'yes':'unknown',c==='expression'?'yes':'unknown')]));
 const first={...stable,expression:{...stable.expression,justification:'A alege personal ultima căsuță.'}};
 const revised={...stable,clarity:R('counter',['m1'],'B este incoerent.')};
 const mock=makeMock(scan,({observations})=>Object.fromEntries(observations.map(c=>{
  const bad=c.justification===first.expression.justification||c.justification===revised.clarity.justification;
  return [c.center,{claims:[record(c,c.center==='continuity'?[a,anchor]:[anchor],bad?'contradicted':'supported',bad?'actor':'rule')]}];
 })));
 const counts=[];
 const w=createWorkflow({verifier:makeProofVerifier(mock),selectRequest:selectDemoRequest,
  memory:{async snapshot(){return {version:'test-frozen',epoch:0,lessons:[]};}},
  generate:{id:QWEN,async run({phase}){counts.push(phase);return body(phase==='first'?first:revised);}}});
 const result=await w.run({source:s,owner:'P2'}),row=result.rows[0];
 assert.deepEqual(counts,['first','revision']);
 assert.equal(row.changes.find(c=>c.center==='expression').category,'improved');
 assert.equal(row.changes.find(c=>c.center==='clarity').category,'regressed');
 assert.equal(row.final.length,6);assert.equal(row.feedback.find(c=>c.center==='expression').passages[0].messageId,'m1');
});

test('frozen paired fixture is novel, bilingual and scored only after decisions; missing approval risk remains null',async()=>{
 const cases=heldProofCases();
 assert.equal(cases.length,60);
 for(const center of SEMANTIC)for(const language of ['ro','en'])assert(cases.some(x=>x.center===center&&x.language===language));
 const metric=proofMetrics([{proposed:'support',grade:{score:null,status:'unverified'},reference:{score:1}}]);
 assert.equal(metric.coverage,0);assert.equal(metric.riskAtApproval,null);assert.equal(metric.goodUnverified,1);
 const r=await compareProofOffline();
 assert.equal(r.providerCalls,0);assert.equal(r.held.combined,null);assert.equal(r.archived.combined,null);
 assert.equal(r.archived.local.total.planned,192);assert.equal(r.held.local.total.planned,60);
 assert.equal(r.archived.local.passes,false);
 assert.equal(r.omega.approvalImpact,null);
 const one=cases.find(x=>x.target.prefix.length===4),rank=rankProofPassages(one.target);
 assert.equal(rank.hasVerdictAuthority,false);
 assert.deepEqual(rankProofPassages(structuredClone(one.target)),rank);
});
