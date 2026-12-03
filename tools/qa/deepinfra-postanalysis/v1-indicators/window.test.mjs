import test from 'node:test';
import assert from 'node:assert/strict';
import {conversationAnalysisWindow} from '../../../../frontend/analysis/indicators/window.mjs';
import {calculateIndicators} from '../../../../frontend/analysis/indicators/calculator.mjs';
import {PREVIEW_CONVERSATIONS,PARTICIPANTS,previewConversation} from './fixtures.mjs';
import {PREVIEW_STORAGE_KEY,readPreviewState,savePreviewState,completeNextConversation,previewResult} from './preview-state.mjs';

const ended=PREVIEW_CONVERSATIONS.map(c=>({...c,status:'ended'}));
const mockStorage=()=>{
  const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
};

test('only ended, eligible, distinct conversations of the current participant advance the gate',()=>{
  const junk=[{...ended[0]}, {...ended[1],status:'open'}, {...ended[2],eligible:false},
    {...ended[2],id:'other',participants:['Other','Someone']}];
  const state=conversationAnalysisWindow([ended[0],...junk],'Ada',()=>assert.fail('no scoring while locked'));
  assert.deepEqual([state.completed,state.required,state.unlocked,state.result],[1,3,false,null]);
  assert.deepEqual(conversationAnalysisWindow([ended[0],...junk,...ended],'Dan',previewConversation).conversationIds,ended.map(c=>c.id));
});

test('0/3 → 1/3 → 2/3 → 3/3 persists across reconstruction for each participant',()=>{
  const storage=mockStorage();
  for(let step=0;step<=3;step++){
    for(const owner of PARTICIPANTS){
      savePreviewState(storage,{...readPreviewState(storage),owner,lang:owner==='Ada'?'ro':'en'});
      const reloaded=readPreviewState(storage),s=previewResult(reloaded);
      assert.equal(reloaded.owner,owner);assert.equal(s.owner,owner);assert.equal(s.completed,step);
      assert.equal(s.unlocked,step===3);
      if(step===3){assert.equal(s.result.owner,owner);assert.equal(Object.keys(s.result.centers).length,8);}
      else assert.equal(s.result,null);
    }
    savePreviewState(storage,completeNextConversation(readPreviewState(storage)));
  }
  assert.equal(readPreviewState(storage).completedIds.length,3);
  savePreviewState(storage,{...readPreviewState(storage),completedIds:[]});
  assert.equal(previewResult(readPreviewState(storage)).completed,0);
});

test('storage ignores unknown or repeated ids and handles invalid JSON safely',()=>{
  const storage=mockStorage(),id=ended[0].id;
  storage.setItem(PREVIEW_STORAGE_KEY,JSON.stringify({owner:'Other',lang:'unknown',completedIds:[id,id,'unknown',null]}));
  assert.deepEqual(readPreviewState(storage),{owner:'Ada',lang:'ro',completedIds:[id]});
  storage.setItem(PREVIEW_STORAGE_KEY,'!');assert.deepEqual(readPreviewState(storage).completedIds,[]);
  assert.deepEqual(readPreviewState(null),{owner:'Ada',lang:'ro',completedIds:[]});
});

test('aggregate counts then apply the calculator once; reuse local contribution IDs across rooms safely',()=>{
  const s=conversationAnalysisWindow(ended,'Ada',previewConversation).result.centers;
  const clarity=s.clarity;
  assert.equal(clarity.planned,13);assert.equal(clarity.counts.support,9);assert.equal(clarity.counts.counter,4);
  assert.equal(clarity.value,100*10/15);
  const separate=ended.map(c=>calculateIndicators(previewConversation(c.id,'Ada')).centers.clarity.values.laplace);
  assert.notEqual(clarity.value,separate.reduce((a,b)=>a+b,0)/3);
  assert.equal(s.expression.denominator,13);assert.equal(s.expression.counts.support,8);assert.equal(s.expression.value,100*8/13);
});

test('3/3 renders all centers even if an individual value is missing, unmeasured or thin',()=>{
  const ada=conversationAnalysisWindow(ended,'Ada',previewConversation),dan=conversationAnalysisWindow(ended,'Dan',previewConversation);
  assert(ada.unlocked&&dan.unlocked);
  assert.equal(ada.result.centers.reflection.status,'no-evidence');assert.equal(ada.result.centers.reflection.value,null);
  assert.equal(ada.result.centers.repair.status,'insufficient');assert.equal(ada.result.centers.repair.counts.support,1);
  assert.equal(dan.result.centers.listening.status,'incomplete');assert.equal(dan.result.centers.listening.available,11);
  assert.equal(dan.result.centers.listening.planned,12);assert.equal(dan.result.centers.listening.value,null);
  assert.equal(dan.result.centers.clarity.value,100*11/14);
});

test('structural window pools real intervals inside rooms only; no extra reply or average of medians',()=>{
  const a=conversationAnalysisWindow(ended,'Ada',previewConversation).result.centers;
  const b=conversationAnalysisWindow(ended,'Dan',previewConversation).result.centers;
  assert.deepEqual([a.reciprocity.ownTurns,b.reciprocity.ownTurns],[13,12]);
  assert.equal(a.reciprocity.totalTurns,25);assert.equal(b.reciprocity.totalTurns,25);
  assert.deepEqual([a.reciprocity.messages,b.reciprocity.messages],[14,12]);
  assert.deepEqual([a.rhythm.samples,b.rhythm.samples],[10,12]);
  assert.deepEqual([a.rhythm.value,b.rhythm.value],[11,8.5]);
  const medianAverage=ended.map(c=>calculateIndicators(previewConversation(c.id,'Dan')).centers.rhythm.value).reduce((s,n)=>s+n,0)/3;
  assert.notEqual(b.rhythm.value,medianAverage);
  const partial=conversationAnalysisWindow(ended,'Dan',(id,p)=>({...previewConversation(id,p),...(id===ended[0].id?{turns:null}:{})}));
  assert(partial.unlocked);assert.equal(partial.result.centers.rhythm.status,'unavailable');assert.equal(partial.result.centers.clarity.status,'visible');
});

test('foreign source, contribution and structural actors cannot enter the aggregate',()=>{
  assert.throws(()=>conversationAnalysisWindow(ended,'Ada',id=>previewConversation(id,'Dan')),/source-binding/);
  assert.throws(()=>conversationAnalysisWindow(ended,'Ada',(id,owner)=>{
    const s=previewConversation(id,owner);s.observations[0].conversationId='foreign';return s;
  }),/observation-binding/);
  assert.throws(()=>conversationAnalysisWindow(ended,'Ada',(id,owner)=>{
    const s=previewConversation(id,owner);s.observations[0].contributionId='foreign';return s;
  }),/indicator-binding/);
  assert.throws(()=>conversationAnalysisWindow(ended,'Ada',(id,owner)=>{
    const s=previewConversation(id,owner);s.turns[0].actorUid='foreign';return s;
  }),/source-binding/);
});
