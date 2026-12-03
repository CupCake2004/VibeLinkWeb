import assert from 'node:assert/strict';
import test from 'node:test';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {decodeObservations,A0,gradeFinding} from '../../../../../../functions/postanalysis-adaptive/evidence.mjs';
import {auditExpandedRules,makeExpandedRuleVerifier} from '../../../../../../functions/postanalysis-adaptive/rule-verifier-v1-qa.mjs';
import {source,observation as O} from './witness-controls.mjs';
import {exerciseExpandedRuleMemory,imposeQaNoRegression} from './rule-v1-qa-memory.mjs';

const analyze=(center,lang,dialogue,record,i=dialogue.length-1)=>{
 const plan=prepareDirect(source('expanded-contrast',lang,dialogue)),target=plan.targets[i];
 const cells=decodeObservations(plan,target,JSON.stringify({observations:{[center]:record}}));
 const cell=cells.find(c=>c.center===center);
 return {r:auditExpandedRules(plan,target,cell),cell,plan,target,cells};
};

test('a retroactive locator does not repair a correct verdict; unknown and insufficient are distinct',async()=>{
 const dialogue=['Choose between navy and ivory.','I can file the swatches.','Noted.','I choose ivory.','I withdraw the options.'];
 const why='B selectează explicit una dintre opțiunile lui A.',forged=O('support',['m2','m3'],why);
 const {r,plan,target,cell,cells}=analyze('listening','en',dialogue,forged,3);
 assert.equal(r.status,'selected-evidence-gap');assert.deepEqual(r.missingSourceIds,['m0']);
 assert.equal(r.verdictCheck,'supported');assert.equal(r.justificationCheck,'source-missing');
 assert(!r.eligibleInventory.some(m=>m.id==='m4'));
 const f=(await makeExpandedRuleVerifier().review({plan,target,cells})).listening;
 assert.equal(gradeFinding(plan,target,cell,f).score,.5);
 const wrong=analyze('listening','en',[...dialogue.slice(0,3),'I choose mauve.'],forged).r;
 assert.equal(wrong.status,'not-evaluable-by-rules');assert.equal(wrong.missingDetail,null);
 const withdrawn=analyze('listening','en',[...dialogue.slice(0,2),'You must now choose orange.','I choose ivory.'],forged).r;
 assert.equal(withdrawn.status,'not-evaluable-by-rules');
 const receipt=analyze('listening','en',['Please send the poster.','I received the message.'],O('support',['m0','m1'],'B a aplicat cerința.')).r;
 assert.equal(receipt.status,'insufficient-evidence');assert.match(receipt.missingDetail,/nu spune ce a făcut/);
});

test('the preference is bound to the actual object and own author, not to any matching verb',()=>{
 const sample=['Ce testezi înainte de lansare?','Prefer să testez mai întâi hârtia.'];
 const o=j=>({...O('support',['m1'],j),abstainReason:'none'});
 assert.equal(analyze('expression','ro',sample,o('B preferă să testeze mai întâi hârtia.')).r.status,'confirmed');
 assert.equal(analyze('expression','ro',sample,o('B preferă să testeze mai întâi sticla.')).r.status,'not-evaluable-by-rules');
 assert.equal(analyze('expression','ro',sample,o('B preferă varianta hârtia pentru lucrare.')).r.status,'contradicted');
 const a0={...O('abstain',['m1'],'B relatează alegerea altcuiva, fără o poziție proprie.'),abstainReason:A0};
 assert.equal(analyze('expression','en',['Who picked this?','Clara chose glass.'],a0).r.status,'confirmed');
 assert.notEqual(analyze('expression','en',['Who picked this?','Clara chose glass, but I choose paper.'],a0).r.status,'confirmed');
});

test('negation, reference shifts and contextual role matter across centers',()=>{
 const reflection=O('support',['m1'],'B își schimbă explicit interpretarea aceluiași reper.');
 assert.equal(analyze('reflection','en',['The blue dot indicates return.','I thought the blue dot indicated shipment; now I think the blue dot indicates return.'],reflection).r.status,
  'not-evaluable-by-rules'); // unrecognized past inflection is not evidence of absence
 assert.equal(analyze('reflection','en',['The blue dot indicates return.','I thought the blue dot meant shipment; now I think the amber dot indicates return.'],reflection).r.status,
  'not-evaluable-by-rules');
 assert.equal(analyze('reflection','en',['The blue dot indicates return.','I did not think the blue dot meant shipment; I already knew the blue dot indicates return.'],reflection).r.status,
  'contradicted');
 const clarity=analyze('clarity','ro',['Am trimis 4 instrucțiuni.','Am primit mesajul.'],O('support',['m1'],'B dovedește că a înțeles instrucțiunile.')).r;
 assert.equal(clarity.verdictCheck,'supported');assert.equal(clarity.justificationCheck,'insufficient-evidence');
 const r=analyze('repair','en',['By “slot” do you mean the tray or the shelf?','I refuse to clarify the meaning of gate.'],
  O('counter',['m0','m1'],'B refuză să precizeze sensul cerut.')).r;
 assert.equal(r.status,'not-evaluable-by-rules');
});

test('QA memory blocks any measured regression and continues reading a frozen snapshot',async()=>{
 const gate=imposeQaNoRegression({async release(){return {status:'delegated'};}});
 const run=changes=>gate.release({target:'t1',analysis:{rows:[{target:'t1',changes}]}});
 assert.equal((await run([{priorScore:.5,afterScore:0}])).status,'not-verified');
 assert.equal((await run([{priorScore:.5,afterScore:null}])).status,'not-verified');
 assert.equal((await run([{priorScore:.5,afterScore:1}])).status,'delegated');
 const r=await exerciseExpandedRuleMemory();assert.equal(r.scenarios.regression.learning.status,'not-verified');
 assert.equal(r.scenarios.frozen.learning.status,'frozen');assert.equal(r.freeze.version,'qa-memory-1');
});
