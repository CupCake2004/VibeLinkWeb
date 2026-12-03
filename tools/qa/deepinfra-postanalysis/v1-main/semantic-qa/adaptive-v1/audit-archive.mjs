import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {hash} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {decodeObservations,gradeFinding,RULE_KEYS,A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {ROOT} from '../plan.mjs';
import {protocolInputs} from '../correction-memory/extension/situational-transfer.mjs';

const from=join(ROOT,'output/private-evaluation/2026-11-21-analysis-v1-memory-transfer-new-1');
const partial={control:new Set(['RO-01:t1:expression','RO-01:t3:continuity','EN-02:t0:expression']),
 memory:new Set(['RO-01:t3:continuity','EN-02:t0:expression','EN-02:t3:continuity'])};
const gradeIDs=(target,row)=>[...new Set([...row.reference.sources.map(s=>s.messageId),...(row.reference.sources.length?[]:target.A),...target.B])]
 .sort((a,b)=>target.eligibleIds.indexOf(a)-target.eligibleIds.indexOf(b));
const scoreKey=g=>g.score===null?g.status:String(g.score);
export async function auditArchived(){
 const read=f=>readFile(join(from,f),'utf8'),sealBytes=await read('predictions-seal.json'),seal=JSON.parse(sealBytes),
  historical=JSON.parse(await read('report-offline.json'));
 assert.equal(hash(sealBytes),historical.sealSha256);
 assert.equal(hash(await read('editorial-review.json')),historical.manualReviewSha256);
 const protocol=await protocolInputs(),prepared=new Map(protocol.prepared.map(p=>[p.target.key,p]));
 const cells=[];
 for(const {file,sha256} of seal.receipts){
  const bytes=await read(file);assert.equal(hash(bytes),sha256);
  const saved=JSON.parse(bytes),{plan,target}=prepared.get(saved.target);
  const raw=JSON.parse(saved.rawEnvelope).choices[0].message.content;
  const decoded=decodeObservations(plan,target,raw);
  for(const [i,cell] of decoded.entries()){
   const old=historical.rows[saved.arm].find(x=>x.id===target.key+':'+cell.center);
   assert(old&&old.status===saved.cells[i].status);
   const suffix=old.id.replace('CM-TRANSFER-','');
   let finding=null;
   // Quality decisions use frozen references AND the archived separate
   // editorial review, never mere tag concurrence or the mechanical result.
   if(old.status==='mechanically-valid'&&old.review){
    const shortfall=partial[saved.arm].has(suffix);
    if(shortfall)assert(old.verdictCorrect&&old.a0Correct&&old.review.attributionCorrect&&!old.fullCorrect&&cell.status==='mechanically-valid');
    const kind=old.fullCorrect?'supported':shortfall?'incomplete':'meaning-error';
    const omissions=old.fullCorrect?[]:old.behaviorOmitted?['present-behavior']:
     !old.a0Correct?['own-position']:old.id.endsWith(':listening')&&old.reference.verdict==='counter'?['condition']:['necessary-explanation'];
    finding={kind,rule:RULE_KEYS[cell.center],reason:old.review.notes,passageIds:gradeIDs(target,old),omissions,
     independentlyConfirmed:kind!=='meaning-error',verifiedVerdict:old.reference.verdict,verifiedA0:old.reference.abstainReason===A0,
     errorDemonstrated:kind==='meaning-error'};
   }
   const grade=gradeFinding(plan,target,cell,finding);
   cells.push({arm:saved.arm,id:old.id,language:old.language,sourceReceipt:sha256,
    historicalMechanical:old.status,historicalWasIntegral:old.fullCorrect,mechanicalWithoutReferences:{status:cell.status,reason:cell.reason},
    reviewed:grade});
  }
 }
 assert.equal(cells.length,192);
 const summary=Object.fromEntries(['control','memory'].map(arm=>{
  const rows=cells.filter(x=>x.arm===arm);
  const roll=r=>({planned:r.length,states:Object.fromEntries(['1','0.5','0','technical-missing','technical-invalid','unverified']
   .map(k=>[k,r.filter(c=>scoreKey(c.reviewed)===k).length])),
   mechanicalRecovered:r.filter(c=>c.historicalMechanical!=='mechanically-valid'&&c.mechanicalWithoutReferences.status==='mechanically-valid').map(c=>c.id),
   mechanicalLost:r.filter(c=>c.historicalMechanical==='mechanically-valid'&&c.mechanicalWithoutReferences.status!=='mechanically-valid').map(c=>c.id)});
  return [arm,{...roll(rows),byLanguageCenter:Object.fromEntries(['ro','en'].map(l=>[l,Object.fromEntries(Object.keys(RULE_KEYS).map(c=>[c,roll(rows.filter(x=>x.language===l&&x.id.endsWith(':'+c)))]))]))}];
 }));
 return {archiveSealSha256:historical.sealSha256,historicalReviewSha256:historical.manualReviewSha256,legacyScoresUnchanged:true,
  providerCalls:0,provenance:'Frozen first responses from the v3/v4 QA run, re-decoded without references. Rubric uses archived independent-of-generator AI editorial review and fixed references; newly mechanically eligible rows are unverified.',
  summary,cells,existingEightCenterProjection:historical.display.reference};
}
