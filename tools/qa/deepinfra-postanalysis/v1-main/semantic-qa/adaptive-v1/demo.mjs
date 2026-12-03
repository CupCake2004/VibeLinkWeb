import assert from 'node:assert/strict';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {createAdaptiveBackend,createWorkflow,QWEN} from '../../../../../../functions/postanalysis-adaptive/workflow.mjs';
import {A0,RULE_KEYS,vote} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {createMemoryOperator,createVerifiedMemory,localAtomicMemoryStore,validatedCatalogue} from '../../../../../../functions/postanalysis-adaptive/memory.mjs';
import {deriveE2eeLocalFacts} from '../../../../../../frontend/analysis/e2ee-ephemeral-facts.mjs';
import {deriveAccountWindowTiming,projectAccountAnalysis} from '../../../../../../frontend/analysis/indicators/structural-window.mjs';
import {OBSERVATION_VERSION} from '../../../../../../frontend/analysis/indicators/semantic-observations.mjs';
import {buildMemoryRequest} from '../correction-memory/memory.mjs';

const ex=(a,b,decision,why)=>({a,b,decision,why});
export const CATALOGUE=[
 {key:'receipt-is-not-use',language:'ro',center:'listening',rule:'Primirea declarată nu demonstrează folosirea ori încălcarea informației.',
  why:'Pentru Ascultare trebuie să se vadă ce tratează B din conținutul dat de A.',tags:['am notat'],
  example:ex('Ține eșantionul separat până se usucă.','Am notat.','abstain','Nu știm dacă a ținut eșantionul separat.'),
  contrast:ex('Ține eșantionul separat până se usucă.','L-am ținut separat cât a fost ud.','support','B declară că a aplicat condiția.')},
 {key:'factual-question-a0',language:'ro',center:'expression',rule:'O întrebare factuală inteligibilă este A₀ dacă B nu exprimă o poziție proprie; localizează B și explică diferența.',
  why:'Întrebarea evaluabilă nu este o opțiune personală și nu e lipsă de context.',tags:['cate','ce cod'],
  example:ex('Punem ecusoanele în două tăvi.','Câte ecusoane sunt în prima tavă?','A0','Cere un fapt, fără să declare o preferință.'),
  contrast:ex('Punem ecusoanele în două tăvi.','Eu vreau tava din stânga. Câte ecusoane sunt în ea?','support','Prima propoziție arată alegerea proprie.')},
 {key:'brief-clear',language:'ro',center:'clarity',rule:'O confirmare scurtă poate fi inteligibilă fără să comunice un fapt nou.',
  why:'Inteligibilitatea și folosirea informației sunt judecăți distincte.',tags:['am notat'],
  example:ex('Se verifică eticheta din dreapta.','Confirm primirea.','support','Confirmarea are sens recognoscibil.'),
  contrast:ex('Se verifică eticheta din dreapta.','De între unde și după cum.','counter','Formularea nu are sens recuperabil.')},
];

const texts=[
 ['Circuitul de etichete galbene nu intră în inventar până mâine.','Am notat.'],
 ['În atelierul de marochinărie, ține fierăstrăul în dulap cât îl numerotăm.','Am notat. Câte dulapuri are atelierul?'],
 ['La expoziția de vitralii, lampa de lângă ieșire rămâne oprită.','Am notat. Ce cod a consemnat Larisa în lista de obiecte?'],
 ['Dosarul despre moara de apă rămâne pe masa rotundă.','Am notat. Câte schițe sunt expuse?'],
];
const ids=['demo-adaptiv-1','demo-adaptiv-2','demo-adaptiv-3','demo-dupa-inghet'];
export const DEMO_CASES=texts.map((messages,i)=>({mode:'fictional-replay',status:'ended',id:ids[i],language:'ro',participants:['P1','P2'],revision:1,
 messages:messages.map((text,position)=>({id:`m${position}`,position,revision:1,kind:'text',confirmed:true,author:position?'P2':'P1',
  sentAtMs:200000+position*(3000+i*2000),parts:[{id:`p${position}`,text}]}))}));
const record=(verdict,messageIds,justification)=>({verdict,messageIds,justification});
function answer(id,phase){
 const listening=id===ids[0]&&phase==='first'?record('support',['m0','m1'],'A spune o cerință, iar confirmarea lui B arată că o aplică.'):
  record('abstain',[],'B declară primirea; nu spune dacă aplică ori încalcă informația din A.');
 const abstainReason=id===ids[1]&&phase==='first'?'none':A0,hasA0=abstainReason===A0;
 return JSON.stringify({observations:{clarity:record('support',['m1'],'B confirmă primirea în mod inteligibil.'),
  continuity:record('abstain',[],'Primirea singură nu dezvoltă și nici nu rupe firul; informația cerută nu aplică planul lui A.'),listening,
  expression:{...record('abstain',hasA0?['m1']:[],hasA0?'Replica este inteligibilă, dar nu declară o opțiune proprie; confirmă sau solicită un fapt.':'Nu poate fi evaluată poziția.'),abstainReason},
  repair:record('abstain',[],'Nu se numește un echivoc și nu există o cerere de lămurire refuzată.'),
  reflection:record('abstain',[],'Nu există o perspectivă proprie anterioară comparată cu una revizuită.')}});
}

export async function selectDemoRequest({plan,target,snapshot}){
 const {body}=buildMemoryRequest(plan,target,{model:'qwen',arm:'control'});
 const b=target.prefix.filter(m=>target.B.includes(m.id)).flatMap(m=>m.parts.map(p=>p.text)).join(' ').toLowerCase()
  .normalize('NFD').replace(/\p{M}/gu,'');
 const lessons=snapshot.lessons.filter(l=>l.language===plan.source.language&&l.tags.some(t=>b.includes(t))).slice(0,3);
 const materials=lessons.map(({center,rule,why,example,contrast})=>({center,rule,why,example,contrast}));
 if(materials.length)body.messages[0].content+='\n\nExemple fictive QA, necitabile ca dovezi:\n'+JSON.stringify(materials);
 return {body,lessonIds:lessons.map(x=>x.key)};
}

const mechanics=r=>r.status==='mechanically-valid';
const confirmations=(target,c,where)=>({kind:'supported',rule:RULE_KEYS[c],reason:where,
 passageIds:[...target.A,...target.B],omissions:[],independentlyConfirmed:true,
 verifiedVerdict:c==='clarity'?'support':'abstain',verifiedA0:c==='expression'});
const why={clarity:'Se înțelege confirmarea și întrebarea, când există.',continuity:'Nu este demonstrată dezvoltarea planului sau o schimbare de temă.',
 listening:'Confirmă mesajul, fără tratarea demonstrabilă a condiției numite în A.',expression:'Nu declară o alegere; confirmarea și întrebarea factuală sunt inteligibile.',
 repair:'Nu se arată nicio ambiguitate reparată sau refuzată.',reflection:'Nu descrie revizuirea unei interpretări proprii.'};
const fromFixture={id:'independent-qa-fixture-review',independentOf:QWEN,async review({plan,target,cells,phase}){
 const id=plan.source.id,out={};
 for(const x of cells.filter(mechanics)){
  const c=x.center,f=confirmations(target,c,why[c]);
  if(phase==='first'&&(id===ids[0]&&c==='listening'||id===ids[1]&&c==='expression')){
   f.kind='meaning-error';f.errorDemonstrated=true;
   f.reason=c==='listening'?'m1 nu demonstrează aplicarea condiției din m0; confirmarea a fost folosită drept dovadă de aplicare.':
    'm1 este evaluabilă și nu exprimă poziție proprie. S-a omis marcajul A₀.';
   f.omissions=[c==='listening'?'necessary-explanation':'own-position'];
  }
  out[c]=f;
 }
 return out;
}};

function eight(analyses){
 const roomIds=analyses.map(x=>x.sourceId),owner='P2';
 const metadata=roomIds.map(roomId=>{
  const source=DEMO_CASES.find(x=>x.id===roomId),messages=source.messages.map(m=>({id:'qa_local_'+m.id,roomId,senderUid:m.author,body:m.parts[0].text,sentAtMs:m.sentAtMs}));
  const base=deriveE2eeLocalFacts({roomId,ownerUid:owner,messages});
  return {...base,windowTiming:deriveAccountWindowTiming(messages,owner,base.structuralObservations)};
 });
 const batches=analyses.map(a=>({version:OBSERVATION_VERSION,conversationId:a.sourceId,owner,
  contributions:a.rows.map(r=>r.target.split(':').at(-1)),observations:a.rows.flatMap(r=>r.final.map(({cell,grade})=>({
   conversationId:a.sourceId,owner,contributionId:r.target.split(':').at(-1),center:cell.center,
   outcome:grade.score===1?cell.observation.verdict:cell.status==='mechanically-valid'?'inconclusive':cell.status,
   abstainReason:grade.score===1?cell.observation.abstainReason:null}))) }));
 return projectAccountAnalysis({roomIds},metadata,{semantic:{owner,batches},includeRhythm:true});
}

export async function demonstrate(store=localAtomicMemoryStore()){
 const emitted=[],releases=[];let state='normal',releaseStarted,letReleaseFinish;
 const gateReached=new Promise(r=>{releaseStarted=r;}),approvalPending=new Promise(r=>{letReleaseFinish=r;});
 const releaseVerifier={id:'qa-lesson-controls',async check({lesson}){
  releases.push(lesson.key);
  if(lesson.key==='brief-clear'&&state==='normal')return {relevance:false,regressionFree:false,contrastVerified:false};
  if(lesson.key==='brief-clear'&&state==='pause'){releaseStarted();await approvalPending;}
  return {relevance:true,regressionFree:true,contrastVerified:true}; // scripted controls, not model claims
 }};
 const memory=createVerifiedMemory({store,catalogue:validatedCatalogue(CATALOGUE),releaseVerifier,generatorId:QWEN});
 await memory.initialize();
 const operator=createMemoryOperator({memory,authorize:principal=>principal?.localServerRole==='qa-memory-operator'});
 const workflow=createWorkflow({verifier:fromFixture,memory,selectRequest:selectDemoRequest,generate:{id:QWEN,async run({body,phase,contribution}){
  emitted.push({body,phase,contribution});return answer(contribution.split(':')[0],phase);
 }}});
 const backend=createAdaptiveBackend({workflow,memory,lessonNominator:{id:'qa-catalogue-router',async nominate({outcomes}){
  const t=outcomes[0].target,room=t.split(':')[0];
  return {target:t,...(room===ids[0]?{center:'listening',lessonKey:'receipt-is-not-use'}:
   room===ids[1]?{center:'expression',lessonKey:'factual-question-a0'}:{center:'clarity',lessonKey:'brief-clear'})};
 }}});
 const run=i=>backend.run({source:DEMO_CASES[i],owner:'P2'}),a=await run(0),b=await run(1),c=await run(2);
 assert.deepEqual([a.memoryVersion,b.memoryVersion,c.memoryVersion],['qa-memory-0','qa-memory-1','qa-memory-2']);
 assert.deepEqual([a,b,c].map(x=>x.rows[0].lessonIds),[[],['receipt-is-not-use'],['receipt-is-not-use','factual-question-a0']]);
 assert.equal(c.learning.status,'not-verified');assert.equal((await memory.snapshot()).version,'qa-memory-2');
 await assert.rejects(operator.freeze({localServerRole:'viewer'}),/operator-required/);
 state='pause';
 const pending=memory.release({analysis:c,target:c.rows[0].target,center:'clarity',lessonKey:'brief-clear'});
 await gateReached;
 const duringReview=await memory.snapshot();
 assert.equal(duringReview.version,'qa-memory-2');assert.equal(duringReview.learning,true);
 const freeze=await operator.freeze({localServerRole:'qa-memory-operator'});
 letReleaseFinish();const late=await pending;
 state='normal-after-freeze';const d=await run(3);
 assert.equal(late.status,'frozen');assert.equal(d.learning.status,'frozen');assert.equal(d.memoryVersion,'qa-memory-2');
 assert.equal(d.rows[0].final.filter(x=>x.grade.score===1).length,6);
 const analyses=[a,b,c,d],memoryState=await memory.snapshot();
 for(const {body,phase,contribution} of emitted.filter(x=>x.phase==='first')){
  const own=contribution.split(':')[0];assert.equal(body.messages.length,2);
  for(const x of DEMO_CASES.filter(s=>s.id!==own))for(const m of x.messages)assert(body.messages.every(z=>!z.content.includes(m.parts[0].text)||m.parts[0].text==='Am notat.'));
 }
 return {provenance:'Fictional QA; scripted generator/verifier/release controls; not measured Qwen quality.',
  providerCalls:0,analysesExecuted:analyses.length,analysesVerified:analyses.filter(x=>x.rows.every(r=>r.final.every(c=>c.grade.score!==null))).length,
  lessonsAdded:2,roundsGenerated:emitted.length,revisionCount:emitted.filter(x=>x.phase==='revision').length,
  journal:analyses,operator:{unauthorizedRejected:true,freeze,inFlight:late,next:d.learning},finalMemory:memoryState,
  eight:eight([a,b,c]),requestAudit:emitted.map(({body,phase,contribution})=>({phase,contribution,messages:body.messages.map(x=>x.role)})),
  storeDocs:store.inspect?.()??null};
}
