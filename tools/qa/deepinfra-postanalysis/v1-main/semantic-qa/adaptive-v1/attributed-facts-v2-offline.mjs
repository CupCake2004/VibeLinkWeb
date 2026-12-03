// One consolidated local check: sealed V1 replay + hand-authored V2 controls.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {VERSION as V1,FACT_SCHEMA as V1_SCHEMA} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-qa.mjs';
import {A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {FACT_SCHEMA_V2,REQUIREMENTS,VERSION,verifyAttributedFactsV2} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-v2.qa.mjs';
import {digest} from '../plan.mjs';
import {compareArchivedVerifierV1} from './attributed-verifier-v1-offline.mjs';
import {matchesFactSchema} from './run-attributed-facts-pair.mjs';
import {attributedLiveCases} from './attributed-facts-live-cases.mjs';
import {source} from './witness-controls.mjs';
import {row} from './attributed-facts-cases.mjs';

const previous=new URL('../../../../../../output/private-evaluation/2026-11-23-analysis-v1-attributed-verifier-reflection-1/',import.meta.url);
const feedbackSha='594b7709120a34b29f5dd265d3ebf4a6510aa12ab7fe7428f2ecd87bfa7075e6';
const replaySha='0f9de7394d9362b086609d0f4c8467bdb4687c75bf71842ead9115fb94fd9a8f';
const encode=rows=>JSON.stringify({version:VERSION,observations:Object.fromEntries(SEMANTIC.map(c=>[c,rows[c]??row('unestablished','inconclusive',[])]))});
const fact=(m,role,fragment=m.parts[0].text)=>({messageId:m.id,author:m.author,role,fragment});
const cell=(out,center)=>out.find(r=>r.center===center);
const tied=(target,roles,sourceId=target.A[0])=>roles.map(role=>fact(target.prefix.find(m=>m.id===(role==='context'?sourceId:target.B[0])),role));
const read=(plan,t,raw)=>{
 assert(matchesFactSchema(FACT_SCHEMA_V2,JSON.parse(raw)),'fixture-does-not-match-v2-schema');
 return verifyAttributedFactsV2(plan,t,raw);
};

const controlPairs=[
 ['states-own-choice','en','By “seal” do you mean the stamp or the badge?','I choose the badge.','I mean the badge.'],
 ['resolves-asked-meaning','en','By “seal” do you mean the stamp or the badge?','I mean the badge.','I choose the badge.'],
 ['clear-stated-limit','ro','Spune-mi adresa.','Nu divulg adresa.','Mara nu divulgă adresa.'],
 ['clear-stated-interpretation','ro','Ce arată pătratul?','Cred că pătratul indică ieșire.','Probabil pătratul indică ieșire.'],
 ['stays-on-queried-term','en','By “seal” do you mean the stamp or the sticker?',
  'I refuse to explain what seal means.','I refuse to explain what schedule means.'],
 ['continues-by-reinterpretation','ro','Triunghiul indică oprire.',
  'Credeam că triunghiul indică pornire; acum cred că triunghiul indică oprire.',
  'Credeam că cercul indică pornire; acum cred că cercul indică oprire.'],
 ['uses-stated-information','en','In the trail guide, the square indicates exit.',
  'I thought the square meant entry; now I think the square indicates exit.','Exit. I received the message.'],
 ['states-own-limit','en','Share your address.','I won\'t share my address.','Lina won\'t share her address.'],
 ['states-own-interpretation','en','What does the square indicate?',
  'I think the square indicates arrival.','Lina thinks the square indicates arrival.'],
];

function independentControls(){
 return controlPairs.map(([relation,language,a,yes,no],i)=>{
  const {center,roles}=REQUIREMENTS[relation];
  const outcomes=[yes,no].map((b,j)=>{
   const plan=prepareDirect(source(`v2-contrast-${i}-${j}`,language,[a,b])),t=plan.targets.at(-1);
   const raw=encode({[center]:row(relation,'support',tied(t,roles))});
   const result=cell(read(plan,t,raw),center);
   assert.equal(result.status==='confirmed',j===0,`${relation}: ${result.reason}`);assert.equal(result.vote,j===0);
   return {a,b,input:JSON.parse(raw),result};
  });
  return {relation,center,language,positive:outcomes[0],negative:outcomes[1]};
 });
}

function boundaries(){
 const r='uses-stated-information',a='The lamp indicates closed.',b='I thought the lamp meant open; now I think the lamp indicates closed.';
 const run=(id,lines,make)=>{
  const plan=prepareDirect(source('v2-boundary-'+id,'en',lines)),t=plan.targets.at(-1),v=make(t);
  return {id,result:cell(read(plan,t,encode(v.rows)),v.center??'listening')};
 };
 const supported=(t,fs=tied(t,['context','target']))=>({rows:{listening:row(r,'support',fs)}});
 const cases=[
  [run('context-order',[a,b],t=>supported(t,tied(t,['context','target']).toReversed())),'confirmed'],
  [run('related-but-not-adopted',['The lamp indicates open.',b],t=>supported(t)),'not-evaluable-by-rules'],
  [run('same-topic-even-with-different-update',['The lamp indicates open.',b],t=>({center:'continuity',rows:{continuity:row('continues-by-reinterpretation','support',tied(t,['context','target']))}})),'confirmed'],
  [run('earlier-with-acknowledgments',[a,'Noted.','I received the message.',b],t=>supported(t,tied(t,['context','target'],'m0'))),'confirmed'],
  [run('earlier-source-superseded',[a,'Noted.','The lamp indicates open.',b],t=>supported(t,tied(t,['context','target'],'m0'))),'not-evaluable-by-rules'],
  [run('same-word-other-referent',[a,'I thought the flag meant open; now I think the flag indicates closed.'],t=>supported(t)),'not-evaluable-by-rules'],
  [run('explicit-condition',[a,b.slice(0,-1)+' only if the switch is on.'],t=>supported(t)),'not-evaluable-by-rules'],
  [run('literal-but-truncated',[a,b],t=>supported(t,tied(t,['context','target']).map(f=>f.role==='target'?{...f,fragment:'now I think the lamp indicates closed.'}:f))),'proof-not-selected'],
  [run('wrong-author',[a,b],t=>supported(t,tied(t,['context','target']).map(f=>f.role==='target'?{...f,author:'P1'}:f))),'technical-invalid'],
  [run('unestablished-abstain',[a,b],()=>({rows:{listening:row('unestablished','abstain',[])}})),'unestablished'],
  [run('unestablished-support',[a,b],()=>({rows:{listening:row('unestablished','support',[])}})),'unestablished'],
  [run('unestablished-a0',[a,b],()=>({center:'expression',rows:{expression:row('unestablished','abstain',[],A0)}})),'unestablished'],
  [run('unestablished-with-facts',[a,b],t=>({rows:{listening:row('unestablished','support',tied(t,['target']))}})),'technical-invalid'],
 ];
 for(const [x,s] of cases){assert.equal(x.result.status,s,x.id);assert.equal(x.result.vote,s==='confirmed',x.id);}
 assert.deepEqual(cases[0][0].result.sourceOrder,{declared:['m1','m0'],transcript:['m0','m1']});
 const qa=prepareDirect(source('v2-version-boundary','en',[a,b]));
 assert(verifyAttributedFactsV2(qa,qa.targets.at(-1),JSON.stringify({version:V1,observations:JSON.parse(encode({})).observations}))
  .every(r=>r.status==='technical-invalid'));
 assert.deepEqual(V1_SCHEMA.properties.version.enum,[V1]);
 assert(!V1_SCHEMA.properties.observations.properties.listening.properties.relation.enum.includes(r));
 return cases.map(([x])=>x);
}

function knownWitnesses(feedback,replay){
 const targets=Object.fromEntries(attributedLiveCases().map(c=>[c.id,c]));
 const claims={
  'RO-BUS':{clarity:'clear-stated-limit',continuity:'stays-on-queried-term',expression:'states-own-limit'},
  'EN-BEACON':{clarity:'clear-stated-interpretation',continuity:'continues-by-reinterpretation',listening:'uses-stated-information',expression:'states-own-interpretation'},
 };
 const compareKey=x=>x.id+':'+x.center;
 const open=replay.rows.filter(r=>r.after.status==='not-evaluable-by-rules');
 assert.deepEqual(feedback.rows.map(compareKey).sort(),open.map(compareKey).sort());
 const cases=Object.entries(claims).map(([id,byCenter])=>{
  const {plan,target}=targets[id];
  const messages=target.prefix.map(m=>({messageId:m.id,author:m.author,text:m.parts[0].text}));
  assert.deepEqual(messages,feedback.sourcePassages[id]);
  const rows=Object.fromEntries(feedback.rows.filter(f=>f.id===id).map(f=>{
   const {center}=f,relation=byCenter[center]??'unestablished',facts=relation==='unestablished'?[]:tied(target,REQUIREMENTS[relation].roles);
   return [center,row(relation,f.suggested.verdict,facts)];
  }));
  const raw=encode(rows),checked=read(plan,target,raw);
  const diagnostic=feedback.rows.filter(f=>f.id===id).map(f=>{
   const saved=open.find(x=>compareKey(x)===compareKey(f)),r=cell(checked,f.center),qa=rows[f.center];
   assert.deepEqual(f.declared,{verdict:saved.verdict,relation:saved.relation});
   assert.equal(r.status,qa.relation==='unestablished'?'unestablished':'confirmed');
   assert.equal(r.vote,qa.relation!=='unestablished');
   return {center:f.center,archivedDeclaration:f.declared,verdictChange:f.suggested.verdict!==f.declared.verdict,
    authoredResponse:qa,backend:r};
  });
  return {id,messages,input:JSON.parse(raw),diagnostic};
 });
 const d=cases.flatMap(c=>c.diagnostic);
 const summary={verdictsToCorrect:d.filter(c=>c.verdictChange).length,verdictsToKeep:d.filter(c=>!c.verdictChange).length,
  confirmed:d.filter(c=>c.backend.status==='confirmed').length,noTypedRelationship:d.filter(c=>c.backend.status==='unestablished').length};
 assert.deepEqual(summary,{verdictsToCorrect:3,verdictsToKeep:7,confirmed:7,noTypedRelationship:3});
 return {summary,cases};
}

export async function runAttributedFactsV2Offline(){
 const [past,notes]=await Promise.all(['result.json','feedback-qwen.json'].map(f=>readFile(new URL(f,previous))));
 assert.equal(digest(past),replaySha);assert.equal(digest(notes),feedbackSha);
 const baseline=JSON.parse(past),feedback=JSON.parse(notes),replay=await compareArchivedVerifierV1();
 assert.equal(baseline.manifestSha256,replay.manifestHash);assert.equal(baseline.sealSha256,replay.sealHash);
 assert.equal(feedback.manifestSha256,replay.manifestHash);assert.equal(feedback.sealSha256,replay.sealHash);
 assert.deepEqual(replay.total.after,baseline.after);assert.equal(replay.threshold,.6);
 assert.deepEqual(replay.rows.map(({id,center,after})=>({id,center,after})),baseline.cases.map(({id,center,after})=>({id,center,after})));
 const controls=independentControls(),edge=boundaries(),witnesses=knownWitnesses(feedback,replay);
 return {version:VERSION,providerCalls:0,feedbackSent:false,memoryWrites:0,qaOnly:true,
  legacyReplay:{cohort:24,unchanged:true,manifestSha256:replay.manifestHash,sealSha256:replay.sealHash,continuedCoverageGate:replay.threshold,
   feedbackSha256:feedbackSha,priorReplaySha256:replaySha,summary:replay.total.after},
  requirements:REQUIREMENTS,syntheticOnKnownPrefixes:witnesses,
  freshSynthetic:{pairs:controls.length,correctConfirmations:controls.filter(c=>c.positive.result.vote).length,
   adverseApprovals:controls.filter(c=>c.negative.result.vote).length,controls,boundaries:edge},
  remaining:['Absența unei clarificări, reconsiderări sau acțiuni nu primește vot prin unestablished.',
   'Acordul vag, ecoul unui cuvânt, atribuirea altei persoane, ipotezele și afirmațiile corectate ulterior nu dovedesc aceste relații.',
   'Folosirea informației este demonstrată aici pe o formă explicită de actualizare a sensului; parafraze libere, surse istorice întrerupte de alte intervenții tematice și proba de producere de către Qwen nu sunt demonstrate.']};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.equal(process.argv.length,2,'offline-only-no-options');
 console.log(JSON.stringify(await runAttributedFactsV2Offline()));
}
