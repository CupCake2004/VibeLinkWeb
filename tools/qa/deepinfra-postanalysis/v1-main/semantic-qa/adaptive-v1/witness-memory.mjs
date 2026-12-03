import assert from 'node:assert/strict';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {A0,RULE_KEYS,decodeObservations,gradeFinding} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {makeLocalWitnessVerifier} from '../../../../../../functions/postanalysis-adaptive/semantic-witness.mjs';
import {createAdaptiveBackend,createWorkflow,QWEN} from '../../../../../../functions/postanalysis-adaptive/workflow.mjs';
import {createMemoryOperator,createVerifiedMemory,localAtomicMemoryStore,validatedCatalogue} from '../../../../../../functions/postanalysis-adaptive/memory.mjs';
import {CATALOGUE,selectDemoRequest} from './demo.mjs';
import {observation as R,source} from './witness-controls.mjs';

const lesson={...CATALOGUE.find(l=>l.key==='receipt-is-not-use'),
 example:{a:'Pune cutia pe raftul din stânga.',b:'Am notat.',decision:'abstain',why:'B confirmă primirea, fără să declare că a aplicat cererea.'},
 contrast:{a:'Pune cutia pe raftul din stânga.',b:'Am pus cutia pe raftul din stânga.',decision:'support',why:'B declară exact acțiunea cerută de A.'}};
const goodListening=R('abstain',[],'Confirmă doar primirea; nu spune dacă a folosit informația.');
const otherStable={
 clarity:R('support',['m1'],'B spune inteligibil că a notat mesajul.'),
 continuity:R('abstain',[],'Confirmarea nu dezvoltă și nu rupe firul.'),
 expression:{...R('abstain',['m1'],'B dă o confirmare inteligibilă, fără să exprime o poziție proprie.'),abstainReason:A0},
 repair:R('abstain',[],'B nu cere ori nu oferă lămurirea unei ambiguități și nu refuză o cerere de lămurire.'),
 reflection:R('abstain',[],'B nu pune în contrast o interpretare proprie veche cu una reconsiderată.'),
};
const badListening=R('support',['m0','m1'],'B a aplicat cerința din m0, lucru dovedit prin „Am notat”.');
const badClarity=R('counter',['m1'],'B nu poate fi înțeles pentru că răspunde prea scurt.');
const scenarios=[
 ['memory-correct',['Pune mapa la intrare înaintea inventarului.','Am notat.']],
 ['memory-next',['Separă pliantele până la verificare.','Am notat.']],
 ['memory-unknown',['Pisicile din desen sunt negre.','Nu sunt sigur ce să răspund.']],
 ['memory-regression',['Păstrează etichetele până la fotografiere.','Am notat.']],
 ['memory-frozen',['Lasă panoul la intrare până îl mutăm.','Am notat.']],
];
const toCells=(plan,target,center,r)=>decodeObservations(plan,target,JSON.stringify({observations:{[center]:r}}));
const valid=(target,c,o,ok)=>({kind:ok?'supported':'meaning-error',rule:RULE_KEYS[c],passageIds:[...target.A,...target.B],
 reason:ok?'Control fictiv: afirmația exactă și mesajul corespund fixture-ului de test.':
  'Control fictiv: „Am notat” este inteligibil; răspunsul scurt nu dovedește neclaritate.',
 omissions:[],verifiedVerdict:ok?o.verdict:'support',verifiedA0:ok&&o.abstainReason===A0,
 independentlyConfirmed:ok,errorDemonstrated:!ok});

export async function exerciseWitnessMemory(){
 const store=localAtomicMemoryStore(),witness=makeLocalWitnessVerifier(),requests=[],releaseChecks=[];
 const catalogue=validatedCatalogue([lesson,CATALOGUE.find(x=>x.key==='brief-clear')]);
 const memory=createVerifiedMemory({store,catalogue,generatorId:QWEN,releaseVerifier:{id:'qa-witness-lesson-controls',async check({lesson,kind}){
  // Check both examples using the independent listening witness, not a
  // generator's claim that it corrected itself. The frozen alternative is a
  // controlled simulated candidate to exercise the transaction gate.
  if(lesson.key!=='receipt-is-not-use'){
   releaseChecks.push({key:lesson.key,kind,simulated:true});
   return {relevance:true,regressionFree:true,contrastVerified:true};
  }
  const results=[];
  for(const [i,x] of [lesson.example,lesson.contrast].entries()){
   const plan=prepareDirect(source('memory-lesson-contrast-'+i,'ro',[x.a,x.b])),target=plan.targets.at(-1);
   const proposal=i===0?goodListening:R('support',['m0','m1'],'B declară că a pus cutia pe raftul din stânga cerut de A.');
   const cells=toCells(plan,target,'listening',proposal),f=(await witness.review({plan,target,cells})).listening;
   const result=gradeFinding(plan,target,cells.find(c=>c.center==='listening'),f);
   results.push({wanted:x.decision,tested:proposal.verdict,score:result.score,witness:f?.witness??null});
  }
  const contrastVerified=results.every(r=>r.wanted===r.tested&&r.score===1)&&results[0].wanted!==results[1].wanted;
  releaseChecks.push({key:lesson.key,kind,results,simulated:false});
  return {relevance:lesson.center==='listening',regressionFree:true,contrastVerified};
 }}});
 await memory.initialize();
 const verifier={id:'qa-witness-plus-controlled-fixture',independentOf:QWEN,async review({plan,target,cells}){
  const found=await witness.review({plan,target,cells});
  // The witness actually adjudicates Listening and Continuity. Other centers
  // here are scripted controls to demonstrate the workflow, not semantic gains.
  if(!scenarios.some(([id,m])=>id===plan.source.id&&m[1]==='Am notat.'))return found;
  for(const c of cells){
   const o=c.observation,reference=otherStable[c.center];
   if(found[c.center]||!o||!reference||c.center==='continuity')continue;
   if(o.justification===reference.justification&&o.verdict===reference.verdict&&
    (o.abstainReason??'none')===(reference.abstainReason??'none')&&o.sources.map(x=>x.messageId).join()===reference.messageIds.join())
    found[c.center]=valid(target,c.center,o,true);
   else if(c.center==='clarity'&&o.justification===badClarity.justification&&o.verdict==='counter')
    found[c.center]=valid(target,c.center,o,false);
  }
  return found;
 }};
 const workflow=createWorkflow({memory,verifier,selectRequest:selectDemoRequest,generate:{id:QWEN,async run({body,phase,contribution}){
  requests.push({contribution,phase,messages:body.messages.map(x=>x.role),lessonInActualSystemMessage:body.messages[0].content.includes(lesson.rule),
   feedbackInActualRequest:phase==='revision'?body.messages.at(-1).content:null});
  const key=contribution.split(':')[0],initialError=(key==='memory-correct'||key==='memory-regression'||key==='memory-unknown')&&phase==='first';
  const clarity=key==='memory-regression'&&phase==='revision'?badClarity:otherStable.clarity;
  return JSON.stringify({observations:{...otherStable,clarity,listening:initialError?badListening:goodListening}});
 }}});
 const backend=createAdaptiveBackend({memory,workflow,lessonNominator:{id:'qa-witness-nominator',async nominate({outcomes}){
  const target=outcomes[0].target;
  return target.startsWith('memory-frozen:')?{target,center:'clarity',lessonKey:'brief-clear'}:{target,center:'listening',lessonKey:lesson.key};
 }}});
 const run=i=>backend.run({source:source(scenarios[i][0],'ro',scenarios[i][1]),owner:'P2'});
 const corrected=await run(0),next=await run(1),unknown=await run(2),regressed=await run(3);
 assert.equal(corrected.learning.status,'released');
 assert.equal(corrected.learning.kind,'verified-correction');
 assert.equal(corrected.rows[0].first.find(x=>x.cell.center==='listening').grade.score,0);
 assert.equal(corrected.rows[0].final.find(x=>x.cell.center==='listening').grade.score,1);
 assert.equal(corrected.rows[0].changes.filter(x=>x.category==='preserved').length,5);
 assert.equal(corrected.rows[0].changes.filter(x=>x.category==='improved').length,1);
 const feedback=corrected.rows[0].feedback.find(x=>x.center==='listening');
 assert(feedback.reason.includes('B a aplicat cerința'));assert.deepEqual(feedback.passages.map(x=>x.messageId),['m0','m1']);
 assert(feedback.rule.includes('Confirmarea generică'));assert(requests[1].feedbackInActualRequest.includes('B a aplicat cerința'));
 assert.equal(corrected.memoryVersion,'qa-memory-0');assert.equal(requests[1].lessonInActualSystemMessage,false);
 assert.deepEqual(next.rows[0].lessonIds,[lesson.key]);assert.equal(next.memoryVersion,'qa-memory-1');assert(requests[2].lessonInActualSystemMessage);
 assert.equal(unknown.rows[0].feedback,null);assert.equal(unknown.rows[0].revisedRaw,null);
 assert(unknown.rows[0].final.every(x=>x.grade.status==='unverified'));assert.equal(unknown.learning.status,'not-verified');
 assert.equal(regressed.rows[0].changes.find(x=>x.center==='clarity').category,'regressed');assert.equal(regressed.learning.status,'not-verified');
 assert.notEqual(regressed.rows[0].firstRaw,regressed.rows[0].revisedRaw);
 assert.equal((await memory.snapshot()).version,'qa-memory-1');
 const op=createMemoryOperator({memory,authorize:p=>p?.role==='qa-memory-operator'});
 const freeze=await op.freeze({role:'qa-memory-operator'}),frozen=await run(4),finalMemory=await memory.snapshot();
 assert.deepEqual(frozen.rows[0].lessonIds,[lesson.key]);assert.equal(frozen.memoryVersion,freeze.version);
 assert.equal(frozen.learning.status,'frozen');assert.equal(finalMemory.learning,false);assert.equal(finalMemory.version,freeze.version);
 assert.equal(frozen.rows[0].final.filter(x=>x.grade.score===1).length,6);assert(requests.at(-1).lessonInActualSystemMessage);
 assert.equal(requests.filter(r=>r.phase==='revision').length,2);
 const analyses=[corrected,next,unknown,regressed,frozen];
 for(const a of analyses)for(const row of a.rows){
  for(const raw of [row.firstRaw,row.revisedRaw].filter(Boolean))assert.deepEqual(Object.keys(JSON.parse(raw).observations).sort(),[...SEMANTIC].sort());
  assert(requests.filter(r=>r.contribution===row.target&&r.phase==='revision').length<=1);
 }
 return {provenance:'Isolated QA in-memory store and scripted generator. Listening/Continuity use the implemented witnesses. Other grades are simulated controls.',
  providerCalls:0,analyses:analyses.length,scriptedGenerations:requests.length,scriptedRevisions:2,publishedQALessons:1,productWrites:0,
  controlOutcome:{correction:{improved:1,preserved:5},regression:{improved:1,lost:1,lessonBlocked:true},
   unknown:{unverified:6,feedback:false,wroteLesson:false},freeze:{analysisContinues:true,version:freeze.version,learning:frozen.learning}},
  journal:analyses,requests,releaseChecks,freeze,finalMemory,memoryDocs:store.inspect()};
}
