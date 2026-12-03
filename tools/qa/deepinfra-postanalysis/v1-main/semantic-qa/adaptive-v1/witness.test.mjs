import assert from 'node:assert/strict';
import test from 'node:test';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {inspectCitationAndSources} from '../../../../../../functions/postanalysis-adaptive/citation-audit.mjs';
import {replayWitness} from './witness-replay.mjs';
import {source,verifyWitnessControls} from './witness-controls.mjs';
import {exerciseWitnessMemory} from './witness-memory.mjs';

test('source audit uses original role, owner, prefix, exact bytes and distinct citation binding',()=>{
 const plan=prepareDirect(source('qa-literal-test','ro',['Pune cutia pe raftul din stânga.','Am notat.','Vom folosi raftul de sus.','Bine.']));
 const t=plan.targets.find(x=>x.B.includes('m1'));
 const original={messageIds:['m0','m1'],justification:'În m1, P1 spune «cutia pe raftul din stânga». În m0, P1 spune «Pune Cutia». B spune «Am notat». Este vorba despre «raftul de sus».'};
 const prior=structuredClone(original);
 const out=inspectCitationAndSources(plan,t,original,{inventoryOutsidePrefix:true});
 assert.deepEqual(original,prior);assert.equal(out.authorOfB,'P2');
 assert.deepEqual(out.selected.map(m=>[m.id,m.role,m.author,m.position]),[['m0','a','P1',0],['m1','b','P2',1]]);
 assert.deepEqual(out.quotes.map(q=>q.state),['no-literal-in-explicit-id','no-literal-in-explicit-id','literal-in-selected-id','literal-not-found-in-prefix']);
 assert.equal(out.quotes[0].exact,true);assert.equal(out.quotes[0].namedExact,false);
 assert.equal(out.quotes[0].namedAuthorMatches,false);assert.equal(out.quotes[1].exact,false);
 assert.equal(out.quotes[3].sourceMessages.length,0);assert.equal(out.quotesDoNotProveMeaning,true);
 const future=inspectCitationAndSources(plan,t,{messageIds:['m1','m2'],justification:'În m2, P1 spune «raftul de sus».'},{inventoryOutsidePrefix:true});
 assert.equal(future.boundIssue,'outside-eligible-prefix');
 assert.equal(future.selected[1].exists,true);assert.equal(future.selected[1].beforeOrAtB,false);
 assert.equal(future.quotes[0].state,'explicit-id-outside-prefix');
 assert.equal(inspectCitationAndSources(plan,t,{messageIds:['m2']}).selected[0].exists,false);
 const dup=inspectCitationAndSources(plan,t,{messageIds:['m1','m1']});assert.equal(dup.boundIssue,'invalid-or-duplicate-source');assert(dup.selected[1].duplicate);
 const order=inspectCitationAndSources(plan,t,{messageIds:['m1','m0']});assert.equal(order.boundIssue,'wrong-source-order');assert.equal(order.selected[1].inDeclaredSequence,false);
 const part=prepareDirect(source('qa-literal-parts','ro',['Atenție.',['Prima parte.','A doua parte.']]));
 const p=inspectCitationAndSources(part,part.targets.at(-1),{messageIds:['m1'],justification:'«Prima parte.A doua parte.»; «A doua parte.»'});
 assert.deepEqual(p.quotes.map(q=>q.state),['literal-not-found-in-prefix','literal-in-selected-id']);
});

test('narrow witnesses distinguish explicit action, historical rule and preference scope; preserve unknown',async()=>{
 const r=await verifyWitnessControls();
 assert.deepEqual([r.reviewed,r.confirmed,r.rejected,r.unverified,r.falseAccepts,r.falseRejections],[20,8,5,7,0,0]);
 assert.equal(r.rows.find(r=>r.key==='historic-counter').grade.passages.map(p=>p.messageId).join(),'m0,m3');
 assert.equal(r.rows.find(r=>r.key==='receipt-asked').grade.status,'unverified');
 assert.equal(r.rows.find(r=>r.key==='valid-clarification').grade.status,'unverified');
});

test('sealed historical replay remains a new report without rewriting credits, rules or replies',async()=>{
 const r=await replayWitness(),s=r.summary;
 assert.deepEqual([s.total,s.mechanicallyValid,s.technical,s.rejected,s.incomplete,s.unverified],[192,190,2,18,3,169]);
 assert.deepEqual([s.historicalIntegral,s.historicalPartial,s.historicalWrong],[130,6,54]);
 assert.equal(s.structuralOnlyWouldPassWrong,54);assert.equal(s.verifierFullyAcceptedWrong,0);assert.equal(s.verifiedRejectionOfGood,0);
 assert.equal(s.unverifiedHistoricalWrong,36);assert.equal(s.unverifiedHistoricalIntegral,130);
 const seal=r.rows.find(x=>x.key==='current/ADAPT-PAIR-RO-1/t3/listening');
 assert.deepEqual(seal.originalObservation.messageIds,['m2','m3']);
 assert.deepEqual(seal.local.passages.map(x=>x.messageId),['m0','m3']);
 assert.equal(seal.mechanical.quotes[0].namedMessageId,'m2');assert(seal.mechanical.quotes[0].sourceMessages.some(x=>x.id==='m0'));
 assert.equal(r.structural.length,8);
});

test('backend sends anchored verified error at most once; a regression or unverified result cannot teach; freeze preserves version',async()=>{
 const r=await exerciseWitnessMemory();
 assert.equal(r.providerCalls,0);assert.equal(r.publishedQALessons,1);assert.equal(r.productWrites,0);
 assert.deepEqual(r.controlOutcome.correction,{improved:1,preserved:5});
 assert.deepEqual(r.controlOutcome.unknown,{unverified:6,feedback:false,wroteLesson:false});
 assert(r.controlOutcome.regression.lessonBlocked);assert.equal(r.controlOutcome.freeze.version,'qa-memory-1');
});
