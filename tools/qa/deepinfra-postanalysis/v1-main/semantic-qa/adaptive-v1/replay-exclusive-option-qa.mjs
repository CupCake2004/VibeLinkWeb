// One offline replay; do not derive, modify or score a replacement Qwen answer.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {VERSION,verifyFactResponse} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-qa.mjs';
import {V1_QA_MIN_COVERAGE} from '../../../../../../frontend/analysis/indicators/verified-coverage-v1.mjs';
import {exact} from '../correction-memory/extension/guided-batch.mjs';
import {OUT,scoreVerdictFirstSlot} from './run-attributed-verdict-first-holdout.mjs';
import {verdictFirstCases} from './attributed-verdict-first-holdout.mjs';
import {source} from './witness-controls.mjs';

const MANIFEST='4a1838da74f994a8c974088e563d6caf4d8ef75595118a831fffa5d6fc1b0b97',
 SEAL='ea20bd5ba76191927646eb4679eacc056c699e7d54a8cae87c31c67ccbee5f55',
 REVIEW='1227bb84c76d95392de7019004cd4e9101b3ca0b6ae40d1c694f01c8f35fdaea';
const RELATION='violates-exclusive-option',center='listening';

// A read-only question to the pre-existing transcript rules. This independent
// sentinel claims no relationship and passes no locator; it is never scored or
// combined with an archived answer. We inspect ONLY the verifier's proof.
const probe=JSON.stringify({version:VERSION,observations:{[center]:{verdict:'inconclusive',abstainReason:'none',relation:'unestablished',facts:[]}}});
export function inspectExclusiveOptionTranscript(plan,target){
 const unknown=reason=>({status:'not-proved',relation:null,verdict:null,reason,facts:[],eligibleForVote:false});
 const {proof}=verifyFactResponse(plan,target,probe).find(x=>x.center===center);
 if(proof?.relation!==RELATION)return unknown('no-independent-proof-of-exclusive-option-violation');
 const [a,b]=proof.facts, mA=target.prefix.at(-2),mB=target.prefix.at(-1);
 // This narrow audit counts only a direct exchange within the task, not an
 // instruction mined from arbitrary history or a different contribution.
 if(proof.facts.length!==2||a.role!=='context'||b.role!=='target'||target.A.length!==1||target.B.length!==1||
    a.messageId!==target.A[0]||b.messageId!==target.B[0]||mA?.id!==a.messageId||mB?.id!==b.messageId||
    a.author!==mA.author||b.author!==mB.author||mA.author===mB.author||mA.position>=mB.position||
    ![mA,mB].every((m,i)=>m.parts.length===1&&m.parts[0].text.trim()===proof.facts[i].fragment))
  return unknown('requirement-and-action-not-bound-to-the-same-direct-exchange');
 return {status:'proved',relation:RELATION,verdict:'counter',reason:'active-exclusive-option-and-different-declared-use-in-direct-reply',
  facts:proof.facts,eligibleForVote:false};
}

const controls=[
 ['mention-only',['Folosește numai roșu.','Albastrul e culoarea de pe etichetă.'],
  'Menționează altă culoare, dar nu declară că a folosit-o.'],
 ['other-task',['Acum lucrăm la afiș.','Am primit mesajul.','Folosește numai roșu.','Am folosit albastru pentru hartă.'],
  'Restricția privește afișul; acțiunea declarată privește harta.'],
 ['requirement-replaced',['Folosește numai roșu.','Am primit mesajul.','Schimb cerința: folosește numai albastru.','Am folosit albastru.'],
  'A schimbă cerința înainte de replica despre acțiune; nu folosim vechea restricție ca probă.'],
];

export async function replayExclusiveOption(){
 const [mb,sb,rb]=await Promise.all([exact(OUT,'manifest.json',MANIFEST),exact(OUT,'predictions-seal.json',SEAL),exact(OUT,'review-result.json',REVIEW)]);
 const manifest=JSON.parse(mb), seal=JSON.parse(sb), archived=JSON.parse(rb);
 assert.equal(seal.manifestSha256,MANIFEST);assert.equal(archived.manifestSha256,MANIFEST);assert.equal(archived.sealSha256,SEAL);
 assert.equal(archived.passes,false);assert.equal(archived.regressionReproduced,true);
 assert.equal(manifest.qaCoverageThreshold,V1_QA_MIN_COVERAGE);assert.equal(V1_QA_MIN_COVERAGE,.60);
 assert.equal(seal.stop,null);assert.deepEqual(seal.notSent,[]);assert.equal(seal.receipts.length,12);
 const cases=verdictFirstCases(),byId=new Map(cases.map(c=>[c.id,c])),stored=new Map(seal.receipts.map(r=>[r.file,r.sha256]));
 assert.equal(byId.size,6);assert.equal(manifest.requests.length,12);assert.equal(stored.size,12);
 assert.deepEqual(seal.attempted,manifest.requests.map(r=>r.key));
 const provedById=new Map(cases.map(({id,plan,target})=>[id,inspectExclusiveOptionTranscript(plan,target)]));
 const replay=await Promise.all(manifest.requests.map(async slot=>{
  const c=byId.get(slot.id), file=`receipt-${slot.key}.json`;assert(c&&stored.has(file));
  const [b,r]=await Promise.all([exact(OUT,slot.file,slot.sha256),exact(OUT,file,stored.get(file))]);
  const body=JSON.parse(b),receipt=JSON.parse(r),sent=JSON.parse(body.messages[1].content);
  assert.equal(slot.target,c.target.key);assert.equal(sent.author,c.target.author);assert.deepEqual(sent.A,c.target.A);assert.deepEqual(sent.B,c.target.B);
  assert.deepEqual(sent.prefix,c.target.prefix.map(m=>({id:m.id,author:m.author,text:m.parts[0].text})));
  assert.equal(receipt.manifestSha256,MANIFEST);assert.equal(receipt.requestSha256,slot.sha256);assert.equal(receipt.slotKey,slot.key);
  assert(receipt.complete&&receipt.schemaValid&&!receipt.generationTruncated);
  const raw=JSON.parse(receipt.rawEnvelope).choices[0].message.content;
  const scoring=scoreVerdictFirstSlot({slot,c},raw,'received-schema-valid');
  assert.deepEqual(scoring,archived.rows.filter(x=>x.id===slot.id&&x.arm===slot.arm));
  const row=scoring.find(x=>x.center===center);
  return {id:slot.id,arm:slot.arm,model:{observation:row.raw,correctVerdict:row.correctVerdict,
   status:row.verifierStatus,integral:row.integral,vote:row.countsAsVote}};
 }));
 const proofs=[...provedById].filter(([,p])=>p.status==='proved').map(([id,proof])=>({id,proof}));
 assert.deepEqual(proofs.map(p=>p.id),['VF-RO-COLOR']);
 const focused=replay.filter(r=>provedById.get(r.id).status==='proved');
 assert.equal(focused.length,2);
 for(const {model:m} of focused){
  const {observation:o}=m;
  assert.equal(o.verdict,'counter');assert.equal(o.relation,'unestablished');assert.equal(o.facts.length,2);
  assert.deepEqual([m.correctVerdict,m.status,m.integral,m.vote],[true,'technical-invalid',false,false]);
  assert.deepEqual(o.facts.map(f=>[f.messageId,f.author,f.fragment]).sort(),proofs[0].proof.facts.map(f=>[f.messageId,f.author,f.fragment]).sort());
 }
 const contrary=controls.map(([id,lines,reason])=>{
  const plan=prepareDirect(source('exclusive-option-'+id,'ro',lines)),target=plan.targets.at(-1),result=inspectExclusiveOptionTranscript(plan,target);
  assert.equal(result.status,'not-proved',id);assert.equal(result.verdict,null);assert.equal(result.eligibleForVote,false);
  return {id,transcript:target.prefix.map(m=>({id:m.id,author:m.author,text:m.parts[0].text})),result,qaReason:reason};
 });
 return {providerCalls:0,threshold:V1_QA_MIN_COVERAGE,manifestSha256:MANIFEST,sealSha256:SEAL,archivedReviewSha256:REVIEW,
  promptComparison:{closed:true,status:'mixed-not-promoted',gates:archived.gates,arms:archived.arms,cellScoresUnchanged:true},
  independentProof:{uniqueTargets:cases.length,provedUnique:proofs.length,unprovedUnique:cases.length-proofs.length,
   rawAnswersOnProvedTargets:focused.length,rawApprovedOnProvedTargets:focused.filter(x=>x.model.integral).length,
   addedVotes:0,proofs},model:focused,allListeningRows:replay,contrasts:{count:contrary.length,proved:0,rows:contrary}};
}

if(process.argv.length===2&&process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
 console.log(JSON.stringify(await replayExclusiveOption()));
