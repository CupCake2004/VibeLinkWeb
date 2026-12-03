import assert from 'node:assert/strict';
import test from 'node:test';
import {prepareDirect} from '../../../../../../functions/postanalysis-direct/plan.mjs';
import {SEMANTIC} from '../../../../../../functions/postanalysis-direct/profile.mjs';
import {FACT_SCHEMA,factFinding,verifyFactResponse} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-qa.mjs';
import {source} from './witness-controls.mjs';
import {factResponse,row,f} from './attributed-facts-cases.mjs';
import {compareAttributedFacts} from './attributed-facts-offline.mjs';

const caseof=(center,lang,lines,observation,i=lines.length-1)=>{
 const p=prepareDirect(source('attribution-contrast-new',lang,lines));
 return verifyFactResponse(p,p.targets[i],factResponse({[center]:observation})).find(x=>x.center===center);
};
test('schema requires a verdict, relation and facts for all six, with no user-facing free text',()=>{
 assert.deepEqual(FACT_SCHEMA.properties.observations.required,SEMANTIC);
 for(const p of Object.values(FACT_SCHEMA.properties.observations.properties)){
  assert(!Object.hasOwn(p.properties,'justification'));assert.equal(p.additionalProperties,false);
 }
});
test('literal IDs, authors, prefix and roles are separate from semantic support',()=>{
 const a='Choose between blue and green.',b='I choose white.', o=fs=>row('uses-offered-choice','support',fs);
 const r=caseof('listening','en',[a,b],o([f(0,a,'context'),f(1,b)]));
 assert.equal(r.status,'contradicted');assert.equal(r.userText,null);
 assert.equal(caseof('listening','en',[a,b],o([f(0,a,'context'),f(1,b,'target','P1')])).reason,'source-author-mismatch');
 assert.equal(caseof('listening','en',[a,b],o([f(0,a,'target'),f(1,b)])).reason,'source-role-mismatch');
 assert.equal(caseof('listening','en',[a,b],o([f(0,a,'context'),f(1,'I choose red.')])).reason,'fragment-not-literal-in-source');
 const future=caseof('listening','en',[a,b,'Change the options.'],o([f(1,b),f(2,'Change the options.','context')]),1);
 assert.equal(future.reason,'id-outside-eligible-prefix');
});
test('explicit missing source is not an unknown relation or behavior inferred from a notification',()=>{
 const a='Choose between red and blue.',b='I choose blue.', m='Noted.';
 const r=caseof('listening','en',[a,'I see.',m,b],row('uses-offered-choice','support',[f(2,m,'context'),f(3,b)]));
 assert.equal(r.status,'missing-evidence');assert.equal(factFinding(r).kind,'incomplete');
 assert.equal(r.proof.facts[0].messageId,'m0');assert.equal(r.userText,null);
 const absent=caseof('listening','en',[a,'I received the message.'],
  row('uses-offered-choice','support',[f(0,a,'context'),f(1,'I received the message.')]));
 assert.equal(absent.status,'missing-evidence');assert.equal(factFinding(absent),null);
 const ambiguous=caseof('listening','en',[a,'I might choose blue.'],
  row('uses-offered-choice','support',[f(0,a,'context'),f(1,'I might choose blue.')]));
 assert.equal(ambiguous.status,'not-evaluable-by-rules');
});
test('chronology, negation and object identity cannot be replaced with excerpts or guessed synonyms',()=>{
 const before='I thought the circle meant entry', after='now I think the circle means exit.';
 const swapped=caseof('reflection','en',['The guide changed.',before+'; '+after],
  row('changes-own-meaning','support',[f(1,after,'prior-reading'),f(1,before,'revised-reading')]));
 assert.equal(swapped.status,'contradicted');
 const not=caseof('listening','en',['Use only blue.','I did not say I used white.'],
  row('violates-exclusive-option','counter',[f(0,'Use only blue.','context'),f(1,'I used white')]));
 assert.equal(not.status,'not-evaluable-by-rules');
 const synonym=caseof('listening','en',['Use only blue.','I used navy.'],
  row('violates-exclusive-option','counter',[f(0,'Use only blue.','context'),f(1,'I used navy.')]));
 assert.equal(synonym.status,'not-evaluable-by-rules');
 const revoked=caseof('listening','en',['Use only blue.','Okay.','I withdraw the requirement.','I used white.'],
  row('violates-exclusive-option','counter',[f(0,'Use only blue.','context'),f(3,'I used white.')]));
 assert.equal(revoked.status,'not-evaluable-by-rules');
});
test('46 paired focal examples and real QA workflow with scripted outputs',async()=>{
 const r=await compareAttributedFacts();
 assert.equal(r.plannedFocusedObservations,46);assert.equal(Object.keys(r.byCenterLanguage).length,12);
 assert.equal(r.structured.falseApprovals,0);assert(r.structured.correctApprovals>r.old.correctApprovals);
 assert(r.rows.filter(x=>x.structured.status!=='confirmed').every(x=>x.structured.userText===null));
 assert.equal(r.memory.lessonCount,1);assert.equal(r.memory.freeze.version,'qa-memory-1');
 assert.equal(r.memory.regression.learning.status,'not-verified');assert.equal(r.memory.persistentWrites,0);
});
