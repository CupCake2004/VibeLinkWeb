import assert from 'node:assert/strict';
import test from 'node:test';
import {prepareDirect,hash} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {A0,RULE_KEYS,decodeObservations,gradeFinding} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {ESSENTIAL_BLOCK,QWEN,createWorkflow,scopedBody} from '../../../../../../functions/postanalysis-adaptive/workflow.mjs';
import {makeSeparateVerifier,qualifyVerifier} from '../../../../../../functions/postanalysis-adaptive/verifier.mjs';
import {validatedCatalogue,localAtomicMemoryStore} from '../../../../../../functions/postanalysis-adaptive/memory.mjs';
import {pilotSummary,createPilotReportService} from '../../../../../../functions/postanalysis-adaptive/pilot-report.mjs';
import {createQaFreezeHandler} from '../../../../../../functions/postanalysis-adaptive/operator.mjs';
import {buildMemoryRequest} from '../correction-memory/memory.mjs';
import {CATALOGUE,DEMO_CASES,demonstrate,selectDemoRequest} from './demo.mjs';
import {fixedFixtures} from './holdouts.mjs';
import {materializeHoldout} from '../../semantic-holdout.mjs';
import {buildFirstResponsePlans,scoreFrozenHundred} from './first-response-plans.mjs';
import {auditArchived} from './audit-archive.mjs';

const plan=prepareDirect(materializeHoldout(fixedFixtures().pairing[0]).source),t3=plan.targets[3];
const allAbstain=()=>Object.fromEntries(SEMANTIC.map(c=>[c,{verdict:'abstain',messageIds:[],justification:'Nu se vede relația necesară.',...(c==='expression'?{abstainReason:'none'}:{})}]));
const encode=observations=>JSON.stringify({observations});
const cell=(p,t,obs,c)=>decodeObservations(p,t,encode(obs)).find(x=>x.center===c);

test('six essential rules are not gated on retrieving memory; model, user prefix and settings are fixed',()=>{
 const {body}=buildMemoryRequest(plan,t3,{model:'qwen',arm:'control'}),fresh=scopedBody(body),same=scopedBody(body,{essential:false});
 assert.equal(fresh.model,QWEN);assert.equal(fresh.messages.length,2);assert.deepEqual(fresh.messages[1],same.messages[1]);
 for(const name of ['Claritate','Continuitate','Ascultare','Exprimare','Clarificare','Reflecție'])assert(ESSENTIAL_BLOCK.includes(name+':'));
 assert(!body.messages[0].content.includes(ESSENTIAL_BLOCK));assert(fresh.messages[0].content.endsWith(ESSENTIAL_BLOCK));
});

test('m0+m3 can bind historical proof; m2 is not required, even though it is context A',()=>{
 const obs=allAbstain();obs.listening={verdict:'counter',messageIds:['m0','m3'],justification:'Deschide înainte de verificarea sigiliului cerută în m0.'};
 assert.deepEqual(t3.A,['m2']);const v=cell(plan,t3,obs,'listening');assert.equal(v.status,'mechanically-valid');
 assert.deepEqual(v.observation.sources.map(x=>[x.author,x.role]),[['P1','history'],['P2','b']]);
 assert.equal(gradeFinding(plan,t3,v,null).status,'unverified');
 obs.listening.messageIds=['m3','m0'];assert.equal(cell(plan,t3,obs,'listening').reason,'wrong-source-order');
 obs.listening.messageIds=['m0','m0','m3'];assert.equal(cell(plan,t3,obs,'listening').reason,'invalid-or-duplicate-source');
 obs.listening.messageIds=['m1','m3'];assert.equal(cell(plan,t3,obs,'listening').reason,'missing-counterpart-evidence');
 obs.listening.messageIds=['m0','m3'];assert.equal(cell(plan,plan.targets[1],obs,'listening').reason,'outside-eligible-prefix');
 delete obs.reflection;assert.equal(cell(plan,t3,obs,'reflection').status,'technical-missing');
});

test('technical, unknown, 0, 0.5 and 1 stay distinct; a plausible valid locator earns nothing by itself',()=>{
 const obs=allAbstain();obs.expression={verdict:'abstain',abstainReason:A0,messageIds:['m3'],justification:'A₀'};
 const v=cell(plan,t3,obs,'expression'),g={kind:'incomplete',rule:RULE_KEYS.expression,verifiedVerdict:'abstain',verifiedA0:true,
  reason:'B raportează acțiunea, dar justificarea spune doar eticheta.',passageIds:['m3'],omissions:['necessary-explanation'],independentlyConfirmed:true};
 assert.equal(v.status,'mechanically-valid');assert.equal(gradeFinding(plan,t3,v,g).score,0.5);
 assert.equal(gradeFinding(plan,t3,v,{...g,kind:'supported'}).score,1);
 assert.equal(gradeFinding(plan,t3,v,{...g,independentlyConfirmed:false}).score,null);
 assert.equal(gradeFinding(plan,t3,v,{...g,verifiedA0:false}).status,'unverified');
 assert.equal(gradeFinding(plan,t3,v,{...g,kind:'meaning-error'}).score,null);
 assert.equal(gradeFinding(plan,t3,v,{...g,kind:'meaning-error',errorDemonstrated:true}).score,0);
 obs.expression.messageIds=[];assert.equal(gradeFinding(plan,t3,cell(plan,t3,obs,'expression'),g).status,'technical-invalid');
 assert.equal(gradeFinding(plan,t3,decodeObservations(plan,t3,null)[0],g).status,'technical-missing');
});

test('independent verifier wire has no answer key; reports accuracy against references and false acceptance',async()=>{
 const observations=allAbstain(),cells=decodeObservations(plan,t3,encode(observations)),expected=Object.fromEntries(SEMANTIC.map(c=>[c,null]));
 expected.clarity=0;expected.listening=1;
 assert.throws(()=>makeSeparateVerifier({id:QWEN,generatorIndependent:true,run(){}}),/distinct/);
 const fields={kind:'meaning-error',reason:'B este inteligibil.',passageIds:['m3'],omissions:[],verifiedVerdict:'support',verifiedA0:false,
  independentlyConfirmed:true,errorDemonstrated:true};
 const reviewer=makeSeparateVerifier({id:'separate-qa-stub',generatorIndependent:true,async run({messages}){
  const wire=JSON.parse(messages[1].content);assert(!Object.hasOwn(wire,'expected'));assert.equal(wire.prefix.at(-1).id,'m3');
  return JSON.stringify({findings:{clarity:fields,listening:{...fields,kind:'supported',verifiedVerdict:'abstain'}}});
 }});
 const q=await qualifyVerifier(reviewer,[{plan,target:t3,cells,expected}]);
 assert.equal(q.exact,6);assert.equal(q.falseApprovals,0);assert.equal(q.unverified,4);assert.equal(q.activateProduct,false);
});

test('unavailable verifier produces no automatic approval, no feedback and no revision',async()=>{
 const backend=createWorkflow({generate:{id:QWEN,run:async()=>encode(allAbstain())},
  verifier:{id:'separate-qa-stub',independentOf:QWEN,review:async()=>{throw Error('unavailable');}},
  memory:{snapshot:async()=>({version:'v',epoch:0,lessons:[]})},selectRequest:selectDemoRequest});
 const r=await backend.run({source:DEMO_CASES[0],owner:'P2'});
 assert.equal(r.rows[0].feedback,null);assert.equal(r.rows[0].revisedRaw,null);assert.deepEqual(r.rows[0].accepted,[]);
 assert(r.rows[0].final.every(c=>c.grade.status==='unverified'));
});

test('one revision is not restored or merged; a previously correct cell can regress visibly',async()=>{
 let rounds=0;
 const generate={id:QWEN,async run({phase}){rounds++;const o=allAbstain();
  o.clarity={verdict:phase==='first'?'support':'counter',messageIds:['m1'],justification:'Textul este ușor de citit.'};return encode(o);}};
 const verifier={id:'separate-qa-stub',independentOf:QWEN,async review({phase}){
  return Object.fromEntries(SEMANTIC.map(c=>[c,{kind:c==='listening'||c==='clarity'&&phase==='revision'?'meaning-error':'supported',
   independentlyConfirmed:true,errorDemonstrated:true,rule:RULE_KEYS[c],reason:'Pasaj fictiv verificat.',passageIds:['m1'],omissions:[],
   verifiedVerdict:c==='clarity'?'support':'abstain',verifiedA0:false}]));}};
 const w=createWorkflow({generate,verifier,memory:{snapshot:async()=>({version:'fix',epoch:0,lessons:[]})},selectRequest:selectDemoRequest});
 const out=(await w.run({source:DEMO_CASES[0],owner:'P2'})).rows[0];assert.equal(rounds,2);
 assert.equal(out.first[0].cell.observation.verdict,'support');assert.equal(out.final[0].cell.observation.verdict,'counter');
 assert.equal(out.changes[0].category,'regressed');assert.equal(out.changes[0].integralLost,true);assert.equal(out.accepted.length,0);
});

const demo=await demonstrate();
test('three approvals/reads, blocked pending case, and post-freeze continuation with no writes',()=>{
 assert.equal(demo.analysesExecuted,4);assert.equal(demo.analysesVerified,4);assert.equal(demo.revisionCount,2);assert.equal(demo.lessonsAdded,2);
 assert.equal(demo.operator.unauthorizedRejected,true);assert.equal(demo.operator.inFlight.status,'frozen');assert.equal(demo.operator.next.status,'frozen');
 assert.equal(demo.finalMemory.version,'qa-memory-2');assert.equal(Object.keys(demo.storeDocs).length,4);
 for(const [id,row] of Object.entries(demo.storeDocs).filter(([id])=>id.startsWith('version-'))){
  assert.deepEqual(Object.keys(row).sort(),['catalogueSha','keys']);assert(!JSON.stringify(row).includes('demo-adaptiv'));
 }
 assert.equal(demo.eight.unlocked,true);assert.equal(Object.keys(demo.eight.result.centers).length,8);
 assert.equal(demo.eight.result.centers.rhythm.value,5);assert.equal(demo.eight.result.centers.reciprocity.value,50);
 assert.throws(()=>validatedCatalogue([...CATALOGUE,CATALOGUE[0]]),/duplicate/);
});

test('can re-decode 192 sealed rows without a model; history-only recovery remains unverified',async()=>{
 const r=await auditArchived();assert.equal(r.cells.length,192);assert.equal(r.providerCalls,0);assert(r.legacyScoresUnchanged);
 assert.equal(r.summary.control.states['1'],70);assert.equal(r.summary.memory.states['1'],69);
 assert.equal(r.summary.control.states['0.5'],3);assert.equal(r.summary.memory.states['0.5'],3);
 for(const x of Object.values(r.summary)){assert.equal(x.mechanicalRecovered.length,2);assert.equal(x.states.unverified,2);}
});

const plans=await buildFirstResponsePlans();
test('paired bodies differ only by six reminders and the final plan retains 100 novel participant analyses',()=>{
 assert.equal(plans.paired.requests.length,32);assert.equal(plans.final.requests.length,200);
 assert.deepEqual(plans.final.manifest.analysesPerLanguage,{ro:50,en:50});assert.equal(plans.final.manifest.semanticJudgmentsPerArm,1200);
 assert.equal(plans.final.manifest.dispatchApproved,false);assert.equal(plans.final.manifest.updateMemory,false);
 assert(plans.paired.requests.every(x=>hash(x.wire)===x.reqSha256&&JSON.parse(x.wire).messages.length===2));
 const e=plans.final.evaluation;
 const all=e.slice(0,95).map(x=>({analysisId:x.analysisId,structuralChecked:true,cells:x.references.map(r=>({
  contributionId:r.contributionId,center:r.center,technical:'mechanically-valid',score:1}))}));
 const q=scoreFrozenHundred(e,all);assert.equal(q.planned,100);assert.equal(q.integral,95);assert.equal(q.missingAnalyses.length,5);
 assert.equal(q.passes,false);assert(q.missingImportant.length>0);
 const complete=e.map(x=>({analysisId:x.analysisId,structuralChecked:true,cells:x.references.map(r=>({
  contributionId:r.contributionId,center:r.center,technical:'mechanically-valid',score:1}))}));
 assert.equal(scoreFrozenHundred(e,complete).passes,true);
});

test('100 distinct enrolled slots produce an aggregate automatically; deadline preserves missing and duplicates fail',async()=>{
 const cohort=Array.from({length:100},(_,i)=>({participantKey:hash(['owner',i]),analysisKey:hash(['analysis',i])}));
 const row=(x,i)=>({...x,memoryVersion:i%2?'v2':'v1',rows:demo.journal[0].rows});
 assert.throws(()=>pilotSummary({cohort:[cohort[0],...cohort.slice(0,99)],completed:[]}),/invalid-frozen/);
 const store=localAtomicMemoryStore();let now=100;const authorize=p=>p==='server-operator';
 const s=createPilotReportService({store,authorize,now:()=>now});await s.initialize('server-operator',cohort,1000);
 await assert.rejects(s.record('user',row(cohort[0],0)),/operator-required/);
 let last;for(const [i,c] of cohort.entries())last=await s.record('server-operator',row(c,i));
 assert.equal(last.received,100);assert.equal(last.before.integral,0);assert.equal(last.after.integral,100);
 assert.equal(last.adaptive,true);assert.equal(last.latestVersionQualityEstablished,false);
 assert(!JSON.stringify(store.inspect()).includes('inventar'));assert.equal(last.closeReason,'all-enrolled-received');
 const s2=createPilotReportService({store:localAtomicMemoryStore(),authorize,now:()=>now});
 await s2.initialize('server-operator',cohort,1000);await s2.record('server-operator',row(cohort[0],0));
 await assert.rejects(s2.record('server-operator',row(cohort[0],0)),/duplicate/);
 now=1001;const byDeadline=await s2.scheduledClose('server-operator');assert.equal(byDeadline.received,1);
 assert.equal(byDeadline.after.denominator,100);assert.equal(byDeadline.after.missingAnalyses,99);assert.equal(byDeadline.closeReason,'scheduled-deadline');
});

test('prepared callable trusts Auth and App Check context, not request body, and rejects nonoperators',async()=>{
 let calls=0;const h=createQaFreezeHandler({memory:{async freeze(){calls++;return {frozen:true};}},operatorUids:['operator-qa']});
 const good={data:{freeze:true},auth:{uid:'operator-qa',token:{analysisMemoryOperator:true}},app:{appId:'demo-qa'}};
 await assert.rejects(h({...good,app:undefined}),/operator-required/);
 await assert.rejects(h({...good,auth:{uid:'viewer',token:{analysisMemoryOperator:true}}}),/operator-required/);
 await assert.rejects(h({...good,auth:undefined,data:{...good.data,analysisMemoryOperator:true}}),/invalid-freeze/);
 await assert.rejects(h({...good,auth:{uid:'operator-qa',token:{}}}),/operator-required/);
 assert.deepEqual(await h(good),{frozen:true});assert.equal(calls,1);
});
