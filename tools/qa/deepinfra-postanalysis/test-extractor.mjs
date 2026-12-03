import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {buildConversation,schema,validate,candidatePairs,evaluate,presentation} from './extractor.mjs';
import {eventInventory,body} from './prepare-extractor.mjs';
const BASE='output/private-evaluation/2026-10-31-deepinfra-fewshot-comparison-1/';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const conversations=await json(BASE+'conversations.json'),references=await json(BASE+'references.json'),nominations=await json(BASE+'final-reference-review-nominations.json');
const c=buildConversation(conversations.find(c=>c.id==='NEW-EN-02').source);
const events=eventInventory(references,nominations).filter(e=>e.conversationId==='NEW-EN-02'&&e.target==='t3'&&e.center==='repair');
const obs=(extra={})=>({id:'o1',participant:'P2',target:'t3',center:'repair',label:'support',claim:'Checks whether beside the bowls means counter or floor.',
 evidence:['m2s0','m3s1'],explanation:'The specific location question initiates clarification.',...extra});
const result=(observations=[],uncertainties=[])=>JSON.stringify({observations,uncertainties});
const judge=(index=0,extra={})=>({index,eventId:events[0].id,meaningConfirmed:true,claimKey:'location-meaning',specific:true,verdictCorrect:true,evidenceAdequate:true,explanationCorrect:true,missingCorrect:null,note:'Synthetic review for arithmetic tests only, not a model prediction.',...extra});

test('schema and empty result are sparse; no required six-center matrix',()=>{
 assert.deepEqual(Object.keys(schema(c).properties),['observations','uncertainties']);
 const v=validate(result(),c);assert.equal(v.rows.length,0);assert.equal(v.status,'complete');
 const m=evaluate(v,events,[]);assert.equal(m.precision,null);assert.equal(m.recall,0);assert.equal(m.omissions[0].reason,'not-reported');
 const p=presentation(c,v);assert.equal(Object.keys(p.participants.P1).length,8);assert.equal(p.participants.P2.repair.status,'not-reported');assert.equal(p.semanticCoverage,null);
});
test('IDs filter candidates, but cannot perform semantic matching',()=>{
 const v=validate(result([obs()]),c);assert.equal(v.rows[0].valid,true);assert.equal(candidatePairs(v,events)[0].semanticMatch,null);
 assert.throws(()=>evaluate(v,events,[]),/require-review/);
 assert.throws(()=>evaluate(v,events,[judge(0,{meaningConfirmed:false})]),/meaning-not-confirmed/);
 assert.throws(()=>evaluate(v,events,[judge(0,{eventId:[events[0].id]})]),/anchor-mismatch/);
});
test('alternative sufficient spans need not equal the reference quote set',()=>{
 const v=validate(result([obs()]),c);assert.notDeepEqual(obs().evidence,events[0].evidence.map(e=>e.segmentId));
 const m=evaluate(v,events,[judge()]);assert.equal(m.precision,1);assert.equal(m.recovered,1);
});
test('duplicate claims cannot inflate precision or recovery; canonical is first, not best',()=>{
 const v=validate(result([obs(),obs({id:'o2',evidence:['m2s0','m2s1','m3s1']})]),c);assert.equal(v.duplicates.length,1);
 let m=evaluate(v,events,[judge(0),judge(1)]);assert.equal(m.recovered,1);assert.equal(m.precision,.5);
 m=evaluate(v,events,[judge(0,{evidenceAdequate:false}),judge(1)]);assert.equal(m.recovered,0);assert.equal(m.precision,0);
});
test('opposite verdicts on the same reviewed meaning remain visible and recover nothing',()=>{
 const v=validate(result([obs(),obs({id:'o2',label:'counter'})]),c);assert.equal(v.conflicts.length,1);
 const m=evaluate(v,events,[judge(0),judge(1,{verdictCorrect:false})]);assert.equal(m.conflicts.length,1);assert.equal(m.recovered,0);
});
test('support plus abstain on the same claim is a conflict, not a free hedge',()=>{
 const u={id:'u1',participant:'P2',target:'t3',center:'repair',label:'abstain',hypothesis:obs().claim,reason:'insufficient_evidence',missing:'The same candidate is declared uncertain.'};
 const v=validate(result([obs()],[u]),c);assert.equal(v.conflicts.length,1);
 const m=evaluate(v,events,[judge(0),judge(1,{evidenceAdequate:null,missingCorrect:true})]);assert.equal(m.recovered,0);assert.equal(m.conflicts.length,1);
 const repeated=validate(result([],[u,{...u,id:'u2'}]),c),a=evaluate(repeated,events,[judge(0,{evidenceAdequate:null,missingCorrect:true}),judge(1,{evidenceAdequate:null,missingCorrect:true})]);
 assert.equal(a.uncertaintyReview.correctCases,1);assert.equal(a.uncertaintyReview.cases,2);
});
test('a vague observation cannot cover several reference behaviours',()=>{
 const refs=[...events,{...events[0],id:events[0].id+'-other',meaning:'A different independently anchored behaviour.'}];
 const v=validate(result([obs({claim:'Communicates well.'})]),c),m=evaluate(v,refs,[judge(0,{specific:false})]);assert.equal(m.recovered,0);
 const specific=evaluate(validate(result([obs()]),c),refs,[judge()]);assert.equal(specific.recovered,1);assert.equal(specific.recall,.5);
});
test('concrete uncertainty, no report and technical failure are different',()=>{
 const u={id:'u1',participant:'P2',target:'t3',center:'repair',label:'abstain',hypothesis:'The intended location can be identified.',reason:'insufficient_evidence',missing:'A particular interpretation is not established in this test case.'};
 const v=validate(result([], [u]),c),m=evaluate(v,events,[judge(0,{verdictCorrect:false,evidenceAdequate:null,explanationCorrect:false,missingCorrect:false})]);
 assert.equal(m.explicitUncertainties,1);assert.equal(m.omissions[0].reason,'abstained');assert.equal(m.uncertaintyReview.missingCorrect,0);
 assert.equal(presentation(c,v).participants.P2.repair.status,'concrete-uncertainties');
 const failed=validate('{',c);assert.equal(evaluate(failed,events,[]).omissions[0].reason,'technical-unavailable');
 assert.equal(failed.transportComplete,true);assert.equal(failed.complete,false);
 const incomplete=validate(result([obs()]),c,{complete:false});assert.equal(evaluate(incomplete,events,[judge()]).recovered,0);
 assert.equal(presentation(c,incomplete).participants.P2.repair.status,'technical-unavailable');
});
test('wrong authors, future/corrupt evidence, unsupported expression class and filler fail locally',()=>{
 for(const o of [obs({participant:'P1'}),obs({evidence:['m4s0']}),obs({evidence:['unknown']}),obs({center:'expression',label:'counter'})])assert.equal(validate(result([o]),c).rows[0].valid,false);
 const changed=structuredClone(c);changed.normalized.conversation.messages[2].text='Changed source';assert.equal(validate(result([obs()]),changed).rows[0].valid,false);
 const filler={id:'u1',participant:'P2',target:'t3',center:'repair',label:'abstain',hypothesis:'TODO',reason:'no_opportunity',missing:'No opportunity'};
 assert.equal(validate(result([], [filler]),c).rows[0].valid,false);
 assert.throws(()=>evaluate(validate(result(),c),[{...events[0],conversationId:'OTHER'}],[]),/conversation-scope/);
});
test('unexpected justified observations are reference gaps, not automatic new gold',()=>{
 const m=evaluate(validate(result([obs()]),c),[],[judge(0,{eventId:null})]);assert.equal(m.precision,1);assert.equal(m.recall,null);assert.deepEqual(m.unexpectedJustified,[0]);
});
test('grouping clarity retains every contribution and individual evidence',()=>{
 const v=validate(result([obs({center:'clarity',target:'t2',participant:'P1',evidence:['m2s0']}),obs({id:'o2',center:'clarity',evidence:['m3s1']})]),c),p=presentation(c,v);
 assert.equal(p.participants.P1.clarity.observations[0].target,'t2');assert.equal(p.participants.P2.clarity.observations[0].target,'t3');assert(p.participants.P2.clarity.observations[0].evidence.length);
});
test('inventory preserves 501 observed events and flags old disputes without label changes',()=>{
 const e=eventInventory(references,nominations);assert.equal(e.length,501);assert.equal(e.filter(x=>x.referenceStatus==='fixed-development-contested').length,19);
 assert(!e.some(x=>x.label==='abstain'));assert.equal(e.filter(x=>x.center==='clarity').length,142);
});
test('body is reference-free and paid execution is not implemented or authorized',()=>{
 const b=body({payload:{conversation_id:'UNIT',messages:c.messages,targets:c.targets},schema:schema(c)});assert(!JSON.stringify(b).includes(events[0].id));assert.equal(b.max_tokens,32768);
 const p=spawnSync(process.execPath,['tools/qa/deepinfra-postanalysis/prepare-extractor.mjs','--paid-qa'],{encoding:'utf8'});assert.notEqual(p.status,0);assert(p.stderr.includes('preparation-only-no-paid-mode'));
});
