import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {finalize,MARKS,EVIDENCE,sections} from './finalize-criterion-check.mjs';
import {RUN,BASE} from './probe-criterion-check.mjs';
import {sha} from './prepare-paired-details.mjs';
const c=await finalize();
test('all 24 receipts and source texts verified without new inference',()=>{
 assert.equal(c.verification.newPaidCalls,0);assert.equal(c.verification.receiptsReproduced,24);assert.equal(c.verification.sourceAnalysesPreserved,24);
 assert.equal(c.summary.technical.completeCandidateReplies,24);assert.equal(c.summary.technical.JSONConforming,24);assert.equal(c.summary.technical.technicalUnavailable,0);
});
test('96 new manual judgments and 96 unmodified baseline judgments, no omitted failures',async()=>{
 assert.equal(MARKS.length,24);assert.equal(EVIDENCE.length,24);assert.equal(c.review.rows.length,96);assert.equal(c.pairs.length,96);
 const old=JSON.parse(await readFile(join(BASE,'semantic-judgments.json'),'utf8'));
 for(const p of c.pairs)assert.deepEqual(p.baseline,old.rows.find(x=>x.arm==='base'&&x.targetId===p.targetId&&x.center===p.center));
 for(const[i,m]of MARKS.entries()){assert.match(m[0],/^[SCA?]{4}$/);assert.match(m[1],/^[01]{4}$/);assert.match(EVIDENCE[i],/^[01]{4}$/);}
});
test('claim extraction is lossless, including genitive/standalone center headings',()=>{
 for(const r of c.responses){const s=sections(r.analysis);assert.deepEqual(s.map(x=>x.center),['clarity','continuity','listening','expression']);assert.equal(s.map(x=>x.claim).join(''),r.analysis);
  for(const cell of c.review.rows.filter(x=>x.request===r.request))assert.equal(cell.claimAsWritten,r.analysis.slice(cell.claimStartUTF16,cell.claimEndUTF16));}
});
test('wrong-axis continuity remains inconclusive, not favorable abstention',()=>{
 const rows=c.review.rows.filter(x=>x.interpretedLabel===null);assert.equal(rows.length,3);
 assert.deepEqual(rows.map(x=>[x.request,x.center]),[['03','continuity'],['04','continuity'],['06','continuity']]);
 assert(rows.every(x=>x.reference==='support'&&!x.conclusionAgreement&&!x.technicalUnavailable));
});
test('reference labels and boundary flags unchanged, full denominators retained',async()=>{
 const refs=JSON.parse(await readFile(join(RUN,'references.json'),'utf8'));assert.equal(refs.length,96);
 for(const p of c.pairs){const r=refs.find(x=>x.targetId===p.targetId&&x.center===p.center);assert.equal(p.reference,r.label);assert.equal(p.referenceBoundary,r.boundary);}
 assert.equal(c.pairs.filter(p=>p.referenceBoundary).length,4);assert.equal(c.review.rows.filter(r=>r.referenceBoundary).length,4);
});
test('verdict/evidence/explanation remain separate for generic acknowledgment',()=>{
 const r=c.review.rows.find(x=>x.request==='09'&&x.center==='clarity');assert.equal(r.conclusionAgreement,true);assert.equal(r.evidenceSufficient,true);
 assert.equal(r.concreteCorrectExplanation,false);assert.equal(r.fullySupported,false);
 const l=c.review.rows.find(x=>x.request==='09'&&x.center==='listening');assert.equal(l.conclusionAgreement,false);assert.equal(l.unjustifiedObservation,true);
});
test('retains original quote metric without silently accepting all extra quotes',()=>{
 const r=c.review.rows.find(x=>x.request==='17'&&x.center==='expression');assert.equal(r.fullySupported,true);
 assert(r.ownQuoteAudit.some(q=>!q.exact));assert.equal(r.verifiedRelevantBQuoteInAnalysis,true);
 const missing=c.review.rows.find(x=>x.request==='06'&&x.center==='expression');assert.equal(missing.conclusionAgreement,true);assert.equal(missing.fullySupported,false);
 assert.equal(c.summary.resources['criterion-check'].exactQuotes,47);assert.equal(c.summary.resources['criterion-check'].quoteOccurrences,50);
});
test('case and punctuation differences remain literal failures, no repair',()=>{
 const q=c.summary.resources['criterion-check'].nonliteral;assert.equal(q.length,3);assert.deepEqual(q.map(x=>x.request),['01','17','19']);
 assert(q[0].quote.endsWith('fotografie.'));assert(q[1].quote.startsWith('Pentru mine'));assert(q[2].quote.startsWith('discuția'));
});
test('all paired corrections/regressions reconcile by axis',()=>{
 const s=c.summary;for(const[axis,key]of [['conclusion','conclusionAgreement'],['explanation','correctGroundedConclusionAndExplanation'],['full','fullySupported']])assert.equal(s.aggregate['criterion-check'][key]-s.aggregate.base[key],s.changes[axis].corrections-s.changes[axis].regressions);
 assert.deepEqual(s.changes.conclusion,{corrections:2,regressions:5});
});
test('per-center/language matrices contain all 12 cells, expression stays binary',()=>{
 for(const arm of ['base','criterion-check']){let n=0,agree=0,full=0;for(const l of ['ro','en'])for(const center of ['clarity','continuity','listening','expression']){
  const m=c.summary.grouped[arm][l][center];assert.equal(m.n,12);assert.equal(Object.values(m.confusion).flatMap(x=>Object.values(x)).reduce((a,b)=>a+b,0),12);
  if(center==='expression')assert.deepEqual(Object.keys(m.byClass),['support','abstain']);n+=m.n;agree+=m.conclusionAgreement;full+=m.fullySupported;}
  assert.equal(n,96);assert.equal(agree,c.summary.aggregate[arm].conclusionAgreement);assert.equal(full,c.summary.aggregate[arm].fullySupported);}
});
test('protection inventory reports actual lost recognized cases, not totals only',()=>{
 assert.equal(c.summary.protection.recognized.baselineN,54);assert.equal(c.summary.protection.recognized.preserved,53);
 assert.deepEqual(c.summary.protection.recognized.lost.map(x=>[x.target,x.center]),[['NEF-03-ro','continuity']]);
 assert.equal(c.summary.protection.grounded.baselineN,52);assert.equal(c.summary.protection.grounded.preserved,50);
 assert.equal(c.summary.protection.abstentions.baselineN,21);assert.equal(c.summary.protection.abstentions.preserved,17);
});
test('same predeclared selection gate rejects candidate; no 90/92 threshold',async()=>{
 const p=JSON.parse(await readFile(join(RUN,'protocol.json'),'utf8'));assert.equal(c.summary.selection,p.selection);
 assert.equal(c.summary.decision.advance,false);assert.equal(c.summary.decision.productAccepted,false);assert.equal(c.summary.decision.noAutomaticNextExperiment,true);
 assert(c.summary.decision.gateRegressions.some(x=>x.center==='continuity'&&x.language==='ro'));
 assert(c.summary.decision.gateRegressions.some(x=>x.center==='listening'&&x.language==='en'));
});
test('known estimates and unknown billing remain separate',()=>{
 assert.equal(c.summary.resources['criterion-check'].actualChargeUSD,null);assert(Math.abs(c.summary.resources['criterion-check'].providerEstimatedCostUSD-.0049834)<1e-10);
 assert.equal(c.summary.candidateBatchElapsedMs,232010.9835);assert(c.summary.limitations.some(x=>x.includes('historical base')));
});
test('all prepared hashes still match despite completion; no old report altered',async()=>{
 const mb=await readFile(join(RUN,'manifest.json'));assert.equal(sha(mb),c.summary.manifestSha256);
 const m=JSON.parse(mb);for(const f of m.artifacts)assert.equal(sha(await readFile(join(RUN,f.path))),f.sha256);
 const old=JSON.parse(await readFile(join(BASE,'verification.json'),'utf8'));for(const f of old.outputs)assert.equal(sha(await readFile(join(BASE,f.path))),f.sha256);
});
