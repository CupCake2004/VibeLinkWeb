import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {runMechanicalGate,FOCUS,STAGES} from './final-reflection-mechanical-gate.mjs';
import {DEST,mechanicalScan,evaluate,preview} from './audit-final-reflection.mjs';
import {RUN} from './probe-fresh-paired-eight.mjs';

const fixture=(analysis,history='Începutul discuției')=>{
 const messages=[{id:'h',author:'P2',text:history},{id:'a',author:'P2',text:'Podul de piatră rămâne închis'},
  {id:'b',author:'P1',text:'O să ocolesc pe potecă'},{id:'later',author:'P2',text:'Deschidem abia mâine'}];
 const target={key:'test:t',id:'t',conversationId:'test',author:'P1',language:'ro',ordinal:2,A:['a'],B:['b'],eligible_ids:['h','a','b'],prefix:messages.slice(0,3)};
 const req={id:'q',target:target.key,turnId:target.id,conversationId:'test',author:'P1',ordinal:2,A:target.A,B:target.B,visibleMessages:target.eligible_ids,body:{sha256:'wirehash'}};
 const result={target:target.key,targetId:'t',participant:'P1',inputLanguage:'ro',conversationId:'test',request:'q',requestSha256:'wirehash',completeReply:true,
  reply:JSON.stringify({analysis})};
 return{conversations:[{id:'test',messages}],targets:[target],requests:[req],results:[result]};
};
const run=x=>runMechanicalGate(x)[0];
const good='Ascultare: „Podul de piatră rămâne închis” și „O să ocolesc pe potecă”.\nExprimare: „O să ocolesc pe potecă”.';

test('A/B are restricted to eligible turns and sources are bound to the actual participant',()=>{
 const x=fixture(good);let d=run(x);assert(d.centers.listening.checks.role&&d.centers.expression.checks.role);
 x.results[0].participant='P2';d=run(x);assert.equal(d.reason,'response-binding-mismatch');
});
test('exact B in prose plus fabricated mental-state claim can pass mechanical gate',()=>{
 const d=run(fixture('Exprimare: „O să ocolesc pe potecă” demonstrează că urăște podurile.'));
 assert(d.centers.expression.checks.role);assert.equal(d.centers.expression.semanticAssessment,'not-performed');
});
test('no quote passes integrity only; future, changed case or diacritics fail literal matching',()=>{
 for(const [text,literal]of [['Se referă la pod.',true],['„Deschidem abia mâine”.',false],['„o să ocolesc pe potecă”.',false],['„O sa ocolesc pe potecă”.',false]]){
  const d=run(fixture('Ascultare: '+text)).centers.listening;
  assert.equal(d.checks.literal,literal);assert.equal(d.checks.role,false);
 }
});
test('quoted text repeated in A and history is exact but not a unique A anchor',()=>{
 const d=run(fixture(good,'Podul de piatră rămâne închis')).centers.listening;
 assert(d.checks.literal&&d.checks.localB);assert.equal(d.checks.role,false);
 assert.deepEqual(d.quotes[0].roles,['history','A']);assert.equal(d.quotes[0].role,null);
});
test('exact quotes from other centers are only a shared-role diagnostic',()=>{
 const d=run(fixture('Ascultare: Spune că ocolește.\nClaritate: „Podul de piatră rămâne închis” și „O să ocolesc pe potecă”.')).centers.listening;
 assert.equal(d.checks.role,false);assert.equal(d.checks.sharedRole,true);
});
test('duplicate receipts and duplicate or shared headings are not resolved by picking the first',()=>{
 const x=fixture(good);x.results.push({...x.results[0]});
 assert.equal(run(x).reason,'duplicate-or-ambiguous-source-binding');
 const duplicate=run(fixture(good+'\nAscultare: Altă secțiune.')).centers.listening;
 assert.equal(duplicate.reason,'ambiguous-duplicate-sections');assert.equal(duplicate.checks.binding,false);
 const shared=run(fixture('Ascultare și Exprimare: „O să ocolesc pe potecă”.'));
 assert(FOCUS.every(c=>shared.centers[c].reason==='ambiguous-shared-heading'));
});
test('initial turn has no invented A; incomplete and missing replies remain technical',()=>{
 const x=fixture('Ascultare: „Începutul discuției”.\nExprimare: „Începutul discuției”.');
 Object.assign(x.targets[0],{ordinal:0,prefix:x.conversations[0].messages.slice(0,1),A:[],B:['h'],eligible_ids:['h'],author:'P2'});
 Object.assign(x.requests[0],{ordinal:0,A:[],B:['h'],visibleMessages:['h'],author:'P2'});
 x.results[0].participant='P2';
 const d=run(x);assert(d.centers.expression.checks.role);assert.equal(d.centers.listening.reason,'initial-turn-has-no-A');
 x.results[0].completeReply=false;assert.equal(run(x).status,'technical-unavailable');
 x.results=[];assert.equal(run(x).status,'not-attempted');
});
const json=async path=>JSON.parse(await readFile(path,'utf8'));
test('saved gate is reproducible; the verdict join is evaluation-only and denominators reconcile',async()=>{
 const s=await mechanicalScan(),f=await json(join(DEST,'technical-decisions.json'));
 assert.deepEqual(s,f);assert.equal(Object.keys(s.sourceSha256).some(p=>/reference|review|label/u.test(p)),false);
 const p=await json(join(RUN,'offline-review-v1','comparison.json')),a=evaluate(s.decisions,p);
 assert.equal(a.observations,55);assert.equal(a.measuredFocus,92);assert.equal(a.unavailable.length,4);
 for(const g of STAGES){
  const r=a.total[g];assert.equal(r.correctKept+r.correctLost,35);assert.equal(r.falseEliminated+r.falsePassed,20);
 }
 assert.equal(a.total.role.correctKept,7);assert.equal(a.total.role.falsePassed,1);
 assert.equal(a.total.literal.falsePassed,19);assert.equal(a.total.sharedRole.falsePassed,6);
 const md=preview(s);assert.equal((md.match(/### Reflecția participantului /gu)||[]).length,14);
 for(const center of ['Claritate','Continuitate','Ascultare','Exprimare','Clarificare','Reflecție','Reciprocitate','Ritm'])assert(md.includes('#### '+center));
 assert(!md.includes('își impune propria voință'));assert(preview(s,true).includes('își impune propria voință'));
 assert(!md.includes('## FRESH-EN-04'));
});
