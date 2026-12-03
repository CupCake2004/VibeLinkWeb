import assert from 'node:assert/strict';
import {createWorkflow,createAdaptiveBackend,QWEN} from '../../../../../../functions/postanalysis-adaptive/workflow.mjs';
import {createVerifiedMemory,createMemoryOperator,localAtomicMemoryStore,validatedCatalogue} from '../../../../../../functions/postanalysis-adaptive/memory.mjs';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {makeExpandedRuleVerifier} from '../../../../../../functions/postanalysis-adaptive/rule-verifier-v1-qa.mjs';
import {A0,decodeObservations,gradeFinding} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {selectDemoRequest} from './demo.mjs';
import {source,observation as O} from './witness-controls.mjs';

const lesson={key:'qa-receipt-not-own-position',language:'ro',center:'expression',
 rule:'Tratează o confirmare inteligibilă fără poziție proprie ca A₀, nu ca abținere generică.',
 why:'Recepția poate fi evaluată fără a declara o preferință proprie.',tags:['am primit'],
 example:{a:'Ține afișul în sala mare.',b:'Am primit mesajul.',decision:'A0',why:'B confirmă primirea, fără opțiune proprie.'},
 contrast:{a:'Ține afișul în sala mare.',b:'Eu aleg sala mică.',decision:'support',why:'B declară propria alegere.'}};
const a0={...O('abstain',['m1'],'B confirmă primirea mesajului, fără poziție proprie.'),abstainReason:A0};
const choice={...O('support',['m1'],'B își declară explicit opțiunea proprie.'),abstainReason:'none'};
const stable={
 clarity:O('support',['m1'],'B confirmă clar primirea mesajului.'),
 continuity:O('abstain',[],'Confirmarea singură nu dezvoltă și nu rupe firul.'),
 listening:O('abstain',[],'B nu spune dacă a aplicat cerința.'),
 expression:a0,
 repair:O('abstain',[],'Confirmarea primirii nu cere și nu oferă o lămurire.'),
 reflection:O('abstain',[],'B confirmă primirea, fără să arate o schimbare de perspectivă.'),
};
const wrong={...O('abstain',[],'Nu poate fi stabilit dacă replica este evaluabilă.'),abstainReason:'none'};
const runSource=(id,a,b='Am primit mesajul.')=>source(id,'ro',[a,b]);

// The existing memory gate protects integral cells; this QA arm also fails
// closed for any drop in previously measured partial credit.
export function imposeQaNoRegression(store){
 return {...store,async release(input){
  const row=input.analysis?.rows?.find(r=>r.target===input.target);
  if(!Array.isArray(row?.changes)||row.changes.some(x=>Number.isFinite(x.priorScore)&&
   (!Number.isFinite(x.afterScore)||x.afterScore<x.priorScore)))return {status:'not-verified'};
  return store.release(input);
 }};
}

export async function exerciseExpandedRuleMemory(){
 const verifier=makeExpandedRuleVerifier(),store=localAtomicMemoryStore(),wire=[],contrast=[];
 const memory=imposeQaNoRegression(createVerifiedMemory({store,catalogue:validatedCatalogue([lesson]),generatorId:QWEN,
  releaseVerifier:{id:'qa-expanded-rule-new-contrast',async check({lesson:entry}){
   for(const [index,ex] of [entry.example,entry.contrast].entries()){
    const plan=prepareDirect(runSource('qa-memory-contrast-'+index,ex.a,ex.b)),target=plan.targets.at(-1);
    const cells=decodeObservations(plan,target,JSON.stringify({observations:{expression:index?choice:a0}}));
    const result=(await verifier.review({plan,target,cells})).expression;
    contrast.push({variant:ex.decision,grade:gradeFinding(plan,target,cells.find(c=>c.center==='expression'),result)});
   }
   return {relevance:entry.center==='expression',regressionFree:true,contrastVerified:contrast.slice(-2).every(c=>c.grade.score===1)};
  }}
 }));
 await memory.initialize();
 const workflow=createWorkflow({memory,verifier,selectRequest:selectDemoRequest,
  generate:{id:QWEN,async run({body,phase,contribution}){
   const kind=contribution.split(':')[0];
   wire.push({phase,contribution,lessonPresent:body.messages[0].content.includes(lesson.rule),
    feedback:phase==='revision'?body.messages.at(-1).content:null});
   return JSON.stringify({observations:{...stable,
    expression:phase==='first'&&(kind==='qa-first'||kind==='qa-regression')?wrong:a0,
    clarity:phase==='revision'&&kind==='qa-regression'?O('counter',['m1'],'Confirmarea este neinteligibilă.'):stable.clarity}});
  }}
 });
 const backend=createAdaptiveBackend({workflow,memory,lessonNominator:{id:'qa-expanded-rule-nominator',async nominate({outcomes}){
  return {center:lesson.center,target:outcomes[0].target,lessonKey:lesson.key};
 }}});
 const run=(id,a,b)=>backend.run({source:runSource(id,a,b),owner:'P2'});
 const first=await run('qa-first','Adu plicurile la intrare.');
 assert.equal(first.learning.status,'released');
 assert.equal(first.rows[0].changes.filter(c=>c.category==='improved').length,1);
 assert.equal(first.rows[0].changes.filter(c=>c.category==='preserved').length,5);
 assert.equal(first.rows[0].feedback.find(x=>x.center==='expression').passages[0].messageId,'m1');
 assert.equal(first.rows[0].first.length,6);assert.equal(first.rows[0].revised.length,6);
 const next=await run('qa-next','Lasă mapa pe raftul central.');
 assert.equal(next.memoryVersion,'qa-memory-1');assert(wire.find(x=>x.contribution.startsWith('qa-next:')).lessonPresent);
 assert.equal(next.learning.status,'duplicate');
 const regression=await run('qa-regression','Păstrează jetoanele la recepție.');
 assert.equal(regression.rows[0].changes.find(x=>x.center==='clarity').category,'regressed');
 assert.equal(regression.learning.status,'not-verified');
 const unverified=await run('qa-unverified','Iată o schiță.','Poate că am prins ideea.');
 assert.equal(unverified.rows[0].revised,null);assert.equal(unverified.learning.status,'not-verified');
 const operator=createMemoryOperator({memory,authorize:p=>p?.role==='qa-memory-operator'});
 const freeze=await operator.freeze({role:'qa-memory-operator'}), frozen=await run('qa-frozen','Depozitează plicul aici.');
 assert.equal(frozen.memoryVersion,'qa-memory-1');assert.equal(frozen.learning.status,'frozen');
 assert.equal(frozen.rows[0].final.filter(x=>x.grade.score===1).length,6);
 for(const id of [first,next,regression,unverified,frozen].map(x=>x.sourceId))assert(wire.filter(x=>x.contribution.startsWith(id+':')&&x.phase==='revision').length<=1);
 return {providerCalls:0,mode:'scripted generator, actual expanded rules and isolated transactional QA memory',
  revisedCases:wire.filter(x=>x.phase==='revision').length,onlyOneLessonInQa:(await memory.snapshot()).lessons.map(x=>x.key),
  freeze,contrast,wire,scenarios:{first,next,regression,unverified,frozen},persistentProductWrites:0};
}
