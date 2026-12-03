import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {hash,prepareDirect,decodeDirect} from '../../../../../functions/postanalysis-direct/plan.mjs';
import {PROFILE} from '../../../../../functions/postanalysis-direct/profile.mjs';
import {prepareListeningCandidate,assessListeningCandidate,RELATION,RESPONSE_SCHEMA} from './contract.mjs';
import {measureCoverage} from './coverage.mjs';

const namedA='Poți alege între varianta roșie și varianta albastră.';
const namedB='Aleg varianta albastră.';
const text='Ascultare: Text-martor păstrat exact, nu verdict de la model.';
const eq=(q,value,status,reason)=>{
  const input=typeof value==='string'||value===null?value:JSON.stringify(value);
  const r=assessListeningCandidate(q,input);
  assert.equal(r.state,status);if(reason)assert.equal(r.reason,reason);
  assert.equal(r.countableVote,status==='support'?'support':null);
  assert.equal(r.productScoresEnabled,false);
  return r;
};
function fixture(...turns){
  return {mode:'fictional-replay',status:'ended',id:'qa_selection_fixture',revision:1,language:'unknown',participants:['P1','P2'],
    messages:turns.map((body,i)=>({id:'qa_msg_'+i,author:i%2===0?'P1':'P2',kind:'text',confirmed:true,position:i,revision:1,
      parts:[{id:'qa_part_'+i,text:body}],sentAtMs:1000+i*10000}))};
}
const last=s=>prepareListeningCandidate(s).at(-1);
const loc=m=>({messageId:m.id,partId:m.parts[0].id,start:0,end:m.parts[0].text.length});
function typed(q,overrides={},analysis=text){
  const t=q.target;
  return {analysis,observations:{listening:{decision:'support',relation:RELATION,
    a:loc(t.prefix.find(m=>m.id===t.A[0])),b:loc(t.prefix.find(m=>m.id===t.B[0])),context:null,reason:null,...overrides}}};
}
const neutral=(decision,reason)=>({analysis:text,observations:{listening:{decision,relation:null,a:null,b:null,context:null,reason}}});

test('named set, explicit own choice, same A/B anchors: one QA support and original prose',()=>{
  const q=last(fixture(namedA,namedB)),r=eq(q,typed(q),'support');
  assert.equal(r.analysis,text);assert.equal(r.parsed.version,'full-eight-section-parser-3');
  assert.equal(r.proof.selected,'varianta albastră');assert.equal(r.binding.target,q.target.key);
  assert.deepEqual(r.proof.witnesses.map(w=>w.author),['P1','P2']);assert.equal(r.declaredDecision,'support');
});

test('exact same-author quote in history cannot substitute for the current B',()=>{
  const q=last(fixture('Discutăm opțiunile.',namedB,namedA,'Nu știu încă.'));
  eq(q,typed(q,{b:loc(q.target.prefix[1])}),'inconclusive','wrong-b-role-or-author');
});

test('a real locator from the wrong participant cannot count as B',()=>{
  const q=last(fixture(namedA,namedB));eq(q,typed(q,{b:loc(q.target.prefix[0])}),'inconclusive','wrong-b-role-or-author');
  eq(q,typed(q,{a:loc(q.target.prefix[1])}),'inconclusive','wrong-a-role-or-author');
});

test('ambiguous demonstrative with two options does not choose one by assumption',()=>{
  const q=last(fixture(namedA,'Pe acela îl aleg.'));
  eq(q,typed(q),'inconclusive','b-selection-not-explicit-or-ambiguous');
});

test('same comparison works for a narrow English offer; output analysis still uses v3',()=>{
  const q=last(fixture('Choose between the red folder and the blue folder.','I choose the blue folder.'));
  eq(q,typed(q),'support');
});

const ordered=fixture('În lista atelierului sunt trei exerciții.','Putem alege două pentru o rundă.','Pe al doilea îl aleg.');
test('explicit ordinal resolves with the unique adjacent ordered catalogue in history',()=>{
  const q=last(ordered);
  eq(q,typed(q),'inconclusive','missing-catalogue-witness');
  const r=eq(q,typed(q,{context:loc(ordered.messages[0])}),'support');
  assert.equal(r.proof.selectedPosition,2);assert.equal(r.proof.setSize,3);
});

test('a count without a visible ordering does not authorize an ordinal proof',()=>{
  const s=fixture('În cutie sunt trei caiete.','Putem alege două.','Pe al doilea îl aleg.'),q=last(s);
  eq(q,typed(q,{context:loc(s.messages[0])}),'inconclusive','no-unique-adjacent-set-in-history');
});

test('two possible catalogues, a distant catalogue, or an out-of-range choice cannot be rescued by the model locator',()=>{
  const double=fixture('În lista inițială sunt trei exerciții.','În lista nouă sunt patru exerciții.','Putem alege două.','Pe primul îl aleg.');
  eq(last(double),typed(last(double),{context:loc(double.messages[1])}),'inconclusive','no-unique-adjacent-set-in-history');
  const distant=fixture('În lista atelierului sunt trei exerciții.','Am trecut la alt subiect.','Putem alege două.','Pe primul îl aleg.');
  eq(last(distant),typed(last(distant),{context:loc(distant.messages[0])}),'inconclusive','no-unique-adjacent-set-in-history');
  const out=fixture('În lista atelierului sunt trei exerciții.','Putem alege două.','Pe al patrulea îl aleg.');
  eq(last(out),typed(last(out),{context:loc(out.messages[0])}),'inconclusive','b-not-uniquely-in-a-set');
});

test('choice outside A, a different options condition, quoted/negated choice or retraction is not evidence',()=>{
  for(const [a,b] of [[namedA,'Aleg varianta violet.'],[namedA,'Nu aleg varianta albastră.'],
    [namedA,'Ana a zis „Aleg varianta albastră.”'],[namedA,'Aleg varianta albastră. M-am răzgândit.'],
    ['Poți alege între varianta roșie și varianta albastră dacă este liberă.',namedB]]){
    const q=last(fixture(a,b));eq(q,typed(q),'inconclusive');
  }
});

test('cropped quote cannot hide a negation; part and range must match original content',()=>{
  const q=last(fixture(namedA,'Nu aleg varianta albastră.'));
  const b=loc(q.target.prefix[1]);eq(q,typed(q,{b:{...b,start:3}}),'inconclusive','whole-part-required');
  eq(q,typed(q,{b:{...b,partId:'qa_part_0'}}),'inconclusive','invalid-source-part-or-range');
  eq(q,typed(q,{b:{...b,end:999}}),'inconclusive','invalid-source-part-or-range');
});

test('reconstructs all original message parts and does not discard the second part of B',()=>{
  const good=structuredClone(ordered);good.messages[2].parts=[{id:'p_first',text:'Pe al doilea îl aleg; '},{id:'p_second',text:'la ultimul încă nu m-am dumirit.'}];
  const q=last(good);eq(q,typed(q,{context:loc(good.messages[0])}),'support');
  const wrong={messageId:good.messages[2].id,partId:'p_second',start:0,end:good.messages[2].parts[1].text.length};
  eq(q,typed(q,{context:loc(good.messages[0]),b:wrong}),'inconclusive','leading-part-required');
  const bad=fixture(namedA,namedB);bad.messages[1].parts.push({id:'p_retract',text:' M-am răzgândit.'});
  const declined=last(bad);eq(declined,typed(declined),'inconclusive','b-selection-not-explicit-or-ambiguous');
});

test('future locator rejects instead of using a later answer',()=>{
  const s=fixture(namedA,'Nu știu.','Te mai gândești?',namedB),q=prepareListeningCandidate(s)[1];
  eq(q,typed(q,{b:loc(s.messages[3])}),'inconclusive','locator-outside-eligible-prefix');
  assert(!q.body.messages[1].content.includes(namedB));
});

test('abstain is explicit with reason, not a missing response or label fabricated from prose',()=>{
  const q=last(fixture(namedA,'Nu știu încă.'));
  const r=eq(q,neutral('abstain','B nu face o alegere.'),'abstain');
  assert.equal(r.declaredReason,'B nu face o alegere.');assert.equal(r.proof,null);
  eq(q,neutral('inconclusive','Referentul nu este determinabil.'),'inconclusive','declared-inconclusive');
  eq(q,neutral('abstain','  '),'technical-unavailable','invalid-listening-observation-shape');
  eq(q,neutral('abstain',null),'technical-unavailable','invalid-listening-observation-shape');
});

test('counter is never verified by a positive-only rule, even if structurally well formed',()=>{
  const q=last(fixture(namedA,namedB));
  const r=eq(q,typed(q,{decision:'counter'}),'inconclusive','counter-not-verified-by-this-rule');
  assert.equal(r.declaredDecision,'counter');
});

test('missing or malformed sidecar and missing center are technical, keeping available original prose',()=>{
  const q=last(fixture(namedA,namedB));
  for(const [input,reason] of [[null,'response-missing'],['{','invalid-json'],
    [{analysis:text},'structured-listening-missing-or-invalid'],[typed(q,{a:null}),'invalid-listening-observation-shape'],
    [typed(q,{b:{...loc(q.target.prefix[1]),end:'10'}}),'invalid-listening-observation-shape'],
    [typed(q,{},'Claritate: conținut.'),'listening-section-not-delimited']]){
    const r=eq(q,input,'technical-unavailable',reason);
    if(input?.analysis)assert.equal(r.analysis,input.analysis);
  }
});

test('request metadata is authoritative, frozen, and never accepted from the model',()=>{
  const q=last(fixture(namedA,namedB));
  assert(Object.isFrozen(q.binding)&&Object.isFrozen(q.target.prefix[0].parts[0]));
  assert.throws(()=>assessListeningCandidate(structuredClone(q),'{}'),/unbound/);
  eq(q,typed(q,{author:'P1'}),'technical-unavailable','invalid-listening-observation-shape');
});

test('versioned candidate preserves base task semantics, prefix, model, knobs and minimal active schema',()=>{
  const s=fixture(namedA,namedB),base=prepareDirect(s).requests.at(-1),q=last(s);
  assert.deepEqual(q.body.messages[1].content.split('</conversatie>')[0],base.body.messages[1].content.split('</conversatie>')[0]);
  for(const k of ['model','temperature','top_p','max_tokens','n','stream'])assert.equal(q.body[k],base.body[k]);
  assert.equal(q.binding.baseRequestSha256,base.requestSha256);assert.equal(q.binding.candidateRequestSha256,hash(q.body));
  assert.notEqual(q.binding.candidateRequestSha256,base.requestSha256);
  assert.deepEqual(q.body.response_format.json_schema.schema,RESPONSE_SCHEMA);
  assert.deepEqual(PROFILE.response_format.json_schema.schema.required,['analysis']);
  const envelope={model:PROFILE.model,choices:[{finish_reason:'stop',message:{content:JSON.stringify(typed(q))}}],usage:{prompt_tokens:1,completion_tokens:1}};
  assert.equal(decodeDirect(base,envelope).reason,'invalid-analysis-object');
});

test('policy works on the exact saved fictional t11 with witnesses but does not repair t7',async()=>{
  const scenario=JSON.parse(await readFile('output/private-evaluation/2026-11-16-direct-pilot-execution-ready-1/scenario.json','utf8'));
  const s=fixture(...scenario.messages.map(m=>m.text)),qs=prepareListeningCandidate(s),t11=qs[11],t7=qs[7];
  eq(t11,typed(t11,{context:loc(s.messages[9])}),'support');
  eq(t11,typed(t11,{b:loc(s.messages[7]),context:loc(s.messages[9])}),'inconclusive','wrong-b-role-or-author');
  eq(t7,typed(t7),'inconclusive','a-does-not-propose-supported-choice');
});

test('coverage scans frozen 42 historical contributions and never converts old prose to typed results',async()=>{
  const r=await measureCoverage();
  assert.equal(r.providerCalls,0);assert.equal(r.all.contributions,42);assert.equal(r.all.legacyMissingTyped,42);
  assert.equal(r.pilotScenarioP2.contributions,6);assert.equal(r.pilotScenarioP2.states.support,1);
  assert(r.all.states.support<r.all.contributions);
});
