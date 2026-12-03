// Independent real-valued oracle for the sealed replay. The runtime module's
// complex-amplitude implementation is tested in extension.test.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {OUT} from '../trial.mjs';
import {digest,pretty} from '../../plan.mjs';
import {loadReplay,compareModes} from './omega-replay.mjs';
import {pairContrast,exactContrastDemo} from './omega-v2.mjs';

const replay=await loadReplay(), result=compareModes(replay);
const n=5,lambda=.35, indexes=Array.from({length:n},(_,i)=>i);
const near=(a,b,context='')=>assert(Math.abs(a-b)<1e-10,`${context}: ${a} ≠ ${b}`);
const oracleMatrix=f=>indexes.map(i=>indexes.map(j=>f(i,j)));
// Identity from the trace formula, derived without calling traceExpectation:
// Tr((u u^T / ||u||²) ρ) equals the normalized real quadratic form.
const form=(u,rho)=>indexes.reduce((sum,i)=>sum+u[i]*indexes.reduce((s,j)=>s+rho[i][j]*u[j],0),0)/
 u.reduce((s,x)=>s+x*x,0);
const verifyMatrix=(got,want,id)=>indexes.forEach(i=>indexes.forEach(j=>near(got[i][j],want[i][j],id)));

test('all 192 replay rows match an independent numerical oracle and the original verdicts',()=>{
 const states=new Map();
 const archived=new Map(replay.saved.flatMap(({part,receipt,cells})=>cells.map(c=>
  [receipt.sha+':'+c.center,{cell:c,target:part.target}])));
 const seen=new Set();
 for(const row of result.rows){
  const id=row.receipt.sha+':'+row.center,original=archived.get(id),{cell,target}=original;
  assert(!seen.has(id));seen.add(id);
  const valid=cell.status==='mechanically-valid', o=cell.observation;
  assert.equal(row.status,cell.status);
  assert.equal(row.originalVerdict,valid?o.verdict:null);
  assert.equal(row.owner,target.author);
  const key=JSON.stringify([row.arm,row.roomId,row.owner,row.center]);
  const prior=states.get(key)??oracleMatrix((i,j)=>i===j?1/n:0);
  const priorDiag=oracleMatrix((i,j)=>i===j?prior[i][i]:0);
  verifyMatrix(row.modes.full.stateBefore,prior,row.id);
  verifyMatrix(row.modes.diagonal.stateBefore,priorDiag,row.id);

  const voting=valid&&['support','counter'].includes(o.verdict);
  const anchors=voting?o.sources.map(s=>({...s,position:target.prefix.find(m=>m.id===s.messageId).position})):[];
  const has=role=>Number(anchors.some(s=>s.role===role));
  const v=[has('b'),has('a'),has('history'),Number(voting&&o.verdict==='support'),Number(voting&&o.verdict==='counter')];
  const norm=v.reduce((sum,x)=>sum+x*x,0);
  assert.equal(row.modes.off.updated,false);
  assert.equal(row.modes.off.stateBefore,null);
  assert.equal(row.modes.off.stateAfter,null);
  const instant=norm?oracleMatrix((i,j)=>v[i]*v[j]/norm):null;
  const after=instant?oracleMatrix((i,j)=>(1-lambda)*prior[i][j]+lambda*instant[i][j]):prior;
  const afterDiag=oracleMatrix((i,j)=>i===j?after[i][i]:0);
  const expectedStates={off:instant,diagonal:afterDiag,full:after};
  near(after.reduce((s,r,i)=>s+r[i],0),1,row.id);
  verifyMatrix(row.modes.diagonal.stateAfter,afterDiag,row.id);
  verifyMatrix(row.modes.full.stateAfter,after,row.id);
  for(const [mode,trace] of Object.entries(row.modes)){
   assert.deepEqual(trace.vector,v);
   assert.deepEqual(trace.sources,anchors);
   assert.equal(trace.changesVerdict,false);
   assert.equal(trace.declared,o?.verdict??null);
   if(mode!=='off')assert.equal(trace.updated,Boolean(norm));
   if(!norm){assert.equal(trace.scores,null);continue;}
   for(const [name,direction] of Object.entries(row.effects))
    near(trace.scores[name],form(direction,expectedStates[mode]),row.id+':'+mode+':'+name);
  }
  states.set(key,after);
 }
 assert.equal(seen.size,192);
 assert.equal(seen.size,archived.size);
});

test('reference labels are unnecessary and the saved replay reproduces byte-for-byte',async()=>{
 const withoutReferences={...replay,v:{...replay.v,evaluation:{...replay.v.evaluation,cells:[]}}};
 const proof=compareModes(withoutReferences);
 assert.deepEqual(proof.rows,result.rows);
 assert.deepEqual(proof.byArmCenter,result.byArmCenter);
 assert.deepEqual(proof.structural,result.structural);
 const archived=await readFile(join(OUT,'omega-replay-offline-v2-final.json'));
 assert.equal(digest(archived),'722d8d474d719059250f50cfc5ddd8d1cec92ac4fbd6bf764079703c1bec75c6');
 assert.equal(pretty(result),archived.toString('utf8'));
 assert.equal(proof.semanticGainMeasured,false);
 assert.equal(proof.providerCalls,0);
});

test('contrast selects the largest alternative on one fixed relation and never creates a counter',()=>{
 const {fixture,editorialSignals}=exactContrastDemo();
 const score=({a,b,relation})=>{
  assert.equal(b.text,fixture.b.text);assert.equal(relation,'support');
  const dot=editorialSignals[a.id].reduce((s,x,i)=>s+x*editorialSignals.wait[i],0);
  return dot*dot/9;
 };
 // The maximum is the second alternative, not simply the first or an average.
 const x=pairContrast({actual:fixture.a,alternatives:[fixture.j,fixture.alt],b:fixture.b,relation:'support',score});
 near(x.actual.score,1);near(x.alternatives[0].score,4/9);near(x.alternatives[1].score,1);
 near(x.delta,0);assert(x.ambiguous);assert.equal(x.changesVerdict,false);
 const ack=exactContrastDemo().acknowledgement;
 assert.equal(ack.actual.score,null);assert.equal(ack.delta,null);assert.equal(ack.verdict,null);
 assert.throws(()=>pairContrast({actual:fixture.a,alternatives:[{...fixture.alt,topic:'other'}],
  b:fixture.b,relation:'support',score}),/same-topic/);
});
