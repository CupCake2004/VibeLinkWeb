import assert from 'node:assert/strict';
import test from 'node:test';
import {createOptimisticStructuralSend} from '../../../../frontend/home/structural-web-optimistic.mjs';

test('one synchronous echo, one transport call, no automatic retry after uncertain outcome', async()=>{
  let release,sendCalls=0,now=0; const frames=[], timings=[];
  const pending=new Promise((_resolve,reject)=>{release=reject;});
  const send=createOptimisticStructuralSend({render:()=>frames.push(send.rows().map(x=>x.state)),
    send:()=>{sendCalls++;return pending;},timing:p=>timings.push(p),now:()=>now});
  assert(send.submit('Test local fictiv'));
  assert.deepEqual(frames,[['sending']]);assert.equal(sendCalls,0);
  assert(!send.submit('Alt mesaj înainte de confirmare'));
  await Promise.resolve();assert.equal(sendCalls,1);
  now=750;release(new Error('timeout'));await send.drain();
  assert.equal(sendCalls,1);assert.deepEqual(frames.at(-1),['unconfirmed']);
  assert.deepEqual(timings,[{state:'unconfirmed',echoMs:0,confirmationMs:null}]);
  send.dispose();assert.deepEqual(send.rows(),[]);
});

test('receipt from a disposed account cannot render or confirm an optimistic row',async()=>{
  let settle;const wait=new Promise(resolve=>{settle=resolve;});const events=[];
  const sender=createOptimisticStructuralSend({render:()=>events.push('render'),send:()=>wait,timing:()=>events.push('timing')});
  sender.submit('Fictiv');const done=sender.drain();await Promise.resolve();sender.dispose();settle({messageId:'fixture'});
  await done;assert.deepEqual(events,['render']);assert.deepEqual(sender.rows(),[]);
});
