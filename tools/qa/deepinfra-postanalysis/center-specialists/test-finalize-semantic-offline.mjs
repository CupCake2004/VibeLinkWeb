import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build,synthesis,annotate} from './finalize-semantic-offline.mjs';
import {evaluate,full} from './review.mjs';
import {SEMANTIC} from './contract.mjs';
import {sha} from '../prepare-paired-details.mjs';
const x=await build(),r=x.comparison;
test('all252 saved outputs reviewed,42 wholeBs,six requested centers,zero new calls',()=>{
 assert.equal(x.rows.length,252);assert.equal(x.review.completed,true);assert(x.review.sections.every(s=>s.allAssertionsInspected&&s.claims.length));assert.equal(new Set(x.rows.map(s=>s.target)).size,42);for(const t of x.c.targets)assert.deepEqual(x.rows.filter(s=>s.target===t.key).map(s=>s.center).sort(),[...SEMANTIC].sort());assert.equal(x.results.length,252);
});
test('lossless UTF16 partitions preserve all prose,quotes,negations and raw source hashes',()=>{
 for(const s of x.review.sections){const row=x.rows.find(row=>row.id===s.id);assert.equal(s.sourceTextSha256,sha(row.text));assert.equal(s.claims.map(cl=>cl.text).join(''),row.text);let end=0;for(const cl of s.claims){assert.equal(cl.start,end);assert.equal(cl.text,row.text.slice(cl.start,cl.end));end=cl.end;}assert.equal(end,row.text.length);}
});
test('230 original and22 continued records retain their own manifests,no usable reply replacement',()=>{
 assert.equal(x.rows.filter(s=>s.outputCeiling===2304).length,230);assert.equal(x.rows.filter(s=>s.outputCeiling===8192).length,22);for(const row of x.rows){assert.equal(row.source.manifestSha256,row.outputCeiling===8192?x.raw.manifestSha256:x.raw.manifest.parentManifestSha256);const q=x.c.manifest.requests.find(q=>q.id===row.request);assert.equal(row.participant,q.participant);assert.equal(row.center,q.center);assert.equal(row.target,q.target);assert.equal(row.source.headerParser,false);}
});
test('all147 fixed events,36 important and105 controls remain distinct;no technical absence becomes abstain',()=>{
 assert.equal(r.events.length,147);assert.equal(r.events.filter(e=>e.important).length,36);assert.equal(r.controls.length,105);assert.equal(r.candidate.full+r.candidate.partial+r.candidate.omitted+r.candidate.unavailable,147);assert.equal(r.candidate.unavailable,0);assert.equal(r.technical.usable,252);assert.equal(r.controls.filter(c=>c.status==='unavailable').length,0);
});
test('baseline editorial scores and operational references preserved,not re-adjudicated',()=>{
 assert.deepEqual([r.base.full,r.base.partial,r.base.omitted,r.base.importantRecovered,r.base.unsupported,r.base.assertions],[132,10,5,36,26,260]);assert.equal(r.sensitivity.excludedIds.length,7);assert.equal(x.supplemental.issues.additional.relabel,false);assert.equal(x.c.references.length,252);assert(x.review.provenance.includes('Not blind'));
});
test('explicit AI grades,not keyword classifier;conclusion,explanation and source remain separate',()=>{
 const own=r.claims.filter(c=>c.target==='NEW-RO-02:t11'&&c.center==='continuity');assert(own.some(c=>c.correct&&!c.explanationCorrect));assert(own.some(c=>!c.correct&&c.note.includes('stăpânirea')));const source=r.claims.find(c=>c.target==='FRESH-EN-02:t1'&&c.center==='continuity');assert(source.correct);assert.equal(source.actorAndSourceCorrect,false);assert.equal(full(source),false);assert(r.claims.every(c=>typeof c.note==='string'&&c.note.length));
});
test('recovered events require their own fully supported atomic claim;weak verdict or exact quote insufficient',()=>{
 for(const e of r.events.filter(e=>e.status==='recovered'))assert(e.claimIds.some(id=>r.claims.some(c=>c.id===id&&full(c)&&c.kind==='behavior'&&c.polarity===e.label)));assert.equal(r.events.find(e=>e.id==='NEW-RO-02:t6:clarity').status,'partial');assert.equal(r.controls.find(e=>e.id==='CA-NEW-EN-01:t3:reflection').status,'unjustified-behavior');
});
test('same mechanical evaluator rejects skipped prose,reassigned center or fakefull credit',()=>{
 const review=structuredClone(x.review);review.sections[0].claims[0].start=1;assert.throws(()=>evaluate(x.c,x.results,x.rows,review));const wrong=structuredClone(x.review);wrong.sections[0].claims[0].center='expression';assert.throws(()=>evaluate(x.c,x.results,x.rows,wrong));const fake=structuredClone(x.review),e=fake.events.find(e=>e.id==='NEW-RO-02:t1:listening');Object.assign(e,{status:'recovered',meaningMatches:true,verdictCorrect:true,explanationCorrect:true,evidenceSufficient:true,actorAndSourceCorrect:true,claimIds:[fake.sections.find(s=>s.id===e.id).claims[0].id]});assert.throws(()=>evaluate(x.c,x.results,x.rows,fake));
});
test('quotes literal only,base full analysis counted once,target prefixes nofuture',()=>{
 assert.deepEqual([x.supplemental.citations.base.exact,x.supplemental.citations.base.total],[69,78]);assert.deepEqual([x.supplemental.citations.candidate.exact,x.supplemental.citations.candidate.total],[308,335]);for(const s of x.supplemental.citations.bySection){const t=x.c.targets.find(t=>s.id===t.key+':'+x.rows.find(r=>r.id===s.id).center);for(const q of s.occurrences.filter(q=>q.exact))for(const source of q.sourceMessages)assert(t.eligible_ids.includes(source.id));}
});
test('consolidated scores,paired corrections/regressions and subgroup counts are reproducible',()=>{
 assert.deepEqual([r.candidate.full,r.candidate.partial,r.candidate.omitted,r.candidate.importantRecovered,r.candidate.unsupported,r.candidate.assertions],[118,20,9,34,43,273]);assert.equal(r.corrections.length,6);assert.equal(r.regressions.length,20);assert.equal(r.candidate.full-r.base.full,r.corrections.length-r.regressions.length);for(const kind of ['center','language','conversationId'])assert.equal(r.strata.filter(s=>s.kind===kind).reduce((n,s)=>n+s.candidate.full,0),r.candidate.full);assert.equal(r.strata.filter(s=>s.kind==='center-language').reduce((n,s)=>n+s.candidate.unsupported,0),43);
});
test('same gates decidefail,no selection by center,no next architecture or product acceptance',()=>{
 assert.deepEqual(r.decision.gates,{strictBehaviorGain:false,allImportantPreserved:false,noMoreUnsupported:false,all252Technical:true});assert.equal(r.decision.advance,false);assert.equal(r.decision.chosenForSubsequentV1Work,'direct-Llama-parser-v3');assert.equal(r.decision.nextExperimentAuthorized,false);assert.equal(r.decision.productAccepted,false);assert.equal(r.attemptHistory.originalTechnicalGatePassed,false);assert.equal(r.attemptHistory.mixedCeilings,true);
 assert(x.c.baselineClaims.some(cl=>cl.target==='CA-NEW-EN-01:t3'&&cl.center==='reflection'&&!cl.correct));assert(synthesis(x).includes('Eroare păstrată,nu regresie nouă:CA-NEW-EN-01:t3'));assert(r.regressions.some(e=>e.id==='CA-NEW-EN-01:t9:continuity'));assert(synthesis(x).includes('Regresie:CA-NEW-EN-01:t9'));
});
test('both paid attempts for207 retained in253 attempts;cost and reservations never confused',()=>{
 assert.equal(x.resources.totalAttempts,253);assert.equal(x.resources.distinctUsableResults,252);assert.equal(x.resources.providerEstimatedKnownUSD,.03687448);assert.equal(x.resources.usageCostMicroUSD,37002);assert.equal(x.resources.cumulativeReservedMicroUSD,3332761);assert.equal(x.resources.actualInvoiceUSD,null);assert.equal(x.resources.conversations.find(c=>c.id==='CA-NEW-EN-01').specialistAttempts,73);assert.equal(x.resources.conversations.reduce((n,c)=>n+c.specialistAttempts,0),253);
});
test('deterministic participant view keeps all252 original texts and all8centers,without scores orfilter',()=>{
 assert.equal(r.presentation.participants.length,8);let n=0;for(const p of r.presentation.participants){assert.equal(Object.keys(p.centers).length,8);for(const center of SEMANTIC)for(const row of p.centers[center].records){n++;assert.equal(row.participant,p.participant);assert.equal(row.conversationId,p.conversationId);assert.equal(row.text,x.rows.find(s=>s.id===row.id).text);}assert.equal(p.centers.rhythm.interpretationAccepted,false);assert.equal(p.centers.reciprocity.kind,'existing-local-calculator');}assert.equal(n,252);assert.equal(r.presentation.extraModelCalls,0);assert.equal(r.presentation.filterApplied,false);
});
test('snapshot sources and previous technicalcheckpoint unchanged throughoffline build',async()=>{
 for(const p of x.originals){const b=await readFile(p.path);assert.equal(sha(b),p.sha256);assert.equal(b.length,p.bytes);}assert(synthesis(x).includes('Relectură AI completă'));assert(synthesis(x).includes('nu evaluare umană independentă'));assert(synthesis(x).includes('Candidatul nu avansează'));
});
