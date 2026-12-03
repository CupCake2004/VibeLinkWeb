import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,readFile,writeFile,unlink,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepareDirect} from '../../../../../../../functions/postanalysis-direct/plan.mjs';
import {digest,pretty} from '../../plan.mjs';
import {decodeObservationReply} from '../../adapter.mjs';
import {buildMemoryRequest,MEMORY} from '../memory.mjs';
import {revisionSource,heldLedger} from './revision-trial.mjs';
import {loadReplay,compareModes} from './omega-replay.mjs';
import {bindRevision,runOneRevision,templateReview,compareRevision,saveVerifiedLesson,loadVerifiedLibrary} from './revision.mjs';
import {initialDensity,projector,traceExpectation,updateDensity,relationEffects,exactContrastDemo,makeEngine} from './omega-v2.mjs';

const near=(x,y)=>assert(Math.abs(x-y)<1e-10,`${x} != ${y}`);
const archive=await revisionSource(),replay=await loadReplay();

test('complex dagger, normalization, zero, mixing and trace are exact on controls',()=>{
 const v=[1,[0,1],0,0,0],p=projector(v),base=initialDensity(),full=updateDensity(base,v,.35);
 assert.deepEqual(p[0][1],[0,-.5]);assert.deepEqual(p[1][0],[0,.5]);
 near(traceExpectation(p,p),1);
 const diag=updateDensity(base,v,.35,{diagonal:true});
 near(traceExpectation(p,full.after),.48);near(traceExpectation(p,diag.after),.305);
 near(full.after.reduce((s,row,i)=>s+row[i][0],0),1);
 const second=updateDensity(full.after,v,.35), secondDiag=updateDensity(diag.after,v,.35,{diagonal:true});
 near(traceExpectation(p,second.after),.662);near(traceExpectation(p,secondDiag.after),.37325);
 const skipped=updateDensity(full.after,[0,0,0,0,0],.35);
 assert(!skipped.updated);assert.deepEqual(skipped.after,full.after);
 assert.deepEqual(updateDensity(base,v,0).after,base);
 assert.deepEqual(updateDensity(base,v,1).after,p);
 near(traceExpectation(projector([1e150,0,0,0,0]),projector([1e-150,0,0,0,0])),1);
 assert.throws(()=>updateDensity(base,v,1.01));
});

test('contrast uses the same relation and fixed B, detects close alternatives, cannot punish receipt',()=>{
 const q=exactContrastDemo();
 assert.equal(q.fixture.b.text,'Îți spun după ce termini');
 near(q.sameSupportRelation[0].delta,5/9);near(q.sameSupportRelation[1].delta,-5/9);
 near(q.sameCounterRelation[0].delta,-5/9);near(q.sameCounterRelation[1].delta,5/9);
 assert.equal(q.sameSupportRelation[1].alternativeAhead,true);
 assert.equal(q.nearTie.ambiguous,true);assert.equal(q.nearTie.delta,0);
 assert.equal(q.acknowledgement.actual.score,null);assert.equal(q.acknowledgement.delta,null);
 assert.equal(q.acknowledgement.verdict,null);assert.equal(q.acknowledgement.changesVerdict,false);
});

test('same 192 sealed cells in three arms, isolated by owner and without changing decisions or bars',()=>{
 const z=compareModes(replay);
 assert.equal(z.rows.length,192);assert.equal(z.providerCalls,0);
 for(const r of z.rows){
  assert.equal(r.modes.off.changesVerdict,false);assert.equal(r.modes.diagonal.declared,r.modes.full.declared);
  if(r.modes.full.reason){assert.deepEqual(r.modes.full.stateAfter,r.modes.full.stateBefore);assert.equal(r.modes.full.scores,null);}
  for(const [i,row] of r.modes.full.stateAfter.entries())near(row[i],r.modes.diagonal.stateAfter[i][i]);
 }
 for(const a of Object.values(z.byArmCenter))assert.equal(Object.keys(a).length,6);
 assert(z.structural.every(r=>r.reciprocity.value===50&&r.rhythm.value===5));
 assert.equal(z.semanticGainMeasured,false);
 const {part,cells}=replay.saved.find(r=>r.cells.some(c=>c.observation?.sources.length&&c.status==='mechanically-valid'));
 const sample=cells.find(c=>c.status==='mechanically-valid'&&c.observation?.sources.length&&c.observation.verdict==='support');
 const engine=makeEngine('full'),bad=structuredClone(sample);bad.observation.sources[0].messageId='never-in-prefix';
 assert.throws(()=>engine({plan:part.plan,target:part.target,cell:bad}),/source-not-eligible/);
 const reply=engine({plan:part.plan,target:part.target,cell:sample});
 const expected=traceExpectation(relationEffects(sample.center).effects.support,updateDensity(initialDensity(),reply.vector,.35).after);
 near(reply.scores.support,expected);
 assert.throws(()=>engine({plan:part.plan,target:part.target,cell:sample}),/duplicate/);
});

test('Qwen and Llama bind exact original prefix and feedback; future source and holdout are refused',()=>{
 const {scope,initialWire,body,initialSha,feedback,text}=archive;
 const e=JSON.parse(JSON.parse(archive.initialReceipt).rawEnvelope);
 const args={...scope,initialWire,initialEnvelope:JSON.stringify(e),feedback,model:'qwen'};
 assert.deepEqual(archive.revision.messages.slice(0,2),body.messages);
 for(const label of scope.plan.targets.map(x=>x.key))assert(label.startsWith('V1-HOLDOUT-'));
 assert.throws(()=>bindRevision({...args,feedback:{...feedback,initialSha:'wrong'}}),/feedback-hash/);
 const after=structuredClone(feedback);after.findings[0].anchors[0].id='future';
 assert.throws(()=>bindRevision({...args,feedback:after}),/anchor-outside-prefix/);
 assert.throws(()=>bindRevision({...args,...replay.saved[0].part}),/development-only/);
 const llama=buildMemoryRequest(scope.plan,scope.target,{model:'llama',arm:'control'}).body,wire=Buffer.from(JSON.stringify(llama));
 const ret=bindRevision({...scope,model:'llama',initialWire:wire,initialEnvelope:JSON.stringify({...e,model:llama.model}),
  feedback:{...feedback,initialSha:digest(wire),replySha:digest(text)}});
 assert.equal(ret.revision.model,llama.model);assert.equal(archive.initialSha,initialSha);
});

async function scratch(t){
 const dir=await mkdtemp(join(tmpdir(),'vibelink-cm-extension-'));
 t.after(async()=>{
  for(const f of ['request-revision.json','dispatch.json','receipt-revision.json','library-next.json','lesson-promotion.json']){
   try{await unlink(join(dir,f));}catch(e){if(e.code!=='ENOENT')throw e;}
  }
  await rmdir(dir);
 });
 return dir;
}

test('one dispatch after durable marker even when the transport fails',async t=>{
 const dir=await scratch(t);await writeFile(join(dir,'request-revision.json'),archive.revisionWire,{flag:'wx'});
 let calls=0;
 const args={dir,slot:archive.slot,send:async bytes=>{
  ++calls;assert.equal(digest(bytes),archive.revisionSha);
  assert.equal(JSON.parse(await readFile(join(dir,'dispatch.json'))).requestSha256,archive.revisionSha);
  throw Error('mock disconnect');
 },assess:x=>x};
 const failure=await runOneRevision(args);assert.equal(failure.error,'transport-unknown-after-dispatch');
 assert.equal(JSON.parse(await readFile(join(dir,'receipt-revision.json'))).requestSha256,archive.revisionSha);
 await assert.rejects(runOneRevision(args),e=>e.code==='EEXIST');assert.equal(calls,1);
});

function mockedReview({collateral=false}={}){
 const p=archive,o=JSON.parse(p.text);
 o.observations.listening={verdict:'abstain',justification:'A confirmă primirea; B schimbă tema fără dovadă că încalcă o cerință din A.',messageIds:[]};
 if(collateral){
  o.observations.continuity.verdict='abstain';o.observations.continuity.messageIds=[];
 }
 const receipt={requestSha256:p.revisionSha,...decodeObservationReply(p.scope.plan,p.scope.target,JSON.stringify(o))};
 const receiptSha=digest(pretty(receipt));
 const review=templateReview({...p,receipt,receiptSha});review.reviewer={...review.reviewer,status:'verified',by:'Mock QA, not a model result'};
 for(const c of review.cells){
  c.review=p.before.find(x=>x.center===c.center).review;
  if(c.center==='listening'||collateral&&c.center==='continuity')c.review={attributionCorrect:true,evidence:'not-applicable',
   justificationCorrect:c.center==='listening',counterDemonstrated:null,absenceOrUncertaintyReal:c.center==='listening',notes:'Synthetic offline test only'};
 }
 return {...p,receipt,receiptSha,review};
}

test('a saved/reloaded lesson needs separate approval and changes no old or frozen library',async t=>{
 const dir=await scratch(t),invalid=compareRevision(mockedReview({collateral:true})),valid=compareRevision(mockedReview());
 assert.equal(invalid.promotionAllowed,false);assert.deepEqual(invalid.technicalOrRegression,['continuity']);
 assert.equal(valid.promotionAllowed,true);assert.equal(valid.cells.find(c=>c.center==='listening').status,'corrected');
 await assert.rejects(saveVerifiedLesson({dir,result:invalid,editorialApproval:'APPROVE_FICTIONAL_LESSON'}),/not-editorially-approved/);
 await assert.rejects(saveVerifiedLesson({dir,result:valid,editorialApproval:'no'}),/not-editorially-approved/);
 const s=await saveVerifiedLesson({dir,result:valid,editorialApproval:'APPROVE_FICTIONAL_LESSON'});
 const next=await loadVerifiedLibrary(dir,s.sha);assert.equal(next.lessons.length,13);assert.equal(MEMORY.lessons.length,12);
 const bytes=await readFile(join(dir,'library-next.json'),'utf8');assert(!bytes.includes(archive.text));
 assert(!bytes.includes('Apropo de ceva fără legătură: câte stele'));
 assert(!bytes.includes('snapshotDigest'));
 const plan=prepareDirect({mode:'fictional-replay',status:'ended',id:'CM-DEV-NEXT-LESSON',language:'ro',revision:1,participants:['P1','P2'],
  messages:['Bine, confirm.', 'Schimb: trec la alt subiect. Ce titlu alegem?'].map((text,i)=>({
   id:'m'+i,position:i,revision:1,kind:'text',confirmed:true,author:i===0?'P1':'P2',sentAtMs:1000+i,parts:[{id:'p'+i,text}]}))});
 const request=buildMemoryRequest(plan,plan.targets[1],{library:next});
 assert(request.selected.some(x=>x.id==='cm2-ro-listening-context'));
 await assert.rejects(loadVerifiedLibrary(dir,'0'.repeat(64)));
 await assert.rejects(saveVerifiedLesson({dir,result:valid,editorialApproval:'APPROVE_FICTIONAL_LESSON'}),e=>e.code==='EEXIST');
});

test('the budget carries forward the completed 32-call attempt and reserves one new revision only',async()=>{
 const h=await heldLedger();
 assert.equal(h.approvedCumulativeCapMicroUSD,3679323);
 assert.equal(h.ledger.conservativeHeldMicroUSD+h.pilotDeltaHeldMicroUSD,3679323);
 assert(archive.slot.inputGuard>16384&&archive.slot.inputGuard<=32768); // computes from the actual revision body
 assert.equal(archive.slot.outputMaximum,archive.body.max_tokens);
 assert.equal(archive.slot.reserveMicroUSD,3579);
});
