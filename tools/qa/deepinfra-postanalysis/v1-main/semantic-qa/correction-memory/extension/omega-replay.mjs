import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {OUT,verify,ARMS,exclusive} from '../trial.mjs';
import {digest,pretty} from '../../plan.mjs';
import {decodeObservationReply} from '../../adapter.mjs';
import {projectEight} from '../../eight-center-qa/offline.mjs';
import {AXES,SEMANTIC,MODES,DEFAULT_LAMBDA,makeEngine,relationEffects,exactContrastDemo} from './omega-v2.mjs';

export const PAIR_MANIFEST='4e86fc0cd65be73a4c134891ff77ab90100d0f49978242e20d9889f699ed23ed';
export const PAIR_SEAL='d38ea6632356e2e0c57429ca8f0c85f88c67ffc413f3fcd66c5a623c8ba2f0b4';
export const PAIR_REPORT='a651cd4c7118ddfa425e9fb6e9edd157194b5ab4acba6874a4e074fbab311a6c';
const label=s=>s.arm+'-'+s.target;
export async function loadReplay(){
 const v=await verify(PAIR_MANIFEST),bytes=await readFile(join(OUT,'predictions-seal.json')),seal=JSON.parse(bytes);
 assert.equal(digest(bytes),PAIR_SEAL);assert.equal(seal.manifestSha256,PAIR_MANIFEST);
 assert.equal(seal.stop,null);assert.deepEqual(seal.notSent,[]);assert.equal(seal.receipts.length,32);
 const receipts=new Map(seal.receipts.map(x=>[x.file,x.sha256]));
 assert.deepEqual(seal.attempted,v.parts.map(x=>label(x.slot)));assert.equal(receipts.size,32);
 const saved=await Promise.all(v.parts.map(async p=>{
  const file='prediction-'+label(p.slot)+'.json',buf=await readFile(join(OUT,file)),sha=digest(buf),r=JSON.parse(buf);
  assert.equal(sha,receipts.get(file));assert.equal(r.manifestSha256,PAIR_MANIFEST);
  assert.equal(r.requestSha256,p.slot.sha256);assert.equal(r.arm,p.slot.arm);assert.equal(r.target,p.slot.target);
  const raw=JSON.parse(r.rawEnvelope);assert(r.complete);assert.equal(raw.model,p.slot.model);
  const current=decodeObservationReply(p.plan,p.target,raw.choices[0].message.content);assert.deepEqual(r.cells,current.cells);
  return {part:p,receipt:{file,sha},cells:current.cells};
 }));
 return {v,saved};
}

export function compareModes({v,saved}){
 const engines=Object.fromEntries(ARMS.map(a=>[a,Object.fromEntries(MODES.map(m=>[m,makeEngine(m)]))]));
 // No reference answers, relectura or fixture expected verdicts are used
 // for any of the updates or scores.
 const rows=saved.flatMap(({part:p,receipt,cells})=>cells.map(cell=> {
  const {arm,binding}=p.slot;
  const modes=Object.fromEntries(MODES.map(m=>[m,engines[arm][m]({plan:p.plan,target:p.target,cell})]));
  const before=cell.status==='mechanically-valid'?cell.observation.verdict:null;
  assert(Object.values(modes).every(v=>v.changesVerdict===false&&v.declared===(cell.observation?.verdict??null)));
  return {id:p.target.key+':'+cell.center,arm,roomId:binding.roomId,owner:binding.owner,language:binding.language,center:cell.center,status:cell.status,
   originalVerdict:before,receipt,effects:relationEffects(cell.center).directions,modes};
 }));
 const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
 const metric=(rows)=>{
  const usable=rows.filter(row=>row.modes.full.scores!==null);
  return {rows:rows.length,omegaMeasured:usable.length,skipped:Object.fromEntries([...new Set(rows.map(r=>r.modes.full.reason).filter(Boolean))]
   .map(reason=>[reason,rows.filter(r=>r.modes.full.reason===reason).length])),
   meanScoreForDeclaredRelation:Object.fromEntries(MODES.map(m=>[m,avg(usable.map(r=>r.modes[m].scores[r.originalVerdict]))])),
   meanAbsoluteFullVersusDiagonal:avg(usable.map(r=>Math.abs(r.modes.full.scores[r.originalVerdict]-r.modes.diagonal.scores[r.originalVerdict]))),
   verdictChanges:0};
 };
 const byArmCenter=Object.fromEntries(ARMS.map(a=>[a,Object.fromEntries(SEMANTIC.map(c=>[c,metric(rows.filter(r=>r.arm===a&&r.center===c))]))]));
 // Reuse existing structural-only computations in the existing projection;
 // semantic reference rows are not passed to the Omega engine above.
 const structural=projectEight(v).map(({window,owner,centers})=>({window,owner,
  reciprocity:centers.reciprocity.row,rhythm:centers.rhythm.row}));
 return {sourceManifest:PAIR_MANIFEST,sourceSeal:PAIR_SEAL,axes:AXES,lambda:DEFAULT_LAMBDA,
  scoresAreNotProductMetrics:true,providerCalls:0,semanticGainMeasured:false,
  ablationNote:'off leaves the original verdict untouched; an instant projector is shown only as an auxiliary comparison without state. No verdict, scorecard or gate is modified in any mode.',
  contrastOnSavedObservations:'Not measured: the original bodies have no matched counterfactual relation judgments. Fictional matched controls are recorded separately.',
  byArmCenter,rows,structural,contrastControls:exactContrastDemo()};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.deepEqual(process.argv.slice(2),['--offline-only']);
 const report=compareModes(await loadReplay()),path=join(OUT,'omega-replay-offline-v2-final.json');
 await exclusive(path,pretty(report));
 console.log(JSON.stringify({file:path,rows:report.rows.length,providerCalls:0,semanticGainMeasured:false}));
}
