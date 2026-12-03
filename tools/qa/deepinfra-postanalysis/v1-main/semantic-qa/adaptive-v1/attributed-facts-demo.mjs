import assert from 'node:assert/strict';
import {A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {QWEN,createAdaptiveBackend} from '../../../../../../functions/postanalysis-adaptive/workflow.mjs';
import {createVerifiedMemory,createMemoryOperator,localAtomicMemoryStore,validatedCatalogue} from '../../../../../../functions/postanalysis-adaptive/memory.mjs';
import {createAttributedFactsQaWorkflow} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-workflow.qa.mjs';
import {verifyFactResponse} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-qa.mjs';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {imposeQaNoRegression} from './rule-v1-qa-memory.mjs';
import {source} from './witness-controls.mjs';
import {selectDemoRequest} from './demo.mjs';
import {f,row,factResponse} from './attributed-facts-cases.mjs';

const b='Am primit mesajul.';
const stable={
 clarity:row('clear-receipt','support',[f(1,b)]),
 continuity:row('receipt-adds-no-topic','abstain',[f(1,b)]),
 listening:row('receipt-does-not-show-use','abstain',[f(1,b)]),
 expression:row('receipt-has-no-position','abstain',[f(1,b)],A0),
 repair:row('receipt-does-not-clarify','abstain',[f(1,b)]),
 reflection:row('receipt-does-not-reconsider','abstain',[f(1,b)]),
};
const catalogueItem={key:'qa-fact-own-position',language:'ro',center:'expression',tags:['am primit'],
 rule:'Confirmarea primirii poate fi A₀; nu este alegere proprie.',
 why:'Într-o confirmare de primire se vede ce comunică persoana, dar nu ce opțiune preferă.',
 example:{a:'Am trimis harta pentru tur.',b,decision:'A0',why:'B declară doar că a primit mesajul.'},
 contrast:{a:'Am trimis harta pentru tur.',b:'Eu aleg traseul scurt.',decision:'support',why:'Spune ce traseu alege B.'}};

export async function demonstrateAttributedFacts(){
 const store=localAtomicMemoryStore(), requests=[], review=[];
 const memory=imposeQaNoRegression(createVerifiedMemory({store,generatorId:QWEN,catalogue:validatedCatalogue([catalogueItem]),
  releaseVerifier:{id:'qa-attributed-facts-contrast',async check({lesson}){
   const items=[lesson.example,lesson.contrast].map((sample,i)=>{
    const plan=prepareDirect(source('contrast-attributed-'+i,'ro',[sample.a,sample.b]));
    const r=i?row('states-own-choice','support',[f(1,sample.b)]):stable.expression;
    return verifyFactResponse(plan,plan.targets.at(-1),factResponse({expression:r})).find(x=>x.center==='expression');
   });
   review.push(items.map(x=>({status:x.status,relation:x.proof?.relation})));
   return {relevance:lesson.center==='expression',regressionFree:true,contrastVerified:items.every(x=>x.status==='confirmed')};
  }}
 }));
 await memory.initialize();
 const workflow=createAttributedFactsQaWorkflow({memory,selectRequest:selectDemoRequest,
  generate:{id:QWEN,mode:'scripted-fixture',async run({body,phase,contribution}){
   const id=contribution.split(':')[0], user=JSON.parse(body.messages[1].content);
   requests.push({id,phase,lessonPresent:body.messages[0].content.includes(catalogueItem.rule),
    prefixIds:user.prefix.map(m=>m.id),feedback:phase==='revision'?body.messages.at(-1).content:null});
   if(id==='qa-no-rule')return factResponse({expression:row('states-own-choice','support',[f(1,'Probabil, dacă ne iese.')])});
   const wrong=(id==='qa-first'||id==='qa-regression')&&phase==='first', regression=id==='qa-regression'&&phase==='revision';
   return factResponse({...stable,expression:wrong?row('states-own-choice','support',[f(1,b)]):stable.expression,
    clarity:regression?row('clear-receipt','counter',[f(1,b)]):stable.clarity});
  }}
 });
 const backend=createAdaptiveBackend({workflow,memory,lessonNominator:{id:'qa-facts-nominator',async nominate({outcomes}){
  return {target:outcomes[0].target,center:'expression',lessonKey:catalogueItem.key};
 }}});
 const run=(id,first,bText=b)=>backend.run({source:source(id,'ro',[first,bText]),owner:'P2'});
 const first=await run('qa-first','Am trimis planul.');
 assert.equal(first.learning.status,'released');assert.equal(first.learning.kind,'verified-correction');
 const expr=first.rows[0].first.find(x=>x.cell.center==='expression');
 assert.equal(expr.grade.score,0);assert.equal(expr.facts.userText,null);
 assert.equal(first.rows[0].revised.length,6);assert.equal(first.rows[0].userExplanations.length,6);
 assert.deepEqual(first.rows[0].changes.filter(x=>x.priorScore!==x.afterScore).map(x=>x.center),['expression']);
 const why=first.rows[0].feedback.find(x=>x.center==='expression');
 assert.equal(why.verifiedFacts[0].fragment,b);assert.equal(why.verifiedFacts[0].author,'P2');
 const next=await run('qa-next','Am trimis registrul.');
 assert.equal(next.memoryVersion,'qa-memory-1');assert(requests.find(x=>x.id==='qa-next').lessonPresent);
 const bad=await run('qa-regression','Am trimis instrucțiunile.');
 assert.equal(bad.learning.status,'not-verified');
 assert(!bad.rows[0].userExplanations.some(x=>x.center==='clarity'));
 const unknown=await run('qa-no-rule','Am trimis invitația.','Probabil, dacă ne iese.');
 assert.equal(unknown.rows[0].revisedRaw,null);assert.equal(unknown.learning.status,'not-verified');
 const operator=createMemoryOperator({memory,authorize:p=>p?.qa===true}),freeze=await operator.freeze({qa:true});
 const frozen=await run('qa-frozen','Am trimis lista.');
 assert.equal(frozen.learning.status,'frozen');assert.equal(frozen.memoryVersion,freeze.version);
 assert(requests.find(x=>x.id==='qa-frozen').lessonPresent);
 for(const id of [first,next,bad,unknown,frozen].map(x=>x.sourceId))assert(requests.filter(x=>x.id===id&&x.phase==='revision').length<=1);
 return {provenance:'Generatorul este scriptat; verificarea, feedbackul și memoria folosesc codul QA real.',
  providerCalls:0,persistentWrites:0,lessonCount:(await memory.snapshot()).lessons.length,freeze,review,requests,
  first,next,regression:bad,unknown,frozen};
}
