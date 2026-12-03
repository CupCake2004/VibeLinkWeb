import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {decodeObservations,gradeFinding} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {inspectCitationAndSources} from '../../../../../../functions/postanalysis-adaptive/citation-audit.mjs';
import {makeLocalWitnessVerifier} from '../../../../../../functions/postanalysis-adaptive/semantic-witness.mjs';
import {OUT as HISTORICAL,readSealedPair} from './run-pair.mjs';

export const OUTPUT=fileURLToPath(new URL('../../../../../../output/private-evaluation/2026-11-21-analysis-v1-witness-offline-1/',import.meta.url));
const digest=x=>createHash('sha256').update(x).digest('hex');
const json=x=>JSON.stringify(x,null,2)+'\n';
const expectedHistorical={
 'CONCLUZIE.md':'d16d5915783f460d71148c498e4f000c5fbb9e84377b5bcf5c6fd5e613208b57',
 'report-offline.json':'3b7ee2d864772a8482512c6d6e9a01d8d74b646cc8fc14f6f7411d28816ef917',
 'editorial-review.json':'32c2351e61d3195fee0c67b3025d24b80773e88bcc63714f57d06fc8611e7caa',
};
const rowKey=(arm,analysisId,contributionId,center)=>[arm,analysisId,contributionId,center].join('/');
export function evaluate(rows){
 const n=fn=>rows.filter(fn).length;
 return {total:rows.length,mechanicallyValid:n(r=>r.cell.status==='mechanically-valid'),
  historicalIntegral:n(r=>r.historical.score===1),historicalPartial:n(r=>r.historical.score===0.5),
  historicalWrong:n(r=>r.historical.score===0),technical:n(r=>r.cell.status!=='mechanically-valid'),
  confirmed:n(r=>r.local.score===1),incomplete:n(r=>r.local.score===0.5),rejected:n(r=>r.local.score===0),
  unverified:n(r=>r.local.status==='unverified'),unverifiedHistoricalIntegral:n(r=>r.local.status==='unverified'&&r.historical.score===1),
  unverifiedHistoricalWrong:n(r=>r.local.status==='unverified'&&r.historical.score===0),
  unverifiedHistoricalPartial:n(r=>r.local.status==='unverified'&&r.historical.score===0.5),
  structuralOnlyWouldPassWrong:n(r=>r.cell.status==='mechanically-valid'&&r.historical.score===0),
  verifierFullyAcceptedWrong:n(r=>r.local.score===1&&r.historical.score===0),
  verifierAcceptedNotIntegral:n(r=>r.local.score===1&&r.historical.score!==1),
  verifierWrongButPartial:n(r=>r.local.score===0.5&&r.historical.score===0),
  verifiedRejectionOfGood:n(r=>r.local.score===0&&r.historical.score===1),
  verifiedDowngradeOfGood:n(r=>r.local.score===0.5&&r.historical.score===1),
  verifiedRejectionOfWrong:n(r=>r.local.score===0&&r.historical.score===0)};
}

export async function replayWitness(){
 const {p,sealSha256,receipts}=await readSealedPair(),verifier=makeLocalWitnessVerifier(),rows=[];
 assert.equal(sealSha256,'9500878710770dd00f743d2815d26d8b14b24b409fa82c875967575ebe5ea553');
 for(const q of p.parts){
  const {target,plan,slot}=q,r=receipts.get(slot.key);
  const raw=JSON.parse(r.rawEnvelope).choices[0].message.content;
  const object=JSON.parse(raw),cells=decodeObservations(plan,target,raw);
  const findings=await verifier.review({plan,target,cells});
  for(const cell of cells){
   const {center}=cell,rawObservation=object.observations[center]??null;
   rows.push({key:rowKey(slot.arm,slot.analysisId,target.id,center),slotKey:slot.key,arm:slot.arm,analysisId:slot.analysisId,
    language:slot.language,target:target.id,center,originalObservation:rawObservation,rawEnvelopeSha256:digest(r.rawEnvelope),
    cell,mechanical:inspectCitationAndSources(plan,target,rawObservation,{inventoryOutsidePrefix:true}),finding:findings[center]??null,
    local:gradeFinding(plan,target,cell,findings[center])});
  }
 }
 assert.equal(rows.length,192);assert.equal(new Set(rows.map(r=>r.key)).size,192);
 // The checker and digest are fixed BEFORE joining any editorial grades. Its
 // input is the original prefix and reply, not a reference or old finding.
 const witnessDigest=digest(json(rows));
 const sealedFiles={};
 for(const [file,sha] of Object.entries(expectedHistorical)){
  const bytes=await readFile(join(HISTORICAL,file));
  assert.equal(digest(bytes),sha,'historical file changed: '+file);
  sealedFiles[file]=bytes;
 }
 const original=JSON.parse(sealedFiles['report-offline.json']);
 assert.equal(original.sealSha256,sealSha256);assert.equal(original.rows.length,192);assert.equal(original.advances,false);
 const historicMap=new Map(original.rows.map(r=>[rowKey(r.arm,r.analysisId,r.contributionId,r.center),r]));
 const joined=rows.map(r=>{
  const h=historicMap.get(r.key);assert(h);
  return {...r,historical:{score:h.grade.score,status:h.grade.status,reason:h.grade.reason,verdictAgreed:h.verdictAgreed,important:h.important}};
 });
 const summary=evaluate(joined),groups=(items,key)=>Object.fromEntries(items.map(v=>[v,evaluate(joined.filter(key(v)))]));
 const quotesByState={};
 for(const row of joined)for(const q of row.mechanical.quotes)quotesByState[q.state]=(quotesByState[q.state]??0)+1;
 return {method:'frozen historical A/B; offline mechanical and narrow source witnesses before independent historical editorial join',
  providerCalls:0,holdout100Started:false,productIndicatorsEnabled:false,sourceSealSha256:sealSha256,historicalFileSha256:expectedHistorical,
  verifier:verifier.id,witnessBeforeEditorialSha256:witnessDigest,summary,
  byCenter:groups(SEMANTIC,c=>r=>r.center===c),byArm:groups(['current','essential'],a=>r=>r.arm===a),
  byCenterArm:groups(SEMANTIC.flatMap(c=>['current','essential'].map(a=>a+'/'+c)),x=>r=>x===r.arm+'/'+r.center),
  byCenterLanguage:groups(SEMANTIC.flatMap(c=>['ro','en'].map(l=>l+'/'+c)),x=>r=>x===r.language+'/'+r.center),
  quotes:{observationsWithoutDetectedQuote:joined.filter(r=>!r.mechanical.quotedTextFound).length,byState:quotesByState,
   explicitAuthorMismatches:joined.flatMap(r=>r.mechanical.quotes).filter(q=>q.namedAuthorMatches===false).length},
  structural:p.structures,rows:joined};
}

export async function saveWitnessArtifact(name,value){
 assert(/^[a-z][a-z-]*\.json$/u.test(name));
 await mkdir(OUTPUT,{recursive:true});
 const file=join(OUTPUT,name),bytes=json(value);
 try{await writeFile(file,bytes,{flag:'wx'});}
 catch(err){if(err.code!=='EEXIST')throw err;assert.equal(await readFile(file,'utf8'),bytes,'artifact differs; do not overwrite');}
}
