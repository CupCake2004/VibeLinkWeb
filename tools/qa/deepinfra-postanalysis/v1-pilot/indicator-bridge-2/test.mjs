import test from 'node:test';
import assert from 'node:assert/strict';
import {hash,prepareDirect} from '../../../../../functions/postanalysis-direct/plan.mjs';
import {PROFILE} from '../../../../../functions/postanalysis-direct/profile.mjs';
import {RELATION} from '../indicator-bridge-1/contract.mjs';
import {OUTSIDE_RELATION,RESPONSE_SCHEMA,prepareListeningIdsCandidate,assessListeningIdsCandidate} from './contract.mjs';
import {projectSavedObservation,replaySaved} from './replay.mjs';

const A='Poți alege între varianta roșie și varianta albastră.';
const B='Aleg varianta albastră.';
const analysis='Ascultare: Text-martor, păstrat exact.';
const fixture=(...turns)=>({mode:'fictional-replay',status:'ended',id:'qa_ids_fixture',revision:1,language:'unknown',participants:['P1','P2'],
  messages:turns.map((parts,i)=>({id:'msg-'+i,author:i%2?'P2':'P1',kind:'text',confirmed:true,position:i,revision:1,sentAtMs:1000+i*10000,
    parts:[parts].flat().map((text,j)=>({id:`part-${i}-${j}`,text}))}))});
const prepare=(...turns)=>prepareListeningIdsCandidate(fixture(...turns)).at(-1);
const response=(q,changes={},prose=analysis)=>({analysis:prose,observations:{listening:{decision:'support',relation:RELATION,
  a:q.target.A[0],b:q.target.B[0],context:null,reason:null,...changes}}});
const check=(q,data,state,reason)=>{
  const r=assessListeningIdsCandidate(q,typeof data==='object'&&data!==null?JSON.stringify(data):data);
  assert.equal(r.state,state);if(reason)assert.equal(r.reason,reason);
  assert.equal(r.countableVote,state==='support'?'support':null);
  assert.equal(r.productScoresEnabled,false);
  assert.equal(r.proseConsistency,'not-automatically-assessed');
  return r;
};

test('model and generation settings, eligible input, parser and active schema remain pinned to the direct base',()=>{
  const s=fixture(A,B,'Replică viitoare neeligibilă.'),base=prepareDirect(s).requests[1],q=prepareListeningIdsCandidate(s)[1];
  const nonContract=({messages,response_format,...rest})=>rest;
  assert.deepEqual(nonContract(q.body),nonContract(base.body));
  assert.equal(q.body.messages[1].content.split('</conversatie>')[0],base.body.messages[1].content.split('</conversatie>')[0]);
  assert(!q.body.messages[1].content.includes('viitoare neeligibilă'));
  assert.equal(q.binding.baseRequestSha256,base.requestSha256);
  assert.equal(q.binding.candidateRequestSha256,hash(q.body));
  assert.deepEqual(q.body.response_format.json_schema.schema,RESPONSE_SCHEMA);
  assert.deepEqual(PROFILE.response_format.json_schema.schema.required,['analysis']);
  const r=check(q,response(q),'support');
  assert.equal(r.parsed.version,'full-eight-section-parser-3');
  assert.equal(r.analysis,analysis);
});

test('IDs resolve with authoritative authors and ordered UTF-16 offsets for all message parts',()=>{
  const q=prepare([A.slice(0,18),A.slice(18)],[B.slice(0,5),B.slice(5)]);
  const r=check(q,response(q),'support');
  for(const [i,role] of ['a','b'].entries()){
    const e=r.evidence[role],m=q.target.prefix[i],text=m.parts.map(p=>p.text).join('');
    assert.equal(e.author,m.author);assert.equal(e.position,m.position);
    assert.equal(e.range.offsetUnit,'UTF-16-message');
    assert.equal(e.range.end,text.length);
    assert.deepEqual(e.range.parts.map(p=>[p.partId,text.slice(p.start,p.end)]),m.parts.map(p=>[p.id,p.text]));
  }
  const unicode=prepare(A,['Aleg varianta albastră. ','😀']);
  const u=check(unicode,response(unicode),'inconclusive');
  const part=u.evidence.b.range.parts.at(-1);
  assert.equal(part.end-part.start,2);
});

test('same speaker in history, a different author, swapped roles and a future message do not substitute for B',()=>{
  const q=prepareListeningIdsCandidate(fixture('Vorbim despre opțiuni.',B,A,'Nu știu încă.','Mai târziu.'))[3];
  check(q,response(q,{b:'msg-1'}),'inconclusive','wrong-b-role-or-author');
  check(q,response(q,{b:'msg-2'}),'inconclusive','wrong-b-role-or-author');
  check(q,response(q,{a:'msg-3',b:'msg-2'}),'inconclusive','wrong-a-role-or-author');
  assert(check(q,response(q,{a:'msg-3',b:'msg-2'}),'inconclusive').issues.includes('a-must-precede-b'));
  check(q,response(q,{b:'msg-4'}),'inconclusive','b-outside-eligible-prefix');
  check(q,response(q,{context:'msg-4'}),'inconclusive','context-outside-eligible-prefix');
});

test('context must precede A and identify the unique adjacent set',()=>{
  const q=prepare('În lista atelierului sunt trei exerciții.','Putem alege două.','Pe al doilea îl aleg.');
  check(q,response(q),'inconclusive','missing-catalogue-witness');
  const r=check(q,response(q,{context:'msg-0'}),'support');
  assert.equal(r.selectionCheck.selectedPosition,2);
  const duplicate=check(q,response(q,{context:'msg-1'}),'inconclusive','wrong-context-role-or-author');
  assert(duplicate.issues.includes('context-must-precede-a'));
  const distant=prepare('În lista atelierului sunt trei exerciții.','Am trecut la alt subiect.','Putem alege două.','Pe al doilea îl aleg.');
  check(distant,response(distant,{context:'msg-0'}),'inconclusive','no-unique-adjacent-set-in-history');
});

test('all parts participate in the selection check; negation, retraction and ambiguous reference are not support',()=>{
  for(const b of [['Nu ','aleg varianta albastră.'],[B,' M-am răzgândit.'],'Pe acela îl aleg.','Aleg varianta violet.',
    'Ana a zis „Aleg varianta albastră.”']){
    const q=prepare(A,b);check(q,response(q),'inconclusive');
  }
  const q=prepare([A,' Oferta nu mai e valabilă.'],B);
  check(q,response(q),'inconclusive','a-does-not-propose-supported-choice');
});

test('an explicit out-of-scope relation is stored as inconclusive, not reclassified as selection or abstention',()=>{
  const q=prepare('Te rog să nu mă întrerupi.','Aștept să termini.');
  const x={relation:OUTSIDE_RELATION,reason:'B spune că așteaptă până termină A.'};
  for(const decision of ['support','counter']){
    const r=check(q,response(q,{...x,decision}),'inconclusive','relation-outside-selection-rule');
    assert.equal(r.declared.decision,decision);
    assert.equal(r.selectionCheck,null);
  }
  const first=prepare('Eu am o preferință.');
  check(first,response(first,{a:'msg-0',...x}),'inconclusive','wrong-a-role-or-author');
});

test('technical absence, declared abstain and declared uncertainty stay separate',()=>{
  const q=prepare(A,'Nu știu încă.');
  const neutral={relation:null,a:null,b:null,context:null,reason:'B nu alege.'};
  check(q,response(q,{...neutral,decision:'abstain'}),'abstain','declared-lack-not-independently-verified');
  check(q,response(q,{...neutral,decision:'inconclusive'}),'inconclusive','declared-inconclusive');
  check(q,response(q,{decision:'counter'}),'inconclusive','counter-not-verified-by-this-rule');
  check(q,null,'technical-unavailable','response-missing');
  check(q,'{','technical-unavailable','invalid-json');
  check(q,{analysis},'technical-unavailable','structured-listening-missing-or-invalid');
  check(q,response(q,{b:{messageId:'msg-1',partId:'part-1-0',start:0,end:5}}),'technical-unavailable','invalid-listening-observation-shape');
  check(q,response(q,{author:'P1'}),'technical-unavailable','invalid-listening-observation-shape');
  check(q,response(q,{decision:'abstain',reason:'B nu alege.'}),'technical-unavailable','invalid-listening-observation-shape');
  check(q,response(q,{},'Claritate: alt centru.'),'technical-unavailable','listening-section-not-delimited');
  assert.throws(()=>assessListeningIdsCandidate(structuredClone(q),'{}'),/unbound/);
});

test('the projection drops old part IDs and ranges without changing any other values',()=>{
  const locator={messageId:'mid',partId:'pid',start:1,end:2};
  const old={decision:'counter',relation:RELATION,a:locator,b:locator,context:null,reason:null};
  assert.deepEqual(projectSavedObservation(old),{...old,a:'mid',b:'mid'});
  assert.equal(old.a,locator);
});

test('the pinned historical replay clears only the t11 range failure, leaves false selection and does not diagnose prose',async()=>{
  const {rows,providerCalls}=await replaySaved();
  assert.equal(providerCalls,0);
  const [t11,t5,t9]=rows;
  assert.deepEqual(rows.map(({id})=>id),['t11','t5','t9']);
  assert.equal(t11.previous.reason,'whole-part-required');
  assert.deepEqual(t11.projected,{decision:'support',relation:RELATION,a:'m10',b:'m11',context:'m9',reason:null});
  assert.equal(t11.replay.state,'support');
  assert.deepEqual(Object.values(t11.replay.evidence).map(e=>e.range.end),[89,55,43]);
  assert.equal(t11.replay.selectionCheck.selectedPosition,1);
  assert.equal(t5.projected.a,'m4');assert.equal(t5.projected.b,'m5');assert.equal(t5.projected.context,'m4');
  assert.equal(t5.projected.relation,RELATION);
  assert.equal(t5.replay.evidence.a.issue,null);assert.equal(t5.replay.evidence.b.issue,null);
  assert.equal(t5.replay.state,'inconclusive');
  assert(t5.replay.issues.includes('a-does-not-propose-supported-choice'));
  assert(t5.replay.issues.includes('wrong-context-role-or-author'));
  assert.equal(t9.projected.decision,'abstain');
  assert.equal(t9.replay.state,'abstain');
  assert.equal(t9.replay.proseConsistency,'not-automatically-assessed');
});
