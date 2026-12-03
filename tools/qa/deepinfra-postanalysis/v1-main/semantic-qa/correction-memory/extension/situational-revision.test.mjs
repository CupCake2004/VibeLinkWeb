import assert from 'node:assert/strict';
import test from 'node:test';
import {digest} from '../../plan.mjs';
import {ledgerBeforeRevision,revisionInputs} from './situational-revision.mjs';
import {budgetFor,executeFrozen} from './guided-batch.mjs';
import {gradeGuided,template} from './guided-review.mjs';

const p=await revisionInputs();

test('all overlapping residuals are audited; six distinct contributions cover all adverse pairs',()=>{
 const {audit}=p;assert.equal(audit.rows.length,14);assert.equal(audit.coveredDistinctIssues,11);
 assert.equal(audit.rows.filter(x=>x.verdictAgreedWithoutFull).length,12);
 assert.equal(audit.rows.filter(x=>x.regressed).length,4);
 assert.equal(audit.rows.filter(x=>x.lostCoverage).length,1);
 assert(audit.rows.filter(x=>x.regressed||x.lostCoverage).every(x=>x.selected));
 assert.equal(audit.rows.filter(x=>!x.selected&&x.verdictAgreedWithoutFull).length,3);
 assert.equal(p.parts.length,6);assert.equal(p.parts.flatMap(x=>x.slot.initial.preserved).length,23);
 assert.equal(p.parts.flatMap(x=>x.slot.initial.corrections).length,13);
});

test('revisions match archived candidates verbatim, have exactly six distinct centers, and include only eligible feedback spans',()=>{
 for(const item of p.parts){
  const {slot,target}=item,body=JSON.parse(item.bytes),base=JSON.parse(item.rawRequest);
  const {messages:_,...opts}=base,{messages,...other}=body;
  assert.deepEqual(opts,other);assert.deepEqual(messages.slice(0,2),base.messages);
  assert.deepEqual(messages.map(m=>m.role),['system','user','assistant','user']);
  assert.equal(digest(messages[2].content),slot.initial.replySha256);
  assert.equal(messages[2].content,JSON.parse(JSON.parse(item.rawInitial).rawEnvelope).choices[0].message.content);
  assert.equal(item.feedback.cells.length,6);assert.equal(new Set(item.feedback.cells.map(c=>c.center)).size,6);
  assert(item.feedback.cells.every(c=>c.passages.every(m=>target.eligibleIds.includes(m.id))));
 }
 const repair=p.parts.find(x=>x.slot.target.endsWith('RO-02:t0'));
 assert.deepEqual(repair.slot.initial.originalInvalid,[{center:'expression',reason:'required-role-missing'}]);
 assert(repair.feedback.cells.find(x=>x.center==='expression').instruction.includes('respinsă tehnic'));
});

test('reserve carries the entire approved situational attempt; mock dispatch never retries',async()=>{
 const h=await ledgerBeforeRevision(),b=budgetFor(p.parts,h);assert.equal(h.approvedCumulativeCapMicroUSD,3807057);
 assert.equal(b.cumulativeCapMicroUSD,3807057+b.reserveMicroUSD);
 const sends=[],out=await executeFrozen({parts:p.parts,concurrency:1,limits:{},
  load:async s=>p.parts.find(x=>x.slot.key===s.key).bytes,dispatch:async()=>{},
  send:async(_b,x)=>{sends.push(x.slot.key);throw Error('synthetic-no-network');},
  save:async(x,wire)=>({entry:{key:x.slot.key,error:wire.error},stop:'synthetic-stop'})});
 assert.equal(sends.length,1);assert.equal(out.notSent.length,5);assert.equal(out.stop,'synthetic-stop');
});

test('offline report tolerates missing revisions without restoring original observations',()=>{
 const run={sealSha:'fixture-missing',seal:{elapsedMs:0,attempted:[]},receipts:new Map(),missingReceiptKeys:[]};
 const manual=template(p,run);manual.reviewer={...manual.reviewer,status:'verified',by:'mock-no-network'};
 const result=gradeGuided(p,run,manual);
 assert.equal(result.summary.categories.technical,36);assert.equal(result.summary.categories.preserved,0);
 assert.equal(result.editedOrRestoredAutomatically,false);
 assert.equal(result.structural.length,4);
});
