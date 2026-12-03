import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {eligibleAttributedV1,verifyAttributedV1,verifyAttributedRoomV1} from '../../../../../../functions/postanalysis-adaptive/attributed-verifier-v1.qa.mjs';
import {calculateVerifiedCoverageV1,presentVerifiedCoverageV1} from '../../../../../../frontend/analysis/indicators/verified-coverage-v1.mjs';
import {presentIndicator} from '../../../../../../frontend/analysis/indicators/presentation.mjs';
import {source} from './witness-controls.mjs';
import {factResponse,row,f} from './attributed-facts-cases.mjs';
import {demonstrateVerifierV1,runCoverageControl,compareArchivedVerifierV1,compareOrderControls} from './attributed-verifier-v1-offline.mjs';
import {readFile} from 'node:fs/promises';

const get=(lines,observation,center='listening',language='ro')=>{
 const p=prepareDirect(source('check-v1',language,lines));
 return verifyAttributedV1(p,p.targets.at(-1),factResponse({[center]:observation})).find(r=>r.center===center);
};

test('sealed Qwen excerpt and the contrast have literal quotes and the same author, but only one supports choosing',async()=>{
 const d=await demonstrateVerifierV1(),{archivedMeaning:m,syntheticChoice:c}=d.contrast;
 assert.equal(d.providerCalls,0);assert.equal(d.archived.replay.flatMap(x=>x.cells).length,24);
 assert.equal(m.checks.quote,'valid');assert.equal(m.checks.author,'valid');assert.equal(m.checks.relation,'contradicted');
 assert.deepEqual(m.passageIds,['m0','m1']);assert.equal(m.userText,null);assert.equal(m.verdict,null);
 assert.equal(c.checks.quote,'valid');assert.equal(c.checks.author,'valid');assert.equal(c.checks.relation,'supported');
 assert.equal(c.status,'confirmed');assert.equal(c.verdict,'support');
 const repair=d.archived.replay.find(x=>x.id==='RO-BUS').cells.find(x=>x.center==='repair');
 assert.equal(repair.status,'confirmed');assert.deepEqual(repair.sourceOrder,{declared:['m1','m0'],transcript:['m0','m1']});
 assert.equal(repair.verdict,'counter');
});

test('sealed replay separates correct approvals, wrong approvals, coverage and transcript facts outside the vote',async()=>{
 const d=await compareArchivedVerifierV1();
 assert.equal(d.threshold,.6);assert.equal(d.providerCalls,0);assert.equal(d.rows.length,24);
 assert.deepEqual(Object.values(d.total).map(x=>[x.eligible,x.correctApprovals,x.falseApprovals,x.missingResponse]),
  [[24,2,0,0],[24,2,0,0],[24,6,0,0],[24,7,0,0]]);
 assert.deepEqual(Object.values(d.byCenter).map(x=>[x.before.verified,x.afterOrder.verified,x.after.verified]),
  [[1,1,1],[0,1,1],[0,1,1],[1,1,1],[0,2,2],[0,0,1]]);
 assert.equal(d.total.before.technicalInvalid,10);assert.equal(d.total.after.technicalInvalid,0);
 assert.equal(d.total.after.cannotDecide,10);
 assert.deepEqual(d.reflectionRecovered.map(r=>[r.id,r.center,r.fragmentTolerance.rule]),
  [['EN-BEACON','reflection','only-original-final-period-omitted']]);
 const feedback=JSON.parse(await readFile(new URL('../../../../../../output/private-evaluation/2026-11-23-analysis-v1-attributed-verifier-reflection-1/feedback-qwen.json',import.meta.url),'utf8'));
 assert.equal(feedback.manifestSha256,d.manifestHash);assert.equal(feedback.sealSha256,d.sealHash);
 const unresolved=d.rows.filter(r=>r.afterOrder.status==='not-evaluable-by-rules');
 const key=r=>JSON.stringify([r.id,r.center,r.verdict,r.relation]);
 assert.deepEqual(feedback.rows.map(r=>key({...r,...r.declared})).sort(),unresolved.map(key).sort());
 assert(unresolved.every(r=>r.after.status==='not-evaluable-by-rules'));
 assert.equal(d.acknowledgmentControl.includedIn24,false);
 const q=d.acknowledgmentControl.result;
 assert.equal(q.status,'technical-invalid');assert.equal(q.verdict,null);assert.equal(q.nonVotingFacts[0].messageId,'m1');
 assert.equal(q.nonVotingFacts[0].kind,'acknowledgment-only');
});

test('reflection can omit one terminal period only after the original full two clauses support the declared change',()=>{
 const prior='I thought the diamond meant departure',revised='now I think the diamond indicates arrival';
 const inspect=(earlier,later,claimedPrior=earlier,claimedLater=later,verdict='support',author='P2')=>
  get(['The guide changed.',`${earlier}; ${later}`],row('changes-own-meaning',verdict,[
   f(1,claimedPrior,'prior-reading'),f(1,claimedLater,'revised-reading',author),
  ]),'reflection','en');
 const accepted=inspect(prior,revised+'.',prior,revised);
 assert.equal(accepted.status,'confirmed');assert.equal(accepted.verdict,'support');assert.equal(accepted.checks.quote,'valid');
 assert.equal(accepted.fragmentTolerance.rule,'only-original-final-period-omitted');
 assert(accepted.userText.includes(`${revised}.”`));assert.deepEqual(accepted.passageIds,['m1']);
 assert.equal(inspect(prior,revised+'.').status,'confirmed');
 assert.equal(inspect(prior,revised+'.').fragmentTolerance,undefined);
 for(const [earlier,later,claimedPrior,claimedLater] of [
  [prior,revised+'.',prior,'now I think the diamond indicates'],
  [prior,revised+' only if the light is green.',prior,revised],
  [prior,revised+', not departure.',prior,revised],
  [prior,revised+'?',prior,revised],
  [prior,revised+'...',prior,revised],
  [prior+'.',revised+'.',prior,revised],
 ]){
  const x=inspect(earlier,later,claimedPrior,claimedLater);
  assert.equal(x.checks.quote,'valid');assert.notEqual(x.status,'confirmed');assert.equal(x.fragmentTolerance,undefined);
 }
 assert.equal(inspect(prior,revised+'.',prior,revised,'counter').status,'contradicted');
 assert.equal(inspect(prior,revised+'.',prior,revised,'support','P1').status,'technical-invalid');
 assert.equal(inspect(prior,revised+'.',prior,revised.replace('arrival','Arrival')).reason,'fragment-not-literal-in-source');
 const noChange='now I think the diamond means departure';
 assert.notEqual(inspect(prior,noChange+'.',prior,noChange).status,'confirmed');
});

test('reading in transcript order does not validate the wrong option or repair broken locators and chronology',()=>{
 const [good,bad]=compareOrderControls();
 for(const c of [good,bad]){
  assert.equal(c.before.reason,'wrong-source-order');assert.deepEqual(c.after.sourceOrder,{declared:['m1','m0'],transcript:['m0','m1']});
  assert.equal(c.after.checks.quote,'valid');assert.equal(c.after.checks.author,'valid');
 }
 assert.equal(good.after.status,'confirmed');assert.equal(bad.after.status,'contradicted');assert.equal(bad.after.userText,null);
 const a='Choose between green and blue.',b='I choose green.';
 const p=prepareDirect(source('source-safety-order','en',[a,b,'Choose between gray and white.']));
 const t=p.targets[1],r=(facts,center='listening',relation='uses-offered-choice')=>verifyAttributedV1(p,t,factResponse({[center]:row(relation,'support',facts)})).find(x=>x.center===center);
 for(const [facts,reason] of [
  [[f(1,b,'target','P1'),f(0,a,'context')],'source-author-mismatch'],
  [[f(1,'I choose white.'),f(0,a,'context')],'fragment-not-literal-in-source'],
  [[f(1,b),f(2,'Choose between gray and white.','context')],'id-outside-eligible-prefix'],
  [[f(1,b,'context'),f(0,a)],'source-role-mismatch'],
 ]){const x=r(facts);assert.equal(x.reason,reason);assert.equal(x.sourceOrder,undefined);}
 const before='I thought the dot meant start',after='now I think the dot means stop.';
 const swapped=get(['The guide changed.',`${before}; ${after}`],row('changes-own-meaning','support',[
  f(1,after,'prior-reading'),f(1,before,'revised-reading'),
 ]),'reflection','en');
 assert.equal(swapped.status,'contradicted');assert.equal(swapped.sourceOrder,undefined);
});

test('quote, author and proposition cannot stand in for each other',()=>{
 const a='Poți alege între verde și albastru.',b='Eu aleg verde.';
 const check= (field)=>get([a,b],row('uses-offered-choice','support',[f(0,a,'context'),{...f(1,b),...field}]));
 assert.equal(check({}).userText,'P2 a ales verde dintre opțiunile oferite de P1.');
 const badAuthor=check({author:'P1'}),badQuote=check({fragment:'Aleg roșu.'});
 assert.deepEqual([badAuthor.checks.quote,badAuthor.checks.author,badAuthor.checks.relation],['valid','invalid','not-checked']);
 assert.deepEqual([badQuote.checks.quote,badQuote.checks.author,badQuote.checks.relation],['invalid','valid','not-checked']);
 assert.equal(badAuthor.userText,null);assert.equal(badQuote.userText,null);
 const n='I do not choose the cover.';
 const negative=get(['Choose between the cover and the pocket.',n],row('states-own-choice','support',[f(1,'choose the cover')]),'expression','en');
 assert.equal(negative.checks.quote,'valid');assert.equal(negative.status,'not-evaluable-by-rules');assert.equal(negative.userText,null);
});

test('acknowledgment has its own factual copy; unknown relation and missing selected anchors are separate',()=>{
 const a='Poți alege între verde și albastru.',b='Am primit mesajul.';
 const ignored=get([a,b],row('uses-offered-choice','support',[f(0,a,'context'),f(1,b)]));
 assert.equal(ignored.status,'insufficient-in-conversation');assert.equal(ignored.verdict,null);
 assert.equal(ignored.userText,'P2 a confirmat primirea. Replica nu arată cum a folosit informația.');
 const ack=get([a,b],row('receipt-does-not-show-use','abstain',[f(1,b)]));
 assert.equal(ack.status,'confirmed');assert.equal(ack.verdict,'abstain');assert.equal(ack.userText,ignored.userText);
 const unknown=get([a,'Aș alege verde dacă primim acordul.'],row('unestablished','inconclusive',[]));
 assert.equal(unknown.status,'not-evaluable-by-rules');assert.equal(unknown.userText,null);
 const unselected=get([a,'Eu aleg verde.'],row('uses-offered-choice','support',[f(1,'Eu aleg verde.')]));
 assert.equal(unselected.status,'proof-not-selected');assert.deepEqual(unselected.passageIds,['m0','m1']);
 const ro='Mă refer la husă.';
 const meaning=get(['Prin „înveliș” te referi la husă sau la buzunar?',ro],row('states-own-choice','support',[f(1,ro)]),'expression');
 assert.equal(meaning.status,'contradicted');
});

test('eligibility is per-center and fixed independently; verified abstention adds coverage but not a vote or A0',()=>{
 const p=prepareDirect(source('v1-independent-roster','en',['Choose between blue and green.','I received the message.']));
 const p1=eligibleAttributedV1(p,'P1');
 assert(Object.isFrozen(p1));assert(Object.isFrozen(p1.clarity));
 assert.deepEqual(p1.clarity,['t0']);assert.deepEqual(p1.expression,['t0']);assert.deepEqual(p1.listening,[]);assert.deepEqual(p1.continuity,[]);
 const empty=verifyAttributedRoomV1(p,'P2',()=>null);
 const verified=verifyAttributedRoomV1(p,'P2',()=>factResponse({listening:row('receipt-does-not-show-use','abstain',[f(1,'I received the message.')])}));
 assert.deepEqual(empty.eligibleByCenter,verified.eligibleByCenter);
 const r=calculateVerifiedCoverageV1(verified),a=r.audit.listening;
 assert.deepEqual([a.eligible,a.verified,a.coverage,a.conditionalFormulaDenominator],[1,1,1,0]);
 assert.equal(r.result.centers.listening.status,'no-evidence');assert.equal(r.audit.expression.counts.a0,0);
 assert.throws(()=>calculateVerifiedCoverageV1({...verified,checks:[...verified.checks,verified.checks[0]]}),/binding/);
});

test('5/20 coverage hides the 4/5 result in both projections and leaves all 15 cases in QA',()=>{
 const {center,userCard,userNode,audit,unverified}=runCoverageControl(),a=audit.listening;
 assert.deepEqual([a.eligible,a.verified,a.coverage,a.minCoverage,a.conditionalFormulaDenominator],[20,5,.25,.6,5]);
 assert.deepEqual(a.observedAmongVerified,{observed:4,verified:5,ratio:.8});
 assert.equal(a.conditionalValues.raw,80);assert.equal(a.conditionalValues.laplace,100*5/7);
 assert.equal(a.counts.counter,1);assert.equal(unverified.length,15);assert.equal(a.unverified.length,15);
 assert.equal(unverified.filter(x=>x.status==='insufficient-in-conversation').length,3);
 assert.equal(unverified.filter(x=>x.status==='not-evaluable-by-rules').length,9);
 assert.equal(unverified.filter(x=>x.status.startsWith('technical-')).length,3);
 assert.equal(center.value,null);assert.equal(center.values.raw,null);assert.equal(center.values.laplace,null);
 assert.equal(userCard.bar,null);assert.equal(userCard.label,null);assert.equal(userNode.value,null);
 assert.equal(userCard.description,'Am putut verifica 5 din 20 contribuții eligibile. Indicatorul nu se afișează.');
 assert.equal(presentIndicator(center,'en','raw').bar,null);
 assert.equal(presentVerifiedCoverageV1(center,'en','raw').description,'Only 5 of 20 eligible contributions could be verified. No indicator is shown.');
});
