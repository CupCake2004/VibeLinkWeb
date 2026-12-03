import test from 'node:test';
import assert from 'node:assert/strict';
import {composeFinalReflection} from '../../../../frontend/analysis/indicators/final-reflection.mjs';
import {indicatorNode} from '../../../../frontend/analysis/indicators/synapse.mjs';
import {presentIndicator} from '../../../../frontend/analysis/indicators/presentation.mjs';
import {projectAccountAnalysis} from '../../../../frontend/analysis/indicators/structural-window.mjs';
import {resolveWithinLocalCodeBudget} from '../../../../frontend/crypto/confirmed-local-code-budget.mjs';
import {finishConversationForAnalysis} from '../../../../frontend/crypto/finalize-structural-conversation.mjs';

const ids=['room-own-1','room-own-2','room-own-3'],owner='P1',peer='P2';
const room={roomId:ids[0],schemaVersion:2,status:'ended',encryptionMode:'e2ee-v1',
 participants:[owner,peer],messageCount:2,startedAtMs:1000,endedAtMs:10000};
const messages=(a,b)=>[{id:'source-idA',roomId:room.roomId,senderUid:peer,body:a,sentAtMs:1100},
 {id:'source-idB',roomId:room.roomId,senderUid:owner,body:b,sentAtMs:2200}];
const current=()=>true;
const validWords=messages('Choose between the cover and the frame.','I choose the frame.');

test('one confirmed writer passes code resolver and optional interval calculator only after a confirmed end',async()=>{
 let options;
 const localCrypto={finishConfirmedRoom(id,n,opts){assert.equal(id,room.roomId);assert.equal(n,2);options=opts;},
  contentStore:{getFacts:()=>({status:'factual-only',roomId:room.roomId,coverage:{messages:2,turns:2,ownTurns:1}})}};
 const input={uid:owner,room,isCurrent:current,localCrypto,serverConfirmed:true};
 assert.equal((await finishConversationForAnalysis({...input,serverConfirmed:false})).status,'not-confirmed');
 assert.equal(options,undefined);
 assert.equal((await finishConversationForAnalysis(input)).status,'saved');
 const {contentStore,...writer}=localCrypto;
 assert.equal((await finishConversationForAnalysis({...input,localCrypto:{...writer,...contentStore}})).status,'saved');
 assert.equal(options.deriveIntervals,null);
 const observed=async(a,b)=>resolveWithinLocalCodeBudget(options.resolveCodes,messages(a,b));
 assert.deepEqual((await observed(validWords[0].body,validWords[1].body)).codes,['offered-choice']);
 assert.deepEqual((await observed('By "case" do you mean cover or frame?','I mean the frame.')).codes,['clarified-meaning']);
 assert.deepEqual((await observed(validWords[0].body,'I received the notice.')).codes,['receipt-only']);
 assert.deepEqual((await observed(validWords[0].body,'Nora chose the frame.')).codes,[]);
 assert.deepEqual((await observed(validWords[0].body,'I do not choose the frame.')).codes,[]);
 assert.deepEqual((await observed(validWords[0].body,'I mean the frame.')).codes,[]);
 assert.deepEqual((await resolveWithinLocalCodeBudget(options.resolveCodes,validWords.slice(0,1))),null);
 await finishConversationForAnalysis({...input,retainIntervals:true});
 assert.equal(typeof options.deriveIntervals,'function');
 assert.equal(options.deriveIntervals({messages:validWords,owner:peer}),null);
});

test('a thrown, oversized or late resolver cannot supply a code; its original transcript is untouched',async()=>{
 const throws=()=>{throw Error('no code');};
 assert.equal(await resolveWithinLocalCodeBudget(throws,validWords),null);
 assert.equal(await resolveWithinLocalCodeBudget(()=>assert.fail(),validWords,{maxMessages:1}),null);
 let signal,release;
 const delayed=(_,s)=>{signal=s;return new Promise(done=>{release=done;});};
 assert.equal(await resolveWithinLocalCodeBudget(delayed,validWords,{timeoutMs:10}),null);
 assert.equal(signal.aborted,true);release({codes:['offered-choice']});
 await resolveWithinLocalCodeBudget(input=>{input[0].body='edited';return null;},validWords);
 assert.match(validWords[0].body,/Choose between/);
});

test('same three room IDs project observations independently of missing structural data or another owner',()=>{
 const fact=(roomId,person,codes)=>({roomId,status:'factual-only',demonstrated:{version:1,roomId,owner:person,codes}});
 const data=[fact(ids[1],owner,[]),fact(ids[2],peer,['own-choice']),fact(ids[0],owner,['offered-choice'])];
 const view=projectAccountAnalysis({roomIds:ids},data,{demonstratedOwner:owner});
 assert.deepEqual(view.demonstrated.map(r=>r.status),['observed','none','unavailable']);
 assert.equal(view.result.centers.reciprocity.status,'unavailable');
 assert.equal(view.result.centers.expression.status,'not-validated');
 const reflection=composeFinalReflection(view);
 assert.match(reflection.notValidated,/Exprimare/);
 assert.match(reflection.rooms[1].observations[0],/fără observații/);
 assert.match(reflection.rooms[2].observations[0],/indisponibil/);
 assert.equal(composeFinalReflection(projectAccountAnalysis({roomIds:ids.slice(0,2)},data)),null);
});

test('RO/EN reflection distinguishes visible, insufficient, no evidence, unavailable and not validated',()=>{
 const centers={
  reciprocity:{center:'reciprocity',status:'visible',value:60,ownTurns:6,totalTurns:10,messages:8},
  rhythm:{center:'rhythm',status:'insufficient',value:null,samples:2},
  clarity:{center:'clarity',status:'no-evidence',value:null},
  continuity:{center:'continuity',status:'unavailable',value:null},
  expression:{center:'expression',status:'not-validated',value:null,justification:'NEVER_SHOW_MODEL_PROSE'},
 };
 for(const lang of ['ro','en']){
  const reflection=composeFinalReflection({unlocked:true,result:{centers}},lang),get=id=>reflection.entries.find(e=>e.id===id);
  assert.equal(get('reciprocity').status,'visible');
  assert.equal(get('rhythm').status,'insufficient');
  assert.equal(get('clarity').status,'no-evidence');
  assert.equal(get('continuity').status,'unavailable');
  assert.match(reflection.notValidated,/Exprimare|Expression/);
  assert.doesNotMatch(JSON.stringify(reflection),/NEVER_SHOW_MODEL_PROSE/);
  const row=centers.reciprocity,node=indicatorNode(row,lang),card=presentIndicator(row,lang);
  assert.equal(node.value,card.bar);
  assert.equal(node.label,card.label);
  assert.equal(get('reciprocity').label,card.label);
  assert.equal(get('reciprocity').text.startsWith(card.label),true);
 }
});
