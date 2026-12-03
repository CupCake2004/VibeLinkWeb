import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {percentage,calculateGroup,aggregateIndicators,simulate,TERNARY} from './participant-indicator-qa.mjs';
import {loadOriginals} from './simulate-participant-indicators.mjs';
const close=(a,b)=>assert(Math.abs(a-b)<1e-10,`${a} != ${b}`);
function cell(id,ref,model,extra={}){return{id,lot:'unit',conversationId:'conversation',participant:'P1',center:'listening',language:'ro',
 referenceLabel:ref,modelLabel:model,measured:true,automaticParserAvailable:true,disputed:false,contradictory:false,conversationCompletelyMeasured:true,...extra};}
let c,p;
test.before(async()=>{c=await loadOriginals();p=simulate(c.cells);});
test('empty vote denominator is null, whereas counter-only is a legitimate 0',()=>{
 assert.deepEqual(percentage(0,0),{denominator:0,percentage:null,undefinedReason:'no-support-or-counter-votes'});
 assert.equal(percentage(0,1).percentage,0);assert.equal(percentage(1,0).percentage,100);assert.equal(percentage(1,1).percentage,50);
 assert.throws(()=>percentage(-1,2));assert.throws(()=>percentage(.5,1));
});
test('independent enumeration of small count combinations verifies formula and signed pp difference',()=>{
 for(let s=0;s<=4;s++)for(let k=0;k<=4;k++){
  const votes=[...Array(s).fill('S'),...Array(k).fill('C')];const independentlyExpected=votes.length?100*votes.reduce((n,x)=>n+(x==='S'),0)/votes.length:null;
  const actual=percentage(s,k);assert.equal(actual.percentage,independentlyExpected);
 }
 const g=calculateGroup([cell('a','support','support'),cell('b','counter','support'),cell('c','abstain','abstain')]);
 assert.equal(g.reference.percentage,50);assert.equal(g.model.percentage,100);assert.equal(g.signedDifferencePP,50);assert.equal(g.absoluteDifferencePP,50);
});
test('abstentions, nonconclusive interpretations, contradictions, missing and parser status remain distinct',()=>{
 const g=calculateGroup([cell('a','support','counter'),cell('b','abstain','abstain'),cell('c','counter',null),cell('d','support',null,{contradictory:true}),
  cell('e','support',null,{measured:false,automaticParserAvailable:false}),cell('f','abstain','support',{automaticParserAvailable:false})]);
 assert.equal(g.planned,6);assert.equal(g.measured,5);assert.equal(g.unmeasured,1);assert.equal(g.modelCounts.abstain,1);assert.equal(g.modelCounts.inconclusive,2);
 assert.equal(g.modelCounts.contradictory,1);assert.equal(g.modelCounts.inconclusiveWithoutContradiction,1);assert.equal(g.automaticParserUnavailableMeasured,1);
 assert.equal(g.reference.denominator,3);assert.equal(g.model.denominator,2);
});
test('same 100% with different denominators is recorded, not treated as equal information',()=>{
 const g=calculateGroup([cell('a','support','support'),cell('b','abstain','support'),cell('c','abstain','abstain')]);
 assert.equal(g.samePercentage,true);assert.equal(g.samePercentageDifferentCounts,true);assert.equal(g.samePercentageDifferentLabels,true);
 assert.equal(g.reference.denominator,1);assert.equal(g.model.denominator,2);
 const one=calculateGroup([cell('a','support','support')]),ten=calculateGroup(Array.from({length:10},(_,i)=>cell(String(i),'support','support')));
 assert.equal(one.model.percentage,ten.model.percentage);assert.equal(one.model.denominator,1);assert.equal(ten.model.denominator,10);
});
test('equal counts can hide compensating label errors',()=>{
 const g=calculateGroup([cell('a','support','counter'),cell('b','counter','support')]);
 assert.equal(g.samePercentageSameCountsDifferentLabels,true);assert.equal(g.sameCounts,true);assert.equal(g.mismatches.length,2);
});
test('all computability states and denominator for mean are explicit',()=>{
 const gs=[calculateGroup([cell('a','support','counter')]),calculateGroup([cell('b','support','abstain')]),
  calculateGroup([cell('c','abstain','support')]),calculateGroup([cell('d','abstain','abstain')])];
 assert.deepEqual(gs.map(g=>g.computability),['both','reference-only','model-only','neither']);
 const a=aggregateIndicators(gs);assert.equal(a.comparablePairsForMean,1);assert.equal(a.meanAbsoluteDifferencePP,100);assert.equal(a.meanSignedDifferencePP,-100);
 const none=aggregateIndicators(gs.slice(1));assert.equal(none.meanAbsoluteDifferencePP,null);assert.equal(none.maxAbsoluteDifferencePP,null);assert.equal(none.neitherDefined,1);
});
test('no measured cell is not a correct abstention, even if its reference exists',()=>{
 const g=calculateGroup([cell('x','support',null,{measured:false,automaticParserAvailable:false})]);
 assert.equal(g.measured,0);assert.equal(g.reference.percentage,null);assert.equal(g.model.percentage,null);assert.equal(g.modelCounts.abstain,0);
 assert.equal(g.reference.undefinedReason,'no-eligible-measured-cells');assert.equal(g.contributions[0].includedInBothCounts,false);
});
test('Expression uses counts only and refuses counter; no unrequested 100% is produced',()=>{
 const x=calculateGroup([cell('a','support','support',{center:'expression'}),cell('b','abstain','support',{center:'expression'})]);
 assert.equal(x.kind,'binary-own-position-count-not-a-score');assert.equal(x.reference.identifiedOwnContributions,1);assert.equal(x.model.identifiedOwnContributions,2);
 assert.equal(x.model.percentage,null);assert.equal(x.reference.percentage,null);assert.equal(x.ownCountDifference,1);
 assert.throws(()=>calculateGroup([cell('a','counter','support',{center:'expression'})]));
});
test('duplicates, mixed bindings, bad labels and fabricated contradictory labels fail',()=>{
 assert.throws(()=>calculateGroup([cell('a','support','support'),cell('a','support','support')]));
 assert.throws(()=>calculateGroup([cell('a','support','support'),cell('b','support','support',{participant:'P2'})]));
 assert.throws(()=>calculateGroup([cell('a','support','bad')]));assert.throws(()=>calculateGroup([cell('a','support','support',{contradictory:true})]));
});
test('originals contain exactly 144 known and 288 planned fresh-base cells; 276 fresh are measured',()=>{
 assert.equal(c.cells.length,432);assert.equal(c.cells.filter(r=>r.lot==='known').length,144);assert.equal(c.cells.filter(r=>r.lot==='fresh-base').length,288);
 assert.equal(c.cells.filter(r=>r.lot==='fresh-base'&&r.measured).length,276);assert.equal(c.cells.filter(r=>!r.measured).length,12);
 assert(c.cells.every(r=>r.provenance.arm==='base'));assert(c.cells.every(r=>r.provenance.labelOrigin.includes('NOT endpoint')));
 assert.equal(p.numeric.length,100);assert.equal(p.expression.length,20);
});
test('complete source identity and model configuration agree, not the newer whole-conversation task',()=>{
 assert.equal(c.configuration.modelAndGenerationAndSchema.max_tokens,2304);assert.equal(c.configuration.modelAndGenerationAndSchema.model,'meta-llama/Llama-3.3-70B-Instruct-Turbo');
 assert(c.configuration.system.content.includes('Judecă cele șase centre independent'));assert(!c.configuration.system.content.includes('Participant P1:'));
 assert.equal(c.lots[0].measuredContributions,24);assert.equal(c.lots[1].measuredContributions,46);
});
test('independent fixture calculation reproduces the supplied preliminary checkpoints, without using them as input',()=>{
 // Deliberately independent from the module: collect original normalized cells and divide raw counts directly.
 const raw=c.cells.filter(r=>r.lot==='fresh-base'&&TERNARY.includes(r.center)),keys=[...new Set(raw.map(r=>r.conversationId+'|'+r.participant+'|'+r.center))];
 const direct=keys.map(key=>{
  const rs=raw.filter(r=>r.conversationId+'|'+r.participant+'|'+r.center===key&&r.measured);
  const rate=field=>{const positive=rs.filter(r=>r[field]==='support').length,negative=rs.filter(r=>r[field]==='counter').length;return positive+negative?100*positive/(positive+negative):null;};
  const reference=rate('referenceLabel'),model=rate('modelLabel');return{key,reference,model,delta:reference===null||model===null?null:model-reference};
 });
 const both=direct.filter(r=>r.delta!==null),same=both.filter(r=>Math.abs(r.delta)<1e-10),one=direct.filter(r=>(r.reference===null)!==(r.model===null));
 assert.deepEqual([keys.length,both.length,same.length,both.length-same.length,one.length,direct.length-both.length-one.length],[80,63,53,10,3,14]);
 const mean=both.reduce((s,r)=>s+Math.abs(r.delta),0)/both.length;
 const a=p.aggregates.find(a=>a.lot==='fresh-base'&&a.center===null&&a.language===null);close(a.meanAbsoluteDifferencePP,mean);close(mean,6.878306878306878);assert.equal(a.maxAbsoluteDifferencePP,50);
 const listen=both.filter(r=>r.key.endsWith('|listening'));close(listen.reduce((s,r)=>s+Math.abs(r.delta),0)/listen.length,17.77777777777778);
});
test('two explicitly requested examples match their source votes',()=>{
 const en=p.numeric.find(g=>g.conversationId==='FRESH-EN-03'&&g.participant==='P1'&&g.center==='listening');
 assert.deepEqual([en.referenceCounts.support,en.referenceCounts.counter,en.referenceCounts.abstain,en.modelCounts.support,en.modelCounts.counter,en.modelCounts.abstain],[1,1,1,2,0,1]);
 assert.equal(en.reference.percentage,50);assert.equal(en.model.percentage,100);
 const ro=p.numeric.find(g=>g.conversationId==='FRESH-RO-01'&&g.participant==='P1'&&g.center==='listening');
 assert.deepEqual([ro.referenceCounts.support,ro.referenceCounts.counter,ro.referenceCounts.abstain,ro.modelCounts.support,ro.modelCounts.counter,ro.modelCounts.abstain],[1,0,2,2,0,1]);assert.equal(ro.samePercentageDifferentCounts,true);
});
test('incorrect, weak and contradictory interpretations are not selected away by quality flags',()=>{
 const altered=c.cells.map(r=>({...r,qualityNotAnEligibilityFilter:{conclusionAgreement:true,concreteCorrectExplanation:true,evidenceSufficient:true}}));
 assert.deepEqual(simulate(altered).aggregates,p.aggregates);assert(p.groups.some(g=>g.measuredInterpretedNonconclusive>0));
 assert.equal(c.cells.filter(r=>r.measured&&r.contradictory).length,2);assert.equal(c.cells.filter(r=>r.measured&&r.modelLabel===null).length,9);
});
test('diagnostics drop disputes symmetrically and entire incomplete conversations, never rescore the primary',()=>{
 const without=simulate(c.cells,{excludeDisputed:true}),complete=simulate(c.cells,{completeConversationsOnly:true});
 assert.equal(p.groups.reduce((s,g)=>s+g.measured,0),420);assert.equal(without.groups.reduce((s,g)=>s+g.excludedDisputed,0),13);
 for(const g of without.groups){assert.equal(g.referenceCounts.support+g.referenceCounts.counter+g.referenceCounts.abstain,g.measured);assert.equal(g.modelCounts.support+g.modelCounts.counter+g.modelCounts.abstain+g.modelCounts.inconclusive,g.measured);}
 assert.deepEqual(complete.excludedConversations,['fresh-base:FRESH-EN-04']);assert.equal(complete.groups.filter(g=>g.lot==='fresh-base').reduce((s,g)=>s+g.measured,0),252);
 assert.equal(complete.numeric.filter(g=>g.lot==='fresh-base').length,70);assert.deepEqual(simulate(c.cells),p);
});
test('parser gaps remain measured QA interpretations, not absent cells or automatic parser success',()=>{
 const gs=c.cells.filter(r=>r.measured&&!r.automaticParserAvailable);assert(gs.length>0);assert(gs.some(r=>r.modelLabel!==null));
 for(const r of gs){const g=p.groups.find(g=>g.contributions.some(x=>x.id===r.id&&x.lot===r.lot));assert(g.contributions.find(x=>x.id===r.id).includedInBothCounts);}
 assert(c.cells.filter(r=>!r.measured).every(r=>!r.automaticParserAvailable&&r.modelLabel===null));
});
test('structural facts and milliseconds remain identical, independently checked even with incomplete semantics',()=>{
 assert.equal(c.structures.length,20);assert(c.structures.every(s=>s.independentArithmeticRechecked&&s.units.replyTiming==='milliseconds'&&s.syntheticTimes));
 assert(c.structures.some(s=>!s.semanticConversationCompletelyMeasured&&s.structurallyObservedMessages===s.plannedMessages));
 for(const s of c.structures){assert.equal(s.original.observations.scores,null);assert.equal(s.original.observations.reciprocity.value,null);assert.equal(s.original.observations.rhythm.value,null);}
});
test('all original source hashes remain unchanged after simulation',async()=>{
 for(const a of c.sourceInventory){const bytes=await readFile(a.path);assert.equal(createHash('sha256').update(bytes).digest('hex'),a.sha256);}
});
