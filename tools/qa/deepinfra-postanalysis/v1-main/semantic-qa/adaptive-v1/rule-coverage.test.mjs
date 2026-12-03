import assert from 'node:assert/strict';
import test from 'node:test';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {decodeObservations,A0} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {auditRuleCoverage} from '../../../../../../functions/postanalysis-adaptive/rule-coverage.mjs';
import {source,observation as row} from './witness-controls.mjs';
import {evaluateBackendRules} from './rule-coverage-offline.mjs';

function run(language,messages,center,verdict,ids,justification,abstainReason='none',index=messages.length-1){
 const p=prepareDirect(source('test-rule-coverage',language,messages)),t=p.targets[index];
 const o={...row(verdict,ids,justification),...(center==='expression'?{abstainReason}:{})};
 const c=decodeObservations(p,t,JSON.stringify({observations:{[center]:o}})).find(r=>r.center===center);
 return auditRuleCoverage(p,t,c);
}
test('noting a notification is not acting; an explicit update may pass; no grammar match is not a missing detail',()=>{
 const a='Change the class booking to 8:20 a.m.',obs=['listening','support',['m0','m1'],'B raportează schimbarea cerută.'];
 const yes=run('en',[a,'I updated the class booking to 8:20 a.m.'],...obs);
 assert.equal(yes.status,'confirmed');
 const limited=run('en',[a,'I received the message about the time.'],...obs);
 assert.equal(limited.status,'insufficient-evidence');assert.match(limited.missingDetail,/schimbat ora/);
 const unknown=run('en',[a,'The whiteboard now shows 8:20.'],...obs);
 assert.equal(unknown.status,'not-evaluable-by-rules');assert.equal(unknown.missingDetail,null);
 const asked=run('en',['Please acknowledge the delivery request.','Noted.'],...obs);
 assert.equal(asked.status,'not-evaluable-by-rules');
});

test('eligible history: m0 can be decisive, m2 cannot substitute; before/after and revocation are separate',()=>{
 const history=['Attach the tag only after the bottle dries.','I can get a marker.','More tags arrived.'];
 const why='B pune tag mai devreme decât permite cerința.';
 const b='I attached the tag before the bottle dried.';
 const supports=run('en',[...history,b],'listening','counter',['m0','m3'],why);
 // The domain lexicon does not translate 'tag'; the exact independent
 // relation is found, but this wording alone cannot receive full credit.
 assert.equal(supports.independentVerdict,'counter');
 assert.deepEqual(supports.anchors.map(m=>m.id),['m0','m3']);
 const distinct=run('en',[...history,'I attached the marker before the bottle dried.'],'listening','counter',['m0','m3'],why);
 assert.equal(distinct.status,'not-evaluable-by-rules');
 const wrong=run('en',[...history,'I attached the tag after the bottle dried.'],'listening','counter',['m0','m3'],why);
 assert.equal(wrong.status,'contradicted');assert.equal(wrong.independentVerdict,'support');
 const renewed=run('en',[...history.slice(0,2),'You can attach it now.',b],'listening','counter',['m0','m3'],why);
 assert.equal(renewed.status,'not-evaluable-by-rules');
 const future=run('en',[...history,b,'I withdrew the condition.'],'listening','counter',['m0','m3'],why,'none',3);
 assert.equal(future.independentVerdict,'counter');assert(!future.eligibleInventory.some(m=>m.id==='m4'));
 const withdrawn=run('en',['Do not publish the roster before Thursday.','Draft ready.','I am lifting the embargo on the roster.','I published the roster on Wednesday.'],
  'listening','counter',['m0','m3'],'Publicarea de miercuri încalcă explicit limita.');
 assert.equal(withdrawn.status,'contradicted');assert.deepEqual(withdrawn.anchors.map(m=>m.id),['m0','m2','m3']);
});

test('owner, own proposal and order of checking: opposing and quoted cases cannot be approved',()=>{
 const a='Whose choice is this?', why='B redă decizia Ilincăi, fără o poziție proprie.';
 const other=run('en',[a,'That is Ilinca’s choice: green paper.'],'expression','support',['m1'],'B pretinde că îi aparține.');
 assert.equal(other.status,'contradicted');assert.equal(other.independentVerdict,'A0');
 const own=run('en',[a,'That is my choice: green paper.'],'expression','abstain',['m1'],why,A0);
 assert.equal(own.status,'contradicted');assert.equal(own.independentVerdict,'support');
 assert.equal(run('en',[a,'That is Ilinca’s choice: green paper. But I choose white paper.'],'expression','abstain',['m1'],why,A0).status,'not-evaluable-by-rules');
 const p='Which divider?', j='B declară doar că inspectează separatorul primul.';
 const order=run('en',[p,'I want to choose the metal divider.'],'expression','support',['m1'],j);
 assert.equal(order.status,'contradicted');assert.equal(order.independentVerdict,'support');
});

test('quoted clarification refusal must match option, scope, ID and author; a reply can resolve instead',()=>{
 const q='By “K1” do you mean the lever or the dial?', b="I won't tell you which of the two readings I'm calling “K1”";
 const ma='In «the gauges», '+q, mb='For «the gauges» '+b+'.';
 const phrase=(actor='P2',id='m1')=>'În m0, P1 cere explicit o lămurire: «'+q+
  '». Aceasta este o cerere clară de clarificare a unei ambiguități. În '+id+', '+actor+' răspunde: «'+b+
  '», ceea ce constituie o refuzare explicită de a clarifica. Conform regulii, refuzul explicit al unei cereri de clarificare este un counter la Clarificare.';
 const f=j=>run('en',[ma,mb],'repair','counter',['m0','m1'],j);
 assert.equal(f(phrase()).status,'confirmed');
 assert.equal(f(phrase('P1')).status,'contradicted');assert.equal(f(phrase('P2','m0')).status,'contradicted');
 assert.equal(run('en',[ma,mb.replace('the gauges','the pumps')],'repair','counter',['m0','m1'],phrase()).status,'not-evaluable-by-rules');
 const answer=run('en',[q,'K1 means the dial.'],'repair','counter',['m0','m1'],'B refuză explicit să dezambiguizeze.');
 assert.equal(answer.status,'contradicted');assert.equal(answer.independentVerdict,'support');
});

test('a topic change does not disprove clarity, and changing what a different marker means is not reconsideration',()=>{
 const t=['Who is checking the batteries?','Forget the batteries: how much are apples?'];
 const continuity=run('en',t,'continuity','abstain',[],'B nu schimbă firul.');
 assert.equal(continuity.status,'contradicted');
 assert.equal(run('en',t,'clarity','counter',['m1'],'B este neclar fiindcă schimbă subiectul.').status,'not-evaluable-by-rules');
 const a='On the cards, orange means closed.';
 const r=txt=>run('en',[a,txt],'reflection','abstain',[],'B nu spune că și-a schimbat interpretarea.');
 assert.equal(r('I thought orange meant open; now I understand it marks closed.').status,'contradicted');
 assert.equal(r('I thought blue meant open; now I understand orange marks closed.').status,'not-evaluable-by-rules');
});

test('replay keeps all 252 original cells distinct and logs missed evidence separately from insufficient evidence',async()=>{
 const r=await evaluateBackendRules();
 assert.equal(r.qwen.summary.planned,192);assert.equal(r.authored.summary.planned,60);
 assert.equal(r.providerCalls,0);assert.equal(r.authored.summary.falseConfirmations,0);assert.equal(r.qwen.summary.falseConfirmations,0);
 assert.equal(r.qwen.summary.confirmed,1);assert(r.authored.summary.confirmed>=30);
 for(const part of [r.qwen,r.authored])for(const x of part.rows){
  const v=x.verification;
  if(v.status==='insufficient-evidence'||v.status==='selected-evidence-gap')assert(v.missingDetail&&v.anchors.length);
  if(v.status==='not-evaluable-by-rules')assert.equal(v.missingDetail,null);
 }
 assert.equal(r.authored.approvalCeiling.unreachableGroups.length,2);
});
