import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {buildReview} from './finalize-ca-comparison-ai.mjs';
import {RUN} from './probe-ca-comparison.mjs';
import {sha} from './prepare-paired-details.mjs';
const built=buildReview();

test('all32 received replies and every frozen source/artifact are intact; no extra request attempts',async()=>{
 const x=await built;assert.equal(x.results.length,32);assert(x.results.every(r=>r.completeReply));
 const names=await readdir(RUN),attempts=names.filter(n=>/^attempt-\d\d\.json$/u.test(n));assert.equal(attempts.length,32);
 for(const q of x.c.manifest.requests){const a=JSON.parse(await readFile(join(RUN,'attempt-'+q.id+'.json')));assert.equal(a.requestSha256,q.body.sha256);assert.equal(a.manifestSha256,x.c.manifestSha);
  const r=x.results.find(r=>r.request===q.id),raw=JSON.parse(r.rawEnvelope);assert.equal(raw.model,q.model);assert.equal(raw.choices[0].message.content,r.reply);assert.equal(raw.choices[0].finish_reason,'stop');}
});
test('348 planned sections,345 available, three technical gaps not labeled abstain',async()=>{
 const x=await built;assert.equal(x.rows.length,348);assert.equal(x.rows.filter(r=>r.text!==null).length,345);
 for(const s of x.review.sections){assert.equal(s.allAssertionsInspected,true);const r=x.rows.find(r=>r.id===s.id);assert.equal(s.sourceTextSha256,r.sourceTextSha256);if(r.text===null)assert.deepEqual(s.claims,[]);}
 assert.equal(x.comparison.events.filter(e=>e.status==='unavailable').length,1);assert.equal(x.comparison.commonAvailability[0].events.length,146);
});
test('review spans cover all original text exactly; overlap only explicit shared-predicate scopes',async()=>{
 const x=await built;
 for(const r of x.rows.filter(r=>r.text!==null)){const cs=x.review.sections.find(s=>s.id===r.id).claims;let cursor=0,restored='';
  for(const c of cs){assert.equal(c.text,r.text.slice(c.start,c.end));assert.equal(sha(r.text),r.sourceTextSha256);
   if(c.start<cursor){assert(cs.some(a=>a!==c&&a.start===c.start&&a.end===c.end&&JSON.stringify(a.messageIds)!==JSON.stringify(c.messageIds)),'unexpected-overlap');assert(c.semanticScope.startsWith('Separate conjunct'));continue;}
   assert.equal(c.start,cursor,'unreviewed-original-text');restored+=c.text;cursor=c.end;
  }assert.equal(cursor,r.text.length);assert.equal(restored,r.text);
 }
});
test('full event credit requires independent explanation/evidence/attribution; labels alone insufficient',async()=>{
 const x=await built;assert.equal(x.review.events.length,441);assert.equal(x.review.sequences.length,18);
 for(const e of x.review.events.filter(e=>e.status==='recovered')){
  assert(e.verdictCorrect&&e.explanationCorrect&&e.evidenceSufficient&&e.actorAndSourceCorrect);
  assert(e.claimIds.some(id=>{const c=x.comparison.claims.find(c=>c.id===id);return c.correct&&c.explanationCorrect&&c.evidenceRelevant&&c.evidenceSufficient&&c.actorAndSourceCorrect&&!c.futureKnowledge&&!c.contradiction;}));
 }
 const base=x.comparison.events.filter(e=>e.arm==='base');assert(base.filter(e=>e.verdictCorrect).length>base.filter(e=>e.status==='recovered').length);
 assert(base.filter(e=>e.evidenceSufficient).length>base.filter(e=>e.explanationCorrect).length);
});
test('fixed references/disputes untouched, ambiguous new-reference issue not auto-adjudicated',async()=>{
 const x=await built;assert.equal(x.c.references.length,252);assert.equal(x.c.references.filter(r=>r.referenceBoundary).length,7);
 const r=x.c.references.find(r=>r.id==='CA-NEW-RO-01:t8:listening');assert.equal(r.label,'support');assert.equal(r.referenceBoundary,false);
 const base=x.comparison.events.find(e=>e.arm==='base'&&e.id===r.id);assert.equal(base.status,'partial');assert.equal(base.verdictCorrect,true);
});
test('no CA arm passes frozen gates; common-availability losses also real, not caused only by parser',async()=>{
 const x=await built;
 for(const d of x.comparison.decisions){assert.equal(d.advance,false);assert.equal(d.guards.importantNonworse,false);assert.equal(d.guards.strictImportantGainBothNewLanguages,false);assert.equal(d.guards.noNewAttributionInstances,false);}
 const by=arm=>x.comparison.commonAvailability.find(s=>s.arm===arm).events.filter(e=>e.status==='recovered').length;
 assert(by('base')>by('ca-llama'));assert(by('base')>by('ca-qwen'));
});
