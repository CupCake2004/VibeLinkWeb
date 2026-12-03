import assert from 'node:assert/strict';
import {test} from 'node:test';
import {demonstratedFixtures} from './demonstrated-fixtures.mjs';
import {scriptedTurn,guardedScriptedSend,mountScriptedTurns} from './verified-observations-scripted-turns.mjs';
import {matchingVerifiedQaDigest} from '../../../../frontend/analysis/indicators/verified-observations-cloud-qa.mjs';

const plans=demonstratedFixtures().map(({source})=>source.messages.map(({author,parts})=>({role:author,text:parts.map(p=>p.text).join('')})));

test('all exact guide drafts pass the unchanged fixture hashing; the disputed C diacritic fails',async()=>{
 const accounts=[{role:'P1',uid:'qa-one'},{role:'P2',uid:'qa-two'}];
 for(const [index,plan] of plans.entries()){
  const seen=[], messages=[];
  for(const [i,{role,text}] of plan.entries()){
   const turn=scriptedTurn(plan,seen,role);
   assert.equal(turn.state,'mine');
   assert.equal(turn.text,text);
   assert.equal(scriptedTurn(plan,seen,role==='P1'?'P2':'P1').state,'partner');
   assert.equal(guardedScriptedSend(turn,text,'next','previous').allowed,true);
   assert.equal(guardedScriptedSend(turn,text,'next','next').code,'pending');
   assert.equal(guardedScriptedSend(turn,text+' ','next','previous').code,'draft-mismatch');
   seen.push({role,text});
   messages.push({id:'message-'+i,sentAtMs:i+10,senderUid:accounts.find(x=>x.role===role).uid,body:text});
  }
  assert.equal(scriptedTurn(plan,seen,'P1').state,'complete');
  assert.equal(scriptedTurn(plan,[...seen,seen[0]],'P1').state,'mismatch');
  const room={encryptionMode:'e2ee-v1',participants:accounts.map(a=>a.uid),messageCount:plan.length};
  assert.ok(await matchingVerifiedQaDigest({index,accounts},room,messages));
  if(index===2){
   const edited=messages.map((m,i)=>i===1?{...m,body:m.body.replace('plouă','ploua')}:m);
   assert.notEqual(edited[1].body,messages[1].body);
   assert.equal(await matchingVerifiedQaDigest({index,accounts},room,edited),null);
  }
 }
});

test('guide fills only the current turn and does not send; click and Enter share the guard',()=>{
 const input=new EventTarget();input.value='';input.focus=()=>{input.focused=true;};
 const callbacks={}, seen=[], elements=[], plan=plans[2], state={slot:'C',ids:['room-c'],messages:plan};
 const wrapper={getClientRects:()=>[{}],querySelector:()=>input,querySelectorAll:()=>seen.map(({role,text})=>({
  textContent:text,classList:{contains:x=>role==='P2'?x==='msg-me':x==='msg-partner'},
 }))};
 const doc={querySelector:()=>wrapper,addEventListener:(k,h)=>{callbacks[k]=h;},createElement:()=>{
  const el=new EventTarget();el.setAttribute=()=>{};elements.push(el);return el;
 }};
 const refresh=mountScriptedTurns({document:doc,guide:{append:()=>{}},role:'P2',getState:()=>state});
 const fill=elements[1];
 const intercept=(type,key)=>{
  const output={prevented:false,stopped:false};
  callbacks[type]({type,key,target:{closest:()=>true},preventDefault:()=>{output.prevented=true;},
   stopImmediatePropagation:()=>{output.stopped=true;}});
  return output;
 };
 assert.equal(fill.hidden,true);
 assert.equal(intercept('click').stopped,true);
 seen.push(plan[0]);refresh();
 assert.equal(fill.hidden,false);
 input.value=plan[1].text.replace('plouă','ploua');
 assert.equal(intercept('keydown','Enter').stopped,true);
 fill.dispatchEvent(new Event('click'));
 assert.equal(input.value,plan[1].text);
 assert.equal(input.focused,true);
 // If fill had dispatched a send, this first manual click would be blocked.
 assert.equal(intercept('click').stopped,false);
 assert.equal(intercept('keydown','Enter').stopped,true);
 seen.push(plan[1]);refresh();
 assert.equal(fill.hidden,true);
 assert.equal(intercept('click').stopped,true);
});
